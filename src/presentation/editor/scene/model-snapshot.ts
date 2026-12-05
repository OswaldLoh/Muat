"use client";

import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  Sphere,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { DRACOLoader, GLTFLoader, MeshoptDecoder } from "three-stdlib";

/**
 * Renders still pictures of 3D models with ONE hidden WebGL renderer shared by the whole page.
 *
 * Why: browsers allow about 16 live WebGL contexts per page. A list that draws each card with its
 * own <Canvas> runs past that, and the browser then drops the OLDEST contexts, which are the
 * room's own 2D and 3D views (they go white while their HTML labels stay). Here a list costs one
 * context in total, however many models it shows.
 */

export const SNAPSHOT_WIDTH = 512;
export const SNAPSHOT_HEIGHT = 384;

// Same framing and light as the dashboard's live thumbnails used, so pictures look the same.
const VIEW_DIRECTION = new Vector3(2.2, 1.5, 2.6).normalize();
const FOV = 30;
const MARGIN = 1.15;
const MAX_PARALLEL_DOWNLOADS = 3;

let renderer: WebGLRenderer | null = null;
let loader: GLTFLoader | null = null;

function getRenderer(): WebGLRenderer {
  if (renderer && !renderer.getContext().isContextLost()) return renderer;
  renderer?.dispose();
  const canvas = document.createElement("canvas");
  const next = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "low-power" });
  next.setPixelRatio(1);
  next.setSize(SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT, false);
  next.setClearColor(0x000000, 0);
  // Match react-three-fiber's defaults, which the room view uses.
  next.outputColorSpace = SRGBColorSpace;
  next.toneMapping = ACESFilmicToneMapping;
  renderer = next;
  return next;
}

function getLoader(): GLTFLoader {
  if (loader) return loader;
  // Same decoders as drei's useGLTF, so every model the room can show can be pictured too.
  const draco = new DRACOLoader();
  draco.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.5/");
  loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder());
  return loader;
}

/** Downloads are limited so a long list does not flood the network; the GPU work is one at a time. */
let activeDownloads = 0;
const waiting: (() => void)[] = [];
async function withDownloadSlot<T>(run: () => Promise<T>): Promise<T> {
  if (activeDownloads >= MAX_PARALLEL_DOWNLOADS) await new Promise<void>((resolve) => waiting.push(resolve));
  activeDownloads++;
  try {
    return await run();
  } finally {
    activeDownloads--;
    waiting.shift()?.();
  }
}
let gpuQueue: Promise<unknown> = Promise.resolve();
function onGpu<T>(run: () => Promise<T>): Promise<T> {
  const next = gpuQueue.then(run, run);
  gpuQueue = next.catch(() => undefined);
  return next;
}

function dispose(object: Object3D) {
  object.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry?.dispose();
    for (const material of ([] as Material[]).concat(o.material ?? [])) {
      for (const value of Object.values(material)) if ((value as Texture | null)?.isTexture) (value as Texture).dispose();
      material.dispose();
    }
  });
}

/**
 * A PNG of the model at its own proportions (scaled evenly, never stretched), standing on the
 * floor, on a transparent background. One per model: the same picture however items using it
 * are resized. Rejects when the model cannot be loaded.
 */
export async function renderModelSnapshot(url: string): Promise<Blob> {
  const gltf = await withDownloadSlot(() => getLoader().loadAsync(url));
  return onGpu(async () => {
    const model = gltf.scene;
    try {
      // Standing on the floor and centred (as in the room), scaled evenly to about 1 m across;
      // the camera frames whatever size it is, so the scale only keeps numbers comfortable.
      const box = new Box3().setFromObject(model);
      const size = box.getSize(new Vector3());
      const centre = box.getCenter(new Vector3());
      model.position.set(-centre.x, -box.min.y, -centre.z);
      const fitted = new Scene();
      const holder = new Scene();
      holder.add(model);
      holder.scale.setScalar(1 / Math.max(size.x, size.y, size.z, 1e-6));
      fitted.add(holder);
      fitted.add(new HemisphereLight("#ffffff", "#c9c2b5", 1.3));
      const sun = new DirectionalLight("#ffffff", 1.5);
      sun.position.set(3, 5, 4);
      fitted.add(sun);

      // Frame the whole model, seen from the front-right and slightly above.
      const sphere = new Box3().setFromObject(holder).getBoundingSphere(new Sphere());
      const camera = new PerspectiveCamera(FOV, SNAPSHOT_WIDTH / SNAPSHOT_HEIGHT, 0.01, 1000);
      const halfFov = (FOV * Math.PI) / 360;
      const fitHeight = sphere.radius / Math.sin(halfFov);
      const fitWidth = sphere.radius / Math.sin(Math.atan(Math.tan(halfFov) * camera.aspect));
      const distance = Math.max(fitHeight, fitWidth) * MARGIN;
      camera.position.copy(sphere.center).addScaledVector(VIEW_DIRECTION, distance);
      camera.lookAt(sphere.center);
      camera.near = Math.max(0.01, distance - sphere.radius * 2);
      camera.far = distance + sphere.radius * 2;
      camera.updateProjectionMatrix();

      const gl = getRenderer();
      gl.render(fitted, camera);
      const blob = await new Promise<Blob | null>((resolve) => gl.domElement.toBlob(resolve, "image/png"));
      gl.renderLists.dispose();
      if (!blob) throw new Error("The snapshot could not be encoded");
      return blob;
    } finally {
      dispose(model);
    }
  });
}
