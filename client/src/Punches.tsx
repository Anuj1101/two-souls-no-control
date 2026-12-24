import { useEffect } from "react";
import { ControlGlyph } from "./ControlGlyph";
import { useGame, strike, releaseStrikes } from "./net";
import type { Room } from "../../shared/model";
export function Punches({ room, seat }: { room: Room; seat: number }) {
  const weapons = useGame((s) => s.frame?.combat?.[seat >> 1]?.weapons);
  useEffect(() => releaseStrikes, []);
  return (
    <div className="punches">
      {[0, 1].map((i) => {
        if (!room.local && seat % 2 !== i) return null;
        const weapon = weapons?.[i] ?? (i ? room.rules.right : room.rules.left);
        const side = i ? "Right" : "Left";
        const action =
          weapon === "Fist"
            ? "punch"
            : weapon === "Shield"
              ? "bash"
              : weapon === "Ram"
                ? "push"
                : "strike";
        return (
          <button
            key={i}
            className={i ? "punch-right" : "punch-left"}
            aria-label={side + " " + action}
            title={side + " " + action}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              strike(i, true);
            }}
            onLostPointerCapture={() => strike(i, false)}
            onPointerCancel={() => strike(i, false)}
            onClick={(e) => {
              if (e.detail === 0) {
                strike(i, true);
                strike(i, false);
              }
            }}
          >
            <ControlGlyph glyph={i ? "circle" : "square"} />
          </button>
        );
      })}
    </div>
  );
}
