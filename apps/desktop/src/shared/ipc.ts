import type {
  BrowserEngine,
  ChromiumStatus,
  CreateProfileInput,
  DeviceFamily,
  EngineUpdateStatus,
  ExtensionConfig,
  FingerprintConfig,
  LaunchedProfile,
  Profile,
  ProfileId,
  ProfileSummary,
  ProxyConfig,
  SandboxStatus,
  UpdateProfileInput,
  UpdateStatus,
} from "@multizen/types";
import type { ActivityEvent } from "@multizen/mcp-server";
import type { AppSettings, ThemeMode } from "@multizen/settings-store";

/** Payload for the `extensions:installed` push (companion "Add to MultiZen"). */
export type ExtensionInstalledEvent =
  | { ok: true; profileId: string; extension: ExtensionConfig }
  | { ok: false; profileId: string; error: string };

export interface ProxyGeoResult {
  country: string;
  countryName: string;
  timezone: string;
  city: string;
  ip: string;
  /** Round-trip time (ms) of the test request through the proxy. */
  latencyMs?: number;
}

/** Mirror of the catalog types from @multizen/profile-manager. */
export interface DeviceCatalogEntry {
  family: DeviceFamily;
  label: string;
  screens: ReadonlyArray<{ width: number; height: number; label: string }>;
}

export interface LocaleCatalogEntry {
  id: string;
  label: string;
  locale: string;
  country: string;
  timezones: ReadonlyArray<string>;
}

export interface FingerprintReconcilePatch {
  device?: DeviceFamily;
  localeId?: string;
  screen?: { width: number; height: number };
  timezone?: string;
  hardwareConcurrency?: number;
  deviceMemory?: number;
}

export interface SystemInfo {
  mcpHttpUrl: string | null;
  mcpAuthToken: string | null;
  appVersion: string;
  electronVersion: string;
  platform: string;
}

export interface McpServerStatus {
  /** Whether the embedded HTTP transport instance is currently started. */
  running: boolean;
  /** Whether the live `/healthz` probe succeeded with ok: true. */
  healthy: boolean;
  /** Base URL (e.g. http://127.0.0.1:7777) when running, else null. */
  url: string | null;
  /** Configured port from settings. */
  port: number;
  /** Bearer token when running, else null. */
  authToken: string | null;
  /** Last start or health-check error message, if any. */
  lastError: string | null;
  /** ISO timestamp when this status snapshot was produced. */
  checkedAt: string;
}

export type RunningStateChange =
  | { kind: "launched"; profileId: ProfileId }
  | { kind: "closing"; profileId: ProfileId }
  | { kind: "closed"; profileId: ProfileId; reason: "user-close" | "external-exit" };

export interface MultizenApi {
  profiles: {
    list: () => Promise<ProfileSummary[]>;
    get: (id: ProfileId) => Promise<Profile | null>;
    create: (input: CreateProfileInput) => Promise<Profile>;
    update: (id: ProfileId, patch: UpdateProfileInput) => Promise<Profile>;
    delete: (id: ProfileId) => Promise<void>;
    launch: (id: ProfileId) => Promise<LaunchedProfile>;
    close: (id: ProfileId) => Promise<void>;
    exportArchive: (
      id: ProfileId,
      passphrase: string,
    ) => Promise<{ ok: true; path: string } | { ok: false; reason: string }>;
    importArchive: (
      passphrase: string,
    ) => Promise<{ ok: true; id: ProfileId } | { ok: false; reason: string }>;
    onRunningChanged: (cb: (change: RunningStateChange) => void) => () => void;
    onProxyCountryUpdated: (
      cb: (update: { id: string; country: string }) => void,
    ) => () => void;
  };
  settings: {
    get: () => Promise<AppSettings>;
    update: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  };
  activity: {
    recent: () => Promise<ActivityEvent[]>;
    onEvent: (cb: (e: ActivityEvent) => void) => () => void;
  };
  system: {
    info: () => Promise<SystemInfo>;
  };
  mcp: {
    /** Actively probe the embedded MCP HTTP server (`/healthz`) and return its live status. */
    status: () => Promise<McpServerStatus>;
    /** Actively start the embedded MCP HTTP server if it is currently stopped. */
    start: () => Promise<McpServerStatus>;
    /** Stop the embedded MCP HTTP server if it is currently running. */
    stop: () => Promise<McpServerStatus>;
    /** Restart the embedded MCP HTTP server (picks up updated settings like port). */
    restart: () => Promise<McpServerStatus>;
    onStatus: (cb: (status: McpServerStatus) => void) => () => void;
  };
  chromium: {
    status: () => Promise<ChromiumStatus>;
    retry: () => Promise<ChromiumStatus>;
    onStatus: (cb: (status: ChromiumStatus) => void) => () => void;
  };
  sandbox: {
    /** Live Linux sandbox status for the Settings row (hidden off affected systems). */
    status: () => Promise<SandboxStatus>;
    /** Run the one-time secure setup (pkexec); resolves to the new status. */
    setup: () => Promise<SandboxStatus>;
  };
  engine: {
    /** Per-engine download/verify status stream — drives the on-demand engine download banner. */
    onDownloadStatus: (
      cb: (payload: { engine: BrowserEngine; status: ChromiumStatus }) => void,
    ) => () => void;
  };
  extensions: {
    list: (profileId: string) => Promise<ExtensionConfig[]>;
    addFromFile: (profileId: string) => Promise<ExtensionConfig[]>;
    addFromFolder: (profileId: string) => Promise<ExtensionConfig[]>;
    addFromWebStore: (profileId: string, urlOrId: string) => Promise<ExtensionConfig[]>;
    remove: (profileId: string, extId: string) => Promise<ExtensionConfig[]>;
    toggle: (profileId: string, extId: string, enabled: boolean) => Promise<ExtensionConfig[]>;
    /** Staging (create sheet, no profile id yet). */
    storeEntries: () => Promise<ExtensionConfig[]>;
    prepareFromWebStore: (urlOrId: string) => Promise<ExtensionConfig>;
    prepareFromFile: () => Promise<ExtensionConfig | null>;
    prepareFromFolder: () => Promise<ExtensionConfig | null>;
    /** Real icon from the extension's manifest, as a data URI (or null). */
    icon: (ext: ExtensionConfig, profileId: string | null) => Promise<string | null>;
    onInstalled: (cb: (e: ExtensionInstalledEvent) => void) => () => void;
  };
  update: {
    status: () => Promise<UpdateStatus>;
    lastChecked: () => Promise<number>;
    check: () => Promise<UpdateStatus>;
    install: () => Promise<void>;
    download: (version: string) => Promise<void>;
    onStatus: (cb: (status: UpdateStatus) => void) => () => void;
  };
  engineUpdate: {
    status: () => Promise<EngineUpdateStatus>;
    check: () => Promise<EngineUpdateStatus>;
    install: () => Promise<EngineUpdateStatus>;
    onStatus: (cb: (status: EngineUpdateStatus) => void) => () => void;
  };
  fingerprint: {
    generate: () => Promise<FingerprintConfig>;
    devices: () => Promise<ReadonlyArray<DeviceCatalogEntry>>;
    locales: () => Promise<ReadonlyArray<LocaleCatalogEntry>>;
    reconcile: (
      current: FingerprintConfig,
      patch: FingerprintReconcilePatch,
    ) => Promise<FingerprintConfig>;
    localeForCountry: (cc: string) => Promise<string | null>;
  };
  proxy: {
    detectGeo: (
      proxy: ProxyConfig,
      profileId?: string,
    ) => Promise<{ ok: true; geo: ProxyGeoResult } | { ok: false; error: string }>;
  };
}

export type {
  ActivityEvent,
  AppSettings,
  ThemeMode,
  BrowserEngine,
  ChromiumStatus,
  DeviceFamily,
  EngineUpdateStatus,
  ExtensionConfig,
  FingerprintConfig,
  LaunchedProfile,
  Profile,
  ProfileId,
  ProfileSummary,
  ProxyConfig,
  SandboxStatus,
  UpdateProfileInput,
  UpdateStatus,
};
