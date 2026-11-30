import { createClient } from "@/lib/supabase/server";
import { isAskAiAvailable } from "@/lib/ai-gate";
import AskAiButton from "@/components/shell/AskAiButton";

export default async function AskAiLowerRailLink() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await isAskAiAvailable(supabase, user.id))) return null;

  return <AskAiButton />;
}
