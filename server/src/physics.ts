import R from "@dimforge/rapier3d-compat";
import { Vector3 as V, Quaternion as Q, Euler } from "three";
import {
  blank,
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
  hits: Hit[] = [];
  tick = 0;
  result = "";
  constructor(
    public mode = "Training",
    public rules: Rules = { ...defaults },
  ) {
    this.world.gravity.y = -rules.gravity;
    this.world.numSolverIterations = 10;
    this.box("floor", [16, 0.4, 16], 0, -0.2, 0);
    for (const d of [-1, 1]) {
      this.box("rail", [16, 0.85, 0.32], 0, 0.425, d * 8);
      this.box("rail", [0.32, 0.85, 16], d * 8, 0.425, 0);
    }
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
  energy = 100;
  balance = 100;
  down = 0;
  yaw: number;
  parts: R.RigidBody[] = [];
  legs: R.RigidBody[] = [];
  hands: R.RigidBody[] = [];
  pelvis: R.RigidBody;
  chest: R.RigidBody;
  constructor(
    public a: Arena,
    public team: number,
  ) {
    this.hp = a.rules.health;
    this.yaw = team * Math.PI;
    const dir = team ? -1 : 1;
    const part = (
      name: string,
      size: number[],
      x: number,
      y: number,
      m: number,
      s = 0,
    ) => {
      const b = a.box(name, size, x * dir, y, dir * 1.8, m, team, s);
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
          R.JointData.spherical(new V(x, y, 0), new V(0, h, 0)),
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
      this.hands.push(p);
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
              new V(0, -0.21, 0),
              new V(0, 0.21, 0),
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
  }
  reach = [0, 0];
  cooldown = [0, 0];
  strike = ["", ""];
  held: (R.ImpulseJoint | null)[] = [null, null];
  jumpAt = 0;
  drive() {
    const { tick, rules, world } = this.a;
    const [l, r] = this.inputs;
    const conflict = l.x * r.x + l.z * r.z < 0 || (l.kick && r.kick);
    const recover = l.recover || r.recover;
    this.balance = Math.max(
      0,
      Math.min(
        100,
        this.balance + (conflict ? -3 : recover ? 3 : 0.55 * rules.assist),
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
    this.energy = Math.min(100, this.energy + rules.regen / 60);
    const assist = this.down ? 0 : recover ? 1.5 : rules.assist;
    this.yaw += (r.z - l.z) * 0.022;
    const rot = new Q().setFromAxisAngle(up, this.yaw);
    const target = (pitch = 0, roll = 0, yaw = 0) =>
      rot
        .clone()
        .multiply(new Q().setFromEuler(new Euler(pitch, yaw, roll, "YXZ")));
    const top = pos(this.chest);
    const ray = new R.Ray(new V(top.x, top.y + 0.3, top.z), new V(0, -1, 0));
    const ground = world.castRay(
      ray,
      4,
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
      const error = 1.85 - ground.timeOfImpact;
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
    for (const b of this.parts.slice(0, 3)) servo(b, rot, assist);
    for (const [i, input] of this.inputs.entries()) {
      const s = i ? 1 : -1;
      const [arm, elbow, hand, thigh, shin, foot] = this.parts.slice(3 + i * 6);
      const forward = new V(-input.aim * 0.85, input.lift, -1)
        .normalize()
        .applyQuaternion(rot);
      const move = new V(input.x, 0, input.z)
        .applyQuaternion(rot)
        .clampLength(0, 1);
      if (this.cooldown[i] > 0) this.cooldown[i]--;
      if (
        !this.cooldown[i] &&
        this.energy >= 9 &&
        (input.punch || input.kick)
      ) {
        this.cooldown[i] = 26;
        this.strike[i] = input.kick ? "kick" : "punch";
        this.energy -= 9;
        const b = input.kick ? foot : hand;
        b.applyImpulse(
          forward.clone().multiplyScalar(input.kick ? 10 : 8),
          true,
        );
      }
      const active = this.cooldown[i] > 14;
      const kick = active && this.strike[i] === "kick",
        punch = active && !kick;
      const pitch = input.guard
        ? 1
        : punch || input.grab
          ? 1.56 + input.lift * 0.7
          : 0.32 + input.lift * 0.64;
      servo(arm, target(pitch, 0.13 * s, input.aim), 1.3);
      servo(
        elbow,
        target(
          input.guard ? 2.72 : punch ? pitch : pitch + 0.68,
          input.guard ? -s * 0.48 : 0,
          input.aim,
        ),
        1.35,
      );
      servo(hand, target(pitch, 0, input.aim), 1);
      const step = Math.sin(tick * 0.24) * s * move.length() * 0.45;
      servo(
        thigh,
        target(kick ? 1.6 : step - input.z * 0.28, input.x * 0.38 + s * 0.09),
        assist + 0.4,
      );
      servo(
        shin,
        target(kick ? 1.35 : step - 0.14, input.x * 0.18),
        assist + 0.4,
      );
      servo(foot, rot, assist);
      if (!this.down && ground && ground.timeOfImpact < 2.2) {
        foot.applyImpulse(move.clone().multiplyScalar(0.58), true);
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
        if (input.jump && tick >= this.jumpAt && this.energy >= 16) {
          this.jumpAt = tick + 48;
          this.energy -= 16;
          for (const part of this.parts)
            part.applyImpulse(new V(0, part.mass() * 3.2, 0), true);
        }
      }
      this.reach[i] = input.grab ? this.reach[i] + 1 : 0;
      if (input.grab && !punch && !this.held[i]) {
        const near = this.a.bodies
          .filter(
            (b) =>
              b.isDynamic() &&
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
      if (joint && (!input.grab || punch)) {
        const b = joint.body2();
        world.removeImpulseJoint(joint, true);
        this.held[i] = null;
        b.applyImpulse(
          forward.multiplyScalar(punch ? 18 : 5).add(new V(0, 5, 0)),
          true,
        );
      }
    }
  }
}
