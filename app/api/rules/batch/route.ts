import { beginLegacyRuleRuns, finishLegacyRuleRuns } from "@/lib/rule-run-history";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { invalidateDashboardCache } from "@/lib/dashboard-cache";
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { badRequest, errorResponse, requireUser } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { writeAudit, getClientIp } from "@/lib/audit";
import { createServiceClient } from "@/lib/supabase/service";
import { loadPagedRows } from "@/lib/export";
import { DEPENDENCY_CONCURRENCY, runBatched } from "@/lib/finance-query";
import { chunkValues } from "@/lib/postgrest-limits";
import {
  simulateRulesBatch,
  type SmartRule,
  type RuleTransactionCandidate,
} from "@/lib/rules-engine";

type SimulationItem = ReturnType<typeof simulateRulesBatch>["results"][number];

interface BatchRulesRequest {
  dryRun?: boolean;
}

interface DbMerchantRule {
  id: string;
  match_type: "merchant" | "keyword" | "account" | "regex";
  pattern: string;
  display_name: string | null;
  category: string | null;
  tags?: string[] | null;
  enabled: boolean;
}

interface DbTransaction {
  id: string;
  merchant_name: string | null;
  name: string | null;
  amount: number | string;
  pfc_primary: string | null;
}

interface DbAnnotation {
  transaction_id: string;
  tags: string[] | null;
}

async function loadUserRules(
  supabase: SupabaseClient,
  userId: string,
): Promise<SmartRule[] | Response> {
  const { data: dbRules, error: rulesError } = await supabase
    .from("merchant_rules")
    .select("id, match_type, pattern, display_name, category, tags, enabled")
    .eq("user_id", userId)
    .eq("enabled", true)
    .order("created_at", { ascending: true });

  if (rulesError) {
    return errorResponse("rules.batch.loadRules", rulesError);
  }

  const typedDbRules = (dbRules || []) as unknown as DbMerchantRule[];
  return typedDbRules.map((r) => ({
    id: r.id,
    matchType: r.match_type,
    pattern: r.pattern,
    displayName: r.display_name,
    category: r.category,
    tags: Array.isArray(r.tags) ? r.tags : [],
    enabled: r.enabled,
  }));
}

async function fetchCandidateTransactions(
  supabase: SupabaseClient,
  userId: string,
): Promise<RuleTransactionCandidate[] | Response> {
  // Rules run retroactively on all history. Paged, because PostgREST caps one
  // response at max-rows; the simulation below still runs once over the full set.
  let typedTxns: DbTransaction[];
  try {
    typedTxns = await loadPagedRows<DbTransaction>((from, to) =>
      supabase
        .from("transactions")
        .select("id, merchant_name, name, amount, pfc_primary")
        .eq("user_id", userId)
        .order("date", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to),
    );
  } catch (txError) {
    return errorResponse("rules.batch.fetchTransactions", txError);
  }

  const annotationsMap = new Map<string, string[]>();
  // Chunked: the id list goes in the request URL (see lib/postgrest-limits.ts).
  const annotationPages = await runBatched(
    chunkValues(typedTxns.map((t) => t.id)).map((ids) => () =>
      supabase
        .from("transaction_annotations")
        .select("transaction_id, tags")
        .eq("user_id", userId)
        .in("transaction_id", ids),
    ),
    DEPENDENCY_CONCURRENCY,
  );
  for (const { data: annotations, error: annotationsError } of annotationPages) {
    if (annotationsError) {
      return errorResponse("rules.batch.fetchAnnotations", annotationsError);
    }
    for (const a of (annotations || []) as unknown as DbAnnotation[]) {
      if (Array.isArray(a.tags)) {
        annotationsMap.set(a.transaction_id, a.tags);
      }
    }
  }

  return typedTxns.map((t) => ({
    id: t.id,
    merchant: t.merchant_name,
    name: t.name,
    amount: Number(t.amount) || 0,
    category: t.pfc_primary,
    tags: annotationsMap.get(t.id) || [],
  }));
}

type BatchAuditContext = {
  ip: string | null;
  totalEvaluated: number;
  matchedCount: number;
};

function buildAnnotationUpsertRows(modifiedItems: SimulationItem[], userId: string) {
  return modifiedItems
    .filter(
      (r) =>
        (r.updated.category && r.updated.category !== r.original.category) ||
        r.updated.tags.length !== r.original.tags.length ||
        r.updated.tags.some((t, i) => t !== r.original.tags[i]),
    )
    .map((r) => ({
      user_id: userId,
      transaction_id: r.transactionId,
      tags: r.updated.tags,
      ...(r.updated.category && r.updated.category !== r.original.category
        ? { display_category: r.updated.category }
        : {}),
      updated_at: new Date().toISOString(),
    }));
}

function groupMerchantRenames(modifiedItems: SimulationItem[]): Array<[string, string[]]> {
  const byMerchant = new Map<string, string[]>();
  for (const item of modifiedItems) {
    const targetName = item.updated.merchant;
    if (!targetName || targetName === item.original.merchant) continue;
    const list = byMerchant.get(targetName) ?? [];
    list.push(item.transactionId);
    byMerchant.set(targetName, list);
  }
  return [...byMerchant.entries()];
}

async function auditBatchFailure(
  userId: string,
  auditContext: BatchAuditContext,
  appliedCount: number,
  failedTable: "transaction_annotations" | "transactions",
): Promise<void> {
  await writeAudit({
    userId,
    action: "rules_batch_applied",
    ip: auditContext.ip,
    metadata: {
      phase: "result",
      totalEvaluated: auditContext.totalEvaluated,
      matchedCount: auditContext.matchedCount,
      appliedCount,
      failed_table: failedTable,
    },
  });
}

async function updateMerchantChunks(
  service: ReturnType<typeof createServiceClient>,
  userId: string,
  newMerchant: string,
  chunks: string[][],
  index = 0,
): Promise<unknown> {
  const chunk = chunks.at(index);
  if (!chunk) return null;
  const { error } = await service
    .from("transactions")
    .update({ merchant_name: newMerchant, updated_at: new Date().toISOString() })
    .in("id", chunk)
    .eq("user_id", userId);
  if (error) return error;
  return updateMerchantChunks(service, userId, newMerchant, chunks, index + 1);
}

async function applyMerchantRenames(
  entries: Array<[string, string[]]>,
  userId: string,
  annotatedIds: Set<string>,
  auditContext: BatchAuditContext,
  initialAppliedCount: number,
): Promise<number> {
  if (entries.length === 0) return initialAppliedCount;
  const service = createServiceClient();
  let appliedCount = initialAppliedCount;

  const runEntry = async (index: number): Promise<void> => {
    const entry = entries.at(index);
    if (!entry) return;
    const [newMerchant, ids] = entry;
    const merchantError = await updateMerchantChunks(
      service,
      userId,
      newMerchant,
      chunkValues(ids),
    );
    if (merchantError) {
      await auditBatchFailure(userId, auditContext, appliedCount, "transactions");
      throw merchantError;
    }
    appliedCount += ids.filter((id) => !annotatedIds.has(id)).length;
    return runEntry(index + 1);
  };

  await runEntry(0);
  return appliedCount;
}

async function applyBatchLivePersistence(
  modifiedItems: SimulationItem[],
  supabase: SupabaseClient,
  userId: string,
  auditContext: BatchAuditContext,
): Promise<number> {
  let appliedCount = 0;

  // A. Bulk upsert annotations (tags and display_category)
  const annotationRows = buildAnnotationUpsertRows(modifiedItems, userId);
  if (annotationRows.length > 0) {
    const { error: upsertError } = await supabase
      .from("transaction_annotations")
      .upsert(annotationRows, { onConflict: "user_id,transaction_id" });

    if (upsertError) {
      await auditBatchFailure(userId, auditContext, appliedCount, "transaction_annotations");
      throw upsertError;
    }
    appliedCount += annotationRows.length;
  }

  // B. Persist merchant renaming to transactions table (grouped by target merchant name)
  const annotatedIds = new Set(annotationRows.map((a) => a.transaction_id));
  const merchantEntries = groupMerchantRenames(modifiedItems);
  return applyMerchantRenames(merchantEntries, userId, annotatedIds, auditContext, appliedCount);
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof Response) return auth;
  const { user, supabase } = auth;

  if (!(await checkRateLimit(`rules:batch:${user.id}`, 30, 3600))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: BatchRulesRequest;
  try {
    body = (await req.json()) as BatchRulesRequest;
  } catch {
    return badRequest("Invalid JSON body");
  }

  const dryRun = body.dryRun !== false;

  const rulesResult = await loadUserRules(supabase, user.id);
  if (rulesResult instanceof Response) return rulesResult;
  const rulesToRun = rulesResult;

  if (rulesToRun.length === 0) {
    return NextResponse.json({
      success: true,
      dryRun,
      totalEvaluated: 0,
      matchedCount: 0,
      modifiedCount: 0,
      appliedCount: 0,
      preview: [],
      message: "No active rules to apply.",
    });
  }

  const candidatesResult = await fetchCandidateTransactions(supabase, user.id);
  if (candidatesResult instanceof Response) return candidatesResult;
  const candidates = candidatesResult;

  const simulation = simulateRulesBatch(rulesToRun, candidates);

  if (dryRun) {
    const preview = simulation.results
      .filter((r) => r.modified)
      .slice(0, 50)
      .map((r) => ({
        transactionId: r.transactionId,
        original: r.original,
        updated: r.updated,
        matchedRuleId: r.matchedRuleId,
      }));

    return NextResponse.json({
      success: true,
      dryRun: true,
      totalEvaluated: simulation.totalEvaluated,
      matchedCount: simulation.matchedCount,
      modifiedCount: simulation.modifiedCount,
      preview,
    });
  }

  let historyRuns: { id: string; rule_id: string }[] = [];
  try {
    if (isFeatureEnabled("ruleRunHistory")) historyRuns = await beginLegacyRuleRuns(createServiceClient(), user.id, rulesToRun, simulation);
    const clientIp = getClientIp(req);
    await writeAudit({
      userId: user.id,
      action: "rules_batch_applied",
      ip: clientIp,
      metadata: {
        phase: "attempt",
        totalEvaluated: simulation.totalEvaluated,
        matchedCount: simulation.matchedCount,
        modifiedCount: simulation.modifiedCount,
      },
    });

    const appliedCount = await applyBatchLivePersistence(
      simulation.results.filter((r) => r.modified),
      supabase,
      user.id,
      {
        ip: clientIp,
        totalEvaluated: simulation.totalEvaluated,
        matchedCount: simulation.matchedCount,
      },
    );

    if (historyRuns.length) await finishLegacyRuleRuns(createServiceClient(), user.id, historyRuns, simulation, "success");
    invalidateDashboardCache(user.id);
    await writeAudit({
      userId: user.id,
      action: "rules_batch_applied",
      ip: clientIp,
      metadata: {
        phase: "result",
        totalEvaluated: simulation.totalEvaluated,
        matchedCount: simulation.matchedCount,
        appliedCount,
      },
    });

    return NextResponse.json({
      success: true,
      dryRun: false,
      totalEvaluated: simulation.totalEvaluated,
      matchedCount: simulation.matchedCount,
      modifiedCount: simulation.modifiedCount,
      appliedCount,
    });
  } catch (error) {
    if (historyRuns.length) {
      try { await finishLegacyRuleRuns(createServiceClient(), user.id, historyRuns, simulation, "failed"); }
      catch (historyError) { return errorResponse("rules.batch.history", new AggregateError([error, historyError], "Rule history update failed")); }
    }
    return errorResponse("rules.batch.post", error);
  }
}
