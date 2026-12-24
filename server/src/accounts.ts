import express, { type Request, type Response } from "express";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { levels } from "../../shared/model.ts";
const derive = promisify(scrypt);
const COOKIE = "souls_session";
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export const validUsername = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9_]{3,24}$/.test(value);
export const validPassword = (value: unknown): value is string =>
  typeof value === "string" && value.length >= 12 && value.length <= 128;
export async function passwordHash(
  password: string,
  salt = randomBytes(16).toString("hex"),
) {
  const key = (await derive(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}
export async function passwordMatches(password: string, saved: string) {
  const [salt, key] = saved.split(":");
  if (!salt || !key || !/^[0-9a-f]{128}$/.test(key)) return false;
  const candidate = (await passwordHash(password, salt)).split(":")[1];
  return timingSafeEqual(
    Buffer.from(key, "hex"),
    Buffer.from(candidate, "hex"),
  );
}
export function cookieToken(header = "") {
  const token = header
    .split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(COOKIE + "="))
    ?.slice(COOKIE.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}
export type AccountProfile = { username: string; stars: number[] };
export class Accounts {
  constructor(private db: Db) {}
  get users() {
    return this.db.collection<{
      _id: ObjectId;
      username: string;
      key: string;
      passwordHash: string;
      stars: Record<string, number>;
      createdAt: Date;
    }>("users");
  }
  get sessions() {
    return this.db.collection<{
      tokenHash: string;
      userId: ObjectId;
      expiresAt: Date;
    }>("sessions");
  }
  async init() {
    await this.users.createIndex({ key: 1 }, { unique: true });
    await this.sessions.createIndex({ tokenHash: 1 }, { unique: true });
    await this.sessions.createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0 },
    );
  }
  profile(doc: {
    username: string;
    stars: Record<string, number>;
  }): AccountProfile {
    return {
      username: doc.username,
      stars: levels.map((_, i) =>
        Math.max(0, Math.min(3, Number(doc.stars?.[String(i)] || 0))),
      ),
    };
  }
  async signup(username: string, password: string) {
    const row = {
      _id: new ObjectId(),
      username,
      key: username.toLowerCase(),
      passwordHash: await passwordHash(password),
      stars: {},
      createdAt: new Date(),
    };
    await this.users.insertOne(row);
    return row;
  }
  async login(username: string, password: string) {
    const row = await this.users.findOne({ key: username.toLowerCase() });
    // Always perform a derivation to reduce obvious username timing differences.
    const ok = await passwordMatches(
      password,
      row?.passwordHash ?? "0".repeat(32) + ":" + "0".repeat(128),
    );
    return row && ok ? row : null;
  }
  async session(userId: ObjectId) {
    const token = randomBytes(32).toString("hex");
    await this.sessions.insertOne({
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + SESSION_MS),
    });
    return token;
  }
  async revoke(token?: string) {
    if (token) await this.sessions.deleteOne({ tokenHash: hashToken(token) });
  }
  async fromCookie(header?: string) {
    const token = cookieToken(header);
    if (!token) return null;
    const row = await this.sessions.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    });
    return row ? this.users.findOne({ _id: row.userId }) : null;
  }
  async award(userId: ObjectId, level: number, stars: number) {
    if (
      !Number.isInteger(level) ||
      level < 1 ||
      level > levels.length ||
      !Number.isInteger(stars) ||
      stars < 1 ||
      stars > 3
    )
      return;
    await this.users.updateOne(
      { _id: userId },
      { $max: { [`stars.${level - 1}`]: stars } },
    );
  }
}
export async function connectAccounts(uri = process.env.MONGODB_URI) {
  if (!uri) return undefined;
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 10,
  });
  try {
    await client.connect();
    const acc = new Accounts(client.db(process.env.MONGODB_DB || "two_souls"));
    await acc.init();
    return acc;
  } catch {
    await client.close().catch(() => {});
    // Don't leak connection string or credentials in logs. Guests remain available.
    console.error("Account database unavailable; guest gameplay is enabled.");
    return undefined;
  }
}
function writeCookie(
  res: Response,
  req: Request,
  token: string,
  maxAge: number,
) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      req.secure ||
      process.env.RENDER === "true" ||
      process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}
export function accountRouter(get: () => Accounts | undefined) {
  const router = express.Router();
  router.use(express.json({ limit: "2kb" }));
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET") {
      const origin = req.get("origin"),
        host = req.get("host");
      if (
        !origin ||
        !host ||
        origin !== `${req.protocol}://${host}` ||
        !req.is("application/json")
      ) {
        res.status(403).json({ error: "Request origin not allowed" });
        return;
      }
    }
    next();
  });
  const attempts = new Map<string, { count: number; until: number }>();
  const limit = (req: Request, res: Response, next: () => void) => {
    const now = Date.now(),
      key = req.ip || "unknown";
    if (attempts.size > 10000)
      for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    if (attempts.size > 20000 && !attempts.has(key)) {
      res.status(429).json({ error: "Try again later" });
      return;
    }
    let entry = attempts.get(key);
    if (!entry || entry.until <= now) {
      entry = { count: 0, until: now + 15 * 60 * 1000 };
      attempts.set(key, entry);
    }
    if (++entry.count > 12) {
      res
        .status(429)
        .json({ error: "Too many attempts. Try again in 15 minutes." });
      return;
    }
    next();
  };
  router.get("/session", async (req, res) => {
    const acc = get();
    if (!acc) {
      res.json({ available: false, profile: null });
      return;
    }
    try {
      const user = await acc.fromCookie(req.headers.cookie);
      res.json({ available: true, profile: user ? acc.profile(user) : null });
    } catch {
      res.status(503).json({ available: false, profile: null });
    }
  });
  for (const path of ["register", "login"] as const)
    router.post("/" + path, limit, async (req, res) => {
      const acc = get();
      if (!acc) {
        res
          .status(503)
          .json({ error: "Accounts unavailable. Continue as Guest." });
        return;
      }
      const { username, password } = req.body ?? {};
      if (!validUsername(username) || !validPassword(password)) {
        res
          .status(400)
          .json({
            error:
              "Use a 3–24 character username (letters, numbers, _) and a 12–128 character password.",
          });
        return;
      }
      try {
        const user =
          path === "register"
            ? await acc.signup(username, password)
            : await acc.login(username, password);
        if (!user) {
          res.status(401).json({ error: "Invalid username or password" });
          return;
        }
        await acc.revoke(cookieToken(req.headers.cookie));
        writeCookie(res, req, await acc.session(user._id), SESSION_MS);
        res.json({ available: true, profile: acc.profile(user) });
      } catch (e) {
        if ((e as { code?: number }).code === 11000)
          res.status(409).json({ error: "Username unavailable" });
        else
          res
            .status(503)
            .json({
              error: "Account service unavailable. Try again or play as Guest.",
            });
      }
    });
  router.post("/logout", async (req, res) => {
    try {
      await get()?.revoke(cookieToken(req.headers.cookie));
    } catch {
      res.status(503).json({ error: "Could not log out. Try again." });
      return;
    }
    writeCookie(res, req, "", 0);
    res.json({ available: !!get(), profile: null });
  });
  return router;
}
