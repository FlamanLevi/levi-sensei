import * as THREE from 'three';

export type ClassroomPrecipitationId =
  | 'NONE'
  | 'LIGHT_RAIN'
  | 'HEAVY_RAIN'
  | 'LIGHT_SNOW'
  | 'HEAVY_SNOW';

export interface ClassroomPrecipitationSystem {
  mesh: THREE.Object3D;
  kind: 'RAIN' | 'SNOW';
  isHeavy: boolean;
  count: number;
  uniforms: {
    uTime: { value: number };
    uCameraPos: { value: THREE.Vector3 };
    uOpacity: { value: number };
    uLightning: { value: number };
  };
  /** Updates uniforms and returns a gentle classroom-safe lightning glow [0..0.42] for HEAVY_RAIN. */
  update: (timeSec: number, cameraPos: THREE.Vector3) => number;
  dispose: () => void;
}

/**
 * Computes a gentle, non-strobing distant lightning glow in [0..0.42]
 * spaced roughly every ~11 seconds during heavy thunderstorms.
 */
function sampleStormLightningGlow(timeSec: number): number {
  const windowSec = 11.0;
  const bucket = Math.floor(timeSec / windowSec);
  const localT = timeSec - bucket * windowSec;
  // Deterministic hash -> peak offset inside [2.5s .. 8.5s] of each storm window
  const h = Math.sin(bucket * 127.1 + 311.7) * 43758.5453;
  const frac = h - Math.floor(h);
  const peak = 2.5 + frac * 6.0;
  const d1 = localT - peak;
  const d2 = localT - (peak + 0.36);
  const g1 = Math.exp(-(d1 * d1) / 0.022);
  const g2 = 0.65 * Math.exp(-(d2 * d2) / 0.032);
  return Math.min(0.42, (g1 + g2) * 0.42);
}

/**
 * Shared 1-draw-call camera-anchored GPU precipitation engine for classroom WebGL budgets.
 * - Rain uses camera-facing ribbon quads (`THREE.Mesh`) instead of `THREE.LineSegments` so
 *   Heavy Rain reads unmistakably thicker than Light Rain across iPads, Dynabooks, and 8m TVs.
 * - Snow uses soft circular `THREE.Points` with dual near/far shells and howling diagonal wind
 *   in Blizzard (`HEAVY_SNOW`) mode.
 * - Zero per-frame CPU particle iteration.
 */
export function createClassroomPrecipitationSystem(
  precipitation: ClassroomPrecipitationId | undefined,
  lowPower: boolean
): ClassroomPrecipitationSystem | null {
  if (!precipitation || precipitation === 'NONE') return null;

  const isRain = precipitation === 'LIGHT_RAIN' || precipitation === 'HEAVY_RAIN';
  const isHeavy = precipitation === 'HEAVY_RAIN' || precipitation === 'HEAVY_SNOW';

  const uniforms = {
    uTime: { value: 0.0 },
    uCameraPos: { value: new THREE.Vector3() },
    uOpacity: {
      value: isRain ? (isHeavy ? 0.86 : 0.48) : isHeavy ? 0.94 : 0.62,
    },
    uLightning: { value: 0.0 },
  };

  let rng = 987654321;
  const nextRand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  if (isRain) {
    const count = isHeavy ? (lowPower ? 2600 : 4000) : lowPower ? 480 : 720;
    const innerCount = isHeavy ? Math.floor(count * 0.4) : 0;

    const positions = new Float32Array(count * 4 * 3);
    const corners = new Float32Array(count * 4 * 2);
    const meta = new Float32Array(count * 4 * 2);
    const indices = new Uint32Array(count * 6);

    for (let i = 0; i < count; i++) {
      const isInner = i < innerCount;
      const boxW = isInner ? 24.0 : isHeavy ? 56.0 : 54.0;
      const boxH = isInner ? 16.0 : isHeavy ? 30.0 : 28.0;
      const px = (nextRand() - 0.5) * boxW;
      const py = (nextRand() - 0.5) * boxH;
      const pz = (nextRand() - 0.5) * boxW;
      const shellFlag = isInner ? 0.0 : 1.0;
      const jitter = 0.78 + nextRand() * 0.46;

      const vBase = i * 4;
      const pBase = vBase * 3;
      const cBase = vBase * 2;
      const iBase = i * 6;

      for (let k = 0; k < 4; k++) {
        positions[pBase + k * 3 + 0] = px;
        positions[pBase + k * 3 + 1] = py;
        positions[pBase + k * 3 + 2] = pz;
        meta[cBase + k * 2 + 0] = shellFlag;
        meta[cBase + k * 2 + 1] = jitter;
      }

      // (-1, 0) top-left, (+1, 0) top-right, (-1, 1) bottom-left, (+1, 1) bottom-right
      corners[cBase + 0] = -1.0;
      corners[cBase + 1] = 0.0;
      corners[cBase + 2] = 1.0;
      corners[cBase + 3] = 0.0;
      corners[cBase + 4] = -1.0;
      corners[cBase + 5] = 1.0;
      corners[cBase + 6] = 1.0;
      corners[cBase + 7] = 1.0;

      indices[iBase + 0] = vBase + 0;
      indices[iBase + 1] = vBase + 1;
      indices[iBase + 2] = vBase + 2;
      indices[iBase + 3] = vBase + 1;
      indices[iBase + 4] = vBase + 3;
      indices[iBase + 5] = vBase + 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aCorner', new THREE.BufferAttribute(corners, 2));
    geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    const dropWidth = isHeavy ? 0.072 : 0.024;
    const dropLen = isHeavy ? 2.9 : 1.25;
    const fallX = isHeavy ? -11.5 : -3.2;
    const fallY = isHeavy ? -42.0 : -26.0;
    const fallZ = isHeavy ? -5.8 : -2.0;
    const gustAmp = isHeavy ? 2.4 : 0.35;

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec2 aCorner;
        attribute vec2 aMeta;
        uniform float uTime;
        uniform vec3 uCameraPos;
        varying vec2 vUv;
        varying float vAlpha;

        void main() {
          float shellFlag = aMeta.x;
          float jitter = aMeta.y;
          vec3 boxSize = shellFlag < 0.5 ? vec3(24.0, 16.0, 24.0) : vec3(${isHeavy ? '56.0, 30.0, 56.0' : '54.0, 28.0, 54.0'});
          vec3 halfBox = boxSize * 0.5;
          float gust = sin(uTime * 1.1) * ${gustAmp.toFixed(2)};
          vec3 vel = vec3(${fallX.toFixed(2)} + gust, ${fallY.toFixed(2)}, ${fallZ.toFixed(2)}) * jitter;
          vec3 rel = mod(position + vel * uTime - uCameraPos + halfBox, boxSize) - halfBox;
          vec3 anchor = uCameraPos + rel;

          vec3 streakDir = normalize(vel);
          vec3 viewDir = normalize(uCameraPos - anchor);
          vec3 side = cross(streakDir, viewDir);
          float sideLen = length(side);
          side = sideLen > 0.001 ? side / sideLen : vec3(1.0, 0.0, 0.0);

          float len = ${dropLen.toFixed(3)} * jitter;
          float halfW = ${(dropWidth * 0.5).toFixed(4)} * (shellFlag < 0.5 ? 0.92 : 1.05);
          vec3 worldPos = anchor + streakDir * (aCorner.y * len) + side * (aCorner.x * halfW);

          float dist = length(rel);
          float nearFade = smoothstep(1.2, 3.0, dist);
          float outerR = halfBox.x * 0.96;
          float innerR = halfBox.x * 0.62;
          float edgeFade = 1.0 - smoothstep(innerR, outerR, length(rel.xz));

          vUv = vec2(aCorner.x * 0.5 + 0.5, aCorner.y);
          vAlpha = nearFade * edgeFade;
          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform float uLightning;
        varying vec2 vUv;
        varying float vAlpha;

        void main() {
          float edge = 1.0 - smoothstep(0.18, 0.5, abs(vUv.x - 0.5));
          float streakGrad = smoothstep(0.0, 0.92, vUv.y);
          float alpha = edge * streakGrad * vAlpha * uOpacity;
          if (alpha < 0.01) discard;
          vec3 col = vec3(0.84, 0.92, 1.0) + vec3(0.16, 0.18, 0.22) * uLightning;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = isHeavy ? 'ClassroomHeavyRainRibbons' : 'ClassroomLightRainRibbons';
    mesh.frustumCulled = false;
    mesh.renderOrder = 200;

    return {
      mesh,
      kind: 'RAIN',
      isHeavy,
      count,
      uniforms,
      update: (timeSec: number, cameraPos: THREE.Vector3) => {
        uniforms.uTime.value = timeSec;
        uniforms.uCameraPos.value.copy(cameraPos);
        const lightning = isHeavy ? sampleStormLightningGlow(timeSec) : 0.0;
        uniforms.uLightning.value = lightning;
        return lightning;
      },
      dispose: () => {
        geo.dispose();
        mat.dispose();
      },
    };
  }

  // Snow / Blizzard (dual near/far shells in 1 draw call)
  const count = isHeavy ? (lowPower ? 2800 : 4200) : lowPower ? 520 : 800;
  const innerCount = isHeavy ? Math.floor(count * 0.4) : 0;

  const positions = new Float32Array(count * 3);
  const flakeMeta = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const isInner = i < innerCount;
    const boxW = isInner ? 24.0 : isHeavy ? 58.0 : 56.0;
    const boxH = isInner ? 16.0 : isHeavy ? 30.0 : 28.0;
    positions[i * 3 + 0] = (nextRand() - 0.5) * boxW;
    positions[i * 3 + 1] = (nextRand() - 0.5) * boxH;
    positions[i * 3 + 2] = (nextRand() - 0.5) * boxW;
    flakeMeta[i * 3 + 0] = nextRand() * Math.PI * 2.0;
    flakeMeta[i * 3 + 1] = (isHeavy ? 0.72 : 0.65) + nextRand() * (isHeavy ? 0.83 : 0.75);
    flakeMeta[i * 3 + 2] = isInner ? 0.0 : 1.0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aFlakeMeta', new THREE.BufferAttribute(flakeMeta, 3));

  const fallSpeed = isHeavy ? 12.5 : 4.2;
  const windX = isHeavy ? 18.0 : 1.1;
  const windZ = isHeavy ? 8.5 : 0.8;
  const swayAmp = isHeavy ? 4.6 : 2.0;
  const swayFreq = isHeavy ? 2.3 : 1.35;
  const gustX = isHeavy ? 5.0 : 0.0;
  const sizeMul = isHeavy ? 195.0 : 105.0;
  const minPt = isHeavy ? 3.2 : 2.2;
  const maxPt = isHeavy ? 17.5 : 9.5;

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aFlakeMeta;
      uniform float uTime;
      uniform vec3 uCameraPos;
      varying float vAlpha;

      void main() {
        float phase = aFlakeMeta.x;
        float sizeScale = aFlakeMeta.y;
        float shellFlag = aFlakeMeta.z;
        vec3 boxSize = shellFlag < 0.5 ? vec3(24.0, 16.0, 24.0) : vec3(${isHeavy ? '58.0, 30.0, 58.0' : '56.0, 28.0, 56.0'});
        vec3 halfBox = boxSize * 0.5;
        float gustOffset = sin(uTime * 0.9) * ${gustX.toFixed(1)} * uTime * 0.0;
        float dynamicWindX = ${windX.toFixed(1)} + sin(uTime * 0.9) * ${gustX.toFixed(1)};
        vec3 fallOffset = vec3(
          sin(uTime * ${swayFreq.toFixed(2)} + phase) * ${swayAmp.toFixed(1)} - uTime * dynamicWindX + gustOffset,
          -uTime * ${fallSpeed.toFixed(1)},
          cos(uTime * ${(swayFreq * 0.88).toFixed(2)} + phase * 1.7) * ${swayAmp.toFixed(1)} - uTime * ${windZ.toFixed(1)}
        );
        vec3 rel = mod(position + fallOffset - uCameraPos + halfBox, boxSize) - halfBox;
        vec3 worldPos = uCameraPos + rel;
        vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
        float dist = max(1.5, -mvPosition.z);
        gl_PointSize = clamp((${sizeMul.toFixed(1)} * sizeScale) / dist, ${minPt.toFixed(1)}, ${maxPt.toFixed(1)});
        float nearFade = smoothstep(1.2, 2.8, length(rel));
        float edgeFade = 1.0 - smoothstep(halfBox.x * 0.62, halfBox.x * 0.96, length(rel.xz));
        vAlpha = nearFade * edgeFade;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAlpha;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.12, d);
        gl_FragColor = vec4(0.96, 0.98, 1.0, soft * vAlpha * uOpacity);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = isHeavy ? 'ClassroomBlizzardSnow' : 'ClassroomLightSnow';
  points.frustumCulled = false;
  points.renderOrder = 200;

  return {
    mesh: points,
    kind: 'SNOW',
    isHeavy,
    count,
    uniforms,
    update: (timeSec: number, cameraPos: THREE.Vector3) => {
      uniforms.uTime.value = timeSec;
      uniforms.uCameraPos.value.copy(cameraPos);
      uniforms.uLightning.value = 0.0;
      return 0.0;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
