import React, { useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Download,
  FolderOpen,
  Plane,
  Plus,
  Save,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  MAX_BLUEPRINT_SLOTS,
  TownBlueprint,
  decodeTownBlueprintCode,
  encodeTownBlueprintCode,
} from '../townBlueprint';

interface TownBlueprintModalProps {
  isOpen: boolean;
  lang: 'en' | 'ja';
  activeBlueprint: TownBlueprint;
  savedSlots: TownBlueprint[];
  onClose: () => void;
  onRenameActive: (newName: string) => void;
  onSaveCurrent: () => void;
  onSaveAsNewSlot: () => void;
  onLoadSlot: (bp: TownBlueprint) => void;
  onDeleteSlot: (id: string) => void;
  onImportBlueprint: (bp: TownBlueprint) => void;
  onCreateFreshTown: () => void;
  onLaunchTownNavigator?: (bp: TownBlueprint) => void;
  onLaunchSkyRally?: (bp: TownBlueprint) => void;
}

export const TownBlueprintModal: React.FC<TownBlueprintModalProps> = ({
  isOpen,
  lang,
  activeBlueprint,
  savedSlots,
  onClose,
  onRenameActive,
  onSaveCurrent,
  onSaveAsNewSlot,
  onLoadSlot,
  onDeleteSlot,
  onImportBlueprint,
  onCreateFreshTown,
  onLaunchTownNavigator,
  onLaunchSkyRally,
}) => {
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const shareCode = useMemo(
    () => (isOpen ? encodeTownBlueprintCode(activeBlueprint) : ''),
    [isOpen, activeBlueprint]
  );

  if (!isOpen) return null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: select textarea if clipboard API unavailable
    }
  };

  const handleImport = () => {
    const decoded = decodeTownBlueprintCode(importText);
    if (!decoded) {
      setImportError(
        lang === 'ja'
          ? '無効なタウンコードです。「TOWN1-」から始まる正しいコードを貼り付けてください。'
          : 'Invalid town code. Please paste a complete TOWN1-... blueprint code.'
      );
      return;
    }
    setImportError(null);
    setImportText('');
    onImportBlueprint(decoded);
  };

  const handleSaveClick = () => {
    onSaveCurrent();
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92dvh] bg-white dark:bg-slate-900 rounded-3xl border-4 border-sky-400 dark:border-sky-600 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Zero-Shift Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/80 dark:bg-slate-950/60">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow shrink-0">
              <Save className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black leading-tight truncate">
                {lang === 'ja' ? (
                  <>
                    <ruby>町<rt>まち</rt></ruby>のセーブ・シェア・あそぶ
                  </>
                ) : (
                  'Save, Share & Play Your Town'
                )}
              </h2>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                {lang === 'ja'
                  ? 'つくった町を保存して、3D道案内やスカイラリーで遊ぼう！'
                  : 'Save up to 6 towns, share blueprint codes, or explore & fly over your town!'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Landscape 2-Column Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* LEFT COLUMN: Active Town Name + 6 Save Slots */}
          <div className="flex flex-col gap-3 min-w-0">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5">
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {lang === 'ja' ? '今の町の名前' : 'Current Town Name'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={activeBlueprint.name}
                  maxLength={24}
                  onChange={(e) => onRenameActive(e.target.value)}
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 font-black text-sm focus:outline-none focus:border-sky-500"
                  placeholder="My Dream Town"
                />
                <button
                  type="button"
                  onClick={handleSaveClick}
                  className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow active:scale-95 transition shrink-0 cursor-pointer"
                >
                  {savedBanner ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  <span>{savedBanner ? (lang === 'ja' ? '保存OK!' : 'Saved!') : (lang === 'ja' ? '保存' : 'Save')}</span>
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {activeBlueprint.placements.length}{' '}
                  {lang === 'ja' ? '建物' : 'buildings'} •{' '}
                  {activeBlueprint.mayorProgress?.population ?? 0}{' '}
                  {lang === 'ja' ? '人' : 'pop.'}
                </span>
                <div className="flex items-center gap-1.5">
                  {savedSlots.length < MAX_BLUEPRINT_SLOTS && (
                    <button
                      type="button"
                      onClick={onSaveAsNewSlot}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-black text-[11px] hover:bg-sky-200 dark:hover:bg-sky-900 transition cursor-pointer"
                    >
                      {lang === 'ja' ? '別スロットに保存' : 'Save Copy'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onCreateFreshTown}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-black text-[11px] flex items-center gap-1 hover:bg-amber-200 dark:hover:bg-amber-900 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'ja' ? '新しい町' : 'New Town'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Saved Slots List */}
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-sky-500" />
                {lang === 'ja'
                  ? `保存済みの町 (${savedSlots.length}/${MAX_BLUEPRINT_SLOTS})`
                  : `Saved Town Slots (${savedSlots.length}/${MAX_BLUEPRINT_SLOTS})`}
              </h3>
            </div>

            <div className="space-y-2 max-h-[270px] overflow-y-auto pr-1">
              {savedSlots.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs font-bold text-slate-400">
                  {lang === 'ja'
                    ? 'まだ保存された町がありません。「保存」を押してセーブしよう！'
                    : 'No saved towns yet. Tap Save to store your town!'}
                </div>
              ) : (
                savedSlots.map((slot) => {
                  const isCurrent = slot.id === activeBlueprint.id;
                  return (
                    <div
                      key={slot.id}
                      className={`rounded-2xl p-3 border-2 flex items-center justify-between gap-2.5 transition ${
                        isCurrent
                          ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-sm truncate">{slot.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                              slot.mode === 'SANDBOX'
                                ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {slot.mode === 'SANDBOX' ? 'SANDBOX' : `RANK ${slot.mayorProgress?.rank ?? 1}`}
                          </span>
                        </div>
                        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {slot.placements.length} {lang === 'ja' ? '建物' : 'buildings'} •{' '}
                          {slot.mayorProgress?.population ?? 0} {lang === 'ja' ? '人' : 'pop.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => onLoadSlot(slot)}
                            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs cursor-pointer"
                          >
                            {lang === 'ja' ? '開く' : 'Load'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteSlot(slot.id)}
                          className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 cursor-pointer"
                          aria-label="Delete saved town"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: SimCity -> SimCopter Cross-Game Launch + Blueprint Share Code */}
          <div className="flex flex-col gap-3.5 min-w-0">
            {/* Cross-Game Play Launchers */}
            <div className="rounded-2xl bg-gradient-to-br from-indigo-50 via-sky-50 to-amber-50 dark:from-indigo-950/50 dark:via-slate-900 dark:to-amber-950/30 border-2 border-indigo-200 dark:border-indigo-800 p-4 space-y-2.5">
              <div className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                {lang === 'ja'
                  ? 'この町でほかのゲームをプレイ！'
                  : 'Play This Town Across Games!'}
              </div>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
                {lang === 'ja'
                  ? '自分で作った町の中を3D道案内で歩いたり、スカイラリーで上空を飛んだりできるよ！'
                  : 'Just like SimCity 2000 → SimCopter: walk & give directions in your town or fly over it!'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {onLaunchTownNavigator && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveCurrent();
                      onLaunchTownNavigator(activeBlueprint);
                    }}
                    className="h-13 px-3.5 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-95 transition cursor-pointer"
                  >
                    <Compass className="w-5 h-5 shrink-0" />
                    <span className="text-left leading-tight">
                      {lang === 'ja' ? '3D 道案内で探検' : 'Explore in 3D Town'}
                    </span>
                  </button>
                )}
                {onLaunchSkyRally && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveCurrent();
                      onLaunchSkyRally(activeBlueprint);
                    }}
                    className="h-13 px-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md active:scale-95 transition cursor-pointer"
                  >
                    <Plane className="w-5 h-5 shrink-0" />
                    <span className="text-left leading-tight">
                      {lang === 'ja' ? 'スカイラリーで飛ぶ！' : 'Fly in 3D Sky Rally!'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Share Blueprint Code */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-emerald-500" />
                  {lang === 'ja' ? '設計図コード（コピーして共有）' : 'Share Blueprint Code'}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? (lang === 'ja' ? 'コピー済!' : 'Copied!') : (lang === 'ja' ? 'コピー' : 'Copy')}</span>
                </button>
              </div>
              <textarea
                readOnly
                value={shareCode}
                rows={2}
                className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 font-mono text-[10px] text-slate-600 dark:text-slate-300 resize-none focus:outline-none"
              />
            </div>

            {/* Import Blueprint Code */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
              <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-sky-500" />
                {lang === 'ja' ? '友だちのタウンコードを読み込む' : 'Import a Town Code'}
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setImportError(null);
                  }}
                  placeholder="TOWN1-..."
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={!importText.trim()}
                  className="h-10 px-3.5 rounded-xl bg-sky-600 disabled:bg-slate-300 dark:disabled:bg-slate-700 hover:bg-sky-500 text-white font-black text-xs shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  {lang === 'ja' ? '読み込む' : 'Import'}
                </button>
              </div>
              {importError && (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                  {importError}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
