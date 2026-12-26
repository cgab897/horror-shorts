// models.js — CC0 low-poly model packs (KayKit Furniture Bits + City Builder Bits by Kay Lousberg, CC0, see assets/models/*/License.txt).
// loadModels() once before building places; then model(name) returns a ready-to-place copy (sitting on y=0, centred in x/z,
// scaled to our characters: an adult is ~5.3 units tall). Unknown names return null so callers can fall back to code-built shapes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const LIB = {};
// size factor per pack (furniture: a KayKit chair seat ~ knee height; city: cars ~ our old 4.4-long car), with a few overrides
const PACK_SCALE = { 'kaykit-furniture': 2.4, 'kaykit-city': 5 };
const OVERRIDE = { streetlight: 9.5, bench: 9, trash_A: 9, trash_B: 9, firehydrant: 5.5, bush: 7, dumpster: 6, box_A: 7, box_B: 7,
  trafficlight_A: 8, trafficlight_B: 8, trafficlight_C: 8, watertower: 12 };

export async function loadModels(base) {
  let manifest; try { manifest = await (await fetch(`${base}/manifest.json`)).json(); } catch { return 0; }
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(manifest).map(async ([name, m]) => {
    try {
      const gltf = await loader.loadAsync(`${base}/${m.dir}/${name}.gltf`);
      const root = gltf.scene; root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      const k = OVERRIDE[name] ?? PACK_SCALE[m.dir] ?? 1; root.scale.setScalar(k); root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(root), c = b.getCenter(new THREE.Vector3());
      const holder = new THREE.Group(); root.position.set(-c.x, -b.min.y, -c.z); holder.add(root);
      LIB[name] = holder;
    } catch (e) { /* skip a broken file; the engine falls back to code-built shapes */ }
  }));
  return Object.keys(LIB).length;
}
export const hasModel = (name) => !!LIB[name];
export function model(name, o = {}) {
  const src = LIB[name]; if (!src) return null;
  const g = src.clone(true); if (o.scale) g.scale.setScalar(o.scale); if (o.ry) g.rotation.y = o.ry;
  if (o.x !== undefined) g.position.set(o.x, o.y || 0, o.z || 0);
  return g;
}
// add a model to a group if we have it; returns the object (or null)
export function put(g, name, x, z, ry = 0, s = 1, y = 0) { const m = model(name); if (!m) return null; m.position.set(x, y, z); m.rotation.y = ry; if (s !== 1) m.scale.multiplyScalar(s); g.add(m); return m; }
