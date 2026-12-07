// Starlock 3D — building blocks textured with the original 2D art.
//
// Every mesh here is built with its geometry already in place (translated
// into its parent's coordinates) and gets planar UVs from those coordinates.
// A "rect" [x0, y0, w, h] says which part of that space the texture covers,
// so several meshes sharing one rect line up seamlessly — e.g. every
// wall-mounted part uses the whole-wall rect and shows its own painted pixels.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = {};
let ANISO = 8;
export function setAnisotropy(a) { ANISO = a; }

function tex(path, srgb) {
  const t = loader.load(path);
  t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// name → textures/art/<name>.jpg (+ _n.jpg normal map). png: cut-out card with alpha.
export function artMat(name, { roughness = 0.6, metalness = 0.3, normalScale = 0.55, png = false,
  emissive = 0, repeat = null, side = THREE.FrontSide, normal = true, color = 0xffffff } = {}) {
  const key = name + JSON.stringify({ roughness, metalness, normalScale, png, emissive, repeat, side, normal, color });
  if (cache[key]) return cache[key];
  const map = tex(`textures/art/${name}.${png ? 'png' : 'jpg'}`, true);
  const opts = { map, roughness, metalness, side, color };
  if (normal && !png) {
    opts.normalMap = tex(`textures/art/${name}_n.jpg`, false);
    opts.normalScale = new THREE.Vector2(normalScale, normalScale);
  }
  if (png) { opts.alphaTest = 0.45; opts.side = THREE.DoubleSide; }
  if (emissive) { opts.emissive = 0xffffff; opts.emissiveMap = map; opts.emissiveIntensity = emissive; }
  if (repeat) for (const t of [opts.map, opts.normalMap]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return (cache[key] = new THREE.MeshStandardMaterial(opts));
}

// Planar UVs from x,y over rect. Faces pointing up/down can instead take
// v from z (zv = [z0, v0, z1, v1]) so horizontal surfaces aren't smeared.
export function planarUV(geom, [x0, y0, w, h], zv = null) {
  const g = geom;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - x0) / w;
    if (zv && Math.abs(n.getY(i)) > 0.7) {
      const [z0, v0, z1, v1] = zv; uv[i * 2 + 1] = v0 + (p.getZ(i) - z0) / (z1 - z0) * (v1 - v0);
    } else uv[i * 2 + 1] = (p.getY(i) - y0) / h;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// Front faces (|nz| > 0.5) get planar UVs over rect; every other face gets
// metre-based box UVs for a tiling side material.
function mixedUV(geom, rect, tile) {
  const front = planarUV(geom.clone(), rect).attributes.uv;
  boxUV(geom, tile);
  const n = geom.attributes.normal, uv = geom.attributes.uv;
  for (let i = 0; i < n.count; i++) if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, front.getX(i), front.getY(i));
  return geom;
}

// Metre-based box projection (for tiling side textures)
export function boxUV(geom, tile = 1) {
  const g = geom;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function finish(geom, mat, parent, shadow = true) {
  const m = new THREE.Mesh(geom, mat);
  m.castShadow = shadow; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// ---- primitives placed in their parent's coordinates ----
// Box: centre x, bottom y, back z
export function aBox(w, h, d, cx, by, bz, mat, rect, parent, { zv = null, shadow = true, side = null, tile = 0.5 } = {}) {
  const g = new THREE.BoxGeometry(w, h, d).translate(cx, by + h / 2, bz + d / 2);
  if (side) return finish(mixedUV(g, rect, tile), [side, side, side, side, mat, mat], parent, shadow);  // +x -x +y -y +z -z
  return finish(planarUV(g, rect, zv), mat, parent, shadow);
}

export function aPlane(w, h, cx, cy, z, mat, rect, parent) {
  const g = new THREE.PlaneGeometry(w, h).translate(cx, cy, z);
  return finish(planarUV(g, rect), mat, parent, false);
}

// Horizontal pipe along x
export function aPipe(x0, x1, y, z, r, mat, rect, parent) {
  const g = new THREE.CylinderGeometry(r, r, x1 - x0, 14).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z);
  return finish(planarUV(g, rect), mat, parent);
}

export function chamferRect(w, h, c, cx = 0, cy = 0) {
  const s = new THREE.Shape();
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  s.moveTo(x0 + c, y0); s.lineTo(x1 - c, y0); s.lineTo(x1, y0 + c); s.lineTo(x1, y1 - c);
  s.lineTo(x1 - c, y1); s.lineTo(x0 + c, y1); s.lineTo(x0, y1 - c); s.lineTo(x0, y0 + c); s.closePath();
  return s;
}

export function aExtrude(shape, depth, bevel, z, mat, rect, parent, holes = [], side = null) {
  for (const h of holes) shape.holes.push(new THREE.Path(h.getPoints().reverse()));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1,
  }).translate(0, 0, z);
  if (side) return finish(mixedUV(g, rect, 0.5), [mat, side], parent);   // groups: 0 = faces, 1 = sides
  return finish(planarUV(g, rect), mat, parent);
}

// Vertical cylinder (optionally a partial shell) centred on x,z
export function aCyl(rTop, rBot, h, y, mat, rect, parent, { open = false, ts = 0, tl = Math.PI * 2, segs = 48, zv = null, shadow = true } = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1, open, ts, tl).translate(0, y + h / 2, 0);
  return finish(planarUV(g, rect, zv), mat, parent, shadow);
}

// Flat cut-out card (alpha PNG)
export function aCard(name, w, h, cx, cy, z, parent) {
  const m = finish(new THREE.PlaneGeometry(w, h).translate(cx, cy, z), artMat(name, { png: true, roughness: 0.7, metalness: 0.2 }), parent, true);
  m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.material.map, alphaTest: 0.45 });
  return m;
}
