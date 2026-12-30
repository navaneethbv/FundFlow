/**
 * The dashboard widget registry and its preference schema.
 *
 * Preferences live in `profiles.dashboard_prefs`, a client-writable JSON column
 * that predates widgets and is shared with the sidebar-collapse flag and the
 * old hide-a-section toggles. Phase 8 adds a `widgets` key alongside them
 * rather than taking the column over, so no migration is needed and nothing
 * else that writes the column is disturbed.
 *
 * Everything here is pure. `normalizeWidgetPrefs` is deliberately total: it
 * takes `unknown` and always returns a usable layout, because the alternative
 * is a dashboard that renders nothing when the column holds something
 * unexpected.
 */

export const WIDGET_KEYS = [
  "yearInMoney",
  "budget",
  "spendingCompare",
  "netWorth",
  "transactions",
  "recurring",
  "goals",
  "investments",
] as const;

export type WidgetKey = (typeof WIDGET_KEYS)[number];

export const WIDGET_SIZE_KEYS = ["compact", "standard", "expanded"] as const;
export type WidgetSize = (typeof WIDGET_SIZE_KEYS)[number];

export interface WidgetSizePreference {
  key: WidgetKey;
  size: WidgetSize;
}

export interface DashboardWidgetPrefs {
  order: WidgetKey[];
  hidden: WidgetKey[];
  /** Optional for compatibility with the pre-13.3 preference shape. */
  sizes?: WidgetSizePreference[];
}

export const DEFAULT_WIDGET_ORDER: WidgetKey[] = [...WIDGET_KEYS];
export const DEFAULT_WIDGET_SIZES: WidgetSizePreference[] = WIDGET_KEYS.map((key) => ({
  key,
  size: "standard",
}));

const KEY_SET = new Set<string>(WIDGET_KEYS);

/**
 * Legacy hide-flags that map one-to-one onto a widget. Only `hideRecent`
 * qualifies: it hid the recent-activity list, which is exactly what the
 * transactions widget shows. The others (`hideBreakdowns`, `hideBillCalendar`,
 * `hideWhatIf`, `hideDebt`) hid parts of the Monitor and Plan views that have
 * no single widget equivalent, so translating them would be guessing at intent.
 * Those views still exist and still honour their own flags.
 */
const LEGACY_WIDGET_FLAGS: Record<string, WidgetKey> = {
  hideRecent: "transactions",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Valid widget keys from an unknown array, in order, without duplicates. */
function widgetKeyList(value: unknown): WidgetKey[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<WidgetKey>();
  for (const entry of value) {
    if (typeof entry === "string" && KEY_SET.has(entry)) {
      seen.add(entry as WidgetKey);
    }
  }
  return [...seen];
}

function widgetSize(value: unknown): WidgetSize | null {
  return typeof value === "string" && WIDGET_SIZE_KEYS.includes(value as WidgetSize)
    ? (value as WidgetSize)
    : null;
}

function normalizeWidgetSizes(value: unknown): WidgetSizePreference[] {
  const stored = Array.isArray(value) ? value : [];
  return WIDGET_KEYS.map((key) => {
    const entry = stored.find(
      (candidate) => isRecord(candidate) && candidate.key === key,
    );
    const size = isRecord(entry) ? widgetSize(entry.size) : null;
    return { key, size: size ?? "standard" };
  });
}

export function normalizeWidgetPrefs(raw: unknown): DashboardWidgetPrefs {
  const root = isRecord(raw) ? raw : {};
  const widgets = isRecord(root.widgets) ? root.widgets : null;

  const storedOrder = widgets ? widgetKeyList(widgets.order) : null;
  // Any widget missing from a stored order is appended rather than dropped, so
  // a release that adds a widget shows it instead of hiding it from everyone
  // who ever saved a layout.
  const order: WidgetKey[] = storedOrder
    ? [...storedOrder, ...DEFAULT_WIDGET_ORDER.filter((key) => !storedOrder.includes(key))]
    : [...DEFAULT_WIDGET_ORDER];

  let hidden = widgets ? widgetKeyList(widgets.hidden) : null;
  if (!widgets) {
    // No widgets block at all: fall back to the legacy flags so a user who
    // turned something off before Phase 8 does not find it switched back on.
    const legacy = Object.entries(LEGACY_WIDGET_FLAGS)
      .filter(([flag]) => root[flag] === true)
      .map(([, key]) => key);
    hidden = legacy.length > 0 ? legacy : [];
  }

  return {
    order,
    hidden: hidden ?? [],
    sizes: normalizeWidgetSizes(widgets?.sizes),
  };
}

export function getWidgetSize(
  prefs: DashboardWidgetPrefs,
  key: WidgetKey,
): WidgetSize {
  return prefs.sizes?.find((entry) => entry.key === key)?.size ?? "standard";
}

export function withWidgetSize(
  prefs: DashboardWidgetPrefs,
  key: WidgetKey,
  size: WidgetSize,
): DashboardWidgetPrefs {
  const sizes = WIDGET_KEYS.map((widgetKey) => ({
    key: widgetKey,
    size: widgetKey === key ? size : getWidgetSize(prefs, widgetKey),
  }));
  return { ...prefs, sizes };
}

/** The widgets to render, in order. */
export function visibleWidgets(prefs: DashboardWidgetPrefs): WidgetKey[] {
  const hidden = new Set(prefs.hidden);
  return prefs.order.filter((key) => !hidden.has(key));
}

export type WidgetColumn = "left" | "right";

export interface WidgetDefinition {
  key: WidgetKey;
  label: string;
  /** One line explaining what the widget shows, used by the customize drawer. */
  hint: string;
  /**
   * Which side of the dashboard's asymmetric two-column grid this widget
   * renders in — a fixed placement matching Monarch's own layout (left:
   * Budget/Net worth/Goals; right: Spending/Transactions/Recurring/
   * Investments), not a free per-user choice. A user's saved `order` still
   * controls arrangement *within* a column; it can no longer move a widget
   * across the left/right split, the same way it never controlled a
   * widget's card styling.
   */
  column: WidgetColumn;
}

export const WIDGET_DEFINITIONS: Record<WidgetKey, WidgetDefinition> = {
  yearInMoney: {
    key: "yearInMoney",
    label: "Your Year in Money",
    hint: "Open your personal annual recap",
    column: "left",
  },
  budget: {
    key: "budget",
    label: "Budget",
    hint: "Planned against actual for this month",
    column: "left",
  },
  spendingCompare: {
    key: "spendingCompare",
    label: "Spending vs last month",
    hint: "Cumulative spend, day by day",
    column: "right",
  },
  netWorth: {
    key: "netWorth",
    label: "Net worth",
    hint: "Assets minus liabilities over time",
    column: "left",
  },
  transactions: {
    key: "transactions",
    label: "Recent transactions",
    hint: "The latest activity across accounts",
    column: "right",
  },
  recurring: {
    key: "recurring",
    label: "Recurring",
    hint: "What is due in the next seven days",
    column: "right",
  },
  goals: {
    key: "goals",
    label: "Goals",
    hint: "Progress toward each target",
    column: "left",
  },
  investments: {
    key: "investments",
    label: "Investments",
    hint: "Holdings and allocation",
    column: "right",
  },
};

/**
 * Merge a widget layout back into the wider prefs object without disturbing the
 * sibling keys (`sidebarCollapsed`, the legacy hide flags, hidden account ids).
 * The column has several independent writers, so a blind overwrite would
 * silently discard whichever one wrote last.
 */
export function mergeWidgetPrefs(
  existing: unknown,
  widgets: DashboardWidgetPrefs,
): Record<string, unknown> {
  return { ...(isRecord(existing) ? existing : {}), widgets };
}
