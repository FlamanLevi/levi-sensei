import * as THREE from 'three';
import { getClearShowcaseGlassMaterial } from './wallTextures';

/**
 * Shared Street-Level Hero Facade Architecture Kit (`y = 0–4.5m`, Front & Side Elevations).
 * Uses standard quantized opaque/clear-glass MeshStandardMaterials so all added architectural
 * relief merges into existing static batches at 0 extra draw calls.
 */

export interface RecessedEntranceOptions {
  width: number;
  height: number;
  depth?: number;
  frameColor?: number;
  doorColor?: number;
  thresholdColor?: number;
  interiorColor?: number;
  glassMat?: THREE.Material;
  isSliding?: boolean;
  withTransom?: boolean;
  openBack?: boolean;
}

export function buildRecessedEntrance(opts: RecessedEntranceOptions): THREE.Group {
  const {
    width,
    height,
    depth = 0.36,
    frameColor = 0x1e293b,
    doorColor = 0x475569,
    thresholdColor = 0x94a3b8,
    interiorColor = 0xfef3c7,
    isSliding = false,
    withTransom = true,
    openBack = false,
  } = opts;

  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.45, metalness: 0.35 });
  const doorMat = new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.45, metalness: 0.25 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: thresholdColor, roughness: 0.85, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: interiorColor,
    emissive: interiorColor,
    emissiveIntensity: 0.28,
    roughness: 0.7,
  });
  const glassMat =
    openBack
      ? (opts.glassMat ?? getClearShowcaseGlassMaterial())
      : (opts.glassMat ??
        new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          roughness: 0.15,
          metalness: 0.1,
          transparent: true,
          opacity: 0.72,
        }));

  const portalD = Math.min(0.22, depth * 0.6);

  // Beveled stone threshold step
  const step = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.34, 0.07, openBack ? depth + 0.24 : portalD + 0.22),
    stoneMat
  );
  step.position.set(0, 0.035, openBack ? 0.06 : portalD / 2 + 0.08);
  group.add(step);

  // Side jambs & header lintel framing the alcove (flush/proud when mounted on a solid wall!)
  const jambW = 0.12;
  const jambGeo = new THREE.BoxGeometry(jambW, height, openBack ? depth : portalD);
  const frameZ = openBack ? -depth / 2 + 0.06 : portalD / 2;
  const leftJamb = new THREE.Mesh(jambGeo, frameMat);
  leftJamb.position.set(-width / 2 - jambW / 2, height / 2 + 0.05, frameZ);
  const rightJamb = new THREE.Mesh(jambGeo, frameMat);
  rightJamb.position.set(width / 2 + jambW / 2, height / 2 + 0.05, frameZ);

  const lintel = new THREE.Mesh(
    new THREE.BoxGeometry(width + jambW * 2 + 0.08, 0.14, openBack ? depth + 0.06 : portalD + 0.06),
    frameMat
  );
  lintel.position.set(0, height + 0.1, openBack ? -depth / 2 + 0.06 : portalD / 2 + 0.02);
  group.add(leftJamb, rightJamb, lintel);

  // Warm interior backing wall inside vestibule (proud of solid z=0 wall when !openBack; omitted when carved!)
  if (!openBack) {
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.03), interiorMat);
    backWall.position.set(0, height / 2 + 0.05, 0.02);
    group.add(backWall);
  }

  // Overhead transom glass + mullion bar
  const doorH = withTransom ? height * 0.76 : height;
  const doorZ = openBack ? -depth * 0.68 : 0.095;
  if (withTransom) {
    const transomH = height - doorH - 0.06;
    const transomBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.06), frameMat);
    transomBar.position.set(0, doorH + 0.08, doorZ);
    const transomGlass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, transomH, 0.025), glassMat);
    transomGlass.position.set(0, doorH + 0.11 + transomH / 2, doorZ);
    transomGlass.userData.skipWindowEnhance = true;
    transomGlass.userData.keepTransparentGlass = true;
    group.add(transomBar, transomGlass);
  }

  // Double framed hollow doors with glass panes, brushed-chrome pull handles & kickplates
  const leafW = width / 2 - 0.02;
  [-1, 1].forEach((side) => {
    const lx = side * (width / 4);
    const stileW = 0.06;
    const topRailH = 0.08;
    const botPanelH = 0.24;
    const leftStile = new THREE.Mesh(new THREE.BoxGeometry(stileW, doorH, 0.05), doorMat);
    leftStile.position.set(lx - leafW / 2 + stileW / 2, doorH / 2 + 0.05, doorZ);
    const rightStile = new THREE.Mesh(new THREE.BoxGeometry(stileW, doorH, 0.05), doorMat);
    rightStile.position.set(lx + leafW / 2 - stileW / 2, doorH / 2 + 0.05, doorZ);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileW * 2, topRailH, 0.05), doorMat);
    topRail.position.set(lx, doorH + 0.05 - topRailH / 2, doorZ);
    const botPanel = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileW * 2, botPanelH, 0.05), doorMat);
    botPanel.position.set(lx, botPanelH / 2 + 0.05, doorZ);

    const innerGlassH = doorH - topRailH - botPanelH;
    const glassPane = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileW * 2, innerGlassH, 0.02), glassMat);
    glassPane.position.set(lx, botPanelH + innerGlassH / 2 + 0.05, doorZ);
    glassPane.userData.skipWindowEnhance = true;
    glassPane.userData.keepTransparentGlass = true;

    const kickplate = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.94, 0.16, 0.06), chromeMat);
    kickplate.position.set(lx, 0.13, doorZ);
    group.add(leftStile, rightStile, topRail, botPanel, glassPane, kickplate);

    if (!isSliding) {
      const handleX = lx - side * (leafW * 0.34);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 6), chromeMat);
      handle.position.set(handleX, 1.05, doorZ + 0.045);
      group.add(handle);
    }
  });

  if (isSliding) {
    const safetyStripe = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.04, 0.07), chromeMat);
    safetyStripe.position.set(0, 1.08, doorZ);
    group.add(safetyStripe);
  }

  return group;
}

export interface SculptedAwningOptions {
  width: number;
  depth?: number;
  height?: number;
  color?: number;
  stripeColor?: number;
  bracketColor?: number;
  scalloped?: boolean;
}

export function buildSculptedAwning(opts: SculptedAwningOptions): THREE.Group {
  const {
    width,
    depth = 0.92,
    height = 0.48,
    color = 0xb91c1c,
    stripeColor = 0xfef3c7,
    bracketColor = 0x1e293b,
    scalloped = true,
  } = opts;

  const group = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({ color, roughness: 0.65 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.65 });
  const ironMat = new THREE.MeshStandardMaterial({ color: bracketColor, roughness: 0.45, metalness: 0.55 });

  // Pitched canopy ribs (alternating stripes if stripeColor differs)
  const slopeAngle = Math.atan2(height, depth);
  const slopeLen = Math.hypot(depth, height);
  const stripeCount = Math.max(3, Math.round(width / 0.42));
  const segW = width / stripeCount;

  for (let i = 0; i < stripeCount; i++) {
    const sx = -width / 2 + segW * (i + 0.5);
    const mat = i % 2 === 0 ? mainMat : stripeMat;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(segW - 0.005, 0.05, slopeLen), mat);
    panel.position.set(sx, height * 0.5, depth * 0.5);
    panel.rotation.x = slopeAngle;
    group.add(panel);
  }

  // Side end-caps & front rain-drip fascia trim
  [-width / 2 + 0.02, width / 2 - 0.02].forEach((ex) => {
    const sideCap = new THREE.Mesh(new THREE.BoxGeometry(0.04, height * 0.42, depth * 0.72), mainMat);
    sideCap.position.set(ex, height * 0.28, depth * 0.36);
    group.add(sideCap);
  });

  const dripTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.045, 0.05), ironMat);
  dripTrim.position.set(0, 0.02, depth);
  group.add(dripTrim);

  // Scalloped fabric valance lobes along front lip
  if (scalloped) {
    const lobeCount = Math.max(4, Math.round(width / 0.32));
    const lobeR = width / (lobeCount * 2);
    const lobeGeo = new THREE.CylinderGeometry(lobeR, lobeR, 0.04, 6);
    lobeGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < lobeCount; i++) {
      const lx = -width / 2 + lobeR * (2 * i + 1);
      const lobe = new THREE.Mesh(lobeGeo, i % 2 === 0 ? mainMat : stripeMat);
      lobe.position.set(lx, -0.01, depth);
      group.add(lobe);
    }
  }

  // Wrought-iron side scroll brackets
  [-width / 2 + 0.08, width / 2 - 0.08].forEach((bx) => {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, depth * 0.88), ironMat);
    brace.position.set(bx, -0.14, depth * 0.44);
    brace.rotation.x = -0.25;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 5, 8), ironMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(bx, -0.05, depth * 0.25);
    group.add(brace, ring);
  });

  return group;
}

export interface CornerPilastersOptions {
  width: number;
  depth: number;
  height: number;
  wainscotHeight?: number;
  pilasterColor: number;
  wainscotColor: number;
  capColor?: number;
  frontOpenWidth?: number;
}

export function buildCornerPilastersAndWainscot(opts: CornerPilastersOptions): THREE.Group {
  const {
    width,
    depth,
    height,
    wainscotHeight = 0.92,
    pilasterColor,
    wainscotColor,
    capColor = 0xe2e8f0,
    frontOpenWidth = 2.2,
  } = opts;

  const group = new THREE.Group();
  const pilasterMat = new THREE.MeshStandardMaterial({ color: pilasterColor, roughness: 0.72 });
  const wainscotMat = new THREE.MeshStandardMaterial({ color: wainscotColor, roughness: 0.78 });
  const capMat = new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.55 });

  // 4 corner pilasters with plinths & capitals
  const pW = 0.22;
  const corners: [number, number][] = [
    [-width / 2, depth / 2],
    [width / 2, depth / 2],
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
  ];
  const shaftGeo = new THREE.BoxGeometry(pW, height, pW);
  const plinthGeo = new THREE.BoxGeometry(pW + 0.07, 0.24, pW + 0.07);
  const capGeo = new THREE.BoxGeometry(pW + 0.07, 0.14, pW + 0.07);

  for (const [cx, cz] of corners) {
    const shaft = new THREE.Mesh(shaftGeo, pilasterMat);
    shaft.position.set(cx, height / 2, cz);
    const plinth = new THREE.Mesh(plinthGeo, capMat);
    plinth.position.set(cx, 0.12, cz);
    const capital = new THREE.Mesh(capGeo, capMat);
    capital.position.set(cx, height - 0.07, cz);
    group.add(shaft, plinth, capital);
  }

  // Side-wall masonry wainscot + cap molding wrapping along both +-X elevations
  [-width / 2, width / 2].forEach((sx) => {
    const sign = sx < 0 ? -1 : 1;
    const dado = new THREE.Mesh(new THREE.BoxGeometry(0.08, wainscotHeight, depth - 0.16), wainscotMat);
    dado.position.set(sx + sign * 0.03, wainscotHeight / 2, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, depth - 0.12), capMat);
    cap.position.set(sx + sign * 0.04, wainscotHeight + 0.035, 0);
    group.add(dado, cap);
  });

  // Front flanking wainscot piers (leaving center doorway clear)
  const wingW = (width - frontOpenWidth) / 2 - 0.12;
  if (wingW > 0.28) {
    [-1, 1].forEach((side) => {
      const wx = side * (frontOpenWidth / 2 + wingW / 2);
      const dado = new THREE.Mesh(new THREE.BoxGeometry(wingW, wainscotHeight, 0.08), wainscotMat);
      dado.position.set(wx, wainscotHeight / 2, depth / 2 + 0.03);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.04, 0.07, 0.12), capMat);
      cap.position.set(wx, wainscotHeight + 0.035, depth / 2 + 0.04);
      group.add(dado, cap);
    });
  }

  return group;
}

export type DisplayBayTheme =
  | 'BOOKS'
  | 'FOOD'
  | 'FLOWERS'
  | 'GOODS'
  | 'MEDICAL'
  | 'MAIL'
  | 'SPORTS'
  | 'ART';

export interface DisplayWindowBayOptions {
  width: number;
  height: number;
  depth?: number;
  frameColor?: number;
  sillColor?: number;
  accentColor?: number;
  theme: DisplayBayTheme;
  openBack?: boolean;
  includeProps?: boolean;
}

export function buildDisplayWindowBay(opts: DisplayWindowBayOptions): THREE.Group {
  const {
    width,
    height,
    depth = 0.28,
    frameColor = 0x1e293b,
    sillColor = 0xcbd5e1,
    accentColor = 0xf59e0b,
    theme,
    openBack = false,
    includeProps = !openBack,
  } = opts;

  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.45, metalness: 0.35 });
  const sillMat = new THREE.MeshStandardMaterial({ color: sillColor, roughness: 0.75 });
  const backMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.25,
    roughness: 0.8,
  });
  const glassMat = getClearShowcaseGlassMaterial();

  // Deep sill & cornice header
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.08, depth + 0.12), sillMat);
  sill.position.set(0, -height / 2 - 0.04, depth / 2);
  const header = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, 0.08, depth + 0.10), frameMat);
  header.position.set(0, height / 2 + 0.04, depth / 2);

  // Side mullions + front clear glass (plus optional opaque backing when exterior-only)
  [-width / 2, width / 2].forEach((mx) => {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, depth), frameMat);
    mullion.position.set(mx, 0, depth / 2);
    group.add(mullion);
  });

  if (!openBack) {
    const backPlane = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, height - 0.04, 0.03), backMat);
    backPlane.position.set(0, 0, 0.02);
    group.add(backPlane);
  }

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, height - 0.04, 0.02), glassMat);
  frontGlass.position.set(0, 0, depth - 0.02);
  frontGlass.userData.skipWindowEnhance = true;
  frontGlass.userData.keepTransparentGlass = true;

  group.add(sill, header, frontGlass);

  if (includeProps) {
    // Miniature 3D themed showcase props inside the bay
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.035, depth * 0.72), sillMat);
    shelf.position.set(0, -height * 0.18, depth * 0.46);
    group.add(shelf);

    const propMatA = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55 });
    const propMatB = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 });
    const propMatC = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 });

    if (theme === 'BOOKS') {
      const colors = [propMatA, propMatB, propMatC];
      const count = Math.max(3, Math.floor(width / 0.26));
      for (let i = 0; i < count; i++) {
        const bx = -width * 0.34 + (i / Math.max(1, count - 1)) * width * 0.68;
        const book = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.05), colors[i % 3]);
        book.position.set(bx, -height * 0.04, depth * 0.45);
        book.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.15;
        group.add(book);
      }
    } else if (theme === 'FOOD') {
      // Illuminated *shokuhin sampuru* plates on two tiers
      [-width * 0.24, 0, width * 0.24].forEach((px, idx) => {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.03, 7), sillMat);
        plate.position.set(px, -height * 0.13, depth * 0.45);
        const dish = new THREE.Mesh(
          new THREE.SphereGeometry(0.07, 6, 5),
          idx === 1 ? propMatA : propMatC
        );
        dish.scale.set(1.1, 0.6, 1.1);
        dish.position.set(px, -height * 0.09, depth * 0.45);
        group.add(plate, dish);
      });
    } else if (theme === 'FLOWERS') {
      [-width * 0.25, 0, width * 0.25].forEach((px, idx) => {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.12, 6), sillMat);
        pot.position.set(px, -height * 0.10, depth * 0.45);
        const bloom = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.10, 0),
          idx === 1 ? propMatA : propMatC
        );
        bloom.position.set(px, 0.02, depth * 0.45);
        group.add(pot, bloom);
      });
    } else {
      // Pedestal showcase boxes / parcels / trophies
      [-width * 0.22, width * 0.22].forEach((px, idx) => {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.14), idx === 0 ? propMatA : propMatB);
        ped.position.set(px, -height * 0.08, depth * 0.46);
        group.add(ped);
      });
    }
  }

  return group;
}

export interface ProjectingBladeBracketOptions {
  armLength?: number;
  signWidth?: number;
  signHeight?: number;
  bracketColor?: number;
  signColor?: number;
  accentColor?: number;
  side?: 'LEFT' | 'RIGHT';
}

export function buildProjectingBladeBracket(opts: ProjectingBladeBracketOptions = {}): THREE.Group {
  const {
    armLength = 0.56,
    signWidth = 0.44,
    signHeight = 0.72,
    bracketColor = 0x1e293b,
    signColor = 0xfef3c7,
    accentColor = 0xdc2626,
    side = 'RIGHT',
  } = opts;

  const group = new THREE.Group();
  const dir = side === 'RIGHT' ? 1 : -1;
  const ironMat = new THREE.MeshStandardMaterial({ color: bracketColor, roughness: 0.4, metalness: 0.6 });
  const signMat = new THREE.MeshStandardMaterial({ color: signColor, roughness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.25,
    roughness: 0.45,
  });

  // Wall plate + top/bottom horizontal arms
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, signHeight + 0.24, 0.14), ironMat);
  plate.position.set(0, 0, 0);
  group.add(plate);

  [signHeight / 2 + 0.06, -signHeight / 2 - 0.06].forEach((ay) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLength, 0.035, 0.035), ironMat);
    arm.position.set(dir * (armLength / 2), ay, 0);
    group.add(arm);
  });

  // Projecting perpendicular blade sign board + accent medallion
  const signX = dir * (armLength - signWidth * 0.45);
  const board = new THREE.Mesh(new THREE.BoxGeometry(signWidth, signHeight, 0.05), signMat);
  board.position.set(signX, 0, 0);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(signWidth + 0.04, signHeight + 0.04, 0.03), ironMat);
  trim.position.set(signX, 0, 0);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(signWidth * 0.65, signHeight * 0.36, 0.065), accentMat);
  badge.position.set(signX, 0.06, 0);

  group.add(trim, board, badge);
  return group;
}
