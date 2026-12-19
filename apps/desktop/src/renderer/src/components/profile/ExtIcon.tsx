import { Blocks } from "lucide-react";
import { useEffect, useState, type JSX } from "react";
import type { ExtensionConfig } from "../../types";

/**
 * One extension icon, rendered consistently everywhere extensions appear
 * (catalog picker, installed list, attach list). Resolution order:
 *   1. the bundled Web Store icon for curated-catalog extensions (lazy-loaded
 *      once on first use so the base64 bundle stays out of initial startup),
 *   2. the extension's own manifest icon read from disk (installed non-catalog
 *      extensions), then
 *   3. the generic glyph.
 * Pass `ext` (+ `profileId` for profile-scoped installs) to enable step 2.
 */

let cachedCatalogIcons: Record<string, string> | null = null;
let catalogIconsPromise: Promise<Record<string, string>> | null = null;

function loadCatalogIcons(): Promise<Record<string, string>> {
  if (cachedCatalogIcons) return Promise.resolve(cachedCatalogIcons);
  if (!catalogIconsPromise) {
    catalogIconsPromise = import("../../data/extensionCatalogIcons").then((mod) => {
      cachedCatalogIcons = mod.CATALOG_ICONS;
      return cachedCatalogIcons;
    });
  }
  return catalogIconsPromise;
}

// Cache manifest-icon lookups across renders/sites so each extension is fetched
// at most once. Value is the data URI, or null when there's no usable icon.
const manifestIconCache = new Map<string, string | null>();

export function ExtIcon({
  id,
  ext,
  profileId,
  size = 14,
}: {
  id: string;
  ext?: ExtensionConfig;
  profileId?: string | null;
  size?: number;
}): JSX.Element {
  const [catalogIcons, setCatalogIcons] = useState<Record<string, string> | null>(
    () => cachedCatalogIcons,
  );
  const catalogSrc = catalogIcons?.[id];
  const [manifestSrc, setManifestSrc] = useState<string | null>(null);

  useEffect(() => {
    if (catalogIcons) return;
    let cancelled = false;
    void loadCatalogIcons().then((icons) => {
      if (!cancelled) setCatalogIcons(icons);
    });
    return () => {
      cancelled = true;
    };
  }, [catalogIcons]);

  useEffect(() => {
    // Wait until catalog icons resolve so curated extensions don't trigger a redundant disk read.
    if (!catalogIcons || catalogSrc || !ext) return;
    const key = `${ext.id}@${ext.version}`;
    const cached = manifestIconCache.get(key);
    if (cached !== undefined) {
      setManifestSrc(cached);
      return;
    }
    let cancelled = false;
    void window.multizen.extensions.icon(ext, profileId ?? null).then((src) => {
      manifestIconCache.set(key, src);
      if (!cancelled) setManifestSrc(src);
    });
    return () => {
      cancelled = true;
    };
  }, [catalogIcons, catalogSrc, ext, profileId]);

  const src = catalogSrc ?? manifestSrc;
  if (!src) return <Blocks size={size} className="text-purple-300 shrink-0" />;
  return (
    <img
      src={src}
      alt=""
      width={size + 2}
      height={size + 2}
      className="rounded-[3px] shrink-0 object-contain"
      style={{ width: size + 2, height: size + 2 }}
    />
  );
}
