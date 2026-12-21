import { useEffect, useRef, useState } from "react";
import { StaticCanvas } from "fabric";
import { loadDesign, syncDetails, WIDTH, HEIGHT } from "../lib/design";

// Read-only rendering for both studio designs and older Fabric saves.
export default function SavedDesign({ details }) {
  const container = useRef(null);
  const [error, setError] = useState(false);
  const state = details.canvasState;
  const display = useRef(null);
  const latest = useRef(details);
  useEffect(() => {
    latest.current = details;
    if (display.current && state.design) syncDetails(display.current, details);
  }, [details, state]);

  useEffect(() => {
    const element = document.createElement("canvas");
    setError(false);
    const canvas = new StaticCanvas(element, { width: WIDTH, height: state.design ? HEIGHT : 650 });
    let stopped = false;
    loadDesign(canvas, state, latest.current)
      .then(() => {
        if (stopped) return;
        if (state.design) syncDetails(canvas, latest.current);
        canvas.renderAll();
        container.current.replaceChildren(element);
        display.current = canvas;
      })
      .catch(() => {
        if (!stopped) setError(true);
      });
    return () => {
      stopped = true;
      display.current = null;
      canvas.dispose();
    };
  }, [state]);
  return (
    <div ref={container} className="saved-design" role="img" aria-label={details.title}>
      {error && "Couldn’t load the design."}
    </div>
  );
}
