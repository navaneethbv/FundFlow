"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Bell } from "@/components/ui/icons";
import DetailPane from "@/components/ui/DetailPane";
import { createClient } from "@/lib/supabase/client";
import { formatTimestampUtc } from "@/lib/format-date";
import type { NotificationRow } from "@/components/notifications/NotificationFeed";

type Preview = Pick<NotificationRow, "id" | "title" | "body" | "created_at">;
type Filter = "Unread" | "Read";

function RecentAlerts({ ownerId, filter }: Readonly<{ ownerId: string; filter: Filter }>) {
  const [rows, setRows] = useState<Preview[] | "error" | null>(null);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const query = createClient().from("notifications")
          .select("id,title,body,created_at").eq("user_id", ownerId);
        const filtered = filter === "Unread" ? query.is("read_at", null) : query.not("read_at", "is", null);
        const { data, error } = await filtered.order("created_at", { ascending: false })
          .order("id", { ascending: false }).limit(20);
        if (active) setRows(error ? "error" : data);
      } catch {
        if (active) setRows("error");
      }
    }
    void load();
    return () => { active = false; };
  }, [ownerId, filter]);

  if (rows === null) return <output>Loading notifications…</output>;
  if (rows === "error") return <p role="alert">Unable to load notifications. Reopen to retry.</p>;
  if (!rows.length) return <output>No {filter.toLowerCase()} notifications.</output>;
  return (
    <ul className="divide-y divide-panel-border">
      {rows.map(row => (
        <li key={row.id} className="break-words py-4">
          <time className="text-xs text-muted" dateTime={row.created_at}>{formatTimestampUtc(row.created_at)}</time>
          <h3 data-money className="my-1 font-semibold">{row.title}</h3>
          <p data-money className="text-sm">{row.body}</p>
        </li>
      ))}
    </ul>
  );
}

export default function NotificationDrawer({ ownerId, unread, href }: Readonly<{
  ownerId: string; unread: number; href: string;
}>) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("Unread");
  const titleId = useId();
  return (
    <>
      <button
        type="button" aria-haspopup="dialog" onClick={() => { setOpen(true); }}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-panel-hover hover:text-foreground focus-visible:outline-2"
      >
        <Bell aria-hidden className="h-4 w-4" />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.6rem] font-bold text-danger-foreground"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      <DetailPane open={open} titleId={titleId} closeLabel="Close notifications" onClose={() => { setOpen(false); }}>
        <h2 id={titleId} className="text-xl font-semibold">Notifications</h2>
        <Link href={href} onClick={() => { setOpen(false); }} className="inline-flex min-h-11 items-center text-sm font-medium underline">
          Manage notifications and settings
        </Link>
        <div className="my-3 flex gap-1">
          {(["Unread", "Read"] as const).map(label => (
            <button type="button" key={label} aria-pressed={label === filter}
              className="min-h-11 rounded-full px-4 text-sm font-medium hover:bg-panel-hover aria-pressed:bg-panel-2"
              onClick={() => { setFilter(label); }}>{label}</button>
          ))}
        </div>
        <p className="mb-3 text-xs text-muted">Up to 20 most recent notifications</p>
        <RecentAlerts key={filter} ownerId={ownerId} filter={filter} />
      </DetailPane>
    </>
  );
}
