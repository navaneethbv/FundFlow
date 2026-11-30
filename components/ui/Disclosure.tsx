import type { ReactNode } from "react";

/** Native disclosure keeps secondary workflows reachable without a client bundle. */
export default function Disclosure({ title, open = false, children }: Readonly<{
  title: string; open?: boolean; children: ReactNode;
}>) {
  return <details open={open} className="rounded-card bg-panel shadow-card">
    <summary className="flex min-h-11 pointer-fine:min-h-9 cursor-pointer items-center px-4 py-2 text-sm font-medium focus-visible:outline-2">{title}</summary>
    <div className="space-y-3 px-4 pb-4 pt-1">{children}</div>
  </details>;
}
