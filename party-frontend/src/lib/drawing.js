import { Ellipse, Line, Path, PencilBrush, Polygon, Polyline, Rect, Triangle } from "fabric";

export const defaults = {
  stroke: "#191816",
  fill: "#ffbcca",
  strokeWidth: 5,
  strokeDashArray: null,
  opacity: 1,
};
export const isStroke = (name) => ["Pen", "Line", "Arrow"].includes(name);

function polygon(count, width, height, inset = 1) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count;
    const r = i % 2 ? inset : 1;
    return { x: (r * width * Math.sin(a)) / 2, y: (-r * height * Math.cos(a)) / 2 };
  });
}

// Build standard Fabric objects so saved drawings work in the read-only invite too.
export function makeDrawing(tool, start, end, style, constrain = false) {
  let dx = end.x - start.x,
    dy = end.y - start.y;
  const line = isStroke(tool);
  if (Math.hypot(dx, dy) < 5) {
    // A tap inserts a usable object even on small touch screens.
    start = { x: start.x - 78, y: start.y - (line ? 0 : 66) };
    dx = 156;
    dy = line ? 0 : 132;
    if (!line && tool !== "Rectangle") {
      dx = 132;
      start.x += 12;
    }
  }
  const props = {
    ...style,
    drawingTool: tool,
    originX: "center",
    originY: "center",
    strokeLineCap: "round",
    strokeLineJoin: "round",
    strokeUniform: true,
  };
  if (line) {
    const length = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const direction = constrain ? (Math.round(angle / (Math.PI / 4)) * Math.PI) / 4 : angle;
    Object.assign(props, {
      fill: null,
      left: start.x + (length * Math.cos(direction)) / 2,
      top: start.y + (length * Math.sin(direction)) / 2,
      angle: (direction * 180) / Math.PI,
    });
    if (tool === "Line") return new Line([0, 0, length, 0], props);
    const size = Math.min(length * 0.38, 16 + style.strokeWidth * 1.6);
    const tip = { x: length, y: 0 };
    return new Polyline(
      [{ x: 0, y: 0 }, tip, { x: length - size, y: -size * 0.65 }, tip, { x: length - size, y: size * 0.65 }],
      { ...props, strokeDashArray: null },
    );
  }
  if (constrain) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = dx < 0 ? -side : side;
    dy = dy < 0 ? -side : side;
  }
  const width = Math.max(5, Math.abs(dx)),
    height = Math.max(5, Math.abs(dy));
  Object.assign(props, { left: start.x + dx / 2, top: start.y + dy / 2 });
  switch (tool) {
    case "Rectangle":
      return new Rect({ ...props, width, height });
    case "Rounded rectangle": {
      const radius = Math.min(width, height) * 0.22;
      return new Rect({ ...props, width, height, rx: radius, ry: radius });
    }
    case "Circle":
      return new Ellipse({ ...props, rx: width / 2, ry: height / 2 });
    case "Triangle":
      return new Triangle({ ...props, width, height });
    case "Diamond":
      return new Polygon(polygon(4, width, height), props);
    case "Hexagon":
      return new Polygon(polygon(6, width / 0.866, height), props);
    case "Star":
      return new Polygon(polygon(10, width / 0.951, height / 0.905, 0.48), props);
    case "Heart": {
      const heart = new Path("M50 96 C-46 36 19 -30 50 17 C81 -30 146 36 50 96 Z", props);
      heart.set({ scaleX: width / heart.width, scaleY: height / heart.height });
      return heart;
    }
  }
}

export function enableDrawing(canvas, tool, style, commit) {
  canvas.discardActiveObject();
  canvas.skipTargetFind = true;
  canvas.defaultCursor = "crosshair";
  canvas.setCursor("crosshair");
  canvas.requestRenderAll();
  const off = [];
  let start, draft;
  if (tool === "Eraser") {
    let erasing = false,
      changed = false;
    function erase({ viewportPoint: point }) {
      if (!erasing) return;
      // Only user drawings are erasable. Save one history step per gesture.
      const hit = canvas
        .getObjects()
        .reverse()
        .find((o) => o.drawingTool && !canvas.isTargetTransparent(o, point.x, point.y));
      if (hit) {
        canvas.remove(hit);
        changed = true;
      }
    }
    off.push(
      canvas.on("mouse:down", (event) => {
        erasing = true;
        erase(event);
      }),
    );
    off.push(canvas.on("mouse:move", erase));
    off.push(
      canvas.on("mouse:up", () => {
        erasing = false;
        if (changed) commit();
        changed = false;
      }),
    );
  } else if (tool === "Pen") {
    const brush = new PencilBrush(canvas);
    Object.assign(brush, {
      color: style.stroke,
      width: style.strokeWidth,
      strokeDashArray: style.strokeDashArray,
      decimate: 2,
    });
    canvas.freeDrawingBrush = brush;
    canvas.isDrawingMode = true;
    off.push(
      canvas.on("path:created", ({ path }) => {
        path.set({ drawingTool: tool, opacity: style.opacity, strokeUniform: true });
        commit(path);
      }),
    );
  } else {
    off.push(
      canvas.on("mouse:down", ({ scenePoint }) => {
        start = scenePoint;
      }),
    );
    off.push(
      canvas.on("mouse:move", ({ scenePoint, e }) => {
        if (!start) return;
        if (draft) canvas.remove(draft);
        draft = makeDrawing(tool, start, scenePoint, style, e.shiftKey);
        canvas.add(draft);
      }),
    );
    off.push(
      canvas.on("mouse:up", ({ scenePoint, e }) => {
        if (!start) return;
        if (draft) canvas.remove(draft);
        const item = makeDrawing(tool, start, scenePoint, style, e.shiftKey);
        draft = null;
        start = null;
        canvas.add(item);
        canvas.setActiveObject(item);
        commit(item);
      }),
    );
  }
  return () => {
    off.forEach((unsubscribe) => unsubscribe());
    if (draft) canvas.remove(draft);
    canvas.isDrawingMode = false;
    canvas.skipTargetFind = false;
    canvas.defaultCursor = "default";
    canvas.setCursor("default");
  };
}
