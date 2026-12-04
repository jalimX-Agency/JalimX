"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * A voice note, drawn the way a chat app draws it: a round play button, the
 * waveform with the played part colored, the time, and a speed toggle. The
 * waveform is the real sound, decoded once; when the file cannot be decoded
 * (a cross-origin answer without CORS headers, an old codec) a neutral
 * stand-in wave is drawn instead — playback and the timer never depend on
 * the decode.
 */

const BARS = 26;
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

export function VoicePlayer({ src: rawSrc, mine = false }: { src: string; mine?: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const host = useRef<HTMLDivElement>(null);
  // A note is fetched and decoded for its wave only once it is on screen:
  // a long conversation holds many, and each one is a trip to the server.
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  // Set when the file itself will not load or play (a failed range probe, an
  // unreadable codec): the button turns signal orange and a tap tries again.
  const [broken, setBroken] = useState(false);

  // iOS Safari cannot decode ogg/opus, the format WhatsApp voice notes
  // arrive in; the backend hands those browsers an AAC copy of the same
  // note instead. Blob URLs (a note just recorded here) play as recorded,
  // so only our own media route gets the switch.
  const src = useMemo(() => {
    if (typeof Audio === "undefined" || !rawSrc.includes("/whatsapp/media/")) return rawSrc;
    const ogg = new Audio().canPlayType('audio/ogg; codecs="opus"');
    if (ogg) return rawSrc;
    return rawSrc + (rawSrc.includes("?") ? "&" : "?") + "format=aac";
  }, [rawSrc]);

  useEffect(() => {
    const el = host.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  // One hidden audio element does the playing; everything visible is ours.
  useEffect(() => {
    const a = new Audio();
    a.preload = seen ? "metadata" : "none";
    a.src = src;
    // Only a first hint: the decoded wave carries the real length, and a
    // late metadata event must not overwrite it with an estimate.
    const onMeta = () =>
      setDuration((d) => (d > 0 ? d : a.duration && isFinite(a.duration) ? a.duration : 0));
    const onTime = () => setCurrent(a.currentTime);
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
    };
    const onError = () => {
      // MEDIA_ERR_* codes: 1 aborted, 2 network, 3 decode, 4 source not
      // supported. Logged so a silent failure keeps its evidence.
      console.warn("voice note failed to load", src, a.error?.code, a.error?.message);
      setPlaying(false);
      setBroken(true);
    };
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnd);
    a.addEventListener("error", onError);
    audioRef.current = a;
    return () => {
      a.pause();
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("ended", onEnd);
      a.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, [src, seen]);

  // The real waveform, decoded in the background.
  useEffect(() => {
    if (!seen) return;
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
          // The decoded buffer always knows the real length; a server
          // without range requests leaves the tag guessing short.
          setDuration(decoded.duration);
        }
      } catch {
        if (live) setPeaks(fallbackPeaks(rawSrc));
      }
    })();
    return () => {
      live = false;
    };
  }, [src, seen]);

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      setBroken(false);
      a.playbackRate = rate;
      void a
        .play()
        .then(() => setPlaying(true))
        .catch((err: unknown) => {
          console.warn("voice note play() rejected", err);
          setPlaying(false);
          setBroken(true);
        });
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
  const restColor = "color-mix(in oklab, var(--fg) 62%, transparent)";

  // The pill player from his reference: big round blue button, a short
  // spaced-out wave of thin bars, the time, a speaker at the end. The
  // speaker is also the speed toggle, so nothing on the pill is dead.
  return (
    <div
      ref={host}
      className={`flex w-72 max-w-full items-center gap-2.5 rounded-full py-2 pl-2 pr-3.5 shadow-[0_2px_8px_rgb(0_0_0/0.10)] ${
        mine ? "bg-[color-mix(in_oklab,var(--link)_8%,var(--ground))]" : "bg-[var(--ground)]"
      }`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={broken ? "This voice note would not play, tap to try again" : playing ? "Pause" : "Play"}
        title={broken ? "This voice note would not play, tap to try again" : undefined}
        className={`flex h-11 w-11 flex-none items-center justify-center rounded-full text-white sm:h-9 sm:w-9 ${
          broken ? "bg-[var(--color-signal)]" : "bg-[var(--link)]"
        }`}
      >
        {playing ? (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>
        ) : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="translate-x-px"><path d="M7 4.8v14.4c0 .9 1 1.5 1.8 1L20 12.9a1.2 1.2 0 0 0 0-2L8.8 3.9c-.8-.5-1.8 0-1.8.9Z"/></svg>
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
        className="flex h-7 min-w-0 flex-1 cursor-pointer items-center justify-center gap-[4px] overflow-hidden"
      >
        {bars.map((h, i) => (
          <span
            key={i}
            className="w-[3px] flex-none rounded-full"
            style={{ height: `${Math.round(h * 100)}%`, background: i / BARS < played ? playedColor : restColor }}
          />
        ))}
      </div>
      <span className="flex-none font-mono text-[0.68rem] tabular-nums text-[var(--fg)]">{clock(shown)}</span>
      <button
        type="button"
        onClick={cycleRate}
        aria-label={`Playback speed ${rate}x, tap to change`}
        title={`Speed ${rate}×, tap to change`}
        className={`relative flex h-6 w-6 flex-none items-center justify-center rounded-full before:absolute before:-inset-2.5 before:content-[""] hover:bg-[var(--color-ink-wash)] ${
          rate === 1 ? "text-[var(--fg-dim)]" : "text-[var(--link)]"
        }`}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" stroke="none"/>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18 6a8.5 8.5 0 0 1 0 12" />
        </svg>
      </button>
    </div>
  );
}
