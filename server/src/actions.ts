import { gear, type Input, type Weapon } from "../../shared/model.ts";
import type { Fighter } from "./physics.ts";
import { SUPER_FULL, SUPER_HIT_GAIN, SUPER_REFUND, superFor } from "../../shared/supers.ts";
import { Vector3 as V, Quaternion as Q } from "three";

// All durations use the authoritative 60 Hz clock.
export const tune = {
  window: 11,
  wind: 8,
  heavyWind: 14,
  regenWait: 12,
  cancelCost: 4,
  refund: 40,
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
import { styles } from "../../shared/model.ts";
export { styles };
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
  bufferedUntil: -1,
  queuedKick: false,
  pending: false,
  vote: -999,
  voted: false,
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
  summary = {
    attempts: 0,
    hits: 0,
    dealt: 0,
    self: 0,
    blocks: 0,
    parries: 0,
    best: 0,
  };
  blockedSince = -1;
  pendingRefund = 0;
  superMeter = 0;
  superUntil = 0;
  refundSuper = false;
  chargeSuper() { this.superMeter = Math.min(SUPER_FULL,this.superMeter+SUPER_HIT_GAIN); }
  launching = false;
  balanceHint = "";
  impactUntil = 0;
  previous = "";
  streak = 0;
  sides = [limb(), limb()];
  picks = [-1, -1];
  shared = tune.shared;
  reserve = [tune.reserve, tune.reserve];
  exhausted = false;
  sync = 0;
  combo = 0;
  lastHit = -999;
  comboName = "";
  private chainMoves: { side: number; kind: string }[] = [];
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
  confirm(i: number, t: number, soloKind?: string) {
    const before = this.combo;
    this.combo = t - this.lastHit <= tune.comboTicks ? this.combo + 1 : 1;
    if (soloKind) {
      if (this.combo === 1 || before === 0) this.chainMoves = [];
      this.chainMoves.push({ side: i, kind: soloKind });
      this.chainMoves = this.chainMoves.slice(-3);
      const last = this.chainMoves.slice(-2);
      const [a, b, c] = this.chainMoves;
      this.comboName =
        a &&
        b &&
        c &&
        a.kind === "punch" &&
        b.kind === "punch" &&
        a.side !== b.side &&
        c.kind === "kick"
          ? "ONE-TWO-KICK"
          : last.length === 2 &&
              last.every((x) => x.kind === "punch") &&
              last[0].side !== last[1].side
            ? "ONE-TWO"
            : this.combo > 1
              ? `${this.combo}-HIT COMBO`
              : "";
    }
    if (this.combo > 1 && this.lastSide !== i) this.addSync(tune.syncGain);
    this.summary.best = Math.max(this.summary.best, this.combo);
    this.lastHit = t;
    this.lastSide = i;
    return 1 + Math.min(tune.comboCap, (this.combo - 1) * 0.1);
  }
  begin(f: Fighter, conflict: boolean) {
    const t = f.a.tick,
      [l, r] = f.inputs;
    const soloSuper = f.a.rules.solo && f.team === 0;
    const threshold = soloSuper ? SUPER_FULL : tune.finish;
    const available = () => soloSuper ? this.superMeter : this.sync;
    this.balanceHint = conflict
      ? "Opposing steps"
      : t < this.impactUntil
        ? "Heavy impact"
        : f.balance < 45
          ? "Off centre · steady your feet"
          : "";
    for (const [i, s] of this.sides.entries()) {
      if (s.pending && t >= s.activeEnd) {
        if (!s.hit) this.combo = 0;
        s.pending = false;
      }
      const vote = f.inputs[i].finish;
      if (vote && !s.voted && available() >= threshold) s.vote = t;
      s.voted = vote;
    }
    if (this.pendingRefund && this.sides.every((s) => !s.pending)) {
      if (this.refundSuper) this.superMeter = Math.min(SUPER_FULL,this.superMeter+this.pendingRefund);
      else this.addSync(this.pendingRefund);
      this.pendingRefund = 0;
    }
    if (
      this.total <= tune.exhaust ||
      f.loadout.every(
        (w, i) =>
          this.reserve[i] + this.shared <
          Math.min(gear.Fist.cost, gear[w].cost),
      )
    )
      this.exhausted = true;
    if (this.total > tune.restore) this.exhausted = false;
    this.launching =
      available() >= threshold &&
      (!soloSuper || t >= this.superUntil) &&
      !this.exhausted &&
      !f.down &&
      t >= this.stun &&
      t >= this.dodgeUntil &&
      this.sides.every(
        (s, i) =>
          (soloSuper ? t - Math.max(...this.sides.map(a=>a.vote)) <= 30 : t-s.vote<=tune.window) &&
          t >= s.end &&
          t >= s.locked &&
          !s.charging &&
          !f.held[i] &&
          !f.inputs[i].guard &&
          !f.inputs[i].recover &&
          !f.inputs[i].jump &&
          !f.inputs[i].swap &&
          !f.inputs[i].grab,
      ) &&
      this.shared >=
        f.loadout.reduce(
          (sum, w, i) => sum + (soloSuper && i===1 ? 0 : Math.max(0, gear[w].cost - this.reserve[i])),
          0,
        );
    if (this.launching) {
      for (const [i, w] of f.loadout.entries()) {
        if (soloSuper && i===1) continue;
        const cost = gear[w].cost,
          local = Math.min(cost, this.reserve[i]);
        this.reserve[i] -= local;
        this.shared -= cost - local;
      }
      if (soloSuper) {
        this.superMeter = 0;
        this.superUntil = t+50;
        this.pendingRefund = SUPER_REFUND;
      } else {
        this.sync -= tune.finish;
        this.pendingRefund = tune.refund;
      }
      this.refundSuper = soloSuper;
      for (const s of this.sides) s.vote = -999;
    }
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
      if (attempting && this.blockedSince < 0) this.blockedSince = t;
      if (
        !attempting ||
        this.exhausted ||
        t - this.blockedSince >= tune.regenWait
      ) {
        const moving = f.inputs.some((i) => i.x || i.z);
        this.regen(
          (f.a.rules.regen / 60) *
            (moving ? 0.65 : 1) *
            (this.sync >= 25 ? 1.08 : 1),
        );
      }
    } else {
      this.blockedSince = -1;
    }
    return t < this.recoverUntil;
  }
  update(f: Fighter, i: number, tandem: boolean) {
    const t = f.a.tick,
      a = this.sides[i],
      other = this.sides[1 - i],
      cmd = { ...f.inputs[i] },
      w = f.loadout[i],
      style = this.style(i);
    const soloSuper = f.a.rules.solo && f.team === 0;
    const launch = this.launching && (!soloSuper || i===0);
    const superMove = launch && soloSuper ? superFor(this.picks[0]) : undefined;
    if (soloSuper && t < this.superUntil && !launch) {
      cmd.punch = cmd.kick = cmd.heavy = false;
      a.bufferedUntil = -1;
    }
    const repeat = a.pressed;
    if (!repeat && (cmd.punch || cmd.kick) && a.end > t && a.end - t <= 6) {
      a.bufferedUntil = a.end;
      a.queuedKick = cmd.kick;
    }
    if (cmd.guard || cmd.heavy || t < this.stun) a.bufferedUntil = -1;
    if (t === a.bufferedUntil) {
      cmd.kick = a.queuedKick;
      cmd.punch = !cmd.kick;
    }
    if (launch) {
      a.lastDir = "";
      cmd.punch = !superMove?.kick;
      cmd.kick = !!superMove?.kick;
      cmd.heavy = false;
    }
    if (cmd.guard && freeForCancel() && this.spend(i, tune.cancelCost)) {
      a.pending = false;
      a.impact = a.activeEnd = a.end = t;
      this.combo = 0;
    }
    function freeForCancel() {
      return (
        t < a.impact &&
        t - a.start < 4 &&
        !a.heavy &&
        !a.finish &&
        !a.kick &&
        w !== "Ram"
      );
    }
    a.pressed = cmd.punch || cmd.kick;
    const free = !f.down && t >= this.stun && t >= a.locked;
    const dir =
      Math.abs(cmd.x) > 0.75
        ? "x" + Math.sign(cmd.x)
        : Math.abs(cmd.z) > 0.75
          ? "z" + Math.sign(cmd.z)
          : "";
    if (!this.launching && dir && dir !== a.lastDir) {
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
      this.spend(
        i,
        (tune.guardDrain * style.guard * (this.sync >= 50 ? 0.9 : 1)) / 60,
      )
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
      } else if (
        launch ||
        a.charging ||
        cmd.kick ||
        (w === "Ram" ? tandem : cmd.punch)
      ) {
        if (a.charging) a.spentCharge = true;
        const charged = a.charging,
          amount = a.charge / tune.chargeTicks;
        const kick = cmd.kick && !charged,
          spec = gear[kick ? "Fist" : w];
        a.charging = false;
        a.charge = 0;
        const heavy = charged || (!!superMove && superMove.attack === "heavy") || (!kick && w === "Hammer");
        const cost = spec.cost + (charged ? Math.ceil(5 + 10 * amount) : 0);
        if (launch || this.spend(i, cost)) {
          a.id++;
          a.pending = true;
          this.summary.attempts++;

          a.start = t;
          a.kick = kick;
          a.heavy = heavy;
          a.strength = amount;
          a.name = superMove?.attack ?? moveName({ ...cmd, kick, heavy: charged }, w);
          a.axis = cmd.aim || cmd.x * 0.55;
          a.lift = superMove?.lift ?? cmd.lift;
          a.impact = t + (superMove?.wind ?? (heavy ? tune.heavyWind : kick ? 10 : tune.wind));
          a.activeEnd = a.impact + 12;
          a.end = superMove ? t+50 :
            t +
            spec.delay +
            6 +
            (charged ? 10 : 0) -
            (w === "Ram" ? 0 : style.speed);
          a.hit = false;
          a.seen.clear();
          a.finish = launch;
          a.coordinated = false;
          if (other.pending && Math.abs(other.start - t) <= tune.window)
            a.coordinated = other.coordinated = true;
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
      summary: { ...this.summary },
      votes: this.sides.map((s) => t - s.vote <= tune.window),
      charge: this.sides.map((s) =>
        Math.round((s.charge * 100) / tune.chargeTicks),
      ),
      dodge: Math.max(0, this.nextDodge - t),
      recover: Math.max(0, this.nextRecovery - t),
      balanceHint: this.balanceHint,
      shared: this.shared,
      reserve: [...this.reserve],
      sync: this.sync,
      superMeter: f.a.rules.solo && f.team === 0 ? this.superMeter : undefined,
      superActive: f.a.rules.solo && f.team === 0 ? Math.max(0,this.superUntil-t) : undefined,
      superName: f.a.rules.solo && f.team === 0 ? superFor(this.picks[0]).name : undefined,
      combo: this.combo,
      comboName: f.a.rules.solo && this.combo > 1 ? this.comboName : undefined,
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
                            : f.inputs[i].z < -0.5
                              ? "moving forward"
                              : Math.abs(f.inputs[i].x) > 0.5
                                ? "stepping"
                                : "ready";
      }),
    };
  }
}
