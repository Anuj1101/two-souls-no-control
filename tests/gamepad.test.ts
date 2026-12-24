import { test } from "node:test";
import assert from "node:assert/strict";
import {
  axis,
  standardPads,
  controllerCommands,
  mergeController,
  type PadState,
} from "../client/src/gamepad";
import { blank } from "../shared/model";
function pad(
  index: number,
  pressed: number[] = [],
  axes: number[] = [0, 0, 0, 0],
): PadState {
  return {
    index,
    connected: true,
    mapping: "standard",
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: pressed.includes(i),
      value: pressed.includes(i) ? 1 : 0,
    })),
  };
}
test("controller deadzone and mapping preserve independent local souls", () => {
  assert.equal(axis(0.12), 0);
  assert.equal(axis(1), 1);
  assert.equal(axis(-1), -1);
  const [a, b] = controllerCommands(
    standardPads([pad(1, [1], [0, -1, 0, 0]), pad(0, [0], [1, 0, 0, 0])]),
    true,
    false,
  );
  assert.equal(a.punch, true);
  assert.equal(a.kick, false);
  assert.equal(a.x, 1);
  assert.equal(b?.kick, true);
  assert.equal(b?.z, -1);
  assert.equal(b?.punch, false);
});
test("solo split attacks and neutral controller keeps keyboard unchanged", () => {
  const [a, b] = controllerCommands(
    [pad(0, [0, 2, 6, 7, 12], [0, 0, 1, -1])],
    true,
    true,
  );
  assert.equal(a.punch, true);
  assert.equal(b?.punch, true);
  assert.equal(b?.heavy, true);
  assert.equal(a.finish, true);
  assert.equal(b?.finish, true);
  assert.equal(a.lift, 1);
  const original = { ...blank(), punch: true, x: 0.7 };
  mergeController(original, controllerCommands([], false, false)[0]);
  assert.equal(original.punch, true);
  assert.equal(original.x, 0.7);
  assert.equal(
    standardPads([
      { ...pad(0), connected: false },
      { ...pad(1), mapping: "" },
    ]).length,
    0,
  );
});
