"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

type Panel = "none" | "edit" | "columns";

/**
 * The row of toolbar triggers above the ledger table — "Edit multiple" and
 * "Columns" collapse `BulkTagBar`/`ColumnsMenu` behind a pill trigger
 * instead of showing both bars unconditionally, matching Monarch's compact
 * toolbar. Both panels are passed in as already-rendered nodes (built in the
 * server page) rather than imported here, so this stays a thin client
 * shell around server-fetched content — the standard Server/Client
 * composition pattern, not a prop a Client Component could construct itself.
 */
export default function TableToolbar({
  bulkTagBar,
  bulkEditBar,
  columnsMenu,
  sortMenu,
  reviewControls,
  bulkEditEnabled = false,
}: Readonly<{
  bulkTagBar: React.ReactNode;
  bulkEditBar?: React.ReactNode;
  columnsMenu?: React.ReactNode;
  sortMenu?: React.ReactNode;
  reviewControls?: React.ReactNode;
  bulkEditEnabled?: boolean;
}>) {
  const [open, setOpen] = useState<Panel>("none");

  function toggle(panel: Panel) {
    setOpen((current) => (current === panel ? "none" : panel));
  }

  function triggerClass(panel: Panel) {
    return cn(
      "inline-flex min-h-11 pointer-fine:min-h-9 items-center gap-1.5 whitespace-nowrap rounded-field border px-3.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-2",
      open === panel
        ? "border-panel-border bg-panel-2 text-foreground"
        : "border-panel-border bg-panel text-foreground shadow-sm hover:bg-panel-hover",
    );
  }

  return (
    <div className="border-b border-panel-border px-4 py-2 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {reviewControls}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sortMenu}
          {!bulkEditEnabled && (
            <button
              type="button"
              aria-expanded={open === "edit"}
              onClick={() => toggle("edit")}
              className={triggerClass("edit")}
            >
              Edit multiple
            </button>
          )}
          {columnsMenu && (
            <button
              type="button"
              aria-expanded={open === "columns"}
              onClick={() => toggle("columns")}
              className={triggerClass("columns")}
            >
              Columns
            </button>
          )}
        </div>
      </div>
      {bulkEditBar}
      {open === "edit" && !bulkEditEnabled && <div className="mt-3 space-y-2">{bulkTagBar}</div>}
      {open === "columns" && columnsMenu && <div className="mt-3">{columnsMenu}</div>}
    </div>
  );
}
