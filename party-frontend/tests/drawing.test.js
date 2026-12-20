import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { util } from "fabric";
import { defaults, makeDrawing } from "../src/lib/drawing.js";

test("the sticker catalog has local, distinct SVGs", () => {
  const catalog = JSON.parse(readFileSync(new URL("../src/templates/collection.json", import.meta.url)));
  const ids = Object.values(catalog).flat();
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    const file = readFileSync(new URL("../public/stickers/" + id + ".svg", import.meta.url), "utf8");
    assert.match(file, /^<svg .*viewBox="0 0 32 32"/);
  }
});

test("all shapes can be drawn from bottom right to top left and reloaded as editable objects", async () => {
  for (const name of [
    "Rectangle",
    "Rounded rectangle",
    "Circle",
    "Triangle",
    "Star",
    "Hexagon",
    "Heart",
    "Diamond",
    "Line",
    "Arrow",
  ]) {
    const shape = makeDrawing(name, { x: 220, y: 310 }, { x: 60, y: 90 }, defaults);
    const [restored] = await util.enlivenObjects([shape.toObject(["drawingTool"])]);
    assert.equal(restored.drawingTool, name);
    assert.equal(restored.left, 140);
    assert.equal(restored.top, 200);
    assert.equal(restored.stroke, defaults.stroke);
    assert.equal(restored.type, shape.type);
    assert.ok(Math.abs(restored.angle - shape.angle) < 0.001);
  }
});

test("Shift constrains shapes and snaps lines, and a tap creates a visible object", () => {
  const start = { x: 100, y: 100 },
    end = { x: 150, y: 180 };
  const square = makeDrawing("Rectangle", start, end, defaults, true);
  assert.equal(square.height, square.width);
  const line = makeDrawing("Line", start, end, defaults, true);
  assert.equal(line.angle, 45);
  const circle = makeDrawing("Circle", start, start, defaults);
  assert.equal(circle.width, circle.height);
  assert.ok(circle.width > 0);
  assert.equal(circle.left, 100);
  assert.equal(circle.top, 100);
});
