import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createClassroomRenderer, disposeObject3D } from '@/utils/classroom3d';
import { buildPlayerAvatar, type PlayerAvatar } from '@/games/town_navigator/models/playerAvatar';
import { batchStaticMeshes } from '@/games/town_navigator/staticBatcher';
import {
  computeCircleSeatPose,
  sampleBombArcPosition,
  type BombMatchPhase,
  type BombPlayerState,
} from './bombEngine';

export interface TypingBomb3DStageProps {
  players: BombPlayerState[];
  holderId: string;
  prevHolderId: string | null;
  passSeq: number;
  phase: BombMatchPhase;
  fuseRemainingRatio: number;
  lastPowerThrow: boolean;
  selectedTargetId: string | null;
  onSelectTarget?: (id: string) => void;
  canAimTarget: boolean;
  schoolShortName?: string;
  className?: string;
}

function createTiledDirtTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#d8bf98';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 600; i++) {
      const x = (i * 53) % size;
      const y = (i * 97 + Math.floor(i / 7) * 19) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,225,0.22)' : 'rgba(140,105,65,0.18)';
      ctx.fillRect(x, y, (i % 3) + 1, (i % 3) + 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

function createSchoolBannerTex(schoolShortName: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 58);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${schoolShortName} 爆弾`, 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildBombMesh(): {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  sparkMesh: THREE.Mesh;
  sparkMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  group.name = 'TypingBomb_CartoonBomb';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.28,
    metalness: 0.35,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), bodyMat);
  group.add(body);

  // Brass fuse collar cap
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.115, 0.1, 12),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.78 })
  );
  cap.position.set(0, 0.28, 0);
  group.add(cap);

  // Curved cartoon fuse cord
  const fuseCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0.33, 0),
    new THREE.Vector3(0.11, 0.45, 0.02),
    new THREE.Vector3(0.18, 0.48, 0)
  );
  const fuse = new THREE.Mesh(
    new THREE.TubeGeometry(fuseCurve, 8, 0.022, 6, false),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 })
  );
  group.add(fuse);

  // Pulsing spark tip
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const sparkMesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), sparkMat);
  sparkMesh.position.set(0.18, 0.49, 0);
  group.add(sparkMesh);

  return { group, bodyMat, sparkMesh, sparkMat };
}

function buildSchoolyardBombScenery(scene: THREE.Scene, schoolShortName: string): void {
  // Base dirt court
  const dirtTex = createTiledDirtTexture();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 50),
    new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.92 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  // White chalk arena circle
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.65, 3.05, 48),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.005;
  scene.add(ring);

  const staticRoot = new THREE.Group();

  // Inner circle tinted clay mat
  const mat = new THREE.Mesh(
    new THREE.CircleGeometry(2.65, 40),
    new THREE.MeshStandardMaterial({ color: 0xd97757, roughness: 0.88 })
  );
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = 0.003;
  staticRoot.add(mat);

  // Center hazard ring
  const centerDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.65, 24),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.72 })
  );
  centerDisc.rotation.x = -Math.PI / 2;
  centerDisc.position.y = 0.006;
  staticRoot.add(centerDisc);

  // Low-poly elementary school building backdrop
  const building = new THREE.Mesh(
    new THREE.BoxGeometry(26, 7.2, 5.5),
    new THREE.MeshStandardMaterial({ color: 0xf8f5ec, roughness: 0.85 })
  );
  building.position.set(0, 3.6, -12.5);
  staticRoot.add(building);

  const roofRim = new THREE.Mesh(
    new THREE.BoxGeometry(26.6, 0.55, 6.0),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 })
  );
  roofRim.position.set(0, 7.45, -12.5);
  staticRoot.add(roofRim);

  // Stylized windows
  const winMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.35 });
  for (let floor = 0; floor < 2; floor++) {
    for (let col = -4; col <= 4; col++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.15, 0.14), winMat);
      win.position.set(col * 2.4, 2.2 + floor * 2.5, -9.72);
      staticRoot.add(win);
    }
  }

  // Trees & sakura framing the schoolyard circle
  const treeSpots: Array<[number, number, number]> = [
    [-7.8, -6.5, 0x22c55e],
    [-9.2, -1.5, 0xfda4af],
    [7.8, -6.5, 0xfda4af],
    [9.2, -1.5, 0x22c55e],
    [-6.2, 3.5, 0x16a34a],
    [6.2, 3.5, 0x16a34a],
  ];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  treeSpots.forEach(([tx, tz, leafCol]) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 2.4, 7), trunkMat);
    trunk.position.set(tx, 1.2, tz);
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 9, 7),
      new THREE.MeshStandardMaterial({ color: leafCol, roughness: 0.85 })
    );
    canopy.position.set(tx, 3.3, tz);
    staticRoot.add(trunk, canopy);
  });

  // Festival bunting pennants
  const pennantColors = [0xef4444, 0xfacc15, 0x3b82f6, 0x10b981, 0xf8fafc];
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const px = -7 + t * 14;
    const py = 4.6 - Math.sin(t * Math.PI) * 0.7;
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.42, 0.04),
      new THREE.MeshStandardMaterial({ color: pennantColors[i % pennantColors.length], roughness: 0.6 })
    );
    flag.position.set(px, py, -7.2);
    staticRoot.add(flag);
  }

  batchStaticMeshes(staticRoot, [], { ignoreShadowFlags: true, bakeVertexColors: true });
  scene.add(staticRoot);

  // School banner sign on facade
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 1.7),
    new THREE.MeshBasicMaterial({ map: createSchoolBannerTex(schoolShortName) })
  );
  banner.position.set(0, 5.7, -9.65);
  scene.add(banner);
}

export const TypingBomb3DStage: React.FC<TypingBomb3DStageProps> = ({
  players,
  holderId,
  prevHolderId,
  passSeq,
  phase,
  fuseRemainingRatio,
  lastPowerThrow,
  selectedTargetId,
  onSelectTarget,
  canAimTarget,
  schoolShortName = '二子玉川小',
  className = 'h-[195px] sm:h-[235px] md:h-[260px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tagRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Reorder seats so local player (isMe) is always front-center (seatIndex = 0)
  const orderedPlayers = useMemo(() => {
    const meIdx = players.findIndex((p) => p.isMe);
    if (meIdx <= 0) return players;
    return [...players.slice(meIdx), ...players.slice(0, meIdx)];
  }, [players]);

  const seatSignature = useMemo(
    () =>
      orderedPlayers
        .map((p) => `${p.id}:${JSON.stringify(p.appearance)}`)
        .join('|'),
    [orderedPlayers]
  );

  const stateRef = useRef({
    orderedPlayers,
    holderId,
    prevHolderId,
    passSeq,
    phase,
    fuseRemainingRatio,
    lastPowerThrow,
  });

  useEffect(() => {
    stateRef.current = {
      orderedPlayers,
      holderId,
      prevHolderId,
      passSeq,
      phase,
      fuseRemainingRatio,
      lastPowerThrow,
    };
  }, [orderedPlayers, holderId, prevHolderId, passSeq, phase, fuseRemainingRatio, lastPowerThrow]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const baseCamPos = new THREE.Vector3(0, 3.85, 6.9);
    const baseCamLook = new THREE.Vector3(0, 0.85, -0.35);

    const ctx3d = createClassroomRenderer(container, {
      isStudentView: true,
      fov: 46,
      clearColor: 0x7dd3fc,
      cameraPosition: [baseCamPos.x, baseCamPos.y, baseCamPos.z],
      cameraLookAt: [baseCamLook.x, baseCamLook.y, baseCamLook.z],
    });
    const { renderer, camera, trackFrameRate, cleanup } = ctx3d;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x93c5fd);
    scene.fog = new THREE.Fog(0xbae6fd, 22, 60);

    scene.add(new THREE.HemisphereLight(0xf8fafc, 0xd6b98c, 1.35));
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.7);
    sun.position.set(10, 18, 12);
    scene.add(sun);

    buildSchoolyardBombScenery(scene, schoolShortName);

    const avatarHandles = new Map<string, PlayerAvatar>();
    const seatPoses = new Map<string, { x: number; z: number; yaw: number }>();

    const initialList = stateRef.current.orderedPlayers;
    initialList.forEach((p, idx) => {
      const pose = computeCircleSeatPose(idx, initialList.length, 2.85);
      seatPoses.set(p.id, pose);

      const av = buildPlayerAvatar({
        hairColor: p.appearance.hairColor,
        shirtColor: p.appearance.shirtColor,
        shortsColor: p.appearance.shortsColor,
        shoeColor: p.appearance.shoeColor,
        capColor: p.appearance.capColor,
        randoColor: p.appearance.randoColor,
        headgear: p.appearance.headgear,
        outfit: p.appearance.outfit,
        showRandoseru: p.appearance.outfit === 'SCHOOL',
      });
      av.group.position.set(pose.x, 0, pose.z);
      av.group.rotation.y = pose.yaw;
      scene.add(av.group);
      avatarHandles.set(p.id, av);
    });

    const bomb = buildBombMesh();
    scene.add(bomb.group);

    // Explosion blast sphere + shockwave ring (hidden until EXPLODING)
    const blastMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const blastSphere = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), blastMat);
    blastSphere.visible = false;
    scene.add(blastSphere);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 28), ringMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.visible = false;
    scene.add(shockRing);

    const projVec = new THREE.Vector3();
    let rafId = 0;
    let lastPerf = performance.now();
    let seenPassSeq = stateRef.current.passSeq;
    let flightStartPerf = 0;
    let flightFrom = { x: 0, z: 0 };
    let flightTo = { x: 0, z: 0 };
    let explodeStartPerf = 0;
    let wasExploding = false;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastPerf) / 1000));
      lastPerf = now;
      trackFrameRate(dt);

      const st = stateRef.current;

      // Detect bomb pass transition
      if (st.passSeq !== seenPassSeq) {
        seenPassSeq = st.passSeq;
        const fromPose = (st.prevHolderId && seatPoses.get(st.prevHolderId)) || { x: 0, z: 0, yaw: 0 };
        const toPose = seatPoses.get(st.holderId) || { x: 0, z: 0, yaw: 0 };
        flightFrom = { x: fromPose.x, z: fromPose.z };
        flightTo = { x: toPose.x, z: toPose.z };
        flightStartPerf = now;
      }

      const flightDurMs = st.lastPowerThrow ? 240 : 340;
      const flightElapsed = now - flightStartPerf;
      const isFlying = flightStartPerf > 0 && flightElapsed < flightDurMs && st.phase === 'ACTIVE';

      // Detect explosion start
      if (st.phase === 'EXPLODING' && !wasExploding) {
        wasExploding = true;
        explodeStartPerf = now;
      } else if (st.phase !== 'EXPLODING' && wasExploding) {
        wasExploding = false;
      }

      const explodeAgeSec = wasExploding ? (now - explodeStartPerf) / 1000 : 0;

      // Animate all avatars
      for (const p of st.orderedPlayers) {
        const av = avatarHandles.get(p.id);
        const pose = seatPoses.get(p.id);
        if (!av || !pose) continue;

        const isHolder = p.id === st.holderId && st.phase !== 'GAME_OVER';
        if (p.eliminated) {
          av.group.scale.setScalar(0.8);
          av.group.position.set(pose.x * 1.08, -0.05, pose.z * 1.08);
          av.group.rotation.set(0.18, pose.yaw, 0.25);
          av.updateAnimation(false, dt, 0, 'RUN');
        } else {
          av.group.scale.setScalar(1.0);
          av.group.position.set(pose.x, 0, pose.z);
          av.group.rotation.set(0, pose.yaw, 0);
          const stumble = isHolder && st.phase === 'EXPLODING'
            ? Math.min(0.99, explodeAgeSec / 0.8)
            : 0;
          if (isHolder && st.phase === 'ACTIVE') {
            av.updateAnimation(true, dt, 1.0 + (1 - st.fuseRemainingRatio) * 0.55, 'RUN', { stumble });
          } else {
            av.updateAnimation(false, dt, 0, 'RUN', { stumble });
          }
        }
      }

      // Animate cartoon sizzling bomb
      const holderPose = seatPoses.get(st.holderId) || { x: 0, z: 0, yaw: 0 };
      const urgency = 1 - Math.max(0, Math.min(1, st.fuseRemainingRatio));
      const pulseSpeed = 5 + urgency * 18;
      const pulse = 0.5 + 0.5 * Math.sin((now / 1000) * pulseSpeed);

      if (st.phase === 'EXPLODING' || st.phase === 'GAME_OVER') {
        bomb.group.visible = false;
      } else {
        bomb.group.visible = true;
        if (isFlying) {
          const arcPos = sampleBombArcPosition(flightFrom, flightTo, flightElapsed / flightDurMs, st.lastPowerThrow);
          bomb.group.position.set(arcPos.x, arcPos.y, arcPos.z);
          bomb.group.rotation.x += dt * 14;
          bomb.group.rotation.y += dt * 10;
        } else {
          // Hover slightly in front of holder's hands, vibrating faster as fuse gets low
          const jitter = urgency > 0.5 ? (Math.sin(now * 0.08) * 0.03 * urgency) : 0;
          const forwardX = Math.sin(holderPose.yaw) * 0.42;
          const forwardZ = Math.cos(holderPose.yaw) * 0.42;
          bomb.group.position.set(
            holderPose.x + forwardX + jitter,
            0.96 + Math.sin(now * 0.01) * 0.05,
            holderPose.z + forwardZ
          );
          bomb.group.rotation.set(0, holderPose.yaw + now * 0.002, 0);
        }

        const scalePulse = 1 + urgency * 0.24 * pulse;
        bomb.group.scale.setScalar(scalePulse);
        bomb.bodyMat.emissive.setHex(urgency > 0.45 ? 0xe11d48 : 0xf97316);
        bomb.bodyMat.emissiveIntensity = urgency > 0.25 ? (0.15 + urgency * 0.85 * pulse) : 0;
        bomb.sparkMat.color.setHex(pulse > 0.5 ? 0xfef08a : 0xf97316);
        bomb.sparkMesh.scale.setScalar(0.85 + 0.65 * pulse);
      }

      // Animate explosion FX + subtle camera shake
      if (st.phase === 'EXPLODING' && explodeAgeSec < 1.1) {
        const t = explodeAgeSec / 1.1;
        blastSphere.visible = true;
        blastSphere.position.set(holderPose.x, 1.0, holderPose.z);
        blastSphere.scale.setScalar(0.5 + t * 2.8);
        blastMat.opacity = Math.max(0, (1 - t) * 0.88);
        blastMat.color.setHex(t < 0.3 ? 0xfef08a : 0xf97316);

        shockRing.visible = true;
        shockRing.position.set(holderPose.x, 0.08, holderPose.z);
        shockRing.scale.setScalar(0.6 + t * 3.8);
        ringMat.opacity = Math.max(0, (1 - t) * 0.9);

        const shakeAmp = (1 - t) * 0.22;
        camera.position.set(
          baseCamPos.x + Math.sin(now * 0.09) * shakeAmp,
          baseCamPos.y + Math.cos(now * 0.11) * shakeAmp * 0.7,
          baseCamPos.z
        );
      } else {
        blastSphere.visible = false;
        shockRing.visible = false;
        camera.position.copy(baseCamPos);
      }
      camera.lookAt(baseCamLook);

      renderer.render(scene, camera);

      // Project floating player overhead tags
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      for (const p of st.orderedPlayers) {
        const el = tagRefs.current[p.id];
        const pose = seatPoses.get(p.id);
        if (!el || !pose) continue;
        projVec.set(pose.x, p.eliminated ? 1.15 : 1.52, pose.z);
        projVec.project(camera);
        if (projVec.z < -1 || projVec.z > 1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = (projVec.x * 0.5 + 0.5) * cw;
        const sy = (-projVec.y * 0.5 + 0.5) * ch;
        el.style.opacity = '1';
        el.style.transform = `translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px) translate(-50%, -100%)`;
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      avatarHandles.forEach((av) => disposeObject3D(av.group));
      avatarHandles.clear();
      disposeObject3D(scene);
      cleanup();
    };
  }, [seatSignature, schoolShortName]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${className} rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 shadow-lg bg-sky-300 select-none`}
    >
      {/* Projected overhead tags + clickable 🎯 target buttons */}
      <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
        {orderedPlayers.map((p) => {
          const isHolder = p.id === holderId && phase !== 'GAME_OVER';
          const isTargetable = canAimTarget && !p.isMe && !p.eliminated && p.online !== false;
          const isTargeted = isTargetable && selectedTargetId === p.id;
          return (
            <div
              key={p.id}
              ref={(el) => {
                tagRefs.current[p.id] = el;
              }}
              style={{ opacity: 0 }}
              className="absolute top-0 left-0 flex flex-col items-center gap-0.5 whitespace-nowrap"
            >
              {isTargetable && onSelectTarget && (
                <button
                  type="button"
                  onClick={() => onSelectTarget(p.id)}
                  className={`pointer-events-auto px-2 py-0.5 rounded-full text-[10px] font-black shadow border cursor-pointer transition ${
                    isTargeted
                      ? 'bg-rose-500 text-white border-amber-300 scale-110'
                      : 'bg-white/90 text-slate-800 border-slate-300 hover:bg-amber-100'
                  }`}
                >
                  {isTargeted ? '🎯 LOCKED' : '🎯 AIM'}
                </button>
              )}
              <div
                className={`px-2 py-0.5 rounded-full text-[10px] font-black shadow border flex items-center gap-1 ${
                  isHolder
                    ? 'bg-rose-600 text-white border-amber-300'
                    : p.eliminated
                      ? 'bg-slate-800/60 text-slate-300 border-slate-600'
                      : 'bg-slate-900/80 text-white border-white/25'
                }`}
              >
                {isHolder && <span>💣</span>}
                {p.isCpu && !isHolder && <span>🤖</span>}
                <span className="max-w-[78px] truncate">{p.nickname}</span>
                <span>{p.eliminated ? '💀' : '❤️'.repeat(Math.max(0, p.hearts))}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Fuse status badge top-left */}
      <div className="absolute top-2 left-2 z-20 pointer-events-none flex items-center gap-1.5">
        <span
          className={`px-2.5 py-0.5 rounded-full font-black text-[11px] shadow border border-white/25 ${
            phase === 'EXPLODING'
              ? 'bg-orange-600 text-white'
              : fuseRemainingRatio < 0.35
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-slate-900/80 text-amber-300'
          }`}
        >
          {phase === 'EXPLODING'
            ? '💥 BOOM!'
            : lastPowerThrow
              ? '⚡ POWER THROW'
              : '💣 HOT POTATO'}
        </span>
      </div>
    </div>
  );
};
