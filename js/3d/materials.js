// Starlock 3D — the few non-art materials: light strips, LEDs and the
// brushed-steel ceiling beams (CC0 texture from ambientCG, see textures/CREDITS.md).
import * as THREE from 'three';

export function makeMaterials(renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const load = (f, srgb) => {
    const t = new THREE.TextureLoader().load(new URL(`../../textures/brushed_steel/${f}.jpg`, import.meta.url).href);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.25, 1.25); t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const orm = load('orm');
  return {
    trimDark: new THREE.MeshStandardMaterial({ map: load('color', true), normalMap: load('normal'), roughnessMap: orm, metalnessMap: orm,
      color: 0x55595e, roughness: 1.3, metalness: 0.7 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e6, emissiveIntensity: 4 }),
    lampSoft: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe9cc, emissiveIntensity: 1.6 }),
    ledRed: new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2a1a, emissiveIntensity: 3 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8ecff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.14,
      clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
    hidden: new THREE.MeshBasicMaterial({ visible: false }),
    ledGreen: new THREE.MeshStandardMaterial({ color: 0x003300, emissive: 0x33ff66, emissiveIntensity: 3 }),
  };
}
