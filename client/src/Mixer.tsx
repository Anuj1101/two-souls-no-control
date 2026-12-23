import { useMix } from "./audio";
export function Mixer() {
  const m = useMix();
  return (
    <details className="mixer">
      <summary>{m.muted ? "Muted" : "Sound"}</summary>
      <div>
        <button
          type="button"
          aria-pressed={m.muted}
          onClick={() => useMix.setState({ muted: !m.muted })}
        >
          {m.muted ? "Unmute" : "Mute all"}
        </button>
        {(["music", "effects"] as const).map((k) => (
          <label key={k}>
            {k} {m[k]}%
            <input
              aria-label={k}
              value={m[k]}
              type="range"
              min={0}
              max={100}
              onChange={(e) => useMix.setState({ [k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
    </details>
  );
}
