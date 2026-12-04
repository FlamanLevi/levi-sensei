import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal DOM storage + cookie shims for Node test execution
function installBrowserShims() {
  const store = new Map<string, string>();
  const cookieJar = new Map<string, string>();

  (globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  };

  (globalThis as any).document = {
    get cookie() {
      return Array.from(cookieJar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    },
    set cookie(raw: string) {
      const [pair, ...attrs] = raw.split(';').map((s) => s.trim());
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) return;
      const name = pair.slice(0, eqIdx);
      const val = pair.slice(eqIdx + 1);
      const maxAgeAttr = attrs.find((a) => a.toLowerCase().startsWith('max-age='));
      if (maxAgeAttr && parseInt(maxAgeAttr.split('=')[1], 10) <= 0) {
        cookieJar.delete(name);
      } else {
        cookieJar.set(name, val);
      }
    },
  };

  return { store, cookieJar };
}

test('Triple-layer 1:1 iPad persistence restores student profile from cookie after localStorage eviction', async () => {
  const { store, cookieJar } = installBrowserShims();
  const {
    setLocalStudentProfile,
    getSavedStudentProfile,
    clearLocalStudentProfile,
    createGuestStudentProfile,
  } = await import('./studentProfile');

  // 1. Save a real student profile (4-2 #14)
  setLocalStudentProfile({
    schoolId: 'futakotamagawa',
    classId: '4-2',
    attendanceNumber: 14,
    nickname: 'たろう',
    callsign: 'TARO',
    avatar: '🦊',
    secretCharm: '⭐',
    xp: 420,
    level: 3,
    gold: 180,
    boundAt: 1700000000000,
  });

  assert.ok(store.has('levi_sensei_student_profile'), 'writes full profile to localStorage');
  assert.ok(cookieJar.has('levi_sensei_profile_ptr'), 'mirrors compact profile pointer to first-party cookie');

  // 2. Simulate iOS Safari ITP wiping localStorage
  store.clear();
  assert.equal(store.size, 0);

  // 3. Synchronous restore must succeed from cookie and re-hydrate localStorage
  const restored = getSavedStudentProfile();
  assert.ok(restored, 'restores student profile synchronously from cookie');
  assert.equal(restored.schoolId, 'futakotamagawa');
  assert.equal(restored.classId, '4-2');
  assert.equal(restored.attendanceNumber, 14);
  assert.equal(restored.nickname, 'たろう');
  assert.equal(restored.avatar, '🦊');
  assert.equal(restored.secretCharm, '⭐');
  assert.ok(store.has('levi_sensei_student_profile'), 'repopulates localStorage after cookie fallback');

  // 4. Clearing profile wipes both localStorage and cookie so switching seats never boomerangs
  clearLocalStudentProfile();
  assert.equal(store.has('levi_sensei_student_profile'), false);
  assert.equal(cookieJar.has('levi_sensei_profile_ptr'), false);
  assert.equal(getSavedStudentProfile(), null);

  // 5. Guest profiles stay in localStorage only (never persisted to 1-year cookie)
  createGuestStudentProfile('GuestUser', '🐼');
  assert.ok(store.has('levi_sensei_student_profile'));
  assert.equal(cookieJar.has('levi_sensei_profile_ptr'), false);
});

test('parseSchoolAndClassFromPath reliably parses QR class params (4-2, /ftk-4-2, /toyo/6-2)', async () => {
  const { parseSchoolAndClassFromPath } = await import('../types/roster');

  assert.deepEqual(parseSchoolAndClassFromPath('4-2'), {
    schoolId: 'futakotamagawa',
    classId: '4-2',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/ftk-4-2'), {
    schoolId: 'futakotamagawa',
    classId: '4-2',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/ftk/4-2'), {
    schoolId: 'futakotamagawa',
    classId: '4-2',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/toyo-6-2'), {
    schoolId: 'toyogaoka',
    classId: '6-2',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('4年2組'), {
    schoolId: 'futakotamagawa',
    classId: '4-2',
  });
});

test('Compact QR Alphanumeric URL builders stay ≤38 chars and render as QR Version 2 (25×25) @ ECC M', async () => {
  const { buildCompactRoomJoinUrl, buildCompactSetupUrl } = await import('../types/roster');
  const QRCode = (await import('qrcode')).default;
  const origin = 'https://levi-sensei.web.app';

  const ftkUrl = buildCompactRoomJoinUrl(origin, '5412', 'futakotamagawa', '5-4');
  const tygUrl = buildCompactRoomJoinUrl(origin, '6112', 'toyogaoka', '6-1');
  const testClassUrl = buildCompactRoomJoinUrl(origin, '7412', 'futakotamagawa', 'TEST');
  const studentHostUrl = buildCompactRoomJoinUrl(origin, '8821', 'futakotamagawa', '5-4', true);
  const noClassUrl = buildCompactRoomJoinUrl(origin, '9012');
  const setupUrl = buildCompactSetupUrl(origin, '2301');

  assert.equal(ftkUrl, 'HTTPS://LEVI-SENSEI.WEB.APP/FTK54/5412');
  assert.equal(tygUrl, 'HTTPS://LEVI-SENSEI.WEB.APP/TYG61/6112');
  assert.equal(testClassUrl, 'HTTPS://LEVI-SENSEI.WEB.APP/7412');
  assert.equal(studentHostUrl, 'HTTPS://LEVI-SENSEI.WEB.APP/8821');
  assert.equal(noClassUrl, 'HTTPS://LEVI-SENSEI.WEB.APP/9012');
  assert.equal(setupUrl, 'HTTPS://LEVI-SENSEI.WEB.APP/S/2301');

  for (const url of [ftkUrl, tygUrl, testClassUrl, studentHostUrl, noClassUrl, setupUrl]) {
    assert.ok(url.length <= 38, `${url} should stay ≤38 chars (got ${url.length})`);
    const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
    assert.equal(qr.version, 2, `${url} should encode as QR Version 2 @ ECC M`);
    assert.equal(qr.modules.size, 25, `${url} should render as 25×25 module grid`);
  }
});

test('parseSchoolAndClassFromPath handles compact QR paths and ignores non-QR app routes', async () => {
  const { parseSchoolAndClassFromPath } = await import('../types/roster');

  assert.deepEqual(parseSchoolAndClassFromPath('/FTK54/5412'), {
    schoolId: 'futakotamagawa',
    classId: '5-4',
    pin: '5412',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/TYG61/6112'), {
    schoolId: 'toyogaoka',
    classId: '6-1',
    pin: '6112',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/ftk42/4207'), {
    schoolId: 'futakotamagawa',
    classId: '4-2',
    pin: '4207',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/5412'), {
    pin: '5412',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/S/2301'), {
    setupCode: '2301',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/s/2301'), {
    setupCode: '2301',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/FTK54'), {
    schoolId: 'futakotamagawa',
    classId: '5-4',
  });
  assert.deepEqual(parseSchoolAndClassFromPath('/TYG61'), {
    schoolId: 'toyogaoka',
    classId: '6-1',
  });

  // Negative tests: standard app routes must never be misclassified as school/class/PIN
  for (const route of ['/teacher', '/admin', '/student', '/s', '/join', '/reports', '/']) {
    assert.deepEqual(parseSchoolAndClassFromPath(route), {}, `route ${route} should parse empty`);
  }
});

