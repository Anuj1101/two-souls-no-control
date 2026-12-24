import {
  controllerCommands,
  down as padDown,
  mergeController,
  standardPads,
} from "./gamepad";
import { audioState, combatAudio, resetCombatAudio } from "./audio";
export { sound } from "./audio";
import { create } from "zustand";
import { io } from "socket.io-client";
import { blank, type Room, type Frame, type Shape } from "../../shared/model";
export const socket = io(import.meta.env.VITE_SERVER_URL?.trim() || undefined);
type State = {
  ping?: number;
  signal?: string;
  room?: Room;
  seat: number;
  frame?: Frame;
  announcement?: { text: string; detail: string; id: number };
  shapes: Shape[];
  until: number;
  error: string;
};
export const useGame = create<State>(() => ({
  seat: 0,
  shapes: [],
  until: 0,
  error: "",
}));
const set = useGame.setState;
export const stream = {
  at: 0,
  delay: 50,
  from: [] as number[][],
  to: [] as number[][],
};
socket.on("seat", (seat, key, code) => {
  sessionStorage.ticket = JSON.stringify([code, key]);
  set({ seat, error: "" });
});
socket.on("room", (room) => set({ room }));
socket.on("problem", (error) => {
  sessionStorage.removeItem("ticket");
  set({ error, room: undefined, frame: undefined });
});
socket.on("disconnect", () => set({ error: "Reconnecting…" }));
socket.on("connect", () => {
  if (sessionStorage.ticket)
    socket.emit("join", ...JSON.parse(sessionStorage.ticket));
});
let announcementId = 0;
socket.on("scene", (shapes, ms, frame) => {
  resetCombatAudio();
  stream.from = stream.to = frame.poses;
  stream.at = performance.now();
  set({ shapes, frame, announcement: undefined, until: Date.now() + ms });
});
useGame.subscribe(({ room, frame, error }) =>
  audioState(!!room?.paused || !!error, !!frame && !frame.result),
);
socket.on("frame", (frame: Frame) => {
  const t = performance.now();
  stream.delay = Math.max(15, Math.min(150, t - stream.at));
  stream.at = t;
  stream.from = stream.to;
  stream.to = frame.poses;
  const feedback = combatAudio(
    frame,
    useGame.getState().frame,
    !!useGame.getState().room?.rules.solo,
  );
  if (feedback?.announcement) {
    set({ frame, announcement: {
      text: feedback.announcement,
      detail: feedback.amount ? "−" + feedback.amount + " HP" : "",
      id: ++announcementId,
    } });
  } else set({ frame });
});
export const actions = [
  "Forward",
  "Back",
  "Left",
  "Right",
  "Punch",
  "Kick",
  "Grab",
  "Jump",
  "Guard",
  "Recover",
  "Aim left",
  "Aim right",
  "Aim up",
  "Aim down",
  "Charge",
  "Drop / pick up",
  "Finish",
];
export const initial = [
  "KeyW KeyS KeyA KeyD Mouse0 KeyF Mouse2 Space ShiftLeft KeyR KeyQ KeyE KeyT KeyG KeyC KeyX KeyV",
  "KeyW KeyS KeyA KeyD KeyF KeyG KeyH Space ShiftLeft KeyR KeyQ KeyE KeyT KeyB KeyC KeyX KeyV",
  "ArrowUp ArrowDown ArrowLeft ArrowRight KeyJ KeyK KeyL Enter ShiftRight KeyP KeyU KeyO KeyI KeyM KeyN Period Slash",
].map((s) => s.split(" "));
let flushStrike: (() => void) | undefined;
const held = [false, false],
  until = [0, 0];
export function strike(side: number, on: boolean) {
  held[side] = on;
  if (on) {
    until[side] = performance.now() + 155;
    flushStrike?.();
  }
}
export const touch = [blank(), blank()];
export function flush() {
  flushStrike?.();
}
export const signals = ["Attack!", "Guard!", "Recover!", "Finish!"];
let timeout: number;
socket.on("signal", (n: number) => {
  set({ signal: signals[n] });
  clearTimeout(timeout);
  timeout = window.setTimeout(() => set({ signal: "" }), 1800);
});
setInterval(() => {
  if (socket.connected && useGame.getState().room?.local === false) {
    const t = performance.now();
    socket
      .timeout(3000)
      .emit("latency", (err: unknown) =>
        set({ ping: err ? 3000 : Math.round(performance.now() - t) }),
      );
  }
}, 2500);
export function releaseStrikes() {
  touch.forEach((c) => Object.assign(c, blank()));

  held.fill(false);
  until.fill(0);
}
const onControl = (e: MouseEvent) =>
  e.target instanceof Element && !!e.target.closest("button, .mixer");
export function controls(keys: string[][]) {
  const pressed = new Set<string>();
  let x = 0,
    y = 0;
  const down = (e: KeyboardEvent) => {
    if (e.code === "Escape" && useGame.getState().room?.local && !e.repeat) {
      reset();
      socket.emit("pause");
      return;
    }
    if (useGame.getState().room?.paused) return;
    if (useGame.getState().frame && !useGame.getState().frame?.result) {
      if (
        !e.repeat &&
        useGame.getState().room?.rules.solo &&
        ["KeyJ", "KeyK"].includes(e.code)
      )
        strike(e.code === "KeyJ" ? 0 : 1, true);
      pressed.add(e.code);
      if (keys.flat().includes(e.code)) e.preventDefault();
    }
  };
  const up = (e: KeyboardEvent) => {
    pressed.delete(e.code);
    if (e.code === "KeyJ" || e.code === "KeyK")
      strike(e.code === "KeyJ" ? 0 : 1, false);
  };
  const mouse = (e: MouseEvent) => {
    if (onControl(e)) return;
    x = 1 - (2 * e.clientX) / innerWidth;
    y = 1 - (2 * e.clientY) / innerHeight;
  };
  const start = (e: MouseEvent) => {
    if (!onControl(e)) pressed.add("Mouse" + e.button);
  };
  const end = (e: MouseEvent) => pressed.delete("Mouse" + e.button);
  const reset = () => {
    pressed.clear();
    releaseStrikes();
  };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("mousemove", mouse);
  window.addEventListener("mousedown", start);
  window.addEventListener("mouseup", end);
  window.addEventListener("blur", reset);
  const read = (n: number) => {
    const k = keys[n].map((code) => pressed.has(code));
    return {
      ...blank(),
      x: +k[3] - +k[2],
      z: +k[1] - +k[0],
      punch: k[4],
      kick: k[5],
      grab: k[6],
      jump: k[7],
      guard: k[8],
      recover: k[9],
      heavy: k[14],
      swap: k[15],
      finish: k[16],
      aim: +k[10] - +k[11] || (!n ? x : 0),
      lift: +k[12] - +k[13] || (!n ? y : 0),
    };
  };
  let previousButtons = new Set<number>();
  const readPads = () => {
    try {
      return standardPads(Array.from(navigator.getGamepads?.() ?? []));
    } catch {
      return [];
    }
  };
  const send = (urgent = false) => {
    const { room, frame, seat } = useGame.getState();
    const pads = document.hidden ? [] : readPads();
    const pad = pads[0];
    const next = new Set<number>();
    if (pad)
      for (let i = 0; i < pad.buttons.length; i++)
        if (padDown(pad, i)) next.add(i);
    const edge = (n: number) => next.has(n) && !previousButtons.has(n);
    if (room?.local && frame && !frame.result && edge(9)) {
      reset();
      socket.emit("pause");
      previousButtons = next;
      return;
    }
    if (!room || !frame || frame.result || room.paused) {
      const controls = Array.from(
        document.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
      ).filter(
        (b) =>
          b.getClientRects().length > 0 &&
          getComputedStyle(b).visibility !== "hidden",
      );
      if ((edge(12) || edge(13)) && controls.length) {
        const current = controls.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        controls[
          (current + (edge(12) ? controls.length - 1 : 1) + controls.length) %
            controls.length
        ]?.focus();
      }
      if (edge(0) && document.activeElement instanceof HTMLButtonElement)
        document.activeElement.click();
    }
    previousButtons = next;
    if (
      !socket.connected ||
      !room ||
      room.paused ||
      !frame ||
      frame.result ||
      document.hidden
    )
      return;
    const first = read(room.local && !room.rules.solo ? 1 : 0);
    const other = room.local
      ? room.rules.solo
        ? blank()
        : read(2)
      : undefined;
    if (room.rules.solo && other) {
      other.finish = first.finish;
      other.heavy = pressed.has("KeyN");
      other.swap = pressed.has("Period");
    }
    const [padFirst, padOther] = controllerCommands(
      pads,
      room.local,
      room.rules.solo,
    );
    mergeController(first, padFirst);
    if (other) mergeController(other, padOther);
    for (const side of [0, 1]) {
      const cmd = room.local
        ? side === 0
          ? first
          : other
        : seat % 2 === side
          ? first
          : undefined;
      if (cmd) {
        for (const [k, v] of Object.entries(touch[side]))
          if (v) Object.assign(cmd, { [k]: v });
        if (room.rules.solo && other && (first.finish || other.finish))
          other.finish = first.finish = true;
      }
      if (cmd && (held[side] || until[side] > performance.now())) {
        cmd.punch = true;
        cmd.aim = cmd.x || (side ? 0.28 : -0.28);
        cmd.lift = cmd.z < 0 ? 0.65 : 0.08;
      }
    }
    (urgent ? socket : socket.volatile).emit("input", first, other);
  };
  socket.on("room", onRoom);
  function onRoom(r: Room) {
    if (r.paused) reset();
  }
  flushStrike = () => send(true);
  const timer = setInterval(() => send(), 1000 / 40);
  return () => {
    socket.off("room", onRoom);
    flushStrike = undefined;
    clearInterval(timer);
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("mousemove", mouse);
    window.removeEventListener("mousedown", start);
    window.removeEventListener("mouseup", end);
    window.removeEventListener("blur", reset);
  };
}
