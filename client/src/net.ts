import { create } from "zustand";
import { io } from "socket.io-client";
import { blank, type Room, type Frame, type Shape } from "../../shared/model";
export const socket = io(import.meta.env.VITE_SERVER_URL?.trim() || undefined);
type State = {
  room?: Room;
  seat: number;
  frame?: Frame;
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
socket.on("scene", (shapes, ms, frame) => {
  stream.from = stream.to = frame.poses;
  stream.at = performance.now();
  set({ shapes, frame, until: Date.now() + ms });
});
export let audio: AudioContext | undefined;
export function sound() {
  audio ??= new AudioContext();
  audio.resume();
}
socket.on("frame", (frame: Frame) => {
  const t = performance.now();
  stream.delay = Math.max(15, Math.min(150, t - stream.at));
  stream.at = t;
  stream.from = stream.to;
  stream.to = frame.poses;
  set({ frame });
  if (audio && frame.hits.length) {
    const o = audio.createOscillator(),
      g = audio.createGain(),
      n = audio.currentTime;
    o.frequency.value = 175;
    o.frequency.exponentialRampToValueAtTime(40, n + 0.13);
    g.gain.value = 0.16;
    g.gain.exponentialRampToValueAtTime(0.001, n + 0.14);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(n + 0.15);
  }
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
];
export const initial = [
  "KeyW KeyS KeyA KeyD Mouse0 KeyF Mouse2 Space ShiftLeft KeyR KeyQ KeyE KeyT KeyG",
  "KeyW KeyS KeyA KeyD KeyF KeyG KeyH Space ShiftLeft KeyR KeyQ KeyE KeyT KeyB",
  "ArrowUp ArrowDown ArrowLeft ArrowRight KeyJ KeyK KeyL Enter ShiftRight KeyP KeyU KeyO KeyI KeyM",
].map((s) => s.split(" "));
export function controls(keys: string[][]) {
  const pressed = new Set<string>();
  let x = 0,
    y = 0;
  const down = (e: KeyboardEvent) => {
    if (useGame.getState().frame && !useGame.getState().frame?.result) {
      pressed.add(e.code);
      if (keys.flat().includes(e.code)) e.preventDefault();
    }
  };
  const up = (e: KeyboardEvent) => pressed.delete(e.code);
  const mouse = (e: MouseEvent) => {
    x = 1 - (2 * e.clientX) / innerWidth;
    y = 1 - (2 * e.clientY) / innerHeight;
  };
  const start = (e: MouseEvent) => pressed.add("Mouse" + e.button);
  const end = (e: MouseEvent) => pressed.delete("Mouse" + e.button);
  const reset = () => pressed.clear();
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
      aim: +k[10] - +k[11] || (!n ? x : 0),
      lift: +k[12] - +k[13] || (!n ? y : 0),
    };
  };
  const timer = setInterval(() => {
    const { room, frame } = useGame.getState();
    if (socket.connected && frame && !frame.result)
      socket.volatile.emit(
        "input",
        read(room?.local && !room.rules.solo ? 1 : 0),
        room?.local ? read(2) : undefined,
      );
  }, 1000 / 40);
  return () => {
    clearInterval(timer);
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("mousemove", mouse);
    window.removeEventListener("mousedown", start);
    window.removeEventListener("mouseup", end);
    window.removeEventListener("blur", reset);
  };
}
