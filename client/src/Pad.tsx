import { useState, useEffect, type PointerEvent } from "react";
import { ControlGlyph, actionGlyph } from "./ControlGlyph";
import { touch, flush, socket, signals, useGame, releaseStrikes } from "./net";
import type { Room, Frame } from "../../shared/model";
type Status = NonNullable<Frame["combat"]>[number];
const buttons = {
  kick: "Kick",
  guard: "Guard",
  jump: "Jump",
  grab: "Grab",
  recover: "Rise",
  swap: "Gear",
  heavy: "Charge",
  finish: "Finish",
};
export function Pad({
  room,
  seat,
  c,
}: {
  room: Room;
  seat: number;
  c: Status;
}) {
  const [side, select] = useState(seat % 2);
  const { ping, signal } = useGame();
  const [xy, set] = useState([0, 0]);
  useEffect(() => releaseStrikes, []);
  useEffect(() => {
    if (!room.local) select(seat % 2);
  }, [room.local, seat]);
  function steer(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    let x = ((e.clientX - r.left) * 2) / r.width - 1,
      z = ((e.clientY - r.top) * 2) / r.height - 1;
    const n = Math.max(1, Math.hypot(x, z));
    x /= n;
    z /= n;
    set([x, z]);
    touch.forEach((v, i) => {
      if (room.rules.solo ? !i : room.local ? i === side : i === seat % 2) {
        v.x = x;
        v.z = z;
      }
    });
    flush();
  }
  function vote(i: number) {
    touch[i].finish = true;
    flush();
    window.setTimeout(() => {
      touch[i].finish = false;
      flush();
    }, 90);
  }
  const seconds = (ticks: number) =>
    ticks ? (ticks / 60).toFixed(1) + "s" : "✓";
  return (
    <>
      <div className="timers">
        Dodge {seconds(c.dodge)} · Rise {seconds(c.recover)}{" "}
        {c.balanceHint && " · " + c.balanceHint}
        {!room.local && (
          <>
            <br />
            {ping === undefined
              ? "Measuring…"
              : ping +
                " ms · " +
                (ping < 90 ? "Good" : ping < 180 ? "Fair" : "Slow")}{" "}
            {signal && <b> ◉ {signal}</b>}
            <div>
              {signals.map((v, i) => (
                <button key={i} onClick={() => socket.emit("signal", i)}>
                  {v}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {c.sync >= 80 && (
        <div className="finishers">
          {(room.local && !room.rules.solo ? [0, 1] : [seat % 2]).map((i) => (
            <button key={i} onClick={() => vote(i)}>
              {room.local && !room.rules.solo ? (i ? "R · " : "L · ") : ""}
              Finish ◆
            </button>
          ))}
        </div>
      )}
      <div
        className="stick"
        aria-label="Touch movement joystick"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          steer(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) steer(e);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={() => {
          set([0, 0]);
          touch.forEach((v) => (v.x = v.z = 0));
          flush();
        }}
        onLostPointerCapture={() => {
          set([0, 0]);
          touch.forEach((v) => (v.x = v.z = 0));
          flush();
        }}
      >
        <span
          style={{
            transform: "translate(" + xy[0] * 85 + "%," + xy[1] * 85 + "%)",
          }}
        />
      </div>
      <div className="pad">
        {room.local && (
          <button
            aria-label={side ? "Switch from right soul to left soul" : "Switch from left soul to right soul"}
            title="Switch soul"
            onClick={() => {
              releaseStrikes();
              select(1 - side);
            }}
          >
            {side ? "R1" : "L1"} ⇄
          </button>
        )}
        {(Object.keys(buttons) as (keyof typeof buttons)[]).map((key) => (
          <button
            key={key}
            aria-label={buttons[key]}
            title={buttons[key]}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              touch[side][key] = true;
              flush();
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            onPointerCancel={() => {
              touch[side][key] = false;
              flush();
            }}
            onLostPointerCapture={() => {
              touch[side][key] = false;
              flush();
            }}
          >
            <ControlGlyph glyph={actionGlyph[key]} />
          </button>
        ))}
      </div>
    </>
  );
}
export function Lesson({ frame, c }: { frame: Frame; c: Status }) {
  const [step, advance] = useState(0);
  const lessons = [
    "Walk forward · hold W + ↑ or push stick up",
    "Step sideways · A + ← or stick left",
    "Balance · stop moving and tap the recovery icon / R",
    "Dodge · tap the same direction twice",
    "Hold guard · Shift",
    "Kick · G or △",
    "Hold Charge / C to 50%, then release",
    "Strike · tap □ / ○ or press F",
    "Practice complete · explore grabs and throws",
  ];
  useEffect(() => {
    const done = [
      c.intent.includes("moving forward"),
      c.intent.includes("stepping"),
      c.recover > 0 && frame.stats[0][2] > 50,
      c.dodge > 0,
      c.intent.includes("guard"),
      c.intent.some((v) => v.includes("kick")),
      c.charge.some((v) => v >= 50),
      c.intent.some((v) =>
        /^(jab|hook|uppercut|slash|smash|bash|ram) /.test(v),
      ),
    ];
    if (done[step]) advance(step + 1);
  }, [frame, step, c]);
  return (
    <div className="lesson">
      {Math.min(step + 1, 8)} / 8 · {lessons[step]}
    </div>
  );
}
