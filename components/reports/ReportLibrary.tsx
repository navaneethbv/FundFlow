"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import SavedReportsSection, { type SavedReport } from "@/components/reports/SavedReportsSection";
import type { ReportFilters } from "@/lib/reports";

export default function ReportLibrary({ reports, filters }: Readonly<{
  reports: SavedReport[];
  filters: ReportFilters;
}>) {
  const [mode, setMode] = useState<"save" | "manage" | null>(null);
  function close() {
    setMode(null);
  }

  return (
    <>
      <Button type="button" variant="secondary" aria-haspopup="dialog" onClick={() => { setMode("manage"); }}>
        Saved reports ({reports.length})
      </Button>
      <Button type="button" aria-haspopup="dialog" onClick={() => { setMode("save"); }}>Save</Button>
      <Modal open={mode !== null} onClose={close} placement="sheet" ariaLabel={mode === "save" ? "Save report" : "Saved reports"} className="max-w-2xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted">{filters.start} – {filters.end}</span>
          <Button type="button" variant="ghost" onClick={close}>Done</Button>
        </div>
        <SavedReportsSection
          reports={reports}
          currentFilters={filters}
          mode={mode ?? "manage"}
          onDone={close}
        />
      </Modal>
    </>
  );
}
