// Splits the Sketchfab Delta Integrale GLB into named, separately movable parts
// (doors, hood, tailgate) and compresses it for the web.
//
//   node tools/split-parts.mjs <input.glb> <output.glb>
//
// The body is one mesh, but each panel is a separate connected "island" of
// triangles inside it. Every island, in every mesh, whose bounding box lies
// fully inside a part's region is moved to that part's node.
// Regions are in model world space (metres): +Y up, +Z front, +X = car's left.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [input, output] = process.argv.slice(2);
if (!input || !output) { console.error('usage: node split-parts.mjs <in.glb> <out.glb>'); process.exit(1); }

const R = (x0, x1, y0, y1, z0, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const PARTS = [
  { name: 'door_front_left',  region: R( 0.45, 0.87, 0.20, 1.35, -0.285, 0.81) },
  { name: 'door_front_right', region: R(-0.87,-0.45, 0.20, 1.35, -0.285, 0.81) },
  { name: 'door_rear_left',   region: R( 0.45, 0.87, 0.20, 1.35, -1.25, -0.25) },
  { name: 'door_rear_right',  region: R(-0.87,-0.45, 0.20, 1.35, -1.25, -0.25) },
  { name: 'hood',             region: R(-0.68, 0.68, 0.72, 0.93,  0.893, 1.915) },
  { name: 'tailgate',         region: R(-0.67, 0.67, 0.55, 1.42, -1.86, -1.10) },
];
const EPS = 0.002;
const inside = (bb, r) => [0, 1, 2].every(d => bb.min[d] >= r.min[d] - EPS && bb.max[d] <= r.max[d] + EPS);

// --- tiny mat4 helpers (column-major, like glTF) ---
const apply = (m, v) => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
];
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function invertAffine(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const inv3 = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det,
                (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det,
                (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det];
  const t = [m[12], m[13], m[14]];
  const o = [inv3[0], inv3[3], inv3[6], 0, inv3[1], inv3[4], inv3[7], 0, inv3[2], inv3[5], inv3[8], 0, 0, 0, 0, 1];
  const ti = apply(o, t);
  o[12] = -ti[0]; o[13] = -ti[1]; o[14] = -ti[2];
  return o;
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
const root = doc.getRoot();
const scene = root.getDefaultScene() || root.listScenes()[0];
const rootNode = root.listNodes().find(n => n.getName() === 'RootNode');
if (!rootNode) throw new Error('RootNode not found');
const rootInv = invertAffine(rootNode.getWorldMatrix());

// One group node per part under RootNode
const partNodes = new Map();
for (const p of PARTS) {
  const n = doc.createNode(p.name);
  rootNode.addChild(n);
  partNodes.set(p.name, n);
}
const report = Object.fromEntries(PARTS.map(p => [p.name, []]));

for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || [...partNodes.values()].includes(node)) continue;
  const world = node.getWorldMatrix();
  const perPart = new Map();   // part name -> [primitive clones]

  for (const prim of mesh.listPrimitives()) {
    if (prim.getMode() !== 4) continue;           // triangles only
    const posAcc = prim.getAttribute('POSITION');
    const idxAcc = prim.getIndices();
    if (!posAcc || !idxAcc) continue;
    const pos = posAcc.getArray(), idx = idxAcc.getArray();
    const vcount = posAcc.getCount();

    // weld vertices by position, then union-find over triangles
    const keyMap = new Map(), wid = new Uint32Array(vcount);
    for (let v = 0; v < vcount; v++) {
      const k = `${Math.round(pos[v * 3] * 1e4)},${Math.round(pos[v * 3 + 1] * 1e4)},${Math.round(pos[v * 3 + 2] * 1e4)}`;
      let id = keyMap.get(k); if (id === undefined) { id = keyMap.size; keyMap.set(k, id); }
      wid[v] = id;
    }
    const par = new Uint32Array(keyMap.size).map((_, i) => i);
    const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let t = 0; t < idx.length; t += 3) {
      const a = find(wid[idx[t]]), b = find(wid[idx[t + 1]]), c = find(wid[idx[t + 2]]);
      par[b] = a; par[find(c)] = a;
    }
    // island bounding boxes in world space
    const isl = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      const r = find(wid[idx[t]]);
      let I = isl.get(r);
      if (!I) { I = { tris: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; isl.set(r, I); }
      I.tris.push(t);
      for (let k = 0; k < 3; k++) {
        const v = idx[t + k];
        const w = apply(world, [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]);
        for (let d = 0; d < 3; d++) { I.min[d] = Math.min(I.min[d], w[d]); I.max[d] = Math.max(I.max[d], w[d]); }
      }
    }
    // assign islands
    const keep = [], moved = new Map();
    for (const I of isl.values()) {
      const p = PARTS.find(p => inside(I, p.region));
      if (!p) { keep.push(...I.tris); continue; }
      if (!moved.has(p.name)) moved.set(p.name, []);
      moved.get(p.name).push(...I.tris);
      report[p.name].push(`${mesh.getName()} (${prim.getMaterial()?.getName()}): ${I.tris.length} tris`);
    }
    if (!moved.size) continue;
    const makeIdx = list => {
      const arr = vcount > 65535 ? new Uint32Array(list.length * 3) : new Uint16Array(list.length * 3);
      list.forEach((t, i) => { arr[i * 3] = idx[t]; arr[i * 3 + 1] = idx[t + 1]; arr[i * 3 + 2] = idx[t + 2]; });
      return doc.createAccessor().setType('SCALAR').setArray(arr).setBuffer(idxAcc.getBuffer());
    };
    for (const [name, list] of moved) {
      const np = prim.clone().setIndices(makeIdx(list));
      if (!perPart.has(name)) perPart.set(name, []);
      perPart.get(name).push(np);
    }
    if (keep.length) prim.setIndices(makeIdx(keep));
    else mesh.removePrimitive(prim);
  }

  for (const [name, prims] of perPart) {
    const m = doc.createMesh(`${name}_${mesh.getName()}`);
    prims.forEach(p => m.addPrimitive(p));
    const child = doc.createNode(`${name}_${node.getName()}`).setMesh(m).setMatrix(mul(rootInv, world));
    partNodes.get(name).addChild(child);
  }
  if (!mesh.listPrimitives().length) node.setMesh(null);
}

console.log('Parts:');
for (const [name, items] of Object.entries(report)) {
  console.log(`\n${name}  (${items.length} pieces)`);
  items.forEach(s => console.log('   ' + s));
}

await doc.transform(
  prune(),
  dedup(),
  weld(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [2048, 2048], quality: 85 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(output, doc);
console.log('\nWrote', output);
