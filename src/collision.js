export function hits(projectile, target, halfWidth, halfHeight) {
  return Math.abs(projectile.x - target.x) <= halfWidth + 3
    && Math.min(projectile.y, projectile.previousY) <= target.y + halfHeight
    && Math.max(projectile.y, projectile.previousY) >= target.y - halfHeight;
}
