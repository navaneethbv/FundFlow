import { NextResponse } from "next/server";
import { badRequest, errorResponse, requireUser } from "@/lib/http";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { checkRateLimit } from "@/lib/rate-limit";
import { writeAudit } from "@/lib/audit";
import { createServiceClient } from "@/lib/supabase/service";
import { runSequentially } from "@/lib/async";
import { chunkValues } from "@/lib/postgrest-limits";
import { detectConfirmedPriceChange } from "@/lib/recurring-price-changes";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET() {
  if (!isFeatureEnabled("recurringPriceHistory")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;
  const { data, error } = await auth.supabase
    .from("recurring_price_changes")
    .select("id,recurring_stream_id,effective_date,previous_amount,new_amount,created_at")
    .eq("user_id", auth.user.id)
    .order("effective_date", { ascending: false })
    .limit(100);
  if (error) return errorResponse("recurring.price-changes.list", error);
  return NextResponse.json({ changes: data ?? [] });
}

type UserClient = Exclude<Awaited<ReturnType<typeof requireUser>>, NextResponse>["supabase"];

/** Owner-scoped payments linked to one recurring stream, or a response to return. */
async function loadStreamPayments(supabase: UserClient, userId: string, streamId: string): Promise<{ date: string; amount: number }[] | NextResponse> {
  const { data: stream, error: streamError } = await supabase
    .from("recurring_streams")
    .select("id")
    .eq("id", streamId)
    .eq("user_id", userId)
    .maybeSingle();
  if (streamError) throw streamError;
  if (!stream) return NextResponse.json({ error: "Recurring stream not found" }, { status: 404 });
  const { data: joins, error: joinError } = await supabase
    .from("recurring_stream_transactions")
    .select("transaction_id")
    .eq("recurring_stream_id", streamId)
    .eq("user_id", userId);
  if (joinError) throw joinError;
  const transactionIds = (joins ?? []).map((row) => String(row.transaction_id));
  if (transactionIds.length < 3) return NextResponse.json({ recorded: false, reason: "insufficient_history" });
  const payments: { date: string; amount: number }[] = [];
  await runSequentially(chunkValues(transactionIds), async (ids) => {
    const { data, error } = await supabase
      .from("transactions")
      .select("id,date,amount")
      .eq("user_id", userId)
      .in("id", ids);
    if (error) throw error;
    payments.push(...(data ?? []).map((row) => ({ date: String(row.date), amount: Math.abs(Number(row.amount)) })));
  });
  return payments;
}

/** Service write of a confirmed change; false when it was already recorded. */
async function recordPriceChange(userId: string, streamId: string, change: NonNullable<ReturnType<typeof detectConfirmedPriceChange>>): Promise<boolean> {
  const service = createServiceClient();
  const { data: existing, error: existingError } = await service
    .from("recurring_price_changes")
    .select("id")
    .eq("user_id", userId)
    .eq("recurring_stream_id", streamId)
    .eq("effective_date", change.effectiveDate)
    .eq("new_amount", change.newAmount)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) return false;
  const { error: insertError } = await service.from("recurring_price_changes").insert({
    user_id: userId,
    recurring_stream_id: streamId,
    effective_date: change.effectiveDate,
    previous_amount: change.previousAmount,
    new_amount: change.newAmount,
  });
  if (insertError) throw insertError;
  return true;
}

export async function POST(request: Request) {
  if (!isFeatureEnabled("recurringPriceHistory")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;
  if (!(await checkRateLimit(`recurring_price_change:${auth.user.id}`, 30, 3600))) {
    return NextResponse.json({ error: "Too many price-change requests" }, { status: 429 });
  }
  try {
    const body = (await request.json().catch(() => null)) as { stream_id?: unknown } | null;
    if (typeof body?.stream_id !== "string" || !UUID.test(body.stream_id)) return badRequest("Invalid stream_id");
    const payments = await loadStreamPayments(auth.supabase, auth.user.id, body.stream_id);
    if (payments instanceof NextResponse) return payments;
    const change = detectConfirmedPriceChange(payments);
    if (!change) return NextResponse.json({ recorded: false, reason: "not_confirmed" });
    if (!(await recordPriceChange(auth.user.id, body.stream_id, change))) {
      return NextResponse.json({ recorded: false, reason: "already_recorded" });
    }
    await writeAudit({ userId: auth.user.id, action: "recurring_price_change_recorded", metadata: { stream_id: body.stream_id, effective_date: change.effectiveDate } });
    return NextResponse.json({ recorded: true, change });
  } catch (error) {
    return errorResponse("recurring.price-changes.record", error);
  }
}
