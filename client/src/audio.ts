import { create } from "zustand";
import type { Frame } from "../../shared/model";
import { cueSamples, planFeedback, type CueKind } from "./combatFeedback";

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
const lastCue = new Map<CueKind, number>();
export function resetCombatAudio() {
  last.clear();
  lastCue.clear();
}
function play(clip: Clip, rate: number, level: number, delay = 0, priority = false, length = 0.32) {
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
  if (!priority && t - (last.get(clip) ?? -1) < 0.08) return;
  last.set(clip, t);
  const source = ctx.createBufferSource(),
    gain = ctx.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  // Existing recordings are trimmed and faded, not regenerated. Keep their
  // transient audible without stacking long tails over the next hit.
  const begin = t + delay;
  const actual = Math.min(length, buffer.duration / rate);
  // The existing steel recording peaks about 4.7 dB below punch; restore
  // a portion of that difference so parries remain audible.
  const accentLevel = level * (clip === "steel" ? 1.45 : 1);
  gain.gain.setValueAtTime(accentLevel, begin);
  gain.gain.setValueAtTime(accentLevel, begin + Math.max(0, actual - 0.06));
  gain.gain.linearRampToValueAtTime(0, begin + actual);
  source.connect(gain).connect(effects);
  source.onended = () => { source.disconnect(); gain.disconnect(); };
  source.start(begin, 0, actual * rate);
}
export function combatAudio(frame: Frame, previous?: Frame, solo = false) {
  const feedback = planFeedback(frame, previous, solo);
  if (feedback) {
    // Confirmed contacts and special events outrank movement and equipment noise.
    const t = ctx?.currentTime;
    const special = !!feedback.announcement;
    if (t !== undefined && (feedback.cue === "knockout" || t - (lastCue.get(feedback.cue) ?? -2) >= (special ? 0.24 : 0.10))) {
      lastCue.set(feedback.cue, t);
      for (const s of cueSamples(feedback))
        play(s.clip, s.rate, s.level, s.delay, true, feedback.cue === "knockout" ? 0.8 : special ? 0.47 : 0.28);
    }
    return feedback;
  }
  if (frame.result) return;
  // One quieter movement accent per snapshot, never louder than a real hit.
  for (const [i, c] of (frame.combat ?? []).entries()) {
    const old = previous?.combat?.[i];
    if (!old) continue;
    for (const [side, action] of c.intent.entries()) {
      if (c.weapons[side] !== old.weapons[side]) { play("steel", 1.4, 0.25); return; }
      if (action === old.intent[side]) continue;
      if (action.endsWith(" active") || action === "dodge" || action === "roll") {
        play("rush", action.includes("kick") ? 0.94 : 1.25, 0.21);
        return;
      }
    }
  }
}
