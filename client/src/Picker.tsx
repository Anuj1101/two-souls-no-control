import { useState } from "react";
import { roster } from "../../shared/roster";
import { Scene } from "./Scene";
export function Picker({
  ids,
  change,
  seat,
  locked = false,
}: {
  ids: number[];
  change: (side: number, id: number) => void;
  seat?: number;
  locked?: boolean;
}) {
  const [editing, set] = useState(0);
  const side = seat ?? editing;
  return (
    <section className="picker">
      <div className="preview">
        <Scene play={false} ids={ids} />
      </div>
      <div>
        <small>
          {seat === undefined
            ? "Choose characters"
            : locked
              ? "Ready · choice locked"
              : "Choose your character"}
        </small>
        <div className="roles">
          {ids.map((id, i) => (
            <button
              key={i}
              disabled={seat !== undefined && i !== seat}
              className={side === i ? "selected" : ""}
              onClick={() => set(i)}
            >
              <span className={i ? "red" : "blue"}>{i ? "R" : "L"}</span>{" "}
              {roster[id].name}
            </button>
          ))}
        </div>
        <div className="cast">
          {roster.map((c, i) => (
            <button
              key={c.name}
              disabled={locked}
              aria-pressed={ids[side] === i}
              onClick={() => change(side, i)}
              style={{ color: c.color }}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
