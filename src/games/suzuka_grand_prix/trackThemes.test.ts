import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TRACK_THEME_ID,
  DEFAULT_CLOUD_COVER_SELECTION,
  DEFAULT_PRECIPITATION_SELECTION,
  TRACK_THEMES,
  TRACK_THEME_LIST,
  TIME_OF_DAY_LIST,
  CLOUD_COVER_LIST,
  PRECIPITATION_LIST,
  isValidTrackThemeId,
  getTrackTheme,
  resolveTrackThemeId,
  resolveTimeOfDayId,
  resolveCloudCoverId,
  resolvePrecipitationId,
  getAllowedCloudCoversForPrecipitation,
  getAllowedPrecipitationsForCloudCover,
  isPrecipitationSelectionAllowedForCloudCover,
  coercePrecipitationSelectionForCloudCover,
  evaluateSuzukaAtmosphere,
  getLeMansPhaseBadge,
  computeSuzukaLeMansLapTarget,
  shouldTriggerSuzukaFireworks,
  SuzukaTrackThemeId,
} from './trackThemes';

test('isValidTrackThemeId validates the 3 canonical biome IDs and rejects RANDOM/invalid inputs', () => {
  const validIds: SuzukaTrackThemeId[] = ['TEMPERATE', 'DESERT', 'SNOW'];

  for (const id of validIds) {
    assert.equal(isValidTrackThemeId(id), true);
  }

  assert.equal(isValidTrackThemeId('RANDOM'), false);
  assert.equal(isValidTrackThemeId(''), false);
  assert.equal(isValidTrackThemeId(null), false);
  assert.equal(isValidTrackThemeId(undefined), false);
  assert.equal(isValidTrackThemeId('UNKNOWN_BIOME'), false);
});

test('getTrackTheme returns matching biome and maps legacy biome IDs safely', () => {
  assert.equal(getTrackTheme('TEMPERATE').id, 'TEMPERATE');
  assert.equal(getTrackTheme('DESERT').id, 'DESERT');
  assert.equal(getTrackTheme('SNOW').id, 'SNOW');

  // Legacy room compatibility
  assert.equal(getTrackTheme('HOKKAIDO_WINTER_SNOW').id, 'SNOW');
  assert.equal(getTrackTheme('SUZUKA_SPRING_DAY').id, 'TEMPERATE');

  assert.equal(getTrackTheme(undefined).id, DEFAULT_TRACK_THEME_ID);
  assert.equal(getTrackTheme(null).id, DEFAULT_TRACK_THEME_ID);
  assert.equal(getTrackTheme('INVALID').id, DEFAULT_TRACK_THEME_ID);
});

test('resolveTrackThemeId preserves explicit picks and excludes prior biome when rolling RANDOM', () => {
  assert.equal(
    resolveTrackThemeId('DESERT', 'DESERT'),
    'DESERT',
    'Explicit teacher biome selection must always be honored'
  );

  for (const prior of TRACK_THEME_LIST) {
    for (let step = 0; step < 25; step++) {
      const fakeRng = () => step / 25;
      const picked = resolveTrackThemeId('RANDOM', prior.id, fakeRng);
      assert.equal(isValidTrackThemeId(picked), true);
      assert.notEqual(
        picked,
        prior.id,
        `RANDOM roll should rotate away from prior biome ${prior.id}`
      );
    }
  }
});

test('Independent Time of Day, Cloud Cover, and Precipitation defaults & resolvers enforce cloud cover gating', () => {
  assert.equal(DEFAULT_CLOUD_COVER_SELECTION, 'RANDOM');
  assert.equal(DEFAULT_PRECIPITATION_SELECTION, 'RANDOM');

  // Explicit odd combo when overcast (e.g. heavy snow in the desert at midnight) must be 100% allowed
  assert.equal(resolvePrecipitationId('HEAVY_SNOW', 'DESERT', undefined, Math.random, 'OVERCAST'), 'HEAVY_SNOW');
  assert.equal(resolveTimeOfDayId('NIGHT', 'NIGHT'), 'NIGHT');
  assert.equal(resolveTimeOfDayId('LE_MANS_CYCLE', 'NOON'), 'LE_MANS_CYCLE');
  assert.equal(resolveCloudCoverId('OVERCAST', 'OVERCAST'), 'OVERCAST');

  // Cloud cover gating rules
  assert.deepEqual(getAllowedPrecipitationsForCloudCover('CLEAR'), ['NONE']);
  assert.deepEqual(getAllowedPrecipitationsForCloudCover('PARTLY_CLOUDY'), ['NONE', 'LIGHT_RAIN', 'LIGHT_SNOW']);
  assert.deepEqual(getAllowedPrecipitationsForCloudCover('OVERCAST'), ['NONE', 'LIGHT_RAIN', 'HEAVY_RAIN', 'LIGHT_SNOW', 'HEAVY_SNOW']);
  assert.deepEqual(getAllowedPrecipitationsForCloudCover('RANDOM'), ['NONE', 'LIGHT_RAIN', 'HEAVY_RAIN', 'LIGHT_SNOW', 'HEAVY_SNOW']);

  assert.equal(isPrecipitationSelectionAllowedForCloudCover('NONE', 'CLEAR'), true);
  assert.equal(isPrecipitationSelectionAllowedForCloudCover('RANDOM', 'CLEAR'), false);
  assert.equal(isPrecipitationSelectionAllowedForCloudCover('LIGHT_RAIN', 'CLEAR'), false);
  assert.equal(isPrecipitationSelectionAllowedForCloudCover('LIGHT_RAIN', 'PARTLY_CLOUDY'), true);
  assert.equal(isPrecipitationSelectionAllowedForCloudCover('HEAVY_RAIN', 'PARTLY_CLOUDY'), false);
  assert.equal(isPrecipitationSelectionAllowedForCloudCover('HEAVY_SNOW', 'OVERCAST'), true);

  // Coercion when teacher switches cloud cover
  assert.equal(coercePrecipitationSelectionForCloudCover('RANDOM', 'CLEAR'), 'NONE');
  assert.equal(coercePrecipitationSelectionForCloudCover('HEAVY_RAIN', 'CLEAR'), 'NONE');
  assert.equal(coercePrecipitationSelectionForCloudCover('HEAVY_RAIN', 'PARTLY_CLOUDY'), 'LIGHT_RAIN');
  assert.equal(coercePrecipitationSelectionForCloudCover('HEAVY_SNOW', 'PARTLY_CLOUDY'), 'LIGHT_SNOW');
  assert.equal(coercePrecipitationSelectionForCloudCover('RANDOM', 'PARTLY_CLOUDY'), 'RANDOM');
  assert.equal(coercePrecipitationSelectionForCloudCover('HEAVY_RAIN', 'OVERCAST'), 'HEAVY_RAIN');

  // Reverse constraint when Cloud Cover is RANDOM and Precipitation is heavy/light
  assert.deepEqual(getAllowedCloudCoversForPrecipitation('HEAVY_RAIN'), ['OVERCAST']);
  assert.deepEqual(getAllowedCloudCoversForPrecipitation('LIGHT_SNOW'), ['PARTLY_CLOUDY', 'OVERCAST']);
  assert.equal(resolveCloudCoverId('RANDOM', 'CLEAR', Math.random, 'HEAVY_RAIN'), 'OVERCAST');

  // RANDOM rolls rotate and respect both biome pools and cloud cover gating
  for (let i = 0; i < 20; i++) {
    const rng = () => i / 20;
    const clearPrecip = resolvePrecipitationId('RANDOM', 'SNOW', undefined, rng, 'CLEAR');
    assert.equal(clearPrecip, 'NONE');

    const partlySnow = resolvePrecipitationId('RANDOM', 'SNOW', undefined, rng, 'PARTLY_CLOUDY');
    assert.ok(['NONE', 'LIGHT_SNOW'].includes(partlySnow));

    const overcastSnow = resolvePrecipitationId('RANDOM', 'SNOW', undefined, rng, 'OVERCAST');
    assert.ok(['NONE', 'LIGHT_SNOW', 'HEAVY_SNOW'].includes(overcastSnow));

    const desertPrecip = resolvePrecipitationId('RANDOM', 'DESERT', undefined, rng, 'PARTLY_CLOUDY');
    assert.ok(['NONE', 'LIGHT_RAIN'].includes(desertPrecip));

    const tod = resolveTimeOfDayId('RANDOM', 'NOON', rng);
    assert.notEqual(tod, 'NOON');

    const cloud = resolveCloudCoverId('RANDOM', 'CLEAR', rng);
    assert.notEqual(cloud, 'CLEAR');
  }
});

test('24 Hours of Le Mans dynamic lighting progresses smoothly from Sunrise to Noon, Sunset, and Starry Midnight', () => {
  const sunrise = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'PARTLY_CLOUDY',
    precipitation: 'NONE',
    leMansProgress: 0.0,
  });
  const noon = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'PARTLY_CLOUDY',
    precipitation: 'NONE',
    leMansProgress: 0.46,
  });
  const sunset = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'PARTLY_CLOUDY',
    precipitation: 'NONE',
    leMansProgress: 0.82,
  });
  const midnight = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
    leMansProgress: 1.0,
  });

  // Sun moves from east (+X) at sunrise -> high (+Y) at noon -> west (-X) at sunset
  assert.ok(sunrise.sunDir[0] > 300 && sunrise.sunDir[1] < 150, 'Sunrise sun starts low in the east');
  assert.ok(noon.sunDir[1] > 400, 'Noon sun reaches high zenith');
  assert.ok(sunset.sunDir[0] < -200 && sunset.sunDir[1] < 180, 'Sunset sun dips low in the west');

  // Night lights & stars ramp up at sunset and peak at midnight
  assert.equal(noon.nightLightFactor, 0);
  assert.ok(sunset.nightLightFactor > 0.4 && sunset.nightLightFactor < 0.8);
  assert.equal(midnight.nightLightFactor, 1.0);
  assert.ok(midnight.starIntensity > 0.8);
  assert.ok(midnight.floodEmissiveIntensity > noon.floodEmissiveIntensity);
  assert.ok(midnight.ferrisEmissiveIntensity > 0.7);
  assert.ok(midnight.towerWindowEmissiveIntensity > 0.8);

  // Ground & foliage tint darken at Sunset and Midnight so snow/sand/grass don't glow like noon
  assert.ok(noon.groundTintHex > 0xf0f0f0);
  assert.ok(sunset.groundTintHex < noon.groundTintHex);
  assert.ok(midnight.groundTintHex < sunset.groundTintHex);
  assert.ok(midnight.hemiIntensity < noon.hemiIntensity);
  assert.ok(midnight.dirIntensity < noon.dirIntensity);
  assert.ok(midnight.envIntensity < 0.35);

  // Phase badges match progression
  assert.equal(getLeMansPhaseBadge(0.0).labelEn, 'Sunrise');
  assert.equal(getLeMansPhaseBadge(0.45).labelEn, 'High Noon');
  assert.equal(getLeMansPhaseBadge(0.82).labelEn, 'Sunset');
  assert.equal(getLeMansPhaseBadge(1.0).labelEn, 'Midnight');

  // Rain lowers asphalt roughness for wet sheen
  const heavyRain = evaluateSuzukaAtmosphere({
    biome: 'DESERT',
    timeOfDay: 'NOON',
    cloudCover: 'OVERCAST',
    precipitation: 'HEAVY_RAIN',
  });
  assert.ok(heavyRain.roadRoughness < noon.roadRoughness);
  assert.ok(heavyRain.cloudCoverage > 0.8);
});

test('TRACK_THEME_LIST invariants: 3 distinct biomes, safe exposures, emoji-free Canvas2D text', () => {
  assert.equal(TRACK_THEME_LIST.length, 3);
  assert.equal(TIME_OF_DAY_LIST.length, 5);
  assert.equal(CLOUD_COVER_LIST.length, 3);
  assert.equal(PRECIPITATION_LIST.length, 5);

  const seenIds = new Set<string>();
  for (const theme of TRACK_THEME_LIST) {
    assert.ok(!seenIds.has(theme.id), `Duplicate theme ID ${theme.id}`);
    seenIds.add(theme.id);
    assert.ok(theme.exposure >= 0.85 && theme.exposure <= 1.5, `Unexpected exposure on ${theme.id}`);
    assert.ok(theme.hemiIntensity > 0 && theme.dirIntensity > 0);
    assert.ok(theme.nameEn.length > 0 && theme.nameJa.length > 0);
    assert.ok(theme.shortEn.length > 0 && theme.shortJa.length > 0);
    assert.ok(theme.gantrySubText.length > 0);
    assert.equal(theme.mountainColors.length, 5);
    assert.equal(theme.turfSpeckles.length, 3);
    assert.equal(
      /\p{Extended_Pictographic}/u.test(theme.gantrySubText),
      false,
      `Canvas2D text on ${theme.id} should not contain emoji glyphs`
    );
  }
});

test('MIDNIGHT_LOOP wraps seamlessly from 00:00 through sunrise, noon, sunset back to 24:00', () => {
  const start = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
    leMansProgress: 0.0,
    leMansMode: 'MIDNIGHT_LOOP',
  });
  const end = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
    leMansProgress: 1.0,
    leMansMode: 'MIDNIGHT_LOOP',
  });
  const sunrise = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
    leMansProgress: 0.22,
    leMansMode: 'MIDNIGHT_LOOP',
  });
  const noon = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
    leMansProgress: 0.5,
    leMansMode: 'MIDNIGHT_LOOP',
  });
  const sunset = evaluateSuzukaAtmosphere({
    biome: 'TEMPERATE',
    timeOfDay: 'LE_MANS_CYCLE',
    cloudCover: 'CLEAR',
    precipitation: 'NONE',
    leMansProgress: 0.8,
    leMansMode: 'MIDNIGHT_LOOP',
  });

  // Exact match at 0:00 and 24:00 for zero lap-boundary pop
  assert.equal(start.nightLightFactor, 1.0);
  assert.equal(end.nightLightFactor, 1.0);
  assert.equal(start.starIntensity, end.starIntensity);
  assert.equal(start.zenithHex, end.zenithHex);
  assert.equal(start.fogHex, end.fogHex);

  assert.equal(sunrise.nightLightFactor, 0);
  assert.equal(noon.nightLightFactor, 0);
  assert.ok(sunset.nightLightFactor > 0.5);

  assert.equal(getLeMansPhaseBadge(0.0, 'MIDNIGHT_LOOP').labelEn, 'Midnight');
  assert.equal(getLeMansPhaseBadge(0.12, 'MIDNIGHT_LOOP').labelEn, 'Pre-Dawn');
  assert.equal(getLeMansPhaseBadge(0.22, 'MIDNIGHT_LOOP').labelEn, 'Sunrise');
  assert.equal(getLeMansPhaseBadge(0.35, 'MIDNIGHT_LOOP').labelEn, 'Morning');
  assert.equal(getLeMansPhaseBadge(0.5, 'MIDNIGHT_LOOP').labelEn, 'High Noon');
  assert.equal(getLeMansPhaseBadge(0.68, 'MIDNIGHT_LOOP').labelEn, 'Afternoon');
  assert.equal(getLeMansPhaseBadge(0.8, 'MIDNIGHT_LOOP').labelEn, 'Sunset');
  assert.equal(getLeMansPhaseBadge(1.0, 'MIDNIGHT_LOOP').labelEn, 'Midnight');
});

test('computeSuzukaLeMansLapTarget runs 1 full 24h cycle per lap and clamps at finish', () => {
  const L = 2566.6;
  assert.equal(
    computeSuzukaLeMansLapTarget({
      isGreenFlag: false,
      maxLeaderDistanceMeters: L * 0.5,
      circuitLengthMeters: L,
      targetLaps: 2,
      raceElapsedSec: 30,
    }),
    0
  );
  // 1-lap race: half lap = 0.5 (noon), past finish = clamped to 1.0 (00:00)
  assert.equal(
    computeSuzukaLeMansLapTarget({
      isGreenFlag: true,
      maxLeaderDistanceMeters: L * 0.5,
      circuitLengthMeters: L,
      targetLaps: 1,
      raceElapsedSec: 400, // timer must NOT drag lap races ahead!
    }),
    0.5
  );
  assert.equal(
    computeSuzukaLeMansLapTarget({
      isGreenFlag: true,
      maxLeaderDistanceMeters: L * 1.4,
      circuitLengthMeters: L,
      targetLaps: 1,
      raceElapsedSec: 90,
    }),
    1.0
  );
  // 2-lap & 5-lap races progress continuously in laps
  assert.equal(
    computeSuzukaLeMansLapTarget({
      isGreenFlag: true,
      maxLeaderDistanceMeters: L * 1.25,
      circuitLengthMeters: L,
      targetLaps: 2,
      raceElapsedSec: 180,
    }),
    1.25
  );
  assert.equal(
    computeSuzukaLeMansLapTarget({
      isGreenFlag: true,
      maxLeaderDistanceMeters: L * 3.75,
      circuitLengthMeters: L,
      targetLaps: 5,
      raceElapsedSec: 500,
    }),
    3.75
  );
  // Time Trial scales strictly across timeTrialLimitSeconds
  assert.equal(
    computeSuzukaLeMansLapTarget({
      isGreenFlag: true,
      maxLeaderDistanceMeters: 500,
      circuitLengthMeters: L,
      targetLaps: 1,
      raceElapsedSec: 45,
      timeTrialLimitSeconds: 90,
    }),
    0.5
  );
});

test('shouldTriggerSuzukaFireworks fires only during final-lap nightfall or finish', () => {
  // 0:00 green-flag start in the dark -> NO fireworks
  assert.equal(
    shouldTriggerSuzukaFireworks({
      isGreenFlag: true,
      nightLightFactor: 1.0,
      anyRacerFinished: false,
      leaderLap: 1,
      leaderLapProgress: 0.0,
      targetLaps: 2,
      raceElapsedSec: 0.5,
    }),
    false
  );
  // Crossing Lap 1 -> Lap 2 in the dark during a 2-lap race -> NO fireworks
  assert.equal(
    shouldTriggerSuzukaFireworks({
      isGreenFlag: true,
      nightLightFactor: 1.0,
      anyRacerFinished: false,
      leaderLap: 1,
      leaderLapProgress: 0.98,
      targetLaps: 2,
      raceElapsedSec: 120,
    }),
    false
  );
  assert.equal(
    shouldTriggerSuzukaFireworks({
      isGreenFlag: true,
      nightLightFactor: 1.0,
      anyRacerFinished: false,
      leaderLap: 2,
      leaderLapProgress: 0.05,
      targetLaps: 2,
      raceElapsedSec: 125,
    }),
    false
  );
  // Bright daytime on final lap -> NO fireworks
  assert.equal(
    shouldTriggerSuzukaFireworks({
      isGreenFlag: true,
      nightLightFactor: 0.0,
      anyRacerFinished: false,
      leaderLap: 2,
      leaderLapProgress: 0.5,
      targetLaps: 2,
      raceElapsedSec: 180,
    }),
    false
  );
  // Late on the final lap as dusk/night settles -> YES fireworks
  assert.equal(
    shouldTriggerSuzukaFireworks({
      isGreenFlag: true,
      nightLightFactor: 0.58,
      anyRacerFinished: false,
      leaderLap: 2,
      leaderLapProgress: 0.80,
      targetLaps: 2,
      raceElapsedSec: 210,
    }),
    true
  );
  // Any racer finishes in the dark -> YES fireworks
  assert.equal(
    shouldTriggerSuzukaFireworks({
      isGreenFlag: true,
      nightLightFactor: 0.95,
      anyRacerFinished: true,
      leaderLap: 2,
      leaderLapProgress: 1.0,
      targetLaps: 2,
      raceElapsedSec: 220,
    }),
    true
  );
  // Pre-race lobby -> NO fireworks
  assert.equal(
    shouldTriggerSuzukaFireworks({
      isGreenFlag: false,
      nightLightFactor: 1.0,
      anyRacerFinished: false,
      leaderLap: 2,
      leaderLapProgress: 0.95,
      targetLaps: 2,
      raceElapsedSec: 0,
    }),
    false
  );
});
