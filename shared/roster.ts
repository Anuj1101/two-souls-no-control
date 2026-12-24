import type { Room } from "./model.ts";
export const roster = [
  { name: "Volt", color: "#ffdb3d", trim: "#322663", style: "fin" },
  { name: "Lynx", color: "#f775ba", trim: "#452169", style: "ears" },
  { name: "Atlas", color: "#52e2bf", trim: "#0d4254", style: "visor" },
  { name: "Brim", color: "#ff743c", trim: "#521c30", style: "horn" },
  { name: "Orbit", color: "#b194ff", trim: "#352672", style: "antenna" },
  { name: "Frost", color: "#b9edff", trim: "#14548d", style: "crown" },
];
export function validPick(id: unknown): id is number {
  return (
    typeof id === "number" &&
    Number.isInteger(id) &&
    id >= 0 &&
    id < roster.length
  );
}
export function pair(room: Room, team: number) {
  if (room.rules.solo && team === 0) {
    const id = validPick(room.picks?.[0]) ? room.picks[0] : 0;
    return [id, id];
  }
  if (team === 1 && room.mode === "Vs CPU") {
    const id = [2, 3, 5][room.rules.difficulty];
    return [id, id];
  }
  if (team > 0 && room.mode !== "Duo vs Duo") {
    const level = room.mode === "Boss" ? 10 : room.rules.level;
    if (level === 9) return pair(room, 0);
    const id = [0, 0, 3, 1, 4, 2, 5, 3, team === 1 ? 1 : 4, 0, 5][level];
    return [id, id];
  }
  return pairForSeats(room, team);
}
function pairForSeats(room: Room, team: number) {
  return [0, 1].map((i) => room.picks?.[team * 2 + i] ?? team * 2 + i);
}
