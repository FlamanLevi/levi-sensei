import * as THREE from 'three';
import { disposeObject3D } from '@/utils/classroom3d';
import { buildPlayerAvatar, type PlayerAvatar } from '../models/playerAvatar';
import type { BuildingPlacementSpec } from '../townGenerator';
import type { MayorResidentSnapshot } from '../townBlueprint';
import { getResidentSidewalkPosition } from './mayorSimulation';

type BubbleKind = 'QUEST' | 'NOISE' | 'HAPPY' | 'NONE';

interface ResidentVisualEntry {
  snapshot: MayorResidentSnapshot;
  root: THREE.Group;
  avatar: PlayerAvatar;
  bubbleSprite: THREE.Sprite;
  bubbleKind: BubbleKind;
  x: number;
  z: number;
  baseYaw: number;
  currentYaw: number;
  celebrateTimer: number;
}

export interface MayorResidentLayer {
  group: THREE.Group;
  syncResidents: (
    residents: MayorResidentSnapshot[],
    placements: BuildingPlacementSpec[],
    celebrateIds?: string[]
  ) => void;
  update: (
    delta: number,
    elapsed: number,
    mayorPos: THREE.Vector3
  ) => MayorResidentSnapshot | null;
  pickResidentFromRay: (raycaster: THREE.Raycaster) => MayorResidentSnapshot | null;
  dispose: () => void;
}

const bubbleTextureCache = new Map<Exclude<BubbleKind, 'NONE'>, THREE.CanvasTexture>();

function getResidentBubbleTexture(kind: Exclude<BubbleKind, 'NONE'>): THREE.CanvasTexture {
  const existing = bubbleTextureCache.get(kind);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);

    // Speech bubble body
    const bg =
      kind === 'QUEST'
        ? '#f59e0b'
        : kind === 'NOISE'
        ? '#f43f5e'
        : '#10b981';
    const border = '#ffffff';

    ctx.fillStyle = border;
    ctx.beginPath();
    ctx.arc(64, 54, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(50, 90);
    ctx.lineTo(64, 114);
    ctx.lineTo(78, 90);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(64, 54, 37, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 50px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const symbol = kind === 'QUEST' ? '!' : kind === 'NOISE' ? '♫' : '★';
    ctx.fillText(symbol, 64, 56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isSharedResource: true };
  bubbleTextureCache.set(kind, tex);
  return tex;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Renders up to 16 interactive street-level town residents standing along their home sidewalks,
 * complete with floating MetropolisMania quest/mood bubbles, smooth turn-to-face behavior,
 * proximity highlight ring, and celebration jump animations.
 */
export function createMayorResidentLayer(): MayorResidentLayer {
  const group = new THREE.Group();
  group.name = 'Mayor_ResidentsLayer';

  const entries = new Map<string, ResidentVisualEntry>();

  // Shared proximity talk highlight ring on the ground
  const ringGeo = new THREE.RingGeometry(0.75, 1.02, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const talkRing = new THREE.Mesh(ringGeo, ringMat);
  talkRing.position.y = 0.2;
  talkRing.visible = false;
  group.add(talkRing);

  const resolveBubbleKind = (res: MayorResidentSnapshot, isCelebrating: boolean): BubbleKind => {
    if (isCelebrating) return 'HAPPY';
    if (res.activeQuestId === 'q_noise_relief') return 'NOISE';
    if (res.activeQuestId) return 'QUEST';
    return res.hearts >= 2 ? 'HAPPY' : 'NONE';
  };

  const syncResidents = (
    residents: MayorResidentSnapshot[],
    placements: BuildingPlacementSpec[],
    celebrateIds: string[] = []
  ) => {
    const incomingIds = new Set(residents.map((r) => r.id));
    const celebrateSet = new Set(celebrateIds);

    // Remove residents whose homes were demolished
    for (const [id, entry] of entries.entries()) {
      if (!incomingIds.has(id)) {
        group.remove(entry.root);
        disposeObject3D(entry.root);
        entries.delete(id);
      }
    }

    for (const res of residents) {
      const pos = getResidentSidewalkPosition(res, placements);
      let entry = entries.get(res.id);

      if (!entry) {
        const root = new THREE.Group();
        root.name = `Resident_${res.id}`;
        root.userData.residentId = res.id;

        const avatar = buildPlayerAvatar({
          shirtColor: res.shirtColor,
          shortsColor: res.shortsColor,
          hairColor: res.hairColor,
          capColor: res.capColor,
          headgear: res.headgear,
          showRandoseru: false,
        });
        avatar.group.scale.setScalar(1.06);
        root.add(avatar.group);

        const bubbleMat = new THREE.SpriteMaterial({
          map: getResidentBubbleTexture('QUEST'),
          transparent: true,
          depthTest: true,
        });
        const bubbleSprite = new THREE.Sprite(bubbleMat);
        bubbleSprite.position.set(0, 2.35, 0);
        bubbleSprite.scale.set(0.95, 0.95, 1);
        root.add(bubbleSprite);

        root.position.set(pos.x, 0.16, pos.z);
        root.rotation.y = pos.facingYaw;
        group.add(root);

        entry = {
          snapshot: res,
          root,
          avatar,
          bubbleSprite,
          bubbleKind: 'NONE',
          x: pos.x,
          z: pos.z,
          baseYaw: pos.facingYaw,
          currentYaw: pos.facingYaw,
          celebrateTimer: 0,
        };
        entries.set(res.id, entry);
      }

      entry.snapshot = res;
      entry.x = pos.x;
      entry.z = pos.z;
      entry.baseYaw = pos.facingYaw;
      entry.root.position.set(pos.x, 0.16, pos.z);

      if (celebrateSet.has(res.id)) {
        entry.celebrateTimer = 3.2;
      }

      const nextKind = resolveBubbleKind(res, entry.celebrateTimer > 0);
      if (nextKind !== entry.bubbleKind) {
        entry.bubbleKind = nextKind;
        if (nextKind === 'NONE') {
          entry.bubbleSprite.visible = false;
        } else {
          entry.bubbleSprite.visible = true;
          (entry.bubbleSprite.material as THREE.SpriteMaterial).map =
            getResidentBubbleTexture(nextKind);
          (entry.bubbleSprite.material as THREE.SpriteMaterial).needsUpdate = true;
        }
      }
    }
  };

  return {
    group,
    syncResidents,
    update: (delta: number, elapsed: number, mayorPos: THREE.Vector3) => {
      let closest: ResidentVisualEntry | null = null;
      let closestDist = 4.8; // meters

      let idx = 0;
      for (const entry of entries.values()) {
        idx++;
        const dx = mayorPos.x - entry.x;
        const dz = mayorPos.z - entry.z;
        const dist = Math.hypot(dx, dz);

        // Turn smoothly toward the Mayor when nearby
        const desiredYaw = dist < 7.0 ? Math.atan2(dx, dz) : entry.baseYaw;
        entry.currentYaw += shortestAngleDiff(entry.currentYaw, desiredYaw) * Math.min(1, delta * 7.0);
        entry.root.rotation.y = entry.currentYaw;

        // Celebration bounce vs gentle idle breathing
        if (entry.celebrateTimer > 0) {
          entry.celebrateTimer = Math.max(0, entry.celebrateTimer - delta);
          const hop = Math.abs(Math.sin(elapsed * 8.5 + idx)) * 0.42;
          entry.root.position.y = 0.16 + hop;
          entry.avatar.updateAnimation(true, delta, 0.9, 'WALK');
          if (entry.celebrateTimer === 0) {
            const nextKind = resolveBubbleKind(entry.snapshot, false);
            entry.bubbleKind = nextKind;
            entry.bubbleSprite.visible = nextKind !== 'NONE';
            if (nextKind !== 'NONE') {
              (entry.bubbleSprite.material as THREE.SpriteMaterial).map =
                getResidentBubbleTexture(nextKind);
              (entry.bubbleSprite.material as THREE.SpriteMaterial).needsUpdate = true;
            }
          }
        } else {
          entry.root.position.y = 0.16;
          entry.avatar.updateAnimation(false, delta, 0, 'WALK');
        }

        // Bobbing speech indicator sprite
        if (entry.bubbleSprite.visible) {
          const pulse = entry.bubbleKind === 'QUEST' || entry.bubbleKind === 'NOISE'
            ? 0.92 + Math.sin(elapsed * 4.2 + idx) * 0.1
            : 0.78;
          entry.bubbleSprite.position.y = 2.35 + Math.sin(elapsed * 3.2 + idx) * 0.12;
          entry.bubbleSprite.scale.set(pulse, pulse, 1);
        }

        if (dist < closestDist) {
          closestDist = dist;
          closest = entry;
        }
      }

      if (closest) {
        talkRing.visible = true;
        talkRing.position.set(closest.x, 0.2, closest.z);
        const s = 1.0 + Math.sin(elapsed * 5.0) * 0.08;
        talkRing.scale.set(s, s, 1);
        return closest.snapshot;
      }

      talkRing.visible = false;
      return null;
    },
    pickResidentFromRay: (raycaster: THREE.Raycaster) => {
      const targets: THREE.Object3D[] = [];
      for (const entry of entries.values()) {
        targets.push(entry.root);
      }
      if (targets.length === 0) return null;
      const hits = raycaster.intersectObjects(targets, true);
      if (hits.length === 0) return null;
      let curr: THREE.Object3D | null = hits[0].object;
      while (curr) {
        if (typeof curr.userData?.residentId === 'string') {
          return entries.get(curr.userData.residentId)?.snapshot ?? null;
        }
        curr = curr.parent;
      }
      return null;
    },
    dispose: () => {
      disposeObject3D(group);
      entries.clear();
    },
  };
}
