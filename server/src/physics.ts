import { stance } from "../../shared/stance.ts";
import { Actions, tune, phase as attackPhase } from "./actions.ts";
import R from "@dimforge/rapier3d-compat";
import { Vector3 as V, Quaternion as Q, Euler } from "three";
import {
  arenaSize,
  bossScale,
  blank,
  gear,
  type Weapon,
  defaults,
  type Rules,
  type Shape,
  type Frame,
  type Hit,
} from "../../shared/model.ts";
await R.init();
const up = new V(0, 1, 0);
export const pos = (b: R.RigidBody) => new V().copy(b.translation());
export const vel = (b: R.RigidBody) => new V().copy(b.linvel());
// Damped angular servo with bounded impulses and a stiffer outer soft stop.
function servo(b: R.RigidBody, target: Q, power: number) {
  const err = target.clone().multiply(new Q().copy(b.rotation()).invert());
  const axis = new V(err.x, err.y, err.z);
  const omega = axis
    .multiplyScalar((err.w < 0 ? -1 : 1) * (Math.abs(err.w) < 0.75 ? 30 : 21))
    .sub(b.angvel());
  const inertia = b.principalInertia();
  b.applyTorqueImpulse(
    omega
      .multiplyScalar(
        Math.min(inertia.x, inertia.z) * Math.min(0.55, 0.32 * power),
      )
      .clampLength(0, 0.55),
    true,
  );
}
export class Arena {
  world = new R.World({ x: 0, y: -10, z: 0 });
  queue = new R.EventQueue(true);
  shapes: Shape[] = [];
  bodies: R.RigidBody[] = [];
  fighters: Fighter[] = [];
  throws = new Map<
    number,
    { owner: number; until: number; hit: Set<number> }
  >();
  loot: R.RigidBody[] = [];
  hits: Hit[] = [];
  tick = 0;
  result = "";
  constructor(
    public mode = "Training",
    public rules: Rules = { ...defaults },
  ) {
    this.world.gravity.y = -rules.gravity;
    this.world.numSolverIterations = 10;
    const size = arenaSize(mode),
      half = size / 2;
    this.box("floor", [size, 0.4, size], 0, -0.2, 0);
    for (const d of [-1, 1]) {
      this.box("rail", [size, 0.85, 0.32], 0, 0.425, d * half);
      this.box("rail", [0.32, 0.85, size], d * half, 0.425, 0);
    }
    if (mode === "Vs CPU" && rules.environment)
      for (const x of [-3, 3])
        this.box("crate", [0.76, 0.76, 0.76], x, 0.42, 0, 2);
    if (mode === "Training") {
      for (let i = 0; i < 4; i++)
        this.box("crate", [0.76, 0.76, 0.76], i - 3, 0.42, -3, 2);
      this.box("deck", [3, 0.8, 3], 5, 0.4, -4);
      this.box("ramp", [3, 0.16, 3], 5, 0.37, -1.15).setRotation(
        new Q().setFromAxisAngle(new V(1, 0, 0), 0.26),
        true,
      );
      for (const x of [0, 3, -4]) {
        const base = this.box("base", [0.85, 0.2, 0.85], x, 0.1, -1);
        const bag = this.box("dummy", [0.58, 1.65, 0.58], x, 1.06, -1, 5);
        const j = this.world.createImpulseJoint(
          R.JointData.revolute(
            new V(0, 0.1, 0),
            new V(0, -0.825, 0),
            new V(1, 0, 0),
          ),
          base,
          bag,
          true,
        ) as R.RevoluteImpulseJoint;
        j.setLimits(-1, 1);
        j.configureMotorPosition(0, 50, 6);
        j.setContactsEnabled(false);
      }
    }
    this.fighters.push(new Fighter(this, 0));
    if (mode !== "Training") this.fighters.push(new Fighter(this, 1));
    if (mode === "Campaign" && rules.level === 8)
      this.fighters.push(new Fighter(this, 2));
    for (const f of this.fighters)
      for (const w of f.loadout)
        if (w !== "Fist" && w !== "Ram") {
          const item = this.box(
            "loot",
            w === "Sword"
              ? [0.12, 0.65, 0.09]
              : w === "Hammer"
                ? [0.32, 0.56, 0.22]
                : [0.5, 0.13, 0.5],
            0,
            -10,
            0,
            1.25,
          );
          this.shapes[item.userData as number].weapon = w;
          item.setEnabled(false);
          this.loot.push(item);
        }
  }
  box(
    name: string,
    size: number[],
    x: number,
    y: number,
    z: number,
    mass = 0,
    team = -1,
    side = 0,
  ) {
    const b = this.world.createRigidBody(
      (mass ? R.RigidBodyDesc.dynamic() : R.RigidBodyDesc.fixed())
        .setTranslation(x, y, z)
        .setAngularDamping(2)
        .setLinearDamping(0.45)
        .setCcdEnabled(!!mass),
    );
    const bit = team < 0 ? 1 : 2 << team;
    const c = R.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)
      .setFriction(0.82)
      .setCollisionGroups(
        (bit << 16) | (team < 0 || this.rules.collision ? 65535 : 65535 ^ bit),
      );
    if (mass)
      c.setMass(mass).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS);
    this.world.createCollider(c, b);
    b.userData = this.shapes.length;
    this.shapes.push({ name, size, team, side });
    this.bodies.push(b);
    return b;
  }
  close() {
    this.queue.free();
    this.world.free();
  }
}
export class Fighter {
  inputs = [blank(), blank()];
  hp: number;
  readonly scale: number;
  combat = new Actions();
  get energy() {
    return this.combat.total;
  }
  balance = 100;
  down = 0;
  yaw: number;
  parts: R.RigidBody[] = [];
  legs: R.RigidBody[] = [];
  maxHp: number;
  loadout: Weapon[];
  hands: R.RigidBody[] = [];
  pelvis: R.RigidBody;
  chest: R.RigidBody;
  constructor(
    public a: Arena,
    public team: number,
  ) {
    this.hp = a.rules.health;
    this.yaw = team ? Math.PI : 0;
    const level = a.mode === "Campaign" ? a.rules.level : 0;
    const scale = (this.scale = bossScale(a.mode, level, team));
    if (team && level)
      this.hp = Math.round(
        a.rules.health *
          [1, 0.45, 0.55, 0.65, 0.75, 1.25, 0.8, 0.95, 0.55, 1, 1.45][level],
      );
    this.maxHp = this.hp;
    this.loadout =
      team && level && level !== 9
        ? [
            level === 5
              ? "Shield"
              : level === 6
                ? "Sword"
                : level === 10
                  ? "Hammer"
                  : "Fist",
            level === 7 || level === 10 ? "Sword" : "Fist",
          ]
        : [a.rules.left, a.rules.right];
    const dir = team ? -1 : 1;
    const part = (
      name: string,
      size: number[],
      x: number,
      y: number,
      m: number,
      s = 0,
    ) => {
      const b = a.box(
        name,
        size.map((v) => v * scale),
        x * dir * scale +
          (team && level === 8 ? (team === 1 ? -1.15 : 1.15) : 0),
        y * scale,
        dir * (a.mode === "Campaign" || a.mode === "Training" ? 1.8 : 1.5),
        m,
        team,
        s,
      );
      b.setRotation(new Q().setFromAxisAngle(up, this.yaw), true);
      this.parts.push(b);
      return b;
    };
    const link = (
      p: R.RigidBody,
      b: R.RigidBody,
      x: number,
      y: number,
      h: number,
    ) => {
      a.world
        .createImpulseJoint(
          R.JointData.spherical(
            new V(x * scale, y * scale, 0),
            new V(0, h * scale, 0),
          ),
          p,
          b,
          true,
        )
        .setContactsEnabled(false);
    };
    this.pelvis = part("hips", [0.5, 0.25, 0.32], 0, 1.125, 3);
    this.chest = part("torso", [0.62, 0.6, 0.36], 0, 1.55, 4);
    link(this.pelvis, this.chest, 0, 0.125, -0.3);
    link(
      this.chest,
      part("head", [0.48, 0.46, 0.43], 0, 2.08, 1.5),
      0,
      0.3,
      -0.23,
    );
    for (const s of [-1, 1]) {
      let p = this.chest;
      for (const [i, name] of ["arm", "elbow", "hand"].entries()) {
        const h = [0.38, 0.34, 0.26][i],
          w = i === 2 ? 0.29 : 0.2;
        const b = part(name, [w, h, w], s * 0.44, [1.56, 1.2, 0.9][i], 0.72, s);
        link(p, b, i ? 0 : s * 0.44, [0.2, -0.19, -0.17][i], h / 2);
        p = b;
      }
      const weapon = this.loadout[this.hands.length];
      this.hands.push(p);
      this.equip(this.hands.length - 1, weapon);
      p = this.pelvis;
      for (const [i, name] of ["thigh", "shin", "foot"].entries()) {
        const b = part(
          name,
          [0.21, i === 2 ? 0.16 : 0.42, i === 2 ? 0.39 : 0.24],
          s * 0.15,
          [0.79, 0.37, 0.08][i],
          1.15,
          s,
        );
        if (i === 1) {
          const knee = a.world.createImpulseJoint(
            R.JointData.revolute(
              new V(0, -0.21 * scale, 0),
              new V(0, 0.21 * scale, 0),
              new V(1, 0, 0),
            ),
            p,
            b,
            true,
          ) as R.RevoluteImpulseJoint;
          knee.setContactsEnabled(false);
          knee.setLimits(-2.3, 0.12);
          knee.configureMotorPosition(-0.12, 3, 0.35);
        } else
          link(
            p,
            b,
            i ? 0 : s * 0.15,
            i ? -0.21 : -0.125,
            i === 2 ? 0.08 : 0.21,
          );
        p = b;
      }
      this.legs.push(p);
    }
    if (this.loadout[0] === "Ram") {
      const center = pos(this.hands[0]).lerp(pos(this.hands[1]), 0.5);
      const ram = a.box(
        "ram",
        [1.18 * scale, 0.23 * scale, 0.28 * scale],
        center.x,
        center.y,
        center.z - dir * 0.3 * scale,
        1.8,
        team,
      );
      ram.setRotation(new Q().setFromAxisAngle(up, this.yaw), true);
      this.parts.push(ram);
      a.shapes[ram.userData as number].weapon = "Ram";
      this.hands.forEach((hand, i) =>
        a.world
          .createImpulseJoint(
            R.JointData.spherical(
              new V(0, 0, -0.15 * scale),
              new V((i ? 0.44 : -0.44) * scale, 0, 0.15 * scale),
            ),
            hand,
            ram,
            true,
          )
          .setContactsEnabled(false),
      );
    }
  }
  equip(i: number, weapon: Weapon) {
    const a = this.a,
      p = this.hands[i];
    while (p.numColliders() > 1) a.world.removeCollider(p.collider(1), true);
    this.loadout[i] = weapon;
    a.shapes[p.userData as number].weapon = weapon;
    // Extra hand colliders follow the arm servo and resolve physical weapon contacts.
    const attach = (w: number, h: number, d: number, y: number, m: number) => {
      a.world.createCollider(
        R.ColliderDesc.cuboid(
          (w * this.scale) / 2,
          (h * this.scale) / 2,
          (d * this.scale) / 2,
        )
          .setTranslation(0, y * this.scale, 0)
          .setMass(m)
          .setCollisionGroups(p.collider(0).collisionGroups())
          .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS),
        p,
      );
    };
    if (weapon === "Sword") attach(0.115, 0.64, 0.08, -0.46, 0.23);
    if (weapon === "Hammer") {
      attach(0.07, 0.36, 0.07, -0.3, 0.1);
      attach(0.33, 0.22, 0.25, -0.56, 0.65);
    }
    if (weapon === "Shield") attach(0.5, 0.13, 0.52, -0.2, 0.42);
  }
  drop(i: number, throwIt: boolean) {
    const w = this.loadout[i],
      a = this.a;
    if (w === "Ram" || w === "Fist") return false;
    const hand = this.hands[i],
      p = pos(hand),
      dir = new V(0, 0, -1).applyQuaternion(
        new Q().setFromAxisAngle(up, this.yaw),
      );
    const slot = a.loot.find(
      (b) => !b.isEnabled() && a.shapes[b.userData as number].weapon === w,
    );
    if (!slot) return false;
    this.equip(i, "Fist");
    const id = slot.userData as number;
    if (throwIt)
      a.throws.set(id, {
        owner: this.team,
        until: a.tick + 60,
        hit: new Set(),
      });
    else a.throws.delete(id);
    slot.setEnabled(true);
    slot.setTranslation(p.addScaledVector(dir, 0.48), true);
    slot.setLinvel(
      dir.multiplyScalar(throwIt ? 12 : 1).add(new V(0, throwIt ? 2 : 0.5, 0)),
      true,
    );
    slot.setAngvel(new V(throwIt ? 10 : 1, 0, 0), true);
    this.combat.sides[i].locked = a.tick + 12;
    return true;
  }
  reach = [0, 0];
  cooldown = [0, 0];
  strike = ["", ""];
  held: (R.ImpulseJoint | null)[] = [null, null];
  jumpAt = 0;
  strideTick = 0;
  swingFoot = 0;
  drive(footwork?: { x: number; z: number }) {
    const { tick, rules, world } = this.a;
    const sc = this.scale;
    const [l, r] = this.inputs;
    const motion = footwork ?? l;
    const conflict = l.x * r.x + l.z * r.z < 0 || (l.kick && r.kick);
    const recover = this.combat.begin(this, conflict);
    const lean = pos(this.chest).sub(pos(this.pelvis));
    const feet = this.legs.map((b) => pos(b));
    const support = feet.filter(
      (v) => v.y < Math.min(...feet.map((p) => p.y)) + 0.095 * sc,
    );
    const center = this.parts
      .reduce((v, b) => v.addScaledVector(pos(b), b.mass()), new V())
      .divideScalar(this.parts.reduce((n, b) => n + b.mass(), 0));
    const base = support
      .reduce((v, b) => v.add(b), new V())
      .divideScalar(support.length);
    const weight = this.loadout.filter(
      (w) => w === "Hammer" || w === "Ram",
    ).length;
    const instability =
      Math.max(0, Math.hypot(lean.x, lean.z) / sc - 0.23) * 2 +
      Math.max(
        0,
        Math.hypot(center.x - base.x, center.z - base.z) / sc - 0.39,
      ) *
        1.3 +
      weight * 0.07 +
      (support.length === 1 ? 0.12 : 0);
    const aligned = l.x * r.x + l.z * r.z > 0;

    this.balance = Math.max(
      0,
      Math.min(
        100,
        this.balance +
          (conflict
            ? -3 - instability
            : recover
              ? 3
              : tune.assist * rules.assist +
                (aligned ? 0.16 : 0) -
                instability),
      ),
    );
    if (!this.balance && !this.down) {
      this.down = 80;
      this.chest.applyImpulse(new V(0, 0, 13), true);
    }
    if (this.down) {
      this.down -= recover ? 2 : 1;
      if (this.down <= 0) {
        this.down = 0;
        this.balance = 55;
      }
    }

    const assist = this.down ? 0 : recover ? 1.5 : rules.assist;
    const cpu = this.team > 0 && this.a.mode !== "Duo vs Duo";
    const autoStep = cpu || (rules.solo && this.team === 0);
    if (!autoStep) this.yaw += (r.z - l.z) * 0.022;
    const rot = new Q().setFromAxisAngle(up, this.yaw);
    const target = (pitch = 0, roll = 0, yaw = 0) =>
      rot
        .clone()
        .multiply(new Q().setFromEuler(new Euler(pitch, yaw, roll, "YXZ")));
    const top = pos(this.chest);
    const ray = new R.Ray(
      new V(top.x, top.y + 0.3 * sc, top.z),
      new V(0, -1, 0),
    );
    const ground = world.castRay(
      ray,
      4 * sc,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (c) =>
        ["floor", "deck", "ramp", "rail"].includes(
          this.a.shapes[c.parent()!.userData as number].name,
        ),
    );
    if (ground && assist) {
      const error = 1.85 * sc - ground.timeOfImpact;
      this.chest.applyImpulse(
        new V(
          0,
          Math.min(
            12,
            Math.max(
              0,
              (error * 24 - vel(this.chest).y * 2.7) * assist +
                rules.gravity * 0.24,
            ),
          ),
          0,
        ),
        true,
      );
    }
    const ready = !this.down && tick >= this.combat.stun && !recover;
    const settled =
      ready && !motion.x && !motion.z &&
      this.inputs.every((c) => !c.x && !c.z && !c.jump && !c.kick && !c.grab);
    const breath = Math.sin(tick * 0.055 + this.team) * 0.025;
    const guards = this.loadout.map((w, i) =>
      stance(w, this.loadout[1 - i], i ? 1 : -1),
    );
    const tilt = settled ? Math.max(...guards.map((g) => g.lean)) : 0;
    servo(this.pelvis, rot, assist);
    servo(this.chest, tilt ? target(-tilt + breath * 0.3) : rot, assist);
    servo(this.parts[2], tilt ? target(-0.045) : rot, assist);
    const tandem =
      this.loadout[0] === "Ram" &&
      this.energy >= 26 &&
      !this.combat.exhausted &&
      !this.down &&
      tick >= this.combat.stun &&
      this.combat.sides.every(
        (a, k) =>
          tick >= a.end &&
          tick >= a.locked &&
          !this.inputs[k].guard &&
          this.combat.shared + this.combat.reserve[k] >= 13,
      ) &&
      this.inputs.every(
        (cmd, k) => cmd.punch && !cmd.kick && this.cooldown[k] <= 1,
      );
    // Solo and CPU movement specify one travel direction. Only the swing foot advances.
    const travel = new V(motion.x, 0, motion.z).clampLength(0, 1).applyQuaternion(rot);
    const walking =
      autoStep &&
      travel.lengthSq() > 0 &&
      !this.down &&
      !l.jump &&
      !l.kick &&
      !(cpu && r.kick) &&
      ground &&
      ground.timeOfImpact < 2.04 * sc;
    if (!walking) this.strideTick = 0;
    else if (this.strideTick >= 18) {
      const landed =
        pos(this.legs[this.swingFoot]).y <
        top.y + 0.3 * sc - ground.timeOfImpact + 0.115 * sc;
      if (landed || this.strideTick >= 25) {
        this.swingFoot = 1 - this.swingFoot;
        this.strideTick = 0;
      }
    }
    const phase = walking ? Math.min(1, ++this.strideTick / 18) : 0;
    for (const [i, input] of this.inputs.entries()) {
      const s = i ? 1 : -1;
      const [arm, elbow, hand, thigh, shin, foot] = this.parts.slice(3 + i * 6);
      const forward = new V(-input.aim * 0.85, input.lift, -1)
        .normalize()
        .applyQuaternion(rot);
      const move = new V(input.x, 0, input.z)
        .applyQuaternion(rot)
        .clampLength(0, 1);
      const state = this.combat.sides[i];
      if (
        input.swap &&
        !state.swap &&
        !this.held[i] &&
        !this.down &&
        tick >= state.locked &&
        tick >= state.end &&
        tick >= this.combat.stun
      ) {
        if (this.loadout[i] === "Fist") {
          const item = this.a.loot.find(
            (b) => b.isEnabled() && pos(b).distanceTo(pos(this.pelvis)) < 1.65,
          );
          if (item) {
            this.equip(i, this.a.shapes[item.userData as number].weapon!);
            this.a.throws.delete(item.userData as number);
            item.setEnabled(false);
          }
        } else this.drop(i, input.punch);
      }
      state.swap = input.swap;
      const weapon = this.loadout[i];
      const action = this.combat.update(this, i, tandem);
      const guard = action.guard,
        active =
          attackPhase(action, tick) === "active" &&
          tick >= this.combat.stun &&
          !this.down;
      const kick = active && action.kick,
        punch = active && !kick;
      const wind = attackPhase(action, tick) === "wind-up" || action.charging;
      const hook = action.name === "hook" || action.name === "slash";
      if (active) {
        const lateral = action.name === "side kick" || action.name === "sweep";
        const soloSuper = action.finish && this.a.rules.solo && this.team === 0;
        forward
          .set(
            lateral
              ? Math.sign(action.axis || s) * (soloSuper ? 0.5 : 1.4)
              : hook
                ? -s * 0.72
                : -action.axis * 0.85,
            action.name === "uppercut"
              ? soloSuper ? 0.68 : 0.96
              : action.name === "low kick" || action.name === "sweep"
                ? -0.25
                : action.lift,
            -1,
          )
          .normalize()
          .applyQuaternion(rot);
        if (soloSuper && tick < action.impact+4) {
          // Short, physical forward entry; no teleport or out-of-range damage.
          const toward = new V(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
          this.pelvis.applyImpulse(toward.multiplyScalar(1.6),true);
        }
        if (tick === action.impact) {
          const force =
            (kick
              ? 10
              : weapon === "Ram"
                ? 13
                : weapon === "Hammer"
                  ? 14
                  : weapon === "Sword"
                    ? 10
                    : 8) *
            (1 + action.strength * 0.55);
          (kick ? foot : hand).applyImpulse(
            forward.clone().multiplyScalar(force),
            true,
          );
          if (action.finish && this.a.rules.solo && this.team === 0)
            this.pelvis.applyImpulse(forward.clone().setY(0).normalize().multiplyScalar(7),true);
          else if (settled && punch)
            this.pelvis.applyImpulse(
              forward
                .clone()
                .multiplyScalar(
                  -force *
                    (this.a.rules.solo && this.team === 0 && weapon === "Fist"
                      ? 0.28
                      : 0.58),
                ),
              true,
            );
          if (action.name === "flying")
            this.pelvis.applyImpulse(forward.clone().multiplyScalar(12), true);
          if (action.heavy) this.balance = Math.max(0, this.balance - 4);
        }
      }
      const pose = !input.swap
        ? guards[i]
        : stance(weapon, this.loadout[1 - i], s);
      const bend = settled ? pose.bend : 0;
      const lead =
        this.loadout[1] === "Shield" && this.loadout[0] !== "Shield" ? s : -s;
      if (ready && !punch && !input.grab && !this.held[i]) {
        const draw =
          wind && !action.kick && !action.charging
            ? 1
            : action.charging
              ? 1.2
              : 0;
        const raised = weapon === "Hammer" || weapon === "Sword";
        const width = guard ? 0.24 : pose.width + draw * (raised ? 0.14 : 0.05);
        const height = guard
          ? 0.33
          : pose.height + draw * (raised ? 0.19 : -0.055);
        const reach = guard ? 0.56 : pose.reach - draw * (raised ? 0.23 : 0.15);
        // Support the weapon against gravity without pulling the fighter forward.
        const offset = new V(
          s * width,
          (height + 0.68) * Math.min(1, tick / 32) -
            0.68 +
            breath +
            input.lift * 0.22,
          -reach * Math.min(1, tick / 14),
        )
          .multiplyScalar(sc)
          .applyQuaternion(rot);
        const correction = offset
          .add(top)
          .sub(pos(hand))
          .multiplyScalar(2.7)
          .addScaledVector(vel(this.chest).sub(vel(hand)), 0.43)
          .clampLength(0, 0.68);
        hand.applyImpulse(correction, true);
        this.chest.applyImpulse(correction.negate(), true);
        servo(
          arm,
          target(
            (guard ? 1 : pose.arm) * Math.min(1, tick / 14) +
              breath +
              input.lift * 0.28,
            pose.spread,
            input.aim * 0.5,
          ),
          1.3,
        );
        servo(
          elbow,
          target(
            (guard ? 2.72 : pose.elbow) * Math.min(1, tick / 26) +
              input.lift * 0.32,
            pose.tuck,
            input.aim * 0.6,
          ),
          1.35,
        );
        servo(
          hand,
          target(
            (guard && weapon === "Shield"
              ? 1.57
              : pose.wrist + (raised ? 0.42 : 0) * draw) *
              Math.min(1, tick / 30) +
              breath +
              input.lift * 0.46,
            pose.tuck * 0.35,
            input.aim,
          ),
          weapon === "Fist" ? 1 : 1.6,
        );
      } else {
        const pitch = wind
          ? -0.32
          : guard
            ? 1
            : punch || input.grab
              ? 1.56 + action.lift * 0.7
              : 0.32 + input.lift * 0.64;
        servo(
          arm,
          target(
            pitch,
            0.13 * s + (punch && hook ? -s * 0.36 : 0),
            active ? action.axis : input.aim,
          ),
          1.3,
        );
        servo(
          elbow,
          target(
            guard ? 2.72 : punch ? pitch : pitch + 0.68,
            guard ? -s * 0.48 : 0,
            input.aim,
          ),
          1.35,
        );
        servo(
          hand,
          target(
            weapon === "Fist"
              ? pitch
              : guard
                ? 1.55
                : punch
                  ? pitch
                  : 1.12 + input.lift * 0.58,
            0,
            input.aim,
          ),
          weapon === "Fist" ? 1 : 1.6,
        );
      }
      const swing = walking && i === this.swingFoot;
      const lift = swing ? Math.sin(Math.PI * phase) : 0;
      const stride = walking ? (swing ? phase - 0.5 : 0.5 - phase) : 0;
      const step = autoStep
        ? -motion.z * stride * 0.8
        : Math.sin(tick * 0.24) * s * move.length() * 0.45;
      servo(
        thigh,
        target(
          kick
            ? action.name === "low kick" || action.name === "sweep"
              ? 0.84
              : 1.6
            : bend * (1 + lead * 0.65) +
                step +
                (autoStep ? lift * 0.65 : -input.z * 0.28),
          (autoStep ? motion.x * stride * 0.55 : input.x * 0.38) +
            s * (0.09 + bend * 0.48),
        ),
        assist + 0.4,
      );
      servo(
        shin,
        target(
          kick ? 1.35 : step - 0.14 - bend * (1 - lead * 0.65) - lift * 0.52,
          autoStep ? motion.x * stride * 0.55 : input.x * 0.18,
        ),
        assist + 0.4,
      );
      servo(foot, rot, assist);
      if (!this.down && ground && ground.timeOfImpact < 2.2 * sc) {
        if (settled && bend) {
          const stanceFoot = new V(
            s * (0.23 + bend * 0.4),
            0,
            -lead * (0.11 + bend * 0.38),
          )
            .multiplyScalar(sc)
            .applyQuaternion(rot)
            .add(pos(this.pelvis))
            .sub(pos(foot));
          stanceFoot.y = 0;
          const brace = stanceFoot.multiplyScalar(1.3).clampLength(0, 0.26);
          foot.applyImpulse(brace, true);
          this.pelvis.applyImpulse(brace.negate(), true);
        }
        if (walking) {
          // Brake the stance foot against the floor and lift only the leading knee.
          const v = vel(foot);
          const impulse = travel
            .clone()
            .multiplyScalar(swing ? 4.6 * lift : 0)
            .sub(v);
          impulse.y = swing
            ? (top.y +
                0.3 * sc -
                ground.timeOfImpact +
                0.08 * sc +
                0.2 * lift * sc -
                pos(foot).y) *
                24 -
              v.y
            : -1.65;
          foot.applyImpulse(
            impulse
              .multiplyScalar(swing ? 0.65 : 1.05)
              .clampLength(0, swing ? 3 : 4),
            true,
          );
          if (!swing) {
            const hip = vel(this.pelvis);
            hip.y = 0;
            this.pelvis.applyImpulse(
              travel.clone().multiplyScalar(2.3).sub(hip).clampLength(0, 3),
              true,
            );
          }
        } else {
          foot.applyImpulse(
            (autoStep ? new V() : move).clone().multiplyScalar(0.58),
            true,
          );
          if (autoStep) move.set(0, 0, 0);
          // Hip reaction from pushing off with this foot.
          this.pelvis.applyImpulse(
            move
              .clone()
              .multiplyScalar(0.86)
              .addScaledVector(
                new V(vel(this.pelvis).x, 0, vel(this.pelvis).z),
                -0.22,
              ),
            true,
          );
        }
        if (
          input.jump &&
          !this.down &&
          tick >= this.combat.stun &&
          tick >= this.jumpAt &&
          this.combat.spend(i, 16)
        ) {
          this.jumpAt = tick + 48;

          for (const part of this.parts)
            part.applyImpulse(new V(0, part.mass() * 3.2, 0), true);
        }
      }
      this.reach[i] = input.grab ? this.reach[i] + 1 : 0;
      if (
        weapon === "Fist" &&
        input.grab &&
        !punch &&
        !this.held[i] &&
        !this.down &&
        tick >= this.combat.stun &&
        !this.combat.exhausted &&
        tick >= action.locked
      ) {
        const near = this.a.bodies
          .filter(
            (b) =>
              b.isDynamic() &&
              b.isEnabled() &&
              this.a.shapes[b.userData as number].name !== "loot" &&
              b !== hand &&
              b !== elbow &&
              b !== arm &&
              (!this.parts.includes(b) ||
                (this.reach[i] > 16 && pos(hand).distanceTo(pos(b)) < 0.39)) &&
              pos(hand).distanceTo(pos(b)) < 0.54,
          )
          .sort(
            (a, b) =>
              Number(this.parts.includes(a)) - Number(this.parts.includes(b)) ||
              pos(hand).distanceTo(pos(a)) - pos(hand).distanceTo(pos(b)),
          )[0];
        if (near) {
          const offset = pos(hand)
            .sub(pos(near))
            .applyQuaternion(new Q().copy(near.rotation()).invert());
          this.held[i] = world.createImpulseJoint(
            R.JointData.spherical(new V(), offset),
            hand,
            near,
            true,
          );
        }
      }
      const joint = this.held[i];
      let escape = false;
      if (joint) {
        const grabbed = joint.body2(),
          shape = this.a.shapes[grabbed.userData as number],
          enemy = this.a.fighters[shape.team];
        action.grip++;
        escape =
          !this.combat.spend(i, tune.gripDrain / 60) ||
          this.down > 0 ||
          tick < this.combat.stun;
        if (enemy && enemy !== this) {
          const j = shape.side === 1 ? 1 : 0,
            def = enemy.inputs[j];
          if (def.recover && def.grab && enemy.combat.spend(j, 8))
            escape = true;
          if (action.grip > 120) escape = true;
          if (!escape) {
            if (
              shape.name === "hand" ||
              shape.name === "arm" ||
              shape.name === "elbow"
            )
              enemy.combat.sides[j].locked = tick + 3;
            if (action.grip === 15) {
              enemy.combat.sides[j].locked = tick + 15;
              enemy.combat.sides[j].guard = false;
              enemy.balance = Math.max(0, enemy.balance - 15);
            }
            if (input.z)
              grabbed.applyImpulse(
                forward
                  .clone()
                  .multiplyScalar(-input.z * (0.35 + this.energy / 150)),
                true,
              );
            if (input.swap && action.grip >= 12) {
              enemy.drop(j, false);
              escape = true;
            }
          }
        }
      } else action.grip = 0;
      if (joint && (!input.grab || punch || escape)) {
        const b = joint.body2();
        if (punch && this.a.shapes[b.userData as number].name === "crate")
          this.a.throws.set(b.userData as number, {
            owner: this.team,
            until: tick + 60,
            hit: new Set(),
          });
        world.removeImpulseJoint(joint, true);
        if (escape) action.locked = tick + 35;
        this.held[i] = null;
        b.applyImpulse(
          forward
            .multiplyScalar(
              escape
                ? 0
                : punch
                  ? (this.held[1 - i] ? 28 : 18) *
                    (this.combat.picks[i] === 4 ? 1.15 : 1)
                  : 5,
            )
            .add(new V(0, 5, 0)),
          true,
        );
      }
    }
  }
}
