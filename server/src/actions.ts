import { gear, type Input, type Weapon } from "../../shared/model.ts";
import type { Fighter } from "./physics.ts";
import { Vector3 as V, Quaternion as Q } from "three";

// All durations use the authoritative 60 Hz clock.
export const tune = {
  comboTicks: 36,
  comboCap: 0.4,
  parryTicks: 9,
  guardDrain: 12,
  guardHit: 6,
  shared: 60,
  reserve: 20,
  exhaust: 10,
  restore: 25,
  recoverCost: 10,
  recoverTicks: 24,
  recoverDelay: 90,
  dodgeCost: 12,
  dodgeDelay: 48,
  doubleTap: 14,
  chargeTicks: 45,
  stunMax: 18,
  stunImmunity: 48,
  accidentDelay: 16,
  base: 9,
  velocity: 0.72,
  force: 1.4,
  heavy: 1.55,
  assist: 0.55,
  syncGain: 8,
  finish: 80,
  gripDrain: 9,
};
export const styles = [
  { power: 1, speed: 3, guard: 1.18 }, // Volt
  { power: 0.92, speed: 2, guard: 1 }, // Lynx
  { power: 0.94, speed: 0, guard: 0.68 }, // Atlas
  { power: 1.13, speed: -3, guard: 1 }, // Brim
  { power: 0.96, speed: 0, guard: 1 }, // Orbit
  { power: 0.97, speed: 0, guard: 1.04 }, // Frost
];
export function moveName(i: Input, w: Weapon) {
  if (i.kick)
    return i.jump
      ? "flying"
      : i.z > 0
        ? "sweep"
        : Math.abs(i.x) > 0.5
          ? "side kick"
          : i.lift < -0.4
            ? "low kick"
            : "front kick";
  if (w !== "Fist")
    return { Sword: "slash", Shield: "bash", Hammer: "smash", Ram: "ram" }[w];
  return i.heavy
    ? "heavy"
    : i.lift > 0.45
      ? "uppercut"
      : Math.abs(i.aim) > 0.48 || Math.abs(i.x) > 0.5
        ? "hook"
        : "jab";
}
const limb = () => ({
  id: 0,
  start: -999,
  end: 0,
  impact: 0,
  activeEnd: 0,
  name: "",
  kick: false,
  heavy: false,
  strength: 0,
  spentCharge: false,
  charge: 0,
  charging: false,
  guard: false,
  guardAt: -999,
  guardNext: 0,
  seen: new Set<number>(),
  hit: false,
  locked: 0,
  swap: false,
  lastDir: "",
  tap: "",
  tapAt: -999,
  grip: 0,
  pressed: false,
  repeated: false,
  finish: false,
  coordinated: false,
  axis: 0,
  lift: 0,
});
export type Strike = ReturnType<typeof limb>;
export const phase = (a: Strike, t: number) =>
  a.charging
    ? "charge"
    : t < a.impact
      ? "wind-up"
      : t < a.activeEnd
        ? "active"
        : t < a.end
          ? "recovery"
          : "idle";
export class Actions {
  sides = [limb(), limb()];
  picks = [-1, -1];
  shared = tune.shared;
  reserve = [tune.reserve, tune.reserve];
  exhausted = false;
  sync = 0;
  combo = 0;
  lastHit = -999;
  lastSide = -1;
  stun = 0;
  immune = 0;
  nextDodge = 0;
  nextRecovery = 0;
  recoverUntil = 0;
  recoverHeld = false;
  recovery = "";
  dodgeUntil = 0;
  get total() {
    return this.shared + this.reserve[0] + this.reserve[1];
  }
  style(i: number) {
    return styles[this.picks[i]] ?? { power: 1, speed: 0, guard: 1 };
  }
  spend(i: number, n: number) {
    if (n > this.shared + this.reserve[i] + 1e-6) return false;
    const part = Math.min(this.shared, n);
    this.shared -= part;
    this.reserve[i] = Math.max(0, this.reserve[i] - (n - part));
    return true;
  }
  regen(n: number) {
    const fill = Math.min(tune.shared - this.shared, n);
    this.shared += fill;
    for (let j = 0; j < 2; j++) {
      const i = this.reserve[0] <= this.reserve[1] ? 0 : 1;
      const amount = Math.min(tune.reserve - this.reserve[i], (n - fill) / 2);
      this.reserve[i] += amount;
      if (this.reserve[i] >= tune.reserve)
        this.reserve[1 - i] = Math.min(
          tune.reserve,
          this.reserve[1 - i] + (n - fill) / 2 - amount,
        );
    }
  }
  addSync(n: number) {
    this.sync = Math.max(0, Math.min(100, this.sync + n));
  }
  stagger(t: number, n: number) {
    if (t < this.immune) return;
    this.stun = t + Math.min(tune.stunMax, Math.ceil(n));
    this.immune = this.stun + tune.stunImmunity;
    for (const a of this.sides) {
      a.activeEnd = a.impact = 0;
      a.charging = a.guard = false;
      a.charge = 0;
    }
  }
  confirm(i: number, t: number) {
    this.combo = t - this.lastHit <= tune.comboTicks ? this.combo + 1 : 1;
    if (this.combo > 1 && this.lastSide !== i) this.addSync(tune.syncGain);
    this.lastHit = t;
    this.lastSide = i;
    return 1 + Math.min(tune.comboCap, (this.combo - 1) * 0.1);
  }
  begin(f: Fighter, conflict: boolean) {
    const t = f.a.tick,
      [l, r] = f.inputs;
    if (this.total < tune.exhaust) this.exhausted = true;
    if (this.total > tune.restore) this.exhausted = false;
    if (t - this.lastHit > tune.comboTicks) this.combo = 0;
    if (conflict) this.addSync(-0.8);
    const held = l.recover || r.recover;
    if (held && !this.recoverHeld && t >= this.nextRecovery && t >= this.stun) {
      const i = l.recover ? 0 : 1,
        cmd = f.inputs[i],
        both = l.recover && r.recover;
      const roll = f.down && Math.abs(cmd.x) > 0.5;
      if (this.spend(i, tune.recoverCost)) {
        this.nextRecovery = t + tune.recoverDelay;
        this.recoverUntil = t + tune.recoverTicks;
        this.recovery = both
          ? "team recovery"
          : roll
            ? "roll"
            : cmd.guard
              ? "defensive"
              : "quick rise";
        if (both) {
          this.addSync(10);
          f.down = Math.min(f.down, 12);
        }
        if (roll) {
          f.pelvis.applyImpulse(
            new V(cmd.x * 30, 3, 0).applyQuaternion(
              new Q().setFromAxisAngle(new V(0, 1, 0), f.yaw),
            ),
            true,
          );
          f.chest.applyTorqueImpulse(new V(0, 0, -cmd.x * 2), true);
        }
      }
    }
    this.recoverHeld = held;
    const busy = this.sides.some(
      (a, i) => a.guard || a.charging || a.end > t || !!f.held[i],
    );
    if (t >= this.stun && t >= this.recoverUntil && !busy) {
      const attempting = f.inputs.some(
        (i) => i.guard || i.punch || i.kick || i.heavy,
      );
      if (!attempting || this.exhausted) this.regen(f.a.rules.regen / 60);
    }
    return t < this.recoverUntil;
  }
  update(f: Fighter, i: number, tandem: boolean) {
    const t = f.a.tick,
      a = this.sides[i],
      other = this.sides[1 - i],
      cmd = f.inputs[i],
      w = f.loadout[i],
      style = this.style(i);
    const repeat = a.pressed;
    a.pressed = cmd.punch || cmd.kick;
    const free = !f.down && t >= this.stun && t >= a.locked;
    const dir =
      Math.abs(cmd.x) > 0.75
        ? "x" + Math.sign(cmd.x)
        : Math.abs(cmd.z) > 0.75
          ? "z" + Math.sign(cmd.z)
          : "";
    if (dir && dir !== a.lastDir) {
      if (
        free &&
        !this.exhausted &&
        dir === a.tap &&
        t - a.tapAt <= tune.doubleTap &&
        t >= this.nextDodge &&
        t >= a.end &&
        this.spend(i, tune.dodgeCost)
      ) {
        this.nextDodge = t + tune.dodgeDelay - (this.picks[i] === 1 ? 10 : 0);
        this.dodgeUntil = t + 10;
        const v = new V(cmd.x, 0, cmd.z)
          .normalize()
          .applyQuaternion(new Q().setFromAxisAngle(new V(0, 1, 0), f.yaw))
          .multiplyScalar(3.8);
        for (const b of f.parts)
          b.applyImpulse(v.clone().multiplyScalar(b.mass()), true);
      }
      a.tap = dir;
      a.tapAt = t;
    }
    a.lastDir = dir;
    const was = a.guard;
    a.guard = !!(
      cmd.guard &&
      free &&
      t >= a.end &&
      !a.charging &&
      !this.exhausted &&
      this.spend(i, (tune.guardDrain * style.guard) / 60)
    );
    if (a.guard && !was && t < a.guardNext) a.guardAt = -999;
    if (a.guard && !was && t >= a.guardNext) {
      a.guardAt = t;
      a.guardNext = t + 32;
    }
    if (!cmd.heavy) a.spentCharge = false;
    if (!free || this.exhausted) {
      a.charging = false;
      a.charge = 0;
    }
    if (
      free &&
      t >= a.end &&
      !a.guard &&
      !this.exhausted &&
      t >= this.dodgeUntil
    ) {
      if (
        cmd.heavy &&
        !a.spentCharge &&
        w !== "Ram" &&
        a.charge < tune.chargeTicks
      ) {
        a.charging = true;
        a.charge++;
      } else if (a.charging || cmd.kick || (w === "Ram" ? tandem : cmd.punch)) {
        if (a.charging) a.spentCharge = true;
        const charged = a.charging,
          amount = a.charge / tune.chargeTicks;
        const kick = cmd.kick && !charged,
          spec = gear[kick ? "Fist" : w];
        a.charging = false;
        a.charge = 0;
        const heavy = charged || (!kick && w === "Hammer");
        const cost = spec.cost + (charged ? Math.ceil(5 + 10 * amount) : 0);
        if (this.spend(i, cost)) {
          a.id++;
          a.repeated = repeat && !charged;
          a.start = t;
          a.kick = kick;
          a.heavy = heavy;
          a.strength = amount;
          a.name = moveName({ ...cmd, kick, heavy: charged }, w);
          a.axis = cmd.aim || cmd.x * 0.55;
          a.lift = cmd.lift;
          a.impact = t + (heavy ? 8 : kick ? 5 : 3);
          a.activeEnd = a.impact + 12;
          a.end =
            t +
            spec.delay +
            (charged ? 10 : 0) -
            (w === "Ram" ? 0 : style.speed);
          a.hit = false;
          a.seen.clear();
          a.finish = false;
          a.coordinated = false;
          if (Math.abs(other.start - t) <= 5) {
            a.coordinated = other.coordinated = true;
            if (this.sync >= tune.finish) {
              this.sync -= tune.finish;
              a.finish = other.finish = true;
            } else this.addSync(5);
          }
          if (other.guard) this.addSync(3);
        } else a.charge = 0;
      }
    }
    f.cooldown[i] = Math.max(0, a.end - t);
    f.strike[i] = a.kick ? "kick" : "punch";
    return a;
  }
  snapshot(f: Fighter) {
    const t = f.a.tick;
    return {
      shared: this.shared,
      reserve: [...this.reserve],
      sync: this.sync,
      combo: this.combo,
      exhausted: this.exhausted,
      stun: Math.max(0, this.stun - t),
      weapons: [...f.loadout],
      intent: this.sides.map((a, i) => {
        const p = phase(a, t);
        return this.stun > t
          ? "stagger"
          : a.locked > t
            ? "locked"
            : this.recoverUntil > t
              ? this.recovery
              : this.dodgeUntil > t
                ? "dodge"
                : a.guard
                  ? "guard"
                  : p === "charge"
                    ? "charging"
                    : p !== "idle"
                      ? (a.finish ? "finisher" : a.name) + " " + p
                      : f.held[i]
                        ? "grip"
                        : f.inputs[i].grab
                          ? "grab"
                          : f.inputs[i].jump
                            ? "jump"
                            : "ready";
      }),
    };
  }
}
