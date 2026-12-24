import { useRef } from "react";
import { Scene } from "./Lazy";
import { roster } from "../../shared/roster";
import { superFor } from "../../shared/supers";
import type { Weapon } from "../../shared/model";

const descriptions = [
  "Track athlete",
  "Acrobat",
  "Security specialist",
  "Boxer",
  "Street tactician",
  "Veteran martial artist",
];

export function CharacterCard({
  id,
  kit,
  onChoose,
  title = "Choose character",
}: {
  id: number;
  kit: Weapon[];
  onChoose: () => void;
  title?: string;
}) {
  return (
    <button
      className="character-card"
      type="button"
      onClick={onChoose}
      aria-label={title + ": " + roster[id].name}
    >
      <span className="character-caption">{title}</span>
      <span className="character-model">
        <Scene play={false} ids={[id, id]} kit={kit} />
      </span>
      <span className="character-name" style={{ color: roster[id].color }}>
        {roster[id].name}
      </span>
    </button>
  );
}

export function CharacterCarousel({
  id,
  kit,
  move,
  confirm,
}: {
  id: number;
  kit: Weapon[];
  move: (delta: number) => void;
  confirm: () => void;
}) {
  const start = useRef<number | null>(null);
  return (
    <div
      className="character-carousel"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          move(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className="character-stage">
        <button
          className="carousel-arrow"
          aria-label="Previous character"
          onClick={() => move(-1)}
        >
          ‹
        </button>
        <div
          className="carousel-model"
          onPointerDown={(e) => {
            start.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            if (
              start.current !== null &&
              Math.abs(e.clientX - start.current) > 35
            )
              move(e.clientX < start.current ? 1 : -1);
            start.current = null;
          }}
          onPointerCancel={() => {
            start.current = null;
          }}
        >
          <Scene play={false} ids={[id, id]} kit={kit} />
        </div>
        <button
          className="carousel-arrow"
          aria-label="Next character"
          onClick={() => move(1)}
        >
          ›
        </button>
      </div>
      <strong className="character-name" style={{ color: roster[id].color }}>
        {roster[id].name}
      </strong>
      <small>
        {descriptions[id]} · {id + 1} / {roster.length}
      </small>
      <small className="super-name">Super: {superFor(id).name}</small>
      <button className="primary" onClick={confirm}>
        Select {roster[id].name}
      </button>
    </div>
  );
}
