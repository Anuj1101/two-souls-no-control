export const SUPER_FULL = 100;
export const SUPER_HIT_GAIN = 20;
export const SUPER_REFUND = 50;
export const supers = [
  { name:"THUNDER RUSH", attack:"jab", wind:7, kick:false, lift:.12, power:2.1, forward:16, rise:4, spin:0, knockdown:42, disarm:false },
  { name:"CYCLONE SWEEP", attack:"sweep", wind:11, kick:true, lift:-.25, power:2.0, forward:7, rise:2, spin:12, knockdown:65, disarm:false },
  { name:"EARTH SLAM", attack:"heavy", wind:16, kick:false, lift:-.25, power:2.4, forward:8, rise:-8, spin:3, knockdown:78, disarm:false },
  { name:"METEOR UPPERCUT", attack:"uppercut", wind:12, kick:false, lift:.95, power:2.2, forward:7, rise:17, spin:1, knockdown:58, disarm:false },
  { name:"VORTEX THROW", attack:"hook", wind:12, kick:false, lift:.18, power:2.1, forward:10, rise:7, spin:18, knockdown:69, disarm:false },
  { name:"FROST BREAKER", attack:"heavy", wind:14, kick:false, lift:.12, power:2.2, forward:9, rise:2, spin:2, knockdown:55, disarm:true },
] as const;
export function superFor(id: number) { return supers[id] ?? supers[0]; }
