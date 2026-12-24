import type { Hit } from "../../shared/model";
export type Point = { x: number; y: number; z: number; scale?: number };

export const baseAngle = (team: number) => Math.atan2(0.88,0.72) + (team ? Math.PI : 0);
const clamp = (n: number, a: number, b: number) => Math.max(a,Math.min(b,n));
export const damp = (current: number,target: number,dt: number,speed: number) =>
  current + (target-current)*(1-Math.exp(-Math.max(0,dt)*speed));

export function combatFraming(points: Point[], team: number, aspect: number, solo: boolean, dynamic = true) {
  const home = baseAngle(team);
  const center = {
    x: points.reduce((n,p)=>n+p.x,0)/points.length,
    z: points.reduce((n,p)=>n+p.z,0)/points.length,
    y: 0,
  };
  const tallest = Math.max(...points.map(p=>p.scale??1));
  // Aim around the centre of the complete fighter, with a small lift on jumps.
  center.y = 1.05*tallest + clamp(Math.max(...points.map(p=>p.y-1.55*(p.scale??1))),0,1.5)*0.4;
  let angle = home;
  if (dynamic && points.length>1) {
    const a = points[0], b = points[1];
    const dx = b.x-a.x, dz = b.z-a.z;
    if (Math.hypot(dx,dz)>.35) {
      let side = Math.atan2(dz,-dx);
      if (Math.cos(side-home)<0) side+=Math.PI;
      const diff = Math.atan2(Math.sin(side-home),Math.cos(side-home));
      // Stay on the same side of the arena; never orbit a full circle or flip controls.
      angle+=clamp(diff,-0.48,0.48);
    }
  }
  const reach = Math.max(...points.map(p=>Math.hypot(p.x-center.x,p.z-center.z)));
  const width = Math.max(...points.map(p=>Math.abs((p.x-center.x)*Math.cos(angle)-(p.z-center.z)*Math.sin(angle))+.52*(p.scale??1)));
  const depth = Math.max(...points.map(p=>(p.x-center.x)*Math.sin(angle)+(p.z-center.z)*Math.cos(angle)));
  // A wider lens footprint on portrait phones keeps opponents in view.
  const halfFov = Math.tan(22*Math.PI/180);
  const fit = width/(halfFov*Math.max(.32,aspect))*1.06 + depth*.75;
  const heightFit = (1.02*tallest+Math.max(0,center.y-1.05*tallest))/halfFov*1.08;
  const distance = Math.max((solo?3.65:4.25)+reach*.65,fit,heightFit);
  return {center,angle,distance};
}

export function impactStrength(hits: readonly Hit[]) {
  const amount = Math.max(0,...hits.filter(h=>h.kind==="attack"&&!h.self&&h.effect!=="PARRY"&&h.effect!=="BLOCK").map(h=>h.amount));
  return amount>0?Math.min(.17,.043+amount*.0048):0;
}
export function impactOffset(strength: number, elapsed: number, reduced = false) {
  if (reduced || strength<=0 || elapsed>=.27 || elapsed<0) return {side:0,up:0};
  const fade = Math.exp(-elapsed*15)*(1-elapsed/.27);
  return {side:Math.sin(elapsed*66+Math.PI/2)*strength*fade,up:Math.sin(elapsed*83)*strength*.47*fade};
}
