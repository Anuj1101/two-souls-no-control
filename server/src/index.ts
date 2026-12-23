import { pair } from "../../shared/roster.ts";
import { validPick } from "../../shared/roster.ts";
import express from "express";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { Server, Socket } from "socket.io";
import { Match } from "./combat.ts";
import {
  blank,
  weapons,
  levels,
  defaults,
  modes,
  limits,
  type Room,
  type Input,
} from "../../shared/model.ts";
const origins = (
  process.env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((value) => new URL(value.trim()).origin);
const app = express(),
  http = createServer(app),
  io = new Server(http, {
    maxHttpBufferSize: 4096,
    cors: { origin: origins },
    allowRequest(req, done) {
      const origin = req.headers.origin;
      done(
        null,
        !origin ||
          origins.includes(origin) ||
          (!process.env.CLIENT_ORIGIN &&
            [
              "http://" + req.headers.host,
              "https://" + req.headers.host,
            ].includes(origin)),
      );
    },
  });
app.get("/health", (_, res) => res.json({ ok: true }));
if (!process.env.CLIENT_ORIGIN) app.use(express.static("client/dist"));
const stride = Math.max(
  1,
  Math.round(60 / Math.min(60, Math.max(5, Number(process.env.HZ) || 20))),
);
const clamp = (n: unknown, a = -1, b = 1) =>
  typeof n === "number" && isFinite(n) ? Math.max(a, Math.min(b, n)) : 0;
function clean(raw: any) {
  const out = blank();
  for (const k of Object.keys(out) as (keyof Input)[])
    Object.assign(out, {
      [k]: typeof out[k] === "boolean" ? raw?.[k] === true : clamp(raw?.[k]),
    });
  return out;
}
class Table {
  game?: Match;
  start = 0;
  sent = false;
  tokens: string[] = [];
  seen: number[] = [];
  lastInput: number[] = [];
  constructor(public data: Room) {}
  update() {
    io.to(this.data.code).emit("room", this.data);
  }
  launch() {
    if (this.game?.stars && this.data.rules.level < levels.length)
      this.data.rules.level++;
    this.game?.close();
    this.game = new Match(this.data.mode, this.data.rules);
    this.game.fighters.forEach(
      (f) => (f.combat.picks = pair(this.data, f.team)),
    );
    this.start = Date.now() + 3000;
    this.sent = false;
    this.update();
    io.to(this.data.code).emit(
      "scene",
      this.game.shapes,
      this.start - Date.now(),
      this.game.frame(),
    );
  }
}
const rooms = new Map<string, Table>();
io.on("connection", (s: Socket) => {
  let t: Table | undefined,
    seat = -1;
  const fail = (msg: string) => s.emit("problem", msg);
  function sit(table: Table, n: number) {
    t = table;
    seat = n;
    const d = t.data;
    d.seats[n] = s.id;
    t.seen[n] = Date.now();
    t.tokens[n] = randomBytes(20).toString("hex");
    s.join(d.code);
    s.emit("seat", n, t.tokens[n], d.code);
    t.update();
    if (t.game)
      s.emit(
        "scene",
        t.game.shapes,
        Math.max(0, t.start - Date.now()),
        t.game.frame(),
      );
  }
  s.on("create", (mode, local, rules) => {
    if (t || !modes.includes(mode) || (local && mode === modes[1]))
      return fail("Invalid mode");
    let code: string;
    do {
      code = randomBytes(3).toString("hex").toUpperCase();
    } while (rooms.has(code));
    const config = { ...defaults };
    for (const [key, [a, b]] of Object.entries(limits))
      if (typeof rules?.[key] === "number")
        Object.assign(config, {
          [key]: Math.round(clamp(rules[key], a, b) * 10) / 10,
        });
    for (const k of ["collision", "environment"] as const)
      if (typeof rules?.[k] === "boolean") config[k] = rules[k];
    for (const key of ["left", "right"] as const)
      if (weapons.includes(rules?.[key])) config[key] = rules[key];
    if (config.left === "Ram" || config.right === "Ram")
      config.left = config.right = "Ram";
    if (mode === "Campaign") {
      config.level = Number.isInteger(rules?.level)
        ? clamp(rules.level, 1, levels.length)
        : 1;
      config.solo = local === true && rules?.solo === true;
    }
    if (mode === "Vs CPU") {
      if (local !== true) return fail("Choose a solo fight");
      config.solo = true;
      config.difficulty = Number.isInteger(rules?.difficulty)
        ? clamp(rules.difficulty, 0, 2)
        : 1;
    }
    const count = mode === modes[1] ? 4 : 2;
    const table = new Table({
      code,
      mode,
      local: local === true,
      host: 0,
      rules: config,
      picks: Array.from({ length: count }, (_, i) =>
        (i === 0 || local === true) && validPick(rules?.picks?.[i])
          ? rules.picks[i]
          : i,
      ),
      seats: Array(count).fill(""),
      ready: Array(count).fill(false),
    });
    rooms.set(code, table);
    sit(table, 0);
    if (table.data.local) table.launch();
  });
  s.on("join", (code, token) => {
    const table = rooms.get(code);
    if (t || !table) return fail("Room unavailable");
    const d = table.data;
    const n =
      typeof token === "string" && token ? table.tokens.indexOf(token) : -1;
    if (n >= 0 && !d.seats[n]) return sit(table, n);
    if (token || d.local) return fail("Seat unavailable");
    const free = d.seats.findIndex((id, i) => !id && !table.tokens[i]);
    if (free < 0) return fail("Room full");
    sit(table, free);
  });
  s.on("pick", (id) => {
    if (
      !t ||
      t.game ||
      t.data.local ||
      t.data.ready[seat] ||
      !validPick(id) ||
      t.data.picks[seat] === id
    )
      return;
    t.data.picks[seat] = id;
    t.update();
  });
  s.on("ready", () => {
    if (!t || t.data.local || (t.game && !t.game.result)) return;
    const d = t.data;
    d.ready[seat] = !d.ready[seat];
    if (d.ready.every(Boolean) && d.seats.every(Boolean)) {
      d.ready.fill(false);
      t.launch();
    }
    t.update();
  });
  s.on("restart", () => {
    if (t?.data.local && t.game?.result) t.launch();
  });
  s.on("input", (raw, other) => {
    if (!t?.game || t.game.result) return;
    const f = t.game.fighters[Math.floor(seat / 2)];
    f.inputs[seat % 2] = clean(raw);
    if (t.data.local) f.inputs[1] = clean(other);
    if (t.data.rules.solo) t.game.rightPunch = other?.punch === true;
    t.lastInput[seat] = Date.now();
  });
  s.on("leave", () => {
    if (t) {
      t.tokens[seat] = "";
      s.disconnect(true);
    }
  });
  s.on("disconnect", () => {
    if (t) {
      t.data.seats[seat] = "";
      t.data.ready[seat] = false;
      t.seen[seat] = Date.now();
      t.update();
    }
  });
});
let previous = performance.now(),
  acc = 0;
setInterval(() => {
  const now = Date.now(),
    p = performance.now();
  acc += Math.min(150, p - previous);
  previous = p;
  while (acc >= 1000 / 60) {
    acc -= 1000 / 60;
    for (const [code, t] of rooms) {
      const d = t.data,
        g = t.game;
      d.seats.forEach((id, i) => {
        if (!id && t.tokens[i] && now - t.seen[i] > 30000) {
          t.tokens[i] = "";
          t.update();
        }
        if (g && now - t.lastInput[i] > 400) {
          g.fighters[i >> 1].inputs[i % 2] = blank();
          if (d.local) g.fighters[0].inputs[1] = blank();
          if (d.rules.solo) g.rightPunch = false;
        }
      });
      if (!d.seats.some(Boolean) && !t.tokens.some(Boolean)) {
        g?.close();
        rooms.delete(code);
        continue;
      }
      if (
        !g ||
        t.sent ||
        now < t.start ||
        !(d.local ? d.seats[0] : d.seats.every(Boolean))
      )
        continue;
      g.step();
      if (g.result || g.tick % stride === 0) {
        const channel = io.to(code);
        if (g.result) {
          channel.emit("frame", g.frame());
          t.sent = true;
        } else channel.volatile.emit("frame", g.frame());
      }
    }
  }
}, 8);
http.listen(Number(process.env.PORT) || 3000, () =>
  console.log("Arena listening on", http.address()),
);
