import * as THREE from 'three';
import { createContactShadowMesh } from '@/utils/classroom3d';
import { batchStaticMeshes } from '../staticBatcher';

export type PlayerPostureMode = 'WALK' | 'RUN' | 'BIKE' | 'KART' | 'HURDLE_JUMP';

export type PlayerHeadgearStyle = 'CAP' | 'HEADBAND' | 'NONE';

export interface PlayerAnimationFx {
  /** 0..1 normalized hurdle jump arc progress (0 = grounded) */
  jumpProgress?: number;
  /** 0..1 normalized mistype stumble progress (0 = none) */
  stumble?: number;
}

export interface PlayerAvatar {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  headGroup: THREE.Group;
  body: THREE.Group;
  updateAnimation: (
    isMoving: boolean,
    delta: number,
    speedRatio?: number,
    mode?: PlayerPostureMode,
    fx?: PlayerAnimationFx
  ) => void;
  resetAnimation: () => void;
}

export interface PlayerAvatarColors {
  shirtColor?: string | number;
  shortsColor?: string | number;
  shoeColor?: string | number;
  skinColor?: string | number;
  capColor?: string | number;
  randoColor?: string | number;
  hairColor?: string | number;
  headgear?: PlayerHeadgearStyle;
  showRandoseru?: boolean;
  outfit?: 'SCHOOL' | 'UNDOKAI_RED' | 'UNDOKAI_WHITE' | 'TRACK';
}

function colorToCss(c: string | number | undefined, fallback: string): string {
  if (typeof c === 'string') return c;
  if (typeof c === 'number') return `#${c.toString(16).padStart(6, '0')}`;
  return fallback;
}

/**
 * Generates an equirectangular character head texture so eyes, eyebrows, smile, rosy cheeks,
 * and nape hairline wrap organically onto the 3D sphere with zero floating boxes/planes.
 *
 * Three.js SphereGeometry UV convention (at rotation.y = 0):
 *   u = 0.25 -> +Z (dead-center front face), u increases left -> right across the face
 *   v = 0.50 -> equator (canvas y = H * 0.50)
 */
function createStudentFaceTexture(hairCss: string, skinCss = '#ffdfc4'): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Warm skin base
    ctx.fillStyle = skinCss;
    ctx.fillRect(0, 0, W, H);

    // Subtle warm chin / lower-cheek shading
    const cheekShade = ctx.createLinearGradient(0, H * 0.45, 0, H);
    cheekShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    cheekShade.addColorStop(1, 'rgba(130, 62, 32, 0.16)');
    ctx.fillStyle = cheekShade;
    ctx.fillRect(0, H * 0.45, W, H * 0.55);

    // Painted hair cap & back-of-head base so there are never bald gaps around the ears/nape
    ctx.fillStyle = hairCss;
    ctx.fillRect(0, 0, W, H * 0.34);
    // Back of head (u = 0.55..0.95 wraps around -Z, plus u = 0..0.06)
    ctx.fillRect(W * 0.48, H * 0.28, W * 0.52, H * 0.42);
    ctx.fillRect(0, H * 0.28, W * 0.04, H * 0.42);
    // Soft sideburn tapers around the ears (u ≈ 0.04..0.10 and u ≈ 0.40..0.48)
    ctx.beginPath();
    ctx.moveTo(W * 0.04, H * 0.32);
    ctx.quadraticCurveTo(W * 0.11, H * 0.44, W * 0.08, H * 0.58);
    ctx.lineTo(W * 0.03, H * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W * 0.48, H * 0.32);
    ctx.quadraticCurveTo(W * 0.39, H * 0.44, W * 0.42, H * 0.58);
    ctx.lineTo(W * 0.48, H * 0.58);
    ctx.closePath();
    ctx.fill();

    // Face center at u = 0.25 -> x = 128
    const cx = W * 0.25;
    const eyeY = H * 0.52;
    const eyeSpan = 26;

    // Soft radial rosy cheeks (no hard rectangular edges!)
    for (const side of [-1, 1]) {
      const bx = cx + side * 37;
      const by = H * 0.61;
      const g = ctx.createRadialGradient(bx, by, 2, bx, by, 14);
      g.addColorStop(0, 'rgba(244, 114, 150, 0.48)');
      g.addColorStop(0.6, 'rgba(244, 114, 150, 0.18)');
      g.addColorStop(1, 'rgba(244, 114, 150, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(bx, by, 15, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive Japanese-textbook oval eyes with upper lash arch & dual catchlights
    for (const side of [-1, 1]) {
      const ex = cx + side * eyeSpan;
      // Subtle white sclera outer rim
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 10.5, 13.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep warm espresso-navy iris
      ctx.fillStyle = '#1e1b2e';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 0.5, 8.2, 11.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm lower iris glow
      ctx.fillStyle = '#47365e';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 5.5, 5.2, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Upper curved eyelash line
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + 2, 11.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Dual bright catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 2.6, eyeY - 3.6, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 2.8, eyeY + 3.2, 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Friendly curved eyebrow
      ctx.strokeStyle = hairCss;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 9, eyeY - 19);
      ctx.quadraticCurveTo(ex, eyeY - 23, ex + 9, eyeY - 19);
      ctx.stroke();
    }

    // Tiny subtle nose shadow dot
    ctx.fillStyle = '#d49a74';
    ctx.beginPath();
    ctx.ellipse(cx, H * 0.585, 2.6, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cheerful curved smile!
    ctx.strokeStyle = '#9a4a3a';
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, H * 0.625, 11.5, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a charming, well-proportioned procedural 3D Japanese Elementary School Student
 * complete with expressive painted face, snugly-fitted yellow school cap (*Tsūgaku-bō*),
 * sculpted bangs, leather Randoseru backpack with visible chest straps & safety alarm,
 * collared polo shirt, grounded sneakers (sole flush at y=0), and walk/bike articulation.
 */
export function buildPlayerAvatar(colors?: PlayerAvatarColors): PlayerAvatar {
  const group = new THREE.Group();
  group.name = 'Player_Student';

  const hairCss = colorToCss(colors?.hairColor, '#272038');
  const skinCss = colorToCss(colors?.skinColor, '#ffdfc4');
  const faceTex = createStudentFaceTexture(hairCss, skinCss);

  const isUndokai = colors?.outfit === 'UNDOKAI_RED' || colors?.outfit === 'UNDOKAI_WHITE';
  const isTrack = colors?.outfit === 'TRACK';
  const isUndokaiRed = colors?.outfit === 'UNDOKAI_RED';
  const headgear: PlayerHeadgearStyle = colors?.headgear ?? 'CAP';
  const showRandoseru = colors?.showRandoseru ?? (!isUndokai && !isTrack);
  const effectiveCapColor =
    colors?.capColor ?? (isUndokai ? (isUndokaiRed ? 0xe11d48 : 0xf8fafc) : 0xfacc15);
  const effectiveShirtColor = colors?.shirtColor ?? (isUndokai ? 0xf8fafc : 0x2563eb);
  const effectiveShortsColor = colors?.shortsColor ?? 0x1e293b;
  const effectiveShoeColor =
    colors?.shoeColor ?? (isUndokai ? (isUndokaiRed ? 0xe11d48 : 0x3b82f6) : 0x334155);

  const skinMat = new THREE.MeshStandardMaterial({ color: colors?.skinColor ?? 0xffdfc4, roughness: 0.68, metalness: 0.0 });
  const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.62, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: colors?.hairColor ?? 0x272038, roughness: 0.72, metalness: 0.0 });
  const capMat = new THREE.MeshStandardMaterial({ color: effectiveCapColor, roughness: 0.58, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: effectiveShirtColor, roughness: 0.68, metalness: 0.0 });
  const collarWhiteMat = new THREE.MeshStandardMaterial({
    color: isUndokai ? (isUndokaiRed ? 0xe11d48 : 0x2563eb) : 0xf8fafc,
    roughness: 0.65,
    metalness: 0.0,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ color: effectiveShortsColor, roughness: 0.72, metalness: 0.0 });
  const randoMat = new THREE.MeshStandardMaterial({ color: colors?.randoColor ?? 0xb91c1c, roughness: 0.34, metalness: 0.10 });
  const randoBackPadMat = new THREE.MeshStandardMaterial({ color: 0xfef2f2, roughness: 0.70, metalness: 0.0 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.85 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.70, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: effectiveShoeColor,
    roughness: 0.65,
    metalness: 0.0,
  });

  const HIP_Y = 0.48; // Proportional elementary legs (~38% height), soles flush at y = 0.000
  const HEAD_CENTER_Y = 0.165;

  const body = new THREE.Group();
  body.name = 'Player_Body';

  // 1. Contoured Rounded Torso & Pelvis (local coordinates relative to hip pivot y = HIP_Y)
  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.146, 0.12, 14), shortsMat);
  shorts.scale.set(1.04, 1.0, 0.76);
  shorts.position.y = 0.025;
  const pelvisCap = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 8), shortsMat);
  pelvisCap.scale.set(1.02, 0.45, 0.74);
  pelvisCap.position.y = -0.025;
  body.add(shorts, pelvisCap);

  const torsoMain = new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.132, 0.34, 14), shirtMat);
  torsoMain.scale.set(1.06, 1.0, 0.74);
  torsoMain.position.y = 0.215;
  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.150, 14, 10), shirtMat);
  shoulderCap.scale.set(1.08, 0.44, 0.75);
  shoulderCap.position.y = 0.375;
  body.add(torsoMain, shoulderCap);

  // Crisp Collar & Chest Badge/Bib
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 8, 16), collarWhiteMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, 0.415, 0.005);
  body.add(collarRing);

  if (isUndokai) {
    const bibFrame = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.152, 0.016), collarWhiteMat);
    bibFrame.position.set(0, 0.235, 0.106);
    const bibInner = new THREE.Mesh(new THREE.BoxGeometry(0.130, 0.130, 0.018), sockMat);
    bibInner.position.set(0, 0.235, 0.108);
    body.add(bibFrame, bibInner);
  } else if (isTrack) {
    // Sporty athletic chest & back racing stripe + front/back bib squares
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.142, 0.055, 14), collarWhiteMat);
    stripe.scale.set(1.065, 1.0, 0.745);
    stripe.position.y = 0.245;
    const bibFront = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.115, 0.016), sockMat);
    bibFront.position.set(0, 0.235, 0.108);
    const bibBack = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.115, 0.016), sockMat);
    bibBack.position.set(0, 0.235, -0.108);
    body.add(stripe, bibFront, bibBack);
  } else {
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.016), collarWhiteMat);
    placket.position.set(0, 0.335, 0.104);
    const nameBadge = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.038, 0.014), capMat);
    nameBadge.position.set(-0.070, 0.315, 0.102);
    body.add(placket, nameBadge);
  }

  if (showRandoseru) {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.032, 14), hairMat);
    belt.scale.set(1.05, 1.0, 0.76);
    belt.position.y = 0.075;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.02), brassMat);
    buckle.position.set(0, 0.075, 0.114);
    body.add(belt, buckle);

    // 2. Authentic Leather Randoseru Backpack (-Z) with Visible Front Shoulder Straps!
    const randoGroup = new THREE.Group();
    randoGroup.position.set(0, 0.22, -0.175);

    const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.29, 0.025), randoBackPadMat);
    backPad.position.set(0, 0, 0.068);
    const randoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.31, 0.13), randoMat);
    const flapTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.244, 12, 1, false, 0, Math.PI),
      randoMat
    );
    flapTop.rotation.z = Math.PI / 2;
    flapTop.position.set(0, 0.155, 0);
    const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.04, 0.02), brassMat);
    lockPlate.position.set(0, -0.125, -0.068);
    const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.035, 0.012), capMat);
    reflector.position.set(0, -0.055, -0.068);
    const sideHook = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 6, 10), brassMat);
    sideHook.position.set(0.125, 0.035, 0);
    const alarmCharm = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), capMat);
    alarmCharm.position.set(0.134, -0.01, 0);
    randoGroup.add(backPad, randoMesh, flapTop, lockPlate, reflector, sideHook, alarmCharm);
    body.add(randoGroup);

    // Over-the-shoulder straps wrapping onto the front of the polo shirt (+Z) with brass D-rings
    [-0.092, 0.092].forEach((sx) => {
      const topArch = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.23), randoMat);
      topArch.position.set(sx, 0.415, 0.0);
      const frontStrap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.32, 0.024), randoMat);
      frontStrap.position.set(sx, 0.245, 0.108);
      const dRing = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.028), brassMat);
      dRing.position.set(sx, 0.285, 0.114);
      body.add(topArch, frontStrap, dRing);
    });
  }

  // Batch rigid torso parts while detached at identity (0, 0, 0) BEFORE positioning or attaching limbs
  batchStaticMeshes(body, [], { ignoreShadowFlags: true, bakeVertexColors: true });
  body.position.set(0, HIP_Y, 0);
  group.add(body);

  // 3. Independent Stabilized Head (pivoting at neck base y = 0.42 inside body -> world head center ~1.065m)
  const headGroup = new THREE.Group();
  headGroup.name = 'Player_Head';

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.09, 10), skinMat);
  neck.position.set(0, 0.025, 0);
  headGroup.add(neck);

  // Smoothly proportioned head sphere (u=0.25 faces +Z directly)
  const headGeo = new THREE.SphereGeometry(0.165, 20, 16);
  headGeo.scale(1.0, 0.96, 0.95);
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.set(0, HEAD_CENTER_Y, 0);
  headGroup.add(head);

  // Rounded Ears
  [-0.160, 0.160].forEach((earX) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), skinMat);
    ear.scale.set(0.55, 1.0, 0.8);
    ear.position.set(earX, HEAD_CENTER_Y - 0.01, -0.005);
    headGroup.add(ear);
  });

  // Natural Curved Layered Bangs & Back-Nape Hair Tufts (tucked cleanly under the cap rim!)
  const bangTufts: Array<[number, number, number, number, number]> = [
    [-0.083, HEAD_CENTER_Y + 0.049, 0.124, 0.034, 0.25],
    [-0.031, HEAD_CENTER_Y + 0.055, 0.138, 0.035, 0.08],
    [0.027, HEAD_CENTER_Y + 0.055, 0.139, 0.035, -0.06],
    [0.081, HEAD_CENTER_Y + 0.049, 0.124, 0.033, -0.25],
  ];
  for (const [bx, by, bz, br, rotZ] of bangTufts) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(br, 10, 8), hairMat);
    tuft.scale.set(1.12, 0.62, 0.46);
    tuft.position.set(bx, by, bz);
    tuft.rotation.z = rotZ;
    headGroup.add(tuft);
  }
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.169, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  backHair.rotation.x = -0.38;
  backHair.position.set(0, HEAD_CENTER_Y + 0.008, -0.014);
  headGroup.add(backHair);

  let ribbonPivot: THREE.Group | null = null;

  if (headgear === 'CAP') {
    // Snugly-fitted Elementary Cap (*Tsūgaku-bō*) sitting cleanly over the hair crown
    const capGroup = new THREE.Group();
    capGroup.position.set(0, HEAD_CENTER_Y + 0.052, -0.004);
    capGroup.rotation.x = -0.10; // Slight natural jaunty tilt so eyes & bangs read cleanly

    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.181, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      capMat
    );
    capDome.scale.set(1.01, 0.88, 0.99);
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.180, 0.184, 0.024, 18), collarWhiteMat);
    capBand.position.set(0, 0.014, 0);
    const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), brassMat);
    capButton.position.set(0, 0.162, 0);

    // Curved baseball-style front visor protruding smoothly from the cap band
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.016, 16), capMat);
    visor.scale.set(0.95, 1.0, 0.75);
    visor.position.set(0, 0.005, 0.106);
    visor.rotation.x = 0.16;

    capGroup.add(capDome, capBand, capButton, visor);
    headGroup.add(capGroup);
  } else {
    // Full smooth hair crown dome so HEADBAND and NONE styles look complete from all angles
    const crownHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.173, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    crownHair.scale.set(1.01, 0.94, 0.98);
    crownHair.position.set(0, HEAD_CENTER_Y + 0.016, -0.004);
    headGroup.add(crownHair);

    // Extra side bangs framing the face nicely
    [-0.116, 0.116].forEach((bx) => {
      const sideTuft = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), hairMat);
      sideTuft.scale.set(0.65, 1.15, 0.55);
      sideTuft.position.set(bx, HEAD_CENTER_Y + 0.025, 0.093);
      headGroup.add(sideTuft);
    });

    if (headgear === 'HEADBAND') {
      // Sporty Japanese Undokai hachimaki headband with separate fluttering ribbon pivot
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.163, 0.022, 8, 22),
        capMat
      );
      band.rotation.x = Math.PI / 2 - 0.12;
      band.scale.set(1.0, 0.96, 1.0);
      band.position.set(0, HEAD_CENTER_Y + 0.056, 0.0);

      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), capMat);
      knot.position.set(0, HEAD_CENTER_Y + 0.046, -0.166);
      headGroup.add(band, knot);
    }
  }

  batchStaticMeshes(headGroup, [], { ignoreShadowFlags: true, bakeVertexColors: true });
  headGroup.position.set(0, 0.42, 0.005);
  body.add(headGroup);

  if (headgear === 'HEADBAND') {
    ribbonPivot = new THREE.Group();
    ribbonPivot.name = 'Player_HeadbandRibbon';
    [-1, 1].forEach((side) => {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.15, 0.012), capMat);
      tail.position.set(side * 0.032, -0.075, -0.012);
      tail.rotation.set(0.18, 0, side * 0.26);
      ribbonPivot!.add(tail);
    });
    batchStaticMeshes(ribbonPivot, [], { ignoreShadowFlags: true, bakeVertexColors: true });
    ribbonPivot.position.set(0, HEAD_CENTER_Y + 0.046, -0.168);
    ribbonPivot.rotation.set(0.12, 0, 0);
    headGroup.add(ribbonPivot);
  }

  // 4. Two-Segment Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm + Hand)
  function createArm(isLeft: boolean) {
    const armPivot = new THREE.Group();
    armPivot.name = isLeft ? 'Player_LeftArm' : 'Player_RightArm';
    const sign = isLeft ? -1 : 1;

    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), shirtMat);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.105, 10), shirtMat);
    sleeve.position.set(0, -0.052, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.016, 10), collarWhiteMat);
    cuff.position.set(0, -0.105, 0);
    const upperArmSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.085, 10), skinMat);
    upperArmSkin.position.set(0, -0.145, 0);
    armPivot.add(shoulderBall, sleeve, cuff, upperArmSkin);
    batchStaticMeshes(armPivot, [], { ignoreShadowFlags: true, bakeVertexColors: true });

    const elbowPivot = new THREE.Group();
    elbowPivot.name = isLeft ? 'Player_LeftElbow' : 'Player_RightElbow';
    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), skinMat);
    const forearmSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.145, 10), skinMat);
    forearmSkin.position.set(0, -0.072, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
    hand.scale.set(0.85, 1.05, 1.15);
    hand.position.set(0, -0.162, 0.008);
    elbowPivot.add(elbowBall, forearmSkin, hand);
    batchStaticMeshes(elbowPivot, [], { ignoreShadowFlags: true, bakeVertexColors: true });
    elbowPivot.position.set(0, -0.185, 0);
    elbowPivot.rotation.x = -0.15;

    armPivot.add(elbowPivot);
    armPivot.position.set(sign * 0.188, 0.365, 0);
    armPivot.rotation.z = sign * 0.08;
    return { armPivot, elbowPivot };
  }

  const { armPivot: leftArm, elbowPivot: leftElbow } = createArm(true);
  const { armPivot: rightArm, elbowPivot: rightElbow } = createArm(false);
  body.add(leftArm);
  body.add(rightArm);

  // 5. Two-Segment Articulated Legs (Hip -> Thigh -> Knee -> Shin + Running Sneaker)
  // Exact metric chain: HIP_Y (0.48) - knee y (0.22) - sole bottom (0.26) = 0.000m flush!
  function createLeg(isLeft: boolean) {
    const legPivot = new THREE.Group();
    legPivot.name = isLeft ? 'Player_LeftLeg' : 'Player_RightLeg';
    const sign = isLeft ? -1 : 1;

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), shortsMat);
    const shortsLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.135, 10), shortsMat);
    shortsLeg.position.set(0, -0.062, 0);
    const thighSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.041, 0.115, 10), skinMat);
    thighSkin.position.set(0, -0.165, 0);
    legPivot.add(hipCap, shortsLeg, thighSkin);
    batchStaticMeshes(legPivot, [], { ignoreShadowFlags: true, bakeVertexColors: true });

    const kneePivot = new THREE.Group();
    kneePivot.name = isLeft ? 'Player_LeftKnee' : 'Player_RightKnee';
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.041, 10, 8), skinMat);
    const calfSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.036, 0.10, 10), skinMat);
    calfSkin.position.set(0, -0.05, -0.004);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.095, 10), sockMat);
    sock.position.set(0, -0.135, 0);
    const sockStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0435, 0.0435, 0.015, 10), shirtMat);
    sockStripe.position.set(0, -0.102, 0);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.068, 0.145), shoeMat);
    shoe.position.set(0, -0.212, 0.015);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), shoeMat);
    toeCap.scale.set(1.0, 0.68, 1.15);
    toeCap.position.set(0, -0.220, 0.088);
    const laceStrap = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.018, 0.044), sockMat);
    laceStrap.position.set(0, -0.185, 0.036);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.024, 0.195), sockMat);
    sole.position.set(0, -0.248, 0.034); // bottom = -0.260 -> world y = 0.000!
    kneePivot.add(kneeCap, calfSkin, sock, sockStripe, shoe, toeCap, laceStrap, sole);
    batchStaticMeshes(kneePivot, [], { ignoreShadowFlags: true, bakeVertexColors: true });
    kneePivot.position.set(0, -0.22, 0);

    legPivot.add(kneePivot);
    legPivot.position.set(sign * 0.085, HIP_Y, 0);
    return { legPivot, kneePivot };
  }

  const { legPivot: leftLeg, kneePivot: leftKnee } = createLeg(true);
  const { legPivot: rightLeg, kneePivot: rightKnee } = createLeg(false);
  group.add(leftLeg);
  group.add(rightLeg);

  // Enable castShadow on all articulated avatar meshes (not contact shadow)
  for (const root of [body, leftLeg, rightLeg]) {
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) m.castShadow = true;
    });
  }

  // 6. Soft Pre-Baked Ground Contact Shadow Mesh (0 shadow map cost)
  const shadowMesh = createContactShadowMesh(0.42, 0.42, 0.52);
  shadowMesh.position.y = 0.008;
  group.add(shadowMesh);

  let walkPhase = 0;
  const shadowMat = shadowMesh.material as THREE.MeshBasicMaterial;
  const BASE_SHADOW_OPACITY = 0.52;

  // Joint angle sign conventions (+Z forward, limbs hang -Y, right-hand rule around +X):
  //   Hip/Shoulder rotation.x < 0 -> swings FORWARD (+Z)
  //   Knee rotation.x >= 0 ALWAYS  -> shin folds BACKWARD (never hyperextends)
  //   Elbow rotation.x <= 0 ALWAYS -> forearm folds FORWARD toward chest/chin
  function evalRunLeg(ph: number, s: number): { hipX: number; kneeX: number } {
    const hipAmp = 0.45 + 0.55 * s;
    const hipX = Math.sin(ph) * hipAmp - 0.10 * s - 0.08 * Math.cos(2 * ph) * s;
    const swingFold = Math.pow(0.5 + 0.5 * Math.sin(ph - 0.30 * Math.PI), 1.35);
    const stanceFlex = Math.pow(0.5 + 0.5 * Math.cos(ph - 0.05 * Math.PI), 2.5);
    const kneeX = Math.max(
      0,
      0.12 + 0.06 * s + swingFold * (0.72 + 0.85 * s) + stanceFlex * (0.18 + 0.08 * s)
    );
    return { hipX, kneeX };
  }

  function evalRunArm(ph: number, sign: number, s: number): { x: number; y: number; z: number; elbowX: number } {
    const armAmp = 0.42 + 0.55 * s;
    const x = -Math.sin(ph) * armAmp + 0.08 * s;
    const forwardDrive = 0.5 + 0.5 * Math.sin(ph);
    const elbowX = -(0.85 + 0.40 * s) - forwardDrive * (0.28 + 0.42 * s);
    const y = -sign * forwardDrive * 0.14 * s;
    const z = sign * (0.06 + 0.06 * s);
    return { x, y, z, elbowX };
  }

  function updateAnimation(
    isMoving: boolean,
    delta: number,
    speedRatio: number = 1.0,
    mode: PlayerPostureMode = 'WALK',
    fx?: PlayerAnimationFx
  ) {
    if (mode === 'KART') {
      body.visible = false;
      leftLeg.visible = false;
      rightLeg.visible = false;
      shadowMesh.visible = false;
      return;
    }

    body.visible = true;
    leftLeg.visible = true;
    rightLeg.visible = true;
    shadowMesh.visible = true;

    if (mode === 'BIKE') {
      if (isMoving) {
        walkPhase += delta * 10.0 * speedRatio;
      }
      shadowMesh.position.y = 0.008;
      shadowMesh.scale.setScalar(1);
      if (shadowMat && 'opacity' in shadowMat) shadowMat.opacity = BASE_SHADOW_OPACITY;
      body.position.set(0, 0.65, -0.14);
      body.rotation.set(0.22, 0, 0);
      headGroup.rotation.set(-0.18, 0, 0);
      leftArm.rotation.set(-0.92, 0, -0.06);
      rightArm.rotation.set(-0.92, 0, 0.06);
      leftElbow.rotation.x = -0.38;
      rightElbow.rotation.x = -0.38;
      const lPedal = isMoving ? Math.sin(walkPhase) : 0.25;
      const rPedal = -lPedal;
      leftLeg.position.set(-0.085, 0.63, -0.12);
      rightLeg.position.set(0.085, 0.63, -0.12);
      leftLeg.rotation.set(-0.82 + 0.34 * lPedal, 0, 0);
      rightLeg.rotation.set(-0.82 + 0.34 * rPedal, 0, 0);
      leftKnee.rotation.x = Math.max(0.45, 0.92 - 0.42 * lPedal);
      rightKnee.rotation.x = Math.max(0.45, 0.92 - 0.42 * rPedal);
      if (ribbonPivot) ribbonPivot.rotation.set(0.32, 0, 0);
      return;
    }

    const jumpT = fx?.jumpProgress ?? 0;
    if (jumpT > 0 && jumpT < 1) {
      const arc = Math.sin(Math.PI * jumpT);
      const jumpY = 4 * 0.72 * jumpT * (1 - jumpT); // peaks at 0.72m to clear 0.58m hurdles
      const leadAttack = Math.sin(Math.PI * Math.min(1, jumpT * 1.15));
      const trailTuck = Math.sin(Math.PI * Math.max(0, (jumpT - 0.1) / 0.9));

      body.position.set(0, HIP_Y + jumpY, 0);
      body.rotation.set(0.36 * arc, -0.18 * arc, 0);
      headGroup.rotation.set(-0.26 * arc, 0.15 * arc, 0);

      leftLeg.position.set(-0.085, HIP_Y + jumpY, 0);
      rightLeg.position.set(0.085, HIP_Y + jumpY, 0);
      // Lead leg kicks forward extended over the bar; trail leg tucks tight behind
      rightLeg.rotation.set(-1.35 * leadAttack, 0, 0);
      rightKnee.rotation.x = Math.max(0.12, (0.22 + 0.38 * (1 - arc)) * arc);
      leftLeg.rotation.set(0.65 * trailTuck, 0, -0.30 * trailTuck);
      leftKnee.rotation.x = Math.max(0, 1.65 * trailTuck);

      // Opposite arm drive with bent elbows
      leftArm.rotation.set(-1.25 * arc, 0, -0.08);
      leftElbow.rotation.x = -1.25 * arc;
      rightArm.rotation.set(0.85 * arc, 0, 0.08);
      rightElbow.rotation.x = -1.45 * arc;
      if (ribbonPivot) ribbonPivot.rotation.set(0.75 * arc, 0, 0);

      // Ground contact shadow stays pinned at y=0.008 and shrinks/fades with height
      shadowMesh.position.y = 0.008;
      shadowMesh.scale.setScalar(1 - 0.35 * arc);
      if (shadowMat && 'opacity' in shadowMat) {
        shadowMat.opacity = BASE_SHADOW_OPACITY * (1 - 0.45 * arc);
      }
      return;
    }

    shadowMesh.position.y = 0.008;
    if (shadowMat && 'opacity' in shadowMat) shadowMat.opacity = BASE_SHADOW_OPACITY;

    const stumbleT = fx?.stumble ?? 0;
    const hasStumble = stumbleT > 0 && stumbleT < 1;
    const stumbleHop = hasStumble ? 0.06 * Math.sin(stumbleT * Math.PI) : 0;
    const stumbleWobble = hasStumble ? Math.sin(stumbleT * Math.PI * 3) * 0.14 : 0;

    if (isMoving && speedRatio > 0.04) {
      if (mode === 'RUN') {
        const s = Math.min(1.0, Math.max(0.0, (speedRatio - 0.1) / 1.35));
        walkPhase += delta * (6.2 + 5.2 * speedRatio);

        const lLeg = evalRunLeg(walkPhase, s);
        const rLeg = evalRunLeg(walkPhase + Math.PI, s);
        leftLeg.rotation.set(lLeg.hipX, 0, 0);
        leftKnee.rotation.x = lLeg.kneeX;
        rightLeg.rotation.set(rLeg.hipX, 0, 0);
        rightKnee.rotation.x = rLeg.kneeX;

        const lArm = evalRunArm(walkPhase, -1, s);
        const rArm = evalRunArm(walkPhase + Math.PI, 1, s);
        leftArm.rotation.set(lArm.x, lArm.y, lArm.z);
        leftElbow.rotation.x = lArm.elbowX;
        rightArm.rotation.set(rArm.x, rArm.y, rArm.z);
        rightElbow.rotation.x = rArm.elbowX;

        const flightWave = -Math.cos(2 * walkPhase - 0.35);
        const bounceY = (0.015 + 0.048 * s) * flightWave + 0.022 * s;
        const hipWorldY = HIP_Y + bounceY + stumbleHop;
        body.position.set(0, hipWorldY, 0);
        leftLeg.position.set(-0.085, hipWorldY, 0);
        rightLeg.position.set(0.085, hipWorldY, 0);
        shadowMesh.scale.setScalar(1 - Math.max(0, bounceY) * 1.4);

        const leanForward = 0.08 + 0.20 * s;
        const torsoTwist = Math.sin(walkPhase) * (0.06 + 0.12 * s);
        const torsoRoll = Math.sin(walkPhase) * (0.025 + 0.035 * s);
        body.rotation.set(leanForward, torsoTwist, torsoRoll + stumbleWobble);
        headGroup.rotation.set(
          -leanForward * 0.65 + Math.sin(walkPhase * 2) * 0.03 * s,
          -torsoTwist * 0.85,
          -(torsoRoll + stumbleWobble * 0.5) * 0.6
        );
        if (ribbonPivot) {
          ribbonPivot.rotation.set(
            0.32 + 0.58 * s + Math.sin(walkPhase * 2) * 0.16,
            Math.sin(walkPhase * 1.5) * 0.18,
            0
          );
        }
      } else {
        // WALK: relaxed elementary school stride with natural knee & elbow flex
        const amp = Math.min(1.0, Math.max(0.25, speedRatio));
        walkPhase += delta * 7.5 * speedRatio;

        const lSwing = Math.sin(walkPhase);
        const rSwing = -lSwing;
        leftLeg.rotation.set(lSwing * 0.42 * amp, 0, 0);
        rightLeg.rotation.set(rSwing * 0.42 * amp, 0, 0);
        leftKnee.rotation.x = Math.max(
          0,
          0.06 + Math.pow(0.5 + 0.5 * Math.sin(walkPhase - 0.32 * Math.PI), 1.6) * 0.62 * amp
        );
        rightKnee.rotation.x = Math.max(
          0,
          0.06 + Math.pow(0.5 + 0.5 * Math.sin(walkPhase + Math.PI - 0.32 * Math.PI), 1.6) * 0.62 * amp
        );

        leftArm.rotation.set(-lSwing * 0.38 * amp, 0, -0.08);
        rightArm.rotation.set(-rSwing * 0.38 * amp, 0, 0.08);
        leftElbow.rotation.x = -0.16 - (0.5 + 0.5 * Math.sin(walkPhase)) * 0.32 * amp;
        rightElbow.rotation.x = -0.16 - (0.5 + 0.5 * Math.sin(walkPhase + Math.PI)) * 0.32 * amp;

        const bounceY = Math.abs(Math.sin(walkPhase)) * 0.022 * amp;
        const hipWorldY = HIP_Y + bounceY + stumbleHop;
        body.position.set(0, hipWorldY, 0);
        leftLeg.position.set(-0.085, hipWorldY, 0);
        rightLeg.position.set(0.085, hipWorldY, 0);
        shadowMesh.scale.setScalar(1 - Math.max(0, bounceY) * 1.1);

        const torsoTwist = Math.sin(walkPhase) * 0.05 * amp;
        const torsoRoll = Math.sin(walkPhase) * 0.018 * amp;
        body.rotation.set(0.03, torsoTwist, torsoRoll + stumbleWobble);
        headGroup.rotation.set(-0.02, -torsoTwist * 0.8, -(torsoRoll + stumbleWobble * 0.5) * 0.5);
        if (ribbonPivot) {
          ribbonPivot.rotation.set(0.18 + Math.sin(walkPhase * 2) * 0.08, Math.sin(walkPhase) * 0.08, 0);
        }
      }
    } else {
      const alpha = 1 - Math.exp(-12 * delta);
      walkPhase += delta * 2.2;
      const idleBreath = Math.sin(walkPhase) * 0.008;
      const targetHipY = HIP_Y + idleBreath + stumbleHop;
      shadowMesh.scale.setScalar(1);

      leftLeg.position.y = THREE.MathUtils.lerp(leftLeg.position.y, HIP_Y + stumbleHop, alpha);
      rightLeg.position.y = THREE.MathUtils.lerp(rightLeg.position.y, HIP_Y + stumbleHop, alpha);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, alpha);
      leftLeg.rotation.z = THREE.MathUtils.lerp(leftLeg.rotation.z, 0, alpha);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, alpha);
      rightLeg.rotation.z = THREE.MathUtils.lerp(rightLeg.rotation.z, 0, alpha);
      leftKnee.rotation.x = THREE.MathUtils.lerp(leftKnee.rotation.x, 0.04, alpha);
      rightKnee.rotation.x = THREE.MathUtils.lerp(rightKnee.rotation.x, 0.04, alpha);

      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, alpha);
      leftArm.rotation.y = THREE.MathUtils.lerp(leftArm.rotation.y, 0, alpha);
      leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, -0.08, alpha);
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, 0, alpha);
      rightArm.rotation.y = THREE.MathUtils.lerp(rightArm.rotation.y, 0, alpha);
      rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, 0.08, alpha);
      leftElbow.rotation.x = THREE.MathUtils.lerp(leftElbow.rotation.x, -0.18, alpha);
      rightElbow.rotation.x = THREE.MathUtils.lerp(rightElbow.rotation.x, -0.18, alpha);

      body.position.y = THREE.MathUtils.lerp(body.position.y, targetHipY, alpha);
      body.position.z = THREE.MathUtils.lerp(body.position.z, 0, alpha);
      body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, 0, alpha);
      body.rotation.y = THREE.MathUtils.lerp(body.rotation.y, 0, alpha);
      body.rotation.z = hasStumble
        ? stumbleWobble
        : THREE.MathUtils.lerp(body.rotation.z, 0, alpha);

      headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, Math.sin(walkPhase * 0.5) * 0.02, alpha);
      headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, 0, alpha);
      headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, 0, alpha);
      if (ribbonPivot) {
        ribbonPivot.rotation.x = THREE.MathUtils.lerp(ribbonPivot.rotation.x, 0.12, alpha);
        ribbonPivot.rotation.y = THREE.MathUtils.lerp(ribbonPivot.rotation.y, 0, alpha);
      }
    }
  }

  function resetAnimation() {
    walkPhase = 0;
    body.visible = true;
    leftLeg.visible = true;
    rightLeg.visible = true;
    shadowMesh.visible = true;
    shadowMesh.position.y = 0.008;
    shadowMesh.scale.setScalar(1);
    if (shadowMat && 'opacity' in shadowMat) shadowMat.opacity = BASE_SHADOW_OPACITY;
    leftLeg.position.set(-0.085, HIP_Y, 0);
    rightLeg.position.set(0.085, HIP_Y, 0);
    leftLeg.rotation.set(0, 0, 0);
    rightLeg.rotation.set(0, 0, 0);
    leftKnee.rotation.set(0, 0, 0);
    rightKnee.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, -0.08);
    rightArm.rotation.set(0, 0, 0.08);
    leftElbow.rotation.set(-0.15, 0, 0);
    rightElbow.rotation.set(-0.15, 0, 0);
    body.position.set(0, HIP_Y, 0);
    body.rotation.set(0, 0, 0);
    headGroup.rotation.set(0, 0, 0);
    if (ribbonPivot) ribbonPivot.rotation.set(0.12, 0, 0);
  }

  return {
    group,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    headGroup,
    body,
    updateAnimation,
    resetAnimation,
  };
}
