import { pair } from "../../shared/roster.ts";
import { validPick } from "../../shared/roster.ts";
import express from "express";
import { accountRouter, connectAccounts, type Accounts } from "./accounts.ts";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { Server, Socket } from "socket.io";
import { Match } from "./combat.ts";
import {
  blank,
  profiles,
  weapons,
  levels,
  defaults,
  modes,
  limits,
  type Room,
  type Input,
} from "../../shared/model.ts";
const origins = [
  process.env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173",
  process.env.PORTAL_ORIGINS || "",
]
  .join(",")
  .split(",")
  .filter((value) => value.trim())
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
// Render's reverse proxy terminates HTTPS. Trust only a single proxy hop.
if (process.env.RENDER === "true") app.set("trust proxy", 1);
let accounts: Accounts | undefined;
void connectAccounts().then((value) => {
  accounts = value;
});
app.use(
  "/api/account",
  accountRouter(() => accounts),
);
app.get("/health", (_, res) => res.json({ ok: true, accounts: !!accounts }));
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
  requests = new Map<number, number>();
  buffered = new Map<number, Input>();
  update() {
    if (!this.data.seats[this.data.host])
      this.data.host = this.data.seats.findIndex(Boolean);
    this.data.swaps = this.data.seats.map((_, i) => this.requests.get(i) ?? -1);
    this.data.expires = this.data.seats.map((id, i) =>
      !id && this.tokens[i] ? this.seen[i] + 30000 : 0,
    );

    io.to(this.data.code).emit("room", this.data);
  }
  launch() {
    if (this.game?.stars && this.data.rules.level < levels.length)
      this.data.rules.level++;
    this.game?.close();
    this.requests.clear();
    this.buffered.clear();
    this.data.paused = false;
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
io.use(async (s, next) => {
  try {
    const user = await accounts?.fromCookie(s.request.headers.cookie);
    if (user) {
      s.data.accountId = user._id;
      s.data.accountStars = accounts?.profile(user).stars;
    }
  } catch {
    /* Database outages never prevent guest play. */
  }
  next();
});
io.on("connection", (s: Socket) => {
  let t: Table | undefined,
    seat = -1;
  const fail = (msg: string) => s.emit("problem", msg);
  function sit(table: Table, n: number, broadcast = true) {
    t = table;
    s.data.sit = sit;
    table.requests.clear();
    seat = n;
    const d = t.data;
    d.seats[n] = s.id;
    t.seen[n] = Date.now();
    t.lastInput[n] = 0;
    t.buffered.delete(n);
    if (t.game) t.game.fighters[n >> 1].inputs[n % 2] = blank();

    t.tokens[n] = randomBytes(20).toString("hex");
    s.join(d.code);
    s.emit("seat", n, t.tokens[n], d.code);
    if (broadcast) t.update();
    if (t.game)
      s.emit(
        "scene",
        t.game.shapes,
        Math.max(0, t.start - Date.now()),
        t.game.frame(),
      );
  }
  s.on("create", (mode, local, rules, queue = false) => {
    if (queue === true && !t) {
      for (const table of rooms.values()) {
        if (!table.data.queue || table.game) continue;
        const free = table.data.seats.findIndex(
          (id, i) => !id && !table.tokens[i],
        );
        if (free >= 0) return sit(table, free);
      }
      mode = "Duo vs Duo";
      local = false;
      rules = {};
    }
    if (t || !modes.includes(mode) || (local && mode === modes[1]))
      return fail("Invalid mode");
    if (rooms.size >= (Number(process.env.MAX_ROOMS) || 100))
      return fail("Arena busy. Try again soon.");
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
    if (mode === "Training" || mode === "Boss")
      config.solo = local === true && rules?.solo === true;
    if (mode === "Campaign") {
      config.level = Number.isInteger(rules?.level)
        ? clamp(rules.level, 1, levels.length)
        : 1;
      if (
        s.data.accountId &&
        config.level > 1 &&
        !s.data.accountStars?.[config.level - 2]
      )
        return fail("Complete the previous campaign level first");
      config.solo = local === true && rules?.solo === true;
    }
    if (mode === "Vs CPU") {
      if (local !== true) return fail("Choose a solo fight");
      if (profiles.includes(rules?.profile)) config.profile = rules.profile;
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
      queue: queue === true,
      rules: config,
      picks: Array.from({ length: count }, (_, i) =>
        config.solo && i === 1
          ? validPick(rules?.picks?.[0])
            ? rules.picks[0]
            : 0
          : (i === 0 || local === true) && validPick(rules?.picks?.[i])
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
  let lastPing = 0;
  s.on("latency", (cb) => {
    if (typeof cb === "function") cb();
  });
  s.on("signal", (id) => {
    if (
      !t?.game ||
      t.game.result ||
      t.data.local ||
      ![0, 1, 2, 3].includes(id) ||
      Date.now() - lastPing < 800
    )
      return;
    lastPing = Date.now();
    const mate = t.data.seats[seat ^ 1];
    if (mate) io.to(mate).emit("signal", id);
  });
  s.on("pause", () => {
    if (!t?.game || !t.data.local || t.game.result || Date.now() < t.start)
      return;
    t.data.paused = !t.data.paused;
    t.buffered.clear();
    t.game.fighters[0].inputs = [blank(), blank()];
    t.game.rightPunch = false;
    t.update();
  });
  s.on("moveSeat", (n) => {
    if (
      !t ||
      t.game ||
      t.data.local ||
      !Number.isInteger(n) ||
      n < 0 ||
      n >= t.data.seats.length ||
      seat === n
    )
      return;
    const occupant = io.sockets.sockets.get(t.data.seats[n]);
    if (occupant) {
      if (t.requests.get(n) !== seat) {
        if (t.requests.get(seat) === n) t.requests.delete(seat);
        else t.requests.set(seat, n);
        t.update();
        return;
      }
      const table = t,
        old = seat,
        d = t.data;
      if (d.host === old) d.host = n;
      else if (d.host === n) d.host = old;
      [d.picks[n], d.picks[old]] = [d.picks[old], d.picks[n]];
      d.ready.fill(false);
      occupant.data.sit(table, old, false);
      sit(table, n);
      return;
    }
    if (t.tokens[n]) return;
    const d = t.data;
    if (d.host === seat) d.host = n;
    d.seats[seat] = "";
    t.tokens[seat] = "";
    d.ready[seat] = false;
    [d.picks[n], d.picks[seat]] = [d.picks[seat], d.picks[n]];
    sit(t, n);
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
  s.on("fillAI", (enabled) => {
    if (
      !t ||
      t.game ||
      t.data.local ||
      seat !== t.data.host ||
      typeof enabled !== "boolean" ||
      enabled === !!t.data.fillAI
    )
      return;
    t.data.fillAI = enabled;
    t.data.ready.fill(false);
    t.update();
  });
  s.on("ready", () => {
    if (!t || t.data.local || (t.game && !t.game.result)) return;
    const d = t.data;
    d.ready[seat] = !d.ready[seat];
    if (
      d.ready.every(
        (ready, i) => ready || (!d.seats[i] && (d.fillAI || !!t?.game?.result)),
      )
    ) {
      d.ready.fill(false);
      t.launch();
    }
    t.update();
  });
  s.on("restart", () => {
    if (t?.data.local && t.game?.result) t.launch();
  });
  s.on("input", (raw, other) => {
    if (!t?.game || t.game.result || t.data.paused) return;
    const f = t.game.fighters[Math.floor(seat / 2)];
    const cmd = clean(raw);
    if (!t.data.local) {
      const pending = t.buffered.get(seat);
      for (const key of [
        "finish",
        "kick",
        "punch",
        "swap",
        "jump",
        "recover",
      ] as const)
        cmd[key] ||= !!pending?.[key];
      t.buffered.set(seat, cmd);
    } else f.inputs[seat % 2] = cmd;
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
      t.requests.clear();
      t.buffered.delete(seat);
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
        if (g && (!d.local || i === 0) && now - t.lastInput[i] > 400) {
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
      if (!g || t.sent || now < t.start || d.paused || !d.seats.some(Boolean))
        continue;
      if (!d.local)
        d.seats.forEach((id, i) => {
          const f = g.fighters[i >> 1],
            side = i % 2;
          if (id) {
            const cmd = t.buffered.get(i);
            if (cmd && now - t.lastInput[i] <= 400) f.inputs[side] = cmd;
          } else {
            const mate = f.inputs[1 - side],
              cmd = blank(),
              opponent = g.fighters[(i >> 1) ^ 1];
            cmd.x = mate.x;
            cmd.z = mate.z;
            cmd.recover = !!f.down;
            if (opponent) {
              const p = f.chest.translation(),
                q = opponent.chest.translation();
              const near = Math.hypot(p.x - q.x, p.z - q.z) < 1.6;
              if (!d.seats[i ^ 1]) {
                f.yaw = Math.atan2(p.x - q.x, p.z - q.z);
                cmd.z = near ? 0 : -0.55;
              }
              cmd.punch = near && (g.tick + side * 28) % 70 < 10;
              cmd.guard =
                near &&
                !cmd.punch &&
                opponent.combat.sides.some((s) => s.impact > g.tick);
            }
            if (d.seats[i ^ 1]) {
              cmd.finish = mate.finish;
              if (f.loadout[side] === "Ram") cmd.punch = mate.punch;
              if (cmd.finish) cmd.guard = false;
            }
            f.inputs[side] = cmd;
          }
        });
      t.buffered.clear();
      g.step();
      if (g.result || g.tick % stride === 0) {
        const channel = io.to(code);
        if (g.result) {
          channel.emit("frame", g.frame());
          t.sent = true;
          if (accounts && d.mode === "Campaign" && g.stars) {
            const stars = g.stars,
              level = d.rules.level;
            for (const id of d.seats) {
              const player = io.sockets.sockets.get(id);
              const uid = player?.data.accountId;
              if (player && uid) {
                const store = accounts;
                void store
                  .fromCookie(player.request.headers.cookie)
                  .then(async (user) => {
                    if (!user || !user._id.equals(uid)) {
                      player.emit("accountProgress", level, stars, false);
                      return;
                    }
                    await store.award(uid, level, stars);
                    const saved = player.data.accountStars ?? [];
                    saved[level - 1] = Math.max(saved[level - 1] || 0, stars);
                    player.data.accountStars = saved;
                    player.emit("accountProgress", level, stars, true);
                  })
                  .catch(() =>
                    player.emit("accountProgress", level, stars, false),
                  );
              }
            }
          }
        } else channel.volatile.emit("frame", g.frame());
      }
    }
  }
}, 8);
http.listen(Number(process.env.PORT) || 3000, () =>
  console.log("Arena listening on", http.address()),
);
