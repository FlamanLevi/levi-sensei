import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  DEFAULT_SKY_SETTINGS,
  coerceSkyWeatherChange,
  resolveSkyAtmosphereSettings,
} from './types';
import { evaluateSuzukaAtmosphere, getLeMansPhaseBadge } from '../../suzuka_grand_prix/trackThemes';
import { createClassroomPrecipitationSystem } from '@/utils/classroomPrecipitation';

test('DEFAULT_SKY_SETTINGS enables Le Mans sunrise-to-midnight cycle with partly cloudy dry sky', () => {
  assert.equal(DEFAULT_SKY_SETTINGS.timeOfDay, 'LE_MANS_CYCLE');
  assert.equal(DEFAULT_SKY_SETTINGS.cloudCover, 'PARTLY_CLOUDY');
  assert.equal(DEFAULT_SKY_SETTINGS.precipitation, 'NONE');
});

test('resolveSkyAtmosphereSettings falls back cleanly for legacy weather presets and prefers explicit fields', () => {
  assert.deepEqual(resolveSkyAtmosphereSettings({ weather: 'SUNNY' }), {
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'PARTLY_CLOUDY',
    precipitation: 'NONE',
  });
  assert.deepEqual(resolveSkyAtmosphereSettings({ weather: 'SUNSET' }), {
    timeOfDay: 'SUNSET',
    cloudCover: 'PARTLY_CLOUDY',
    precipitation: 'NONE',
  });
  assert.deepEqual(resolveSkyAtmosphereSettings({ weather: 'NIGHT' }), {
    timeOfDay: 'NIGHT',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
  });
  assert.deepEqual(resolveSkyAtmosphereSettings({ weather: 'SNOW' }), {
    timeOfDay: 'NOON',
    cloudCover: 'OVERCAST',
    precipitation: 'LIGHT_SNOW',
  });
  assert.deepEqual(
    resolveSkyAtmosphereSettings({
      weather: 'SUNNY',
      timeOfDay: 'SUNRISE',
      cloudCover: 'OVERCAST',
      precipitation: 'HEAVY_RAIN',
    }),
    {
      timeOfDay: 'SUNRISE',
      cloudCover: 'OVERCAST',
      precipitation: 'HEAVY_RAIN',
    }
  );
});

test('coerceSkyWeatherChange keeps cloud cover and precipitation physically consistent', () => {
  // Heavy rain under CLEAR forces OVERCAST
  assert.deepEqual(
    coerceSkyWeatherChange(
      { cloudCover: 'CLEAR', precipitation: 'NONE' },
      { precipitation: 'HEAVY_RAIN' }
    ),
    { cloudCover: 'OVERCAST', precipitation: 'HEAVY_RAIN', weather: 'SUNNY' }
  );

  // Blizzard under PARTLY_CLOUDY forces OVERCAST and sets legacy weather mirror to SNOW
  assert.deepEqual(
    coerceSkyWeatherChange(
      { cloudCover: 'PARTLY_CLOUDY', precipitation: 'NONE' },
      { precipitation: 'HEAVY_SNOW' }
    ),
    { cloudCover: 'OVERCAST', precipitation: 'HEAVY_SNOW', weather: 'SNOW' }
  );

  // Light rain under CLEAR bumps to PARTLY_CLOUDY
  assert.deepEqual(
    coerceSkyWeatherChange(
      { cloudCover: 'CLEAR', precipitation: 'NONE' },
      { precipitation: 'LIGHT_RAIN' }
    ),
    { cloudCover: 'PARTLY_CLOUDY', precipitation: 'LIGHT_RAIN', weather: 'SUNNY' }
  );

  // Light snow under CLEAR bumps to PARTLY_CLOUDY
  assert.deepEqual(
    coerceSkyWeatherChange(
      { cloudCover: 'CLEAR', precipitation: 'NONE' },
      { precipitation: 'LIGHT_SNOW' }
    ),
    { cloudCover: 'PARTLY_CLOUDY', precipitation: 'LIGHT_SNOW', weather: 'SNOW' }
  );

  // Switching cloud cover to CLEAR forces precipitation to NONE
  assert.deepEqual(
    coerceSkyWeatherChange(
      { cloudCover: 'OVERCAST', precipitation: 'HEAVY_RAIN' },
      { cloudCover: 'CLEAR' }
    ),
    { cloudCover: 'CLEAR', precipitation: 'NONE', weather: 'SUNNY' }
  );

  // Switching cloud cover from OVERCAST to PARTLY_CLOUDY steps heavy rain down to light rain
  assert.deepEqual(
    coerceSkyWeatherChange(
      { cloudCover: 'OVERCAST', precipitation: 'HEAVY_RAIN' },
      { cloudCover: 'PARTLY_CLOUDY' }
    ),
    { cloudCover: 'PARTLY_CLOUDY', precipitation: 'LIGHT_RAIN', weather: 'SUNNY' }
  );
});

test('Le Mans cycle progresses smoothly from Sunrise (lights off) through Noon & Sunset to Midnight (stars & lights on)', () => {
  const sunrise = evaluateSuzukaAtmosphere({
    biome: 'SUZUKA',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
    leMansProgress: 0.0,
  });
  const midnight = evaluateSuzukaAtmosphere({
    biome: 'SUZUKA',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
    leMansProgress: 1.0,
  });

  assert.equal(sunrise.nightLightFactor, 0);
  assert.ok(midnight.nightLightFactor > 0.8, `Expected midnight nightLightFactor > 0.8, got ${midnight.nightLightFactor}`);
  assert.ok(midnight.starIntensity > sunrise.starIntensity, 'Expected more stars at midnight than sunrise');
  assert.equal(getLeMansPhaseBadge(0.0).labelEn, 'Sunrise');
  assert.equal(getLeMansPhaseBadge(0.5).labelEn, 'High Noon');
  assert.equal(getLeMansPhaseBadge(0.82).labelEn, 'Sunset');
  assert.equal(getLeMansPhaseBadge(1.0).labelEn, 'Midnight');
});

test('Shared GPU precipitation engine creates dramatic Heavy Rain ribbons & Blizzard snow with zero NaN vertices', () => {
  assert.equal(createClassroomPrecipitationSystem('NONE', false), null);

  const camPos = new THREE.Vector3(0, 10, 20);
  const checkNoNaN = (obj: THREE.Object3D, label: string) => {
    const geom = (obj as THREE.Mesh).geometry;
    assert.ok(geom, `${label} missing geometry`);
    const pos = geom.getAttribute('position');
    assert.ok(pos && pos.count > 0, `${label} missing vertices`);
    for (let i = 0; i < pos.count * pos.itemSize; i++) {
      assert.ok(Number.isFinite(pos.array[i]), `Non-finite vertex in ${label}`);
    }
  };

  const lightRain = createClassroomPrecipitationSystem('LIGHT_RAIN', false)!;
  const heavyRain = createClassroomPrecipitationSystem('HEAVY_RAIN', false)!;
  assert.ok(lightRain.mesh instanceof THREE.Mesh, 'Light rain should use ribbon quad Mesh');
  assert.ok(heavyRain.mesh instanceof THREE.Mesh, 'Heavy rain should use ribbon quad Mesh');
  assert.ok(heavyRain.count > lightRain.count * 3, `Heavy rain (${heavyRain.count}) should far exceed light rain (${lightRain.count})`);
  checkNoNaN(lightRain.mesh, 'LIGHT_RAIN');
  checkNoNaN(heavyRain.mesh, 'HEAVY_RAIN');
  const glow = heavyRain.update(5.0, camPos);
  assert.ok(glow >= 0 && glow <= 0.42, `Lightning glow must stay classroom-safe [0..0.42], got ${glow}`);
  lightRain.dispose();
  heavyRain.dispose();

  const lightSnow = createClassroomPrecipitationSystem('LIGHT_SNOW', false)!;
  const blizzard = createClassroomPrecipitationSystem('HEAVY_SNOW', false)!;
  assert.ok(lightSnow.mesh instanceof THREE.Points, 'Light snow should use Points');
  assert.ok(blizzard.mesh instanceof THREE.Points, 'Blizzard should use Points');
  assert.ok(blizzard.count > lightSnow.count * 3, `Blizzard (${blizzard.count}) should far exceed light snow (${lightSnow.count})`);
  checkNoNaN(lightSnow.mesh, 'LIGHT_SNOW');
  checkNoNaN(blizzard.mesh, 'HEAVY_SNOW');
  assert.equal(blizzard.update(5.0, camPos), 0);
  lightSnow.dispose();
  blizzard.dispose();

  // Heavy storms produce noticeably denser fog than light precipitation
  const lightRainAtmo = evaluateSuzukaAtmosphere({ biome: 'SUZUKA', timeOfDay: 'NOON', cloudCover: 'OVERCAST', precipitation: 'LIGHT_RAIN' });
  const heavyRainAtmo = evaluateSuzukaAtmosphere({ biome: 'SUZUKA', timeOfDay: 'NOON', cloudCover: 'OVERCAST', precipitation: 'HEAVY_RAIN' });
  assert.ok(heavyRainAtmo.fogDensity > lightRainAtmo.fogDensity * 1.5, 'Heavy rain fog should be >1.5x light rain fog');
  assert.ok(heavyRainAtmo.nightLightFactor >= 0.25, 'Heavy rain should turn on headlights/floodlights');

  const lightSnowAtmo = evaluateSuzukaAtmosphere({ biome: 'SNOW', timeOfDay: 'NOON', cloudCover: 'OVERCAST', precipitation: 'LIGHT_SNOW' });
  const blizzardAtmo = evaluateSuzukaAtmosphere({ biome: 'SNOW', timeOfDay: 'NOON', cloudCover: 'OVERCAST', precipitation: 'HEAVY_SNOW' });
  assert.ok(blizzardAtmo.fogDensity > lightSnowAtmo.fogDensity * 1.5, 'Blizzard fog should be >1.5x light snow fog');
  assert.ok(blizzardAtmo.nightLightFactor >= 0.2, 'Blizzard should turn on headlights/floodlights');
});
