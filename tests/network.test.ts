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
    const scenes = all.map((s) => next(s, "scene"));
    all.forEach((s) => s.emit("ready"));
    await Promise.all(scenes);
    const first = all.map((s) => next(s, "frame"));
    a.emit("input", { punch: true, x: 200, health: 10000 }, { kick: true });
    const frames = await Promise.all(first);
    for (const [f] of frames) assert.deepEqual(f, frames[0][0]);
    const end = all.map((s) => next(s, "frame", (f: Frame) => !!f.result));
    const results = await Promise.all(end);
    for (const [f] of results) assert.equal(f.result, "Draw");
    const restart = all.map((s) => next(s, "scene"));
    all.forEach((s) => s.emit("ready"));
    for (const [, , f] of await Promise.all(restart)) assert.equal(f.time, 10);
  },
);
