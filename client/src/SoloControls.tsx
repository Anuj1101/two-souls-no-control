import { useState, useEffect, type PointerEvent } from "react";
import { ControlGlyph, actionGlyph } from "./ControlGlyph";
import { SUPER_FULL } from "../../shared/supers";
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
        title={label}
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
        <ControlGlyph glyph={actionGlyph[key]} />
      </button>
    );
  };
  const punch = (side: number) => {
    const release = () => strike(side, false);
    return (
      <button
        className={`face-button ${side ? "punch-b" : "punch-a"}`}
        aria-label={side ? "Right punch" : "Left punch"}
        title={side ? "Right punch" : "Left punch"}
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
        <ControlGlyph glyph={side ? "circle" : "square"} />
      </button>
    );
  };
  const meter = c.superMeter ?? 0;
  const superReady = meter >= SUPER_FULL;
  return (
    <>
      <div className={"super-meter" + (superReady ? " super-ready" : "")} aria-label={`Super meter ${Math.floor(meter)} percent`}>
        <span>{superReady ? "SUPER READY" : "SUPER"} <b>{Math.floor(meter)}%</b></span>
        <div className="super-track"><i style={{width:meter+"%"}}/></div>
      </div>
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
          {superReady && action(c.superName ? "Activate " + c.superName : "Activate Super", "finish", "super-trigger")}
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
