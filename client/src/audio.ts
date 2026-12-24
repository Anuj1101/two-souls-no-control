import { create } from "zustand";
import type { Frame } from "../../shared/model";

type Clip = "arena" | "punch" | "steel" | "rush";
const volume = (key: string, fallback: number) => {
  const n = Number(localStorage.getItem("souls." + key) ?? fallback);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
};
export const useMix = create(() => ({
  music: volume("music", 30),
  effects: volume("effects", 75),
  muted: localStorage.getItem("souls.muted") === "true",
}));
const clips = new Map<Clip, AudioBuffer>();
let ctx: AudioContext | undefined, music: GainNode, effects: GainNode;
let paused = false,
  inFight = false;
function mix() {
  if (!ctx) return;
  const m = useMix.getState();
  const silent = m.muted || document.hidden || paused;
  music.gain.setTargetAtTime(
    silent ? 0 : (m.music / 100) * (inFight ? 1 : 0.45),
    ctx.currentTime,
    0.06,
  );
  effects.gain.setTargetAtTime(
    silent ? 0 : m.effects / 100,
    ctx.currentTime,
    0.012,
  );
  if (silent && ctx.state === "running") void ctx.suspend().catch(() => {});
  if (!silent && ctx.state !== "running") void ctx.resume().catch(() => {});
}
useMix.subscribe((m) => {
  for (const [k, v] of Object.entries(m))
    localStorage.setItem("souls." + k, String(v));
  mix();
});
document.addEventListener("visibilitychange", mix);
export function sound() {
  if (!window.AudioContext) return;
  if (!ctx) {
    const c = (ctx = new AudioContext());
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 6;
    limiter.connect(c.destination);
    music = c.createGain();
    effects = c.createGain();
    music.gain.value = effects.gain.value = 0;
    music.connect(limiter);
    effects.connect(limiter);
    for (const name of ["punch", "steel", "rush", "arena"] as const) {
      fetch(new URL("audio/" + name + ".mp3", document.baseURI))
        .then((r) => {
          if (!r.ok) throw Error();
          return r.arrayBuffer();
        })
        .then((bytes) => c.decodeAudioData(bytes))
        .then((buffer) => {
          if (name === "arena") {
            const source = c.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            source.connect(music);
            source.start();
          } else clips.set(name, buffer);
        })
        .catch(() => console.warn("Could not load audio", name));
    }
  }
  mix();
}
window.addEventListener("pointerdown", sound, { passive: true });
window.addEventListener("keydown", (e) => {
  if (!e.repeat) sound();
});
export function audioState(stop: boolean, fighting: boolean) {
  if (paused === stop && inFight === fighting) return;
  paused = stop;
  inFight = fighting;
  mix();
}
const last = new Map<Clip, number>();
function play(clip: Clip, rate: number, level: number) {
  const buffer = clips.get(clip);
  if (
    !ctx ||
    !buffer ||
    paused ||
    document.hidden ||
    useMix.getState().muted ||
    ctx.state !== "running"
  )
    return;
  const t = ctx.currentTime;
  if (t - (last.get(clip) ?? -1) < 0.055) return;
  last.set(clip, t);
  const source = ctx.createBufferSource(),
    gain = ctx.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  gain.gain.value = level;
  source.connect(gain).connect(effects);
  source.start();
}
export function combatAudio(frame: Frame, previous?: Frame, solo = false) {
  for (const [i, c] of (frame.combat ?? []).entries()) {
    const old = previous?.combat?.[i];
    if (!old) continue;
    for (const [side, action] of c.intent.entries()) {
      if (c.weapons[side] !== old.weapons[side]) play("steel", 1.4, 0.36);
      if (action === old.intent[side]) continue;
      if (action.endsWith(" active") || action === "dodge" || action === "roll")
        play("rush", action.includes("kick") ? 0.9 : 1.25, 0.32);
    }
  }
  // One accent per class of contact per snapshot prevents contact storms.
  const hits = [...frame.hits]
    .filter((h) => !solo || h.kind === "attack" || (h.self && h.amount >= 6))
    .sort((a, b) => b.amount - a.amount);
  for (const h of hits) {
    const metal = h.source && h.source !== "Fist";
    if (metal || ["PARRY", "BLOCK", "BREAK"].includes(h.effect ?? ""))
      play(
        "steel",
        h.effect === "PARRY"
          ? solo
            ? 1.35
            : 1.2
          : h.effect === "BLOCK"
            ? solo
              ? 0.77
              : 0.72
            : 0.91,
        0.82,
      );
    if (h.amount && h.effect !== "BLOCK")
      play(
        "punch",
        h.self
          ? 1.22
          : solo
            ? Math.max(0.7, 1.05 - h.amount / 80)
            : Math.max(0.63, 1.08 - h.amount / 70),
        solo
          ? Math.min(1, 0.48 + h.amount / 30)
          : Math.min(1, 0.38 + h.amount / 28),
      );
  }
  if (frame.result && !previous?.result) play("rush", 0.57, 0.7);
}
