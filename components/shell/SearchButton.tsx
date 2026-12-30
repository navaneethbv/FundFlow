"use client";

import { Search } from "@/components/ui/icons";
import { OPEN_COMMAND_PALETTE_EVENT } from "@/components/shell/command-palette-events";

export default function SearchButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT))}
      aria-label="Search (Cmd+K)"
      title="Search (Cmd+K)"
      className="mb-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-panel text-muted lg:justify-start lg:px-3 group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:px-0 transition-colors duration-150 hover:bg-panel-hover hover:text-foreground focus-visible:outline-2"
    >
      <Search aria-hidden className="h-4 w-4" />
      <span className="hidden lg:inline group-data-[collapsed=true]/sidebar:hidden">Search…</span>
      <kbd className="ml-auto hidden text-xs group-hover/sidebar:lg:inline group-data-[collapsed=true]/sidebar:invisible group-data-[collapsed=true]/sidebar:absolute">⌘K</kbd>
    </button>
  );
}
