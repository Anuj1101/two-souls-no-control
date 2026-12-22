import { memo, useMemo } from "react";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Color,
  Vector3,
  Euler,
  SphereGeometry,
  ConeGeometry,
  MeshStandardMaterial,
  DoubleSide,
} from "three";
import { roster } from "../../shared/roster";
const carbon = "#171d29",
  rubber = "#090f1b",
  alloy = "#657487",
  silver = "#dce5f1",
  cloth = "#343d51";
const material = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.42,
  metalness: 0.23,
  side: DoubleSide,
});
const sphere = new SphereGeometry(1, 18, 12);
const tip = new ConeGeometry(1, 1, 10);
type Ring = [number, number, number, number?, number?];
// Cross sections run from the bottom to the top, with independent depth and center offsets.
function sculpt(
  name: string,
  s: number,
  left: number,
  right: number,
  team: number,
) {
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const id = s === 1 ? right : left;
  const { color, trim } = roster[id];
  const stripe = s < 0 ? "#207cff" : "#fb2842";
  const light = team ? "#ffad27" : "#caff42";
  const palette = new Map<string, Color>();
  function vertex(v: Vector3, paint: string) {
    vertices.push(v.x, v.y, v.z);
    let c = palette.get(paint);
    if (!c) {
      c = new Color(paint);
      palette.set(paint, c);
    }
    colors.push(c.r, c.g, c.b);
  }
  // Bake the layers for each articulated segment into a single draw call.
  function oval(
    paint: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    rx = 0,
    ry = 0,
    geo: BufferGeometry = sphere,
  ) {
    const base = vertices.length / 3,
      points = geo.attributes.position,
      rot = new Euler(rx, ry, rz);
    const v = new Vector3();
    for (let i = 0; i < points.count; i++) {
      v.set(
        points.getX(i) * w,
        points.getY(i) * h,
        points.getZ(i) * d,
      ).applyEuler(rot);
      v.x += x;
      v.y += y;
      v.z += z;
      vertex(v, paint);
    }
    for (const n of geo.index!.array) indices.push(n + base);
  }
  function shell(
    paint: string,
    rings: Ring[],
    start = -Math.PI,
    end = Math.PI,
  ) {
    const N = 32,
      base = vertices.length / 3;
    rings.forEach(([y, w, d, z = 0, x = 0], j) => {
      for (let i = 0; i <= N; i++) {
        const a = start + ((end - start) * i) / N;
        vertex(new Vector3(x + w * Math.sin(a), y, z - d * Math.cos(a)), paint);
        if (i && j) {
          const k = base + j * (N + 1) + i;
          indices.push(k - N - 2, k - 1, k, k - N - 2, k, k - N - 1);
        }
      }
    });
  }
  if (name === "head") {
    shell(rubber, [
      [-0.26, 0.105, 0.098],
      [-0.15, 0.09, 0.093],
      [-0.04, 0.105, 0.11],
    ]);
    shell(carbon, [
      [-0.167, 0.034, 0.056, -0.046],
      [-0.14, 0.093, 0.105, -0.026],
      [-0.055, 0.133, 0.144],
      [0.036, 0.145, 0.166],
      [0.105, 0.125, 0.14],
      [0.144, 0.09, 0.095],
      [0.165, 0.002, 0.002],
    ]);
    for (const side of [-1, 1]) {
      const c = roster[side < 0 ? left : right],
        x = side;
      const half = (paint: string, r: Ring[], span = Math.PI) =>
        shell(paint, r, x < 0 ? -span : 0, x < 0 ? 0 : span);
      half(c.color, [
        [0.035, 0.149, 0.179],
        [0.077, 0.15, 0.166],
        [0.129, 0.127, 0.137],
        [0.161, 0.081, 0.088],
        [0.176, 0.001, 0.001],
      ]);
      half(
        rubber,
        [
          [-0.043, 0.144, 0.171],
          [0.015, 0.153, 0.183],
          [0.051, 0.151, 0.183],
        ],
        1.52,
      );
      half(
        c.trim,
        [
          [-0.136, 0.085, 0.128, -0.026],
          [-0.092, 0.124, 0.15, -0.008],
          [-0.05, 0.145, 0.173],
        ],
        1.32,
      );
      oval(
        c.color,
        x * 0.114,
        -0.073,
        -0.089,
        0.031,
        0.082,
        0.064,
        -x * 0.48,
        0.24,
      );
      oval(carbon, x * 0.143, -0.012, 0.012, 0.03, 0.072, 0.067);
      oval(c.color, x * 0.166, -0.012, 0.012, 0.014, 0.048, 0.046);
      oval(alloy, x * 0.178, -0.012, 0.012, 0.007, 0.023, 0.024);
      oval(
        "#6eefff",
        x * 0.061,
        0.002,
        -0.168,
        0.054,
        0.009,
        0.009,
        x * 0.2,
        0,
        -x * 0.4,
      );
      oval(
        silver,
        x * 0.047,
        0.006,
        -0.176,
        0.03,
        0.003,
        0.004,
        x * 0.2,
        0,
        -x * 0.4,
      );
      for (let i = 0; i < 3; i++)
        oval(
          rubber,
          x * (0.022 + i * 0.015),
          -0.091,
          -0.157 + i * 0.004,
          0.005,
          0.027,
          0.008,
          -x * 0.23,
        );
      if (c.style === "fin")
        oval(
          c.trim,
          x * 0.057,
          0.141,
          0.035,
          0.018,
          0.087,
          0.145,
          -x * 0.19,
          0.45,
        );
      if (c.style === "ears")
        oval(
          c.color,
          x * 0.117,
          0.14,
          0.014,
          0.059,
          0.159,
          0.061,
          -x * 0.31,
          0.14,
          0,
          tip,
        );
      if (c.style === "horn") {
        oval(c.trim, x * 0.15, 0.091, 0.014, 0.047, 0.094, 0.049, -x * 0.89);
        oval(
          "#fde2b0",
          x * 0.223,
          0.176,
          0.014,
          0.041,
          0.16,
          0.042,
          -x * 0.49,
          0.1,
          0,
          tip,
        );
      }
      if (c.style === "visor")
        oval(c.trim, x * 0.175, 0.001, 0.008, 0.035, 0.096, 0.076);
      if (c.style === "antenna") {
        oval(alloy, x * 0.14, 0.14, 0.08, 0.008, 0.14, 0.009, -x * 0.2, 0.33);
        oval(c.color, x * 0.165, 0.269, 0.12, 0.021, 0.021, 0.021);
      }
      if (c.style === "crown")
        for (let i = 0; i < 3; i++)
          oval(
            c.color,
            x * (0.025 + i * 0.046),
            0.175,
            -0.044,
            0.03,
            0.156 - i * 0.022,
            0.042,
            -x * i * 0.2,
            0.28,
            0,
            tip,
          );
    }
    oval(alloy, 0, -0.139, -0.13, 0.059, 0.022, 0.029);
  }
  if (name === "torso") {
    shell(carbon, [
      [-0.36, 0.167, 0.118],
      [-0.24, 0.196, 0.139],
      [-0.12, 0.194, 0.139],
      [-0.01, 0.247, 0.171],
      [0.12, 0.303, 0.171],
      [0.207, 0.34, 0.143],
      [0.25, 0.262, 0.111],
      [0.31, 0.105, 0.098],
      [0.33, 0.06, 0.058],
    ]);
    oval(rubber, 0, 0.291, 0, 0.16, 0.069, 0.131);
    for (const side of [-1, 1]) {
      const x = side,
        c = roster[side < 0 ? left : right];
      oval(cloth, x * 0.278, 0.199, 0.005, 0.192, 0.103, 0.122, -x * 0.14);
      oval(c.trim, x * 0.199, 0.061, 0.078, 0.138, 0.205, 0.092, -x * 0.29);
      // Chest armor follows the rib cage, narrowing under each arm.
      for (const z of [-1, 1]) {
        shell(c.color, [
          [-0.01, 0.02, 0.015, z * 0.159, x * 0.098],
          [0.015, 0.098, 0.035, z * 0.145, x * 0.125],
          [0.075, 0.141, 0.05, z * 0.133, x * 0.157],
          [0.174, 0.137, 0.046, z * 0.125, x * 0.164],
          [0.216, 0.104, 0.035, z * 0.123, x * 0.153],
          [0.246, 0.042, 0.019, z * 0.105, x * 0.103],
          [0.248, 0.001, 0.001, z * 0.105, x * 0.103],
        ]);
        for (let i = 0; i < 3; i++)
          oval(
            c.trim,
            x * (0.195 + 0.021 * i),
            0.115 + i * 0.006,
            z * (0.182 - 0.004 * i),
            0.006,
            0.036,
            0.004,
            -x * 0.37,
          );
      }
      oval(c.trim, x * 0.154, 0.229, -0.112, 0.125, 0.03, 0.044, -x * 0.18);
      for (let j = 0; j < 3; j++) {
        oval(
          cloth,
          x * 0.082,
          -0.044 - j * 0.077,
          -0.126,
          0.087 - j * 0.008,
          0.053,
          0.046,
          -x * 0.12,
        );
        oval(
          alloy,
          x * 0.157,
          -0.057 - j * 0.072,
          0.094,
          0.068,
          0.025,
          0.043,
          x * 0.38,
        );
      }
      oval(rubber, x * 0.299, 0.203, 0, 0.097, 0.119, 0.11);
      oval(c.color, x * 0.343, 0.217, 0, 0.085, 0.097, 0.125);
    }
    for (const sign of [-1, 1]) {
      oval(rubber, 0, 0.102, sign * 0.18, 0.056, 0.116, 0.032);
      for (let i = 0; i < 3; i++)
        oval(light, 0, 0.143 - i * 0.041, sign * 0.212, 0.03, 0.009, 0.008);
    }
  }
  if (name === "hips") {
    oval(carbon, 0, -0.02, 0, 0.247, 0.161, 0.16);
    shell(rubber, [
      [0.033, 0.217, 0.157],
      [0.049, 0.228, 0.163],
      [0.116, 0.221, 0.157],
      [0.131, 0.197, 0.14],
    ]);
    oval(alloy, 0, 0.074, -0.16, 0.079, 0.047, 0.019);
    for (const x of [-1, 1])
      oval(cloth, x * 0.123, -0.062, 0.061, 0.137, 0.134, 0.111);
  }
  if (name === "arm") {
    shell(carbon, [
      [-0.25, 0.052, 0.058],
      [-0.183, 0.082, 0.082],
      [-0.07, 0.1, 0.101],
      [0.06, 0.119, 0.108],
      [0.19, 0.121, 0.13],
      [0.23, 0.081, 0.09],
    ]);
    oval(trim, 0, -0.002, -0.048, 0.097, 0.142, 0.081);
    oval(cloth, 0, 0.01, 0.066, 0.092, 0.154, 0.07);
    oval(color, 0, 0.164, 0, 0.143, 0.147, 0.15);
    oval(stripe, s * 0.099, 0.168, 0.002, 0.058, 0.113, 0.127);
    shell(rubber, [
      [0.052, 0.13, 0.136],
      [0.085, 0.14, 0.143],
    ]);
    oval(rubber, 0, -0.19, 0, 0.089, 0.09, 0.093);
  }
  if (name === "elbow") {
    shell(trim, [
      [-0.198, 0.06, 0.061],
      [-0.126, 0.078, 0.08],
      [0.048, 0.11, 0.106],
      [0.117, 0.105, 0.103],
      [0.174, 0.078, 0.08],
    ]);
    oval(carbon, 0, 0.147, 0.053, 0.098, 0.11, 0.059);
    oval(color, s * 0.046, 0.028, 0.019, 0.079, 0.131, 0.086, -s * 0.13);
    shell(stripe, [
      [-0.144, 0.085, 0.087],
      [-0.087, 0.094, 0.096],
    ]);
    shell(rubber, [
      [-0.178, 0.08, 0.081],
      [-0.145, 0.087, 0.088],
    ]);
  }
  if (name === "hand") {
    oval(rubber, 0, 0.014, 0, 0.098, 0.128, 0.093);
    oval(stripe, s * 0.041, -0.006, 0.003, 0.083, 0.101, 0.098);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.046;
      oval(carbon, -s * 0.02, -0.057, z, 0.077, 0.052, 0.027);
      oval(alloy, s * 0.053, -0.063, z, 0.038, 0.031, 0.022);
    }
    oval(trim, -s * 0.061, 0.016, -0.071, 0.046, 0.076, 0.043, s * 0.43);
  }
  if (name === "thigh") {
    shell(cloth, [
      [-0.246, 0.074, 0.072],
      [-0.179, 0.093, 0.1],
      [-0.047, 0.115, 0.127],
      [0.114, 0.138, 0.146],
      [0.19, 0.119, 0.138],
      [0.238, 0.086, 0.085],
    ]);
    oval(trim, s * 0.033, 0.028, -0.047, 0.096, 0.191, 0.106, -s * 0.15);
    oval(color, s * 0.098, 0.031, 0.012, 0.049, 0.153, 0.103, -s * 0.12);
    shell(carbon, [
      [0.066, 0.145, 0.161],
      [0.109, 0.149, 0.163],
    ]);
    oval(rubber, 0, -0.207, 0, 0.097, 0.096, 0.099);
  }
  if (name === "shin") {
    shell(carbon, [
      [-0.268, 0.07, 0.074],
      [-0.116, 0.074, 0.081],
      [0.045, 0.099, 0.117, 0.016],
      [0.115, 0.102, 0.113, 0.013],
      [0.217, 0.084, 0.095],
    ]);
    oval(trim, 0, 0.047, 0.065, 0.089, 0.117, 0.074);
    oval(color, 0, 0.028, -0.062, 0.083, 0.188, 0.054, -s * 0.05);
    oval(alloy, 0, 0.19, -0.076, 0.094, 0.106, 0.063);
    oval(carbon, 0, 0.19, -0.105, 0.078, 0.086, 0.043);
    shell(stripe, [
      [-0.154, 0.08, 0.092],
      [-0.105, 0.082, 0.096],
    ]);
  }
  if (name === "foot") {
    shell(rubber, [
      [-0.079, 0.104, 0.193, -0.052],
      [-0.041, 0.108, 0.196, -0.051],
      [-0.016, 0.105, 0.19, -0.05],
    ]);
    oval(carbon, 0, 0.013, -0.044, 0.108, 0.087, 0.19);
    oval(trim, 0, 0.07, 0.009, 0.098, 0.102, 0.117);
    oval(stripe, 0, 0.012, -0.162, 0.103, 0.051, 0.088);
    for (let i = 0; i < 3; i++)
      oval(alloy, 0, 0.067 + i * 0.012, -0.131 + i * 0.028, 0.071, 0.009, 0.01);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
export const Anatomy = memo(function Anatomy({
  name,
  side,
  left,
  right,
  team,
}: {
  name: string;
  side: number;
  left: number;
  right: number;
  team: number;
}) {
  const geometry = useMemo(
    () => sculpt(name, side, left, right, team),
    [name, side, left, right, team],
  );
  return (
    <mesh geometry={geometry} material={material} castShadow receiveShadow />
  );
});
