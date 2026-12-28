import * as THREE from 'three';
import { KART_THEMES, type KartThemeId } from '../../suzuka_grand_prix/kartPresets';
import { resolveExternalAircraftSpec } from '../../asset_catalog/cc0AircraftManifest';
import { mountCc0VehicleGlb } from '../../asset_catalog/cc0VehicleLoader';
import type { PaintFinishId } from '@/types/roster';
import type { SkyAircraftPaintMode, SkyAircraftType } from './types';

export interface BuiltAircraft {
  group: THREE.Group;
  flames: THREE.Mesh[];
  propeller?: THREE.Object3D;
  bodyMaterials: THREE.MeshLambertMaterial[];
  stripeMaterials: THREE.MeshLambertMaterial[];
  accentMaterials: THREE.MeshLambertMaterial[];
  applyTheme?: (themeId: KartThemeId, paintMode?: SkyAircraftPaintMode, finish?: PaintFinishId) => void;
  dispose: () => void;
}

export interface BuildAircraftOptions {
  simplified?: boolean;
  hideLandingGear?: boolean;
  paintMode?: SkyAircraftPaintMode;
  finish?: PaintFinishId;
  scale?: number;
}

/**
 * Clean-room procedural 3D aircraft builder (plus external CC0 GLB mounting for unlocked VIP Hangar aircraft)
 * adhering strictly to Universal 3D Metric Scale (1 unit = 1m).
 * Forward axis = -Z (North), Up = +Y, Right = +X.
 * Wingspan ~2.4–2.75m, Length ~2.8m — ideal scale for flying over the 135m 3D Town.
 */
export function buildProceduralAircraft(
  type: SkyAircraftType,
  themeId: KartThemeId = 'RED_COMET',
  options?: BuildAircraftOptions
): BuiltAircraft {
  const externalSpec = resolveExternalAircraftSpec(type);
  if (externalSpec) {
    const visualScale = options?.scale ?? 1.0;
    const root = new THREE.Group();
    root.name = `SkyAircraftGLB_${type.replace(/[^a-z0-9_]+/gi, '_')}`;
    root.scale.set(1, 1, 1);

    const content = new THREE.Group();
    content.name = 'SkyAircraftGLBContent';
    if (visualScale !== 1.0) {
      content.scale.setScalar(visualScale);
    }
    root.add(content);

    const mounted = mountCc0VehicleGlb(externalSpec.url, {
      defaultScaleMode: 'tomica',
      targetSpanMeters: 2.75,
      yawOffset: externalSpec.variant.yawOffset ?? 0,
      centerVertically: true,
      hideNodeNames:
        options?.hideLandingGear !== false && externalSpec.variant.hideGearInFlight
          ? ['gear']
          : undefined,
      enableCleanPaint: true,
      paintStrategy: externalSpec.paintStrategy,
      defaultPaintMode: options?.paintMode ?? 'original',
      defaultFinish: options?.finish ?? 'gloss',
      defaultLivery: themeId,
    });
    content.add(mounted.group);

    // Rear afterburner glow cone so turbo boosts animate cleanly on every external aircraft
    const flameGeo = new THREE.ConeGeometry(0.16, 0.92, 8);
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.46);
    const flameOuterMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x38bdf8).multiplyScalar(1.45),
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    });
    const flameCoreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfef08a).multiplyScalar(1.45),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const flame = new THREE.Mesh(flameGeo, flameOuterMat);
    flame.position.set(0, -0.02, 1.38);
    const inner = new THREE.Mesh(flameGeo, flameCoreMat);
    inner.scale.set(0.58, 0.58, 0.65);
    flame.add(inner);
    content.add(flame);

    const applyTheme = (
      nextThemeId: KartThemeId,
      nextPaintMode?: SkyAircraftPaintMode,
      nextFinish?: PaintFinishId
    ) => {
      if (nextPaintMode) {
        mounted.onAction?.('paint_mode', nextPaintMode);
      }
      if (nextFinish) {
        mounted.onAction?.('finish', nextFinish);
      }
      mounted.onAction?.('livery', nextThemeId);
    };

    const dispose = () => {
      mounted.dispose();
      flameGeo.dispose();
      flameOuterMat.dispose();
      flameCoreMat.dispose();
    };

    return {
      group: root,
      flames: [flame],
      bodyMaterials: [],
      stripeMaterials: [],
      accentMaterials: [],
      applyTheme,
      dispose,
    };
  }

  const theme = KART_THEMES[themeId] || KART_THEMES.RED_COMET;
  const simplified = !!options?.simplified;
  const visualScale = options?.scale ?? 1.0;

  const group = new THREE.Group();
  group.name = `SkyAircraft_${type}`;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const bodyMaterials: THREE.MeshLambertMaterial[] = [];
  const stripeMaterials: THREE.MeshLambertMaterial[] = [];
  const accentMaterials: THREE.MeshLambertMaterial[] = [];
  const flames: THREE.Mesh[] = [];
  let propeller: THREE.Object3D | undefined;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const primaryMat = trackMat(new THREE.MeshLambertMaterial({ color: theme.colorHex }));
  const stripeMat = trackMat(new THREE.MeshLambertMaterial({ color: theme.stripeHex }));
  const accentMat = trackMat(new THREE.MeshLambertMaterial({ color: theme.rimHex }));
  const canopyMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: theme.visorHex,
      emissive: theme.visorHex,
      emissiveIntensity: 0.25,
    })
  );
  const darkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x1e293b }));
  const flameOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x38bdf8).multiplyScalar(1.45),
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    })
  );
  const flameCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfef08a).multiplyScalar(1.45),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    })
  );

  bodyMaterials.push(primaryMat);
  stripeMaterials.push(stripeMat);
  accentMaterials.push(accentMat);

  if (type === 'JET') {
    // Sleek twin-tail arcade sports jet (friendly non-combat homage to F-15 silhouette)
    // Main fuselage
    const fuseGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.34, 2.2));
    const fuse = new THREE.Mesh(fuseGeo, primaryMat);
    fuse.position.set(0, 0, 0.1);
    group.add(fuse);

    // Tapered nose cone pointing toward -Z
    const noseGeo = trackGeo(new THREE.ConeGeometry(0.32, 0.95, 6));
    noseGeo.rotateX(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, stripeMat);
    nose.position.set(0, -0.02, -1.45);
    group.add(nose);

    // Racing spine stripe
    const spineGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.08, 1.95));
    const spine = new THREE.Mesh(spineGeo, stripeMat);
    spine.position.set(0, 0.19, 0.1);
    group.add(spine);

    // Bubble canopy
    const canopyGeo = trackGeo(new THREE.SphereGeometry(0.24, 10, 8));
    canopyGeo.scale(0.85, 0.65, 2.1);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.2, -0.45);
    group.add(canopy);

    // Swept main delta wings (left & right)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.55);
    wingShape.lineTo(1.22, -0.35);
    wingShape.lineTo(1.22, -0.68);
    wingShape.lineTo(0, -0.58);
    wingShape.closePath();

    const wingExtrude = trackGeo(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.06,
        bevelEnabled: false,
      })
    );
    wingExtrude.rotateX(-Math.PI / 2);

    const rightWing = new THREE.Mesh(wingExtrude, primaryMat);
    rightWing.position.set(0.24, -0.02, 0.18);
    group.add(rightWing);

    const leftWing = new THREE.Mesh(wingExtrude, primaryMat);
    leftWing.scale.x = -1;
    leftWing.position.set(-0.24, -0.02, 0.18);
    group.add(leftWing);

    // Wingtip accent winglets (makes aircraft silhouette pop clearly against sky)
    const tipGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.08, 0.42));
    const tipL = new THREE.Mesh(tipGeo, accentMat);
    tipL.position.set(-1.38, 0.02, 0.68);
    group.add(tipL);
    const tipR = new THREE.Mesh(tipGeo, accentMat);
    tipR.position.set(1.38, 0.02, 0.68);
    group.add(tipR);

    // Twin vertical tail fins (classic Eagle silhouette)
    const finGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.56, 0.62));
    const finL = new THREE.Mesh(finGeo, stripeMat);
    finL.position.set(-0.32, 0.34, 0.85);
    finL.rotation.z = 0.14;
    group.add(finL);

    const finR = new THREE.Mesh(finGeo, stripeMat);
    finR.position.set(0.32, 0.34, 0.85);
    finR.rotation.z = -0.14;
    group.add(finR);

    // Horizontal rear stabilizers
    if (!simplified) {
      const stabGeo = trackGeo(new THREE.BoxGeometry(1.12, 0.05, 0.36));
      const stab = new THREE.Mesh(stabGeo, primaryMat);
      stab.position.set(0, 0.0, 1.02);
      group.add(stab);
    }

    // Dual thruster nozzles + glowing afterburner cones
    const nozzleGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.14, 0.24, 8));
    nozzleGeo.rotateX(Math.PI / 2);
    const flameGeo = trackGeo(new THREE.ConeGeometry(0.13, 0.9, 8));
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.45);

    for (const sx of [-0.16, 0.16]) {
      const nozzle = new THREE.Mesh(nozzleGeo, darkMat);
      nozzle.position.set(sx, -0.02, 1.24);
      group.add(nozzle);

      const flame = new THREE.Mesh(flameGeo, flameOuterMat);
      flame.position.set(sx, -0.02, 1.32);
      group.add(flame);
      flames.push(flame);

      if (!simplified) {
        const inner = new THREE.Mesh(flameGeo, flameCoreMat);
        inner.scale.set(0.58, 0.58, 0.65);
        flame.add(inner);
      }
    }
  } else if (type === 'PROP') {
    // Classic bright aerobatic monoplane with spinning nose propeller
    const fuseGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.13, 2.35, 8));
    fuseGeo.rotateX(Math.PI / 2);
    const fuse = new THREE.Mesh(fuseGeo, primaryMat);
    group.add(fuse);

    const cowlGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 0.42, 8));
    cowlGeo.rotateX(Math.PI / 2);
    const cowl = new THREE.Mesh(cowlGeo, accentMat);
    cowl.position.set(0, 0, -1.22);
    group.add(cowl);

    // High-visibility broad straight wings
    const wingGeo = trackGeo(new THREE.BoxGeometry(2.75, 0.08, 0.66));
    const wing = new THREE.Mesh(wingGeo, stripeMat);
    wing.position.set(0, 0.08, -0.25);
    group.add(wing);

    const wingAccentGeo = trackGeo(new THREE.BoxGeometry(2.8, 0.09, 0.14));
    const wingAccent = new THREE.Mesh(wingAccentGeo, primaryMat);
    wingAccent.position.set(0, 0.08, -0.5);
    group.add(wingAccent);

    // Canopy
    const canopyGeo = trackGeo(new THREE.SphereGeometry(0.22, 10, 8));
    canopyGeo.scale(0.95, 0.8, 1.5);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.22, 0.05);
    group.add(canopy);

    // Tail fin & horizontal stabilizer
    const vTailGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.55, 0.5));
    const vTail = new THREE.Mesh(vTailGeo, accentMat);
    vTail.position.set(0, 0.28, 0.98);
    group.add(vTail);

    const hTailGeo = trackGeo(new THREE.BoxGeometry(1.05, 0.06, 0.34));
    const hTail = new THREE.Mesh(hTailGeo, stripeMat);
    hTail.position.set(0, 0.04, 1.0);
    group.add(hTail);

    // Spinning propeller group
    const propGroup = new THREE.Group();
    propGroup.position.set(0, 0, -1.46);
    const hubGeo = trackGeo(new THREE.ConeGeometry(0.1, 0.22, 8));
    hubGeo.rotateX(-Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, accentMat);
    propGroup.add(hub);

    const bladeGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.1, 0.03));
    const blade1 = new THREE.Mesh(bladeGeo, darkMat);
    propGroup.add(blade1);
    const blade2 = new THREE.Mesh(bladeGeo, darkMat);
    blade2.rotation.z = Math.PI / 2;
    propGroup.add(blade2);

    group.add(propGroup);
    propeller = propGroup;

    // Subtle boost slipstream cone at tail
    const flameGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.85, 8));
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.42);
    const flame = new THREE.Mesh(flameGeo, flameOuterMat);
    flame.position.set(0, 0, 1.18);
    group.add(flame);
    flames.push(flame);
  } else {
    // PAPER: Crisp folded origami paper airplane with bold livery trim
    const wingGeo = trackGeo(new THREE.BufferGeometry());
    const vertices = new Float32Array([
      // Left upper wing
      0, 0.06, -1.45,   -1.25, 0.14, 1.1,   -0.16, 0.02, 1.05,
      // Right upper wing
      0, 0.06, -1.45,   0.16, 0.02, 1.05,   1.25, 0.14, 1.1,
      // Left keel side
      0, 0.06, -1.45,   -0.16, 0.02, 1.05,   0, -0.34, 0.95,
      // Right keel side
      0, 0.06, -1.45,   0, -0.34, 0.95,   0.16, 0.02, 1.05,
    ]);
    wingGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    wingGeo.computeVertexNormals();

    const paperMat = trackMat(
      new THREE.MeshLambertMaterial({
        color: 0xf8fafc,
        side: THREE.DoubleSide,
      })
    );
    const paperMesh = new THREE.Mesh(wingGeo, paperMat);
    group.add(paperMesh);

    // Colorful fold stripes along the wings so every student's livery stands out
    const stripeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.03, 1.85));
    const stripeL = new THREE.Mesh(stripeGeo, primaryMat);
    stripeL.position.set(-0.48, 0.1, 0.15);
    stripeL.rotation.y = 0.36;
    group.add(stripeL);

    const stripeR = new THREE.Mesh(stripeGeo, primaryMat);
    stripeR.position.set(0.48, 0.1, 0.15);
    stripeR.rotation.y = -0.36;
    group.add(stripeR);

    const keelAccentGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.24, 1.5));
    const keelAccent = new THREE.Mesh(keelAccentGeo, accentMat);
    keelAccent.position.set(0, -0.14, 0.18);
    group.add(keelAccent);

    const flameGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.9, 6));
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.45);
    const flame = new THREE.Mesh(flameGeo, flameOuterMat);
    flame.position.set(0, -0.05, 1.05);
    group.add(flame);
    flames.push(flame);
  }

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  let exportedGroup = group;
  if (visualScale !== 1.0) {
    const root = new THREE.Group();
    root.name = `SkyAircraft_${type}`;
    root.scale.set(1, 1, 1);
    group.scale.setScalar(visualScale);
    root.add(group);
    exportedGroup = root;
  }

  return {
    group: exportedGroup,
    flames,
    propeller,
    bodyMaterials,
    stripeMaterials,
    accentMaterials,
    dispose,
  };
}

/** Updates aircraft visual color theme without rebuilding geometry */
export function applyAircraftTheme(
  aircraft: BuiltAircraft,
  themeId: KartThemeId,
  paintMode?: SkyAircraftPaintMode,
  finish?: PaintFinishId
): void {
  if (aircraft.applyTheme) {
    aircraft.applyTheme(themeId, paintMode, finish);
    return;
  }
  const theme = KART_THEMES[themeId] || KART_THEMES.RED_COMET;
  aircraft.bodyMaterials.forEach((m) => m.color.setHex(theme.colorHex));
  aircraft.stripeMaterials.forEach((m) => m.color.setHex(theme.stripeHex));
  aircraft.accentMaterials.forEach((m) => m.color.setHex(theme.rimHex));
}

/** Creates a compact floating nickname + score badge sprite above remote multiplayer planes */
export function buildPilotNameplateSprite(nickname: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 48, 24);
    ctx.fill();

    ctx.strokeStyle = colorHex || '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px "BIZ UDPGothic", "Zen Maru Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nickname.slice(0, 10), 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.8, 1.2, 1);
  sprite.position.set(0, 1.8, 0);
  sprite.userData._tex = tex;
  return sprite;
}
