import { stance } from "../../shared/stance";
import type { Weapon } from "../../shared/model";
import { useState } from "react";
import { styles } from "../../shared/model";
import { roster } from "../../shared/roster";
import { Scene } from "./Lazy";
export function Picker({
  ids,
  kit,
  change,
  seat,
  locked = false,
  compact = false,
}: {
  ids: number[];
  kit: Weapon[];
  change: (side: number, id: number) => void;
  seat?: number;
  locked?: boolean;
  compact?: boolean;
}) {
  const [editing, set] = useState(0);
  const side = seat ?? editing;
  const personas = [
    "Track athlete",
    "Acrobat",
    "Security specialist",
    "Boxer",
    "Street tactician",
    "Veteran martial artist",
  ];
  return (
    <section className={compact ? "picker picker-compact" : "picker"}>
      <div className="preview">
        <Scene play={false} ids={ids} kit={kit} />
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
              <span className="character-role">{personas[i]}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 text-xs">
          {[
            ...new Set(
              kit.map((w, i) => stance(w, kit[1 - i], i ? 1 : -1).name),
            ),
          ].join(" · ")}
        </div>
        {!compact && <FightingStyles />}
      </div>
    </section>
  );
}

export function FightingStyles() {
  return (
    <details>
      <summary>Compare fighting styles</summary>
      {roster.map((r, i) => (
        <div key={i}>
          <b style={{ color: r.color }}>{r.name}</b> · Power{" "}
          {Math.round(styles[i].power * 100)}% · Speed{" "}
          {styles[i].speed > 0 ? "+" : ""}
          {styles[i].speed} ticks vs base · Guard{" "}
          {Math.round(styles[i].guard * 12 * 10) / 10} stamina/s ·{" "}
          {
            [
              "Fast strikes",
              "Short dodge cooldown",
              "Efficient guard",
              "Heavy hitter",
              "15% stronger throws",
              "Longer parry",
            ][i]
          }
        </div>
      ))}
    </details>
  );
}
