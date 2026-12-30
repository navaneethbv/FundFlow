import { createClient } from "@/lib/supabase/server";
import { getUnreadNotificationCount } from "@/lib/notifications";
import NotificationDrawer from "./NotificationDrawer";

export default async function NotificationsBell() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const unread = user ? await getUnreadNotificationCount(supabase, user.id) : 0;

  if (!user) return null;
  return <NotificationDrawer ownerId={user.id} unread={unread} href="/notifications" />;
}
