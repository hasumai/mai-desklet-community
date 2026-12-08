// The same undeformed material coordinates feed both wall constraints. Solving
// one face against the already-compressed other face makes corner shapes depend
// on the order of the axes.
const size = 64;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function polygonArea(points) {
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const here = points[i], next = points[(i + 1) % points.length];
    twice += here[0] * next[1] - here[1] * next[0];
  }
  return Math.abs(twice) / 2;
}

function solveNormal(points, axis, side, offset, adhesion) {
  const values = points.map(p => p[axis]);
  if (!side) {
    adhesion.clear();
    return {values, pressure: 0, push: 0, side: 0};
  }
  const limit = side > 0 ? size : 0;
  const clearance = Math.min(...values.map(v => (limit - v) * side));
  // Limit compression relative to body thickness as well as the viewport.
  const thickness = Math.max(...values) - Math.min(...values);
  const push = clamp(side * offset, 0, Math.max(0, clearance) + Math.min(11, thickness * .24));
  const pressure = Math.max(0, push - clearance);
  // Blend a flat seal into the free skin with matching slope at both ends.
  // A hard cut through a round body leaves two visible corners per wall.
  const shoulder = pressure * .52;

  for (let i = 0; i < values.length; i++) {
    const distance = (limit - values[i]) * side - push;
    const gap = distance >= shoulder ? distance : distance <= -shoulder ? 0 :
      (distance + shoulder) ** 2 / (4 * shoulder);
    const previous = adhesion.get(i);
    if (gap <= 0) {
      // The first material to touch penetrates deepest. On withdrawal this
      // core keeps its bond slightly longer than the outside of the patch.
      const depth = Math.max(-distance, previous?.side === side ? previous.depth : 0);
      adhesion.set(i, {side, depth});
      values[i] = limit;
    } else if (previous?.side === side) {
      const hold = .5 + Math.min(1.75, previous.depth * .2);
      const release = hold + 3;
      if (gap < release) {
        const t = clamp((gap - hold) / (release - hold), 0, 1);
        values[i] = limit - side * gap * t * t * (3 - 2 * t);
      } else {
        adhesion.delete(i);
        values[i] = limit - side * gap;
      }
    } else {
      values[i] = limit - side * gap;
    }
  }
  return {values, pressure, push, side};
}

// velocity is the hand velocity in screen axes, normalized to [-1,1]. At rest
// (also in reduced motion) both transient terms disappear on the next settle.
export function pressAgainstWalls(free, contact, stuck, velocity = [0, 0]) {
  if (!contact || !contact.sides.some(Boolean)) {
    stuck.forEach(memory => memory.clear());
    return free;
  }

  const normals = [0, 1].map(axis =>
    solveNormal(free.points, axis, contact.sides[axis], contact.offset[axis], stuck[axis]));
  const points = free.points.map((_, i) => [normals[0].values[i], normals[1].values[i]]);
  const face = free.face.map((v, axis) => {
    const {push, pressure, side} = normals[axis];
    return v + side * (push - .44 * pressure);
  });
  const area = polygonArea(free.points);
  for (let axis = 0; axis < 2; axis++) {
    const tangent = 1 - axis, wall = normals[axis];
    if (!wall.pressure) continue;
    const limit = wall.side > 0 ? size : 0;
    const normalSpeed = clamp(wall.side * velocity[axis], 0, 1);
    const slide = clamp(velocity[tangent], -1, 1);
    const contactWeight = Math.min(1, wall.pressure / 6);
    const projected = free.points.map((p, i) => {
      const v = [...p];
      v[axis] = wall.values[i];
      return v;
    });
    const crossWall = normals[tangent];
    const anchor = crossWall.pressure ? (crossWall.side > 0 ? size : 0) : face[tangent];
    const spread = clamp(area / Math.max(1, polygonArea(projected)), 1, 1.17) +
      .04 * normalSpeed * contactWeight;
    const coords = crossWall.values.map((v, i) => {
      // Use independent normal coordinates even if the other pass has already
      // modified the output. Fade the lag at a second planted wall.

      const gap = Math.abs(wall.values[i] - limit);
      const patch = Math.exp(-gap / 4);
      const crossGap = crossWall.side > 0 ? size - v : v;
      const freeToSlide = crossWall.side ? clamp(crossGap / 5, 0, 1) : 1;
      return anchor + (v - anchor) * spread - 1.65 * slide * patch * contactWeight * freeToSlide;
    });
    // Fit the whole section, so only a real wall can flatten a cheek.
    const low = Math.min(...coords), high = Math.max(...coords);
    const fit = Math.min(1, size / Math.max(1, high - low));
    const first = anchor + (low - anchor) * fit, last = anchor + (high - anchor) * fit;
    const shift = Math.max(0, -first) - Math.max(0, last - size);
    for (let i = 0; i < points.length; i++) points[i][tangent] = anchor + (coords[i] - anchor) * fit + shift;
    face[tangent] = anchor + (face[tangent] - anchor) * spread * fit + shift;
  }
  return {points, face, angle: free.angle};
}
