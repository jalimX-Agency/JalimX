"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A voice note, drawn the way a chat app draws it: a round play button, the
 * waveform with the played part colored, the time, and a speed toggle. The
 * waveform is the real sound, decoded once; when the file cannot be decoded
 * (a cross-origin answer without CORS headers, an old codec) a neutral
 * stand-in wave is drawn instead — playback and the timer never depend on
 * the decode.
 */

const BARS = 32;
const clock = (s: number) =>
  !isFinite(s) || s <= 0 ? "0:00" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** A stable stand-in wave when the real one cannot be decoded. */
function fallbackPeaks(seed: string): number[] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return Array.from({ length: BARS }, (_, i) => {
    h = (h * 1103515245 + 12345) >>> 0;
    const envelope = 0.35 + 0.65 * Math.abs(Math.sin((i / BARS) * Math.PI));
    return 0.25 + 0.75 * envelope * ((h % 1000) / 1000);
  });
}

export function VoicePlayer({ src, mine = false }: { src: string; mine?: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);

  // One hidden audio element does the playing; everything visible is ours.
  useEffect(() => {
    const a = new Audio();
    a.preload = "metadata";
    a.src = src;
    const onMeta = () => setDuration(a.duration && isFinite(a.duration) ? a.duration : 0);
    const onTime = () => setCurrent(a.currentTime);
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
    };
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnd);
    audioRef.current = a;
    return () => {
      a.pause();
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("ended", onEnd);
      audioRef.current = null;
    };
  }, [src]);

  // The real waveform, decoded in the background.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch(src, { credentials: "include" });
        if (!res.ok) throw new Error(String(res.status));
        const buf = await res.arrayBuffer();
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) throw new Error("no web audio");
        const ctx = new Ctx();
        const decoded = await ctx.decodeAudioData(buf);
        const data = decoded.getChannelData(0);
        const bucket = Math.max(1, Math.floor(data.length / BARS));
        const out: number[] = [];
        for (let i = 0; i < BARS; i++) {
          let max = 0;
          for (let j = 0; j < bucket; j += 64) {
            const v = Math.abs(data[i * bucket + j] ?? 0);
            if (v > max) max = v;
          }
          out.push(max);
        }
        void ctx.close();
        const top = Math.max(...out, 0.01);
        if (live) {
          setPeaks(out.map((v) => 0.22 + 0.78 * (v / top)));
          // Some audio (streamed ogg) carries no duration in its metadata;
          // the decoded buffer always knows the real length.
          setDuration((d) => (d > 0 ? d : decoded.duration));
        }
      } catch {
        if (live) setPeaks(fallbackPeaks(src));
      }
    })();
    return () => {
      live = false;
    };
  }, [src]);

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      a.playbackRate = rate;
      void a.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      a.pause();
      setPlaying(false);
    }
  }

  function cycleRate() {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    const a = audioRef.current;
    if (!a || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    a.currentTime = frac * duration;
    setCurrent(a.currentTime);
  }

  const bars = peaks ?? fallbackPeaks(src);
  const played = duration > 0 ? current / duration : 0;
  const shown = playing || current > 0 ? current : duration;
  const playedColor = "var(--link)";
  const restColor = "color-mix(in oklab, var(--fg) 32%, transparent)";

  // The pill player from the reference: round blue button, thin bars, time.
  return (
    <div
      className={`flex w-64 max-w-full items-center gap-2 rounded-full border border-[var(--hairline)] py-1.5 pl-1.5 pr-3 ${
        mine ? "bg-[color-mix(in_oklab,var(--link)_8%,var(--ground))]" : "bg-[var(--ground)]"
      }`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause" : "Play"}
        className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[var(--link)] text-[var(--ground)]"
      >
        {playing ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>
        ) : (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="translate-x-px"><path d="M7 4.8v14.4c0 .9 1 1.5 1.8 1L20 12.9a1.2 1.2 0 0 0 0-2L8.8 3.9c-.8-.5-1.8 0-1.8.9Z"/></svg>
        )}
      </button>
      <div
        role="slider"
        aria-label="Position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(current)}
        tabIndex={0}
        onClick={seek}
        onKeyDown={(e) => {
          const a = audioRef.current;
          if (!a || !duration) return;
          if (e.key === "ArrowRight") a.currentTime = Math.min(duration, a.currentTime + 5);
          if (e.key === "ArrowLeft") a.currentTime = Math.max(0, a.currentTime - 5);
        }}
        className="flex h-7 min-w-0 flex-1 cursor-pointer items-center justify-between gap-[2px] overflow-hidden"
      >
        {bars.map((h, i) => (
          <span
            key={i}
            className="w-[2px] flex-none rounded-full"
            style={{ height: `${Math.round(h * 100)}%`, background: i / BARS < played ? playedColor : restColor }}
          />
        ))}
      </div>
      <span className="flex-none font-mono text-[0.62rem] tabular-nums text-[var(--fg-dim)]">{clock(shown)}</span>
      <button
        type="button"
        onClick={cycleRate}
        aria-label="Playback speed"
        className="flex-none rounded-full px-1 py-0.5 font-mono text-[0.6rem] tabular-nums text-[var(--fg-faint)] hover:bg-[var(--color-ink-wash)] hover:text-[var(--fg)]"
      >
        {rate}×
      </button>
    </div>
  );
}
