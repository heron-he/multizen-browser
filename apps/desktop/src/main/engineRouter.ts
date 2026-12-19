import { EventEmitter } from "node:events";
import { resolveEngine } from "@multizen/types";
import type { BrowserEngine, LaunchedProfile, ProfileId } from "@multizen/types";
import type { BrowserDriver } from "@multizen/mcp-server";
import type { ProfileManager } from "@multizen/profile-manager";
import type { EngineRegistry } from "./engineRegistry.ts";
import { isChromiumEngine } from "./engineRegistry.ts";
import {
  browserDataDirForEngine,
  type ChromiumBrowserDriver,
  type RunningStateChange,
} from "./ChromiumBrowserDriver.ts";
import { camoufoxConfigForProfile } from "./firefoxFingerprint.ts";
// Type-only: the concrete module (which statically imports camoufox-js +
// playwright-core) is loaded lazily, so Chromium-only sessions never pull it in.
import type { FirefoxBrowserDriver } from "./FirefoxBrowserDriver.ts";

interface EngineRouterEvents {
  "running-changed": (change: RunningStateChange) => void;
}

export interface EngineRouterOptions {
  profileManager: ProfileManager;
  engineRegistry: EngineRegistry;
  /** The app-wide default engine for profiles that haven't pinned one. */
  getDefaultEngine: () => BrowserEngine;
  /** The already-constructed Chromium driver (owns companion-install wiring). */
  chromiumDriver: ChromiumBrowserDriver;
}

/**
 * The BrowserDriver the app and MCP server talk to. It resolves each profile's
 * engine and delegates to that engine's driver — Chromium (CloakBrowser) or
 * Firefox (Camoufox). A profile is BOUND to the driver it launched on, so every
 * later verb (and close) goes to that same driver even if the profile's stored
 * engine field later changes — a running profile is never orphaned. Because the
 * Firefox driver isn't constructed until a Camoufox profile first launches,
 * camoufox-js + playwright-core stay out of the Chromium-only startup path.
 */
export class EngineRouter extends EventEmitter implements BrowserDriver {
  private readonly profileManager: ProfileManager;
  private readonly engineRegistry: EngineRegistry;
  private readonly getDefaultEngine: () => BrowserEngine;
  private readonly chromiumDriver: ChromiumBrowserDriver;
  private firefoxDriver: FirefoxBrowserDriver | null = null;
  /** profileId → the driver it launched on (bound at launch, cleared on close). */
  private readonly bindings = new Map<ProfileId, BrowserDriver>();
  /** In-flight launch promises keyed by profileId so concurrent UI/MCP calls share one spawn. */
  private readonly inFlightLaunches = new Map<ProfileId, Promise<LaunchedProfile>>();

  constructor(opts: EngineRouterOptions) {
    super();
    this.profileManager = opts.profileManager;
    this.engineRegistry = opts.engineRegistry;
    this.getDefaultEngine = opts.getDefaultEngine;
    this.chromiumDriver = opts.chromiumDriver;
    this.chromiumDriver.on("running-changed", (c) => this.onSubEvent(c));
  }

  override on<K extends keyof EngineRouterEvents>(event: K, listener: EngineRouterEvents[K]): this {
    return super.on(event, listener);
  }

  override emit<K extends keyof EngineRouterEvents>(
    event: K,
    ...args: Parameters<EngineRouterEvents[K]>
  ): boolean {
    return super.emit(event, ...args);
  }

  private onSubEvent(change: RunningStateChange): void {
    if (change.kind === "closed") this.bindings.delete(change.profileId);
    this.emit("running-changed", change);
  }

  /** The engine a not-yet-running profile would launch on. */
  private engineFor(profileId: ProfileId): BrowserEngine {
    const profile = this.profileManager.get(profileId);
    return resolveEngine(profile?.engine, this.getDefaultEngine());
  }

  /** Lazily construct the Firefox driver on first Camoufox launch. */
  private async firefox(): Promise<BrowserDriver> {
    if (!this.firefoxDriver) {
      const { FirefoxBrowserDriver } = await import("./FirefoxBrowserDriver.ts");
      // The camoufox binary is downloaded + located by CamoufoxBootstrap
      // (via CAMOUFOX_INSTALL_DIR); the driver lets camoufox-js resolve it, so
      // no executable path is threaded here.
      this.firefoxDriver = new FirefoxBrowserDriver({
        profileManager: this.profileManager,
        browserDataDir: (profile) => browserDataDirForEngine(profile.dataDir, "camoufox"),
        buildFingerprintConfig: (profile) => camoufoxConfigForProfile(profile),
      });
      this.firefoxDriver.on("running-changed", (c) => this.onSubEvent(c));
    }
    return this.firefoxDriver;
  }

  private async driverForEngine(engine: BrowserEngine): Promise<BrowserDriver> {
    if (isChromiumEngine(engine)) return this.chromiumDriver;
    if (engine === "camoufox") return this.firefox();
    throw new Error(`No driver for engine "${engine}"`);
  }

  /** The driver a RUNNING profile is bound to; throws if it isn't running. */
  private require(profileId: ProfileId): BrowserDriver {
    const driver = this.bindings.get(profileId);
    if (!driver) throw new Error(`Profile ${profileId} is not running`);
    return driver;
  }

  launch(profileId: ProfileId): Promise<LaunchedProfile> {
    const inFlight = this.inFlightLaunches.get(profileId);
    if (inFlight) return inFlight;

    const existing = this.bindings.get(profileId);
    if (existing?.isRunning(profileId)) return existing.launch(profileId); // idempotent

    const promise = (async () => {
      const engine = this.engineFor(profileId);
      // Binary-gate the launch on this engine (idempotent; the Chromium driver
      // also self-gates, the Firefox driver relies on this).
      await this.engineRegistry.get(engine).ensure();

      const driver = await this.driverForEngine(engine);
      // Bind BEFORE calling driver.launch() so that when the driver emits
      // "running-changed" { kind: "launched" } synchronously before returning,
      // isRunning(profileId) already resolves to true (avoids stale isRunning:false).
      this.bindings.set(profileId, driver);
      try {
        return await driver.launch(profileId);
      } catch (err) {
        if (!driver.isRunning(profileId)) {
          this.bindings.delete(profileId);
        }
        throw err;
      }
    })().finally(() => {
      this.inFlightLaunches.delete(profileId);
    });

    this.inFlightLaunches.set(profileId, promise);
    return promise;
  }

  async close(profileId: ProfileId): Promise<void> {
    const driver = this.bindings.get(profileId);
    if (!driver) return;
    await driver.close(profileId);
    this.bindings.delete(profileId);
  }

  isRunning(profileId: ProfileId): boolean {
    const driver = this.bindings.get(profileId);
    return driver ? driver.isRunning(profileId) : false;
  }

  navigate(profileId: ProfileId, url: string, targetId?: string): Promise<{ url: string }> {
    return this.require(profileId).navigate(profileId, url, targetId);
  }
  click(profileId: ProfileId, selector: string, targetId?: string): Promise<{ ok: true }> {
    return this.require(profileId).click(profileId, selector, targetId);
  }
  type(
    profileId: ProfileId,
    selector: string,
    text: string,
    targetId?: string,
  ): Promise<{ ok: true }> {
    return this.require(profileId).type(profileId, selector, text, targetId);
  }
  extract(
    profileId: ProfileId,
    targetId?: string,
    opts?: { forceRender?: boolean },
  ): Promise<{ result: unknown }> {
    return this.require(profileId).extract(profileId, targetId, opts);
  }
  screenshot(profileId: ProfileId, targetId?: string): Promise<{ pngBase64: string }> {
    return this.require(profileId).screenshot(profileId, targetId);
  }
  cdpSend(
    profileId: ProfileId,
    method: string,
    params?: Record<string, unknown>,
    sessionId?: string,
    opts?: { safe?: boolean },
    targetId?: string,
  ): Promise<unknown> {
    // Delegates to the bound driver: on a Camoufox profile that's the Firefox
    // driver, whose cdpSend throws "unsupported on this engine" (AC6).
    return this.require(profileId).cdpSend(profileId, method, params, sessionId, opts, targetId);
  }
  evaluateJs(
    profileId: ProfileId,
    expression: string,
    sessionId?: string,
    targetId?: string,
    opts?: { forceRender?: boolean },
  ): Promise<unknown> {
    return this.require(profileId).evaluateJs(profileId, expression, sessionId, targetId, opts);
  }
  getCookies(
    profileId: ProfileId,
    urls: string[],
    sessionId?: string,
    targetId?: string,
  ): Promise<unknown> {
    return this.require(profileId).getCookies(profileId, urls, sessionId, targetId);
  }
  setCookies(
    profileId: ProfileId,
    cookies: unknown[],
    sessionId?: string,
    targetId?: string,
  ): Promise<unknown> {
    return this.require(profileId).setCookies(profileId, cookies, sessionId, targetId);
  }
  listTabs(profileId: ProfileId, sessionId?: string): Promise<unknown> {
    return this.require(profileId).listTabs(profileId, sessionId);
  }
  newTab(profileId: ProfileId, url?: string, sessionId?: string): Promise<unknown> {
    return this.require(profileId).newTab(profileId, url, sessionId);
  }
  activateTab(profileId: ProfileId, targetId: string, sessionId?: string): Promise<unknown> {
    return this.require(profileId).activateTab(profileId, targetId, sessionId);
  }
  closeTab(profileId: ProfileId, targetId: string, sessionId?: string): Promise<unknown> {
    return this.require(profileId).closeTab(profileId, targetId, sessionId);
  }

  async closeAll(): Promise<void> {
    await this.chromiumDriver.closeAll();
    if (this.firefoxDriver) await this.firefoxDriver.closeAll();
    this.bindings.clear();
  }
}
