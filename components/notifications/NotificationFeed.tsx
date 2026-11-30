"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Panel from "@/components/ui/Panel";
import FormMessage from "@/components/ui/FormMessage";
import { formatTimestampUtc } from "@/lib/format-date";

export interface NotificationRow {
  id: string;
  type: string;
  severity: "info" | "success" | "warning" | "danger";
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export default function NotificationFeed({ initialNotifications }: Readonly<{ initialNotifications: NotificationRow[] }>) {
  const supabase = createClient();
  const [readOverrides, setReadOverrides] = useState<Record<string, string>>({});
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const notifications = initialNotifications.map((notification) => {
    if (notification.id in readOverrides) {
      return { ...notification, read_at: readOverrides[notification.id] };
    }
    return notification;
  });

  const unreadIds = notifications.filter((n) => !n.read_at).map((n) => n.id);

  async function markRead(id: string) {
    setError(null);
    const readAt = new Date().toISOString();
    setReadOverrides((prev) => ({ ...prev, [id]: readAt }));
    const { error: updateError } = await supabase.from("notifications").update({ read_at: readAt }).eq("id", id);
    if (updateError) {
      setReadOverrides((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setError(updateError.message);
    }
  }

  async function markAllRead() {
    if (unreadIds.length === 0) return;
    setError(null);
    setMarkingAll(true);
    const readAt = new Date().toISOString();
    const patch: Record<string, string> = {};
    for (const id of unreadIds) patch[id] = readAt;
    setReadOverrides((prev) => ({ ...prev, ...patch }));
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ read_at: readAt })
      .in("id", unreadIds);
    if (updateError) {
      setReadOverrides((prev) => {
        const next = { ...prev };
        for (const id of unreadIds) delete next[id];
        return next;
      });
      setError(updateError.message);
    }
    setMarkingAll(false);
  }

  return (
    <Panel
      title="Recent notifications"
      eyebrow="Activity feed"
      padding="lg"
      action={
        unreadIds.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            loading={markingAll}
            onClick={() => void markAllRead()}
          >
            Mark all read
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-3">
        {notifications.map((notification) => (
          <article key={notification.id} className="rounded-field border border-panel-border bg-panel-2 p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-medium">{notification.title}</h3>
                  <Badge tone={notification.read_at || notification.severity === "info" ? "neutral" : notification.severity}>
                    {notification.read_at ? "read" : notification.severity}
                  </Badge>
                </div>
                <p className="mt-1 text-sm leading-6 text-muted">{notification.body}</p>
                <time className="mt-2 block text-xs text-muted" dateTime={notification.created_at}>
                  {formatTimestampUtc(notification.created_at)}
                </time>
              </div>
              {!notification.read_at && (
                <Button variant="ghost" size="sm" type="button" onClick={() => markRead(notification.id)}>Mark read</Button>
              )}
            </div>
          </article>
        ))}
        {notifications.length === 0 && (
          <div className="rounded-field border border-dashed border-panel-border px-4 py-8 text-center">
            <p className="text-sm font-semibold">You are all caught up.</p>
            <p className="mt-1 text-xs text-muted">New budget, bank, goal, and cash-flow signals will appear here.</p>
          </div>
        )}
      </div>
      <FormMessage message={error} />
    </Panel>
  );
}
