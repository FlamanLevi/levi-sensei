import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createClassroomRenderer, disposeObject3D } from '@/utils/classroom3d';
import { buildPlayerAvatar, type PlayerAvatar } from '@/games/town_navigator/models/playerAvatar';
import { batchStaticMeshes } from '@/games/town_navigator/staticBatcher';
import type { TypingRunnerAppearance } from '../types';

export interface SpellQuest3DStripProps {
  appearance: TypingRunnerAppearance;
  progress01: number;
  completedSteps: number;
  totalSteps: number;
  celebrateCounter: number;
  stageLabel: string;
  className?: string;
}

const PATH_LENGTH = 14.0;

function buildPathScenery(scene: THREE.Scene, totalSteps: number): void {
  const staticRoot = new THREE.Group();

  // Grass meadow ground
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 22),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.92 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(PATH_LENGTH / 2, -0.02, -1);
  staticRoot.add(grass);

  // Warm paved stone walking path
  const path = new THREE.Mesh(
    new THREE.BoxGeometry(PATH_LENGTH + 4, 0.04, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.85 })
  );
  path.position.set(PATH_LENGTH / 2, -0.01, 0);
  staticRoot.add(path);

  // Stepping stone markers from 0..totalSteps
  const steps = Math.max(1, totalSteps);
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * PATH_LENGTH;
    const isGoal = i === steps;
    const stone = new THREE.Mesh(
      new THREE.CylinderGeometry(isGoal ? 0.56 : 0.36, isGoal ? 0.6 : 0.4, 0.05, 16),
      new THREE.MeshStandardMaterial({
        color: isGoal ? 0xfbbf24 : 0xf8fafc,
        roughness: 0.72,
      })
    );
    stone.position.set(x, 0.015, 0);
    staticRoot.add(stone);
  }

  // Golden Goal Archway at the end of the path
  const archMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.35 });
  [-1.05, 1.05].forEach((zOff) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.75, 8), archMat);
    post.position.set(PATH_LENGTH, 1.375, zOff);
    staticRoot.add(post);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 2.55), archMat);
  beam.position.set(PATH_LENGTH, 2.75, 0);
  staticRoot.add(beam);

  const pennantMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.6 });
  for (let i = 0; i < 5; i++) {
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.28), pennantMat);
    flag.position.set(PATH_LENGTH, 2.42, -0.8 + i * 0.4);
    staticRoot.add(flag);
  }

  // Cherry blossom & green trees framing the backdrop
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  for (let i = 0; i < 8; i++) {
    const tx = -1.5 + i * 2.55;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.7, 6), trunkMat);
    trunk.position.set(tx, 0.85, -3.2);
    const leafCol = i % 2 === 0 ? 0xfda4af : 0x22c55e;
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 9, 7),
      new THREE.MeshStandardMaterial({ color: leafCol, roughness: 0.86 })
    );
    canopy.position.set(tx, 2.2, -3.2);
    staticRoot.add(trunk, canopy);
  }

  batchStaticMeshes(staticRoot, [], { ignoreShadowFlags: true, bakeVertexColors: true });
  scene.add(staticRoot);
}

export const SpellQuest3DStrip: React.FC<SpellQuest3DStripProps> = ({
  appearance,
  progress01,
  completedSteps,
  totalSteps,
  celebrateCounter,
  stageLabel,
  className = 'h-[118px] sm:h-[136px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ progress01, celebrateCounter });
  const lastCelebrateRef = useRef(celebrateCounter);

  useEffect(() => {
    stateRef.current = { progress01, celebrateCounter };
  }, [progress01, celebrateCounter]);

  const appearanceKey = JSON.stringify(appearance);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ctx3d = createClassroomRenderer(container, {
      isStudentView: true,
      fov: 36,
      clearColor: 0x7dd3fc,
      cameraPosition: [2.2, 1.9, 6.2],
      cameraLookAt: [2.2, 0.8, 0],
    });
    const { renderer, camera, trackFrameRate, cleanup } = ctx3d;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x93c5fd);
    scene.fog = new THREE.Fog(0xbae6fd, 18, 42);

    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x86efac, 1.35));
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.65);
    sun.position.set(8, 14, 10);
    scene.add(sun);

    buildPathScenery(scene, totalSteps);

    const av: PlayerAvatar = buildPlayerAvatar({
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
    av.group.rotation.y = Math.PI / 2;
    scene.add(av.group);

    let currentX = Math.max(0, Math.min(1, stateRef.current.progress01)) * PATH_LENGTH;
    let jumpProgress = 0;
    let rafId = 0;
    let lastPerf = performance.now();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastPerf) / 1000));
      lastPerf = now;
      trackFrameRate(dt);

      const targetX = Math.max(0, Math.min(1, stateRef.current.progress01)) * PATH_LENGTH;
      const dx = targetX - currentX;
      const isMoving = Math.abs(dx) > 0.03;
      if (isMoving) {
        currentX += dx * (1 - Math.exp(-5.2 * dt));
      } else {
        currentX = targetX;
      }

      if (stateRef.current.celebrateCounter > lastCelebrateRef.current) {
        lastCelebrateRef.current = stateRef.current.celebrateCounter;
        jumpProgress = 0.001;
      }
      if (jumpProgress > 0) {
        jumpProgress += dt / 0.52;
        if (jumpProgress >= 1) jumpProgress = 0;
      }

      av.group.position.set(currentX, 0, 0);
      av.updateAnimation(
        isMoving,
        dt,
        isMoving ? Math.min(1.25, Math.max(0.65, Math.abs(dx) * 0.8)) : 0,
        jumpProgress > 0 ? 'HURDLE_JUMP' : 'WALK',
        { jumpProgress }
      );

      // Gentle side-tracking camera keeping student + upcoming Goal in view
      const camX = Math.min(PATH_LENGTH - 1.2, Math.max(1.2, currentX + 1.4));
      camera.position.set(camX, 1.85, 6.2);
      camera.lookAt(camX + 0.4, 0.82, 0);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      disposeObject3D(av.group);
      disposeObject3D(scene);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appearanceKey, totalSteps]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${className} rounded-2xl overflow-hidden border-2 border-emerald-200 dark:border-slate-700 shadow-lg bg-sky-300 select-none`}
    >
      <div className="absolute top-2 left-2 z-10 pointer-events-none px-2.5 py-0.5 rounded-full bg-slate-900/80 text-amber-300 font-black text-[11px] shadow border border-white/20">
        🎓 {stageLabel}
      </div>
      <div className="absolute top-2 right-2 z-10 pointer-events-none px-2.5 py-0.5 rounded-full bg-white/90 text-emerald-800 font-mono font-black text-[11px] shadow">
        {Math.min(completedSteps, totalSteps)} / {totalSteps}
      </div>
    </div>
  );
};
