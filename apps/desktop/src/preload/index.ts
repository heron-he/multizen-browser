import { contextBridge, ipcRenderer } from "electron";
import type { MultizenApi } from "../shared/ipc";

const api: MultizenApi = {
  profiles: {
    list: () => ipcRenderer.invoke("profiles:list"),
    get: (id) => ipcRenderer.invoke("profiles:get", id),
    create: (input) => ipcRenderer.invoke("profiles:create", input),
    update: (id, patch) => ipcRenderer.invoke("profiles:update", id, patch),
    delete: (id) => ipcRenderer.invoke("profiles:delete", id),
    launch: (id) => ipcRenderer.invoke("profiles:launch", id),
    close: (id) => ipcRenderer.invoke("profiles:close", id),
    exportArchive: (id, passphrase) => ipcRenderer.invoke("profiles:export", id, passphrase),
    importArchive: (passphrase) => ipcRenderer.invoke("profiles:import", passphrase),
    onRunningChanged: (cb) => {
      const listener = (_: unknown, change: Parameters<typeof cb>[0]): void => cb(change);
      ipcRenderer.on("profiles:running-changed", listener);
      return () => ipcRenderer.off("profiles:running-changed", listener);
    },
    onProxyCountryUpdated: (cb) => {
      const listener = (_: unknown, update: Parameters<typeof cb>[0]): void => cb(update);
      ipcRenderer.on("profiles:proxy-country-updated", listener);
      return () => ipcRenderer.off("profiles:proxy-country-updated", listener);
    },
  },
  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    update: (patch) => ipcRenderer.invoke("settings:update", patch),
  },
  activity: {
    recent: () => ipcRenderer.invoke("activity:recent"),
    onEvent: (cb) => {
      const listener = (_: unknown, e: Parameters<typeof cb>[0]): void => cb(e);
      ipcRenderer.on("activity:event", listener);
      return () => ipcRenderer.off("activity:event", listener);
    },
  },
  system: {
    info: () => ipcRenderer.invoke("system:info"),
  },
  mcp: {
    status: () => ipcRenderer.invoke("mcp:status"),
    start: () => ipcRenderer.invoke("mcp:start"),
    stop: () => ipcRenderer.invoke("mcp:stop"),
    restart: () => ipcRenderer.invoke("mcp:restart"),
    onStatus: (cb) => {
      const listener = (_: unknown, status: Parameters<typeof cb>[0]): void => cb(status);
      ipcRenderer.on("mcp:status", listener);
      return () => ipcRenderer.off("mcp:status", listener);
    },
  },
  chromium: {
    status: () => ipcRenderer.invoke("chromium:status"),
    retry: () => ipcRenderer.invoke("chromium:retry"),
    onStatus: (cb) => {
      const listener = (_: unknown, status: Parameters<typeof cb>[0]): void => cb(status);
      ipcRenderer.on("chromium:status", listener);
      return () => ipcRenderer.off("chromium:status", listener);
    },
  },
  sandbox: {
    status: () => ipcRenderer.invoke("sandbox:status"),
    setup: () => ipcRenderer.invoke("sandbox:setup"),
  },
  engine: {
    onDownloadStatus: (cb) => {
      const listener = (_: unknown, payload: Parameters<typeof cb>[0]): void => cb(payload);
      ipcRenderer.on("engine:status", listener);
      return () => ipcRenderer.off("engine:status", listener);
    },
  },
  extensions: {
    list: (profileId) => ipcRenderer.invoke("extensions:list", profileId),
    addFromFile: (profileId) => ipcRenderer.invoke("extensions:addFromFile", profileId),
    addFromFolder: (profileId) => ipcRenderer.invoke("extensions:addFromFolder", profileId),
    addFromWebStore: (profileId, urlOrId) =>
      ipcRenderer.invoke("extensions:addFromWebStore", profileId, urlOrId),
    remove: (profileId, extId) => ipcRenderer.invoke("extensions:remove", profileId, extId),
    toggle: (profileId, extId, enabled) =>
      ipcRenderer.invoke("extensions:toggle", profileId, extId, enabled),
    storeEntries: () => ipcRenderer.invoke("extensions:storeEntries"),
    prepareFromWebStore: (urlOrId) =>
      ipcRenderer.invoke("extensions:prepareFromWebStore", urlOrId),
    prepareFromFile: () => ipcRenderer.invoke("extensions:prepareFromFile"),
    prepareFromFolder: () => ipcRenderer.invoke("extensions:prepareFromFolder"),
    icon: (ext, profileId) => ipcRenderer.invoke("extensions:icon", ext, profileId),
    onInstalled: (cb) => {
      const listener = (_: unknown, e: Parameters<typeof cb>[0]): void => cb(e);
      ipcRenderer.on("extensions:installed", listener);
      return () => ipcRenderer.off("extensions:installed", listener);
    },
  },
  update: {
    status: () => ipcRenderer.invoke("update:status"),
    lastChecked: () => ipcRenderer.invoke("update:lastChecked"),
    check: () => ipcRenderer.invoke("update:check"),
    install: () => ipcRenderer.invoke("update:install"),
    download: (version) => ipcRenderer.invoke("update:download", version),
    onStatus: (cb) => {
      const listener = (_: unknown, status: Parameters<typeof cb>[0]): void => cb(status);
      ipcRenderer.on("update:status", listener);
      return () => ipcRenderer.off("update:status", listener);
    },
  },
  engineUpdate: {
    status: () => ipcRenderer.invoke("engine-update:status"),
    check: () => ipcRenderer.invoke("engine-update:check"),
    install: () => ipcRenderer.invoke("engine-update:install"),
    onStatus: (cb) => {
      const listener = (_: unknown, status: Parameters<typeof cb>[0]): void => cb(status);
      ipcRenderer.on("engine-update:status", listener);
      return () => ipcRenderer.off("engine-update:status", listener);
    },
  },
  fingerprint: {
    generate: () => ipcRenderer.invoke("fingerprint:generate"),
    devices: () => ipcRenderer.invoke("fingerprint:devices"),
    locales: () => ipcRenderer.invoke("fingerprint:locales"),
    reconcile: (current, patch) => ipcRenderer.invoke("fingerprint:reconcile", current, patch),
    localeForCountry: (cc) => ipcRenderer.invoke("fingerprint:localeForCountry", cc),
  },
  proxy: {
    detectGeo: (proxy, profileId) => ipcRenderer.invoke("proxy:detectGeo", proxy, profileId),
  },
};

contextBridge.exposeInMainWorld("multizen", api);

export type { MultizenApi };
