import SearchButton from "@/components/shell/SearchButton";
import Link from "next/link";
import { cookies } from "next/headers";
import { cn } from "@/lib/cn";
import { SIDEBAR_COLLAPSED_COOKIE } from "@/lib/sidebar-collapsed-cookie";
import { getEnabledNavItems, type AppShellActive, type NavItemDefinition } from "@/components/shell/nav-model";
import AskAiLowerRailLink from "@/components/shell/AskAiLowerRailLink";
import MobileNavigation from "@/components/shell/MobileNavigation";
import SidebarShell from "@/components/shell/SidebarShell";
import SidebarUtilityIcons from "@/components/shell/SidebarUtilityIcons";
import UserMenu from "@/components/shell/UserMenu";
import LinkPendingIndicator from "@/components/ui/LinkPendingIndicator";
import { createClient } from "@/lib/supabase/server";
import { countUnreviewedStreams } from "@/lib/recurring-page";
import { resolveDisplayName } from "@/lib/greeting";
import type { DashboardPrefs } from "@/components/settings/DashboardPrefsSection";
import DisplayPrefsApplier from "@/components/shell/DisplayPrefsApplier";
import { parseDisplayPrefs, type DisplayPrefs } from "@/components/settings/settings-nav";

export type { AppShellActive };

function NavLink({
  item,
  active,
  compact = false,
  badge,
}: Readonly<{
  item: NavItemDefinition;
  active: AppShellActive;
  compact?: boolean;
  badge?: number;
}>) {
  const Icon = item.icon;
  const isActive =
    item.key === active ||
    (item.key === "dashboard" &&
      ["overview", "monitor", "plan", "wealth"].includes(active));

  return (
    <Link
      href={item.href}
      prefetch={false}
      title={item.label}
      aria-label={badge && badge > 0 ? `${item.label}, ${badge} to review` : undefined}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "mb-0.5 inline-flex items-center gap-3 rounded-field text-base font-normal transition-colors duration-150 focus-visible:outline-2",
        compact
          ? "min-h-11 shrink-0 px-3 py-2"
          : "h-10 w-full px-3 md:justify-center md:px-0 lg:justify-start lg:px-3 group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:px-0",
        isActive
          ? // Neutral fill, no brand colour: the active page is marked by
            // surface tone alone.
            "bg-foreground/15 text-foreground"
          : "text-foreground/90 hover:bg-panel-hover hover:text-foreground",
      )}
    >
      <Icon aria-hidden className="h-4 w-4 shrink-0" />
      <span
        className={
          compact
            ? ""
            : "md:sr-only lg:not-sr-only group-data-[collapsed=true]/sidebar:sr-only"
        }
      >
        {item.label}
      </span>
      <LinkPendingIndicator />
      {!!badge && badge > 0 && (
        <span
          aria-hidden
          className="ml-auto hidden h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.6rem] font-bold text-danger-foreground lg:flex group-data-[collapsed=true]/sidebar:hidden"
        >
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </Link>
  );
}

export default async function AppSidebar({
  active,
  email,
  skeleton = false,
}: Readonly<{ active: AppShellActive; email?: string | null; skeleton?: boolean }>) {
  const enabledItems = getEnabledNavItems();

  const primaryItems = enabledItems.filter((i) => i.category === "primary");
  const secondary = new Set(["debt", "planning", "advice"]);
  const planningItems = enabledItems.filter(item => item.category === "planning" && !secondary.has(item.key));
  const manageItems = enabledItems.filter(item => item.category === "manage" || secondary.has(item.key));

  const cookieStore = await cookies();
  const cookieCollapsed = cookieStore.get(SIDEBAR_COLLAPSED_COOKIE)?.value === "true";
  let initialCollapsed = cookieCollapsed;
  let displayName = resolveDisplayName({ email });
  let avatarUrl: string | null = null;
  let unreviewedRecurringCount = 0;
  let displayPrefs: DisplayPrefs | null = null;

  // A loading.tsx fallback (RouteSkeleton) mounts this same shell so
  // navigation never unmounts the frame, but it must paint instantly — so it
  // skips every Supabase round trip below and renders with the cookie-backed
  // collapse state (0 round-trips) plus fallback values already used for a
  // signed-out user. The real page (skeleton=false) resolves collapse state,
  // identity, and the recurring badge count in one extra round trip, same as
  // before.
  if (!skeleton) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("dashboard_prefs, display_prefs, display_name, full_name, avatar_path")
        .eq("id", user.id)
        .maybeSingle();
      const dashboardPrefs = (profile?.dashboard_prefs ?? {}) as DashboardPrefs;
      displayPrefs = parseDisplayPrefs(profile?.display_prefs);
      if (typeof dashboardPrefs.sidebarCollapsed === "boolean") {
        initialCollapsed = dashboardPrefs.sidebarCollapsed === true;
      }
      displayName = resolveDisplayName({
        displayName: profile?.display_name as string | null,
        fullName: profile?.full_name as string | null,
        email,
      });
      if (profile?.avatar_path) {
        const { data: signed } = await supabase.storage
          .from("avatars")
          .createSignedUrl(profile.avatar_path as string, 3600);
        avatarUrl = signed?.signedUrl ?? null;
      }

      const { data: reviewRows } = await supabase
        .from("recurring_streams")
        .select("is_active,status,dismissed_at,reviewed_at")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .eq("status", "MATURE")
        .is("dismissed_at", null)
        .is("reviewed_at", null);
      unreviewedRecurringCount = countUnreviewedStreams(
        (reviewRows ?? []).map((row) => ({
          isActive: row.is_active,
          status: row.status,
          dismissedAt: row.dismissed_at,
          reviewedAt: row.reviewed_at,
        })),
      );
    }
  }

  const badgeFor = (item: NavItemDefinition): number | undefined =>
    item.key === "recurring" ? unreviewedRecurringCount : undefined;

  return (
    <>
      {displayPrefs && <DisplayPrefsApplier prefs={displayPrefs} />}
      <SidebarShell
        initialCollapsed={initialCollapsed}
        utilityIcons={<SidebarUtilityIcons skeleton={skeleton} />}
        bottomBlock={<UserMenu displayName={displayName} email={email} avatarUrl={avatarUrl} />}
        mobileNav={
          <MobileNavigation
            active={active}
            items={enabledItems.map((item) => ({
              key: item.key,
              label: item.label,
              href: item.href,
              category: item.category,
              badge: badgeFor(item),
            }))}
          />
        }
      >
        <SearchButton />
        <nav aria-label="Primary">
          {primaryItems.filter(item => item.key === "dashboard").map(item => (
            <NavLink key={item.key} item={item} active={active} />
          ))}
          {!skeleton && <AskAiLowerRailLink />}
          {primaryItems.filter(item => item.key !== "dashboard").map(item => (
            <NavLink key={item.key} item={item} active={active} />
          ))}
          <p className="sr-only">Planning</p>
          {planningItems.map(item => (
            <NavLink key={item.key} item={item} active={active} badge={badgeFor(item)} />
          ))}
          <details open={manageItems.some(item => item.key === active)}
            className="hidden lg:block group-data-[collapsed=true]/sidebar:hidden">
            <summary className="cursor-pointer rounded-field px-3 py-2 text-muted hover:bg-panel-hover">More</summary>
            {manageItems.map(item => <NavLink key={item.key} item={item} active={active} />)}
          </details>
          <div className="lg:hidden group-data-[collapsed=true]/sidebar:block">
            <p className="sr-only">Manage</p>
            {manageItems.map(item => <NavLink key={item.key} item={item} active={active} />)}
          </div>
        </nav>
      </SidebarShell>
    </>
  );
}
