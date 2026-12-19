import { useEffect, useRef, useState, type ComponentType, type JSX } from "react";
import { Avatar } from "../atoms";
import { defaultEmoji, profileEmoji } from "../../lib/profileEmoji";
import { emojiTint } from "../../lib/emojiTint";
import { useTheme } from "../../lib/theme";

type EmojiPickerComponent = ComponentType<{
  data: unknown;
  onEmojiSelect: (emoji: { native?: string }) => void;
  theme: "dark" | "light";
  set: string;
  previewPosition: string;
  skinTonePosition: string;
  navPosition: string;
  perLine: number;
  maxFrequentRows: number;
  autoFocus: boolean;
}>;

interface LoadedEmojiPicker {
  Picker: EmojiPickerComponent;
  data: unknown;
}

let cachedPicker: LoadedEmojiPicker | null = null;
let pickerPromise: Promise<LoadedEmojiPicker> | null = null;

function loadEmojiPicker(): Promise<LoadedEmojiPicker> {
  if (cachedPicker) return Promise.resolve(cachedPicker);
  if (!pickerPromise) {
    pickerPromise = Promise.all([import("@emoji-mart/react"), import("@emoji-mart/data")]).then(
      ([pickerMod, dataMod]) => {
        cachedPicker = {
          Picker: pickerMod.default as unknown as EmojiPickerComponent,
          data: dataMod.default,
        };
        return cachedPicker;
      },
    );
  }
  return pickerPromise;
}

/**
 * Avatar emoji picker for create/edit. Shows the resolved avatar (the custom
 * pick, else the classifier default from name/tags) and, on click, a full
 * searchable emoji picker (emoji-mart, native emojis, local data — no network).
 * Picker code + dataset are lazy-loaded on first open to keep startup slim.
 */
export function EmojiField({
  value,
  onChange,
  name,
  tags,
  id,
}: {
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  name: string;
  tags: string[];
  /** Real profile id when editing; on create pass undefined (seeded from name). */
  id?: string;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<LoadedEmojiPicker | null>(() => cachedPicker);
  const { resolved } = useTheme();
  const ref = useRef<HTMLDivElement>(null);

  // On create there's no id yet — seed the default off the name so the preview
  // is stable while typing. The real card re-derives from the uuid post-create.
  const seed = id ?? (name.trim() || "new-profile");
  const shown = profileEmoji(value, name, tags, seed);
  const derived = defaultEmoji(name, tags, seed);
  const tint = emojiTint(shown);

  useEffect(() => {
    if (!open || loaded) return;
    let cancelled = false;
    void loadEmojiPicker().then((res) => {
      if (!cancelled) setLoaded(res);
    });
    return () => {
      cancelled = true;
    };
  }, [open, loaded]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent): void {
      // Clicks inside the picker's shadow DOM retarget to the <em-emoji-picker>
      // host, which lives inside `ref` — so this correctly ignores them.
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const Picker = loaded?.Picker;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Set an emoji avatar"
        className="relative block rounded-[11px] transition-transform hover:scale-[1.03]"
        aria-label="Choose emoji avatar"
      >
        <Avatar emoji={shown} tint={tint} size={44} />
      </button>

      {open && (
        <div
          className="absolute z-50 mt-2 rounded-xl overflow-hidden mz-slide-up"
          style={{ boxShadow: "var(--mz-shadow-popover)" }}
        >
          <div
            className="flex items-center justify-between px-3 py-2"
            style={{
              background: "var(--mz-bg-elevated-strong)",
              boxShadow: "inset 0 0 0 1px var(--mz-border-strong)",
            }}
          >
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
              Emoji avatar
            </span>
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
              className={
                value === undefined
                  ? "text-[10px] font-semibold text-purple-300"
                  : "text-[10px] font-semibold text-slate-400 hover:text-slate-200 transition-colors"
              }
              title={`Auto — classifier picks ${derived}`}
            >
              Auto {derived}
            </button>
          </div>
          {Picker && loaded ? (
            <Picker
              data={loaded.data}
              onEmojiSelect={(emoji: { native?: string }) => {
                if (emoji.native) onChange(emoji.native);
                setOpen(false);
              }}
              theme={resolved}
              set="native"
              previewPosition="none"
              skinTonePosition="search"
              navPosition="top"
              perLine={8}
              maxFrequentRows={1}
              autoFocus
            />
          ) : (
            <div
              className="flex items-center justify-center text-[12px] text-slate-500"
              style={{
                width: 312,
                height: 220,
                background: "var(--mz-bg-elevated-strong)",
                boxShadow: "inset 0 0 0 1px var(--mz-border-strong)",
              }}
            >
              Loading emojis…
            </div>
          )}
        </div>
      )}
    </div>
  );
}
