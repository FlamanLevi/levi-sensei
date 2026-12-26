import React, { useEffect, useState } from 'react';
import {
  X,
  Layers,
  Cpu,
  ShieldCheck,
  Sparkles,
  Users,
  Globe,
  Gauge,
  CheckCircle2,
  Database,
  Smartphone,
  Tv,
  Compass,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

interface DemoCaseStudyModalProps {
  isOpen: boolean;
  onClose: () => void;
  wordCount?: number;
}

type TabId = 'OVERVIEW' | 'ARCHITECTURE' | 'WEBGL' | 'PM_DECISIONS';

export const DemoCaseStudyModal: React.FC<DemoCaseStudyModalProps> = ({ isOpen, onClose, wordCount }) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<TabId>('OVERVIEW');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayWordCount = wordCount && wordCount > 0 ? wordCount.toLocaleString() : '1,100+';

  const tabs: { id: TabId; labelEn: string; labelJa: string; icon: React.ReactNode }[] = [
    { id: 'OVERVIEW', labelEn: 'Impact', labelJa: '概要', icon: <Sparkles size={13} /> },
    { id: 'ARCHITECTURE', labelEn: 'System', labelJa: '設計', icon: <Layers size={13} /> },
    { id: 'WEBGL', labelEn: '3D / GPU', labelJa: '3D最適化', icon: <Cpu size={13} /> },
    { id: 'PM_DECISIONS', labelEn: 'PM & UX', labelJa: 'PM判断', icon: <ShieldCheck size={13} /> },
  ];

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Product & Engineering Case Study', 'プロダクト・技術ケーススタディ')}
        className="w-full sm:max-w-2xl h-[82dvh] sm:h-[min(580px,88dvh)] max-h-[88dvh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border-t sm:border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-widest text-blue-100">
              {t('Product & Engineering Case Study', 'プロダクト・技術ケーススタディ')}
            </p>
            <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
              {t('Levi-Sensei Classroom Platform', 'リヴァイ先生 英語教室プラットフォーム')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all"
          >
            <X size={18} />
          </button>
        </div>

        {/* Fixed 4-Tab Bar (Zero-Shift) */}
        <div className="grid grid-cols-4 gap-1 p-2 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 px-1 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <span className="shrink-0">{tab.icon}</span>
                <span>{t(tab.labelEn, tab.labelJa)}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-slate-800 dark:text-slate-100">
          {activeTab === 'OVERVIEW' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { value: '25+', label: t('Live Activities', '稼働アプリ'), color: 'text-indigo-600 dark:text-indigo-400' },
                  { value: displayWordCount, label: t('MEXT Vocab Cards', 'MEXT語彙カード'), color: 'text-emerald-600 dark:text-emerald-400' },
                  { value: '40', label: t('iPads / Room Sync', '同時接続iPad'), color: 'text-amber-600 dark:text-amber-400' },
                  { value: 'G1–G6', label: t('Live School Scope', '小学校全学年対応'), color: 'text-rose-600 dark:text-rose-400' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 text-center"
                  >
                    <div className={`text-xl font-black tabular-nums ${stat.color}`}>{stat.value}</div>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <Globe size={14} />
                  <span>{t('Problem Solved in Real Classrooms', '現場の課題と解決アプローチ')}</span>
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {t(
                    'Built end-to-end as a solo Product Manager & Builder for Japanese public elementary schools (Tokyo). Replaces static textbook flashcards and fragmented web tools with one unified bilingual platform that runs live across a teacher projector and 35–40 student iPads on restricted school Wi-Fi.',
                    '日本の公立小学校（東京）の英語授業向けに企画・設計・開発を一貫担当。紙のフラッシュカードや分散ツールを統合し、教室テレビ＋児童用iPad 35〜40台を学校Wi-Fi上でリアルタイム連動させるバイリンガル教育プラットフォームです。'
                  )}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('Core Stack', '使用技術スタック')}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'React 19',
                    'TypeScript 7',
                    'Vite 8',
                    'Tailwind CSS v4',
                    'Three.js (Procedural 3D)',
                    'Firebase RTDB & Auth',
                    'GitHub Actions CI/CD',
                    'MEXT Data Pipeline',
                  ].map((tech) => (
                    <span
                      key={tech}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-black"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'ARCHITECTURE' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50 dark:bg-slate-800/50 space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <Tv size={14} />
                  <span>{t('3-Stream Classroom Topology', '3ストリーム授業アーキテクチャ')}</span>
                </h3>
                <div className="space-y-2 text-xs">
                  <div className="flex gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white font-black text-[10px] h-fit shrink-0">
                      STREAM A
                    </span>
                    <p className="text-slate-600 dark:text-slate-300">
                      {t(
                        'Front TV / Projector whole-class activities designed for 8-meter back-row legibility.',
                        '教室前方の大型テレビ投影向け。最後列（8m先）からでも視認できるコントラスト設計。'
                      )}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-purple-600 text-white font-black text-[10px] h-fit shrink-0">
                      STREAM B
                    </span>
                    <p className="text-slate-600 dark:text-slate-300">
                      {t(
                        'Real-time multiplayer Host TV + 40 Student iPads via Firebase RTDB (throttled 5–10 Hz pushes, server timestamps, automatic onDisconnect cleanup).',
                        'テレビ＋児童iPad40台のリアルタイム連動（Firebase RTDB 5–10Hzスロットル送信・サーバー時刻同期・切断時自動クリーンアップ）。'
                      )}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-black text-[10px] h-fit shrink-0">
                      STREAM C
                    </span>
                    <p className="text-slate-600 dark:text-slate-300">
                      {t(
                        'Self-paced solo practice & mobile showcase mode running 100% locally with zero server round-trips.',
                        '個人学習＆モバイルデモモード。サーバー通信不要で完全ローカル動作。'
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50 dark:bg-slate-800/50 space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <Database size={14} />
                  <span>{t('Single-Source MEXT Curriculum Pipeline', 'MEXT教科書データ自動パイプライン')}</span>
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                    <span>
                      {t(
                        'Unified single-entry JSON source for Let\'s Try 1–2 (G3–G4) & Here We Go 5–6 (G5–G6) with intelligent cross-grade artwork fallback.',
                        'Let\'s Try 1–2・Here We Go 5–6を単一マスターJSONで管理し、学年間のイラスト自動フォールバックを実装。'
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                    <span>
                      {t(
                        'Async fetch data loading + lazy-loaded 3D chunks keep initial student iPad login ultra-light over school Wi-Fi.',
                        '大容量JSONの非同期取得と3Dチャンクの遅延読み込みにより、学校Wi-Fiでも高速起動。'
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                    <span>
                      {t(
                        'Media-preserving Firebase Hosting CI pipeline preserves ~10,000 immutable CDN media assets on every code deploy.',
                        '約10,000件の教材メディアを保持したままコードのみ安全デプロイするCIパイプラインを構築。'
                      )}
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'WEBGL' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50 dark:bg-slate-800/50 space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <Gauge size={14} />
                  <span>{t('Engineered for School Dynabooks & Mobile GPUs', '低スペックPC・iPad・スマホ対応の3D予算管理')}</span>
                </h3>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-amber-500 shrink-0 mt-0.5" />
                    <span>
                      <strong>{t('< 60 Draw Calls Budget:', '60ドローコール以下を厳守:')}</strong>{' '}
                      {t(
                        'Static mesh batching and hardware InstancedMesh pools render 40 student throwers or full Suzuka F1 grids at smooth framerates.',
                        '静的メッシュバッチングとInstancedMeshにより、40人分の3Dアバターや鈴鹿サーキットを軽快描画。'
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-amber-500 shrink-0 mt-0.5" />
                    <span>
                      <strong>{t('100% Procedural Three.js Geometry:', '完全プロシージャル3D生成:')}</strong>{' '}
                      {t(
                        'Zero multi-MB .glb downloads. All 3D buildings, karts, culinary dishes, and weather shaders are generated in TypeScript at universal 1 unit = 1m metric scale.',
                        '重い外部3Dモデルファイルを使わず、建物・カート・料理・天候シェーダーをすべて1 unit = 1mの実寸規格でコード生成。'
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-amber-500 shrink-0 mt-0.5" />
                    <span>
                      <strong>{t('Adaptive GPU Tiering & DPR Cap:', '自動GPUティア判定＆DPR制御:')}</strong>{' '}
                      {t(
                        'Central createClassroomRenderer caps pixel ratio, disables dynamic shadow maps on low-power GPUs (using pre-baked contact shadows), and cleans up VRAM on unmount.',
                        'GPU性能に応じて解像度倍率やシャドウを自動最適化し、画面切替時にVRAMを確実に解放。'
                      )}
                    </span>
                  </li>
                </ul>
              </div>
              <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 p-3 flex items-center gap-3 text-xs">
                <Compass size={20} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <p className="text-indigo-900 dark:text-indigo-200 font-semibold">
                  {t(
                    'Tip: Open the 3D Asset Catalog demo to inspect live draw calls, triangle counts, and real-world meter dimensions for every model!',
                    'ヒント：「3Dアセット図鑑」デモを開くと、各モデルのリアルタイムなドローコール数・ポリゴン数・実寸を確認できます。'
                  )}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'PM_DECISIONS' && (
            <div className="space-y-2.5 text-xs">
              {[
                {
                  icon: <Smartphone size={15} className="text-indigo-500" />,
                  title: t('1-Tap Zero-Typing QR Onboarding', '文字入力ゼロのQR参加フロー'),
                  body: t(
                    'Young elementary learners cannot type URLs or room passwords. Profile Studio links 35 iPads to attendance seats in under 60 seconds via compact QR links.',
                    '低学年児童でも迷わないよう、QRコード1タップで出席番号と端末を1分以内に自動連携。'
                  ),
                },
                {
                  icon: <ShieldCheck size={15} className="text-emerald-500" />,
                  title: t('Child-Safe Seat Isolation & Anti-Spam UX', '安全設計とクイズ公正性'),
                  body: t(
                    'Teacher controls stay behind a 6-digit PIN on isolated Seat 00; speed quizzes enforce 2.5s pit-stop lockouts to prevent random button mashing; EN→JA prompts hide illustrations to stop picture-guessing.',
                    '教員モードは6桁PIN＋出席番号00で完全隔離。連打防止の2.5秒ピットストップや、英語→日本語出題時のイラスト非表示を徹底。'
                  ),
                },
                {
                  icon: <Users size={15} className="text-amber-500" />,
                  title: t('Zero-Shift Bilingual UI & Furigana', 'レイアウト崩れゼロの日英切替＆ふりがな'),
                  body: t(
                    'Instant EN ↔ 日 toggling never wraps headers or shifts touch targets. Elementary kanji use high-contrast MEXT UD fonts with readable furigana.',
                    'EN↔日切替時にボタン位置が一切ズレない固定グリッド設計と、MEXT推奨UD書体＋高コントラストふりがなを採用。'
                  ),
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3.5 flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-black text-slate-900 dark:text-white">{item.title}</h4>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2 shrink-0 demo-safe-bottom">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {t('All demos run locally — zero classroom data touched.', '全デモはローカル完結・授業データに影響なし')}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer active:scale-95 transition-all"
          >
            {t('Explore Demos', 'デモを見る')}
          </button>
        </div>
      </div>
    </div>
  );
};
