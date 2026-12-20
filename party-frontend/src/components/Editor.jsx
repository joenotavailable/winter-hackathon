import { useEffect, useRef, useState } from "react";
import { StaticCanvas } from "fabric";
import { loadDesign, WIDTH, HEIGHT } from "../lib/design";

// Read-only rendering for both studio designs and older Fabric saves.
export default function SavedDesign({ details }) {
  const container = useRef(null);
  const [error, setError] = useState(false);
  const state = details.canvasState;
  useEffect(() => {
    const element = document.createElement("canvas");
    container.current.replaceChildren(element);
    const canvas = new StaticCanvas(element, { width: WIDTH, height: state.design ? HEIGHT : 650 });
    let stopped = false;
    loadDesign(canvas, state, details).catch(() => {
      if (!stopped) setError(true);
    });
    return () => {
      stopped = true;
      canvas.dispose();
    };
  }, [state, details]);
  return (
    <div ref={container} className="saved-design" role="img" aria-label={details.title}>
      {error && "Couldn’t load the design."}
    </div>
  );
}
