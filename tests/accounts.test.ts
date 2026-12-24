import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { ObjectId } from "mongodb";
import { once } from "node:events";
import {
  accountRouter,
  passwordHash,
  passwordMatches,
  cookieToken,
  validUsername,
  validPassword,
  type Accounts,
} from "../server/src/accounts.ts";

test("password hashes use distinct salts, verify exact password, and validate input", async () => {
  const pw = "test-password-123";
  const a = await passwordHash(pw),
    b = await passwordHash(pw);
  assert.notEqual(a, b);
  assert.equal(await passwordMatches(pw, a), true);
  assert.equal(await passwordMatches("wrong-password-123", a), false);
  assert.equal(validUsername("Soul_01"), true);
  assert.equal(validUsername("ab"), false);
  assert.equal(validUsername({ $ne: null }), false);
  assert.equal(validPassword("short"), false);
  assert.equal(validPassword(pw), true);
  assert.equal(validPassword("a".repeat(129)), false);
  assert.equal(cookieToken("souls_session=" + "b".repeat(64)), "b".repeat(64));
  assert.equal(cookieToken("souls_session=bad"), undefined);
});
test("guest fallback and same-origin account register, session, login, logout (test storage)", async (t) => {
  const users = new Map<string, any>();
  const sessions = new Map<string, any>();
  let enabled = false;
  let i = 0;
  const stub = {
    signup: async (username: string, password: string) => {
      if (users.has(username.toLowerCase())) throw { code: 11000 };
      const row = {
        _id: new ObjectId(),
        username,
        passwordHash: await passwordHash(password),
        stars: {},
      };
      users.set(username.toLowerCase(), row);
      return row;
    },
    login: async (username: string, password: string) => {
      const row = users.get(username.toLowerCase());
      return row && (await passwordMatches(password, row.passwordHash))
        ? row
        : null;
    },
    session: async (userId: ObjectId) => {
      const tok = (++i).toString(16).padStart(64, "0");
      sessions.set(
        tok,
        [...users.values()].find((x) => x._id.equals(userId)),
      );
      return tok;
    },
    revoke: async (tok?: string) => {
      if (tok) sessions.delete(tok);
    },
    fromCookie: async (cookie?: string) =>
      sessions.get(cookieToken(cookie) || "") ?? null,
    profile: (row: any) => ({ username: row.username, stars: [] }),
  } as unknown as Accounts;
  const app = express();
  app.use(
    "/api/account",
    accountRouter(() => (enabled ? stub : undefined)),
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const addr = server.address();
  assert.ok(addr && typeof addr !== "string");
  const base = `http://127.0.0.1:${addr.port}`;
  const get = (cookie = "") =>
    fetch(base + "/api/account/session", { headers: { Cookie: cookie } });
  const post = (path: string, body: any, cookie = "", origin = base) =>
    fetch(base + "/api/account/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        Cookie: cookie,
      },
      body: JSON.stringify(body),
    });
  assert.deepEqual(await (await get()).json(), {
    available: false,
    profile: null,
  });
  assert.equal(
    (await post("login", { username: "player", password: "test-password-123" }))
      .status,
    503,
  );
  enabled = true;
  assert.equal(
    (
      await post(
        "register",
        { username: "player", password: "test-password-123" },
        "",
        "https://evil.example",
      )
    ).status,
    403,
  );
  const reg = await post("register", {
    username: "Player",
    password: "test-password-123",
  });
  assert.equal(reg.status, 200);
  const regPayload = await reg.json();
  assert.equal(regPayload.profile.username, "Player");
  assert.equal(regPayload.profile.passwordHash, undefined);
  const setCookie = reg.headers.get("set-cookie")!;
  assert.ok(setCookie.includes("HttpOnly"));
  assert.ok(setCookie.includes("SameSite=Lax"));
  const cookie = setCookie.split(";")[0];
  assert.equal((await (await get(cookie)).json()).profile.username, "Player");
  assert.equal(
    (
      await post("register", {
        username: "player",
        password: "test-password-123",
      })
    ).status,
    409,
  );
  assert.equal(
    (await post("login", { username: "player", password: "wrong-password" }))
      .status,
    401,
  );
  const login = await post(
    "login",
    { username: "player", password: "test-password-123" },
    cookie,
  );
  assert.equal(login.status, 200);
  assert.equal((await (await get(cookie)).json()).profile, null);
  const rotated = login.headers.get("set-cookie")!.split(";")[0];
  assert.notEqual(rotated, cookie);
  assert.equal((await post("logout", {}, rotated)).status, 200);
  assert.equal((await (await get(rotated)).json()).profile, null);
});
