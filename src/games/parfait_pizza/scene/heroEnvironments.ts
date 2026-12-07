import * as THREE from 'three';
import type { DishType } from '../orderRules';
import { CULINARY_METER_SCALE } from './textures';
import {
  createBrushedSteelTexture,
  createCheckerFloorTexture,
  createParlorAwningTexture,
  createStoneOvenTexture,
  createSubwayTileTexture,
  createWhiteTileTexture,
} from './venueTextures';

export interface HeroEnvironmentHandle {
  parfaitGroup: THREE.Group;
  pizzaKitchenGroup: THREE.Group;
  burgerDinerGroup: THREE.Group;
  update: (elapsed: number, dish: DishType) => void;
  dispose: () => void;
}

/**
 * Full 3D Tier-2 Hero Spotlight Environments (exported in universal 1 unit = 1m space):
 * 1) Ice Cream Parlor Marble Counter & White-Tile Patisserie Backdrop (Parfait Spotlight)
 * 2) Pizzeria Kitchen with Stone Wood-Fired Brick Oven & Checkered Floor (Pizza Spotlight)
 * 3) Retro Burger Diner Counter with Chrome Trim, Red Vinyl Accent & Diner Menu Board (Burger Spotlight)
 */
export function buildHeroEnvironments(aniso: number): HeroEnvironmentHandle {
  const parfaitMeterRoot = new THREE.Group();
  const pizzaMeterRoot = new THREE.Group();
  const burgerMeterRoot = new THREE.Group();

  const parfaitGroup = new THREE.Group();
  parfaitGroup.scale.setScalar(CULINARY_METER_SCALE);
  parfaitMeterRoot.add(parfaitGroup);

  const pizzaKitchenGroup = new THREE.Group();
  pizzaKitchenGroup.scale.setScalar(CULINARY_METER_SCALE);
  pizzaMeterRoot.add(pizzaKitchenGroup);

  const burgerDinerGroup = new THREE.Group();
  burgerDinerGroup.scale.setScalar(CULINARY_METER_SCALE);
  burgerMeterRoot.add(burgerDinerGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackT = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  // =========================================================================
  // 1. ICE CREAM PARLOR HERO COUNTER ENVIRONMENT (Parfait Spotlight)
  // =========================================================================
  const whiteTileTex = trackT(createWhiteTileTexture(8, 6, aniso));
  const awningTex = trackT(createParlorAwningTexture(7, 1, aniso));

  const parlorWallMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: whiteTileTex,
      roughness: 0.35,
    })
  );
  const parlorFloorMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: whiteTileTex,
      roughness: 0.22,
      clearcoat: 0.5,
    })
  );
  const pastelTrimMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.45 })
  );
  const mintTrimMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x6ee7b7, roughness: 0.4 })
  );
  const brassMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xe6c16c, metalness: 0.88, roughness: 0.2 })
  );
  const marbleCounterMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xfdfcf9,
      roughness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
    })
  );

  // White marble parlor serving counter beneath the parfait
  const counterTop = new THREE.Mesh(trackG(new THREE.BoxGeometry(16, 0.22, 6.5)), marbleCounterMat);
  counterTop.position.set(0, -0.11, 0);
  counterTop.receiveShadow = true;
  parfaitGroup.add(counterTop);

  const counterTrim = new THREE.Mesh(trackG(new THREE.BoxGeometry(16.05, 0.06, 6.55)), brassMat);
  counterTrim.position.set(0, -0.22, 0);
  parfaitGroup.add(counterTrim);

  // Parlor floor lower down
  const pFloor = new THREE.Mesh(trackG(new THREE.PlaneGeometry(26, 18)), parlorFloorMat);
  pFloor.rotation.x = -Math.PI / 2;
  pFloor.position.set(0, -2.2, -2);
  parfaitGroup.add(pFloor);

  // Crisp tiled back wall & pastel awning
  const pBackWall = new THREE.Mesh(trackG(new THREE.PlaneGeometry(24, 12)), parlorWallMat);
  pBackWall.position.set(0, 3.6, -5.8);
  parfaitGroup.add(pBackWall);

  const pStripe = new THREE.Mesh(trackG(new THREE.BoxGeometry(24, 0.24, 0.15)), pastelTrimMat);
  pStripe.position.set(0, 1.4, -5.7);
  parfaitGroup.add(pStripe);

  const pStripe2 = new THREE.Mesh(trackG(new THREE.BoxGeometry(24, 0.14, 0.15)), mintTrimMat);
  pStripe2.position.set(0, 1.15, -5.7);
  parfaitGroup.add(pStripe2);

  const pAwningMat = trackM(
    new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72, side: THREE.DoubleSide })
  );
  const pAwning = new THREE.Mesh(trackG(new THREE.PlaneGeometry(20, 1.8)), pAwningMat);
  pAwning.position.set(0, 5.85, -4.6);
  pAwning.rotation.x = 0.55;
  parfaitGroup.add(pAwning);

  // =========================================================================
  // 2. PIZZERIA BRICK-OVEN KITCHEN HERO ENVIRONMENT (Pizza Spotlight!)
  // =========================================================================
  const subwayTex = trackT(createSubwayTileTexture(8, 5, aniso));
  const checkerTex = trackT(createCheckerFloorTexture(8, 8, aniso));
  const stoneTex = trackT(createStoneOvenTexture(4, 3, aniso));
  const steelTex = trackT(createBrushedSteelTexture(3, 2, aniso));

  const subwayMat = trackM(
    new THREE.MeshPhysicalMaterial({
      map: subwayTex,
      roughness: 0.24,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    })
  );
  const checkerMat = trackM(
    new THREE.MeshPhysicalMaterial({
      map: checkerTex,
      roughness: 0.34,
      clearcoat: 0.35,
    })
  );
  const stoneMat = trackM(
    new THREE.MeshStandardMaterial({
      map: stoneTex,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const darkBrickMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x2a1812,
      roughness: 0.95,
    })
  );
  const steelMat = trackM(
    new THREE.MeshStandardMaterial({
      map: steelTex,
      metalness: 0.82,
      roughness: 0.24,
    })
  );
  const darkSteelMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.75,
      roughness: 0.35,
    })
  );

  // 2a. Classic Black-and-White Checkered Kitchen Tile Floor (below the oven hearth)
  const kFloor = new THREE.Mesh(trackG(new THREE.PlaneGeometry(28, 22)), checkerMat);
  kFloor.rotation.x = -Math.PI / 2;
  kFloor.position.set(0, -1.85, 0);
  pizzaKitchenGroup.add(kFloor);

  // 2b. Gleaming White Subway-Tile Kitchen Walls (back + left + right)
  const kBackWall = new THREE.Mesh(trackG(new THREE.PlaneGeometry(26, 13)), subwayMat);
  kBackWall.position.set(0, 4.4, -6.6);
  pizzaKitchenGroup.add(kBackWall);

  const kSideGeo = trackG(new THREE.PlaneGeometry(18, 13));
  const kLeftWall = new THREE.Mesh(kSideGeo, subwayMat);
  kLeftWall.rotation.y = Math.PI / 2;
  kLeftWall.position.set(-8.6, 4.4, 1.5);
  pizzaKitchenGroup.add(kLeftWall);

  const kRightWall = new THREE.Mesh(kSideGeo, subwayMat);
  kRightWall.rotation.y = -Math.PI / 2;
  kRightWall.position.set(8.6, 4.4, 1.5);
  pizzaKitchenGroup.add(kRightWall);

  // 2c. Stone Wood-Fired Pizza Oven Hearth + Brick Dome framing behind the pulled-out pizza!
  // Oven hearth deck extends cleanly forward under y = 0 so the wooden pizza peel rests halfway out!
  const hearthDeck = new THREE.Mesh(trackG(new THREE.BoxGeometry(5.6, 0.28, 5.8)), stoneMat);
  hearthDeck.position.set(0, -0.14, -2.5);
  hearthDeck.receiveShadow = true;
  pizzaKitchenGroup.add(hearthDeck);

  // Stone oven base pedestal down to the black-and-white tile floor
  const hearthBase = new THREE.Mesh(trackG(new THREE.BoxGeometry(5.2, 1.72, 5.0)), stoneMat);
  hearthBase.position.set(0, -1.0, -2.9);
  pizzaKitchenGroup.add(hearthBase);

  // Arched wood-storage alcove dark recess in front of oven base
  const woodRecess = new THREE.Mesh(trackG(new THREE.BoxGeometry(2.6, 1.1, 0.3)), darkBrickMat);
  woodRecess.position.set(0, -1.15, -0.35);
  pizzaKitchenGroup.add(woodRecess);

  // Stacked firewood logs inside the oven base alcove
  const logMat = trackM(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }));
  const logGeo = trackG(new THREE.CylinderGeometry(0.14, 0.14, 0.7, 10));
  logGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const log = new THREE.Mesh(logGeo, logMat);
    log.position.set(-0.8 + (i % 3) * 0.42 + (i >= 3 ? 0.2 : 0), -1.45 + Math.floor(i / 3) * 0.24, -0.25);
    pizzaKitchenGroup.add(log);
  }

  // Curved Stone Dome of the wood-fired oven set cleanly behind the pizza (z = -4.9)
  const ovenDome = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(2.75, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.54)),
    stoneMat
  );
  ovenDome.position.set(0, 0.0, -4.9);
  pizzaKitchenGroup.add(ovenDome);

  // Brick arched tunnel collar framing the glowing oven mouth
  const archCollar = new THREE.Mesh(
    trackG(new THREE.TorusGeometry(1.55, 0.32, 14, 28, Math.PI)),
    stoneMat
  );
  archCollar.position.set(0, 0.04, -2.35);
  pizzaKitchenGroup.add(archCollar);

  // Brick chimney rising from oven front
  const chimney = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.42, 0.52, 3.6, 16)), stoneMat);
  chimney.position.set(0, 3.6, -3.25);
  pizzaKitchenGroup.add(chimney);

  // Dark soot-kissed arched interior cavity inside the stone oven
  const fireboxCav = new THREE.Mesh(trackG(new THREE.CircleGeometry(1.48, 24, 0, Math.PI)), darkBrickMat);
  fireboxCav.position.set(0, 0.02, -3.65);
  pizzaKitchenGroup.add(fireboxCav);

  // Glowing ember bed + animated flickering wood-fire tongues clearly visible inside the oven arch!
  const emberMat = trackM(
    new THREE.MeshBasicMaterial({ color: 0xff5a1f })
  );
  const emberBed = new THREE.Mesh(trackG(new THREE.CylinderGeometry(1.15, 1.25, 0.16, 18)), emberMat);
  emberBed.position.set(0, 0.08, -3.1);
  pizzaKitchenGroup.add(emberBed);

  const flameCoreMat = trackM(new THREE.MeshBasicMaterial({ color: 0xffe066 }));
  const flameOuterMat = trackM(new THREE.MeshBasicMaterial({ color: 0xff6b1a }));
  const flameGeo = trackG(new THREE.ConeGeometry(0.32, 1.05, 10));
  const ovenFlames: THREE.Mesh[] = [];
  const flameOffsets: [number, number, number, boolean][] = [
    [-0.62, 0.52, -3.05, false],
    [-0.22, 0.64, -3.2, true],
    [0.2, 0.68, -3.15, true],
    [0.58, 0.52, -3.05, false],
    [0.0, 0.5, -2.95, false],
  ];
  for (const [fx, fy, fz, isCore] of flameOffsets) {
    const fl = new THREE.Mesh(flameGeo, isCore ? flameCoreMat : flameOuterMat);
    fl.position.set(fx, fy, fz);
    pizzaKitchenGroup.add(fl);
    ovenFlames.push(fl);
  }

  // Dynamic flickering warm firelight streaming out of the brick oven onto the pizza!
  const fireIntensityScale = Math.pow(CULINARY_METER_SCALE, 1.35);
  const ovenFireLight = new THREE.PointLight(
    0xff7d29,
    13.0 * fireIntensityScale,
    15 * CULINARY_METER_SCALE,
    1.35
  );
  ovenFireLight.position.set(0, 1.15, -2.25);
  pizzaKitchenGroup.add(ovenFireLight);

  // 2d. Stainless Steel Prep Counter, Wall Shelves, Mixing Bowls & Appliances!
  // Left Stainless Steel Prep Table + Upper Wall Shelf
  const leftPrepTop = new THREE.Mesh(trackG(new THREE.BoxGeometry(3.4, 0.14, 2.2)), steelMat);
  leftPrepTop.position.set(-4.8, -0.1, -2.8);
  pizzaKitchenGroup.add(leftPrepTop);

  const legGeo = trackG(new THREE.CylinderGeometry(0.055, 0.055, 1.72, 8));
  for (const [lx, lz] of [
    [-6.2, -1.9],
    [-3.4, -1.9],
    [-6.2, -3.7],
    [-3.4, -3.7],
  ]) {
    const leg = new THREE.Mesh(legGeo, steelMat);
    leg.position.set(lx, -0.98, lz);
    pizzaKitchenGroup.add(leg);
  }

  // Upper stainless wall shelf on the left with stacked steel prep bowls & olive oil bottle
  const shelfGeo = trackG(new THREE.BoxGeometry(3.4, 0.08, 0.75));
  const leftShelf1 = new THREE.Mesh(shelfGeo, steelMat);
  leftShelf1.position.set(-4.8, 2.15, -5.85);
  pizzaKitchenGroup.add(leftShelf1);

  const leftShelf2 = new THREE.Mesh(shelfGeo, steelMat);
  leftShelf2.position.set(-4.8, 3.45, -5.85);
  pizzaKitchenGroup.add(leftShelf2);

  // Stainless steel bowls & tins sitting on shelves
  const bowlGeo = trackG(new THREE.SphereGeometry(0.32, 16, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55));
  const tinMat = trackM(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.2 }));
  const tinGeo = trackG(new THREE.CylinderGeometry(0.22, 0.22, 0.48, 14));
  for (const bx of [-5.6, -4.85]) {
    const bowl = new THREE.Mesh(bowlGeo, steelMat);
    bowl.position.set(bx, 2.48, -5.75);
    pizzaKitchenGroup.add(bowl);
  }
  for (const tx of [-5.4, -4.75, -4.1]) {
    const tin = new THREE.Mesh(tinGeo, tinMat);
    tin.position.set(tx, 3.74, -5.78);
    pizzaKitchenGroup.add(tin);
  }

  // Right Side: Tall Stainless Commercial Kitchen Fridge / Appliance + Prep Counter
  const fridge = new THREE.Mesh(trackG(new THREE.BoxGeometry(2.6, 5.4, 2.2)), steelMat);
  fridge.position.set(5.3, 0.85, -4.8);
  pizzaKitchenGroup.add(fridge);

  const fridgeHandle = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.08, 1.4, 0.14)), darkSteelMat);
  fridgeHandle.position.set(4.25, 1.5, -3.65);
  pizzaKitchenGroup.add(fridgeHandle);

  const rightPrepTop = new THREE.Mesh(trackG(new THREE.BoxGeometry(2.4, 0.14, 2.1)), steelMat);
  rightPrepTop.position.set(4.5, -0.1, -2.2);
  pizzaKitchenGroup.add(rightPrepTop);

  // Commercial Stainless Range Hood above the brick oven
  const hood = new THREE.Mesh(trackG(new THREE.BoxGeometry(6.8, 0.72, 2.4)), steelMat);
  hood.position.set(0, 4.95, -2.5);
  pizzaKitchenGroup.add(hood);

  // Front stainless prep ledge extending gently beneath the foreground of the pulled-out pizza peel
  const frontLedge = new THREE.Mesh(trackG(new THREE.BoxGeometry(6.4, 0.16, 2.2)), steelMat);
  frontLedge.position.set(0, -0.08, 0.95);
  frontLedge.receiveShadow = true;
  pizzaKitchenGroup.add(frontLedge);

  // =========================================================================
  // 3. RETRO FAST-FOOD BURGER DINER HERO ENVIRONMENT (Burger Spotlight)
  // =========================================================================
  const dinerCounterMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7f2e8,
      roughness: 0.22,
      clearcoat: 0.75,
      clearcoatRoughness: 0.12,
    })
  );
  const dinerRedMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xd62828,
      roughness: 0.3,
      clearcoat: 0.65,
    })
  );
  const chromeMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xe6e9ef,
      metalness: 0.92,
      roughness: 0.16,
    })
  );
  const dinerGoldNeonMat = trackM(
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );

  // Sleek retro formica diner counter + chrome edge trim
  const dCounter = new THREE.Mesh(trackG(new THREE.BoxGeometry(16, 0.22, 6.4)), dinerCounterMat);
  dCounter.position.set(0, -0.11, 0);
  dCounter.receiveShadow = true;
  burgerDinerGroup.add(dCounter);

  const dChromeTrim = new THREE.Mesh(trackG(new THREE.BoxGeometry(16.05, 0.08, 6.46)), chromeMat);
  dChromeTrim.position.set(0, -0.22, 0);
  burgerDinerGroup.add(dChromeTrim);

  // Classic checkered diner floor lower down
  const dFloor = new THREE.Mesh(trackG(new THREE.PlaneGeometry(26, 18)), checkerMat);
  dFloor.rotation.x = -Math.PI / 2;
  dFloor.position.set(0, -2.2, -2);
  burgerDinerGroup.add(dFloor);

  // Subway-tiled diner back wall with retro red diner stripe & glowing golden marquee bar
  const dBackWall = new THREE.Mesh(trackG(new THREE.PlaneGeometry(24, 12)), subwayMat);
  dBackWall.position.set(0, 3.6, -5.6);
  burgerDinerGroup.add(dBackWall);

  const dRedBand = new THREE.Mesh(trackG(new THREE.BoxGeometry(24, 1.35, 0.18)), dinerRedMat);
  dRedBand.position.set(0, 2.35, -5.48);
  burgerDinerGroup.add(dRedBand);

  const dChromeRail1 = new THREE.Mesh(trackG(new THREE.BoxGeometry(24, 0.12, 0.24)), chromeMat);
  dChromeRail1.position.set(0, 3.06, -5.45);
  burgerDinerGroup.add(dChromeRail1);

  const dChromeRail2 = new THREE.Mesh(trackG(new THREE.BoxGeometry(24, 0.12, 0.24)), chromeMat);
  dChromeRail2.position.set(0, 1.64, -5.45);
  burgerDinerGroup.add(dChromeRail2);

  // Overhead retro Diner Menu Board sign
  const dSignFrame = new THREE.Mesh(trackG(new THREE.BoxGeometry(8.4, 1.45, 0.28)), dinerRedMat);
  dSignFrame.position.set(0, 4.75, -5.25);
  burgerDinerGroup.add(dSignFrame);

  const dSignFace = new THREE.Mesh(
    trackG(new THREE.BoxGeometry(7.9, 1.12, 0.3)),
    trackM(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }))
  );
  dSignFace.position.set(0, 4.75, -5.22);
  burgerDinerGroup.add(dSignFace);

  const dNeonStrip = new THREE.Mesh(trackG(new THREE.BoxGeometry(8.5, 0.08, 0.32)), dinerGoldNeonMat);
  dNeonStrip.position.set(0, 4.02, -5.18);
  burgerDinerGroup.add(dNeonStrip);

  const update = (elapsed: number, dish: DishType) => {
    parfaitMeterRoot.visible = dish === 'parfait';
    pizzaMeterRoot.visible = dish === 'pizza';
    burgerMeterRoot.visible = dish === 'burger';

    if (dish === 'pizza') {
      ovenFireLight.intensity =
        (11.5 + Math.sin(elapsed * 11.2) * 2.2 + Math.cos(elapsed * 17.5) * 1.1) * fireIntensityScale;
      for (let i = 0; i < ovenFlames.length; i++) {
        const fl = ovenFlames[i];
        const sy = 0.85 + Math.sin(elapsed * 13 + i * 2.1) * 0.25;
        const sx = 0.9 + Math.cos(elapsed * 9 + i * 1.7) * 0.14;
        fl.scale.set(sx, sy, sx);
      }
    }
  };

  return {
    parfaitGroup: parfaitMeterRoot,
    pizzaKitchenGroup: pizzaMeterRoot,
    burgerDinerGroup: burgerMeterRoot,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
