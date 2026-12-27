import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  disposeObject3D,
  type Classroom3DContext,
  type RoomEnvironmentHandle,
} from '@/utils/classroom3d';
import { buildTomicaVehicle, type TomicaVehicleHandle } from '@/games/tomica/tomicaBuilder';
import { buildProceduralAircraft, type BuiltAircraft } from '@/games/sky_rally/engine/planeBuilder';
import type { SkyAircraftPaintMode, SkyAircraftType } from '@/games/sky_rally/engine/types';
import type { KartThemeId } from '@/games/suzuka_grand_prix/kartPresets';
import type { PaintFinishId } from '@/types/roster';

export interface TomicaGaragePreview3DProps {
  bodyId?: string;
  paintId?: string;
  finish?: PaintFinishId;
  plateId?: string;
  rimId?: string;
  number?: number;
  classLabel?: string;
  className?: string;
  /** When set, renders a hovering 3D aircraft on the turntable instead of a Tomica car */
  aircraftId?: SkyAircraftType;
  aircraftPaintMode?: SkyAircraftPaintMode;
}

/**
 * Lightweight 3D turntable preview for the Student Tomica Garage & Sky Hangar.
 * Reuses a single WebGL context (`createClassroomRenderer`) and swaps only the
 * vehicle/aircraft group when loadout props change.
 */
export const TomicaGaragePreview3D: React.FC<TomicaGaragePreview3DProps> = ({
  bodyId = 'formula_kart',
  paintId = 'RED_COMET',
  finish = 'gloss',
  plateId = 'racing_white',
  rimId = 'classic_5spoke',
  number = 1,
  classLabel,
  className = '',
  aircraftId,
  aircraftPaintMode = 'original',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<{
    ctx: Classroom3DContext | null;
    env: RoomEnvironmentHandle | null;
    scene: THREE.Scene | null;
    turntable: THREE.Group | null;
    vehicle: TomicaVehicleHandle | null;
    aircraft: BuiltAircraft | null;
  }>({
    ctx: null,
    env: null,
    scene: null,
    turntable: null,
    vehicle: null,
    aircraft: null,
  });

  const dragRef = useRef({
    yaw: 0.58,
    targetYaw: 0.58,
    isDragging: false,
    pointerId: -1,
    lastX: 0,
    idleResumeAt: 0,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ctx = createClassroomRenderer(container, {
      fov: 36,
      near: 0.08,
      far: 40,
      isStudentView: true,
      alpha: true,
      clearColor: 0x000000,
      clearAlpha: 0,
      cameraPosition: [0, 1.44, 4.25],
      cameraLookAt: [0, 0.42, 0],
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.08,
    });

    const env = createRoomEnvironmentPMREM(ctx.renderer, 0.04);
    const scene = new THREE.Scene();
    scene.environment = env.texture;

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.05);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ed, 2.0);
    key.position.set(3.2, 5.2, 3.6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 1.15);
    rim.position.set(-3.4, 2.8, -2.8);
    scene.add(rim);

    const turntable = new THREE.Group();
    turntable.name = 'TomicaGarageTurntable';
    scene.add(turntable);

    const plinthGeo = new THREE.CylinderGeometry(1.56, 1.66, 0.14, 36);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.45,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.07;
    turntable.add(plinth);

    const ringGeo = new THREE.RingGeometry(1.40, 1.52, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.5,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.002;
    turntable.add(ring);

    const discGeo = new THREE.CircleGeometry(1.40, 36);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.24,
      metalness: 0.55,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = 0.001;
    turntable.add(disc);

    engineRef.current = { ctx, env, scene, turntable, vehicle: null, aircraft: null };

    const dom = ctx.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent) => {
      dragRef.current.isDragging = true;
      dragRef.current.pointerId = e.pointerId;
      dragRef.current.lastX = e.clientX;
      dom.style.cursor = 'grabbing';
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.isDragging || e.pointerId !== dragRef.current.pointerId) return;
      const dx = e.clientX - dragRef.current.lastX;
      dragRef.current.lastX = e.clientX;
      dragRef.current.targetYaw += dx * 0.011;
    };

    const endDrag = (e: PointerEvent) => {
      if (e.pointerId !== dragRef.current.pointerId) return;
      dragRef.current.isDragging = false;
      dragRef.current.pointerId = -1;
      dragRef.current.idleResumeAt = performance.now() + 1800;
      dom.style.cursor = 'grab';
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);

    let rafId = 0;
    let lastMs = performance.now();
    const startMs = lastMs;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const rawDt = (now - lastMs) / 1000;
      lastMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      const elapsedSec = (now - startMs) / 1000;

      ctx.trackFrameRate(rawDt);

      const d = dragRef.current;
      if (!d.isDragging && now >= d.idleResumeAt) {
        d.targetYaw += dt * 0.42;
      }
      d.yaw += (d.targetYaw - d.yaw) * Math.min(1, dt * 8);
      turntable.rotation.y = d.yaw;

      const veh = engineRef.current.vehicle;
      if (veh) {
        veh.update(dt, { speedMs: 1.6, elapsedSec });
      }

      ctx.renderer.render(scene, ctx.camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', endDrag);
      dom.removeEventListener('pointercancel', endDrag);

      if (engineRef.current.vehicle) {
        turntable.remove(engineRef.current.vehicle.root);
        engineRef.current.vehicle.dispose();
        engineRef.current.vehicle = null;
      }
      if (engineRef.current.aircraft) {
        turntable.remove(engineRef.current.aircraft.group);
        engineRef.current.aircraft.dispose();
        engineRef.current.aircraft = null;
      }
      disposeObject3D(scene);
      env.dispose();
      ctx.cleanup();
      engineRef.current = {
        ctx: null,
        env: null,
        scene: null,
        turntable: null,
        vehicle: null,
        aircraft: null,
      };
    };
  }, []);

  useEffect(() => {
    const turntable = engineRef.current.turntable;
    if (!turntable) return;

    if (engineRef.current.vehicle) {
      turntable.remove(engineRef.current.vehicle.root);
      engineRef.current.vehicle.dispose();
      engineRef.current.vehicle = null;
    }
    if (engineRef.current.aircraft) {
      turntable.remove(engineRef.current.aircraft.group);
      engineRef.current.aircraft.dispose();
      engineRef.current.aircraft = null;
    }

    if (aircraftId) {
      const plane = buildProceduralAircraft(
        aircraftId,
        (paintId as KartThemeId) || 'RED_COMET',
        {
          scale: 0.92,
          paintMode: aircraftPaintMode,
          finish,
          hideLandingGear: true,
        }
      );
      plane.group.position.set(0, 0.62, 0);
      plane.group.rotation.set(0.08, 0, -0.1);
      turntable.add(plane.group);
      engineRef.current.aircraft = plane;
      return;
    }

    const handle = buildTomicaVehicle({
      bodyId,
      paintId,
      finish,
      plateId,
      rimId,
      number,
      classLabel,
      includeContactShadow: true,
    });
    handle.root.position.set(0, 0, 0);
    turntable.add(handle.root);
    engineRef.current.vehicle = handle;
  }, [aircraftId, aircraftPaintMode, bodyId, paintId, finish, plateId, rimId, number, classLabel]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none ${className}`}
      aria-label="3D Tomica Garage Turntable"
    />
  );
};
