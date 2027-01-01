import React, { useState } from 'react';
import { Hammer, Heart, Languages, Volume2, X } from 'lucide-react';
import type { ActiveModel } from '../buildingCatalog';
import { TIER1_CATALOG, TIER2_CATALOG, TIER3_CATALOG } from '../buildingCatalog';
import type { MayorResidentSnapshot } from '../townBlueprint';
import { HAPPY_CHATTER_LINES, QUEST_BY_ID } from './mayorQuests';
import { BuildingThumb } from './BuildingThumb';

interface ResidentDialogCardProps {
  resident: MayorResidentSnapshot;
  lang: 'en' | 'ja';
  onSpeak: (textEn: string, targetAudioPath?: string) => void;
  onJumpToBuild: (targetModel: ActiveModel, resident: MayorResidentSnapshot) => void;
  onClose: () => void;
}

function getBuildingDef(id: ActiveModel) {
  if (id in TIER3_CATALOG) return TIER3_CATALOG[id as keyof typeof TIER3_CATALOG];
  if (id in TIER2_CATALOG) return TIER2_CATALOG[id as keyof typeof TIER2_CATALOG];
  return TIER1_CATALOG[id as keyof typeof TIER1_CATALOG];
}

export const ResidentDialogCard: React.FC<ResidentDialogCardProps> = ({
  resident,
  lang,
  onSpeak,
  onJumpToBuild,
  onClose,
}) => {
  const [showJaHint, setShowJaHint] = useState(lang === 'ja');
  const quest = resident.activeQuestId ? QUEST_BY_ID.get(resident.activeQuestId) : undefined;
  const targetDef = quest ? getBuildingDef(quest.targetModel) : undefined;
  const chatterIdx =
    Math.abs(resident.homeGx * 7 + resident.homeGz * 13 + resident.fulfilledCount) %
    HAPPY_CHATTER_LINES.length;
  const chatter = HAPPY_CHATTER_LINES[chatterIdx];

  const spokenEn = quest ? quest.promptEn : chatter.en;
  const hintJa = quest ? quest.hintJa : chatter.ja;

  return (
    <div className="pointer-events-auto w-full max-w-4xl mx-auto rounded-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-4 border-amber-400 dark:border-amber-500 shadow-2xl p-4 sm:p-5 animate-in slide-in-from-bottom-4 duration-200">
      <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4 items-center">
        {/* Left Column: Resident Profile & Friendship Hearts */}
        <div className="flex md:flex-col items-center gap-3 md:text-center md:border-r border-slate-200 dark:border-slate-800 md:pr-4">
          <div
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-white font-black text-2xl shadow-lg shrink-0 border-2 border-white/60"
            style={{ backgroundColor: resident.shirtColor }}
          >
            {resident.nameEn.slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1 md:flex-none">
            <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-tight truncate">
              {resident.nameEn}
              {lang === 'ja' && (
                <span className="ml-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                  ({resident.nameJa})
                </span>
              )}
            </div>
            <div className="flex items-center md:justify-center gap-1 mt-1">
              {[1, 2, 3].map((h) => (
                <Heart
                  key={h}
                  className={`w-4 h-4 ${
                    h <= resident.hearts
                      ? 'text-rose-500 fill-rose-500'
                      : 'text-slate-300 dark:text-slate-700'
                  }`}
                />
              ))}
            </div>
            <span
              className={`inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                quest?.id === 'q_noise_relief'
                  ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                  : quest
                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                  : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {quest?.id === 'q_noise_relief'
                ? lang === 'ja'
                  ? 'おねがい（しずかに！）'
                  : 'Noise Request'
                : quest
                ? lang === 'ja'
                  ? 'リクエストあり！'
                  : 'Town Request!'
                : lang === 'ja'
                ? 'ごきげん'
                : 'Happy Citizen'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="md:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            aria-label="Close dialogue"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Right Column: English Speech Bubble, Audio & Action Buttons */}
        <div className="flex flex-col gap-3 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-base sm:text-xl font-black text-slate-900 dark:text-white leading-snug">
                “{spokenEn}”
              </p>
              {showJaHint && (
                <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl">
                  {hintJa}
                </p>
              )}
            </div>

            {targetDef && (
              <div className="hidden sm:flex flex-col items-center shrink-0 bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-200 dark:border-amber-800 rounded-2xl p-2 w-24 text-center">
                <BuildingThumb
                  modelId={targetDef.id}
                  alt={targetDef.nameEn}
                  className="w-12 h-12"
                />
                <span className="text-[10px] font-black text-amber-900 dark:text-amber-200 leading-tight mt-1 line-clamp-2">
                  {targetDef.nameEn}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSpeak(spokenEn, targetDef?.audioPath)}
                className="h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow active:scale-95 transition cursor-pointer"
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>{lang === 'ja' ? '英語をきく' : 'Listen'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowJaHint((prev) => !prev)}
                className="h-11 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Languages className="w-4 h-4 shrink-0" />
                <span>{showJaHint ? (lang === 'ja' ? 'ヒントを隠す' : 'Hide JP') : (lang === 'ja' ? '日本語ヒント' : 'JP Hint')}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {quest && (
                <button
                  type="button"
                  onClick={() => onJumpToBuild(quest.targetModel, resident)}
                  className="h-11 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-md active:scale-95 transition cursor-pointer"
                >
                  <Hammer className="w-4 h-4 shrink-0" />
                  <span>{lang === 'ja' ? 'いますぐ建てる！' : 'Build Now!'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="h-11 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-black text-xs sm:text-sm transition cursor-pointer"
              >
                {lang === 'ja' ? 'またね！' : 'See you!'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
