import { CharacterCard, CharacterCarousel } from "./CharacterChoice";
import { SoloControls } from "./SoloControls";
import { Account, accountSession, portalMode, type Profile } from "./Account";
import { Mixer } from "./Mixer";
import { matchKnockout } from "./combatFeedback";
import { Punches } from "./Punches";
import { Picker, FightingStyles } from "./Picker";
import { pair, roster, validPick } from "../../shared/roster";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Scene } from "./Lazy";
import { Pad, Lesson } from "./Pad";
import { gear, profiles } from "../../shared/model";
import { socket, useGame, actions, controls, initial, sound } from "./net";
import {
  defaults,
  modes,
  limits,
  levels,
  weapons,
  type Weapon,
} from "../../shared/model";
import "./style.css";
const role = (i: number) =>
  "TEAM " + (i < 2 ? "A" : "B") + " / " + (i % 2 ? "RIGHT" : "LEFT");
const leave = () => {
  socket.emit("leave");
  sessionStorage.removeItem("ticket");
  location.reload();
};
function App() {
  const { room, seat, frame, until, error, announcement } = useGame();
  const [tab, page] = useState(""),
    [code, enter] = useState(""),
    [mode, select] = useState("Vs CPU"),
    [rules, edit] = useState(defaults);
  const [coOp, setCoOp] = useState(false);
  const [choiceSlot, setChoiceSlot] = useState(0);
  const [previewId, setPreviewId] = useState(0);
  const multiplayer = coOp || mode === "Duo vs Duo";
  const modeOptions = [
    ...modes.map((m) => ({ label: m, mode: m, coOp: m === "Duo vs Duo" })),
    ...["Training", "Boss", "Campaign"].map((m) => ({
      label: m + " · 2 players",
      mode: m,
      coOp: true,
    })),
  ];
  const [picks, choose] = useState(() =>
    [0, 1].map((i) => {
      const id = Number(localStorage.getItem("soulPick" + i) ?? i);
      return validPick(id) ? id : i;
    }),
  );
  const pick = (side: number, id: number) => {
    localStorage.setItem("soulPick" + side, String(id));
    choose((prev) => prev.map((p, i) => (i === side ? id : p)));
  };
  const openCharacter = (slot: number) => {
    setChoiceSlot(slot);
    setPreviewId(picks[slot]);
    page("Choose character");
  };
  const [keys, bind] = useState<string[][]>(() => {
    const old = JSON.parse(localStorage.keysTS || "null");
    return initial.map((row, i) => row.map((key, j) => old?.[i]?.[j] ?? key));
  });
  const [now, time] = useState(Date.now());
  useEffect(() => controls(keys), [keys]);
  useEffect(() => {
    const id = setInterval(() => time(Date.now()), 150);
    return () => clearInterval(id);
  }, []);
  const [guest, setGuest] = useState(
    portalMode || sessionStorage.soulsGuest === "true",
  );
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accountAvailable, setAccountAvailable] = useState(false);
  const [accountReady, setAccountReady] = useState(portalMode);
  const [guestStars, setGuestStars] = useState<number[]>(() => {
    try {
      const v = JSON.parse(localStorage.soulStars || "[]");
      return Array.isArray(v)
        ? v.map((x) => Math.max(0, Math.min(3, Number(x) || 0)))
        : [];
    } catch {
      return [];
    }
  });
  const [accountStars, setAccountStars] = useState<number[]>([]);
  const [saveStatus, setSaveStatus] = useState("");
  const stars = profile ? accountStars : guestStars;
  const chooseGuest = () => {
    sessionStorage.soulsGuest = "true";
    setGuest(true);
  };
  const changeProfile = (p: Profile | null) => {
    setSaveStatus("");
    setProfile(p);
    setAccountStars(p?.stars ?? []);
    if (p) {
      sessionStorage.removeItem("soulsGuest");
      setGuest(false);
      page("");
    }
  };
  useEffect(() => {
    let alive = true;
    void accountSession().then((r) => {
      if (alive) {
        setAccountAvailable(r.available);
        changeProfile(r.profile);
        setAccountReady(true);
      }
    });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    const result = (level: number, won: number, ok: boolean) => {
      if (!ok) {
        setSaveStatus(
          "Campaign progress could not be saved. Please retry this level when connected.",
        );
        return;
      }
      setAccountStars((prev) => {
        const next = [...prev];
        next[level - 1] = Math.max(next[level - 1] || 0, won);
        return next;
      });
      setSaveStatus("Campaign progress saved.");
    };
    socket.on("accountProgress", result);
    return () => {
      socket.off("accountProgress", result);
    };
  }, []);
  useEffect(() => {
    if (!frame?.stars || !room) return;
    const i = room.rules.level - 1,
      won = frame.stars;
    if (profile) return; // Account progress is confirmed by the server, never a client write.
    setGuestStars((prev) => {
      const next = [...prev];
      next[i] = Math.max(next[i] || 0, won);
      localStorage.soulStars = JSON.stringify(next);
      return next;
    });
  }, [frame]);
  const create = (local: boolean, solo = false) => {
    if (!profile) chooseGuest();
    sound();
    socket.emit("create", mode, local, {
      ...rules,
      solo,
      picks: solo ? [picks[0], picks[0]] : picks,
    });
  };
  const ready = () => {
    sound();
    socket.emit(room?.local ? "restart" : "ready");
  };
  const absent =
    room && !room.local
      ? room.seats
          .map((id, i) =>
            id
              ? ""
              : role(i) +
                " · AI " +
                ((room.expires?.[i] ?? 0) > now
                  ? " · reconnect " +
                    Math.ceil((room.expires![i] - now) / 1000) +
                    "s"
                  : " · open"),
          )
          .filter(Boolean)
          .join(" / ")
      : "";
  const active = frame?.combat?.[seat >> 1];
  const entry = !portalMode && ((!guest && !profile) || tab === "Account");
  const resetEntry = () => {
    sessionStorage.removeItem("soulsGuest");
    setGuest(false);
    page("");
  };
  return (
    <main onContextMenu={(e) => e.preventDefault()}>
      {error && <aside>{error}</aside>}
      {profile && saveStatus && (
        <div className="save-status" role="status">
          {saveStatus}
        </div>
      )}
      {!room && entry ? (
        <section className="entry-screen">
          <div className="entry-card">
            <small className="studio-credit">AZ SOULS PRESENTS</small>
            <h1>
              TWO SOULS
              <br />
              <em>NO CONTROL</em>
            </h1>
            <div className="entry-content">
              {!profile && <h2>Choose how to play</h2>}
              <Account
                profile={profile}
                available={accountAvailable}
                onProfile={changeProfile}
                onGuest={() => {
                  chooseGuest();
                  page("");
                }}
                onLogout={resetEntry}
                loading={!accountReady}
              />
              {(profile || guest) && (
                <button className="entry-back" onClick={() => page("")}>
                  ← Back to menu
                </button>
              )}
            </div>
          </div>
        </section>
      ) : !room ? (
        <div className="shell">
          <header>
            <b>◩ &nbsp; AZ SOULS</b>
            <div className="header-actions">
              <Mixer />
              {!portalMode && (
                <button
                  className="account-corner"
                  onClick={() => page("Account")}
                >
                  {profile
                    ? profile.username + " · Account"
                    : "Guest · Account"}
                </button>
              )}
            </div>
          </header>
          {!tab ? (
            <section className="home">
              <div className="poster">
                <div className="disc" />
                <Scene play={false} ids={[picks[0], picks[0]]} />
              </div>
              <article>
                <small className="studio-credit">AZ SOULS PRESENTS</small>
                <small>● &nbsp; CO-OP PHYSICS BRAWLER</small>
                <h1>
                  TWO SOULS
                  <br />
                  <em>NO CONTROL</em>
                </h1>
                <p>Two players. One body. Absolute chaos.</p>
                <button
                  className="primary"
                  onClick={() => {
                    if (!profile) chooseGuest();
                    page("Play");
                  }}
                >
                  Play &nbsp; →
                </button>
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={() => {
                      if (!profile) chooseGuest();
                      sound();
                      socket.emit("create", "Duo vs Duo", false, {}, true);
                    }}
                  >
                    Quick match
                  </button>
                  <button onClick={() => page("Join room")}>Join room</button>
                  <button onClick={() => page("Controls")}>Controls</button>
                </div>
              </article>
            </section>
          ) : (
            <section
              className={
                tab === "Play" || tab === "Choose character"
                  ? "panel play-panel"
                  : "panel"
              }
            >
              <button
                className="back"
                onClick={() =>
                  page(
                    ["Settings", "Choose character"].includes(tab)
                      ? "Play"
                      : "",
                  )
                }
              >
                ← Back
              </button>
              <h2>{tab}</h2>
              {tab === "Play" ? (
                <div className="play-layout">
                  <div className="play-options">
                    <label className="compact-choice">
                      Mode
                      <select
                        aria-label="Mode"
                        value={modeOptions.findIndex(
                          (o) => o.mode === mode && o.coOp === multiplayer,
                        )}
                        onChange={(e) => {
                          const o = modeOptions[+e.target.value];
                          select(o.mode);
                          setCoOp(o.coOp);
                        }}
                      >
                        {modeOptions.map((o, i) => (
                          <option key={i} value={i}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {mode === "Vs CPU" && (
                      <label className="compact-choice">
                        Difficulty
                        <select
                          aria-label="Difficulty"
                          value={rules.difficulty}
                          onChange={(e) =>
                            edit({ ...rules, difficulty: +e.target.value })
                          }
                        >
                          {["Easy", "Normal", "Hard"].map((n, i) => (
                            <option key={n} value={i}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {mode === "Campaign" && (
                      <label>
                        Level{" "}
                        <select
                          value={rules.level}
                          onChange={(e) =>
                            edit({ ...rules, level: +e.target.value })
                          }
                        >
                          {levels.map((name, i) => (
                            <option
                              key={name}
                              value={i + 1}
                              disabled={i > 0 && !stars[i - 1] && !stars[i]}
                            >
                              {i + 1} · {name} {"★".repeat(stars[i] || 0)}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <div className="launch-buttons">
                      {!multiplayer ? (
                        <button
                          className="primary"
                          onClick={() => create(true, true)}
                        >
                          {mode === "Vs CPU" ? "Fight CPU" : "Play solo"}
                        </button>
                      ) : (
                        <>
                          <button
                            className="primary"
                            onClick={() => create(false)}
                          >
                            Create private room
                          </button>
                          {mode !== "Duo vs Duo" && (
                            <button onClick={() => create(true)}>
                              Local · Shared keyboard
                            </button>
                          )}
                        </>
                      )}
                      <button
                        className="advanced-button"
                        onClick={() => page("Settings")}
                      >
                        Advanced ⚙
                      </button>
                    </div>
                  </div>
                  <div className="play-character">
                    {multiplayer ? (
                      <div className="two-character-cards">
                        {picks.map((id, slot) => (
                          <CharacterCard
                            key={slot}
                            id={id}
                            kit={[rules.left, rules.right]}
                            title={"Player " + (slot + 1)}
                            onChoose={() => openCharacter(slot)}
                          />
                        ))}
                      </div>
                    ) : (
                      <CharacterCard
                        id={picks[0]}
                        kit={[rules.left, rules.right]}
                        onChoose={() => openCharacter(0)}
                      />
                    )}
                  </div>
                </div>
              ) : tab === "Choose character" ? (
                <CharacterCarousel
                  id={previewId}
                  kit={[rules.left, rules.right]}
                  move={(delta) =>
                    setPreviewId(
                      (i) => (i + delta + roster.length) % roster.length,
                    )
                  }
                  confirm={() => {
                    pick(choiceSlot, previewId);
                    page("Play");
                  }}
                />
              ) : tab === "Settings" ? (
                <>
                  <details>
                    <summary>Equipment (optional)</summary>
                    <div className="weapon-grid">
                      {(["left", "right"] as const).map((side) => (
                        <label
                          key={side}
                          className={side === "left" ? "blue" : "red"}
                        >
                          {side}
                          <select
                            value={rules[side]}
                            onChange={(e) =>
                              edit({
                                ...rules,
                                ...(e.target.value === "Ram"
                                  ? { left: "Ram", right: "Ram" }
                                  : rules.left === "Ram"
                                    ? { left: "Fist", right: "Fist" }
                                    : {}),
                                [side]: e.target.value as Weapon,
                              })
                            }
                          >
                            {weapons.map((w) => (
                              <option key={w}>{w}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </details>
                  <label>
                    CPU style
                    <select
                      value={rules.profile}
                      onChange={(e) =>
                        edit({ ...rules, profile: e.target.value })
                      }
                    >
                      {profiles.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <details>
                    <summary>Compare weapons</summary>
                    {weapons.map((w) => (
                      <div key={w}>
                        {w} · ×{gear[w].power} damage · {gear[w].cost} stamina
                      </div>
                    ))}
                  </details>
                  <FightingStyles />
                  <label>
                    Graphics
                    <select
                      defaultValue={localStorage.quality || "Auto"}
                      onChange={(e) => (localStorage.quality = e.target.value)}
                    >
                      {["Auto", "Low", "Medium", "High"].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  {Object.entries(limits).map(([k, [min, max]]) => (
                    <label key={k}>
                      {(
                        {
                          self: "Self-damage",
                          assist: "Balance assist",
                          seconds: "Time (s)",
                          regen: "Stamina / s",
                        } as Record<string, string>
                      )[k] || k}
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={max < 5 ? 0.1 : 1}
                        value={Number(rules[k as keyof typeof rules])}
                        onChange={(e) =>
                          edit({ ...rules, [k]: +e.target.value })
                        }
                      />
                      {rules[k as keyof typeof rules]}
                    </label>
                  ))}
                  {(["collision", "environment"] as const).map((k) => (
                    <label key={k}>
                      {k === "collision"
                        ? "Self-collision"
                        : "Environmental damage"}
                      <input
                        type="checkbox"
                        checked={rules[k]}
                        onChange={() => edit({ ...rules, [k]: !rules[k] })}
                      />
                    </label>
                  ))}
                  <div className="flex gap-2 mt-4">
                    <button
                      onClick={() =>
                        edit({
                          ...rules,
                          self: 3,
                          assist: 0.45,
                          collision: true,
                        })
                      }
                    >
                      Maximum chaos
                    </button>
                    <button onClick={() => edit(defaults)}>Reset</button>
                  </div>
                </>
              ) : tab === "Controls" ? (
                <>
                  <h3>Touch & gamepad</h3>
                  <p>
                    Phone: use the movement stick and shape buttons (□ left strike, ○ right strike, △ kick, × grab; shield guard, lightning charge, ↑ jump). Best in landscape. Standard Xbox-style or PlayStation-style
                    gamepads: left stick move, right stick aim, A/Cross punch,
                    B/Circle kick, Y/Triangle jump, LB guard, RB recover, LT
                    charge. Online X/Square grab, RT finish. Solo X/Square
                    right-hand strike, RT right-hand charge, stick clicks grab,
                    D-pad up finish, down/right pickup. Start pauses local
                    matches. Local two-player: connect one standard controller
                    per soul. D-pad up/down focuses menu buttons and A selects.
                  </p>
                  <p>
                    Walk together to advance. Move one leg to turn. Aim with the
                    mouse online. Hold grab near a target and punch to throw.
                    Tap recovery to stabilize. Double-tap a direction to dodge.
                    Tap guard just before impact to parry.
                  </p>
                  <p>
                    Chain hits within 0.6 s. Punch while aiming up for an
                    uppercut, sideways for a hook. Hold charge and release for a
                    heavy. Kick with jump, sideways movement, back or low aim
                    for different kicks.
                  </p>
                  <p>
                    Drop or pick up nearby gear with X. Add punch to throw it.
                    Solo right hand uses N and period. Escape a grab with grab +
                    recovery. Solo: confirmed hits charge the Super meter; activate with V or the diamond when full. Match your partner’s timing to build sync. At 80
                    sync, both press Finish within 183 ms (V and / on
                    a shared keyboard). Guard early to cancel a light attack.
                    Escape pauses local play.
                  </p>
                  <small>Click a key, then press its replacement.</small>
                  <div className="grid grid-cols-4 gap-1 my-3 items-center text-xs">
                    <b>Action</b>
                    <b>Online</b>
                    <b className="blue">Local L</b>
                    <b className="red">Local R</b>
                    {actions.map((a, i) => (
                      <React.Fragment key={a}>
                        <b>{a}</b>
                        {keys.map((row, j) => (
                          <button
                            key={j}
                            onKeyDown={(e) => {
                              e.preventDefault();
                              const arr = structuredClone(keys);
                              arr[j][i] = e.code;
                              bind(arr);
                              localStorage.keysTS = JSON.stringify(arr);
                              e.currentTarget.blur();
                            }}
                          >
                            {row[i]
                              .replace("Key", "")
                              .replace("Mouse0", "LMB")
                              .replace("Mouse2", "RMB")}
                          </button>
                        ))}
                      </React.Fragment>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      bind(initial);
                      localStorage.removeItem("keysTS");
                    }}
                  >
                    Restore defaults
                  </button>
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!profile) chooseGuest();
                    sound();
                    socket.emit("join", code.trim().toUpperCase());
                  }}
                >
                  <input
                    placeholder="6-digit room code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => enter(e.target.value)}
                  />
                  <button className="primary mt-3">Join room</button>
                </form>
              )}
            </section>
          )}
          <footer>
            <span className="blue">● &nbsp; LEFT SOUL</span>
            <span>SHARED BODY &nbsp; / &nbsp; SHARED HP</span>
            <span className="red">RIGHT SOUL &nbsp; ●</span>
          </footer>
        </div>
      ) : !frame ? (
        <section className="panel room-panel">
          <div className="room-heading">
            <button className="back" onClick={leave}>
              ← Leave
            </button>
            <small>
              {room.queue ? "Public queue · " : ""}
              {room.mode} · Room code
            </small>
            <h2>{room.code}</h2>
          </div>
          <div className="room-layout">
            <div className="room-options">
              <p>
                {room.mode === "Campaign" &&
                  levels[room.rules.level - 1] + " · "}
                {room.rules.left} / {room.rules.right}
              </p>
              {room.seats.some((id) => !id) && (
                <div className="room-ai">
                  {room.host === seat ? (
                    <button
                      className={room.fillAI ? "selected" : ""}
                      aria-pressed={!!room.fillAI}
                      onClick={() => socket.emit("fillAI", !room.fillAI)}
                    >
                      Fill with AI{room.fillAI ? " ✓" : ""}
                    </button>
                  ) : (
                    <small>
                      {room.fillAI
                        ? "AI fill enabled"
                        : "Waiting for players · Host can fill with AI"}
                    </small>
                  )}
                  {room.fillAI && (
                    <div className="room-ai-tip">
                      AI takes empty seats when everyone is ready. Friends can
                      join by code during the fight.
                    </div>
                  )}
                </div>
              )}
              <div className="room-seats">
                {room.seats.map((id, i) => (
                  <label key={i}>
                    <b className={i % 2 ? "red" : "blue"}>
                      {role(i)} {id && roster[room.picks?.[i] ?? i].name}{" "}
                      {seat === i ? "· YOU" : ""}{" "}
                      {room.host === i && id ? " · HOST" : ""}
                      {!id && room.fillAI ? " · AI" : ""}
                    </b>
                    {!id ? (
                      (room.expires?.[i] ?? 0) > now ? (
                        "Reserved · " +
                        Math.ceil((room.expires![i] - now) / 1000) +
                        "s"
                      ) : (
                        <button onClick={() => socket.emit("moveSeat", i)}>
                          Take seat
                        </button>
                      )
                    ) : i !== seat ? (
                      <button onClick={() => socket.emit("moveSeat", i)}>
                        {room.swaps?.[i] === seat
                          ? "Accept swap"
                          : room.swaps?.[seat] === i
                            ? "Cancel swap"
                            : room.ready[i]
                              ? "Ready · Swap"
                              : "Swap"}
                      </button>
                    ) : room.ready[i] ? (
                      "Ready ✓"
                    ) : (
                      "Joined"
                    )}
                  </label>
                ))}
              </div>
              <button className="primary" onClick={ready}>
                {room.ready[seat]
                  ? "Cancel ready"
                  : room.fillAI &&
                      room.seats.every(
                        (id, i) => !id || i === seat || room.ready[i],
                      ) &&
                      room.seats.some((id) => !id)
                    ? "Start with AI"
                    : "Ready"}
              </button>
              <details className="room-advanced">
                <summary>Advanced ⚙</summary>
                <Mixer />
                <p>
                  WASD to move · Mouse to aim · LMB punch · RMB grab · F kick ·
                  Shift guard · Space jump · R recover
                </p>
                <FightingStyles />
              </details>
            </div>
            <div className="room-character">
              <Picker
                compact
                kit={[room.rules.left, room.rules.right]}
                ids={pair(room, seat >> 1)}
                seat={seat % 2}
                locked={room.ready[seat]}
                change={(_, id) => socket.emit("pick", id)}
              />
            </div>
          </div>
        </section>
      ) : (
        <div className={room.rules.solo ? "arena solo-arena" : "arena"}>
          <Scene play />
          {[0, 1, 2, 3].map((i) => (
            <strong key={i} id={"hit" + i} />
          ))}
          <div className="hud">
            {frame.stats.map(([hp, en, bal, down, max], i) => (
              <div key={i}>
                <b>
                  {room.mode === "Vs CPU"
                    ? i
                      ? "CPU"
                      : "YOU"
                    : room.mode === "Campaign" && i
                      ? levels[room.rules.level - 1] +
                        (room.rules.level === 8 ? " " + i : "")
                      : "TEAM " + (i ? "B" : "A")}{" "}
                  &nbsp; {down ? "FALLEN" : hp + " HP"}
                </b>
                <div className="text-xs">
                  {!room.rules.solo &&
                    pair(room, i).map((id, j) => (
                      <span key={j} className={j ? "red" : "blue"}>
                        {j ? " / " : ""}
                        {roster[id].name}
                      </span>
                    ))}
                </div>
                {[hp / max, en / 100, bal / 100].map((n, j) => (
                  <div key={j} className="bar">
                    <div
                      style={{
                        width: n * 100 + "%",
                        background: ["#d8ff43", "#50baff", "#ffb53e"][j],
                      }}
                    />
                  </div>
                ))}
                <small>HP / STAMINA / BALANCE</small>
                {!room.rules.solo && frame.combat?.[i] && (
                  <CombatPanel info={frame.combat[i]} />
                )}
              </div>
            ))}
          </div>
          <div className="clock">{Math.ceil(frame.time)}</div>
          {!frame.result && announcement && (
            <div key={announcement.id} className={"combat-callout " + announcement.text.toLowerCase().replace(/ /g, "-")} role="status">
              {announcement.text}
              {announcement.detail && <small>{announcement.detail}</small>}
            </div>
          )}
          {!room.rules.solo &&
            !frame.result &&
            !room.paused &&
            now >= until && <Punches room={room} seat={seat} />}
          {absent && <div className="absent">{absent}</div>}
          {!frame.result && !room.paused && now >= until && active && (
            <>
              {room.rules.solo ? (
                <SoloControls c={active} />
              ) : (
                <Pad c={active} room={room} seat={seat} />
              )}
              {room.local && room.mode === "Training" && (
                <Lesson frame={frame} c={active} />
              )}
            </>
          )}
          <div className="hint">
            <Mixer />
            <span className="control-hint-text">
              {room.rules.solo
                ? [
                    "WASD move · J / K strike · F kick",
                    "C / N charge · Shift early cancel",
                    "Double-tap dodge · R rise · Shift guard",
                    "X / . gear · V super at 100%",
                  ][Math.floor(now / 5000) % 4]
                : room.local
                  ? "L · WASD / F G H     |     R · Arrows / J K L"
                  : role(seat) + "   ·   " + room.code}{" "}
            </span>
            {room.local && !frame.result && (
              <button onClick={() => socket.emit("pause")}>
                {room.paused ? "Resume" : "Pause"}
              </button>
            )}{" "}
            <button onClick={leave}>Leave</button>
          </div>
          {frame.result ? (
            <section className="panel overlay">
              {matchKnockout(frame) && <div className="ko-title">KNOCKOUT</div>}
              <h2>{frame.result}</h2>
              {room.rules.solo ? (
                <details className="match-details">
                  <summary>Match stats</summary>
                  {frame.combat?.map(
                    ({ summary: s }, i) =>
                      s && (
                        <p key={i}>
                          Team {String.fromCharCode(65 + i)} ·{" "}
                          {Math.round((100 * s.hits) / Math.max(1, s.attempts))}
                          % accuracy ({s.hits}/{s.attempts}) · {s.dealt} damage
                          · {s.self} self · {s.blocks} blocks · {s.parries}{" "}
                          parries · Best combo {s.best}
                        </p>
                      ),
                  )}
                </details>
              ) : (
                <>
                  {frame.combat?.map(
                    ({ summary: s }, i) =>
                      s && (
                        <p key={i}>
                          Team {String.fromCharCode(65 + i)} ·{" "}
                          {Math.round((100 * s.hits) / Math.max(1, s.attempts))}
                          % accuracy ({s.hits}/{s.attempts}) · {s.dealt} damage
                          · {s.self} self · {s.blocks} blocks · {s.parries}{" "}
                          parries · Best combo {s.best}
                        </p>
                      ),
                  )}
                </>
              )}
              {!!frame.stars && (
                <p>
                  {"★".repeat(frame.stars)}
                  {"☆".repeat(3 - frame.stars)} · {levels[room.rules.level - 1]}
                </p>
              )}
              <button className="primary" onClick={ready}>
                {room.ready[seat]
                  ? "Ready · waiting for others"
                  : frame.stars && room.rules.level < 10
                    ? "Next level"
                    : room.mode === "Campaign"
                      ? "Retry"
                      : "Rematch"}
              </button>
              <button className="mt-2" onClick={leave}>
                Main menu
              </button>
            </section>
          ) : room.paused || now < until ? (
            <h2 className="overlay">
              {room.paused ? "Paused" : Math.ceil((until - now) / 1000)}
            </h2>
          ) : null}
        </div>
      )}
      <span className="game-version">v1.1.0-rc.10</span>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

function CombatPanel({
  info: c,
}: {
  info: NonNullable<import("../../shared/model").Frame["combat"]>[number];
}) {
  return (
    <div className="fight-status">
      <div>
        {c.exhausted
          ? "Exhausted"
          : c.stun
            ? "Staggered"
            : c.combo > 1
              ? c.combo + " hits"
              : "Pool " + Math.round(c.shared)}{" "}
        · Sync {Math.floor(c.sync)}%
      </div>
      <div className="sync">
        <div style={{ width: c.sync + "%" }} />
      </div>
      {c.intent.map((v, i) => (
        <div key={i} className={i ? "red" : "blue"}>
          <span
            className="charge"
            style={{
              background:
                "conic-gradient(#dcff41 " +
                (c.charge?.[i] || 0) +
                "%,#424766 0)",
            }}
          >
            <b>{c.charge?.[i] ? c.charge[i] + "%" : i ? "R" : "L"}</b>
          </span>{" "}
          {c.votes?.[i]
            ? "◆"
            : v === "charging"
              ? "⚡"
              : v === "guard"
                ? "🛡"
                : /grip|grab/.test(v)
                  ? "✊"
                  : /rise|roll|team recovery|defensive/.test(v)
                    ? "↻"
                    : ""}{" "}
          {Math.ceil(c.reserve[i])} · {c.weapons[i]} · {v}
        </div>
      ))}
    </div>
  );
}
