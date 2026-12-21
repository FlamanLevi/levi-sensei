import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlacedBuilding } from './townGenerator';
import {
  clampToWalkableCorridor,
  executeDirectionCommand,
  snapHeadingToCardinal,
  turnHeadingLeft,
  turnHeadingRight,
} from './roadMovement';

export interface TownPose2D {
  x: number;
  z: number;
  yaw: number;
}

export interface UseTown2DNavigationOptions {
  /** Whether the 2D requestAnimationFrame driving loop should be active */
  enabled: boolean;
  /** Mutable ref holding the current pose (single source of truth shared with 3D/RTDB) */
  poseRef: React.MutableRefObject<TownPose2D>;
  /** Called whenever continuous movement or a quick turn/step changes the pose */
  onPoseChange: (x: number, z: number, yaw: number, isMoving: boolean) => void;
  /** Called once when continuous movement transitions from moving -> stopped */
  onStopMoving?: (x: number, z: number, yaw: number) => void;
  /** Rotate steering relative to current facing direction (car GPS style) */
  headingUp?: boolean;
  /** Listen to WASD / Arrow keys in addition to the touch virtual joystick */
  enableKeyboard?: boolean;
  /** Movement speed in world meters per second */
  speedMetersPerSec?: number;
  /** Maximum drag radius for the virtual joystick knob in CSS pixels */
  maxRadiusPx?: number;
  /** Buildings list for 1-tap block advance */
  buildings?: PlacedBuilding[];
  /** Optional target building passed to executeDirectionCommand */
  targetBuilding?: PlacedBuilding | null;
}

/**
 * Shared 2D corridor-clamped navigation controls for Solo Get Directions,
 * 2-Player Pair Co-Op (Traveler), and Class Race (Student).
 */
export function useTown2DNavigation({
  enabled,
  poseRef,
  onPoseChange,
  onStopMoving,
  headingUp = false,
  enableKeyboard = false,
  speedMetersPerSec = 14.0,
  maxRadiusPx = 42,
  buildings,
  targetBuilding,
}: UseTown2DNavigationOptions) {
  const joystickRef = useRef({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());

  const onPoseChangeRef = useRef(onPoseChange);
  onPoseChangeRef.current = onPoseChange;
  const onStopMovingRef = useRef(onStopMoving);
  onStopMovingRef.current = onStopMoving;

  useEffect(() => {
    if (!enableKeyboard) return;
    const onKeyDown = (e: KeyboardEvent) => keysRef.current.add(e.code);
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [enableKeyboard]);

  useEffect(() => {
    if (!enabled) return;
    let rafId = 0;
    let last = performance.now();
    let wasMoving = false;

    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      let mx = joystickRef.current.x;
      let my = joystickRef.current.y;
      if (enableKeyboard) {
        if (keysRef.current.has('KeyW') || keysRef.current.has('ArrowUp')) my += 1;
        if (keysRef.current.has('KeyS') || keysRef.current.has('ArrowDown')) my -= 1;
        if (keysRef.current.has('KeyD') || keysRef.current.has('ArrowRight')) mx += 1;
        if (keysRef.current.has('KeyA') || keysRef.current.has('ArrowLeft')) mx -= 1;
      }

      const mag = Math.hypot(mx, my);
      if (mag > 0.08) {
        const nx = mx / Math.max(1, mag);
        const ny = my / Math.max(1, mag);
        const cur = poseRef.current;

        let vx = nx;
        let vz = -ny;
        if (headingUp) {
          const fx = Math.sin(cur.yaw);
          const fz = Math.cos(cur.yaw);
          const rx = -Math.cos(cur.yaw);
          const rz = Math.sin(cur.yaw);
          vx = fx * ny + rx * nx;
          vz = fz * ny + rz * nx;
        }

        const nextYaw = Math.atan2(vx, vz);
        const [cx, cz] = clampToWalkableCorridor(
          cur.x + vx * speedMetersPerSec * dt,
          cur.z + vz * speedMetersPerSec * dt
        );
        wasMoving = true;
        onPoseChangeRef.current(cx, cz, nextYaw, true);
      } else if (wasMoving) {
        wasMoving = false;
        const cur = poseRef.current;
        onStopMovingRef.current?.(cur.x, cur.z, cur.yaw);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [enabled, enableKeyboard, headingUp, poseRef, speedMetersPerSec]);

  const handleQuickTurn = useCallback(
    (dir: 'LEFT' | 'RIGHT') => {
      if (!enabled) return;
      const cur = poseRef.current;
      const nextYaw = dir === 'LEFT' ? turnHeadingLeft(cur.yaw) : turnHeadingRight(cur.yaw);
      onPoseChangeRef.current(cur.x, cur.z, nextYaw, false);
    },
    [enabled, poseRef]
  );

  const handleQuickStepBlock = useCallback(() => {
    if (!enabled || !buildings || buildings.length === 0) return;
    const dummyOrTarget = targetBuilding ?? buildings[0];
    if (!dummyOrTarget) return;
    const cur = poseRef.current;
    const res = executeDirectionCommand(
      { x: cur.x, z: cur.z, heading: snapHeadingToCardinal(cur.yaw) },
      { kind: 'GO_STRAIGHT', blocks: 1 },
      buildings,
      dummyOrTarget
    );
    onPoseChangeRef.current(res.endPose.x, res.endPose.z, res.endPose.heading, false);
  }, [enabled, buildings, targetBuilding, poseRef]);

  const onJoyDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }, []);

  const onJoyMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!joyOriginRef.current) return;
      const dx = e.clientX - joyOriginRef.current.x;
      const dy = e.clientY - joyOriginRef.current.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxRadiusPx);
      const angle = Math.atan2(dy, dx);
      const nx = (Math.cos(angle) * clamped) / maxRadiusPx;
      const ny = -(Math.sin(angle) * clamped) / maxRadiusPx;
      joystickRef.current = { x: nx, y: ny };
      setJoyKnob({ x: nx * maxRadiusPx, y: -ny * maxRadiusPx });
    },
    [maxRadiusPx]
  );

  const onJoyUp = useCallback(() => {
    joyOriginRef.current = null;
    joystickRef.current = { x: 0, y: 0 };
    setJoyKnob({ x: 0, y: 0 });
  }, []);

  return {
    joystickRef,
    joyKnob,
    onJoyDown,
    onJoyMove,
    onJoyUp,
    handleQuickTurn,
    handleQuickStepBlock,
  };
}
