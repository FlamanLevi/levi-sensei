import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRtdbWriteThrottler,
  evaluateOptionMatch,
  calculateClassicScore,
  calculateArcadeScore,
  resolveLockoutPenaltySeconds,
  resolveOptionPresentation,
  computeEliminatedOptionIds,
  computeTroubleWordsMap,
  reconcileTeamScores,
  calculateTamaireThrowResult,
  formatTamaireCountCallout,
  buildTamaireSuspenseSchedule,
  computeStudentShotTrajectoryPoint,
  resolveTeamMaxCapacity,
  isTeamSelectionFull,
  resolveQuestionScopedAnswer,
  computeTugOfWarSweepsRemaining,
  GAME_MODE_STRATEGIES,
  LOCKOUT_ADAPTIVE_SENTINEL,
  STANDARD_LOCKOUT_TIERS_SECONDS,
  ALL_EIGHT_PROMPT_TYPES,
  ACTION_SIX_PROMPT_TYPES,
  DEFAULT_PROMPT_TYPES,
  isPromptTypeAllowedInGamePlay,
  normalizePromptTypesForGamePlay,
  resolveEffectiveClassGradeNumber,
  getGradeScaledGraceDefaults,
  getGradeScaledScaffoldingDefaults,
  resolveAuthenticSeatNumber,
  formatRaceClockMs,
  formatStudentStandingMetric,
  shouldShowSuzukaPromptHero,
  roomHasAudioPrompts,
  computeAudioCheckProgress,
  shouldAutoPlaySuzukaAudioPrompt,
  resolveNewQuestionReadGuardMs,
  computePitStopMashPenalty,
  computeGrandPrixThrottleBoost,
  computePitStopHeatVeil,
  mergeRescuedRejoinPlayer,
  QuizQuestion,
  QuizPlayer,
} from './quizEngine';

const sampleQuestion: QuizQuestion = {
  questionIndex: 0,
  totalQuestions: 10,
  targetWordId: 'w_apple',
  targetWordEnglish: 'apple',
  targetWordJa: 'りんご',
  promptType: 'EN_TO_JA',
  promptText: 'apple',
  options: [
    {
      id: 'opt_1',
      english: 'apple',
      ja_kanji: '林檎',
      ja_hiragana: 'りんご',
      en_katakana: 'アップル',
      image: '/assets/apple_1_c.png',
      symbol: 'triangle',
      color: 'red',
    },
    {
      id: 'opt_2',
      english: 'banana',
      ja_kanji: 'バナナ',
      ja_hiragana: 'ばなな',
      image: '/assets/banana_1_c.png',
      symbol: 'diamond',
      color: 'blue',
    },
    {
      id: 'opt_3',
      english: 'orange',
      ja_kanji: 'みかん',
      image: '/assets/orange_1_c.png',
      symbol: 'circle',
      color: 'yellow',
    },
    {
      id: 'opt_4',
      english: 'grape',
      ja_kanji: 'ぶどう',
      image: '/assets/grape_1_c.png',
      symbol: 'square',
      color: 'green',
    },
  ],
  correctOptionId: 'opt_1',
  distractorOptionIds: ['opt_2', 'opt_3', 'opt_4'],
  englishReadingAid: 'WITH_KATAKANA',
  startTime: 1000,
  timeLimitMs: 15000,
};

test('GEMINI.md §5: RTDB write throttler coalesces 60Hz bursts into <= 10Hz writes', async () => {
  const writes: Record<string, any>[] = [];
  const throttler = createRtdbWriteThrottler<Record<string, any>>((payload) => {
    writes.push(payload);
  }, 125);

  // Simulate 20 rapid state updates within the same millisecond (e.g. physics/taps)
  for (let i = 1; i <= 20; i++) {
    throttler.push({ sprintProgress: i, score: i * 100 });
  }

  // First push executes immediately; remaining 19 are coalesced into pending buffer
  assert.equal(writes.length, 1);
  assert.equal(writes[0].sprintProgress, 1);

  // Flush coalesced patch
  await throttler.flush();
  assert.equal(writes.length, 2);
  assert.equal(writes[1].sprintProgress, 20);
  assert.equal(writes[1].score, 2000);

  throttler.dispose();
});

test('Configurable mistake lockout supports None (0s), Fixed tiers (1.0/2.0/4.0s), and Adaptive escalation (1.0 -> 2.0 -> 4.0s)', () => {
  // Adaptive default escalates 1.0 -> 2.0 -> 4.0 (7.0s total across 3 misses)
  const miss1 = resolveLockoutPenaltySeconds({
    mode: 'GRAND_PRIX_3D',
    mistakeCountOnQuestion: 1,
  });
  assert.equal(miss1.penaltySeconds, 1.0);
  assert.equal(miss1.isAdaptive, true);

  const miss2 = resolveLockoutPenaltySeconds({
    mode: 'SPRINT_RACE',
    mistakeCountOnQuestion: 2,
    configuredLockoutSeconds: -1,
  });
  assert.equal(miss2.penaltySeconds, 2.0);
  assert.equal(miss2.isAdaptive, true);

  const miss3 = resolveLockoutPenaltySeconds({
    mode: 'SPRINT_RACE',
    mistakeCountOnQuestion: 3,
    configuredLockoutSeconds: -1,
  });
  assert.equal(miss3.penaltySeconds, 4.0);
  assert.equal(miss3.isAdaptive, true);

  // None (0s) eliminates wrong option immediately with 0s lockout
  const noLockout = resolveLockoutPenaltySeconds({
    mode: 'GRAND_PRIX_3D',
    mistakeCountOnQuestion: 2,
    configuredLockoutSeconds: 0,
  });
  assert.equal(noLockout.penaltySeconds, 0);
  assert.equal(noLockout.isAdaptive, false);

  // Explicit fixed tier honors configured seconds without clamping
  const fixedLow = resolveLockoutPenaltySeconds({
    mode: 'GRAND_PRIX_3D',
    mistakeCountOnQuestion: 3,
    configuredLockoutSeconds: 1.0,
  });
  assert.equal(fixedLow.penaltySeconds, 1.0);
  assert.equal(fixedLow.isAdaptive, false);
});

test('GEMINI.md §7: !isEnPrompt cheating prevention hides option images in EN_TO_JA mode', () => {
  const enToJaPresentation = resolveOptionPresentation(sampleQuestion, sampleQuestion.options[0]);
  assert.equal(enToJaPresentation.isEnPrompt, true);
  assert.equal(enToJaPresentation.showOptionImage, false);
  assert.equal(enToJaPresentation.displayText, '林檎');
  assert.equal(enToJaPresentation.subText, 'りんご');

  const enWordQuestion: QuizQuestion = {
    ...sampleQuestion,
    promptType: 'EN_WORD',
  };
  const enWordPresentation = resolveOptionPresentation(enWordQuestion, {
    ...sampleQuestion.options[1],
    ja_kanji: '',
    ja_hiragana: 'ばなな',
  });
  assert.equal(enWordPresentation.isEnPrompt, true);
  assert.equal(enWordPresentation.showOptionImage, false);
  assert.equal(enWordPresentation.displayText, 'ばなな');
  assert.equal(enWordPresentation.subText, undefined);

  const jaMeaningQuestion: QuizQuestion = {
    ...sampleQuestion,
    promptType: 'JA_MEANING',
    promptImage: undefined,
  };
  const jaPresentation = resolveOptionPresentation(jaMeaningQuestion, sampleQuestion.options[0]);
  assert.equal(jaPresentation.isEnPrompt, false);
  assert.equal(jaPresentation.showOptionImage, true);
  assert.equal(jaPresentation.displayText, 'apple');
  assert.equal(jaPresentation.subText, '【アップル】');
});

test('GEMINI.md §7: Distractor elimination supports OFF, HALFWAY, and GRADUAL modes', () => {
  const offSet = computeEliminatedOptionIds({
    question: sampleQuestion,
    timeLeftMs: 3000,
    mode: 'OFF',
  });
  assert.equal(offSet.size, 0);

  const halfwayBefore = computeEliminatedOptionIds({
    question: sampleQuestion,
    timeLeftMs: 8000,
    mode: 'HALFWAY',
  });
  assert.equal(halfwayBefore.size, 0);

  const halfwayAfter = computeEliminatedOptionIds({
    question: sampleQuestion,
    timeLeftMs: 7500,
    mode: 'HALFWAY',
  });
  assert.equal(halfwayAfter.size, 2);
  assert.equal(halfwayAfter.has('opt_1'), false);

  const gradualOne = computeEliminatedOptionIds({
    question: sampleQuestion,
    timeLeftMs: 9000, // 60% remaining <= 67%
    mode: 'GRADUAL',
  });
  assert.equal(gradualOne.size, 1);

  const gradualTwo = computeEliminatedOptionIds({
    question: sampleQuestion,
    timeLeftMs: 4500, // 30% remaining <= 34%
    mode: 'GRADUAL',
  });
  assert.equal(gradualTwo.size, 2);
});

test('Shared scoring & trouble words aggregation produces deterministic results', () => {
  const classicPts = calculateClassicScore({
    isCorrect: true,
    timeTakenMs: 3000,
    timeLimitMs: 15000,
    recallDelaySeconds: 3,
    newStreak: 2,
  });
  // Recall delay 3000ms => effectiveTimeTakenMs = 0 => full 500 speedPoints + 500 base + 50 streak = 1050
  assert.equal(classicPts, 1050);

  const players: Record<string, QuizPlayer> = {
    p1: {
      id: 'p1',
      nickname: 'Kenji',
      teamId: 'team_red',
      score: 1200,
      currentStreak: 1,
      maxStreak: 2,
      correctCount: 1,
      totalAnswered: 2,
      fastestTimeMs: 1400,
      joinedAt: 1000,
      answers: {
        0: { questionIndex: 0, optionId: 'opt_2', isCorrect: false, timeTakenMs: 2000, pointsEarned: 0, incorrectAttempts: 2 },
      },
    },
    p2: {
      id: 'p2',
      nickname: 'Hana',
      teamId: 'team_white',
      score: 2000,
      currentStreak: 2,
      maxStreak: 2,
      correctCount: 2,
      totalAnswered: 2,
      fastestTimeMs: 1100,
      joinedAt: 1000,
      answers: {
        0: { questionIndex: 0, optionId: 'opt_1', isCorrect: true, timeTakenMs: 1100, pointsEarned: 1000 },
      },
    },
  };

  const trouble = computeTroubleWordsMap(players, [sampleQuestion]);
  assert.ok(trouble['w_apple']);
  assert.equal(trouble['w_apple'].incorrectCount, 1);

  const teamScores = reconcileTeamScores(players, ['team_red', 'team_white']);
  assert.equal(teamScores.team_red?.score, 1200);
  assert.equal(teamScores.team_red?.mvpNickname, 'Kenji');
  assert.equal(teamScores.team_white?.score, 2000);
  assert.equal(teamScores.team_white?.mvpNickname, 'Hana');
});

test('Strategy registry defines all 5 gamePlayType adapters within <=10Hz budget', () => {
  for (const strategy of Object.values(GAME_MODE_STRATEGIES)) {
    assert.ok(strategy.maxClientWriteHz <= 10);
  }
  assert.equal(GAME_MODE_STRATEGIES.VOLLEYBALL.labelJa, '3D 運動会 玉入れバトル');
  assert.equal(GAME_MODE_STRATEGIES.VOLLEYBALL.defaultLockoutSeconds, LOCKOUT_ADAPTIVE_SENTINEL);
  assert.equal(GAME_MODE_STRATEGIES.GRAND_PRIX_3D.defaultLockoutSeconds, LOCKOUT_ADAPTIVE_SENTINEL);
});

test('Undokai Bean Bag Toss (Tamaire / 玉入れ): adaptive/configurable fumbled bag lockout, golden 3-streak double throw, and counting ceremony', () => {
  // 1. Tamaire honors None (0s), Fixed tiers (e.g. 2.0s), and Adaptive escalation (1.0 -> 2.0 -> 4.0s)
  const fumbleAdaptive1 = resolveLockoutPenaltySeconds({
    mode: 'VOLLEYBALL',
    mistakeCountOnQuestion: 1,
    configuredLockoutSeconds: LOCKOUT_ADAPTIVE_SENTINEL,
  });
  assert.equal(fumbleAdaptive1.penaltySeconds, 1.0);
  assert.equal(fumbleAdaptive1.isAdaptive, true);
  assert.equal(fumbleAdaptive1.badgeTextJa, 'お手玉を落とした！');

  const fumbleFixed = resolveLockoutPenaltySeconds({
    mode: 'TAMAIRE',
    mistakeCountOnQuestion: 2,
    configuredLockoutSeconds: 2.0,
  });
  assert.equal(fumbleFixed.penaltySeconds, 2.0);
  assert.equal(fumbleFixed.isAdaptive, false);

  const fumbleNone = resolveLockoutPenaltySeconds({
    mode: 'TAMAIRE',
    mistakeCountOnQuestion: 1,
    configuredLockoutSeconds: 0,
  });
  assert.equal(fumbleNone.penaltySeconds, 0);

  // 2. Standard correct answer (streak 1 & 2) throws 1 bean bag
  const throw1 = calculateTamaireThrowResult({ isCorrect: true, previousStreak: 0, timeTakenMs: 1500 });
  assert.equal(throw1.bagsThrown, 1);
  assert.equal(throw1.isGoldenDouble, false);
  assert.equal(throw1.newStreak, 1);

  // 3. Every 3rd consecutive correct answer triggers a Golden 2-Bag Toss!
  const throw3 = calculateTamaireThrowResult({ isCorrect: true, previousStreak: 2, timeTakenMs: 1400 });
  assert.equal(throw3.bagsThrown, 2);
  assert.equal(throw3.isGoldenDouble, true);
  assert.equal(throw3.newStreak, 3);
  assert.equal(throw3.pointsEarned, 1500);

  // 4. Traditional Japanese counting ceremony ("ひとーつ！", "ふたーつ！", ..., "15こ！")
  assert.equal(formatTamaireCountCallout(1).reading, 'ひとーつ！');
  assert.equal(formatTamaireCountCallout(2).reading, 'ふたーつ！');
  assert.equal(formatTamaireCountCallout(10).reading, 'とお！');
  assert.equal(formatTamaireCountCallout(15).reading, '15こ！');
});

test('Multi-Stage Suspenseful Tama-kazoe Schedule: decelerates before tie, pauses for cliffhanger rattle, and erupts on climax', () => {
  const schedule = buildTamaireSuspenseSchedule(6, 4);

  // 1. First frame is always WHISTLE_EYES_UP directing students to look up from iPads
  assert.equal(schedule[0].stage, 'WHISTLE_EYES_UP');
  assert.equal(schedule[0].countedRed, 0);
  assert.equal(schedule[0].countedWhite, 0);
  assert.equal(schedule[0].remainingRedVisual, 6);
  assert.equal(schedule[0].remainingWhiteVisual, 4);

  // 2. Step 1 is brisk RHYTHMIC_CHANT, while steps 2..4 (last 3 before tie=4) enter TENSION_SLOWDOWN with increasing delayMs
  const step1 = schedule.find((f) => f.stepIndex === 1 && f.stage === 'RHYTHMIC_CHANT');
  const step2 = schedule.find((f) => f.stepIndex === 2 && f.stage === 'TENSION_SLOWDOWN');
  const step3 = schedule.find((f) => f.stepIndex === 3 && f.stage === 'TENSION_SLOWDOWN');
  const step4 = schedule.find((f) => f.stepIndex === 4 && f.stage === 'TENSION_SLOWDOWN');
  assert.ok(step1 && step2 && step3 && step4);
  assert.ok(step2.delayMs < step3.delayMs);
  assert.ok(step3.delayMs < step4.delayMs);
  assert.ok(step1.pitchSemitones < step4.pitchSemitones);

  // 3. Immediately after step 4 (the tie point), a CLIFFHANGER_RATTLE drumroll pause occurs
  const cliffhanger = schedule.find((f) => f.stage === 'CLIFFHANGER_RATTLE');
  assert.ok(cliffhanger);
  assert.equal(cliffhanger.countedRed, 4);
  assert.equal(cliffhanger.countedWhite, 4);
  assert.equal(cliffhanger.remainingRedVisual, 0);
  assert.equal(cliffhanger.remainingWhiteVisual, 0);
  assert.ok(cliffhanger.delayMs >= 1200);

  // 4. Steps 5 and 6 are CLIMAX_REVEAL frames where only Red basket ejects golden winning bags
  const climaxFrames = schedule.filter((f) => f.stage === 'CLIMAX_REVEAL');
  assert.equal(climaxFrames.length, 2);
  assert.equal(climaxFrames[0].ejectRed, true);
  assert.equal(climaxFrames[0].ejectWhite, false);
  assert.equal(climaxFrames[0].isGoldenClimax, true);

  // 5. Final frame is VICTORY_FANFARE with full scores
  const finalFrame = schedule[schedule.length - 1];
  assert.equal(finalFrame.stage, 'VICTORY_FANFARE');
  assert.equal(finalFrame.countedRed, 6);
  assert.equal(finalFrame.countedWhite, 4);
});

test('Student iPad Over-the-Shoulder Shot Trajectory: SWISH passes through net while RIM_DOINK clanks off rim and ricochets', () => {
  // 1. Clean Swish: arcs high above rim (ny < 0.21 at mid-flight) and enters net swish zone after t=0.72
  const swishApex = computeStudentShotTrajectoryPoint({ progress: 0.38, outcome: 'SWISH' });
  assert.ok(swishApex.ny < 0.21);
  assert.equal(swishApex.inNetSwishZone, false);

  const swishNet = computeStudentShotTrajectoryPoint({ progress: 0.9, outcome: 'SWISH' });
  assert.equal(swishNet.inNetSwishZone, true);
  assert.equal(swishNet.atRimDoinkImpact, false);
  assert.ok(swishNet.ny > 0.21 && swishNet.ny <= 0.37);

  // 2. Rim Doink: strikes metal rim around t=0.55 and bounces outward to the sand by t=1.0
  const doinkImpact = computeStudentShotTrajectoryPoint({
    progress: 0.55,
    outcome: 'RIM_DOINK',
    doinkDirection: 1,
  });
  assert.equal(doinkImpact.atRimDoinkImpact, true);
  assert.ok(Math.abs(doinkImpact.ny - 0.21) < 0.02);

  const doinkLand = computeStudentShotTrajectoryPoint({
    progress: 1.0,
    outcome: 'RIM_DOINK',
    doinkDirection: 1,
  });
  assert.equal(doinkLand.inNetSwishZone, false);
  assert.ok(doinkLand.nx > 0.75);
  assert.ok(doinkLand.ny > 0.85);
});

test('Dynamic team capacity & balance guard scales cleanly to 35-student classrooms', () => {
  // 2-team 35-student class should allow 18 per team (not capped at 10)
  assert.equal(resolveTeamMaxCapacity(35, 2), 18);
  // 4-team classroom keeps minimum floor of 10 per team
  assert.equal(resolveTeamMaxCapacity(35, 4), 10);

  // Team Red with 10 of 18 players while Team White has 9 should NOT be marked full
  assert.equal(
    isTeamSelectionFull({
      teamCountForTeam: 10,
      minCount: 9,
      totalPlayers: 19,
      teamCount: 2,
      classSize: 35,
    }),
    false
  );

  // Stacking rule still locks a team >= minCount + 2 once >= 8 students have joined
  assert.equal(
    isTeamSelectionFull({
      teamCountForTeam: 6,
      minCount: 4,
      totalPlayers: 10,
      teamCount: 2,
      classSize: 35,
    }),
    true
  );

  // At full 2-team capacity (18), team locks cleanly
  assert.equal(
    isTeamSelectionFull({
      teamCountForTeam: 18,
      minCount: 17,
      totalPlayers: 35,
      teamCount: 2,
      classSize: 35,
    }),
    true
  );
});

test('resolveQuestionScopedAnswer prevents previous-question lastAnswer leakage', () => {
  const staleLast = {
    questionIndex: 0,
    optionId: 'opt_1',
    isCorrect: true,
    pointsEarned: 1000,
    timeTakenMs: 900,
  };

  // Querying Q1 when only Q0 exists returns undefined (does not leak Q0 result)
  assert.equal(
    resolveQuestionScopedAnswer({
      answers: { 0: staleLast },
      lastAnswer: staleLast,
      questionIndex: 1,
    }),
    undefined
  );

  // Untrusted legacy lastAnswer without questionIndex cannot masquerade as Q1
  const untaggedLast = {
    optionId: 'opt_1',
    isCorrect: true,
    pointsEarned: 950,
    timeTakenMs: 1100,
  };
  assert.equal(
    resolveQuestionScopedAnswer({
      answers: {},
      lastAnswer: untaggedLast,
      questionIndex: 1,
    }),
    undefined
  );

  // Timeout answer record on Q1 is found and distinguishable by empty optionId
  const timeoutRecord = {
    questionIndex: 1,
    optionId: '',
    isCorrect: false,
    pointsEarned: 0,
    timeTakenMs: 15000,
  };
  const resolved = resolveQuestionScopedAnswer({
    answers: { 0: staleLast, 1: timeoutRecord },
    lastAnswer: staleLast,
    questionIndex: 1,
  });
  assert.equal(resolved?.optionId, '');
  assert.equal(resolved?.isCorrect, false);
});

test('computeTugOfWarSweepsRemaining computes pulls across center and never returns 0 before ±100', () => {
  // Trailing Red team when White is ahead (+50) needs 150 displacement units at step 20 => 8 pulls
  assert.equal(
    computeTugOfWarSweepsRemaining({
      displacement: 50,
      sensitivity: 20,
      activeTeamCount: 1,
      team: 'team_red',
    }),
    8
  );

  // Nearly swept at -99 still needs 1 pull (not 0 from rounding down)
  assert.equal(
    computeTugOfWarSweepsRemaining({
      displacement: -99,
      sensitivity: 20,
      activeTeamCount: 10,
      team: 'team_red',
    }),
    1
  );

  // Already swept returns 0
  assert.equal(
    computeTugOfWarSweepsRemaining({
      displacement: -100,
      sensitivity: 20,
      activeTeamCount: 10,
      team: 'team_red',
    }),
    0
  );
  assert.equal(
    computeTugOfWarSweepsRemaining({
      displacement: 100,
      sensitivity: 20,
      activeTeamCount: 10,
      team: 'team_white',
    }),
    0
  );
});

test('Release 1 TAMAIRE strategy and 5-tier configurable lockout [0, 1.0, 2.0, 4.0, Adaptive(-1)]', () => {
  assert.equal(GAME_MODE_STRATEGIES.TAMAIRE.gamePlayType, 'TAMAIRE');
  assert.equal(GAME_MODE_STRATEGIES.TAMAIRE.activeStatus, 'TAMAIRE');
  assert.equal(GAME_MODE_STRATEGIES.TAMAIRE.requiresTwoTeams, true);
  assert.ok(GAME_MODE_STRATEGIES.TAMAIRE.maxClientWriteHz <= 10);
  const initialPatch = GAME_MODE_STRATEGIES.TAMAIRE.resolveInitialRoomPatch(5000, 90);
  assert.equal(initialPatch.status, 'TAMAIRE');
  assert.equal(initialPatch.tamaireStartTime, 5000);
  assert.equal(initialPatch.volleyballStartTime, 5000);
  assert.equal(initialPatch.tamaireFinished, false);
  assert.equal(initialPatch.volleyballFinished, false);

  const fixedTiers = [0, 1.0, 2.0, 4.0];
  for (const tierSec of fixedTiers) {
    for (const mode of ['GRAND_PRIX_3D', 'TUG_OF_WAR', 'TAMAIRE'] as const) {
      assert.equal(
        resolveLockoutPenaltySeconds({
          mode,
          mistakeCountOnQuestion: 1,
          configuredLockoutSeconds: tierSec,
        }).penaltySeconds,
        tierSec
      );
    }
  }

  for (const mode of ['GRAND_PRIX_3D', 'TUG_OF_WAR', 'TAMAIRE'] as const) {
    assert.equal(
      resolveLockoutPenaltySeconds({
        mode,
        mistakeCountOnQuestion: 1,
        configuredLockoutSeconds: LOCKOUT_ADAPTIVE_SENTINEL,
      }).penaltySeconds,
      1.0
    );
    assert.equal(
      resolveLockoutPenaltySeconds({
        mode,
        mistakeCountOnQuestion: 2,
        configuredLockoutSeconds: LOCKOUT_ADAPTIVE_SENTINEL,
      }).penaltySeconds,
      2.0
    );
    assert.equal(
      resolveLockoutPenaltySeconds({
        mode,
        mistakeCountOnQuestion: 3,
        configuredLockoutSeconds: LOCKOUT_ADAPTIVE_SENTINEL,
      }).penaltySeconds,
      4.0
    );
  }
});

test('PromptType compatibility automatically strips Kahoot-only varieties outside KAHOOT with safe fallback', () => {
  assert.deepEqual([...STANDARD_LOCKOUT_TIERS_SECONDS], [0, 1.0, 2.0, 4.0, LOCKOUT_ADAPTIVE_SENTINEL]);
  assert.equal(ALL_EIGHT_PROMPT_TYPES.length, 8);
  assert.equal(ACTION_SIX_PROMPT_TYPES.length, 6);

  assert.equal(isPromptTypeAllowedInGamePlay('SHORT_CLOZE', 'KAHOOT'), true);
  assert.equal(isPromptTypeAllowedInGamePlay('THREE_HINTS', 'KAHOOT'), true);
  assert.equal(isPromptTypeAllowedInGamePlay('SHORT_CLOZE', 'GRAND_PRIX_3D'), false);
  assert.equal(isPromptTypeAllowedInGamePlay('THREE_HINTS', 'TUG_OF_WAR'), false);
  assert.equal(isPromptTypeAllowedInGamePlay('SHORT_CLOZE', 'TAMAIRE'), false);
  assert.equal(isPromptTypeAllowedInGamePlay('PHONICS_MASK', 'TAMAIRE'), true);

  assert.deepEqual(
    normalizePromptTypesForGamePlay(['JA_MEANING', 'SHORT_CLOZE', 'THREE_HINTS'], 'KAHOOT'),
    ['JA_MEANING', 'SHORT_CLOZE', 'THREE_HINTS']
  );

  for (const actionMode of ['GRAND_PRIX_3D', 'TUG_OF_WAR', 'TAMAIRE'] as const) {
    assert.deepEqual(
      normalizePromptTypesForGamePlay(['JA_MEANING', 'SHORT_CLOZE', 'PHONICS_MASK', 'THREE_HINTS'], actionMode),
      ['JA_MEANING', 'PHONICS_MASK']
    );
    assert.deepEqual(
      normalizePromptTypesForGamePlay(['SHORT_CLOZE', 'THREE_HINTS'], actionMode),
      DEFAULT_PROMPT_TYPES
    );
  }
});

test('Grade-scaled defaults adapt Podium Grace and Answer Scaffolding for G1-2, G3-4, and G5-6', () => {
  assert.equal(resolveEffectiveClassGradeNumber('2-2', 'ES_G5'), 2);
  assert.equal(resolveEffectiveClassGradeNumber('TEST', 'ES_G3'), 3);
  assert.equal(resolveEffectiveClassGradeNumber('TEST', 'ES_G6'), 6);
  assert.equal(resolveEffectiveClassGradeNumber('', 'JHS_G1'), 7);

  assert.deepEqual(
    {
      grace: getGradeScaledGraceDefaults(2).graceCountdownSeconds,
      pct: getGradeScaledGraceDefaults(2).graceFinisherThresholdPct,
      aid: getGradeScaledScaffoldingDefaults(2).englishReadingAid,
      img: getGradeScaledScaffoldingDefaults(2).choiceImageMode,
    },
    { grace: 20, pct: 20, aid: 'WITH_KATAKANA', img: 'AUTO_CLEVER' }
  );

  assert.deepEqual(
    {
      grace: getGradeScaledGraceDefaults(4).graceCountdownSeconds,
      pct: getGradeScaledGraceDefaults(4).graceFinisherThresholdPct,
      aid: getGradeScaledScaffoldingDefaults(4).englishReadingAid,
      img: getGradeScaledScaffoldingDefaults(4).choiceImageMode,
    },
    { grace: 15, pct: 30, aid: 'WITH_KATAKANA', img: 'AUTO_CLEVER' }
  );

  assert.deepEqual(
    {
      grace: getGradeScaledGraceDefaults(5).graceCountdownSeconds,
      pct: getGradeScaledGraceDefaults(5).graceFinisherThresholdPct,
      aid: getGradeScaledScaffoldingDefaults(5).englishReadingAid,
      img: getGradeScaledScaffoldingDefaults(5).choiceImageMode,
    },
    { grace: 15, pct: 50, aid: 'SPELLING_ONLY', img: 'AUTO_CLEVER' }
  );
});

test('SuzukaStudentDeck EN_TO_JA / EN_WORD picture-cheating guard hides prompt hero & choice images', () => {
  const enToJaWithHero = shouldShowSuzukaPromptHero({
    ...sampleQuestion,
    promptType: 'EN_TO_JA',
    promptImage: '/cards/apple_1_c.png',
  });
  assert.equal(enToJaWithHero.isEnPromptType, true);
  assert.equal(enToJaWithHero.hasChoiceImages, false);
  assert.equal(enToJaWithHero.hasPromptHero, false);

  const enWordWithHero = shouldShowSuzukaPromptHero({
    ...sampleQuestion,
    promptType: 'EN_WORD',
    promptImage: '/cards/apple_1_c.png',
  });
  assert.equal(enWordWithHero.isEnPromptType, true);
  assert.equal(enWordWithHero.hasPromptHero, false);

  const imageOnlyWithHero = shouldShowSuzukaPromptHero({
    ...sampleQuestion,
    promptType: 'IMAGE_ONLY',
    promptImage: '/cards/apple_1_c.png',
  });
  assert.equal(imageOnlyWithHero.isEnPromptType, false);
  assert.equal(imageOnlyWithHero.hasChoiceImages, false);
  assert.equal(imageOnlyWithHero.hasPromptHero, true);

  const jaMeaningNoHero = shouldShowSuzukaPromptHero({
    ...sampleQuestion,
    promptType: 'JA_MEANING',
    promptImage: undefined,
  });
  assert.equal(jaMeaningNoHero.isEnPromptType, false);
  assert.equal(jaMeaningNoHero.hasChoiceImages, true);
  assert.equal(jaMeaningNoHero.hasPromptHero, false);
});

test('resolveAuthenticSeatNumber prevents bots and guests from getting duplicate #1 badges', () => {
  assert.equal(resolveAuthenticSeatNumber({ id: 'bot_1', nickname: 'Kenji 🏎️' }), null);
  assert.equal(resolveAuthenticSeatNumber({ id: 'bot_2', nickname: 'Hana 🌸' }), null);
  assert.equal(resolveAuthenticSeatNumber({ id: 'p_guest', nickname: 'TestRacer' }), null);

  assert.equal(resolveAuthenticSeatNumber({ id: 'p_teacher', nickname: 'Levi-Sensei', attendanceNumber: 0 }), 0);
  assert.equal(resolveAuthenticSeatNumber({ id: 'p_student', nickname: 'Yuto', attendanceNumber: 14 }), 14);
  assert.equal(resolveAuthenticSeatNumber({ id: 'p_nick_ja', nickname: '7番 たろう' }), 7);
  assert.equal(resolveAuthenticSeatNumber({ id: 'p_nick_hash', nickname: '#23 Sakura' }), 23);
});

test('formatStudentStandingMetric aligns Student Game Over standings with race mode criteria', () => {
  assert.equal(formatRaceClockMs(83400), '1:23.4s');
  assert.equal(formatRaceClockMs(42500), '42.5s');
  assert.equal(formatRaceClockMs(0), '—');

  // Grand Prix Lap Race: finished -> time, unfinished -> DNF / 完走ならず (never raw pts)
  assert.deepEqual(
    formatStudentStandingMetric(
      { score: 900, correctCount: 9, isFinished: true, finishTimeMs: 74200 },
      { isSprint: true, isLapRace: true, language: 'ja' }
    ),
    { value: '1:14.2s', tone: 'emerald' }
  );
  assert.deepEqual(
    formatStudentStandingMetric(
      { score: 450, correctCount: 4, isFinished: false, finishTimeMs: undefined },
      { isSprint: true, isLapRace: true, language: 'ja' }
    ),
    { value: '完走ならず', tone: 'rose' }
  );
  assert.deepEqual(
    formatStudentStandingMetric(
      { score: 450, correctCount: 4, isFinished: false, finishTimeMs: undefined },
      { isSprint: true, isLapRace: true, language: 'en' }
    ),
    { value: 'DNF', tone: 'rose' }
  );

  // Time Trial: correct count
  assert.deepEqual(
    formatStudentStandingMetric(
      { score: 1200, correctCount: 15, isFinished: false },
      { isSprint: true, isLapRace: false, language: 'ja' }
    ),
    { value: '15', unit: '問', tone: 'indigo' }
  );

  // Classic Quiz: pts
  assert.deepEqual(
    formatStudentStandingMetric(
      { score: 4250, correctCount: 6, isFinished: false },
      { isSprint: false, isLapRace: false, language: 'en' }
    ),
    { value: '4,250', unit: 'pts', tone: 'amber' }
  );
});

test('roomHasAudioPrompts detects audio readiness requirement from flag, promptTypes, or questions', () => {
  assert.equal(roomHasAudioPrompts({ hasAudioPrompt: true }), true);
  assert.equal(roomHasAudioPrompts({ promptTypes: ['JA_MEANING', 'AUDIO_ONLY'] }), true);
  assert.equal(
    roomHasAudioPrompts({ questions: [{ promptType: 'IMAGE_ONLY' }, { promptType: 'AUDIO_ONLY' }] }),
    true
  );

  assert.equal(roomHasAudioPrompts({}), false);
  assert.equal(
    roomHasAudioPrompts({
      hasAudioPrompt: false,
      promptTypes: ['JA_MEANING', 'EN_TO_JA', 'IMAGE_ONLY'],
      questions: [{ promptType: 'JA_MEANING' }, { promptType: 'EN_TO_JA' }],
    }),
    false
  );
});

test('computeAudioCheckProgress counts real students & guests while excluding bots and seat 00', () => {
  // Empty room
  assert.deepEqual(computeAudioCheckProgress({}), {
    checkedCount: 0,
    humanCount: 0,
    uncheckedCount: 0,
    allChecked: false,
  });

  // Mixed bots, seat 00 teacher, checked student, unchecked student, and guest tester
  const partial = computeAudioCheckProgress({
    bot_1: { id: 'bot_1', audioChecked: false },
    bot_2: { id: 'bot_2', audioChecked: true },
    teacher_0: { id: 'teacher_0', attendanceNumber: 0, audioChecked: false },
    stu_1: { id: 'stu_1', attendanceNumber: 3, audioChecked: true },
    stu_2: { id: 'stu_2', attendanceNumber: 12, audioChecked: false },
    guest_1: { id: 'guest_1', audioChecked: false },
  });
  assert.deepEqual(partial, {
    checkedCount: 1,
    humanCount: 3,
    uncheckedCount: 2,
    allChecked: false,
  });

  // Everyone checked (bots still excluded even if false)
  const ready = computeAudioCheckProgress({
    bot_1: { id: 'bot_1', audioChecked: false },
    teacher_0: { id: 'teacher_0', attendanceNumber: 0, audioChecked: false },
    stu_1: { id: 'stu_1', attendanceNumber: 3, audioChecked: true },
    guest_1: { id: 'guest_1', audioChecked: true },
  });
  assert.deepEqual(ready, {
    checkedCount: 2,
    humanCount: 2,
    uncheckedCount: 0,
    allChecked: true,
  });
});

test('shouldAutoPlaySuzukaAudioPrompt blocks Q1 speech during disabled red-light countdown and fires cleanly on green flag', () => {
  // Blocked during F1 red-light countdown (disabled=true)
  assert.equal(
    shouldAutoPlaySuzukaAudioPrompt({
      disabled: true,
      promptType: 'AUDIO_ONLY',
      isMuted: false,
      questionAudioKey: '1:w_apple',
      lastAutoPlayedKey: '',
    }),
    false
  );

  // Fires once green flag drops (disabled=false)
  assert.equal(
    shouldAutoPlaySuzukaAudioPrompt({
      disabled: false,
      promptType: 'AUDIO_ONLY',
      isMuted: false,
      questionAudioKey: '1:w_apple',
      lastAutoPlayedKey: '',
    }),
    true
  );

  // Does not double-fire on same question key
  assert.equal(
    shouldAutoPlaySuzukaAudioPrompt({
      disabled: false,
      promptType: 'AUDIO_ONLY',
      isMuted: false,
      questionAudioKey: '1:w_apple',
      lastAutoPlayedKey: '1:w_apple',
    }),
    false
  );

  // Respects muted state and ignores non-AUDIO_ONLY prompts
  assert.equal(
    shouldAutoPlaySuzukaAudioPrompt({
      disabled: false,
      promptType: 'AUDIO_ONLY',
      isMuted: true,
      questionAudioKey: '2:w_banana',
      lastAutoPlayedKey: '1:w_apple',
    }),
    false
  );
  assert.equal(
    shouldAutoPlaySuzukaAudioPrompt({
      disabled: false,
      promptType: 'JA_MEANING',
      isMuted: false,
      questionAudioKey: '2:w_banana',
      lastAutoPlayedKey: '1:w_apple',
    }),
    false
  );
});

test('resolveNewQuestionReadGuardMs absorbs accidental transition taps without delaying Q1 launch', () => {
  assert.equal(
    resolveNewQuestionReadGuardMs({ prevQuestionHadMiss: false, currentStreak: 0, isFirstQuestion: true }),
    0
  );
  assert.equal(
    resolveNewQuestionReadGuardMs({ prevQuestionHadMiss: true, currentStreak: 0, isFirstQuestion: false }),
    650
  );
  assert.equal(
    resolveNewQuestionReadGuardMs({ prevQuestionHadMiss: false, currentStreak: 3, isFirstQuestion: false }),
    350
  );
  assert.equal(
    resolveNewQuestionReadGuardMs({ prevQuestionHadMiss: false, currentStreak: 1, isFirstQuestion: false }),
    450
  );
});

test('computePitStopMashPenalty adds +0.5s overheat bump on >=2 locked taps and caps at +1.5s', () => {
  // Single stray tap during Pit Stop does not trigger Overheat
  assert.deepEqual(
    computePitStopMashPenalty({ lockedTapCount: 1, addedPenaltyMsSoFar: 0 }),
    { isOverheatWarning: false, shouldExtend: false, addMs: 0, nextAddedPenaltyMs: 0 }
  );

  // 2nd tap triggers +500ms Overheat bump
  assert.deepEqual(
    computePitStopMashPenalty({ lockedTapCount: 2, addedPenaltyMsSoFar: 0 }),
    { isOverheatWarning: true, shouldExtend: true, addMs: 500, nextAddedPenaltyMs: 500 }
  );

  // 4th tap reaches +1500ms cap
  assert.deepEqual(
    computePitStopMashPenalty({ lockedTapCount: 4, addedPenaltyMsSoFar: 1000 }),
    { isOverheatWarning: true, shouldExtend: true, addMs: 500, nextAddedPenaltyMs: 1500 }
  );

  // 5th tap still shows warning but adds 0ms beyond +1500ms cap
  assert.deepEqual(
    computePitStopMashPenalty({ lockedTapCount: 5, addedPenaltyMsSoFar: 1500 }),
    { isOverheatWarning: true, shouldExtend: false, addMs: 0, nextAddedPenaltyMs: 1500 }
  );
});

test('computeGrandPrixThrottleBoost rewards first-try reading over multi-miss elimination guessing', () => {
  assert.deepEqual(
    computeGrandPrixThrottleBoost({ nextStreak: 1, missesOnQuestion: 0 }),
    { throttleBoost: 52, tier: 'CLEAN_TURBO' }
  );
  assert.deepEqual(
    computeGrandPrixThrottleBoost({ nextStreak: 2, missesOnQuestion: 0 }),
    { throttleBoost: 58, tier: 'CLEAN_TURBO' }
  );
  assert.deepEqual(
    computeGrandPrixThrottleBoost({ nextStreak: 3, missesOnQuestion: 0 }),
    { throttleBoost: 65, tier: 'CLEAN_TURBO' }
  );
  assert.deepEqual(
    computeGrandPrixThrottleBoost({ nextStreak: 1, missesOnQuestion: 1 }),
    { throttleBoost: 36, tier: 'RECOVERY' }
  );
  assert.deepEqual(
    computeGrandPrixThrottleBoost({ nextStreak: 1, missesOnQuestion: 2 }),
    { throttleBoost: 18, tier: 'PIT_EXIT' }
  );
  assert.deepEqual(
    computeGrandPrixThrottleBoost({ nextStreak: 1, missesOnQuestion: 3 }),
    { throttleBoost: 18, tier: 'PIT_EXIT' }
  );
});

test('computePitStopHeatVeil starts at 0.20, adds +0.10 per tap up to 0.95, and fades back to 0.20 on cooldown', () => {
  // Initial miss: 20% dim, choices remain readable
  const initial = computePitStopHeatVeil({
    anchorExtraOpacity: 0,
    elapsedSinceAnchorMs: 0,
    remainingAtAnchorMs: 2000,
    addTapBump: false,
  });
  assert.equal(initial.opacity, 0.2);

  // Tap 1: 0.20 -> 0.30
  const tap1 = computePitStopHeatVeil({
    anchorExtraOpacity: 0,
    elapsedSinceAnchorMs: 0,
    remainingAtAnchorMs: 2000,
    addTapBump: true,
  });
  assert.equal(tap1.opacity, 0.3);

  // Spamming 8+ times caps cleanly at 0.95
  let extra = tap1.nextExtra;
  for (let i = 0; i < 9; i++) {
    const step = computePitStopHeatVeil({
      anchorExtraOpacity: extra,
      elapsedSinceAnchorMs: 0,
      remainingAtAnchorMs: 2000,
      addTapBump: true,
    });
    extra = step.nextExtra;
  }
  const capped = computePitStopHeatVeil({
    anchorExtraOpacity: extra,
    elapsedSinceAnchorMs: 0,
    remainingAtAnchorMs: 2000,
    addTapBump: false,
  });
  assert.equal(capped.opacity, 0.95);

  // Halfway through cooldown without tapping: fades halfway back from 0.95 -> 0.57
  const halfway = computePitStopHeatVeil({
    anchorExtraOpacity: extra,
    elapsedSinceAnchorMs: 1000,
    remainingAtAnchorMs: 2000,
    addTapBump: false,
  });
  assert.equal(halfway.opacity, 0.57);

  // At 0s remaining: returns cleanly to 0.20
  const cleared = computePitStopHeatVeil({
    anchorExtraOpacity: extra,
    elapsedSinceAnchorMs: 2000,
    remainingAtAnchorMs: 2000,
    addTapBump: false,
  });
  assert.equal(cleared.opacity, 0.2);
});

test('mergeRescuedRejoinPlayer rescues mid-race track distance and quiz progress across a new UID', () => {
  const basePlayer: QuizPlayer = {
    id: 'uid_new_tab',
    nickname: 'Haruto',
    attendanceNumber: 12,
    score: 0,
    currentStreak: 0,
    maxStreak: 0,
    correctCount: 0,
    totalAnswered: 0,
    fastestTimeMs: 999999,
    joinedAt: 5000,
    answers: {},
    kartTheme: 'crimson_f1',
  };

  const staleRoomsRecord: Partial<QuizPlayer> = {
    id: 'uid_old_tab',
    nickname: 'Haruto',
    attendanceNumber: 12,
    teamId: 'team_blue',
    audioChecked: true,
    joinedAt: 1000,
    score: 400,
    correctCount: 3,
    totalAnswered: 4,
    currentStreak: 1,
    maxStreak: 2,
    fastestTimeMs: 1850,
    distanceMeters: 210.5,
    sprintProgress: 3,
    answers: {
      0: { questionIndex: 0, optionId: 'opt_1', isCorrect: true, timeTakenMs: 1850, pointsEarned: 125 },
    },
  };

  // Live roomPlayers record has newer telemetry than rooms/{code}/players
  const liveRoomPlayersRecord: Partial<QuizPlayer> = {
    score: 725,
    correctCount: 5,
    totalAnswered: 6,
    currentStreak: 3,
    maxStreak: 3,
    fastestTimeMs: 1200,
    distanceMeters: 482.3,
    sprintProgress: 5,
  };

  const merged = mergeRescuedRejoinPlayer({
    basePlayer,
    priorCandidates: [staleRoomsRecord, liveRoomPlayersRecord],
    preserveLiveRaceProgress: true,
  });

  // Identity & refreshed cosmetics come from basePlayer
  assert.equal(merged.id, 'uid_new_tab');
  assert.equal(merged.nickname, 'Haruto');
  assert.equal(merged.kartTheme, 'crimson_f1');
  // Lobby-safe metadata preserved
  assert.equal(merged.teamId, 'team_blue');
  assert.equal(merged.audioChecked, true);
  assert.equal(merged.joinedAt, 1000);
  // Highest live race progress rescued from roomPlayers
  assert.equal(merged.distanceMeters, 482.3);
  assert.equal(merged.score, 725);
  assert.equal(merged.correctCount, 5);
  assert.equal(merged.totalAnswered, 6);
  assert.equal(merged.currentStreak, 3);
  assert.equal(merged.maxStreak, 3);
  assert.equal(merged.fastestTimeMs, 1200);
  assert.equal(merged.sprintProgress, 5);
  assert.ok(merged.answers?.['0']);
});

test('mergeRescuedRejoinPlayer preserves finish state when a finished student reloads', () => {
  const basePlayer: QuizPlayer = {
    id: 'uid_new',
    nickname: 'Yui',
    score: 0,
    currentStreak: 0,
    maxStreak: 0,
    correctCount: 0,
    totalAnswered: 0,
    fastestTimeMs: 999999,
    joinedAt: 9000,
    answers: {},
  };

  const finishedRecord: Partial<QuizPlayer> = {
    score: 1250,
    correctCount: 8,
    totalAnswered: 8,
    distanceMeters: 920.4,
    isFinished: true,
    finishTimeMs: 41230,
    finishRank: 2,
  };

  const merged = mergeRescuedRejoinPlayer({
    basePlayer,
    priorCandidates: [finishedRecord],
    preserveLiveRaceProgress: true,
  });

  assert.equal(merged.isFinished, true);
  assert.equal(merged.finishTimeMs, 41230);
  assert.equal(merged.finishRank, 2);
  assert.equal(merged.distanceMeters, 920.4);
});

test('mergeRescuedRejoinPlayer keeps LOBBY reconnects clean while preserving teamId and audioChecked', () => {
  const basePlayer: QuizPlayer = {
    id: 'uid_new',
    nickname: 'Sota',
    score: 0,
    currentStreak: 0,
    maxStreak: 0,
    correctCount: 0,
    totalAnswered: 0,
    fastestTimeMs: 999999,
    joinedAt: 5000,
    answers: {},
  };

  const priorLobbyRecord: Partial<QuizPlayer> = {
    teamId: 'team_red',
    audioChecked: true,
    joinedAt: 1200,
    score: 999,
    correctCount: 7,
    distanceMeters: 500,
    isFinished: true,
  };

  const merged = mergeRescuedRejoinPlayer({
    basePlayer,
    priorCandidates: [priorLobbyRecord],
    preserveLiveRaceProgress: false,
  });

  assert.equal(merged.teamId, 'team_red');
  assert.equal(merged.audioChecked, true);
  assert.equal(merged.joinedAt, 1200);
  assert.equal(merged.score, 0);
  assert.equal(merged.correctCount, 0);
  assert.equal(merged.distanceMeters, undefined);
  assert.equal(merged.isFinished, undefined);
});





