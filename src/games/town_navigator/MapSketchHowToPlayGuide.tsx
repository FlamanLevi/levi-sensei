import React, { useEffect, useRef, useState } from 'react';

interface MapSketchHowToPlayGuideProps {
  lang: 'en' | 'ja';
}

const CYCLE_MS = 6000;

// Route waypoints in the mini-map SVG (viewBox 0 0 260 165)
// Horizontal roads: z=16, z=78, z=140  |  Vertical roads: x=18, x=130, x=242
// Start building: Top-Left (School) -> Flag sits on top-left block south road at (74, 78) facing South?
// Let's keep it super intuitive: Start Flag at (74, 78) facing East (heading right) -> right to (130, 78) -> down to (130, 114) beside Bottom-Right Goal building (Aquarium)!
const SEG_1_LEN = 56; // (74,78) -> (130,78)
const SEG_2_LEN = 36; // (130,78) -> (130,114)
const TOTAL_TRACE_LEN = SEG_1_LEN + SEG_2_LEN;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function getTraceState(progress: number): { d: string; fx: number; fy: number } {
  const dist = Math.max(0, Math.min(1, progress)) * TOTAL_TRACE_LEN;
  if (dist <= SEG_1_LEN) {
    const x = 74 + dist;
    return {
      d: `M 74 78 L ${x.toFixed(1)} 78`,
      fx: x,
      fy: 78,
    };
  }
  const rem = dist - SEG_1_LEN;
  const y = 78 + rem;
  return {
    d: `M 74 78 L 130 78 L 130 ${y.toFixed(1)}`,
    fx: 130,
    fy: y,
  };
}

export const MapSketchHowToPlayGuide: React.FC<MapSketchHowToPlayGuideProps> = ({ lang }) => {
  const [cycleT, setCycleT] = useState(0);
  const startOffsetRef = useRef<number>(0);

  useEffect(() => {
    let rafId = 0;
    startOffsetRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - startOffsetRef.current) % CYCLE_MS;
      setCycleT(elapsed / CYCLE_MS);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const jumpToPhase = (targetT: number) => {
    startOffsetRef.current = performance.now() - targetT * CYCLE_MS;
    setCycleT(targetT);
  };

  // Phase breakdown across [0, 1):
  // 0.00 - 0.20: Step 1 (Start flag & L/R cues pulse)
  // 0.20 - 0.56: Step 2 (Finger traces along road around corner)
  // 0.56 - 0.78: Step 3 (Finger taps goal building -> cyan ring + checkmark)
  // 0.78 - 1.00: Submit (Finger taps mini Submit pill -> emerald flash)
  const activeStep: 1 | 2 | 3 = cycleT < 0.2 ? 1 : cycleT < 0.56 ? 2 : 3;
  const traceProgress = cycleT < 0.2 ? 0 : cycleT >= 0.56 ? 1 : (cycleT - 0.2) / 0.36;
  const trace = getTraceState(traceProgress);

  const isGoalTapped = cycleT >= 0.65;
  const isSubmitTapped = cycleT >= 0.86;

  // Finger cursor position
  let fingerX = 74;
  let fingerY = 78;
  let fingerPressed = false;
  if (cycleT < 0.2) {
    const p = cycleT / 0.2;
    fingerX = 74;
    fingerY = lerp(66, 78, p);
  } else if (cycleT < 0.56) {
    fingerX = trace.fx;
    fingerY = trace.fy;
    fingerPressed = true;
  } else if (cycleT < 0.78) {
    const p = Math.min(1, (cycleT - 0.56) / 0.09);
    fingerX = lerp(130, 186, p);
    fingerY = lerp(114, 108, p);
    fingerPressed = cycleT >= 0.64 && cycleT <= 0.72;
  } else {
    const p = Math.min(1, (cycleT - 0.78) / 0.08);
    fingerX = lerp(186, 214, p);
    fingerY = lerp(108, 150, p);
    fingerPressed = cycleT >= 0.85 && cycleT <= 0.93;
  }

  const phaseCaption =
    activeStep === 1
      ? lang === 'ja'
        ? '① 緑の旗の L / R を見て英語を聞こう！'
        : '1. Listen & check L / R at the flag!'
      : activeStep === 2
      ? lang === 'ja'
        ? '② 道路にそって指でなぞろう！'
        : '2. Drag along the streets!'
      : !isSubmitTapped
      ? lang === 'ja'
        ? '③ ゴールの建物をタップしよう！'
        : '3. Tap the destination building!'
      : lang === 'ja'
      ? '✓「提出」を押したら完了！'
      : '✓ Submitted!';

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
      {/* Left: 3 Clear Clickable Step Cards */}
      <div className="md:col-span-6 flex flex-col justify-between gap-2">
        <button
          type="button"
          onClick={() => jumpToPhase(0.02)}
          className={`w-full text-left p-2.5 sm:p-3 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-2.5 ${
            activeStep === 1
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 shadow-sm'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 mt-0.5 ${
              activeStep === 1
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            1
          </span>
          <div className="min-w-0 flex-1 leading-snug">
            <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              {lang === 'ja' ? (
                <>
                  <ruby>緑<rt>みどり</rt></ruby>の<ruby>旗<rt>はた</rt></ruby>からスタート
                </>
              ) : (
                'Start at the Green Flag'
              )}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 mt-0.5">
              {lang === 'ja' ? (
                <>
                  旗の L（左）・R（右）を見て<ruby>英語<rt>えいご</rt></ruby>の<ruby>道案内<rt>みちあんない</rt></ruby>を<ruby>聞<rt>き</rt></ruby>こう！
                </>
              ) : (
                'Check the L / R cues & listen to the English directions.'
              )}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jumpToPhase(0.22)}
          className={`w-full text-left p-2.5 sm:p-3 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-2.5 ${
            activeStep === 2
              ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-500 shadow-sm'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-sky-300'
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 mt-0.5 ${
              activeStep === 2
                ? 'bg-sky-600 text-white shadow'
                : 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
            }`}
          >
            2
          </span>
          <div className="min-w-0 flex-1 leading-snug">
            <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              {lang === 'ja' ? (
                <>
                  <ruby>道路<rt>どうろ</rt></ruby>を<ruby>指<rt>ゆび</rt></ruby>でなぞろう
                </>
              ) : (
                'Trace Along the Roads'
              )}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 mt-0.5">
              {lang === 'ja' ? (
                <>
                  <ruby>道<rt>みち</rt></ruby>にそってなぞろう。<ruby>逆<rt>ぎゃく</rt></ruby>にもどすと<ruby>簡単<rt>かんたん</rt></ruby>にやり<ruby>直<rt>なお</rt></ruby>せるよ！
                </>
              ) : (
                'Drag along the streets. Drag backward to undo a wrong turn!'
              )}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jumpToPhase(0.58)}
          className={`w-full text-left p-2.5 sm:p-3 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-2.5 ${
            activeStep === 3
              ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 shadow-sm'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 mt-0.5 ${
              activeStep === 3
                ? 'bg-indigo-600 text-white shadow'
                : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
            }`}
          >
            3
          </span>
          <div className="min-w-0 flex-1 leading-snug">
            <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              {lang === 'ja' ? (
                <>
                  <ruby>目的地<rt>もくてきち</rt></ruby>をタップして<ruby>提出<rt>ていしゅつ</rt></ruby>
                </>
              ) : (
                'Tap Goal & Submit'
              )}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 mt-0.5">
              {lang === 'ja' ? (
                <>
                  ゴールの<ruby>建物<rt>たてもの</rt></ruby>をタップして、<ruby>時間内<rt>じかんない</rt></ruby>に「<ruby>提出<rt>ていしゅつ</rt></ruby>」を<ruby>押<rt>お</rt></ruby>そう！
                </>
              ) : (
                'Tap the destination building, then press Submit before time runs out!'
              )}
            </div>
          </div>
        </button>
      </div>

      {/* Right: Crisp 60 FPS Animated SVG Mini-Map */}
      <div className="md:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 p-2 flex flex-col justify-between shadow-inner">
        <svg
          viewBox="0 0 260 165"
          className="w-full h-auto max-h-[210px] rounded-xl bg-slate-100 dark:bg-slate-800"
          role="img"
          aria-label="Animated map tracing demo"
        >
          {/* Road Surface */}
          <rect x="0" y="0" width="260" height="165" className="fill-slate-300 dark:fill-slate-700" />

          {/* Dashed Centerlines */}
          <line x1="12" y1="16" x2="248" y2="16" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.7" />
          <line x1="12" y1="78" x2="248" y2="78" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.7" />
          <line x1="12" y1="138" x2="248" y2="138" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.7" />
          <line x1="18" y1="10" x2="18" y2="150" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.7" />
          <line x1="130" y1="10" x2="130" y2="150" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.7" />
          <line x1="242" y1="10" x2="242" y2="150" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.7" />

          {/* Top-Left Block: School (START) */}
          <rect
            x="30"
            y="26"
            width="88"
            height="42"
            rx="8"
            fill="#ecfdf5"
            stroke="#10b981"
            strokeWidth={activeStep === 1 ? '3.5' : '2'}
          />
          <text x="74" y="53" textAnchor="middle" fontSize="22">🏫</text>
          <rect x="36" y="30" width="28" height="10" rx="5" fill="#059669" />
          <text x="50" y="37.5" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#ffffff">
            START
          </text>

          {/* Top-Right Block: Hospital */}
          <rect x="142" y="26" width="88" height="42" rx="8" fill="#eff6ff" stroke="#93c5fd" strokeWidth="1.5" />
          <text x="186" y="53" textAnchor="middle" fontSize="22">🏥</text>

          {/* Bottom-Left Block: Bakery */}
          <rect x="30" y="88" width="88" height="42" rx="8" fill="#fff7ed" stroke="#fdba74" strokeWidth="1.5" />
          <text x="74" y="115" textAnchor="middle" fontSize="22">🧁</text>

          {/* Bottom-Right Block: Aquarium (GOAL) */}
          <rect
            x="142"
            y="88"
            width="88"
            height="42"
            rx="8"
            fill={isGoalTapped ? '#cffafe' : '#faf5ff'}
            stroke={isGoalTapped ? '#0891b2' : '#d8b4fe'}
            strokeWidth={isGoalTapped ? '3.5' : '1.5'}
          />
          <text x="186" y="115" textAnchor="middle" fontSize="22">🐠</text>
          {isGoalTapped && (
            <g transform="translate(218, 99)">
              <circle r="8.5" fill="#0891b2" stroke="#ffffff" strokeWidth="2" />
              <path
                d="M -3.5 0.2 L -0.8 3 L 4 -2.8"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Drawn Blue Route Polyline */}
          {traceProgress > 0 && (
            <path
              d={trace.d}
              fill="none"
              stroke="#2563eb"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.92"
            />
          )}

          {/* Green Start Flag with L/R Cues */}
          <g transform="translate(74, 78)">
            {activeStep === 1 && (
              <circle r="13" fill="#10b981" opacity="0.28" />
            )}
            <circle cx="-13" cy="0" r="5.5" fill="#2563eb" stroke="#ffffff" strokeWidth="1" />
            <text x="-13" y="2.2" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#ffffff">L</text>
            <circle cx="13" cy="0" r="5.5" fill="#ea580c" stroke="#ffffff" strokeWidth="1" />
            <text x="13" y="2.2" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#ffffff">R</text>
            <circle r="7.5" fill="#059669" stroke="#ffffff" strokeWidth="1.8" />
            <path d="M -2.2 -3.8 L 3.8 -1 L -2.2 1.8 Z" fill="#ffffff" />
            <line x1="-2.2" y1="-4" x2="-2.2" y2="4.2" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
          </g>

          {/* Mini Bottom Submit Button */}
          <g transform="translate(174, 141)">
            <rect
              width="74"
              height="19"
              rx="9.5"
              fill={isSubmitTapped ? '#059669' : '#4f46e5'}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text x="37" y="12.5" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#ffffff">
              {isSubmitTapped
                ? lang === 'ja'
                  ? '提出完了 ✓'
                  : 'Submitted ✓'
                : lang === 'ja'
                ? '提出'
                : 'Submit'}
            </text>
          </g>

          {/* Animated Finger Cursor */}
          <g transform={`translate(${fingerX.toFixed(1)}, ${fingerY.toFixed(1)})`}>
            {fingerPressed && (
              <circle r="11" fill="#38bdf8" opacity="0.4" />
            )}
            <circle r="6.5" fill="#ffffff" stroke="#0f172a" strokeWidth="2" opacity="0.95" />
            <circle r="2.8" fill={fingerPressed ? '#2563eb' : '#64748b'} />
          </g>
        </svg>

        <div className="mt-1.5 px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-center text-[11px] sm:text-xs font-black text-slate-700 dark:text-slate-200">
          {phaseCaption}
        </div>
      </div>
    </div>
  );
};
