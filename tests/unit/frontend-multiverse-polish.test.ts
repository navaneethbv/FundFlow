import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import Tabs from "@/components/ui/Tabs";
import DropdownButton from "@/components/ui/DropdownButton";
import Modal from "@/components/ui/Modal";
import ProgressBar from "@/components/ui/ProgressBar";
import SegmentedControl from "@/components/ui/SegmentedControl";
import RegisterRow from "@/components/ui/RegisterRow";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import MobileNavigation from "@/components/shell/MobileNavigation";
import SidebarShell from "@/components/shell/SidebarShell";
import RestoreSection from "@/components/settings/RestoreSection";

describe("Frontend Multiverse Polish: Motion & Keyframe Contracts", () => {
  it("defines micro-interaction keyframes in globals.css", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain("@keyframes fade-in");
    expect(css).toContain("@keyframes scale-in");
    expect(css).toContain("@keyframes slide-in-right");
    expect(css).toContain("@keyframes pulse-subtle");
    expect(css).toContain("@keyframes modal-pop-in");
    expect(css).toContain("@keyframes sheet-slide-up");
    expect(css).toContain("@keyframes dropdown-pop-in");
    expect(css).toContain("@keyframes shimmer-wave");
  });

  it("defines animation utility classes and respects reduced motion", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(".animate-fade-in");
    expect(css).toContain(".animate-scale-in");
    expect(css).toContain(".animate-slide-in-right");
    expect(css).toContain(".animate-pulse-subtle");
    expect(css).toContain(".animate-modal-pop");
    expect(css).toContain(".animate-sheet-slide");
    expect(css).toContain(".animate-dropdown");
    expect(css).toContain(".animate-shimmer");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("animation-duration: 0.01ms !important");
  });
});

describe("Frontend Multiverse Polish: Tabs ARIA & Micro-physics", () => {
  it("renders with default and custom aria-label landmark", () => {
    const defaultHtml = renderToStaticMarkup(
      createElement(Tabs, {
        items: [
          { label: "Overview", href: "/reports", active: true },
          { label: "Income", href: "/reports?tab=income", active: false },
        ],
      }),
    );
    expect(defaultHtml).toContain('<nav aria-label="Section navigation"');

    const customHtml = renderToStaticMarkup(
      createElement(Tabs, {
        ariaLabel: "Report categories",
        items: [{ label: "All", href: "/reports", active: true }],
      }),
    );
    expect(customHtml).toContain('<nav aria-label="Report categories"');
  });

  it("sets aria-current='page' on active tab and uses quiet color transitions without scale bounce", () => {
    const html = renderToStaticMarkup(
      createElement(Tabs, {
        items: [
          { label: "Active", href: "/tab1", active: true },
          { label: "Inactive", href: "/tab2", active: false },
        ],
      }),
    );
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("transition-colors");
    expect(html).not.toContain("active:scale");
  });
});

describe("Frontend Multiverse Polish: DropdownButton Semantics & Motion", () => {
  it("includes aria-haspopup on trigger and quiet color transitions", () => {
    const html = renderToStaticMarkup(
      createElement(DropdownButton, {
        label: "Timeframe",
        items: [{ label: "1 month", href: "/reports?m=1" }],
      }),
    );
    expect(html).toContain('aria-haspopup="true"');
    expect(html).toContain("transition-colors");
    expect(html).not.toContain("active:scale");
  });

  it("renders closed trigger with haspopup semantics and no menu role", () => {
    const html = renderToStaticMarkup(
      createElement(DropdownButton, {
        label: "Timeframe",
        items: [{ label: "1 month", href: "/reports?m=1" }],
      }),
    );
    expect(html).toContain('aria-haspopup="true"');
    expect(html).not.toContain('role="menu"');
    expect(html).not.toContain('role="list"');
  });
});

describe("Frontend Multiverse Polish: Modal Bottom Sheet Affordance & Motion", () => {
  it("renders mobile grab handle and animate-sheet-slide for sheet placement", () => {
    const html = renderToStaticMarkup(
      createElement(
        Modal,
        {
          open: true,
          onClose: () => undefined,
          placement: "sheet",
          ariaLabel: "Filter drawer",
        },
        createElement("div", null, "Sheet Content"),
      ),
    );
    expect(html).toContain("animate-sheet-slide");
    expect(html).toContain("sm:animate-modal-pop");
    expect(html).toContain("h-1 w-10 shrink-0 rounded-full bg-panel-border sm:hidden");
  });

  it("renders animate-modal-pop for centered placement without sheet grab handle", () => {
    const html = renderToStaticMarkup(
      createElement(
        Modal,
        {
          open: true,
          onClose: () => undefined,
          placement: "center",
          ariaLabel: "Center dialog",
        },
        createElement("div", null, "Modal Content"),
      ),
    );
    expect(html).toContain("animate-modal-pop");
    expect(html).not.toContain("animate-sheet-slide");
    expect(html).not.toContain("sm:hidden");
  });
});

describe("Frontend Multiverse Polish: ProgressBar Shimmer", () => {
  it("renders shimmer wave element when shimmer prop is enabled", () => {
    const htmlWithShimmer = renderToStaticMarkup(
      createElement(ProgressBar, {
        percent: 75,
        shimmer: true,
      }),
    );
    expect(htmlWithShimmer).toContain("animate-shimmer");

    const htmlWithoutShimmer = renderToStaticMarkup(
      createElement(ProgressBar, {
        percent: 75,
        shimmer: false,
      }),
    );
    expect(htmlWithoutShimmer).not.toContain("animate-shimmer");
  });
});

describe("Frontend Multiverse Polish: Interactive Primitives & Navigation", () => {
  it("SegmentedControl uses quiet color transitions without scale bounce", () => {
    const html = renderToStaticMarkup(
      createElement(SegmentedControl, {
        ariaLabel: "View Mode",
        items: [
          { label: "Grid", href: "/view?mode=grid", active: true },
          { label: "List", href: "/view?mode=list", active: false },
        ],
      }),
    );
    expect(html).toContain("transition-colors");
    expect(html).not.toContain("active:scale");
  });

  it("RegisterRow provides quiet hover transition and rounded-field styling", () => {
    const html = renderToStaticMarkup(
      createElement(RegisterRow, {
        index: 0,
        merchant: "Supermarket",
        date: "2026-09-01",
        amount: -45.5,
      }),
    );
    expect(html).toContain("rounded-field");
    expect(html).toContain("transition-colors");
    expect(html).not.toContain("active:scale-[0.99]");
  });

  it("EmptyState supports hover transition and accent border highlight", () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        title: "No transactions yet",
        description: "Connect your bank to begin syncing.",
      }),
    );
    expect(html).toContain("hover:border-accent/30");
    expect(html).toContain("transition-all");
  });

  it("MobileNavigation renders a collapsed trigger with dialog disclosure semantics", () => {
    const html = renderToStaticMarkup(
      createElement(MobileNavigation, {
        items: [
          { key: "dashboard", label: "Dashboard", href: "/", category: "primary" },
          { key: "settings", label: "Settings", href: "/settings", category: "manage" },
        ],
        active: "dashboard",
      }),
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-haspopup="dialog"');
  });

  it("SidebarShell renders the collapse transition and active press feedback", () => {
    const shellProps = {
      utilityIcons: null,
      bottomBlock: null,
      mobileNav: null,
    } as ComponentProps<typeof SidebarShell>;
    const html = renderToStaticMarkup(
      createElement(SidebarShell, shellProps, createElement("div", null, "Sidebar content")),
    );
    expect(html).toContain("duration-200");
    expect(html).toContain("active:scale-95");
  });

  it("Input and Select components provide hover and disabled accessibility classes", () => {
    const inputHtml = renderToStaticMarkup(createElement(Input, { disabled: true }));
    expect(inputHtml).toContain("disabled:cursor-not-allowed");
    expect(inputHtml).toContain("disabled:opacity-50");
    expect(inputHtml).toContain("hover:border-panel-border/80");

    const selectHtml = renderToStaticMarkup(
      createElement(Select, { disabled: true }, createElement("option", null, "Option")),
    );
    expect(selectHtml).toContain("disabled:cursor-not-allowed");
    expect(selectHtml).toContain("disabled:opacity-50");
    expect(selectHtml).toContain("hover:border-panel-border/80");
  });
});

describe("Backup restore entry point", () => {
  it("lets a user preview a selected archive from the initial stage", () => {
    const html = renderToStaticMarkup(createElement(RestoreSection));

    expect(html).toContain("Preview restore");
    expect(html).toContain('type="password"');
  });
});
