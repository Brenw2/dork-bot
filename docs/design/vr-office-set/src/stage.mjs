// A small studio and a snapshot helper shared by the bot sheet.
import * as THREE from 'three';

export function studio(w, h) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(2);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#3a3f48');
  scene.add(new THREE.HemisphereLight('#dfe6f2', '#6b6558', 1.0));
  const key = new THREE.DirectionalLight('#fff4e0', 2.4);
  key.position.set(2, 3, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#9bb4ff', 1.0);
  rim.position.set(-3, 2, -2);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.6, 40), new THREE.MeshStandardMaterial({ color: '#4a505b', roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(28, w / h, 0.1, 50);
  return { renderer, scene, camera };
}

export const snap = (renderer, scene, camera) => {
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
};
