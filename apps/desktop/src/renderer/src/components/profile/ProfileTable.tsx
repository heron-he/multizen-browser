import type { JSX } from "react";
import { ProfileRow } from "./ProfileRow";
import type { TileData } from "./ProfileTile";

interface Props {
  profiles: TileData[];
  /** Profiles in the terminating phase (winding down, not yet exited). */
  closingIds?: Set<string>;
  /** Profiles currently launching. */
  launchingIds?: Set<string>;
  onSelect: (id: string) => void;
  onLaunch: (id: string) => Promise<void> | void;
  onStop: (id: string) => Promise<void> | void;
  onExport: (id: string) => void;
  onDelete: (id: string) => void;
}

/**
 * Single source of truth for the table grid. Both header and rows use this
 * exact template — that's the only way to keep them aligned.
 */
export const PROFILE_TABLE_GRID_TEMPLATE =
  "minmax(180px, 1.3fr) 96px minmax(100px, 0.8fr) minmax(120px, 1.1fr) 88px minmax(130px, 0.9fr) 116px";

const COLUMNS: ReadonlyArray<{ label: string; align?: "left" | "right" }> = [
  { label: "Name" },
  { label: "Status" },
  { label: "Tags" },
  { label: "Notes" },
  { label: "Last opened" },
  { label: "Proxy" },
  { label: "", align: "right" },
];

export function ProfileTable({
  profiles,
  closingIds,
  launchingIds,
  onSelect,
  onLaunch,
  onStop,
  onExport,
  onDelete,
}: Props): JSX.Element {
  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{
        background: "var(--mz-bg-surface-1)",
        boxShadow: "inset 0 0 0 1px var(--mz-border-soft)",
      }}
    >
      {/* Header */}
      <div
        role="rowheader"
        className="grid items-center gap-3 px-4 py-2 sticky top-0 z-10"
        style={{
          gridTemplateColumns: PROFILE_TABLE_GRID_TEMPLATE,
          background: "var(--mz-bg-table-header)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid var(--mz-border)",
        }}
      >
        {COLUMNS.map((c, i) => (
          <div
            key={c.label || `col-${i}`}
            className="text-[10px] font-semibold tracking-wider uppercase text-slate-600"
            style={{ textAlign: c.align ?? "left" }}
          >
            {c.label}
          </div>
        ))}
      </div>

      {profiles.map((p) => (
        <ProfileRow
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
  );
}
