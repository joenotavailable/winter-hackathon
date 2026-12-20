import {
  MousePointer2,
  Pencil,
  Slash,
  MoveUpRight,
  RectangleHorizontal,
  Circle,
  Triangle,
  Diamond,
  Hexagon,
  SquareRoundCorner,
  Star,
  Heart,
  Shapes,
  Eraser,
  Ban,
} from "lucide-react";
import { defaults, isStroke } from "../lib/drawing";

const brushes = { Select: MousePointer2, Pen: Pencil, Line: Slash, Arrow: MoveUpRight };
const shapes = {
  Rectangle: RectangleHorizontal,
  Circle,
  Triangle,
  Diamond,
  "Rounded rectangle": SquareRoundCorner,
  Hexagon,
  Star,
  Heart,
};
const swatches = [
  "#191816",
  "#ffffff",
  "#ee394b",
  "#ff8b31",
  "#ffcc32",
  "#11765e",
  "#4595f6",
  "#9561de",
  "#ffbcca",
];

export function DrawingTools({ tool, activate, disabled }) {
  return (
    <div className="drawing-tools">
      {Object.entries({ ...brushes, Shapes, Eraser }).map(([name, Icon]) => (
        <button
          key={name}
          aria-label={name}
          title={name}
          disabled={disabled}
          aria-pressed={name === "Shapes" ? Object.hasOwn(shapes, tool) : tool === name}
          onClick={() => activate(name === "Shapes" ? "Rectangle" : name)}
        >
          <Icon />
          <span>{name}</span>
        </button>
      ))}
    </div>
  );
}

function Colors({ label, value, onChange, allowNone }) {
  return (
    <div className="ink">
      <span className="label">{label}</span>
      <div>
        {allowNone && (
          <button aria-label="No fill" title="No fill" aria-pressed={!value} onClick={() => onChange(null)}>
            <Ban />
          </button>
        )}
        {swatches.map((color) => (
          <button
            key={color}
            title={color}
            style={{ background: color }}
            aria-pressed={value === color}
            aria-label={label + " " + color}
            onClick={() => onChange(color)}
          />
        ))}
        <label className="custom-ink" title="Custom color">
          <input
            type="color"
            value={value || "#ffffff"}
            aria-label={"Custom " + label.toLowerCase()}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, suffix, onChange }) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output>
        {value}
        {suffix}
      </output>
    </label>
  );
}

export function DrawPanel({ tool, activate, selected, style, setStyle, change, busy }) {
  const kind = selected?.drawingTool || tool;
  const line = isStroke(kind);
  const value = selected?.drawingTool ? selected : style;
  function update(props) {
    if (selected?.drawingTool) change(props);
    setStyle((prev) => ({ ...prev, ...props }));
  }
  return (
    <div className="draw-panel">
      <h3>Shapes</h3>
      <div className="shape-list">
        {Object.entries(shapes).map(([name, Icon]) => (
          <button
            key={name}
            title={name}
            aria-label={name + " shape"}
            aria-pressed={tool === name}
            disabled={busy}
            onClick={() => activate(name)}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("shape", name)}
          >
            <Icon />
          </button>
        ))}
      </div>
      {kind === "Eraser" ? (
        <p className="eraser-copy">Erase whole strokes and shapes. Use Undo to bring them back.</p>
      ) : (
        <div className="draw-settings">
          <h3>
            {selected?.drawingTool
              ? "Edit " + kind.toLowerCase()
              : tool === "Select"
                ? "Drawing style"
                : kind}
          </h3>
          {!line && (
            <Colors
              label="Fill"
              value={value.fill}
              allowNone
              onChange={(fill) =>
                update({
                  fill,
                  ...(!fill && !value.strokeWidth ? { strokeWidth: defaults.strokeWidth } : {}),
                })
              }
            />
          )}
          <Colors
            label={line ? "Ink" : "Outline"}
            value={value.stroke}
            onChange={(stroke) => update({ stroke, strokeWidth: value.strokeWidth || defaults.strokeWidth })}
          />
          <Slider
            label="Width"
            value={value.strokeWidth}
            suffix=" px"
            min={line || !value.fill ? 1 : 0}
            max={32}
            onChange={(strokeWidth) => update({ strokeWidth })}
          />
          {kind !== "Arrow" && (
            <div className="line-style">
              {["Solid", "Dashed", "Dotted"].map((name, i) => (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  aria-pressed={
                    i === 0
                      ? !value.strokeDashArray
                      : i === 1
                        ? value.strokeDashArray?.[0] > 1
                        : value.strokeDashArray?.[0] === 1
                  }
                  onClick={() =>
                    update({
                      strokeDashArray: [
                        null,
                        [18, Math.max(14, value.strokeWidth * 1.7)],
                        [1, Math.max(10, value.strokeWidth * 1.7)],
                      ][i],
                    })
                  }
                >
                  <svg viewBox="0 0 54 10" aria-hidden="true">
                    <path
                      d="M4 5H50"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={[undefined, "8 5", "1 8"][i]}
                    />
                  </svg>
                </button>
              ))}
            </div>
          )}
          <Slider
            label="Opacity"
            value={Math.round(value.opacity * 100)}
            suffix="%"
            min={5}
            max={100}
            onChange={(opacity) => update({ opacity: opacity / 100 })}
          />
        </div>
      )}
    </div>
  );
}
