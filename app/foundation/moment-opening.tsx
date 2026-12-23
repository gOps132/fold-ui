"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSingleEmoji, normalizeShowcaseWord } from "./showcase-word";

const INSTALL_CMD = "npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json";
const DEFAULT_WORD = "FOLD";
const MAX_GRAPHEMES = 8;

const EMOJI_CHOICES = [
  { id: "fox", glyph: "🦊", name: "Fox" },
  { id: "blossom", glyph: "🌸", name: "Blossom" },
  { id: "onigiri", glyph: "🍙", name: "Onigiri" },
  { id: "carp", glyph: "🎏", name: "Carp streamer" },
  { id: "turtle", glyph: "🐢", name: "Turtle" },
  { id: "party", glyph: "🎉", name: "Party popper" },
] as const;

const DynamicOrigamiText = dynamic(
  () =>
    import("@/registry/fold-ui/origami-text/origami-text").then(
      (mod) => mod.OrigamiText,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="flex h-full w-full items-center justify-center"
      >
        <div className="h-24 w-4/5 border border-[var(--fold-rule)] bg-[var(--fold-face)]/15" />
      </div>
    ),
  },
);

export type MomentOpeningProps = {
  grain: number;
};

/**
 * Moment 1: Full-width OrigamiText as the hero subject, directly above a
 * single word field and six emoji picks, paired with one plain headline and
 * the untruncated install command. Fits inside the first view at 1440x900,
 * 1280x720, and 390x844.
 */
export function MomentOpening({ grain }: MomentOpeningProps) {
  const [inputValue, setInputValue] = React.useState(DEFAULT_WORD);
  const [committedText, setCommittedText] = React.useState(DEFAULT_WORD);
  const [copied, setCopied] = React.useState(false);
  const debounceRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const commitImmediately = React.useCallback((next: string) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setCommittedText(next);
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const normalized = normalizeShowcaseWord(raw, MAX_GRAPHEMES);
    setInputValue(normalized);

    if (!normalized) {
      commitImmediately("");
      return;
    }

    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      setCommittedText(normalized);
    }, 90);
  };

  const handleEmojiPick = (glyph: string) => {
    setInputValue(glyph);
    commitImmediately(glyph);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_CMD);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const paperScene = React.useMemo(
    () => ({
      shading: 0.48,
      shadow: 0.34,
      grain: Math.min(0.18, grain * 0.14),
      damping: 1,
      response: 0.62,
    }),
    [grain],
  );

  const singleEmoji = isSingleEmoji(committedText);

  return (
    <section aria-label="Interactive origami specimen" className="frame">
      {/* Subject: the folded paper word or emoji fills the opening sheet */}
      <div className="leaf fold-corner relative px-3 py-2 sm:px-6 sm:py-3">
        <div
          data-testid="opening-stage"
          data-single-emoji={singleEmoji ? "true" : "false"}
          className="relative flex h-[clamp(12.5rem,35svh,19rem)] w-full items-center justify-center overflow-hidden sm:h-[clamp(16rem,45svh,28rem)]"
        >
          <DynamicOrigamiText
            data-testid="opening-origami"
            text={committedText}
            transition="refold"
            caption={null}
            themed
            scene={paperScene}
            label={
              committedText
                ? `${committedText}, folded paper. Drag, flick, or tap to unfold.`
                : "Unfolded paper strip. Type a word or pick an emoji to fold."
            }
            className={cn(
              "shrink-0",
              singleEmoji ? "h-[152%] w-[152%]" : "h-full w-full",
            )}
            canvasClassName="block h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
          />
        </div>
      </div>

      {/* Controls directly below the paper: one word input + 6 emoji picks */}
      <div className="leaf px-3.5 py-2.5 sm:px-6 sm:py-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <label className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="sr-only">Word to fold</span>
            <input
              type="text"
              data-testid="opening-word-input"
              value={inputValue}
              onChange={handleInputChange}
              placeholder="Type a word"
              autoComplete="off"
              spellCheck={false}
              aria-label="Word to fold"
              className="min-h-11 w-full min-w-0 border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] px-3.5 text-base font-medium tracking-[0.04em] text-[var(--fold-ink)] placeholder:text-[var(--fold-ink-muted)] focus:border-[var(--fold-accent)]"
            />
          </label>

          <div
            role="group"
            aria-label="Fold an emoji"
            className="grid grid-cols-6 gap-1.5 sm:flex sm:shrink-0 sm:items-center sm:gap-2"
          >
            {EMOJI_CHOICES.map((item) => {
              const active = committedText === item.glyph;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`opening-emoji-${item.id}`}
                  aria-label={`Fold ${item.name}`}
                  aria-pressed={active}
                  onClick={() => handleEmojiPick(item.glyph)}
                  className={cn(
                    "press inline-flex min-h-11 min-w-11 items-center justify-center border text-xl leading-none transition-colors",
                    active
                      ? "border-[var(--fold-accent)] bg-[var(--fold-accent)]/15"
                      : "border-[var(--fold-rule)] bg-[var(--fold-stage)] hover:border-[var(--fold-rule-strong)]",
                  )}
                >
                  <span aria-hidden="true">{item.glyph}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Plain headline + untruncated install command */}
      <div className="leaf leaf-1 px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          <h1 className="text-[clamp(1.2rem,1rem+0.85vw,1.7rem)] font-semibold leading-[1.15] tracking-[-0.028em]">
            React components that fold like paper, installed with shadcn.
          </h1>

          <div
            data-testid="opening-install"
            className="flex min-w-0 shrink-0 items-start justify-between gap-2 border border-current/35 bg-black/15 px-3 py-2 sm:items-center lg:max-w-[38rem]"
          >
            <code
              data-testid="opening-install-code"
              className="min-w-0 whitespace-normal font-mono text-[11px] leading-snug sm:text-sm"
            >
              <span className="whitespace-nowrap">npx shadcn@latest add</span>{" "}
              <span className="break-words [overflow-wrap:anywhere]">
                https://fold-ui.cedrake.dev/r/fold-ui.json
              </span>
            </code>
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? "Copied install command" : "Copy install command"}
              className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 border border-current/35 px-2.5 text-sm font-medium hover:bg-black/15"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
