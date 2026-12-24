import type { Frame, Hit } from "../../shared/model";

export type CueKind = "light" | "heavy" | "metal" | "block" | "parry" | "break" | "critical" | "super" | "knockout" | "result";
export type Feedback = { cue: CueKind; amount: number; announcement?: string };
const rank: Record<CueKind, number> = {
  light: 1, metal: 2, heavy: 3, block: 4, break: 5, critical: 6,
  parry: 7, result: 8, super: 9, knockout: 10,
};
export const isCritical = (h: Hit) =>
  h.kind === "attack" && !h.self && h.effect !== "BLOCK" &&
  (h.amount >= 20 || (h.zone === "head" && h.amount >= 13));

function contact(h: Hit, solo: boolean): Feedback | undefined {
  if (h.effect === "SUPER" && h.amount > 0) return {cue:"super",amount:h.amount,announcement:"SUPER HIT"};
  if (h.effect === "PARRY") return { cue: "parry", amount: 0, announcement: "PARRY" };
  if (h.effect === "BLOCK") return { cue: "block", amount: h.amount };
  if (h.effect === "BREAK") return { cue: "break", amount: h.amount, announcement: "GUARD BREAK" };
  if (!h.amount || (solo && h.kind !== "attack" && !(h.self && h.amount >= 6))) return;
  if (isCritical(h)) return { cue: "critical", amount: h.amount, announcement: "CRITICAL HIT" };
  if (h.source && h.source !== "Fist") return { cue: "metal", amount: h.amount };
  return { cue: h.amount >= 12 ? "heavy" : "light", amount: h.amount };
}

export function matchKnockout(frame: Frame) {
  return !!frame.result && frame.result !== "Time up" && frame.stats.some(([hp]) => hp <= 0);
}

// A single clear accent per server snapshot. KO is an HP transition, not any
// result string (timeout, draw and campaign completion are different).
export function planFeedback(frame: Frame, previous?: Frame, solo = false): Feedback | undefined {
  if (previous?.result) return;
  if (previous && frame.stats.some(([hp],i) => hp <= 0 && (previous.stats[i]?.[0] ?? 0) > 0))
    return { cue: "knockout", amount: 0, announcement: "KNOCKOUT" };
  if (previous && (frame.combat?.[0]?.superActive ?? 0)>0 && !(previous.combat?.[0]?.superActive ?? 0))
    return {cue:"super",amount:0,announcement:frame.combat?.[0]?.superName ?? "SUPER"};
  if (frame.result && previous && !previous.result)
    return { cue: "result", amount: 0 };
  return frame.hits.map(h => contact(h, solo)).filter((h): h is Feedback => !!h)
    .sort((a,b) => rank[b.cue] - rank[a.cue] || b.amount - a.amount)[0];
}

// Playback instructions deliberately use only the existing, shipped sound
// recordings; no regenerated or synthesized audio. Pitch, level and timing
// give each confirmed combat event a recognizable profile.
export type Sample = { clip: "punch" | "steel" | "rush"; rate: number; level: number; delay?: number };
export function cueSamples(f: Feedback): Sample[] {
  const strength = Math.min(1, 0.55 + f.amount / 40);
  switch(f.cue) {
    case "light": return [{clip:"punch",rate:1.13,level:strength*0.83}];
    case "heavy": return [{clip:"punch",rate:0.78,level:strength}, {clip:"rush",rate:0.9,level:0.22,delay:0.018}];
    case "metal": return [{clip:"steel",rate:0.96,level:strength*0.86}, {clip:"punch",rate:0.89,level:0.38,delay:0.02}];
    case "block": return [{clip:"steel",rate:0.72,level:0.55}];
    case "parry": return [{clip:"steel",rate:1.55,level:0.94}, {clip:"rush",rate:1.3,level:0.22,delay:0.025}];
    case "break": return [{clip:"steel",rate:0.78,level:0.78},{clip:"punch",rate:0.8,level:0.64,delay:0.028}];
    case "critical": return [{clip:"punch",rate:0.63,level:0.96},{clip:"steel",rate:1.22,level:0.46,delay:0.045}];
    case "super": return [{clip:"rush",rate:0.66,level:0.56},{clip:"punch",rate:0.62,level:0.95,delay:0.06}];
    case "knockout": return [{clip:"punch",rate:0.55,level:0.95},{clip:"rush",rate:0.56,level:0.65,delay:0.075}];
    case "result": return [{clip:"rush",rate:0.9,level:0.36}];
  }
}
