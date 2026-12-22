import { roster, pair } from "../../shared/roster";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useEffect } from "react";
import { Group, Quaternion, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { stream, useGame } from "./net";
import type { Shape, Hit } from "../../shared/model";
const blue = "#168aff",
  red = "#ff304e",
  lime = "#dcff41",
  ink = "#12182b";
const geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.14);
function Box({
  p = [0, 0, 0],
  size,
  color,
  round = true,
}: {
  p?: number[];
  size: number[];
  color: string;
  round?: boolean;
}) {
  return (
    <mesh
      castShadow
      receiveShadow
      position={new Vector3(...p)}
      scale={new Vector3(...size)}
      geometry={round ? geo : undefined}
    >
      {!round && <boxGeometry />}
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  );
}
function Helmet({ id, s }: { id: number; s: number }) {
  const { style, color, trim } = roster[id];
  return (
    <group position={[s * 0.137, 0.215, 0]}>
      {style === "fin" && (
        <group rotation-z={-s * 0.36}>
          <Box size={[0.07, 0.23, 0.26]} p={[0, 0.075, 0]} color={color} />
          <Box size={[0.078, 0.08, 0.27]} p={[0, 0.135, 0]} color={trim} />
        </group>
      )}
      {style === "ears" && (
        <mesh position={[0, 0.064, 0]} rotation={[0, 0.78, -s * 0.22]}>
          <coneGeometry args={[0.144, 0.24, 4]} />
          <meshStandardMaterial color={color} />
        </mesh>
      )}
      {style === "visor" && (
        <>
          <Box
            size={[0.11, 0.31, 0.26]}
            p={[s * 0.115, -0.17, 0]}
            color={trim}
          />
          <Box
            size={[0.13, 0.12, 0.16]}
            p={[s * 0.12, -0.16, 0]}
            color={color}
          />
        </>
      )}
      {style === "horn" && (
        <group rotation-z={-s * 0.68}>
          <Box size={[0.13, 0.18, 0.14]} p={[s * 0.05, 0.01, 0]} color={trim} />
          <mesh position={[s * 0.06, 0.18, 0]} rotation-z={s * 0.45}>
            <coneGeometry args={[0.09, 0.22, 6]} />
            <meshStandardMaterial color="#ffe9ae" />
          </mesh>
        </group>
      )}
      {style === "antenna" && (
        <group rotation-z={-s * 0.3}>
          <Box size={[0.034, 0.24, 0.034]} p={[0, 0.09, 0]} color={trim} />
          <mesh position={[0, 0.21, 0]}>
            <sphereGeometry args={[0.067, 10, 8]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={0.45}
            />
          </mesh>
        </group>
      )}
      {style === "crown" && (
        <>
          {[0, 1, 2].map((i) => (
            <group key={i} rotation-z={-s * i * 0.18}>
              <Box
                size={[0.062, 0.15 + i * 0.065, 0.11]}
                p={[s * (i * 0.067 - 0.076), 0.04, 0]}
                color={i === 1 ? trim : color}
              />
            </group>
          ))}
        </>
      )}
    </group>
  );
}
function Part({
  name,
  side,
  size,
  team,
  weapon,
  ids = [0, 1],
}: Shape & { ids?: number[] }) {
  const suit = roster[ids[side === 1 ? 1 : 0]];

  if (name === "ram")
    return (
      <>
        <Box size={size} color="#495174" />
        {[-1, 0, 1].map((i) => (
          <Box
            key={i}
            p={[i * 0.44, 0, 0]}
            size={[0.16, 0.245, 0.3]}
            color={i === 0 ? "#ffc841" : i < 0 ? blue : red}
          />
        ))}
      </>
    );
  const accent = team === 1 ? "#ffad2e" : lime;
  const color =
    side < 0
      ? blue
      : side
        ? red
        : (
            {
              head: "#e4e9f6",
              torso: team === 1 ? "#ffa324" : "#dce6ff",
              floor: "#313c59",
              rail: "#576993",
              dummy: "#ffac29",
              crate: "#9272ee",
              ramp: "#6294b0",
              deck: "#52678d",
            } as Record<string, string>
          )[name] || ink;
  return (
    <>
      {name === "head" || name === "torso" ? (
        ids.map((id, i) => {
          const s = i ? 1 : -1,
            c = roster[id];
          return (
            <group key={i}>
              <Box
                size={[size[0] / 2, size[1], size[2]]}
                p={[(s * size[0]) / 4, 0, 0]}
                color={c.color}
              />
              {name === "head" ? (
                <Helmet id={id} s={s} />
              ) : (
                <Box
                  size={[size[0] * 0.32, size[1] * 0.74, size[2] + 0.025]}
                  p={[s * size[0] * 0.24, 0, 0]}
                  color={c.trim}
                />
              )}
            </group>
          );
        })
      ) : (
        <Box
          size={size}
          color={
            side && ["arm", "shin", "thigh"].includes(name) ? suit.color : color
          }
          round={team !== -1}
        />
      )}
      {weapon === "Sword" && (
        <>
          <Box size={[0.115, 0.64, 0.08]} p={[0, -0.46, 0]} color="#cbfbff" />
          <Box size={[0.39, 0.075, 0.14]} p={[0, -0.16, 0]} color="#ffd540" />
        </>
      )}
      {weapon === "Hammer" && (
        <>
          <Box size={[0.07, 0.36, 0.07]} p={[0, -0.3, 0]} color="#d99741" />
          <Box size={[0.33, 0.22, 0.25]} p={[0, -0.56, 0]} color="#4a5065" />
          <Box size={[0.08, 0.23, 0.26]} p={[0, -0.56, 0]} color="#ffc031" />
        </>
      )}
      {weapon === "Shield" && (
        <>
          <Box size={[0.5, 0.13, 0.52]} p={[0, -0.2, 0]} color="#acc1dc" />
          <Box size={[0.4, 0.06, 0.42]} p={[0, -0.27, 0]} color={color} />
        </>
      )}
      {name === "head" && (
        <>
          <Box p={[0, 0, -0.195]} size={[0.46, 0.29, 0.12]} color={ink} />
          {[-1, 1].map((s) => (
            <Box
              key={s}
              p={[s * 0.096, 0.01, -0.26]}
              size={[0.052, 0.119, 0.025]}
              color={s < 0 ? "#48dfff" : "#ff5267"}
            />
          ))}
        </>
      )}
      {name === "torso" && (
        <>
          <Box p={[0, 0.04, -0.18]} size={[0.39, 0.24, 0.07]} color={ink} />
          {[-1, 1].map((s) => (
            <Box
              key={s}
              p={[0, 0.04, s * 0.21]}
              size={[0.19, 0.09, 0.026]}
              color={accent}
            />
          ))}
        </>
      )}
      {side !== 0 && ["arm", "shin", "elbow"].includes(name) && (
        <Box
          size={[size[0] + 0.01, 0.06, size[2] + 0.01]}
          p={[0, -0.1, 0]}
          color={color}
        />
      )}
      {name === "dummy" && (
        <Box size={[0.36, 0.36, 0.08]} p={[0, 0.45, 0.29]} color={ink} />
      )}
    </>
  );
}
function Hero({ ids }: { ids: number[] }) {
  const g = useRef<Group>(null!);
  useFrame(({ clock }) => {
    g.current.rotation.y = 2.62 + 0.16 * Math.sin(clock.elapsedTime);
    g.current.position.y = 0.25 + Math.sin(clock.elapsedTime * 2) * 0.04;
  });
  return (
    <group ref={g} rotation={[0.12, 2.7, 0.1]}>
      <Part
        ids={ids}
        name="torso"
        size={[0.86, 0.78, 0.54]}
        side={0}
        team={0}
      />
      <group position={[0, 0.76, 0]} scale={1.48}>
        <Part
          ids={ids}
          name="head"
          size={[0.52, 0.47, 0.43]}
          team={0}
          side={0}
        />
      </group>
      <Box size={[0.63, 0.27, 0.44]} p={[0, -0.48, 0]} color={ink} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <group
            position={[s * 0.58, 0.18, 0]}
            rotation={[s === 1 ? 1.18 : 0.5, 0, s * 0.34]}
          >
            <Box
              size={[0.39, 0.57, 0.42]}
              p={[0, -0.16, 0]}
              color={s < 0 ? blue : red}
            />
            <group position={[0, -0.42, 0]} rotation={[1.22, 0, -s * 0.32]}>
              <Box size={[0.37, 0.48, 0.42]} p={[0, -0.19, 0]} color={ink} />
              <Box
                size={[0.58, 0.58, 0.58]}
                p={[0, -0.59, 0]}
                color={s < 0 ? blue : red}
              />
            </group>
          </group>
          <group
            position={[s * 0.21, -0.55, 0]}
            rotation={[-0.25 * s, 0, 0.32 * s]}
          >
            <Box size={[0.32, 0.61, 0.35]} p={[0, -0.25, 0]} color={ink} />
            <Box
              size={[0.35, 0.52, 0.39]}
              p={[0, -0.77, 0]}
              color={s < 0 ? blue : red}
            />
            <Box size={[0.41, 0.25, 0.59]} p={[0, -1.1, -0.07]} color={ink} />
          </group>
        </group>
      ))}
    </group>
  );
}
function World() {
  const room = useGame((s) => s.room)!;
  const shapes = useGame((s) => s.shapes),
    seat = useGame((s) => s.seat);
  const list = useRef<Group>(null!),
    look = useRef(new Vector3(0, 1, 0));
  const index = shapes.findIndex(
    (s) => s.team === seat >> 1 && s.name === "torso",
  );
  useFrame(({ camera }, dt) => {
    const alpha = Math.min(1, (performance.now() - stream.at) / stream.delay);
    list.current.children.forEach((g, i) => {
      const a = stream.from[i],
        b = stream.to[i];
      if (!a || !b) return;
      g.visible =
        shapes[i].team < 0 ||
        useGame.getState().frame?.stats[shapes[i].team]?.[0] !== 0;
      g.position.fromArray(a).lerp(new Vector3().fromArray(b), alpha);
      g.quaternion
        .fromArray(a, 3)
        .slerp(new Quaternion().fromArray(b, 3), alpha);
    });
    const center = list.current.children[index].position.clone();
    center.y = 1;
    const other = shapes.findIndex(
      (s) =>
        (s.team === 1 - (seat >> 1) || s.team === 2) &&
        s.name === "torso" &&
        useGame.getState().frame?.stats[s.team]?.[0] !== 0,
    );
    let distance = 5;
    if (other >= 0) {
      const v = list.current.children[other].position;
      distance += Math.min(5, center.distanceTo(v) * 0.48);
      center.lerp(v, 0.38);
    }
    look.current.lerp(center, Math.min(1, dt * 8));
    camera.position
      .copy(look.current)
      .add(
        new Vector3(0.32, 0.62, 1).multiplyScalar(
          distance * (seat > 1 ? -1 : 1),
        ),
      );
    camera.position.y = look.current.y + 0.62 * distance;
    camera.lookAt(look.current);
  });
  return (
    <>
      <group ref={list}>
        {shapes.map((s, i) => (
          <group key={i}>
            <Part {...s} ids={s.team >= 0 ? pair(room, s.team) : undefined} />
          </group>
        ))}
      </group>
      <gridHelper args={[16, 16, "#7789b1", "#485675"]} position-y={0.007} />
      {[2.9, 3, 7].map((r) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position-y={0.012}>
          <ringGeometry args={[r, r + 0.04, 72]} />
          <meshBasicMaterial color="#a7bbdd" />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <Box
          key={s}
          p={[s * 8, 0.87, 0]}
          size={[0.27, 0.05, 16]}
          color={s < 0 ? blue : red}
        />
      ))}
      <Effects />
    </>
  );
}
function Effects() {
  const hits = useGame((s) => s.frame?.hits),
    g = useRef<Group>(null!);
  const bursts = useRef<{ hit: Hit; t: number }[]>([]);
  useEffect(() => {
    for (const hit of hits || [])
      bursts.current.push({ hit, t: performance.now() });
  }, [hits]);
  useFrame(({ camera }) => {
    const now = performance.now();
    bursts.current = bursts.current.filter((b) => now - b.t < 740).slice(-4);
    g.current.children.forEach((group, i) => {
      const b = bursts.current[i];
      group.visible = !!b;
      const label = document.getElementById("hit" + i);
      if (!label) return;
      if (!b) {
        label.innerText = "";
        return;
      }
      const t = (now - b.t) / 740;
      group.position.fromArray(b.hit.p);
      group.children.forEach((p, j) => {
        p.position.set(
          Math.sin(j * 4) * t,
          2 * t - 2 * t * t,
          Math.cos(j * 4) * t,
        );
        p.scale.setScalar(0.09 * (1 - t));
      });
      const point = group.position
        .clone()
        .add(new Vector3(0, t + 0.4, 0))
        .project(camera);
      label.style.left = (point.x + 1) * 50 + "%";
      label.style.top = (1 - point.y) * 50 + "%";
      label.innerText = (b.hit.self ? "SELF " : "") + "−" + b.hit.amount;
    });
  });
  return (
    <group ref={g}>
      {[0, 1, 2, 3].map((i) => (
        <group key={i}>
          {Array.from({ length: 9 }, (_, j) => (
            <mesh key={j}>
              <boxGeometry />
              <meshBasicMaterial color={j % 2 ? lime : "white"} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
export function Scene({
  play,
  ids = [0, 1],
}: {
  play: boolean;
  ids?: number[];
}) {
  return (
    <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 0.35, 5], fov: 44 }}>
      <hemisphereLight intensity={1.8} groundColor="#909bbf" />
      <directionalLight
        castShadow
        position={[4, 9, 5]}
        intensity={2.2}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      <directionalLight
        position={[-4, 2, -4]}
        intensity={2.4}
        color="#99ccff"
      />
      {play ? <World /> : <Hero ids={ids} />}
    </Canvas>
  );
}
