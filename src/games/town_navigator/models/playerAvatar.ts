import * as THREE from 'three';
import { createContactShadowMesh } from '@/utils/classroom3d';
import { batchStaticMeshes } from '../staticBatcher';

export type PlayerPostureMode = 'WALK' | 'RUN' | 'BIKE' | 'KART';

export interface PlayerAvatar {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  body: THREE.Group;
  updateAnimation: (
    isMoving: boolean,
    delta: number,
    speedRatio?: number,
    mode?: PlayerPostureMode
  ) => void;
  resetAnimation: () => void;
}

export interface PlayerAvatarColors {
  shirtColor?: string | number;
  capColor?: string | number;
  randoColor?: string | number;
  hairColor?: string | number;
  outfit?: 'SCHOOL' | 'UNDOKAI_RED' | 'UNDOKAI_WHITE';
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
function createStudentFaceTexture(hairCss: string): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Warm skin base
    ctx.fillStyle = '#ffdfc4';
    ctx.fillRect(0, 0, W, H);

    // Subtle warm chin / lower-cheek shading
    const cheekShade = ctx.createLinearGradient(0, H * 0.45, 0, H);
    cheekShade.addColorStop(0, 'rgba(244, 178, 138, 0)');
    cheekShade.addColorStop(1, 'rgba(229, 152, 114, 0.22)');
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
  const faceTex = createStudentFaceTexture(hairCss);

  const isUndokai = colors?.outfit === 'UNDOKAI_RED' || colors?.outfit === 'UNDOKAI_WHITE';
  const isUndokaiRed = colors?.outfit === 'UNDOKAI_RED';
  const effectiveCapColor =
    colors?.capColor ?? (isUndokai ? (isUndokaiRed ? 0xe11d48 : 0xf8fafc) : 0xfacc15);
  const effectiveShirtColor = colors?.shirtColor ?? (isUndokai ? 0xf8fafc : 0x2563eb);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffdfc4, roughness: 0.68, metalness: 0.0 });
  const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.62, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: colors?.hairColor ?? 0x272038, roughness: 0.72, metalness: 0.0 });
  const capMat = new THREE.MeshStandardMaterial({ color: effectiveCapColor, roughness: 0.58, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: effectiveShirtColor, roughness: 0.68, metalness: 0.0 });
  const collarWhiteMat = new THREE.MeshStandardMaterial({
    color: isUndokai ? (isUndokaiRed ? 0xe11d48 : 0x2563eb) : 0xf8fafc,
    roughness: 0.65,
    metalness: 0.0,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.0 });
  const randoMat = new THREE.MeshStandardMaterial({ color: colors?.randoColor ?? 0xb91c1c, roughness: 0.34, metalness: 0.10 });
  const randoBackPadMat = new THREE.MeshStandardMaterial({ color: 0xfef2f2, roughness: 0.70, metalness: 0.0 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.85 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.70, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: isUndokai ? (isUndokaiRed ? 0xe11d48 : 0x3b82f6) : 0x334155,
    roughness: 0.65,
    metalness: 0.0,
  });

  const HIP_Y = 0.38; // Sneakers touch y = 0.00 cleanly!

  const body = new THREE.Group();
  body.name = 'Player_Body';

  // 1. Contoured Rounded Torso (Polo Shirt + Collar + Placket + Name Badge, or Undokai Gym Shirt + Team Bib)
  const torsoMain = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.36, 14), shirtMat);
  torsoMain.scale.set(1.06, 1.0, 0.74);
  torsoMain.position.y = 0.64;
  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.152, 14, 10), shirtMat);
  shoulderCap.scale.set(1.08, 0.45, 0.75);
  shoulderCap.position.y = 0.81;
  body.add(torsoMain, shoulderCap);

  // Crisp Collar & Chest Badge/Bib
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 8, 16), collarWhiteMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, 0.855, 0.005);
  body.add(collarRing);

  if (isUndokai) {
    const bibFrame = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.155, 0.016), collarWhiteMat);
    bibFrame.position.set(0, 0.66, 0.112);
    const bibInner = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.132, 0.018), sockMat);
    bibInner.position.set(0, 0.66, 0.114);
    body.add(bibFrame, bibInner);
  } else {
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.016), collarWhiteMat);
    placket.position.set(0, 0.77, 0.106);
    const nameBadge = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.038, 0.014), capMat);
    nameBadge.position.set(-0.072, 0.75, 0.104);
    body.add(placket, nameBadge);
  }

  // Shorts / Pelvis + Belt
  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.148, 0.14, 14), shortsMat);
  shorts.scale.set(1.04, 1.0, 0.75);
  shorts.position.y = 0.43;
  body.add(shorts);

  if (!isUndokai) {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.156, 0.032, 14), hairMat);
    belt.scale.set(1.05, 1.0, 0.76);
    belt.position.y = 0.485;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.02), brassMat);
    buckle.position.set(0, 0.485, 0.115);
    body.add(belt, buckle);

    // 2. Authentic Leather Randoseru Backpack (-Z) with Visible Front Shoulder Straps!
    const randoGroup = new THREE.Group();
    randoGroup.position.set(0, 0.66, -0.175);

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
    [-0.095, 0.095].forEach((sx) => {
      const topArch = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.23), randoMat);
      topArch.position.set(sx, 0.855, 0.0);
      const frontStrap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.32, 0.024), randoMat);
      frontStrap.position.set(sx, 0.685, 0.112);
      const dRing = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.028), brassMat);
      dRing.position.set(sx, 0.72, 0.118);
      body.add(topArch, frontStrap, dRing);
    });
  }

  // 3. Proportioned Head, Textured Face, Sculpted Hair & Snug Yellow School Cap (*Tsūgaku-bō*)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.03, 0.005);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.09, 10), skinMat);
  neck.position.set(0, -0.15, 0);
  headGroup.add(neck);

  // Smoothly proportioned head sphere (u=0.25 faces +Z directly)
  const headGeo = new THREE.SphereGeometry(0.168, 20, 16);
  headGeo.scale(1.0, 0.96, 0.95);
  const head = new THREE.Mesh(headGeo, headMat);
  headGroup.add(head);

  // Rounded Ears
  [-0.162, 0.162].forEach((earX) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), skinMat);
    ear.scale.set(0.55, 1.0, 0.8);
    ear.position.set(earX, -0.01, -0.005);
    headGroup.add(ear);
  });

  // Natural Curved Layered Bangs & Back-Nape Hair Tufts (tucked cleanly under the cap rim!)
  const bangTufts: Array<[number, number, number, number, number]> = [
    [-0.084, 0.050, 0.126, 0.035, 0.25],
    [-0.032, 0.056, 0.140, 0.036, 0.08],
    [0.028, 0.056, 0.141, 0.036, -0.06],
    [0.082, 0.050, 0.126, 0.034, -0.25],
  ];
  for (const [bx, by, bz, br, rotZ] of bangTufts) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(br, 10, 8), hairMat);
    tuft.scale.set(1.12, 0.62, 0.46);
    tuft.position.set(bx, by, bz);
    tuft.rotation.z = rotZ;
    headGroup.add(tuft);
  }
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  backHair.rotation.x = -0.38;
  backHair.position.set(0, 0.008, -0.014);
  headGroup.add(backHair);

  // Snugly-fitted Yellow Elementary Cap (*Tsūgaku-bō*) sitting cleanly over the hair crown
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.052, -0.004);
  capGroup.rotation.x = -0.10; // Slight natural jaunty tilt so eyes & bangs read cleanly

  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.184, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
    capMat
  );
  capDome.scale.set(1.01, 0.88, 0.99);
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.183, 0.187, 0.024, 18), collarWhiteMat);
  capBand.position.set(0, 0.014, 0);
  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), brassMat);
  capButton.position.set(0, 0.164, 0);

  // Curved baseball-style front visor protruding smoothly from the cap band
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.168, 0.016, 16), capMat);
  visor.scale.set(0.95, 1.0, 0.75);
  visor.position.set(0, 0.005, 0.108);
  visor.rotation.x = 0.16;

  capGroup.add(capDome, capBand, capButton, visor);
  headGroup.add(capGroup);

  body.add(headGroup);

  // Batch rigid body parts while detached at identity (0, 0, 0) BEFORE attaching articulated arms
  batchStaticMeshes(body, [], { ignoreShadowFlags: true, bakeVertexColors: true });
  body.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) m.castShadow = true;
  });
  group.add(body);

  // 4. Contoured Arms with Rounded Shoulder Caps (Pivoting at shoulders: y = 0.80)
  function createArm(isLeft: boolean) {
    const armPivot = new THREE.Group();
    armPivot.name = isLeft ? 'Player_LeftArm' : 'Player_RightArm';
    const sign = isLeft ? -1 : 1;

    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), shirtMat);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.058, 0.11, 10), shirtMat);
    sleeve.position.set(0, -0.055, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.060, 0.018, 10), collarWhiteMat);
    cuff.position.set(0, -0.11, 0);
    const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.034, 0.21, 10), skinMat);
    armMesh.position.set(0, -0.195, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    hand.position.set(0, -0.31, 0);
    armPivot.add(shoulderBall, sleeve, cuff, armMesh, hand);

    batchStaticMeshes(armPivot, [], { ignoreShadowFlags: true, bakeVertexColors: true });
    armPivot.position.set(sign * 0.195, 0.80, 0);
    armPivot.rotation.z = sign * 0.08;
    return armPivot;
  }

  const leftArm = createArm(true);
  const rightArm = createArm(false);
  body.add(leftArm);
  body.add(rightArm);

  // 5. Contoured Legs & Grounded Sneakers (Pivoting at hips: y = HIP_Y = 0.38 -> soles touch y = 0.00!)
  function createLeg(isLeft: boolean) {
    const legPivot = new THREE.Group();
    legPivot.name = isLeft ? 'Player_LeftLeg' : 'Player_RightLeg';
    const sign = isLeft ? -1 : 1;

    const legTop = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.060, 0.10, 10), shortsMat);
    legTop.position.set(0, -0.045, 0);
    const skinLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.12, 10), skinMat);
    skinLeg.position.set(0, -0.145, 0);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.044, 0.10, 10), sockMat);
    sock.position.set(0, -0.24, 0);
    const sockStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 10), shirtMat);
    sockStripe.position.set(0, -0.205, 0);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.082, 0.155), shoeMat);
    shoe.position.set(0, -0.325, 0.02);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), shoeMat);
    toeCap.scale.set(1.0, 0.74, 1.0);
    toeCap.position.set(0, -0.33, 0.09);
    const laceStrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.048), sockMat);
    laceStrap.position.set(0, -0.292, 0.04);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.024, 0.185), sockMat);
    sole.position.set(0, -0.368, 0.032); // bottom = -0.380 -> world y = 0.000!
    legPivot.add(legTop, skinLeg, sock, sockStripe, shoe, toeCap, laceStrap, sole);

    batchStaticMeshes(legPivot, [], { ignoreShadowFlags: true, bakeVertexColors: true });
    legPivot.position.set(sign * 0.088, HIP_Y, 0);
    return legPivot;
  }

  const leftLeg = createLeg(true);
  const rightLeg = createLeg(false);
  group.add(leftLeg);
  group.add(rightLeg);

  // 6. Soft Pre-Baked Ground Contact Shadow Mesh (0 shadow map cost)
  const shadowMesh = createContactShadowMesh(0.42, 0.42, 0.52);
  shadowMesh.position.y = 0.008;
  group.add(shadowMesh);

  let walkPhase = 0;

  function updateAnimation(
    isMoving: boolean,
    delta: number,
    speedRatio: number = 1.0,
    mode: PlayerPostureMode = 'WALK'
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
      body.position.set(0, 0.24, -0.14);
      body.rotation.set(0.18, 0, 0);
      leftArm.rotation.x = -1.05;
      rightArm.rotation.x = -1.05;
      const pedalOsc = isMoving ? Math.sin(walkPhase) * 0.42 : 0.18;
      leftLeg.position.set(-0.088, 0.56, -0.12);
      rightLeg.position.set(0.088, 0.56, -0.12);
      leftLeg.rotation.x = -0.55 + pedalOsc;
      rightLeg.rotation.x = -0.55 - pedalOsc;
      return;
    }

    leftLeg.position.set(-0.088, HIP_Y, 0);
    rightLeg.position.set(0.088, HIP_Y, 0);

    if (isMoving) {
      walkPhase += delta * 11.0 * speedRatio;

      const legAngle = Math.sin(walkPhase) * 0.62;
      leftLeg.rotation.x = legAngle;
      rightLeg.rotation.x = -legAngle;

      const armAngle = Math.sin(walkPhase) * 0.52;
      leftArm.rotation.x = -armAngle;
      rightArm.rotation.x = armAngle;

      body.position.set(0, Math.abs(Math.sin(walkPhase * 2)) * 0.035, 0);
      body.rotation.set(mode === 'RUN' ? 0.09 : 0.02, 0, Math.sin(walkPhase) * 0.028);
    } else {
      const alpha = 1 - Math.exp(-12 * delta);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, alpha);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, alpha);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, alpha);
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, 0, alpha);
      body.position.y = THREE.MathUtils.lerp(body.position.y, 0, alpha);
      body.position.z = THREE.MathUtils.lerp(body.position.z, 0, alpha);
      body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, 0, alpha);
      body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, 0, alpha);
    }
  }

  function resetAnimation() {
    walkPhase = 0;
    body.visible = true;
    leftLeg.visible = true;
    rightLeg.visible = true;
    shadowMesh.visible = true;
    leftLeg.position.set(-0.088, HIP_Y, 0);
    rightLeg.position.set(0.088, HIP_Y, 0);
    leftLeg.rotation.x = 0;
    rightLeg.rotation.x = 0;
    leftArm.rotation.x = 0;
    rightArm.rotation.x = 0;
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
  }

  return {
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    body,
    updateAnimation,
    resetAnimation,
  };
}
