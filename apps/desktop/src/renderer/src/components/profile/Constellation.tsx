import { useMemo, useState, type JSX } from "react";
import { Grid3x3, List, Plus, Search, X } from "lucide-react";
import type { ProfileSummary, ActivityEvent } from "../../types";
import { Kbd } from "../atoms";
import { ProfileTile, deriveTileState, type TileData, type TileState } from "./ProfileTile";
import { ProfileTable } from "./ProfileTable";
import { usePersistedState } from "../../lib/persisted";
import { cn } from "../../lib/cn";

type ViewMode = "grid" | "list";
type ProxyFilter = "all" | "with-proxy" | "no-proxy";
type SortMode = "recent" | "last-opened" | "name";

interface FilterChip {
  id: "all" | TileState;
  label: string;
  kind?: TileState;
}

const FILTERS: FilterChip[] = [
  { id: "all", label: "All" },
  { id: "running", label: "Running", kind: "running" },
  { id: "ai", label: "AI-driven", kind: "ai" },
  { id: "error", label: "Errors", kind: "error" },
  { id: "idle", label: "Idle", kind: "idle" },
];

const DOT_COLOR: Record<TileState, string> = {
  running: "var(--mz-success-fg)",
  ai: "var(--mz-accent-fg)",
  error: "var(--mz-danger-fg-alt)",
  idle: "var(--mz-idle-fg)",
};

interface Props {
  profiles: ProfileSummary[];
  recentEvents: ActivityEvent[];
  /** Profiles in the terminating phase (winding down, not yet exited). */
  closingIds?: Set<string>;
  /** Profiles currently launching (shared across Grid/List view switches). */
  launchingIds?: Set<string>;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onLaunch: (id: string) => void;
  onStop: (id: string) => void;
  onExport: (id: string) => void;
  onDelete: (id: string) => void;
}

export function Constellation({
  profiles,
  recentEvents,
  closingIds,
  launchingIds,
  onSelect,
  onCreate,
  onLaunch,
  onStop,
  onExport,
  onDelete,
}: Props): JSX.Element {
  const [filter, setFilter] = useState<FilterChip["id"]>("all");
  const [proxyFilter, setProxyFilter] = useState<ProxyFilter>("all");
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [viewMode, setViewMode] = usePersistedState<ViewMode>("profilesView", "grid");
  const [sortMode, setSortMode] = usePersistedState<SortMode>("profilesSort", "recent");

  const tileData: TileData[] = useMemo(
    () =>
      profiles.map((p) => ({
        ...p,
        ...deriveTileState(p, recentEvents),
      })),
    [profiles, recentEvents],
  );

  const counts = useMemo(() => {
    const c: Record<FilterChip["id"], number> = { all: tileData.length, running: 0, ai: 0, error: 0, idle: 0 };
    for (const t of tileData) c[t.state] += 1;
    return c;
  }, [tileData]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of profiles) for (const t of p.tags) set.add(t);
    return Array.from(set).slice(0, 12);
  }, [profiles]);

  const proxyCounts = useMemo(() => {
    let withProxy = 0;
    let noProxy = 0;
    for (const p of tileData) {
      if (p.proxy?.host) withProxy += 1;
      else noProxy += 1;
    }
    return { withProxy, noProxy };
  }, [tileData]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tileData.filter((t) => {
      if (filter !== "all" && t.state !== filter) return false;
      if (proxyFilter === "with-proxy" && !t.proxy?.host) return false;
      if (proxyFilter === "no-proxy" && t.proxy?.host) return false;
      if (activeTag && !t.tags.includes(activeTag)) return false;
      if (q) {
        const hay = `${t.name} ${t.notes ?? ""} ${t.tags.join(" ")} ${t.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === "name") {
      return list.slice().sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortMode === "last-opened") {
      return list.slice().sort((a, b) => {
        const ta = a.lastOpenedAt ? Date.parse(a.lastOpenedAt) : 0;
        const tb = b.lastOpenedAt ? Date.parse(b.lastOpenedAt) : 0;
        return tb - ta;
      });
    }
    return list;
  }, [tileData, filter, proxyFilter, activeTag, query, sortMode]);

  const aiCount = counts.ai;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0">
      {/* Title row */}
      <div className="flex items-center gap-3.5 px-6 pt-4 pb-3">
        <div className="text-lg font-bold tracking-tight text-slate-100">All profiles</div>
        <div className="mono text-[11px] text-slate-600">
          ·  {profiles.length} total · {counts.running + counts.ai} running
          {aiCount > 0 && ` · ${aiCount} driven by Claude`}
        </div>
        <div className="flex-1" />
        {/* Local search — matches name, notes, tags, id */}
        <div className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg mz-input-surface w-48 lg:w-56">
          <Search size={12} className="text-slate-500 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter name, notes, tag…"
            className="flex-1 min-w-0 bg-transparent outline-none text-[12px] text-slate-200 placeholder:text-slate-600"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="text-slate-500 hover:text-slate-300 transition-colors shrink-0"
            >
              <X size={12} />
            </button>
          )}
        </div>
        {/* Sort selector */}
        <select
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
          aria-label="Sort profiles"
          className="h-8 px-2.5 rounded-lg mz-input-surface text-[12px] text-slate-300 outline-none cursor-pointer"
        >
          <option value="recent" style={{ background: "var(--mz-bg-select-option)", color: "var(--mz-text-primary)" }}>
            Recent
          </option>
          <option value="last-opened" style={{ background: "var(--mz-bg-select-option)", color: "var(--mz-text-primary)" }}>
            Last opened
          </option>
          <option value="name" style={{ background: "var(--mz-bg-select-option)", color: "var(--mz-text-primary)" }}>
            Name
          </option>
        </select>
        <div
          className="flex gap-1 p-[3px] rounded-lg"
          style={{
            background: "var(--mz-bg-surface-3)",
            boxShadow: "inset 0 0 0 1px var(--mz-border)",
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={cn(
              "w-7 h-6 rounded-md flex items-center justify-center transition-colors",
              viewMode === "grid"
                ? "text-slate-100"
                : "text-slate-500 hover:text-slate-300",
            )}
            style={{
              background: viewMode === "grid" ? "var(--mz-bg-surface-6)" : undefined,
            }}
            title="Grid view"
          >
            <Grid3x3 size={13} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={cn(
              "w-7 h-6 rounded-md flex items-center justify-center transition-colors",
              viewMode === "list"
                ? "text-slate-100"
                : "text-slate-500 hover:text-slate-300",
            )}
            style={{
              background: viewMode === "list" ? "var(--mz-bg-surface-6)" : undefined,
            }}
            title="List view"
          >
            <List size={13} strokeWidth={1.5} />
          </button>
        </div>
        <button
          type="button"
          onClick={onCreate}
          className="btn-brand rounded-[9px] text-[12px] px-3 py-[7px]"
        >
          <Plus size={12} strokeWidth={2} />
          New profile
          <Kbd variant="on-brand">⌘ N</Kbd>
        </button>
      </div>

      {/* Filter row */}
      <div className="flex items-center gap-1.5 px-6 pb-3.5 flex-wrap">
        {FILTERS.map((c) => {
          const isActive = filter === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-[5px] rounded-lg text-[12px] font-medium transition-colors",
                isActive ? "text-slate-100" : "text-slate-500 hover:text-slate-300",
              )}
              style={{
                background: isActive ? "var(--mz-bg-surface-6)" : undefined,
                boxShadow: isActive ? "inset 0 0 0 1px var(--mz-border-strong)" : undefined,
              }}
            >
              {c.kind && (
                <span
                  className="w-[5px] h-[5px] rounded-full"
                  style={{ background: DOT_COLOR[c.kind] }}
                />
              )}
              {c.label}
              <span className={cn("mono text-[10px]", isActive ? "text-slate-400" : "text-slate-600")}>
                {counts[c.id]}
              </span>
            </button>
          );
        })}

        <div className="w-px h-4 mx-1.5" style={{ background: "var(--mz-border)" }} />
        {(
          [
            { id: "with-proxy", label: "Has proxy", count: proxyCounts.withProxy },
            { id: "no-proxy", label: "No proxy", count: proxyCounts.noProxy },
          ] as const
        ).map((p) => {
          const isActive = proxyFilter === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setProxyFilter(isActive ? "all" : p.id)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-[5px] rounded-lg text-[12px] font-medium transition-colors",
                isActive ? "text-slate-100" : "text-slate-500 hover:text-slate-300",
              )}
              style={{
                background: isActive ? "var(--mz-bg-surface-6)" : undefined,
                boxShadow: isActive ? "inset 0 0 0 1px var(--mz-border-strong)" : undefined,
              }}
            >
              {p.label}
              <span className={cn("mono text-[10px]", isActive ? "text-slate-400" : "text-slate-600")}>
                {p.count}
              </span>
            </button>
          );
        })}

        {allTags.length > 0 && (
          <>
            <div className="w-px h-4 mx-1.5" style={{ background: "var(--mz-border)" }} />
            {allTags.map((t) => {
              const isActive = activeTag === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveTag(isActive ? null : t)}
                  className={cn(
                    "mz-pill mono cursor-pointer transition-colors",
                    isActive ? "text-purple-300" : "text-slate-500 hover:text-slate-300",
                  )}
                  style={{
                    background: isActive ? "var(--mz-accent-bg)" : "var(--mz-bg-surface-3)",
                    boxShadow: isActive
                      ? "inset 0 0 0 1px var(--mz-accent-ring)"
                      : "inset 0 0 0 1px var(--mz-border-soft)",
                  }}
                >
                  {t}
                </button>
              );
            })}
          </>
        )}
      </div>

      {/* Body — grid or list. `pt-3` keeps the running/AI glow from
          getting clipped against the top edge of the scroll container
          (box-shadow extends ~32px outside the tile). */}
      <div className="flex-1 overflow-auto px-6 pb-6 pt-3">
        {filtered.length === 0 ? (
          <div className="text-sm text-slate-500 py-12 text-center">
            No profiles match the current filter.
          </div>
        ) : viewMode === "list" ? (
          <ProfileTable
            profiles={filtered}
            closingIds={closingIds}
            launchingIds={launchingIds}
            onSelect={onSelect}
            onLaunch={onLaunch}
            onStop={onStop}
            onExport={onExport}
            onDelete={onDelete}
          />
        ) : (
          <div
            className="grid gap-3.5"
            style={{
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            }}
          >
            {filtered.map((p) => (
              <ProfileTile
                key={p.id}
                profile={p}
                terminating={closingIds?.has(p.id) ?? false}
                launching={launchingIds?.has(p.id) ?? false}
                onOpen={() => onSelect(p.id)}
                onLaunch={() => onLaunch(p.id)}
                onStop={() => onStop(p.id)}
                onExport={() => onExport(p.id)}
                onDelete={() => onDelete(p.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
