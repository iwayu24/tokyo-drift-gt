import type { Material } from 'three';

export type StorefrontPalette = {
  frame: Material; metal: Material; stone: Material; lamp: Material;
  bronze: Material; leather: Material; glass: Material; linen: Material;
};
type Box = (mat: Material, x: number, y: number, z: number,
  w: number, h: number, d: number, round?: boolean) => void;
type Footprint = { x: number; z: number; roadX: -1 | 1; roadZ: -1 | 1 };

// The upper podium starts here. The ground floor is narrower on both street
// sides, so the displays sit inside the building envelope, not on the pavement.
export const SHOP_CEILING = 4.08;

export function buildStorefront(p: Footprint, w: number, d: number, shape: number, m: StorefrontPalette, box: Box) {
  const depth = Math.min(2.4, Math.min(w, d) * .18);
  const height = SHOP_CEILING - .34;
  const theme = Math.floor(shape * 3);
  const trim = [m.bronze, m.stone, m.metal][theme];
  box(m.frame, p.x - p.roadX * depth / 2, .34 + height / 2, p.z - p.roadZ * depth / 2,
    w - depth, height, d - depth);
  // A shared masonry corner joins the two window runs.
  box(trim, p.x + p.roadX * (w - depth) / 2, .34 + height / 2,
    p.z + p.roadZ * (d - depth) / 2, depth, height, depth);

  for (const alongX of [true, false]) {
    const length = alongX ? w : d;
    const face = (alongX ? d : w) / 2;
    const span = length - depth * 2;
    // Local u follows the street; inset is measured from the outer facade.
    const put = (mat: Material, u: number, y: number, inset: number,
      width: number, h: number, thickness: number, round = false) => {
      if (alongX) box(mat, p.x + u, y, p.z + p.roadZ * (face - inset), width, h, thickness, round);
      else box(mat, p.x + p.roadX * (face - inset), y, p.z + u, thickness, h, width, round);
    };
    put(trim, -(alongX ? p.roadX : p.roadZ) * (length - depth) / 2, .34 + height / 2,
      depth / 2, depth, height, depth);
    put(m.stone, 0, .39, depth / 2, span, .10, depth);
    put(trim, 0, 4.18, -.42, span + .6, .21, 1.10);
    put(m.lamp, 0, 4.06, -.80, span, .04, .055);

    const bays = span > 24 ? 5 : 3;
    const bay = span / bays;
    const entry = Math.floor(bays / 2) + (bays === 5 ? theme - 1 : 0);
    for (let i = 0; i <= bays; i++) {
      const u = (i - bays / 2) * bay;
      put(m.frame, u, 2.26, .10, .15, 3.64, .20);
      if (i === bays) break;
      const mid = u + bay / 2;
      put(m.lamp, mid, 4.02, depth * .56, bay * .62, .08, .22);
      if (i === entry) {
        // Set the double doors well behind the display glass, with jambs,
        // transom, threshold and contrasting vertical pulls.
        const door = Math.min(2.8, bay - .20);
        const inset = depth * .65;
        put(m.glass, mid, 2.26, inset, bay - .14, 3.64, .025);
        put(trim, mid, 3.25, inset - .03, bay, .11, .12);
        put(trim, mid, .47, inset - .07, door, .06, .32);
        put(m.metal, mid, 1.86, inset - .03, .05, 2.70, .08);
        for (const side of [-1, 1]) {
          put(trim, mid + side * door / 2, 2.26, inset - .03, .10, 3.64, .12);
          put(m.lamp, mid + side * .16, 1.70, inset - .14, .04, .75, .05);
          put(m.frame, mid + side * (bay / 2 - .09), 2.26, inset / 2, .09, 3.64, inset);
        }
        continue;
      }
      put(m.glass, mid, 2.32, .12, bay - .15, 3.42, .024);
      put(trim, mid, .53, .22, bay, .18, .44);
      // A softly lit panel leaves dark returns at the corners of each bay.
      put(m.linen, mid, 2.24, depth - .07, bay * .86, 3.42, .10);
      const kind = (theme + i + Number(alongX)) % 3;
      for (const side of [-1, 1]) {
        const x = mid + side * bay * .19;
        const offset = depth * (side < 0 ? .43 : .62);
        const base = side < 0 ? 1.02 : 1.35;
        const diameter = Math.min(1.18, bay * .29, depth * .48);
        put(trim, x, (.44 + base) / 2, offset, diameter, base - .44, diameter);
        const body = side < 0 ? m.leather : m.frame;
        if (kind === 0) {
          // Apparel forms on stands.
          put(m.metal, x, base + .28, offset, .07, .56, .07);
          put(body, x, base + .90, offset, .46, .74, .32);
          put(body, x, base + 1.23, offset, .66, .19, .32);
          put(m.stone, x, base + 1.48, offset, .26, .32, .26, true);
        } else if (kind === 1) {
          // Handbags with a raised loop handle and metal clasp.
          put(body, x, base + .25, offset, .72, .50, .33);
          for (const dx of [-.15, .15]) put(body, x + dx, base + .59, offset, .05, .18, .05);
          put(body, x, base + .70, offset, .35, .05, .05);
          put(m.bronze, x, base + .32, offset - .18, .14, .09, .05);
        } else {
          // Stepped ceramic vessels.
          put(body, x, base + .37, offset, .62, .74, .62, true);
          put(body, x, base + .84, offset, .34, .20, .34, true);
          put(m.bronze, x, base + .97, offset, .38, .06, .38, true);
        }
      }
    }
  }
}
