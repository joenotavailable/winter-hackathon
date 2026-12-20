import { useLayoutEffect, useRef, useState } from "react";
import { dragDistance, swipeThreshold, wheelGesture, wheelIdleMs } from "../lib/swipe";

// Shared by the pick deck and full-size viewer. Callers decide what right means.
export function usePhotoSwipe(onSwipe, enabled = true) {
  const ref = useRef(null);
  const [offset, setOffset] = useState(0);
  const callback = useRef(onSwipe);
  const fingers = useRef(new Map());
  function reset() {
    fingers.current.clear();
    setOffset(0);
  }
  useLayoutEffect(() => {
    callback.current = onSwipe;
  });
  useLayoutEffect(() => {
    const zone = ref.current;
    if (!enabled || !zone) return;
    const dialog = zone.closest("dialog");
    const wheel = wheelGesture();
    let idle;
    function scroll(event) {
      if (fingers.current.size) return;
      if (
        Math.abs(event.deltaX) > Math.abs(event.deltaY) &&
        !event.ctrlKey &&
        !event.metaKey &&
        event.cancelable
      )
        event.preventDefault();
      const gesture = wheel(event, zone.clientWidth);
      if (!gesture) return;
      clearTimeout(idle);
      if (gesture.commit) {
        setOffset(0);
        callback.current(gesture.offset);
      } else {
        setOffset(gesture.offset);
        // Only a partial drag needs a delayed visual reset.
        idle = setTimeout(() => {
          if (!fingers.current.size) setOffset(0);
        }, wheelIdleMs);
      }
    }
    dialog.addEventListener("wheel", scroll, { passive: false });
    return () => {
      dialog.removeEventListener("wheel", scroll);
      clearTimeout(idle);
    };
  }, [enabled]);
  function distance(event) {
    const point = fingers.current.get(event.pointerId);
    point.dx = event.clientX - point.x;
    point.dy = event.clientY - point.y;
    return dragDistance([...fingers.current.values()]);
  }
  const handlers = {
    ref,
    onPointerDown(event) {
      if (event.button !== 0 || (!event.isPrimary && !fingers.current.size)) return;
      if (fingers.current.size >= 2) {
        reset();
        return;
      }
      fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY, dx: 0, dy: 0 });
      // Touch already has implicit capture. Leave it on the image so
      // Safari can show the native photo menu on a stationary hold.
      if (event.pointerType !== "touch") event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event) {
      if (fingers.current.has(event.pointerId)) setOffset(distance(event));
    },
    onPointerUp(event) {
      if (!fingers.current.has(event.pointerId)) return;
      const dx = distance(event);
      reset(); // First lift finishes the entire gesture, including two-finger swipes.
      if (Math.abs(dx) >= swipeThreshold(event.currentTarget.clientWidth)) callback.current(dx);
    },
    onPointerCancel: reset,
    onLostPointerCapture(event) {
      if (fingers.current.has(event.pointerId)) reset();
    },
  };
  return { offset, reset, handlers };
}
