import { useState, useEffect, type PointerEvent } from "react";
import { touch, flush, strike, releaseStrikes } from "./net";
import type { Frame } from "../../shared/model";
type Status = NonNullable<Frame["combat"]>[number];
export function SoloControls({ c }: { c: Status }) {
  const [xy, setXY] = useState([0, 0]);
  const [expanded, expand] = useState(false);
  useEffect(() => releaseStrikes, []);
  const aim = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = ((e.clientX - r.left) * 2) / r.width - 1,
      z = ((e.clientY - r.top) * 2) / r.height - 1;
    const len = Math.max(1, Math.hypot(x, z));
    x /= len;
    z /= len;
    touch[0].x = x;
    touch[0].z = z;
    setXY([x, z]);
    flush();
  };
  const stop = () => {
    touch[0].x = touch[0].z = 0;
    setXY([0, 0]);
    flush();
  };
  const action = (
    label: string,
    key:
      | "kick"
      | "grab"
      | "guard"
      | "jump"
      | "recover"
      | "heavy"
      | "swap"
      | "finish",
    className = "",
    side = 0,
  ) => {
    const release = () => {
      touch[side][key] = false;
      flush();
    };
    return (
      <button
        type="button"
        className={className}
        aria-label={label}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          touch[side][key] = true;
          flush();
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
          release();
        }}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onClick={(e) => {
          if (e.detail === 0) {
            touch[side][key] = true;
            flush();
            setTimeout(release, 100);
          }
        }}
      >
        {label}
      </button>
    );
  };
  const punch = (side: number) => {
    const release = () => strike(side, false);
    return (
      <button
        className={`face-button ${side ? "punch-b" : "punch-a"}`}
        aria-label={side ? "Right punch" : "Left punch"}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          strike(side, true);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
          release();
        }}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onClick={(e) => {
          if (e.detail === 0) {
            strike(side, true);
            strike(side, false);
          }
        }}
      >
        <b>{side ? "B" : "A"}</b>
        <span>{side ? "RIGHT" : "LEFT"} HIT</span>
      </button>
    );
  };
  return (
    <>
      <div
        className="solo-joystick"
        aria-label="Touch movement joystick"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          aim(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) aim(e);
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
          stop();
        }}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
      >
        <i style={{ transform: `translate(${xy[0] * 85}%,${xy[1] * 85}%)` }} />
      </div>
      <div className="solo-controller">
        <div className="solo-shoulders">
          {action("Guard", "guard")}
          {action("Charge", "heavy")}
          {action("Jump", "jump")}
        </div>
        <div className="face-layout">
          {action("Kick", "kick", "face-button face-kick")}
          {punch(0)}
          {punch(1)}
          {action("Grab", "grab", "face-button face-grab")}
        </div>
        <div className="solo-extra">
          <button onClick={() => expand((v) => !v)}>
            {expanded ? "Less" : "More"}
          </button>
          {c.sync >= 80 && action("Finish", "finish")}
        </div>
        {expanded && (
          <div className="solo-advanced">
            {action("Rise", "recover")}
            {action("Gear L", "swap")}
            {action("Gear R", "swap", "", 1)}
            {action("Charge R", "heavy", "", 1)}
          </div>
        )}
      </div>
      {c.combo > 1 && (
        <div className="solo-combo" role="status">
          <b>{c.comboName || `${c.combo} HIT COMBO`}</b>
          <span>{c.combo} confirmed hits</span>
        </div>
      )}
    </>
  );
}
