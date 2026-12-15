export function hits(projectile, target, halfWidth, halfHeight) {
  const { x, y, previousX = x, previousY } = projectile;
  const vertical = crossingInterval(previousY, y, target.y, halfHeight);
  if (!vertical) return false;

  const horizontal = crossingInterval(previousX, x, target.x, halfWidth + 3);
  if (!horizontal) return false;

  // The shot hits only when both axes are inside the target at the same time.
  const enter = Math.max(vertical[0], horizontal[0]);
  return enter <= Math.min(vertical[1], horizontal[1]);
}

function crossingInterval(start, end, center, halfSize) {
  const delta = end - start;
  if (delta === 0) return Math.abs(start - center) <= halfSize ? [0, 1] : null;

  const near = (center - halfSize - start) / delta;
  const far = (center + halfSize - start) / delta;
  const enter = Math.max(0, Math.min(near, far));
  const exit = Math.min(1, Math.max(near, far));
  return enter <= exit ? [enter, exit] : null;
}
