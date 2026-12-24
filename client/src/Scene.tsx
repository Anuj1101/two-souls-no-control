import { Environment, StoneFloor } from "./Environment";
import { arenaSize, bossScale } from "../../shared/model";
import { stance } from "../../shared/stance";
import type { Weapon } from "../../shared/model";
import { Anatomy } from "./Fighter";
import { pair, roster } from "../../shared/roster";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useEffect } from "react";
import { Group, Quaternion, Vector3, Mesh, MeshBasicMaterial } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { stream, useGame } from "./net";
import type { Shape, Hit } from "../../shared/model";
import { baseAngle, combatFraming, damp, impactStrength, impactOffset } from "./cameraMotion";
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
function Part({
  name,
  side,
  size,
  team,
  weapon,
  ids = [0, 1],
  bossStyle = false,
  bodyScale = 1,
}: Shape & { ids?: number[]; bossStyle?: boolean; bodyScale?: number }) {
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
  const color = side < 0 ? blue : red;
  if (name === "floor") return <StoneFloor size={size} />;
  if (team < 0 && name !== "loot") {
    const paint: Record<string, string> = {
      floor: "#313c59",
      rail: "#7f7c71",
      dummy: "#ffac29",
      crate: "#8f6f4a",
      ramp: "#706e65",
      deck: "#6c6b5f",
    };
    return (
      <>
        <Box size={size} color={paint[name] || ink} round={false} />
        {name === "dummy" && (
          <Box size={[0.36, 0.36, 0.08]} p={[0, 0.45, 0.29]} color={ink} />
        )}
      </>
    );
  }
  return (
    <group scale={name === "loot" ? 1 : bodyScale}>
      {name !== "loot" && (
        <Anatomy
          name={name}
          side={side}
          team={team}
          left={ids[0]}
          right={ids[1]}
          bossStyle={bossStyle}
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
    </group>
  );
}
function Hero({
  ids,
  kit = ["Fist", "Fist"],
}: {
  ids: number[];
  kit?: Weapon[];
}) {
  const poses = kit.map((w, i) => stance(w, kit[1 - i], i ? 1 : -1));
  const lean = Math.max(...poses.map((p) => p.lean));
  const lead = kit[1] === "Shield" && kit[0] !== "Shield" ? 1 : -1;
  const g = useRef<Group>(null!);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    g.current.rotation.y = 2.76 + 0.32 * Math.sin(t * 0.74);
    g.current.position.y =
      (kit.includes("Hammer") ? 0.015 : 0.14) + Math.sin(t * 2) * 0.022;
  });
  const segment = (name: string, side = 0) => (
    <Anatomy name={name} side={side} left={ids[0]} right={ids[1]} team={0} />
  );
  return (
    <group
      ref={g}
      scale={kit.includes("Hammer") ? 1.24 : 1.38}
      rotation={[0.04, 2.76, 0]}
    >
      <group position={[0, -0.014, 0]}>{segment("hips")}</group>
      <group position={[0, 0.411, 0]} rotation={[-lean, 0, 0]}>
        {segment("torso")}
        <group position={[0, 0.53, 0]} rotation={[lean - 0.05, 0, 0]}>
          {segment("head")}
        </group>
        {poses.map((pose, i) => {
          // Solve the two arm links to the same wrist target used in combat.
          const side = i ? 1 : -1;
          const shoulder = new Vector3(0.44 * side, 0.2, 0);
          const hand = new Vector3(side * pose.width, pose.height, -pose.reach);
          const axis = new Vector3(0, -1, 0);
          const wrist = hand
            .clone()
            .addScaledVector(
              axis.clone().applyAxisAngle(new Vector3(1, 0, 0), pose.wrist),
              -0.13,
            );
          const line = wrist.clone().sub(shoulder),
            length = line.length();
          line.normalize();
          const along =
            (length * length + 0.38 ** 2 - 0.34 ** 2) / (2 * length);
          const outward = new Vector3(0.25 * side, -1, 0);
          outward.addScaledVector(line, -outward.dot(line)).normalize();
          const elbow = shoulder
            .clone()
            .addScaledVector(line, along)
            .addScaledVector(
              outward,
              Math.sqrt(Math.max(0, 0.38 ** 2 - along ** 2)),
            );
          const link = (name: string, a: Vector3, b: Vector3) => (
            <group
              position={a.clone().lerp(b, 0.5)}
              quaternion={new Quaternion().setFromUnitVectors(
                axis,
                b.clone().sub(a).normalize(),
              )}
            >
              {segment(name, side)}
            </group>
          );
          return (
            <group key={i}>
              {link("arm", shoulder, elbow)}
              {link("elbow", elbow, wrist)}
              <group position={hand} rotation={[pose.wrist, 0, 0]}>
                <Part
                  name="hand"
                  size={[]}
                  team={0}
                  side={side}
                  weapon={kit[i]}
                  ids={ids}
                />
              </group>
            </group>
          );
        })}
        {kit[0] === "Ram" && (
          <group position={[0, poses[0].height, -poses[0].reach - 0.13]}>
            <Part name="ram" team={0} side={0} size={[1.18, 0.23, 0.28]} />
          </group>
        )}
      </group>
      {[-1, 1].map((s) => (
        <group
          key={s}
          position={[s * 0.15, -0.139, 0]}
          rotation={[
            0.21 + s * lead * 0.22,
            0,
            s * (0.14 + poses[s > 0 ? 1 : 0].bend * 0.52),
          ]}
        >
          <group position={[0, -0.21, 0]}>{segment("thigh", s)}</group>
          <group position={[0, -0.42, 0]} rotation={[-0.42, 0, 0.08 * s]}>
            <group position={[0, -0.21, 0]}>{segment("shin", s)}</group>
            <group
              position={[0, -0.5, 0]}
              rotation={[0.21 - s * lead * 0.22, -s * 0.23, -s * 0.3]}
            >
              {segment("foot", s)}
            </group>
          </group>
        </group>
      ))}
    </group>
  );
}
function World() {
  const kits = useGame((s) => s.frame?.combat);
  const room = useGame((s) => s.room)!;
  const arena = arenaSize(room.mode),
    half = arena / 2;
  const shapes = useGame((s) => s.shapes),
    seat = useGame((s) => s.seat);
  const list = useRef<Group>(null!),
    look = useRef(new Vector3(0, 1, 0)),
    cameraDistance = useRef(5.5),
    cameraAngle = useRef(baseAngle(seat >> 1)),
    impact = useRef({ hits: undefined as Hit[] | undefined, at: 0, strength: 0 }),
    reducedMotion = useRef(false);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { reducedMotion.current = preference.matches; };
    sync();
    preference.addEventListener("change",sync);
    return () => preference.removeEventListener("change",sync);
  },[]);
  const index = shapes.findIndex(
    (s) => s.team === seat >> 1 && s.name === "torso",
  );
  useFrame(({ camera, size }, dt) => {
    const alpha = Math.min(1, (performance.now() - stream.at) / stream.delay);
    list.current.children.forEach((g, i) => {
      const a = stream.from[i],
        b = stream.to[i];
      if (!a || !b) return;
      g.visible =
        shapes[i].team < 0 ||
        useGame.getState().frame?.stats[shapes[i].team]?.[0] !== 0;
      if (shapes[i].name === "loot")
        g.visible = !!useGame
          .getState()
          .frame?.drops?.find((d) => d.index === i)?.visible;
      g.position.fromArray(a).lerp(new Vector3().fromArray(b), alpha);
      g.quaternion
        .fromArray(a, 3)
        .slerp(new Quaternion().fromArray(b, 3), alpha);
    });
    if (index < 0 || !list.current.children[index]) return;
    const frame = useGame.getState().frame;
    const points = shapes.flatMap((s,i) => {
      if (s.name !== "torso" || (frame?.stats[s.team]?.[0] === 0 && i !== index)) return [];
      const p = list.current.children[i]?.position;
      return p ? [{x:p.x,y:p.y,z:p.z,scale:bossScale(room.mode,room.rules.level,s.team),index:i}] : [];
    }).sort((a,b)=>a.index===index?-1:b.index===index?1:0);
    if (!points.length) return;
    const reduced = reducedMotion.current;
    const target = combatFraming(points, seat >> 1, size.width/Math.max(1,size.height), room.rules.solo, !reduced);
    const superZoom = !reduced && (frame?.combat?.[0]?.superActive ?? 0)>0 && room.rules.solo;
    const zoom = superZoom ? (size.width>=size.height ? .76 : .9) : 1;
    cameraDistance.current = damp(cameraDistance.current,target.distance*zoom,dt,superZoom?10:5.4);
    // The side-on angle adjusts only within a small arc and eases back smoothly.
    cameraAngle.current = damp(cameraAngle.current,target.angle,dt,2.7);
    const center = new Vector3(target.center.x,target.center.y,target.center.z);
    look.current.lerp(center,1-Math.exp(-dt*7));
    const distance = cameraDistance.current, angle=cameraAngle.current;
    if (frame?.hits !== impact.current.hits) {
      impact.current.hits=frame?.hits;
      const strength=impactStrength(frame?.hits??[]);
      if (strength) { impact.current.strength=strength; impact.current.at=performance.now(); }
    }
    const shake=impactOffset(impact.current.strength,(performance.now()-impact.current.at)/1000,reduced);
    camera.position.copy(look.current).add(new Vector3(
      Math.sin(angle)*distance+Math.cos(angle)*shake.side,
      distance*.42+shake.up,
      Math.cos(angle)*distance-Math.sin(angle)*shake.side
    ));
    camera.lookAt(look.current);

  });
  return (
    <>
      <group ref={list}>
        {shapes.map((s, i) => (
          <group key={i}>
            <group
              position-y={
                s.name === "loot" ? (s.weapon === "Shield" ? 0.2 : 0.44) : 0
              }
            >
              <Part
                {...s}
                weapon={
                  s.name === "hand"
                    ? (kits?.[s.team]?.weapons[s.side === 1 ? 1 : 0] ??
                      s.weapon)
                    : s.weapon
                }
                ids={s.team >= 0 ? pair(room, s.team) : undefined}
                bodyScale={bossScale(room.mode, room.rules.level, s.team)}
                bossStyle={bossScale(room.mode, room.rules.level, s.team) > 1}
              />
            </group>
          </group>
        ))}
      </group>
      <Environment mode={room.mode} level={room.rules.level} />
      {[-1, 1].map((sign) => (
        <group key={sign}>
          <Box
            p={[sign * half, 0.87, 0]}
            size={[0.27, 0.05, arena]}
            color="#b3afa3"
          />
          <Box
            p={[0, 0.87, sign * half]}
            size={[arena, 0.05, 0.27]}
            color="#b3afa3"
          />
        </group>
      ))}
      <Effects />
    </>
  );
}
function Effects() {
  const hits = useGame((s) => s.frame?.hits),
    solo = useGame((s) => !!s.room?.rules.solo),
    g = useRef<Group>(null!);
  const bursts = useRef<{ hit: Hit; t: number }[]>([]);
  useEffect(() => {
    const visible = solo
      ? (hits || [])
          .filter((h) => h.kind === "attack" || (h.self && h.amount >= 6))
          .sort(
            (a, b) =>
              Number(!!b.effect) - Number(!!a.effect) || b.amount - a.amount,
          )
          .slice(0, 2)
      : hits || [];
    for (const hit of visible)
      bursts.current.push({ hit, t: performance.now() });
  }, [hits, solo]);
  useFrame(({ camera }) => {
    const now = performance.now();
    const life = solo ? 570 : 740;
    bursts.current = bursts.current
      .filter((b) => now - b.t < life)
      .slice(solo ? -2 : -4);
    g.current.children.forEach((group, i) => {
      const b = bursts.current[i];
      group.visible = !!b;
      const label = document.getElementById("hit" + i);
      if (!label) return;
      if (!b) {
        label.innerText = "";
        return;
      }
      const t = (now - b.t) / life;
      group.position.fromArray(b.hit.p);
      group.children.forEach((p, j) => {
        const color = b.hit.super !== undefined ? (roster[b.hit.super]?.color ?? lime) : lime;
        if (p instanceof Mesh && p.material instanceof MeshBasicMaterial)
          p.material.color.set(j%2?color:"white");
        p.position.set(
          Math.sin(j * 4) * t,
          2 * t - 2 * t * t,
          Math.cos(j * 4) * t,
        );
        p.scale.setScalar(
          (b.hit.super !== undefined ? 0.23 : solo && b.hit.kind === "attack" ? 0.125 : 0.09) * (1 - t),
        );
      });
      const point = group.position
        .clone()
        .add(new Vector3(0, t + 0.4, 0))
        .project(camera);
      label.style.left = (point.x + 1) * 50 + "%";
      label.style.top = (1 - point.y) * 50 + "%";
      label.innerText =
        (b.hit.effect ||
          (b.hit.self ? "SELF" : b.hit.zone?.toUpperCase() || "")) +
        (b.hit.amount ? " −" + b.hit.amount : "");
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
  kit,
  ids = [0, 1],
}: {
  play: boolean;
  kit?: Weapon[];
  ids?: number[];
}) {
  const quality = localStorage.quality;
  return (
    <Canvas
      shadows={quality !== "Low"}
      dpr={
        quality === "Low"
          ? 0.75
          : quality === "Medium"
            ? 1
            : quality === "High"
              ? [1, 2]
              : [1, 1.5]
      }
      camera={{ position: [0, 0.35, 5], fov: 44, far: 120 }}
    >
      <hemisphereLight intensity={1.25} groundColor="#68625b" color="#dce7fa" />
      <directionalLight
        castShadow
        position={[4, 9, 5]}
        intensity={2.3}
        shadow-mapSize={quality === "Medium" ? [512, 512] : [1024, 1024]}
        shadow-normalBias={0.028}
        shadow-bias={-0.00015}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={13}
        shadow-camera-bottom={-13}
      />
      <directionalLight
        position={[-4, 3, -4]}
        intensity={0.8}
        color="#99ccff"
      />
      <directionalLight
        position={[2, 2, -5]}
        intensity={0.55}
        color="#ffe3bc"
      />
      {play ? <World /> : <Hero ids={ids} kit={kit} />}
    </Canvas>
  );
}
