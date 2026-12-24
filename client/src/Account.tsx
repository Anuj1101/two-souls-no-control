import React, { useEffect, useState } from "react";
import { socket } from "./net";
export type Profile = { username: string; stars: number[] };
const portal = import.meta.env.VITE_PORTAL_MODE === "true";
export const portalMode = portal;
const base = "/api/account";
export async function accountSession(): Promise<{
  available: boolean;
  profile: Profile | null;
}> {
  if (portal) return { available: false, profile: null };
  try {
    const r = await fetch(base + "/session", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const d = await r.json();
    return { available: d.available === true, profile: d.profile ?? null };
  } catch {
    return { available: false, profile: null };
  }
}
export function Account({
  profile,
  available,
  onProfile,
  onGuest,
  onLogout,
  loading = false,
}: {
  profile: Profile | null;
  available: boolean;
  onProfile: (p: Profile | null) => void;
  onGuest: () => void;
  onLogout: () => void;
  loading?: boolean;
}) {
  const [mode, setMode] = useState<"login" | "register" | null>(null),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!mode || pending) return;
    setPending(true);
    setError("");
    try {
      const r = await fetch(base + "/" + mode, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const d = await r.json();
      if (!r.ok || !d.profile)
        throw Error(d.error || "Account service unavailable");
      onProfile(d.profile);
      setMode(null);
      setPassword("");
      socket.disconnect().connect();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again later");
    } finally {
      setPending(false);
    }
  }
  async function logout() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const r = await fetch(base + "/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!r.ok) throw Error("Could not log out. Try again.");
      onProfile(null);
      onLogout();
      socket.disconnect().connect();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not log out");
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    setError("");
    setPassword("");
  }, [mode]);
  if (portal) return null;
  return (
    <div className="account-box" aria-label="Player account">
      {profile ? (
        <div className="account-line">
          <strong>Signed in: {profile.username}</strong>
          <button type="button" disabled={pending} onClick={logout}>
            Log out
          </button>
        </div>
      ) : (
        <>
          {!mode && (
            <div className="entry-options">
              <button
                type="button"
                className="primary"
                disabled={loading}
                onClick={() => {
                  onGuest();
                  setMode(null);
                }}
              >
                Play as guest
              </button>
              <button
                type="button"
                onClick={() => setMode("login")}
                disabled={!available}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                disabled={!available}
              >
                Create account
              </button>
            </div>
          )}
          {!available && !loading && (
            <small>
              Accounts are currently unavailable. Guest play works normally.
            </small>
          )}
          {loading && <small role="status">Connecting to accounts…</small>}
          {mode && available && (
            <form className="account-form" onSubmit={submit}>
              <h3>{mode === "register" ? "Create your account" : "Log in"}</h3>
              <label>
                Username
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={24}
                  pattern="[A-Za-z0-9_]+"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                  required
                  minLength={12}
                  maxLength={128}
                />
              </label>
              <small>
                Choose a nickname, not your real name. Use a unique password
                with 12+ characters.
              </small>
              <div className="account-line">
                <button type="submit" disabled={pending}>
                  {pending
                    ? "Please wait…"
                    : mode === "register"
                      ? "Register"
                      : "Log in"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setMode(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="account-error">
          {error}
        </p>
      )}
    </div>
  );
}
