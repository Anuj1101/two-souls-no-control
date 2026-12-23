import { useEffect } from "react";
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
            <svg
              viewBox="0 0 32 32"
              width="27"
              height="27"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M5 14V8a2.5 2.5 0 0 1 5 0v5H5zm6-1V5a2.5 2.5 0 0 1 5 0v8zm6 0V6a2.5 2.5 0 0 1 5 0v8zm6 1V9a2.5 2.5 0 0 1 5 0v8l-4 8H9l-6-8q-1-3 2-3h10q3 0 1 4H9v1h8l2-4 9 3-4 7H9zM9 26h15v4H9z" />
            </svg>
            <span>
              {side} {action}
              {room.rules.solo && <small>{i ? "K" : "J"}</small>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
