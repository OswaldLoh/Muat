"use client";

import { Bounds, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import type { Dimensions } from "@/domain/shared/dimensions";
import { GlbModel, ModelBoundary, Placeholder } from "./furniture";
import { m } from "./units";

/** Turntable preview of a model stretched to the confirmed W × D × H. */
export function ModelPreview({ url, dims }: { url: string | null; dims: Dimensions }) {
  const w = m(dims.w);
  const d = m(dims.d);
  const h = m(dims.h);
  const box = <Placeholder w={w} d={d} h={h} color="#245F50" flat={false} />;
  return (
    <Canvas className="model-preview" camera={{ position: [2.2, 1.6, 2.6], fov: 35 }} dpr={[1, 2]}>
      <color attach="background" args={["#eef1f0"]} />
      <hemisphereLight args={["#ffffff", "#c9c2b5", 1.2]} />
      <directionalLight position={[3, 5, 4]} intensity={1.5} />
      <Bounds fit clip observe margin={1.25}>
        {url ? (
          <ModelBoundary fallback={box}>
            <Suspense fallback={box}>
              <GlbModel url={url} w={w} d={d} h={h} />
            </Suspense>
          </ModelBoundary>
        ) : (
          box
        )}
      </Bounds>
      <OrbitControls makeDefault autoRotate autoRotateSpeed={1.4} enablePan={false} />
    </Canvas>
  );
}

/**
 * Still thumbnail of a model at its true proportions, for cards and lists. Renders on demand only
 * (no turntable) and ignores the pointer, so the card around it stays one click target.
 */
export function ModelThumbnail({ url, dims }: { url: string; dims: Dimensions }) {
  const w = m(dims.w);
  const d = m(dims.d);
  const h = m(dims.h);
  const box = <Placeholder w={w} d={d} h={h} color="#245F50" flat={false} />;
  return (
    <Canvas
      className="model-thumbnail"
      frameloop="demand"
      camera={{ position: [2.2, 1.5, 2.6], fov: 30 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      style={{ pointerEvents: "none" }}
    >
      <hemisphereLight args={["#ffffff", "#c9c2b5", 1.3]} />
      <directionalLight position={[3, 5, 4]} intensity={1.5} />
      <Bounds fit clip observe margin={1.15} maxDuration={0.01}>
        <ModelBoundary fallback={box}>
          <Suspense fallback={box}>
            <GlbModel url={url} w={w} d={d} h={h} />
          </Suspense>
        </ModelBoundary>
      </Bounds>
    </Canvas>
  );
}
