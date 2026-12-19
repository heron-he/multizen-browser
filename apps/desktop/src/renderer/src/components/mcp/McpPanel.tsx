import { useEffect, useMemo, useState, type JSX } from "react";
import { Check, Copy, Play, Plug, RefreshCw, Sparkles, Terminal } from "lucide-react";
import type { ActivityEvent, McpServerStatus, ProfileSummary } from "../../types";
import { Pill, Flag, ccFromTimezone } from "../atoms";
import { formatTime } from "../../lib/relativeTime";

interface Props {
  events: ActivityEvent[];
  profiles: ProfileSummary[];
  /** MCP HTTP base URL (e.g. http://127.0.0.1:7777) or null when the server is off. */
  mcpUrl: string | null;
  /** Bearer token every MCP client must send; null when the server is off. */
  mcpToken: string | null;
}

/**
 * MCP panel: the one place to connect an AI agent to MultiZen and watch what it
 * does. Top half = a "Connect an agent" card (endpoint + copy-paste client
 * config); bottom half = the live feed of MCP tool calls.
 */
export function McpPanel({ events, profiles, mcpUrl, mcpToken }: Props): JSX.Element {
  const profilesById = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const recent = useMemo(() => events.slice().reverse(), [events]);

  return (
    <div className="flex-1 overflow-auto" style={{ padding: "24px 32px" }}>
      <div className="max-w-[960px] mx-auto">
        <div className="flex items-baseline gap-3 mb-1.5">
          <div className="text-lg font-bold tracking-tight text-slate-100">MCP</div>
          <div className="mono text-[11px] text-slate-600">·  {events.length} calls</div>
        </div>
        <div className="text-[13px] text-slate-500 mb-5 leading-relaxed max-w-[68ch]">
          Drive your profiles from an AI agent. Point any MCP client (Claude Desktop, Cursor,
          Cline, …) at MultiZen, then launch a profile and let the agent open tabs, click, type,
          and read pages through it — every tool call streams into the feed below.
        </div>

        <ConnectCard baseUrl={mcpUrl} token={mcpToken} />

        {/* Live feed */}
        <div className="flex items-baseline gap-2.5 mt-7 mb-2.5">
          <div className="text-[13px] font-semibold text-slate-200">Live tool calls</div>
          <div className="mono text-[10px] text-slate-600">{events.length} total</div>
        </div>

        {recent.length === 0 ? (
          <div
            className="text-center"
            style={{
              padding: 40,
              borderRadius: 18,
              background: "var(--mz-bg-surface-1)",
              boxShadow: "inset 0 0 0 1px var(--mz-border-soft)",
            }}
          >
            <div className="text-[13px] font-semibold text-slate-100">No agent calls yet</div>
            <div className="text-[12px] text-slate-500 mt-1.5 leading-relaxed max-w-[46ch] mx-auto">
              Connect a client above, launch a profile, and every MCP tool call the agent makes
              shows up here — with sanitized arguments, outcome, and duration.
            </div>
          </div>
        ) : (
          <div className="mz-card overflow-hidden">
            {recent.map((e, i) => (
              <PageRow
                key={e.id}
                event={e}
                profile={e.profileId ? profilesById.get(e.profileId) : undefined}
                isLast={i === recent.length - 1}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ConnectCard({
  baseUrl,
  token,
}: {
  baseUrl: string | null;
  token: string | null;
}): JSX.Element {
  const [mcpStatus, setMcpStatus] = useState<McpServerStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);

  useEffect(() => {
    if (!window.multizen) return;
    void window.multizen.mcp.status().then(setMcpStatus).catch(() => {});
    return window.multizen.mcp.onStatus(setMcpStatus);
  }, []);

  async function checkStatus(): Promise<void> {
    if (!window.multizen || checking) return;
    setChecking(true);
    try {
      setMcpStatus(await window.multizen.mcp.status());
    } finally {
      setChecking(false);
    }
  }

  async function startMcp(): Promise<void> {
    if (!window.multizen || starting) return;
    setStarting(true);
    try {
      setMcpStatus(await window.multizen.mcp.start());
    } finally {
      setStarting(false);
    }
  }

  async function stopMcp(): Promise<void> {
    if (!window.multizen || stopping) return;
    setStopping(true);
    try {
      setMcpStatus(await window.multizen.mcp.stop());
    } finally {
      setStopping(false);
    }
  }

  async function restartMcp(): Promise<void> {
    if (!window.multizen || starting) return;
    setStarting(true);
    try {
      setMcpStatus(await window.multizen.mcp.restart());
    } finally {
      setStarting(false);
    }
  }

  const effectiveUrl = mcpStatus ? mcpStatus.url : baseUrl;
  const effectiveToken = mcpStatus ? mcpStatus.authToken : token;
  const off = effectiveUrl === null;
  const unhealthy = !off && mcpStatus !== null && !mcpStatus.healthy;
  const base = (effectiveUrl ?? `http://127.0.0.1:${mcpStatus?.port ?? 7777}`).replace(/\/$/, "");
  const httpUrl = `${base}/mcp`; // Streamable HTTP — the current MCP transport
  const sseUrl = `${base}/sse`; // legacy HTTP+SSE, kept for older clients
  const bearer = effectiveToken ?? "<token>"; // placeholder only if the server is off

  // Modern clients speak Streamable HTTP directly by URL — no Node bridge.
  // Codex uses TOML; Cursor/Cline/Continue use JSON with a `url`. Stdio-only
  // clients (Claude Desktop) still need the `mcp-remote` bridge (no url field).
  // The server requires Authorization: Bearer <token>, so every config carries
  // the header in the shape that client expects.
  const jsonConfig = useMemo(
    () =>
      JSON.stringify(
        { mcpServers: { multizen: { url: httpUrl, headers: { Authorization: `Bearer ${bearer}` } } } },
        null,
        2,
      ),
    [httpUrl, bearer],
  );
  const codexConfig = useMemo(
    () =>
      `[mcp_servers.multizen]\nurl = "${httpUrl}"\nhttp_headers = { Authorization = "Bearer ${bearer}" }`,
    [httpUrl, bearer],
  );
  const stdioConfig = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            multizen: {
              command: "npx",
              args: ["mcp-remote", httpUrl, "--header", `Authorization: Bearer ${bearer}`],
            },
          },
        },
        null,
        2,
      ),
    [httpUrl, bearer],
  );

  // A self-contained instruction the user can paste into any coding agent
  // (Claude Code, Cursor, …) so it wires up the connection for them.
  const llmPrompt = useMemo(
    () =>
      [
        "I'm using the MultiZen browser, which runs a local MCP server so an AI agent can drive its browser profiles (open tabs, click, type, read pages).",
        "",
        `It exposes a Streamable HTTP MCP endpoint at: ${httpUrl}`,
        `(A legacy HTTP+SSE endpoint is also available at ${sseUrl} for older clients.)`,
        "",
        `The server requires an auth token. Send this HTTP header on every request: Authorization: Bearer ${bearer}`,
        "",
        "Please connect this MCP server to my MCP client:",
        "1. Detect which MCP client I'm using and where its config file lives.",
        '2. Add a server named "multizen" using the shape that matches my client, INCLUDING the Authorization header:',
        `   - Codex CLI (~/.codex/config.toml):  [mcp_servers.multizen] with  url = "${httpUrl}"  and  http_headers = { Authorization = "Bearer ${bearer}" }`,
        `   - JSON URL clients (Cursor, Cline, Continue, VS Code):  {"mcpServers":{"multizen":{"url":"${httpUrl}","headers":{"Authorization":"Bearer ${bearer}"}}}}`,
        `   - Stdio-only clients (Claude Desktop, no url field) bridge via mcp-remote (needs Node.js):  {"mcpServers":{"multizen":{"command":"npx","args":["mcp-remote","${httpUrl}","--header","Authorization: Bearer ${bearer}"]}}}`,
        "3. Merge it into the existing config without overwriting other servers, then tell me to restart/reload the client.",
        "",
        'Once connected, every MultiZen tool is prefixed "multizen." — I\'ll launch a profile in MultiZen and you can drive it.',
      ].join("\n"),
    [httpUrl, sseUrl, bearer],
  );

  return (
    <div
      style={{
        borderRadius: 18,
        background: "var(--mz-bg-surface-2)",
        boxShadow: "inset 0 0 0 1px var(--mz-border), var(--mz-shadow-tile)",
        padding: 18,
      }}
    >
      <div className="flex items-center gap-2.5 mb-3">
        <div
          className="flex items-center justify-center"
          style={{
            width: 30,
            height: 30,
            borderRadius: 9,
            background: "var(--mz-accent-bg-mid)",
            color: "var(--mz-accent-fg)",
            boxShadow: "inset 0 0 0 1px var(--mz-accent-ring)",
          }}
        >
          <Plug size={15} strokeWidth={1.75} />
        </div>
        <div className="text-[13px] font-semibold text-slate-100">Connect an agent</div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            disabled={checking}
            onClick={() => void checkStatus()}
            className="btn-secondary px-2.5 h-[26px] text-[11px] rounded-[8px] inline-flex items-center gap-1.5"
            title="Check MCP server status (/healthz)"
          >
            <RefreshCw size={11} className={checking ? "animate-spin" : ""} />
            {checking ? "Checking…" : "Check status"}
          </button>
          {off ? (
            <button
              type="button"
              disabled={starting}
              onClick={() => void startMcp()}
              className="btn-brand px-2.5 h-[26px] text-[11px] rounded-[8px] inline-flex items-center gap-1.5"
            >
              <Play size={10} fill="currentColor" strokeWidth={0} />
              {starting ? "Starting…" : "Start MCP"}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={starting || stopping}
                onClick={() => void restartMcp()}
                className="btn-secondary px-2.5 h-[26px] text-[11px] rounded-[8px] inline-flex items-center gap-1.5"
                title="Restart MCP server"
              >
                <RefreshCw size={10} className={starting ? "animate-spin" : ""} />
                {starting ? "Restarting…" : "Restart"}
              </button>
              <button
                type="button"
                disabled={stopping || starting}
                onClick={() => void stopMcp()}
                className="btn-ghost px-2.5 h-[26px] text-[11px] rounded-[8px] text-red-300"
                title="Stop MCP server"
              >
                {stopping ? "Stopping…" : "Stop"}
              </button>
            </>
          )}
          {!off && <CopyPromptButton prompt={llmPrompt} />}
          {off ? (
            <Pill kind="idle">server off</Pill>
          ) : unhealthy ? (
            <Pill kind="error" dot>unhealthy</Pill>
          ) : (
            <Pill kind="running" dot>listening</Pill>
          )}
        </div>
      </div>

      {mcpStatus?.lastError && (
        <div
          className="mb-3 px-3 py-2 rounded-lg text-[11.5px] text-red-300 mono"
          style={{
            background: "rgba(239,68,68,0.06)",
            boxShadow: "inset 0 0 0 1px rgba(239,68,68,0.25)",
          }}
        >
          {mcpStatus.lastError}
        </div>
      )}

      {off ? (
        <div className="text-[12px] text-slate-400 leading-relaxed flex flex-wrap items-center gap-2">
          <span>
            The MCP server is not running on port{" "}
            <span className="mono text-slate-300">:{mcpStatus?.port ?? 7777}</span>. Click{" "}
            <span className="text-slate-200 font-medium">Start MCP</span> to enable it now, or turn
            on <span className="text-slate-200 font-medium">Auto-start MCP HTTP transport</span> in{" "}
            <span className="text-slate-200 font-medium">Settings</span>.
          </span>
        </div>
      ) : (
        <>
          {/* Endpoint — Streamable HTTP is the current transport */}
          <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-1.5">
            Endpoint (Streamable HTTP)
          </div>
          <CopyRow value={httpUrl} mono />
          <div className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
            Legacy HTTP+SSE endpoint (older clients):{" "}
            <code className="mono text-slate-400">{sseUrl}</code>
          </div>

          {/* Auth token — every request needs it; each config below embeds it. */}
          <div className="mt-3 text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-1.5">
            Auth token
          </div>
          <CopyRow value={bearer} mono />
          <div className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
            Sent as <code className="mono text-slate-400">Authorization: Bearer …</code> — the
            configs below already include it. Keep it secret; anyone with it can drive your
            profiles.
          </div>

          {!off && mcpStatus?.checkedAt && (
            <div className="mt-3 text-[10px] mono text-slate-600">
              Last checked: {formatTime(mcpStatus.checkedAt)} ·{" "}
              {mcpStatus.healthy ? "healthy (/healthz ok)" : "unreachable"}
            </div>
          )}

          {/* Steps */}
          <ol className="mt-4 space-y-2">
            <Step n={1}>Copy the config for your client below into its MCP config.</Step>
            <Step n={2}>Reload / restart the client so it connects.</Step>
            <Step n={3}>Launch a profile here, and let the agent drive it.</Step>
          </ol>

          {/* Config snippets — three shapes by client type */}
          <div className="mt-4 space-y-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-1.5">
                Codex CLI — ~/.codex/config.toml
              </div>
              <CopyRow value={codexConfig} mono block />
              <div className="flex items-start gap-1.5 mt-2 text-[11px] text-slate-500 leading-relaxed">
                <Terminal size={12} className="mt-[2px] flex-shrink-0 text-slate-600" />
                <span>
                  The <code className="text-slate-400">url</code> field needs a Codex build with
                  streamable-HTTP MCP support. On older Codex (stdio only), use the{" "}
                  <span className="text-slate-400">Stdio clients</span> config below instead.
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-1.5">
                JSON URL clients — Cursor, Cline, Continue
              </div>
              <CopyRow value={jsonConfig} mono block />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-1.5">
                Stdio clients — Claude Desktop
              </div>
              <CopyRow value={stdioConfig} mono block />
              <div className="flex items-start gap-1.5 mt-2 text-[11px] text-slate-500 leading-relaxed">
                <Terminal size={12} className="mt-[2px] flex-shrink-0 text-slate-600" />
                <span>
                  Claude Desktop&apos;s config has no <code className="text-slate-400">url</code>{" "}
                  field, so it bridges the endpoint through{" "}
                  <code className="text-slate-400">mcp-remote</code> (needs Node). Change the port
                  in <span className="text-slate-400">Settings</span>.
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }): JSX.Element {
  return (
    <li className="flex items-start gap-2.5 text-[12px] text-slate-300 leading-relaxed">
      <span
        className="flex-shrink-0 flex items-center justify-center mono text-[10px] font-semibold"
        style={{
          width: 18,
          height: 18,
          borderRadius: 6,
          marginTop: 1,
          background: "var(--mz-bg-surface-5)",
          boxShadow: "inset 0 0 0 1px var(--mz-border-strong)",
          color: "var(--mz-text-muted)",
        }}
      >
        {n}
      </span>
      <span>{children}</span>
    </li>
  );
}

function CopyRow({
  value,
  mono,
  block,
}: {
  value: string;
  mono?: boolean;
  block?: boolean;
}): JSX.Element {
  const [copied, setCopied] = useState(false);
  function copy(): void {
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1400);
      })
      .catch(() => {
        /* clipboard denied (non-secure context) — no-op */
      });
  }
  return (
    <div
      className="flex items-start gap-2"
      style={{
        borderRadius: 10,
        background: "var(--mz-bg-code)",
        boxShadow: "inset 0 0 0 1px var(--mz-border)",
        padding: block ? "10px 10px 10px 12px" : "9px 9px 9px 12px",
      }}
    >
      <pre
        className={mono ? "mono" : ""}
        style={{
          flex: 1,
          minWidth: 0,
          margin: 0,
          fontSize: block ? 11 : 12,
          lineHeight: 1.5,
          color: "var(--mz-text-secondary)",
          whiteSpace: block ? "pre" : "nowrap",
          overflowX: "auto",
        }}
      >
        {value}
      </pre>
      <button
        type="button"
        onClick={copy}
        title="Copy"
        className="flex-shrink-0 flex items-center justify-center transition-colors"
        style={{
          width: 28,
          height: 28,
          borderRadius: 8,
          background: copied ? "var(--mz-success-bg-hover)" : "var(--mz-bg-surface-4)",
          boxShadow: copied
            ? "inset 0 0 0 1px var(--mz-success-ring)"
            : "inset 0 0 0 1px var(--mz-border-strong)",
          color: copied ? "var(--mz-success-fg-soft)" : "var(--mz-text-muted)",
        }}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
      </button>
    </div>
  );
}

/**
 * "Copy for LLM" — copies a ready-to-paste English instruction so the user can
 * hand connection setup to a coding agent (Claude Code, Cursor, …) instead of
 * editing config files by hand.
 */
function CopyPromptButton({ prompt }: { prompt: string }): JSX.Element {
  const [copied, setCopied] = useState(false);
  function copy(): void {
    navigator.clipboard
      .writeText(prompt)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {
        /* clipboard denied (non-secure context) — no-op */
      });
  }
  return (
    <button
      type="button"
      onClick={copy}
      title="Copy a prompt you can paste into Claude Code / Cursor to set up the connection"
      className="flex items-center gap-1.5 transition-colors"
      style={{
        height: 26,
        padding: "0 10px",
        borderRadius: 8,
        fontSize: 11,
        fontWeight: 600,
        background: copied ? "var(--mz-success-bg-hover)" : "var(--mz-accent-bg-mid)",
        boxShadow: copied
          ? "inset 0 0 0 1px var(--mz-success-ring)"
          : "inset 0 0 0 1px var(--mz-accent-ring)",
        color: copied ? "var(--mz-success-fg-soft)" : "var(--mz-accent-fg)",
      }}
    >
      {copied ? <Check size={12} /> : <Sparkles size={12} />}
      {copied ? "Copied" : "Copy for LLM"}
    </button>
  );
}

function PageRow({
  event,
  profile,
  isLast,
}: {
  event: ActivityEvent;
  profile?: ProfileSummary;
  isLast: boolean;
}): JSX.Element {
  const cc = profile
    ? ccFromTimezone(profile.tags.find((t) => t.startsWith("tz:"))?.slice(3))
    : undefined;
  return (
    <div
      className="flex items-start gap-3"
      style={{
        padding: "12px 18px",
        borderBottom: isLast ? "none" : "1px solid var(--mz-border-subtle)",
        background: event.status === "pending" ? "rgba(168,85,247,0.04)" : undefined,
      }}
    >
      <StatusPill status={event.status} />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <code className="mono text-[12px] font-semibold text-slate-100">
            <span className="text-purple-400">multizen.</span>
            {event.tool}
          </code>
          <span className="ml-auto mono text-[10px] text-slate-500">
            {formatTime(event.timestamp)}
            {event.durationMs !== undefined && ` · ${event.durationMs}ms`}
          </span>
        </div>
        {event.summary && (
          <div className="text-[12px] text-slate-400 mt-0.5 truncate">{event.summary}</div>
        )}
        {profile && (
          <div className="mono text-[10px] text-slate-500 mt-1 flex items-center gap-1.5">
            <Flag cc={cc} />
            {profile.name} · {profile.id.slice(0, 12)}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: ActivityEvent["status"] }): JSX.Element {
  if (status === "ok") return <Pill kind="running">ok</Pill>;
  if (status === "pending") return <Pill kind="ai" dot>live</Pill>;
  return <Pill kind="error">error</Pill>;
}
