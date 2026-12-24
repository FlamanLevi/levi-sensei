import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createClassroomRenderer, disposeObject3D } from '@/utils/classroom3d';
import { Classroom3DErrorBoundary } from '@/components/common/Classroom3DErrorBoundary';
import { buildPlayerAvatar, type PlayerAvatar } from '@/games/town_navigator/models/playerAvatar';
import type { TypingRunnerAppearance } from './types';

export interface AvatarPreview3DProps {
  appearance: TypingRunnerAppearance;
  className?: string;
}

const AvatarPreviewCanvas: React.FC<AvatarPreview3DProps> = ({
  appearance,
  className = 'w-full h-[148px] sm:h-[168px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const avatarGroupRef = useRef<THREE.Group | null>(null);
  const avatarHandleRef = useRef<PlayerAvatar | null>(null);
  const spinYRef = useRef<number>(0.45);
  const draggingRef = useRef<boolean>(false);
  const lastDragXRef = useRef<number>(0);

  // Initialize renderer once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ctx3d = createClassroomRenderer(container, {
      alpha: true,
      isStudentView: true,
      enableDrs: false,
      fov: 34,
      cameraPosition: [0, 0.88, 2.35],
      cameraLookAt: [0, 0.62, 0],
    });
    const { renderer, camera, cleanup } = ctx3d;

    const scene = new THREE.Scene();

    // Bright friendly lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    keyLight.position.set(2.5, 4.0, 3.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rimLight.position.set(-2.5, 2.2, -2.5);
    scene.add(rimLight);

    // Subtle circular turf/track turntable disc
    const discGeo = new THREE.CylinderGeometry(0.62, 0.66, 0.06, 28);
    const discMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.78 });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.03;
    scene.add(disc);

    const ringGeo = new THREE.RingGeometry(0.54, 0.59, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.002;
    scene.add(ring);

    // Pivot container for current avatar mesh
    const pivot = new THREE.Group();
    scene.add(pivot);
    avatarGroupRef.current = pivot;

    // Build initial avatar
    const initialAvatar = buildPlayerAvatar({
      hairColor: appearance.hairColor,
      shirtColor: appearance.shirtColor,
      shortsColor: appearance.shortsColor,
      shoeColor: appearance.shoeColor,
      capColor: appearance.capColor,
      randoColor: appearance.randoColor,
      headgear: appearance.headgear,
      outfit: appearance.outfit,
      showRandoseru: appearance.outfit === 'SCHOOL',
    });
    pivot.add(initialAvatar.group);
    avatarHandleRef.current = initialAvatar;

    let rafId = 0;
    let lastPerf = performance.now();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastPerf) / 1000));
      lastPerf = now;

      if (!draggingRef.current) {
        spinYRef.current += dt * 0.65;
      }
      pivot.rotation.y = spinYRef.current;

      if (avatarHandleRef.current) {
        avatarHandleRef.current.updateAnimation(true, dt, 0.72, 'RUN');
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (avatarHandleRef.current) {
        disposeObject3D(avatarHandleRef.current.group);
        avatarHandleRef.current = null;
      }
      avatarGroupRef.current = null;
      disposeObject3D(scene);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild avatar seamlessly when appearance changes
  useEffect(() => {
    const pivot = avatarGroupRef.current;
    if (!pivot) return;

    if (avatarHandleRef.current) {
      pivot.remove(avatarHandleRef.current.group);
      disposeObject3D(avatarHandleRef.current.group);
      avatarHandleRef.current = null;
    }

    const nextAvatar = buildPlayerAvatar({
      hairColor: appearance.hairColor,
      shirtColor: appearance.shirtColor,
      shortsColor: appearance.shortsColor,
      shoeColor: appearance.shoeColor,
      capColor: appearance.capColor,
      randoColor: appearance.randoColor,
      headgear: appearance.headgear,
      outfit: appearance.outfit,
      showRandoseru: appearance.outfit === 'SCHOOL',
    });
    pivot.add(nextAvatar.group);
    avatarHandleRef.current = nextAvatar;
  }, [
    appearance.hairColor,
    appearance.shirtColor,
    appearance.shortsColor,
    appearance.shoeColor,
    appearance.capColor,
    appearance.randoColor,
    appearance.headgear,
    appearance.outfit,
  ]);

  return (
    <div
      ref={containerRef}
      className={`${className} relative rounded-2xl bg-gradient-to-b from-sky-200/80 via-sky-100/70 to-emerald-100/70 dark:from-slate-800 dark:via-slate-800/80 dark:to-slate-900 border-2 border-indigo-200/70 dark:border-slate-700 overflow-hidden cursor-grab active:cursor-grabbing touch-pan-y select-none`}
      onPointerDown={(e) => {
        draggingRef.current = true;
        lastDragXRef.current = e.clientX;
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        const dx = e.clientX - lastDragXRef.current;
        lastDragXRef.current = e.clientX;
        spinYRef.current += dx * 0.015;
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerLeave={() => {
        draggingRef.current = false;
      }}
    >
      <span className="absolute bottom-1.5 right-2 text-[10px] font-black px-2 py-0.5 rounded-full bg-white/75 dark:bg-slate-900/75 text-slate-600 dark:text-slate-300 pointer-events-none">
        360° ↻
      </span>
    </div>
  );
};

export const AvatarPreview3D: React.FC<AvatarPreview3DProps> = (props) => (
  <Classroom3DErrorBoundary
    fallback={
      <div
        className={`${props.className || 'w-full h-[148px] sm:h-[168px]'} rounded-2xl bg-sky-100 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-5xl`}
      >
        🏃
      </div>
    }
  >
    <AvatarPreviewCanvas {...props} />
  </Classroom3DErrorBoundary>
);
