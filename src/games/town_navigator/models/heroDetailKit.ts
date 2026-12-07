import * as THREE from 'three';

/**
 * Shared 2.5× Street-Level Architectural Detail Kit (Zero Extra Draw Calls).
 * All builders use standard untextured MeshStandardMaterials so they batch into
 * the 3 chunked town-wide PBR tiers (Matte / Satin / Metallic) with ~60% frustum culling.
 */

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
  | 'MARKET_AISLES'
  | 'LUXURY_BOUTIQUE'
  | 'STATION_HALL'
  | 'LIBRARY_STACKS'
  | 'MUSEUM_GALLERY'
  | 'POLICE_DESK'
  | 'SCHOOL_LOBBY'
  | 'HOSPITAL_LOBBY'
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
    depth = 0.82,
    theme,
    accentColor = 0xdc2626,
    wallColor = 0xfef3c7,
    woodColor = 0x78350f,
  } = opts;

  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    emissive: wallColor,
    emissiveIntensity: 0.22,
    roughness: 0.8,
  });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.72 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 });

  // Recessed interior room shell (back, floor, ceiling, left/right side returns)
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.04), wallMat);
  back.position.set(0, height / 2, -depth);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), floorMat);
  floor.position.set(0, 0.02, -depth / 2);
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), wallMat);
  ceiling.position.set(0, height - 0.02, -depth / 2);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.04, height, depth), wallMat);
  sideL.position.set(-width / 2 + 0.02, height / 2, -depth / 2);
  const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.04, height, depth), wallMat);
  sideR.position.set(width / 2 - 0.02, height / 2, -depth / 2);
  group.add(back, floor, ceiling, sideL, sideR);

  // Hanging brass pendant lamps across interior ceiling
  const lampCount = Math.max(2, Math.min(4, Math.floor(width / 1.1)));
  for (let i = 0; i < lampCount; i++) {
    const lx = -width * 0.32 + (i / Math.max(1, lampCount - 1)) * width * 0.64;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 5), woodMat);
    cord.position.set(lx, height - 0.16, -depth * 0.45);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.10, 7), brassMat);
    shade.position.set(lx, height - 0.32, -depth * 0.45);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), glowMat);
    bulb.position.set(lx, height - 0.37, -depth * 0.45);
    group.add(cord, shade, bulb);
  }

  // Themed 3D interior furniture & props
  if (theme === 'BOOKSTORE' || theme === 'LIBRARY_STACKS') {
    const shelfCount = 3;
    const cols = Math.max(4, Math.floor(width / 0.32));
    const bookMats = [accentMat, blueMat, greenMat, brassMat];
    for (let s = 0; s < shelfCount; s++) {
      const sy = 0.36 + s * 0.46;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.035, 0.24), woodMat);
      plank.position.set(0, sy, -depth + 0.15);
      group.add(plank);
      for (let c = 0; c < cols; c++) {
        const bx = -width * 0.40 + (c / Math.max(1, cols - 1)) * width * 0.80;
        const bh = 0.22 + ((s + c) % 3) * 0.04;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, bh, 0.16),
          bookMats[(s + c) % bookMats.length]
        );
        book.position.set(bx, sy + bh / 2 + 0.02, -depth + 0.15);
        group.add(book);
      }
    }
    // Foreground reading/display table
    const table = new THREE.Mesh(new THREE.BoxGeometry(width * 0.55, 0.05, 0.28), woodMat);
    table.position.set(0, 0.62, -depth * 0.32);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.60, 0.24), woodMat);
    legL.position.set(-width * 0.22, 0.30, -depth * 0.32);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.60, 0.24), woodMat);
    legR.position.set(width * 0.22, 0.30, -depth * 0.32);
    group.add(table, legL, legR);
  } else if (theme === 'CAFE_BISTRO') {
    const boothCount = Math.max(2, Math.floor(width / 1.0));
    for (let b = 0; b < boothCount; b++) {
      const tx = -width * 0.28 + (b / Math.max(1, boothCount - 1)) * width * 0.56;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 8), woodMat);
      top.position.set(tx, 0.66, -depth * 0.45);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.64, 6), brassMat);
      ped.position.set(tx, 0.32, -depth * 0.45);
      const tLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 7), glowMat);
      tLamp.position.set(tx, 0.75, -depth * 0.45);
      group.add(top, ped, tLamp);
      [-0.32, 0.32].forEach((sx) => {
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.18), accentMat);
        chair.position.set(tx + sx, 0.22, -depth * 0.48);
        group.add(chair);
      });
    }
  } else if (theme === 'FLORIST') {
    const tierMats = [accentMat, greenMat, brassMat, blueMat];
    for (let t = 0; t < 3; t++) {
      const ty = 0.32 + t * 0.42;
      const rack = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 0.04, 0.24), woodMat);
      rack.position.set(0, ty, -depth + 0.18 + t * 0.14);
      group.add(rack);
      for (let p = -2; p <= 2; p++) {
        const px = p * (width * 0.18);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.12, 6), woodMat);
        pot.position.set(px, ty + 0.08, -depth + 0.18 + t * 0.14);
        const bloom = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.09, 0),
          tierMats[(t + Math.abs(p)) % tierMats.length]
        );
        bloom.position.set(px, ty + 0.18, -depth + 0.18 + t * 0.14);
        group.add(pot, bloom);
      }
    }
  } else if (theme === 'KONBINI' || theme === 'MARKET_AISLES') {
    // Illuminated chilled beverage wall + foreground checkout counter + glowing hot-snack warmer
    for (let s = 0; s < 3; s++) {
      const sy = 0.45 + s * 0.45;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.04, 0.22), floorMat);
      shelf.position.set(0, sy, -depth + 0.14);
      group.add(shelf);
      const items = Math.max(4, Math.floor(width / 0.35));
      for (let i = 0; i < items; i++) {
        const ix = -width * 0.38 + (i / Math.max(1, items - 1)) * width * 0.76;
        const item = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.18, 6),
          i % 3 === 0 ? accentMat : i % 3 === 1 ? blueMat : greenMat
        );
        item.position.set(ix, sy + 0.11, -depth + 0.14);
        group.add(item);
      }
    }
    const counter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.55, 0.72, 0.26), woodMat);
    counter.position.set(width * 0.14, 0.36, -depth * 0.35);
    const warmer = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.22), glowMat);
    warmer.position.set(width * 0.26, 0.86, -depth * 0.35);
    group.add(counter, warmer);
  } else if (theme === 'MUSEUM_GALLERY' || theme === 'LUXURY_BOUTIQUE') {
    const pedCount = Math.max(2, Math.floor(width / 0.9));
    for (let i = 0; i < pedCount; i++) {
      const px = -width * 0.3 + (i / Math.max(1, pedCount - 1)) * width * 0.6;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.68, 0.34), floorMat);
      ped.position.set(px, 0.34, -depth * 0.45);
      const artifact = new THREE.Mesh(
        i % 2 === 0 ? new THREE.OctahedronGeometry(0.16, 0) : new THREE.TorusKnotGeometry(0.11, 0.035, 18, 5),
        i % 2 === 0 ? brassMat : accentMat
      );
      artifact.position.set(px, 0.86, -depth * 0.45);
      group.add(ped, artifact);
    }
  } else {
    // Civic/Service counter diorama (POST_TELLER, POLICE_DESK, STATION_HALL, SCHOOL_LOBBY, HOSPITAL_LOBBY, SPORTS_FOYER)
    const counter = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.78, 0.28), woodMat);
    counter.position.set(0, 0.39, -depth * 0.42);
    const topLedge = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.05, 0.34), floorMat);
    topLedge.position.set(0, 0.80, -depth * 0.42);
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.05), blueMat);
    monitor.position.set(-width * 0.18, 0.94, -depth * 0.42);
    const infoBoard = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, 0.55, 0.04), accentMat);
    infoBoard.position.set(0, height * 0.58, -depth + 0.06);
    group.add(counter, topLedge, monitor, infoBoard);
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
