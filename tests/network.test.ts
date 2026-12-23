import { spawn } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";
import { io, type Socket } from "socket.io-client";
import type { Frame } from "../shared/model.ts";
function next(
  s: Socket,
  name: string,
  filter = (...args: any[]) => true,
): Promise<any[]> {
  return new Promise((resolve) => {
    const listener = (...args: any[]) => {
      if (filter(...args)) {
        s.off(name, listener);
        resolve(args);
      }
    };
    s.on(name, listener);
  });
}
test(
  "four seats, identical snapshots, end and restart",
  { timeout: 30000 },
  async (t) => {
    const server = spawn(
      process.execPath,
      ["--import", "tsx", "server/src/index.ts"],
      { env: { ...process.env, PORT: "3298" } },
    );
    const all: Socket[] = [];
    t.after(() => {
      all.forEach((s) => s.disconnect());
      server.kill();
    });
    const open = () => {
      const s = io("http://127.0.0.1:3298", { forceNew: true });
      all.push(s);
      return s;
    };
    const a = open();
    await next(a, "connect");
    a.emit("create", "Duo vs Duo", false, { seconds: 10 });
    const [seat, , code] = await next(a, "seat");
    assert.equal(seat, 0);
    for (let i = 1; i <= 3; i++) {
      const s = open();
      s.emit("join", code);
      const [n] = await next(s, "seat");
      assert.equal(n, i);
    }
    const changed = all.map((s) => next(s, "room", (r) => r.picks[2] === 5));
    all[2].emit("pick", 999);
    all[2].emit("pick", 5, 0);
    for (const [r] of await Promise.all(changed))
      assert.deepEqual(r.picks, [0, 1, 5, 3]);
    const scenes = all.map((s) => next(s, "scene"));
    all.forEach((s) => s.emit("ready"));
    await Promise.all(scenes);
    const first = all.map((s) => next(s, "frame"));
    a.emit("input", { punch: true, x: 200, health: 10000 }, { kick: true });
    const frames = await Promise.all(first);
    assert.equal(frames[0][0].combat.length, 2);
    assert.equal(frames[0][0].combat[0].reserve.length, 2);
    for (const [f] of frames) assert.deepEqual(f, frames[0][0]);
    const end = all.map((s) => next(s, "frame", (f: Frame) => !!f.result));
    const results = await Promise.all(end);
    for (const [f] of results) assert.equal(f.result, "Draw");
    const restart = all.map((s) => next(s, "scene"));
    all.forEach((s) => s.emit("ready"));
    for (const [, , f] of await Promise.all(restart)) assert.equal(f.time, 10);
  },
);
test(
  "solo campaign advances after a win and keeps loadout",
  { timeout: 18000 },
  async (t) => {
    const server = spawn(
      process.execPath,
      ["--import", "tsx", "server/src/index.ts"],
      { env: { ...process.env, PORT: "3299" } },
    );
    const s = io("http://127.0.0.1:3299");
    t.after(() => {
      s.disconnect();
      server.kill();
    });
    await next(s, "connect");
    s.emit("create", "Campaign", true, {
      solo: true,
      left: "Sword",
      right: "Hammer",
      health: 40,
    });
    await next(s, "scene");
    const timer = setInterval(
      () => s.emit("input", { z: -1, punch: true }),
      50,
    );
    t.after(() => clearInterval(timer));
    const [finished] = await next(s, "frame", (f: Frame) => !!f.result);
    assert.ok(finished.stars);
    s.emit("restart");
    const [room] = await next(s, "room");
    assert.equal(room.rules.level, 2);
    assert.equal(room.rules.left, "Sword");
  },
);
test(
  "queue, seat selection, team ping, AI substitution and ticket restoration",
  { timeout: 18000 },
  async (t) => {
    const server = spawn(
      process.execPath,
      ["--import", "tsx", "server/src/index.ts"],
      { env: { ...process.env, PORT: "3301" } },
    );
    const all: Socket[] = [];
    const connect = () => {
      const s = io("http://127.0.0.1:3301", { forceNew: true });
      all.push(s);
      return s;
    };
    t.after(() => {
      all.forEach((s) => s.disconnect());
      server.kill();
    });
    const host = connect();
    await next(host, "connect");
    host.emit("create", "Duo vs Duo", false, {}, true);
    const [, , code] = await next(host, "seat");
    host.emit("moveSeat", 1);
    assert.equal((await next(host, "seat"))[0], 1);
    let key = "";
    for (let i = 0; i < 3; i++) {
      const s = connect();
      s.emit("create", "Duo vs Duo", false, {}, true);
      const [n, token, room] = await next(s, "seat");
      assert.equal(room, code);
      if (i === 0) {
        key = token;
        assert.equal(n, 0);
      }
    }
    const offer = next(host, "room", (r) => r.swaps?.[2] === 3);
    all[2].emit("moveSeat", 3);
    await offer;
    const moved = next(all[2], "seat");
    all[3].emit("moveSeat", 2);
    assert.equal((await moved)[0], 3);
    const started = next(host, "scene");
    all.forEach((s) => s.emit("ready"));
    await started;
    host.emit("signal", 2);
    assert.equal((await next(all[1], "signal"))[0], 2);
    host.emit("pause");
    const [before] = await next(host, "frame");
    all[1].disconnect();
    const [vacant] = await next(host, "room", (r) => !r.seats[0]);
    assert.ok(vacant.expires[0] > Date.now());
    const [after] = await next(
      host,
      "frame",
      (f) => f.time < before.time - 0.2,
    );
    assert.ok(after.time < before.time);
    const restored = connect();
    restored.emit("join", code, key);
    assert.equal((await next(restored, "seat"))[0], 0);
    restored.emit("input", { guard: true });
    await next(host, "frame", (f) => f.combat[0].intent[0] === "guard");
  },
);
test(
  "local pause freezes the server clock and resumes without catch-up",
  { timeout: 15000 },
  async (t) => {
    const server = spawn(
      process.execPath,
      ["--import", "tsx", "server/src/index.ts"],
      { env: { ...process.env, PORT: "3302" } },
    );
    const s = io("http://127.0.0.1:3302");
    t.after(() => {
      s.disconnect();
      server.kill();
    });
    await next(s, "connect");
    s.emit("create", "Vs CPU", true, { profile: "Tactical" });
    const [before] = await next(s, "frame");
    s.emit("pause");
    const [paused] = await next(s, "room", (r) => r.paused);
    assert.equal(paused.rules.profile, "Tactical");
    let frames = 0;
    s.on("frame", () => frames++);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(frames, 0);
    s.emit("pause");
    const [after] = await next(s, "frame");
    assert.ok(before.time - after.time < 0.35);
  },
);
test(
  "AI fill is host-only, respects readiness and allows human takeover",
  { timeout: 15000 },
  async (t) => {
    const server = spawn(
      process.execPath,
      ["--import", "tsx", "server/src/index.ts"],
      { env: { ...process.env, PORT: "3303" } },
    );
    const open = () => io("http://127.0.0.1:3303", { forceNew: true });
    const a = open(),
      b = open(),
      c = open();
    t.after(() => {
      for (const s of [a, b, c]) s.disconnect();
      server.kill();
    });
    await next(a, "connect");
    a.emit("create", "Duo vs Duo", false, {});
    const [, , code] = await next(a, "seat");
    b.emit("join", code);
    await next(b, "seat");
    b.emit("fillAI", true);
    b.emit("ready");
    const [room] = await next(a, "room", (r) => r.ready[1]);
    assert.ok(!room.fillAI);
    a.emit("fillAI", true);
    const [changed] = await next(a, "room", (r) => r.fillAI);
    assert.ok(!changed.ready.some(Boolean));
    a.emit("ready");
    await next(a, "room", (r) => r.ready[0]);
    b.emit("ready");
    await next(a, "scene");
    await next(a, "frame", (f) =>
      f.combat[1].intent.some((v: string) => v === "moving forward"),
    );
    c.emit("join", code);
    assert.equal((await next(c, "seat"))[0], 2);
    c.emit("input", { guard: true });
    await next(a, "frame", (f) => f.combat[1].intent[0] === "guard");
  },
);
