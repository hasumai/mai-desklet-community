const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => value * value * (3 - 2 * value);

// Work in logical pixels. The two round-ended remnants keep their attachment
// points when the narrowest section falls below the contour sampling pitch.
export function fusionBridge(root, cheek, rootY, cheekY, size, bond, bodyArea) {
 const span = cheek - root;
 const length = Math.hypot(span, cheekY - rootY);
 if (bond <= 0 || length < 1) return null;
 const radius = Math.min(size * .14, 7) / Math.sqrt(1 + length / size);
 const waist = radius * .62 * bond;
 const cutoff = 1.05;
 const remaining = smooth(clamp(waist / cutoff));
 const waistVisible = waist >= cutoff ? waist : cutoff * remaining;
 const joinRadius = radius * bond;
 const estimatedArea = length * (waistVisible + joinRadius) * remaining;
 const take = Math.min(.28, 1.16 * estimatedArea / Math.max(1, bodyArea));
 const halfGap = (1 - remaining) * .5;
 const bow = Math.min(length * .11, 3.5) * bond;
 const normalX = span / length, normalY = (cheekY - rootY) / length;
 const top = Math.min(rootY, cheekY) - joinRadius - 5;
 const bottom = Math.max(rootY, cheekY) + bow + joinRadius + 5;
 function distance(x, y) {
  if (y < top || y > bottom) return Infinity;
  const projection = ((x - root) * normalX + (y - rootY) * normalY) / length;
  const u = projection < .5 ? Math.min(clamp(projection), .5 - halfGap)
                            : Math.max(clamp(projection), .5 + halfGap);
  const shoulders = (2 * u - 1) ** 2;
  const cx = root + span * u;
  const cy = rootY + (cheekY - rootY) * u + bow * (1 - shoulders);
  const thickness = waistVisible + (joinRadius - waistVisible) * shoulders;
  return Math.hypot(x - cx, y - cy) - thickness;
 }
 return {distance, take, waist, halfGap};
}
