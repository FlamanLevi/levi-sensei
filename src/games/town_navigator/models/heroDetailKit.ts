import * as THREE from 'three';
import { getClearShowcaseGlassMaterial } from './wallTextures';

/**
 * Shared 2.5× Street-Level Architectural Detail Kit (Zero Extra Draw Calls).
 * All builders use standard untextured MeshStandardMaterials so they batch into
 * the 3 chunked town-wide PBR tiers (Matte / Satin / Metallic) with ~60% frustum culling.
 */

export function setBoxWorldUVs(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  tileSize = 2.4
): THREE.BoxGeometry {
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
  if (!uvAttr) return geo;
  // BoxGeometry vertex face order: +X (d×h), -X (d×h), +Y (w×d), -Y (w×d), +Z (w×h), -Z (w×h)
  const faceDims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [fw, fh] = faceDims[f];
    const uScale = Math.max(0.05, fw / tileSize);
    const vScale = Math.max(0.05, fh / tileSize);
    for (let v = 0; v < 4; v++) {
      const idx = f * 4 + v;
      uvAttr.setXY(idx, uvAttr.getX(idx) * uScale, uvAttr.getY(idx) * vScale);
    }
  }
  uvAttr.needsUpdate = true;
  return geo;
}

export interface StorefrontCavitySpec {
  centerX: number;
  width: number;
  bottomY: number;
  topY: number;
}

export interface CarvedBuildingShellOptions {
  width: number;
  height: number;
  depth: number;
  baseY?: number;
  recessDepth: number;
  cavities: StorefrontCavitySpec[];
  wallMat: THREE.Material;
  tileSize?: number;
}

export function buildCarvedBuildingShell(opts: CarvedBuildingShellOptions): THREE.Group {
  const {
    width,
    height,
    depth,
    baseY = 0,
    recessDepth: rawRecess,
    cavities,
    wallMat,
    tileSize = 2.4,
  } = opts;

  const group = new THREE.Group();
  const recessDepth = Math.min(depth - 0.35, Math.max(0.45, rawRecess));
  const minEdge = -width / 2 + 0.14;
  const maxEdge = width / 2 - 0.14;
  const topShellY = baseY + height;

  const addBox = (bw: number, bh: number, bd: number, x: number, y: number, z: number) => {
    if (bw <= 0.015 || bh <= 0.015 || bd <= 0.015) return;
    const geo = setBoxWorldUVs(new THREE.BoxGeometry(bw, bh, bd), bw, bh, bd, tileSize);
    const m = new THREE.Mesh(geo, wallMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };

  // 1. Solid rear core (behind the carved ground-floor interior bays)
  const rearD = depth - recessDepth;
  addBox(width, height, rearD, 0, baseY + height / 2, -recessDepth / 2);

  // 2. Clamp and sort cavities left-to-right without overlap
  const sorted = [...cavities]
    .sort((a, b) => a.centerX - b.centerX)
    .map((c) => {
      const left = Math.max(minEdge, c.centerX - c.width / 2);
      const right = Math.min(maxEdge, c.centerX + c.width / 2);
      const bot = Math.max(baseY, c.bottomY);
      const top = Math.min(topShellY, c.topY);
      return { left, right, bot, top };
    })
    .filter((c) => c.right - c.left > 0.05 && c.top - c.bot > 0.05);

  const clamped: typeof sorted = [];
  let prevRight = minEdge;
  for (const c of sorted) {
    const l = Math.max(c.left, prevRight);
    if (c.right - l > 0.05) {
      clamped.push({ ...c, left: l });
      prevRight = c.right;
    }
  }

  if (clamped.length === 0) {
    addBox(width, height, recessDepth, 0, baseY + height / 2, depth / 2 - recessDepth / 2);
    return group;
  }

  const frontZ = depth / 2 - recessDepth / 2;
  const maxTopY = Math.min(topShellY, Math.max(...clamped.map((c) => c.top)));

  // 3. Upper solid facade slab above all cavities
  const upperH = topShellY - maxTopY;
  if (upperH > 0.015) {
    addBox(width, upperH, recessDepth, 0, maxTopY + upperH / 2, frontZ);
  }

  // 4. Vertical piers between left edge, cavities, and right edge + knee-walls / spandrels
  let curX = -width / 2;
  const zoneH = maxTopY - baseY;
  for (const c of clamped) {
    const pierW = c.left - curX;
    if (pierW > 0.015) {
      addBox(pierW, zoneH, recessDepth, curX + pierW / 2, baseY + zoneH / 2, frontZ);
    }
    const cavW = c.right - c.left;
    const cavCenterX = (c.left + c.right) / 2;
    const apronH = c.bot - baseY;
    if (apronH > 0.015) {
      addBox(cavW, apronH, recessDepth, cavCenterX, baseY + apronH / 2, frontZ);
    }
    const spandrelH = maxTopY - c.top;
    if (spandrelH > 0.015) {
      addBox(cavW, spandrelH, recessDepth, cavCenterX, c.top + spandrelH / 2, frontZ);
    }
    curX = c.right;
  }
  const rightPierW = width / 2 - curX;
  if (rightPierW > 0.015) {
    addBox(rightPierW, zoneH, recessDepth, curX + rightPierW / 2, baseY + zoneH / 2, frontZ);
  }

  return group;
}

export interface HollowWindowFrameOptions {
  width: number;
  height: number;
  depth?: number;
  barThickness?: number;
  frameColor?: number;
  sillColor?: number;
  mullionsX?: number;
  transomY?: number | null;
  includeGlass?: boolean;
}

export function buildHollowWindowFrame(opts: HollowWindowFrameOptions): THREE.Group {
  const {
    width,
    height,
    depth = 0.08,
    barThickness = 0.06,
    frameColor = 0x1e293b,
    sillColor = frameColor,
    mullionsX = 0,
    transomY = null,
    includeGlass = true,
  } = opts;

  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.35, metalness: 0.55 });
  const sillMat = new THREE.MeshStandardMaterial({ color: sillColor, roughness: 0.78 });
  const clearGlassMat = getClearShowcaseGlassMaterial();

  const innerW = Math.max(0.1, width - barThickness * 2);

  // Top lintel & projecting bottom sill (leaving middle hollow!)
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, barThickness, depth + 0.02), frameMat);
  topBar.position.set(0, height / 2 - barThickness / 2, 0);
  const sillBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.10, barThickness + 0.01, depth + 0.05), sillMat);
  sillBar.position.set(0, -height / 2 + barThickness / 2, 0.015);
  group.add(topBar, sillBar);

  // Left & right vertical jambs
  [-1, 1].forEach((side) => {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(barThickness, height, depth), frameMat);
    jamb.position.set(side * (width / 2 - barThickness / 2), 0, 0);
    group.add(jamb);
  });

  // Optional vertical mullions
  for (let m = 1; m <= mullionsX; m++) {
    const mx = -width / 2 + (m / (mullionsX + 1)) * width;
    const mullH = transomY !== null && !includeGlass ? height / 2 - barThickness - transomY : height - barThickness * 2;
    const mullY = transomY !== null && !includeGlass ? transomY + mullH / 2 : 0;
    const mull = new THREE.Mesh(new THREE.BoxGeometry(barThickness * 0.72, mullH, depth * 0.85), frameMat);
    mull.position.set(mx, mullY, 0);
    group.add(mull);
  }

  // Optional horizontal transom bar
  if (transomY !== null) {
    const tBar = new THREE.Mesh(new THREE.BoxGeometry(innerW, barThickness * 0.85, depth * 0.9), frameMat);
    tBar.position.set(0, transomY, 0);
    group.add(tBar);
  }

  // Clear showcase glass pane (either full pane, or transom-only when open walk-through doors)
  if (includeGlass) {
    const paneH = Math.max(0.1, height - barThickness * 1.6);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(innerW + 0.01, paneH, 0.016), clearGlassMat);
    glass.userData.skipWindowEnhance = true;
    glass.userData.keepTransparentGlass = true;
    group.add(glass);
  } else if (transomY !== null) {
    const topEdge = height / 2 - barThickness * 0.8;
    const transomH = Math.max(0.08, topEdge - transomY);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(innerW + 0.01, transomH, 0.016), clearGlassMat);
    glass.position.set(0, transomY + transomH / 2, 0);
    glass.userData.skipWindowEnhance = true;
    glass.userData.keepTransparentGlass = true;
    group.add(glass);
  }

  return group;
}

export interface AshlarQuoinStackOptions {
  width: number;
  depth: number;
  height: number;
  quoinColor?: number;
  plinthColor?: number;
  frontOpenWidth?: number;
}

export function buildAshlarQuoinStack(opts: AshlarQuoinStackOptions): THREE.Group {
  const {
    width,
    depth,
    height,
    quoinColor = 0xcbd5e1,
    plinthColor = 0x64748b,
    frontOpenWidth = 0,
  } = opts;

  const group = new THREE.Group();
  const quoinMat = new THREE.MeshStandardMaterial({ color: quoinColor, roughness: 0.78 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: plinthColor, roughness: 0.82 });

  const blockH = 0.34;
  const stepY = 0.40;
  const longGeo = new THREE.BoxGeometry(0.42, blockH, 0.24);
  const shortGeo = new THREE.BoxGeometry(0.24, blockH, 0.42);

  const corners: [number, number, number, number][] = [
    [-width / 2, depth / 2, 1, -1],
    [width / 2, depth / 2, -1, -1],
    [-width / 2, -depth / 2, 1, 1],
    [width / 2, -depth / 2, -1, 1],
  ];

  for (const [cx, cz, dirX, dirZ] of corners) {
    let row = 0;
    for (let y = 0.28; y < height - 0.25; y += stepY) {
      const isLong = row % 2 === 0;
      const b = new THREE.Mesh(isLong ? longGeo : shortGeo, quoinMat);
      b.position.set(
        cx + dirX * (isLong ? 0.14 : 0.06),
        y,
        cz + dirZ * (isLong ? 0.06 : 0.14)
      );
      group.add(b);
      row++;
    }
  }

  // Stepped granite water-table plinth along both side walls
  [-width / 2, width / 2].forEach((sx) => {
    const sign = sx < 0 ? -1 : 1;
    const baseCourse = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, depth + 0.12), plinthMat);
    baseCourse.position.set(sx + sign * 0.04, 0.13, 0);
    group.add(baseCourse);
  });

  if (frontOpenWidth < width - 0.8) {
    const wingW = (width - frontOpenWidth) / 2;
    [-1, 1].forEach((side) => {
      const wx = side * (frontOpenWidth / 2 + wingW / 2);
      const frontCourse = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.26, 0.14), plinthMat);
      frontCourse.position.set(wx, 0.13, depth / 2 + 0.04);
      group.add(frontCourse);
    });
  }

  return group;
}

export interface MoldedWindowRowOptions {
  xs: number[];
  y: number;
  z: number;
  winW?: number;
  winH?: number;
  frameColor?: number;
  sillColor?: number;
  withJulietBalcony?: boolean;
  rotY?: number;
}

export function buildMoldedWindowRow(opts: MoldedWindowRowOptions): THREE.Group {
  const {
    xs,
    y,
    z,
    winW = 0.92,
    winH = 1.05,
    frameColor = 0x334155,
    sillColor = 0xe2e8f0,
    withJulietBalcony = false,
    rotY = 0,
  } = opts;

  const group = new THREE.Group();
  group.rotation.y = rotY;
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.45, metalness: 0.35 });
  const sillMat = new THREE.MeshStandardMaterial({ color: sillColor, roughness: 0.78 });
  const blindMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });

  for (const wx of xs) {
    const wGrp = new THREE.Group();
    wGrp.position.set(wx, y, z);

    // Molded stone sill + twin scrolled corbel brackets
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.24, 0.08, 0.16), sillMat);
    sill.position.set(0, -winH / 2 - 0.04, 0.05);
    wGrp.add(sill);
    [-winW * 0.36, winW * 0.36].forEach((cx) => {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.12), sillMat);
      corbel.position.set(cx, -winH / 2 - 0.11, 0.04);
      wGrp.add(corbel);
    });

    // Keystone header lintel
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.22, 0.10, 0.14), sillMat);
    lintel.position.set(0, winH / 2 + 0.05, 0.04);
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.17), sillMat);
    keystone.position.set(0, winH / 2 + 0.06, 0.05);
    wGrp.add(lintel, keystone);

    // 3D Venetian blind slats behind frame
    for (let s = 0; s < 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.08, 0.04, 0.02), blindMat);
      slat.position.set(0, winH * 0.28 - s * 0.11, 0.015);
      slat.rotation.x = 0.25;
      wGrp.add(slat);
    }

    if (withJulietBalcony) {
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.18, 0.04, 0.04), ironMat);
      railTop.position.set(0, -winH / 2 + 0.32, 0.14);
      const railBot = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.18, 0.03, 0.04), ironMat);
      railBot.position.set(0, -winH / 2 + 0.04, 0.14);
      wGrp.add(railTop, railBot);
      for (let b = -2; b <= 2; b++) {
        const baluster = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 5), ironMat);
        baluster.position.set(b * (winW * 0.20), -winH / 2 + 0.18, 0.14);
        wGrp.add(baluster);
      }
      [-winW / 2 - 0.07, winW / 2 + 0.07].forEach((sx) => {
        const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.14), ironMat);
        sideBar.position.set(sx, -winH / 2 + 0.32, 0.07);
        wGrp.add(sideBar);
      });
    } else {
      const midMull = new THREE.Mesh(new THREE.BoxGeometry(0.04, winH, 0.05), frameMat);
      midMull.position.set(0, 0, 0.03);
      wGrp.add(midMull);
    }

    group.add(wGrp);
  }

  return group;
}

export type InteriorDioramaTheme =
  | 'BOOKSTORE'
  | 'CAFE_BISTRO'
  | 'FLORIST'
  | 'KONBINI'
  | 'POST_TELLER'
  | 'POLICE_DESK'
  | 'STATION_HALL'
  | 'MARKET_AISLES'
  | 'LUXURY_BOUTIQUE'
  | 'LUXURY_LOBBY'
  | 'MUSEUM_FOSSIL'
  | 'MUSEUM_ART'
  | 'HOSPITAL_LOBBY'
  | 'SCHOOL_CLASSROOM'
  | 'JHS_SCIENCE_LAB'
  | 'JHS_TROPHY_HALL'
  | 'MUSEUM_GALLERY'
  | 'SCHOOL_LOBBY'
  | 'LIBRARY_STACKS'
  | 'SPORTS_FOYER';

export interface InteriorDioramaBoxOptions {
  width: number;
  height: number;
  depth?: number;
  theme: InteriorDioramaTheme;
  accentColor?: number;
  wallColor?: number;
  woodColor?: number;
}

export function buildInteriorDioramaBox(opts: InteriorDioramaBoxOptions): THREE.Group {
  const {
    width,
    height,
    depth: rawDepth = 1.65,
    theme: rawTheme,
    accentColor = 0xdc2626,
    woodColor = 0x78350f,
  } = opts;
  const depth = Math.max(0.7, rawDepth);

  // Normalize backward-compatible theme aliases
  const theme: InteriorDioramaTheme =
    rawTheme === 'MUSEUM_GALLERY'
      ? 'MUSEUM_FOSSIL'
      : rawTheme === 'SCHOOL_LOBBY'
        ? 'SCHOOL_CLASSROOM'
        : rawTheme === 'LIBRARY_STACKS'
          ? 'BOOKSTORE'
          : rawTheme === 'SPORTS_FOYER'
            ? 'LUXURY_LOBBY'
            : rawTheme;

  const group = new THREE.Group();

  // Quantized materials for 0 extra draw calls (Matte r=0.78, Satin r=0.35, Metal r=0.32/m=0.65, Glow e=0.95)
  const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
  const satin = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
  const metal = (color: number) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.65 });
  const warmWall = (color: number, intensity = 0.24) =>
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.78,
    });
  const glow = (color = 0xfef9c3, intensity = 0.95) =>
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.2,
    });

  // Per-theme architectural surface colors
  const floorHexMap: Partial<Record<InteriorDioramaTheme, number>> = {
    BOOKSTORE: 0xa16207,
    CAFE_BISTRO: 0xfef3c7,
    FLORIST: 0xe7e5e4,
    KONBINI: 0xf8fafc,
    POST_TELLER: 0xe2e8f0,
    POLICE_DESK: 0x94a3b8,
    STATION_HALL: 0xd6d3d1,
    MARKET_AISLES: 0xfef9c3,
    LUXURY_BOUTIQUE: 0xfef3c7,
    LUXURY_LOBBY: 0xfde68a,
    MUSEUM_FOSSIL: 0x334155,
    MUSEUM_ART: 0x475569,
    HOSPITAL_LOBBY: 0xecfeff,
    SCHOOL_CLASSROOM: 0xd97706,
    JHS_SCIENCE_LAB: 0xd1d5db,
    JHS_TROPHY_HALL: 0xb45309,
  };
  const wallHexMap: Partial<Record<InteriorDioramaTheme, number>> = {
    BOOKSTORE: 0xfef3c7,
    CAFE_BISTRO: 0xfffbeb,
    FLORIST: 0xecfdf5,
    KONBINI: 0xffffff,
    POST_TELLER: 0xfefce8,
    POLICE_DESK: 0xf1f5f9,
    STATION_HALL: 0xf1f5f9,
    MARKET_AISLES: 0xffffff,
    LUXURY_BOUTIQUE: 0xfdf2f8,
    LUXURY_LOBBY: 0xfffbeb,
    MUSEUM_FOSSIL: 0xfefce8,
    MUSEUM_ART: 0xfef3c7,
    HOSPITAL_LOBBY: 0xf0fdfa,
    SCHOOL_CLASSROOM: 0xfffbeb,
    JHS_SCIENCE_LAB: 0xf8fafc,
    JHS_TROPHY_HALL: 0xf8fafc,
  };

  const wallColor = opts.wallColor ?? wallHexMap[theme] ?? 0xfef3c7;
  const floorColor = floorHexMap[theme] ?? 0xe2e8f0;

  const wallMat = warmWall(wallColor, 0.25);
  const ceilMat = warmWall(0xffffff, 0.28);
  const floorMat = matte(floorColor);
  const woodMat = matte(woodColor);
  const darkWoodMat = matte(0x451a03);
  const lightWoodMat = matte(0xd97706);
  const baseTrimMat = matte(0x475569);
  const accentMat = satin(accentColor);
  const whiteMat = satin(0xffffff);
  const blackMat = satin(0x1e293b);
  const greenMat = matte(0x16a34a);
  const darkGreenMat = matte(0x14532d);
  const blueMat = satin(0x2563eb);
  const terracottaMat = matte(0xc2410c);
  const brassMat = metal(0xfacc15);
  const chromeMat = metal(0xe2e8f0);
  const glowWarmMat = glow(0xfef08a, 0.95);
  const glowCoolMat = glow(0xf8fafc, 0.95);
  const glowPinkMat = glow(0xfbcfe8, 0.85);
  const clearGlassMat = getClearShowcaseGlassMaterial();

  // 1. Interior Shell (local y = 0 at floor bottom, z in [-depth, 0] with OPEN front at z = 0)
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.04), wallMat);
  back.position.set(0, height / 2, -depth + 0.02);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), floorMat);
  floor.position.set(0, 0.02, -depth / 2);
  floor.userData.noAutoPaver = true;
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), ceilMat);
  ceiling.position.set(0, height - 0.02, -depth / 2);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.04, height, depth), wallMat);
  sideL.position.set(-width / 2 + 0.02, height / 2, -depth / 2);
  const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.04, height, depth), wallMat);
  sideR.position.set(width / 2 - 0.02, height / 2, -depth / 2);
  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.09, 0.03), baseTrimMat);
  baseboard.position.set(0, 0.085, -depth + 0.05);
  group.add(back, floor, ceiling, sideL, sideR, baseboard);

  // 2. Overhead Lighting Style per Venue
  const isWarmBoutique =
    theme === 'BOOKSTORE' ||
    theme === 'CAFE_BISTRO' ||
    theme === 'FLORIST' ||
    theme === 'LUXURY_BOUTIQUE' ||
    theme === 'LUXURY_LOBBY';
  const isGallery = theme === 'MUSEUM_FOSSIL' || theme === 'MUSEUM_ART';

  if (isWarmBoutique) {
    const count = Math.max(2, Math.min(4, Math.round(width / 1.1)));
    for (let i = 0; i < count; i++) {
      const lx = -width * 0.32 + (i / Math.max(1, count - 1)) * width * 0.64;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 5), darkWoodMat);
      cord.position.set(lx, height - 0.14, -depth * 0.42);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.10, 7), brassMat);
      shade.position.set(lx, height - 0.28, -depth * 0.42);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), glowWarmMat);
      bulb.position.set(lx, height - 0.34, -depth * 0.42);
      group.add(cord, shade, bulb);
    }
  } else if (isGallery) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.03, 0.04), blackMat);
    rail.position.set(0, height - 0.06, -depth * 0.38);
    group.add(rail);
    [-width * 0.24, width * 0.24].forEach((sx) => {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.14, 7), blackMat);
      can.rotation.x = 0.45;
      can.position.set(sx, height - 0.13, -depth * 0.38);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), glowWarmMat);
      lens.position.set(sx, height - 0.18, -depth * 0.41);
      group.add(can, lens);
    });
  } else {
    // Bright commercial / school / hospital / station LED ceiling light strips
    const stripRows = Math.min(2, Math.max(1, Math.floor(depth / 0.95)));
    for (let r = 0; r < stripRows; r++) {
      const lz = -depth * (stripRows === 1 ? 0.45 : 0.28 + r * 0.42);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, 0.03, 0.12), chromeMat);
      housing.position.set(0, height - 0.055, lz);
      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.02, 0.08), glowCoolMat);
      diffuser.position.set(0, height - 0.072, lz);
      group.add(housing, diffuser);
    }
  }

  // Helper to add a clear pane flagged properly
  const makeGlass = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), clearGlassMat);
    m.position.set(x, y, z);
    m.userData.skipWindowEnhance = true;
    m.userData.keepTransparentGlass = true;
    return m;
  };

  // 3. Bespoke 3-Plane Vignette Construction per Theme
  if (theme === 'BOOKSTORE') {
    // Back plane: 4-tier walnut bookcases with varied book spines + top warm cove light
    const bookMats = [accentMat, blueMat, greenMat, brassMat, terracottaMat];
    const cove = new THREE.Mesh(new THREE.BoxGeometry(width - 0.24, 0.05, 0.14), glowWarmMat);
    cove.position.set(0, Math.min(height - 0.18, 1.72), -depth + 0.12);
    group.add(cove);
    const cols = Math.max(6, Math.floor(width / 0.22));
    for (let s = 0; s < 4; s++) {
      const sy = 0.24 + s * 0.36;
      if (sy + 0.26 > height - 0.15) break;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, 0.03, 0.24), darkWoodMat);
      plank.position.set(0, sy, -depth + 0.16);
      group.add(plank);
      for (let c = 0; c < cols; c++) {
        const bx = -width * 0.42 + (c / Math.max(1, cols - 1)) * width * 0.84;
        const bh = 0.18 + ((s * 3 + c) % 4) * 0.025;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, bh, 0.16),
          bookMats[(s + c) % bookMats.length]
        );
        book.position.set(bx, sy + bh / 2 + 0.015, -depth + 0.16);
        group.add(book);
      }
    }
    // Mid plane: central wood display island table + flat manga stacks + upright header sign
    const tableW = Math.min(width * 0.42, 1.6);
    const table = new THREE.Mesh(new THREE.BoxGeometry(tableW, 0.56, 0.48), woodMat);
    table.position.set(-0.25, 0.28, -depth * 0.52);
    const signCard = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.03), accentMat);
    signCard.position.set(-0.25, 0.72, -depth * 0.52);
    group.add(table, signCard);
    for (let st = -1; st <= 1; st++) {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.12, 0.18),
        bookMats[(st + 2) % bookMats.length]
      );
      stack.position.set(-0.25 + st * 0.36, 0.62, -depth * 0.50);
      group.add(stack);
    }
    // Front showcase zone: angled wooden easel displaying 3 featured bestsellers + right counter
    const easel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.42, 0.05, 0.28), woodMat);
    easel.position.set(-width * 0.22, 0.32, -0.22);
    easel.rotation.x = 0.32;
    group.add(easel);
    [-0.36, 0, 0.36].forEach((ox, idx) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.28, 0.04), bookMats[idx]);
      b.position.set(-width * 0.22 + ox, 0.46, -0.20);
      b.rotation.x = -0.25;
      group.add(b);
    });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.26, 0.76, 0.44), darkWoodMat);
    counter.position.set(width * 0.30, 0.38, -depth * 0.55);
    group.add(counter);
  } else if (theme === 'CAFE_BISTRO') {
    // Decorative tiled floor strip + back espresso counter bar + chalkboard menu
    const rugStrip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.015, depth * 0.6), terracottaMat);
    rugStrip.position.set(0, 0.045, -depth * 0.45);
    rugStrip.userData.noAutoPaver = true;
    const espressoCounter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, 0.78, 0.38), darkWoodMat);
    espressoCounter.position.set(width * 0.16, 0.39, -depth + 0.30);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(width * 0.54, 0.05, 0.42), whiteMat);
    counterTop.position.set(width * 0.16, 0.80, -depth + 0.30);
    const espressoMach = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.24), chromeMat);
    espressoMach.position.set(width * 0.16, 0.98, -depth + 0.28);
    const chalkMenu = new THREE.Mesh(new THREE.BoxGeometry(width * 0.42, 0.56, 0.03), darkGreenMat);
    chalkMenu.position.set(width * 0.16, 1.38, -depth + 0.06);
    group.add(rugStrip, espressoCounter, counterTop, espressoMach, chalkMenu);

    // Mid plane: 2 round bistro tables with crisp white tablecloths, tiny red candle vases & bentwood chairs
    const tableXs = width >= 3.2 ? [-width * 0.28, -width * 0.02] : [-width * 0.22, width * 0.22];
    tableXs.forEach((tx, idx) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 0.64, 6), blackMat);
      ped.position.set(tx, 0.34, -depth * 0.42 + idx * 0.12);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 10), whiteMat);
      top.position.set(tx, 0.67, -depth * 0.42 + idx * 0.12);
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.045, 0.52), accentMat);
      runner.position.set(tx, 0.675, -depth * 0.42 + idx * 0.12);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.13, 6), glowWarmMat);
      lamp.position.set(tx, 0.76, -depth * 0.42 + idx * 0.12);
      group.add(ped, top, runner, lamp);
      [-0.36, 0.36].forEach((cx) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.40, 0.22), darkWoodMat);
        seat.position.set(tx + cx, 0.22, -depth * 0.42 + idx * 0.12);
        const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.22), darkWoodMat);
        cBack.position.set(tx + cx + (cx > 0 ? 0.085 : -0.085), 0.52, -depth * 0.42 + idx * 0.12);
        group.add(seat, cBack);
      });
    });

    // Foreground glass pastry vitrine by window
    const vitrineBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.34), woodMat);
    vitrineBase.position.set(-width * 0.26, 0.23, -0.26);
    const vitrineGlass = makeGlass(0.90, 0.34, 0.32, -width * 0.26, 0.60, -0.26);
    group.add(vitrineBase, vitrineGlass);
    [-0.25, 0, 0.25].forEach((px, pIdx) => {
      const cake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.09, 0.09, 7),
        pIdx === 1 ? accentMat : glowPinkMat
      );
      cake.position.set(-width * 0.26 + px, 0.49, -0.26);
      group.add(cake);
    });
  } else if (theme === 'FLORIST') {
    const bloomMats = [accentMat, glowPinkMat, brassMat, blueMat, terracottaMat];
    // Back illuminated floral walk-in fridge
    const fridgeBox = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, 1.55, 0.32), greenMat);
    fridgeBox.position.set(-width * 0.12, 0.80, -depth + 0.18);
    const fridgeGlass = makeGlass(width * 0.60, 1.25, 0.02, -width * 0.12, 0.85, -depth + 0.35);
    group.add(fridgeBox, fridgeGlass);
    // 3-tier stepped A-frame cedar flower stand brimming with potted bouquets
    for (let t = 0; t < 3; t++) {
      const ty = 0.24 + t * 0.34;
      const tz = -0.34 - t * 0.32;
      const rack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.05, 0.28), lightWoodMat);
      rack.position.set(-width * 0.10, ty, tz);
      group.add(rack);
      const pCount = Math.max(4, Math.floor(width / 0.58));
      for (let p = 0; p < pCount; p++) {
        const px = -width * 0.40 + (p / Math.max(1, pCount - 1)) * width * 0.60;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.14, 6), terracottaMat);
        pot.position.set(px, ty + 0.09, tz);
        const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), greenMat);
        foliage.position.set(px, ty + 0.20, tz);
        const blossom = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.085, 0),
          bloomMats[(t + p) % bloomMats.length]
        );
        blossom.position.set(px, ty + 0.27, tz + 0.02);
        group.add(pot, foliage, blossom);
      }
    }
    // Right wrapping counter + hanging green fern baskets
    const wrapCounter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.26, 0.78, 0.44), woodMat);
    wrapCounter.position.set(width * 0.30, 0.39, -depth * 0.52);
    group.add(wrapCounter);
    [-width * 0.25, width * 0.25].forEach((fx) => {
      const basket = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 6), terracottaMat);
      basket.rotation.x = Math.PI;
      basket.position.set(fx, height - 0.42, -0.32);
      const fern = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), greenMat);
      fern.position.set(fx, height - 0.34, -0.32);
      group.add(basket, fern);
    });
  } else if (theme === 'KONBINI') {
    // Full-width glowing 4-tier chilled beverage/bento cooler wall along rear
    const coolerBack = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 1.75, 0.06), glowCoolMat);
    coolerBack.position.set(0, 0.94, -depth + 0.08);
    group.add(coolerBack);
    const canMats = [accentMat, blueMat, greenMat, brassMat];
    const items = Math.max(8, Math.floor(width / 0.32));
    for (let s = 0; s < 4; s++) {
      const sy = 0.26 + s * 0.38;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 0.03, 0.26), whiteMat);
      shelf.position.set(0, sy, -depth + 0.22);
      group.add(shelf);
      for (let i = 0; i < items; i++) {
        const ix = -width * 0.43 + (i / Math.max(1, items - 1)) * width * 0.86;
        const bottle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.042, 0.18, 6),
          canMats[(s + i) % canMats.length]
        );
        bottle.position.set(ix, sy + 0.11, -depth + 0.22);
        group.add(bottle);
      }
    }
    // Mid plane: perpendicular snack gondola aisles (left/center) + checkout counter & hot-snack warmer (right)
    [-width * 0.28, -width * 0.05].forEach((gx) => {
      const gondola = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, depth * 0.45), whiteMat);
      gondola.position.set(gx, 0.54, -depth * 0.48);
      const topSign = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.06, depth * 0.46), accentMat);
      topSign.position.set(gx, 1.08, -depth * 0.48);
      group.add(gondola, topSign);
    });
    const regCounter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.36, 0.78, 0.38), whiteMat);
    regCounter.position.set(width * 0.27, 0.39, -depth * 0.50);
    const regTop = new THREE.Mesh(new THREE.BoxGeometry(width * 0.38, 0.04, 0.42), accentMat);
    regTop.position.set(width * 0.27, 0.80, -depth * 0.50);
    const warmer = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.24), glowWarmMat);
    warmer.position.set(width * 0.35, 0.98, -depth * 0.50);
    const pos = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.06), blackMat);
    pos.position.set(width * 0.16, 0.92, -depth * 0.50);
    // Front left window magazine rack (*tachiyomi*)
    const magRack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.38, 0.62, 0.22), whiteMat);
    magRack.position.set(-width * 0.25, 0.33, -0.18);
    group.add(regCounter, regTop, warmer, pos, magRack);
  } else if (theme === 'POST_TELLER') {
    // Japan Post office counter hall: 3 numbered teller windows + parcel boxes + Yūcho ATM
    const postStripe = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.12, 0.03), terracottaMat);
    postStripe.position.set(0, 1.56, -depth + 0.06);
    group.add(postStripe);
    [-width * 0.28, -width * 0.04, width * 0.20].forEach((px, idx) => {
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.24, 0.04),
        idx === 0 ? accentMat : idx === 1 ? greenMat : blueMat
      );
      plaque.position.set(px, 1.38, -depth + 0.07);
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.04), blackMat);
      monitor.position.set(px, 0.92, -depth * 0.55);
      const divider = makeGlass(0.03, 0.42, 0.28, px + 0.36, 1.02, -depth * 0.55);
      group.add(plaque, monitor, divider);
    });
    const tellerCounter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.78, 0.34), lightWoodMat);
    tellerCounter.position.set(-width * 0.08, 0.39, -depth * 0.55);
    const parcelRack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.22), lightWoodMat);
    parcelRack.position.set(-width * 0.18, 0.65, -depth + 0.18);
    // Bright Green Yūcho ATM kiosk on right
    const atmBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.48, 0.44), greenMat);
    atmBody.position.set(width * 0.34, 0.74, -depth * 0.48);
    const atmScreen = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.04), glowCoolMat);
    atmScreen.position.set(width * 0.34, 1.04, -depth * 0.48 + 0.23);
    // Foreground customer packing counter
    const packDesk = new THREE.Mesh(new THREE.BoxGeometry(width * 0.36, 0.74, 0.28), whiteMat);
    packDesk.position.set(width * 0.14, 0.37, -0.28);
    group.add(tellerCounter, parcelRack, atmBody, atmScreen, packDesk);
  } else if (theme === 'POLICE_DESK') {
    // Neighborhood Kōban interior: large lit street map board + gold emblem + corner officer desk & red phone
    const mapBoard = new THREE.Mesh(new THREE.BoxGeometry(width * 0.48, 0.85, 0.04), glowCoolMat);
    mapBoard.position.set(-width * 0.15, 1.18, -depth + 0.07);
    const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 8), brassMat);
    crest.rotation.x = Math.PI / 2;
    crest.position.set(width * 0.28, 1.38, -depth + 0.07);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, 0.76, 0.46), woodMat);
    desk.position.set(width * 0.14, 0.38, -depth * 0.46);
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.04), blackMat);
    monitor.position.set(width * 0.20, 0.90, -depth * 0.48);
    const deskLamp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.10, 6), greenMat);
    deskLamp.position.set(width * 0.04, 0.98, -depth * 0.46);
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.78, 0.28), blackMat);
    chair.position.set(width * 0.18, 0.42, -depth * 0.70);
    const redPhone = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.12), terracottaMat);
    redPhone.position.set(-width * 0.22, 0.82, -depth * 0.46);
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.36), baseTrimMat);
    cabinet.position.set(-width * 0.36, 0.64, -depth + 0.26);
    group.add(mapBoard, crest, desk, monitor, deskLamp, chair, redPhone, cabinet);
  } else if (theme === 'STATION_HALL') {
    // Station interior: tactile yellow path leading back to central ascending staircase + suspended line boards
    const tactilePath = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.015, depth - 0.12), brassMat);
    tactilePath.position.set(0, 0.048, -depth / 2);
    tactilePath.userData.noAutoPaver = true;
    const stairW = Math.min(2.4, width * 0.42);
    for (let st = 0; st < 6; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(stairW, 0.18, 0.22), baseTrimMat);
      step.position.set(0, 0.12 + st * 0.22, -depth * 0.48 - st * 0.16);
      group.add(step);
    }
    [-stairW / 2 - 0.04, stairW / 2 + 0.04].forEach((hx) => {
      const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, depth * 0.55), chromeMat);
      handrail.position.set(hx, 0.85, -depth * 0.65);
      handrail.rotation.x = 0.55;
      group.add(handrail);
    });
    // Overhead illuminated platform signs ("1番線 / 2番線")
    [-width * 0.24, width * 0.24].forEach((sx) => {
      const signBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 0.08), accentMat);
      signBox.position.set(sx, height - 0.38, -depth * 0.38);
      const glowPanel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.09), glowCoolMat);
      glowPanel.position.set(sx, height - 0.38, -depth * 0.38);
      group.add(signBox, glowPanel);
    });
    // Right wooden commuter waiting bench
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 0.34), lightWoodMat);
    bench.position.set(width * 0.34, 0.22, -depth * 0.32);
    group.add(tactilePath, bench);
  } else if (theme === 'MARKET_AISLES') {
    // 3 angled foreground wooden produce bins + 3 checkout lanes + 3 deep supermarket shelf aisles
    const fruitMats = [accentMat, greenMat, brassMat, terracottaMat];
    [-width * 0.32, 0, width * 0.32].forEach((px, idx) => {
      const bin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.56, 0.52), lightWoodMat);
      bin.position.set(px, 0.30, -0.38);
      group.add(bin);
      for (let f = -2; f <= 2; f++) {
        const fruit = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.09, 0),
          fruitMats[(idx + Math.abs(f)) % fruitMats.length]
        );
        fruit.position.set(px + f * 0.22, 0.63, -0.38);
        group.add(fruit);
      }
      // Checkout counter & illuminated lane beacon
      const lane = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.78, 0.95), greenMat);
      lane.position.set(px + 0.4, 0.39, -depth * 0.48);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 6), chromeMat);
      pole.position.set(px + 0.4, 1.15, -depth * 0.32);
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.06), glowWarmMat);
      marker.position.set(px + 0.4, 1.82, -depth * 0.32);
      group.add(lane, pole, marker);
    });
    // Back illuminated dairy/meat cooler + mid perspective gondolas
    const backCooler = new THREE.Mesh(new THREE.BoxGeometry(width - 0.3, 1.9, 0.16), glowCoolMat);
    backCooler.position.set(0, 1.0, -depth + 0.12);
    const aisleBand = new THREE.Mesh(new THREE.BoxGeometry(width * 0.85, 0.24, 0.06), accentMat);
    aisleBand.position.set(0, 2.35, -depth * 0.55);
    group.add(backCooler, aisleBand);
  } else if (theme === 'LUXURY_BOUTIQUE') {
    // Paneled velvet arch niche + tiered marble plinths + couture mannequins + potted olive tree
    const nicheFrame = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, height * 0.82, 0.06), brassMat);
    nicheFrame.position.set(0, height * 0.44, -depth + 0.06);
    const nicheBack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.64, height * 0.74, 0.07), accentMat);
    nicheBack.position.set(0, height * 0.44, -depth + 0.07);
    group.add(nicheFrame, nicheBack);
    [-width * 0.22, width * 0.22].forEach((mx, mIdx) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.22, 10), whiteMat);
      ped.position.set(mx, 0.13, -depth * 0.44);
      const pedTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 10), brassMat);
      pedTrim.position.set(mx, 0.24, -depth * 0.44);
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.24, 0.85, 8),
        mIdx === 0 ? accentMat : blueMat
      );
      skirt.position.set(mx, 0.68, -depth * 0.44);
      const bust = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.42, 8), whiteMat);
      bust.position.set(mx, 1.24, -depth * 0.44);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), whiteMat);
      head.position.set(mx, 1.54, -depth * 0.44);
      group.add(ped, pedTrim, skirt, bust, head);
    });
    // Center illuminated handbag/jewelry vitrine pedestal
    const cubePed = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.36), blackMat);
    cubePed.position.set(0, 0.29, -0.35);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), brassMat);
    gem.position.set(0, 0.74, -0.35);
    group.add(cubePed, gem);
  } else if (theme === 'LUXURY_LOBBY') {
    // Department store grand marble foyer: red runner + central grand chandelier + sweeping escalator staircase
    const redMat = accentMat;
    const runner = new THREE.Mesh(new THREE.BoxGeometry(width * 0.55, 0.016, depth - 0.08), redMat);
    runner.position.set(0, 0.048, -depth / 2);
    runner.userData.noAutoPaver = true;
    const recep = new THREE.Mesh(new THREE.BoxGeometry(width * 0.42, 0.78, 0.32), brassMat);
    recep.position.set(-width * 0.24, 0.39, -depth * 0.66);
    for (let st = 0; st < 6; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(width * 0.44, 0.22, 0.22), whiteMat);
      step.position.set(width * 0.16, 0.12 + st * 0.26, -depth * 0.44 - st * 0.18);
      group.add(step);
    }
    const chandelier = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.35, 10), glowWarmMat);
    chandelier.position.set(0, height - 0.38, -depth * 0.42);
    const chanRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.025, 6, 14), brassMat);
    chanRing.rotation.x = Math.PI / 2;
    chanRing.position.set(0, height - 0.38, -depth * 0.42);
    group.add(runner, recep, chandelier, chanRing);
  } else if (theme === 'MUSEUM_FOSSIL') {
    // Tall museum wing: stepped limestone plinth + sculpted Dinosaur Skeleton + brass stanchions
    const mural = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, 1.35, 0.04), blueMat);
    mural.position.set(0, height * 0.68, -depth + 0.06);
    const muralFrame = new THREE.Mesh(new THREE.BoxGeometry(width * 0.80, 1.42, 0.03), brassMat);
    muralFrame.position.set(0, height * 0.68, -depth + 0.05);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.56, 0.78), baseTrimMat);
    plinth.position.set(0, 0.28, -depth * 0.50);
    // Fossil Dinosaur Skeleton (curved spine, ribs, skull, neck, tail)
    const boneMat = satin(0xfef9c3);
    for (let i = 0; i < 6; i++) {
      const rx = -0.45 + i * 0.18;
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.22 - Math.abs(i - 2.5) * 0.025, 0.028, 5, 10, Math.PI * 1.15), boneMat);
      rib.rotation.y = Math.PI / 2;
      rib.position.set(rx, 1.12, -depth * 0.50);
      group.add(rib);
    }
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.1, 6), boneMat);
    spine.rotation.z = Math.PI / 2;
    spine.position.set(0, 1.24, -depth * 0.50);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.65, 6), boneMat);
    neck.rotation.z = -0.55;
    neck.position.set(0.62, 1.46, -depth * 0.50);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.14), boneMat);
    skull.position.set(0.84, 1.72, -depth * 0.50);
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.68, 6), boneMat);
    legL.position.set(-0.22, 0.90, -depth * 0.50 + 0.12);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.68, 6), boneMat);
    legR.position.set(0.22, 0.90, -depth * 0.50 - 0.12);
    group.add(muralFrame, mural, plinth, spine, neck, skull, legL, legR);
    [-width * 0.34, width * 0.34].forEach((bx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.68, 6), brassMat);
      post.position.set(bx, 0.34, -0.22);
      group.add(post);
    });
  } else if (theme === 'MUSEUM_ART') {
    // Japanese fine-art gallery: gold-leaf folding screen (*Byōbu*) + central vitrine with golden Kabuto & vase
    const byobuL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.65, 0.04), brassMat);
    byobuL.position.set(-0.48, 1.45, -depth + 0.14);
    byobuL.rotation.y = 0.25;
    const byobuM = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.65, 0.04), glowWarmMat);
    byobuM.position.set(0, 1.45, -depth + 0.08);
    const byobuR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.65, 0.04), brassMat);
    byobuR.position.set(0.48, 1.45, -depth + 0.14);
    byobuR.rotation.y = -0.25;
    const artPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.68), darkWoodMat);
    artPlinth.position.set(0, 0.36, -depth * 0.45);
    const artGlass = makeGlass(0.64, 0.62, 0.64, 0, 1.03, -depth * 0.45);
    const kabuto = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), brassMat);
    kabuto.position.set(0, 0.90, -depth * 0.45);
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.32, 8), blueMat);
    vase.position.set(-0.48, 0.72, -0.35);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 0.32), darkWoodMat);
    bench.position.set(0, 0.20, -0.22);
    group.add(byobuL, byobuM, byobuR, artPlinth, artGlass, kabuto, vase, bench);
  } else if (theme === 'HOSPITAL_LOBBY') {
    // Curved reception counter (`受付`) + glowing queue board + teal clinic seating rows + potted plant
    const wallStripe = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.16, 0.03), accentMat);
    wallStripe.position.set(0, 1.45, -depth + 0.06);
    const queueScreen = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 0.04), glowCoolMat);
    queueScreen.position.set(width * 0.24, 1.68, -depth + 0.07);
    const recepBase = new THREE.Mesh(new THREE.BoxGeometry(width * 0.46, 0.84, 0.42), whiteMat);
    recepBase.position.set(-width * 0.22, 0.42, -depth * 0.56);
    const recepTrim = new THREE.Mesh(new THREE.BoxGeometry(width * 0.48, 0.10, 0.46), accentMat);
    recepTrim.position.set(-width * 0.22, 0.86, -depth * 0.56);
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.04), blackMat);
    monitor.position.set(-width * 0.22, 1.02, -depth * 0.56);
    const chairRow = new THREE.Mesh(new THREE.BoxGeometry(width * 0.38, 0.38, 0.36), accentMat);
    chairRow.position.set(width * 0.24, 0.21, -depth * 0.38);
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.38, 0.36, 0.06), whiteMat);
    chairBack.position.set(width * 0.24, 0.52, -depth * 0.38 - 0.15);
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.32, 7), whiteMat);
    planter.position.set(width * 0.42, 0.18, -0.32);
    const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), greenMat);
    plant.position.set(width * 0.42, 0.48, -0.32);
    group.add(wallStripe, queueScreen, recepBase, recepTrim, monitor, chairRow, chairBack, planter, plant);
  } else if (theme === 'SCHOOL_CLASSROOM') {
    // Classic Japanese school classroom: back green chalkboard + clock + student wooden desks & chairs + randoseru cubbies
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.72, 0.04), woodMat);
    boardFrame.position.set(0, height * 0.58, -depth + 0.06);
    const chalkBoard = new THREE.Mesh(new THREE.BoxGeometry(width * 0.64, 0.64, 0.05), darkGreenMat);
    chalkBoard.position.set(0, height * 0.58, -depth + 0.065);
    const wallClock = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10), whiteMat);
    wallClock.rotation.x = Math.PI / 2;
    wallClock.position.set(0, height - 0.22, -depth + 0.07);
    const podium = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.34), lightWoodMat);
    podium.position.set(0, 0.31, -depth + 0.38);
    group.add(boardFrame, chalkBoard, wallClock, podium);
    // 2 rows × 3 cols of student desks & chairs
    for (let r = 0; r < 2; r++) {
      for (let c = -1; c <= 1; c++) {
        const dx = c * (width * 0.26);
        const dz = -0.32 - r * 0.56;
        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.32), lightWoodMat);
        deskTop.position.set(dx, 0.52, dz);
        const deskLegs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.26), chromeMat);
        deskLegs.position.set(dx, 0.26, dz);
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.26), lightWoodMat);
        chair.position.set(dx, 0.20, dz + 0.22);
        group.add(deskTop, deskLegs, chair);
      }
    }
    // Back corner randoseru backpack cubbies
    const cubby = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.92, 0.26), woodMat);
    cubby.position.set(-width * 0.41, 0.48, -depth + 0.22);
    const packRed = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.14), accentMat);
    packRed.position.set(-width * 0.41, 0.68, -depth + 0.24);
    group.add(cubby, packRed);
  } else if (theme === 'JHS_SCIENCE_LAB') {
    // Junior high science lab: dark stone lab benches with glowing colored beakers + specimen cabinet + chalkboard
    const chalkBoard = new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, 0.66, 0.05), darkGreenMat);
    chalkBoard.position.set(-width * 0.14, height * 0.58, -depth + 0.06);
    const specCab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.25, 0.26), lightWoodMat);
    specCab.position.set(width * 0.32, 0.64, -depth + 0.16);
    const cabGlass = makeGlass(0.58, 1.05, 0.02, width * 0.32, 0.70, -depth + 0.30);
    group.add(chalkBoard, specCab, cabGlass);
    const chemMats = [blueMat, greenMat, glowWarmMat, accentMat];
    [-width * 0.22, width * 0.14].forEach((bx, rowIdx) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(width * 0.32, 0.68, 0.62), blackMat);
      bench.position.set(bx, 0.34, -depth * 0.44);
      const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 5), chromeMat);
      faucet.position.set(bx, 0.80, -depth * 0.44);
      group.add(bench, faucet);
      [-0.22, 0, 0.22].forEach((fx, fi) => {
        const flask = new THREE.Mesh(
          new THREE.ConeGeometry(0.06, 0.18, 6),
          chemMats[(rowIdx + fi) % chemMats.length]
        );
        flask.position.set(bx + fx, 0.77, -depth * 0.36);
        group.add(flask);
      });
    });
  } else {
    // JHS_TROPHY_HALL: oak shoe lockers (*getabako*) + glowing golden club trophy display case + banner
    const getabako = new THREE.Mesh(new THREE.BoxGeometry(width * 0.44, 1.15, 0.34), lightWoodMat);
    getabako.position.set(-width * 0.24, 0.58, -depth + 0.20);
    const caseBody = new THREE.Mesh(new THREE.BoxGeometry(width * 0.42, 1.32, 0.36), darkWoodMat);
    caseBody.position.set(width * 0.22, 0.68, -depth + 0.22);
    const caseGlass = makeGlass(width * 0.38, 1.02, 0.02, width * 0.22, 0.78, -depth + 0.41);
    const clubBanner = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.04), accentMat);
    clubBanner.position.set(-width * 0.24, 1.34, -depth + 0.07);
    group.add(getabako, caseBody, caseGlass, clubBanner);
    [-0.26, 0, 0.26].forEach((cx, ci) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.24, 7), brassMat);
      cup.position.set(width * 0.22 + cx, ci === 1 ? 0.92 : 0.62, -depth + 0.26);
      group.add(cup);
    });
  }

  return group;
}

export interface JapaneseEaveBracketsOptions {
  width: number;
  depth: number;
  y: number;
  woodColor?: number;
  capColor?: number;
  rafterSpacing?: number;
}

export function buildJapaneseEaveBrackets(opts: JapaneseEaveBracketsOptions): THREE.Group {
  const {
    width,
    depth,
    y,
    woodColor = 0x5c2b0e,
    capColor = 0xfef3c7,
    rafterSpacing = 0.55,
  } = opts;

  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.72 });
  const capMat = new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.55 });

  // Front & back protruding rafters (*Taruki*)
  const rafterGeoZ = new THREE.BoxGeometry(0.06, 0.07, 0.36);
  const capGeoZ = new THREE.BoxGeometry(0.065, 0.075, 0.03);
  const countX = Math.max(4, Math.floor(width / rafterSpacing));
  for (let i = 0; i < countX; i++) {
    const rx = -width / 2 + 0.25 + (i / Math.max(1, countX - 1)) * (width - 0.5);
    [depth / 2 + 0.14, -depth / 2 - 0.14].forEach((rz) => {
      const sign = rz > 0 ? 1 : -1;
      const rafter = new THREE.Mesh(rafterGeoZ, woodMat);
      rafter.position.set(rx, y, rz);
      const cap = new THREE.Mesh(capGeoZ, capMat);
      cap.position.set(rx, y, rz + sign * 0.18);
      group.add(rafter, cap);
    });
  }

  // Side protruding rafters (*Taruki*)
  const rafterGeoX = new THREE.BoxGeometry(0.36, 0.07, 0.06);
  const capGeoX = new THREE.BoxGeometry(0.03, 0.075, 0.065);
  const countZ = Math.max(4, Math.floor(depth / rafterSpacing));
  for (let i = 0; i < countZ; i++) {
    const rz = -depth / 2 + 0.25 + (i / Math.max(1, countZ - 1)) * (depth - 0.5);
    [-width / 2 - 0.14, width / 2 + 0.14].forEach((rx) => {
      const sign = rx > 0 ? 1 : -1;
      const rafter = new THREE.Mesh(rafterGeoX, woodMat);
      rafter.position.set(rx, y, rz);
      const cap = new THREE.Mesh(capGeoX, capMat);
      cap.position.set(rx + sign * 0.18, y, rz);
      group.add(rafter, cap);
    });
  }

  // Multi-stepped *Kumimono* bracket clusters at corners & mid-spans
  const clusterPositions: [number, number][] = [
    [-width / 2, depth / 2],
    [width / 2, depth / 2],
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [0, depth / 2],
    [-width / 2, 0],
    [width / 2, 0],
  ];
  for (const [cx, cz] of clusterPositions) {
    const block1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), woodMat);
    block1.position.set(cx, y - 0.20, cz);
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.16), woodMat);
    arm1.position.set(cx, y - 0.10, cz);
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.46), woodMat);
    arm2.position.set(cx, y - 0.10, cz);
    group.add(block1, arm1, arm2);
  }

  return group;
}

export function buildFlutedColumn(opts: {
  radius?: number;
  height: number;
  color?: number;
  baseColor?: number;
}): THREE.Group {
  const { radius = 0.18, height, color = 0xe2e8f0, baseColor = 0x94a3b8 } = opts;
  const group = new THREE.Group();
  const colMat = new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
  const baseMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.8 });

  // Stepped Attic base & capital
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.6, 0.16, radius * 2.6), baseMat);
  plinth.position.y = 0.08;
  const torusBase = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 1.25, 0.10, 8), baseMat);
  torusBase.position.y = 0.21;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius, height - 0.46, 8), colMat);
  shaft.position.y = height / 2;
  const necking = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.12, radius * 0.92, 0.12, 8), baseMat);
  necking.position.y = height - 0.20;
  const abacus = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.5, 0.12, radius * 2.5), baseMat);
  abacus.position.y = height - 0.06;

  group.add(plinth, torusBase, shaft, necking, abacus);
  return group;
}

export function buildDentilCornice(opts: {
  width: number;
  depth: number;
  y: number;
  color?: number;
}): THREE.Group {
  const { width, depth, y, color = 0xe2e8f0 } = opts;
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });

  const band = new THREE.Mesh(new THREE.BoxGeometry(width + 0.26, 0.12, depth + 0.26), mat);
  band.position.y = y;
  group.add(band);

  const toothGeo = new THREE.BoxGeometry(0.12, 0.10, 0.10);
  const countX = Math.max(6, Math.floor(width / 0.36));
  for (let i = 0; i < countX; i++) {
    const dx = -width / 2 + 0.2 + (i / Math.max(1, countX - 1)) * (width - 0.4);
    const tooth = new THREE.Mesh(toothGeo, mat);
    tooth.position.set(dx, y - 0.10, depth / 2 + 0.08);
    group.add(tooth);
  }
  const toothGeoSide = new THREE.BoxGeometry(0.10, 0.10, 0.12);
  const countZ = Math.max(4, Math.floor(depth / 0.36));
  for (let i = 0; i < countZ; i++) {
    const dz = -depth / 2 + 0.2 + (i / Math.max(1, countZ - 1)) * (depth - 0.4);
    [-width / 2 - 0.08, width / 2 + 0.08].forEach((sx) => {
      const tooth = new THREE.Mesh(toothGeoSide, mat);
      tooth.position.set(sx, y - 0.10, dz);
      group.add(tooth);
    });
  }

  return group;
}

export function buildSculptedToroLantern(opts: {
  stoneColor?: number;
  glowColor?: number;
  scale?: number;
} = {}): THREE.Group {
  const { stoneColor = 0x94a3b8, glowColor = 0xfef08a, scale = 1.0 } = opts;
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.18, 6), stoneMat);
  base.position.y = 0.09;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.65, 6), stoneMat);
  shaft.position.y = 0.50;
  const chudai = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.15, 0.14, 6), stoneMat);
  chudai.position.y = 0.88;
  const hibukuro = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 6), glowMat);
  hibukuro.position.y = 1.08;
  const kasa = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 6), stoneMat);
  kasa.position.y = 1.32;
  const hoju = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), stoneMat);
  hoju.position.y = 1.48;

  group.add(base, shaft, chudai, hibukuro, kasa, hoju);
  if (scale !== 1.0) group.scale.setScalar(scale);
  return group;
}

export function buildWroughtIronWallLamp(opts: {
  ironColor?: number;
  glowColor?: number;
} = {}): THREE.Group {
  const { ironColor = 0x1e293b, glowColor = 0xfef08a } = opts;
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: ironColor, roughness: 0.35, metalness: 0.65 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.04), ironMat);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.24), ironMat);
  arm.position.set(0, 0.06, 0.12);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.09, 6), ironMat);
  cap.position.set(0, 0.04, 0.22);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.15, 6), glowMat);
  lantern.position.set(0, -0.06, 0.22);

  group.add(plate, arm, cap, lantern);
  return group;
}
