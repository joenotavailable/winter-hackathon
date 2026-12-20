// Horizontal motion follows the photo, so a positive offset always means right.
export function dragDistance(points) {
  if (!points.length || points.length > 2) return 0;
  const dx = points.reduce((sum, p) => sum + p.dx, 0) / points.length;
  // Both fingers must travel together. Ignore a pinch, a resting finger and vertical scroll.
  const aligned = points.every(
    (p) => p.dx * dx > 0 && Math.abs(p.dx) > Math.abs(p.dy) * 1.2 && Math.abs(p.dx) >= Math.abs(dx) * 0.55,
  );
  return aligned ? dx : 0;
}

export function swipeThreshold(width) {
  return Math.min(72, width * 0.18);
}

// Wheel events have no finger-up signal. Detect the next push even when
// the previous swipe's momentum keeps producing events between gestures.
export const wheelIdleMs = 90;

export function wheelGesture() {
  let x = 0,
    y = 0,
    lastAt = -Infinity;
  let committed = false,
    ignored = false,
    peak = 0,
    trough = Infinity;
  function restart() {
    x = y = peak = 0;
    trough = Infinity;
    committed = ignored = false;
  }
  return (event, width) => {
    const now = event.timeStamp ?? performance.now();
    if (now - lastAt >= wheelIdleMs) restart();
    lastAt = now;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) ignored = true;
    if (ignored) return null;

    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1;
    const dx = -event.deltaX * unit;
    const dy = Math.abs(event.deltaY) * unit;
    const speed = Math.abs(dx);
    if (committed) {
      // A single flick often accelerates *after* crossing the threshold.
      // Only re-arm on reversal or renewed force after a clear slowdown.
      if (speed <= dy) return null;
      const reversed = dx * x < 0 && speed >= 2;
      const renewed = trough <= peak * 0.6 && speed >= Math.max(trough + 2, trough * 1.6);
      if (!reversed && !renewed) {
        if (speed > peak) peak = trough = speed;
        else trough = Math.min(trough, speed);
        return null;
      }
      restart();
    }
    x += dx;
    y += dy;
    peak = Math.max(peak, speed);
    if (y > 10 && y > Math.abs(x) * 1.2) ignored = true;
    if (ignored || !x || Math.abs(x) < y * 1.2) return null;
    committed = Math.abs(x) >= swipeThreshold(width);
    if (committed) trough = speed;
    return { offset: x, commit: committed };
  };
}
