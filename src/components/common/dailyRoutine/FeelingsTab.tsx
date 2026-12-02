import React, { useState } from 'react';
import { Volume2, RotateCw, Speech, Square, ListFilter, Handshake } from 'lucide-react';
import {
  FeelingItem,
  FeelingsLevel,
  formatAssetUrl,
  getFeelingCardImage,
} from './routineData';
import { GreetingVariant, TextbookPreference } from './routinePacing';
import { TeacherProfile } from '@/types/teacher';

interface FeelingsTabProps {
  t: (en: React.ReactNode, ja: React.ReactNode) => React.ReactNode;
  textLang: 'en' | 'ja';
  textbookPref: TextbookPreference;
  activeTeacherProfile: TeacherProfile;
  greetingVariant: GreetingVariant;
  setGreetingVariant: (g: GreetingVariant) => void;
  useCorePoolOnly: boolean;
  setUseCorePoolOnly: (v: boolean) => void;
  feelingsPool: FeelingItem[];
  feelingsLevel: FeelingsLevel;
  setFeelingsLevel: (lvl: FeelingsLevel) => void;
  speakerAWords: FeelingItem[];
  speakerBWords: FeelingItem[];
  isMatchingFeelings: boolean;
  activeDialogueTurn: 1 | 2 | 3 | null;
  isPlayingDialogue: boolean;
  onRollFeelings: () => void;
  onTriggerMeTooMatch: () => void;
  onRerollSlot: (speaker: 'A' | 'B', index: number) => void;
  onPickWordForSlot: (speaker: 'A' | 'B', index: number, word: FeelingItem) => void;
  onSpeakSingleWord: (word: FeelingItem) => void;
  onSpeakSpeaker: (speaker: 'A' | 'B') => void;
  onSpeakFullDialogue: () => void;
  onStopDialogue: () => void;
  onNextTab: () => void;
  playPop: () => void;
}

export const FeelingsTab: React.FC<FeelingsTabProps> = ({
  t,
  textLang,
  textbookPref,
  activeTeacherProfile,
  greetingVariant,
  setGreetingVariant,
  useCorePoolOnly,
  setUseCorePoolOnly,
  feelingsPool,
  feelingsLevel,
  setFeelingsLevel,
  speakerAWords,
  speakerBWords,
  isMatchingFeelings,
  activeDialogueTurn,
  isPlayingDialogue,
  onRollFeelings,
  onTriggerMeTooMatch,
  onRerollSlot,
  onPickWordForSlot,
  onSpeakSingleWord,
  onSpeakSpeaker,
  onSpeakFullDialogue,
  onStopDialogue,
  onNextTab,
  playPop,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [pickerTarget, setPickerTarget] = useState<{ speaker: 'A' | 'B'; index: number } | null>(null);

  const greetingEn =
    greetingVariant === 'morning'
      ? 'Good morning! How are you?'
      : greetingVariant === 'afternoon'
      ? 'Good afternoon! How are you?'
      : 'Hello! How are you?';

  const greetingJa =
    greetingVariant === 'morning'
      ? <><ruby>おはようございます<rt></rt></ruby>！<ruby>元気<rt>げんき</rt></ruby>ですか？</>
      : greetingVariant === 'afternoon'
      ? <>こんにちは！<ruby>元気<rt>げんき</rt></ruby>ですか？</>
      : <>こんにちは！<ruby>元気<rt>げんき</rt></ruby>ですか？</>;

  const renderCardSlot = (speaker: 'A' | 'B', word: FeelingItem, idx: number) => {
    const imgPath = getFeelingCardImage(word, textbookPref);
    const imgUrl = formatAssetUrl(imgPath);
    const imgKey = `${textbookPref}-${word.id}`;
    const hasImage = Boolean(imgUrl) && !failedImages[imgKey];
    const isBlue = speaker === 'A';

    return (
      <div
        key={`${speaker}-${word.id}-${idx}`}
        onClick={() => onRerollSlot(speaker, idx)}
        className={`group relative bg-slate-50 dark:bg-slate-800/90 border-2 border-slate-200 dark:border-slate-700 ${
          isBlue ? 'hover:border-blue-400 dark:hover:border-blue-500' : 'hover:border-emerald-400 dark:hover:border-emerald-500'
        } cursor-pointer transition-all hover:scale-[1.01] shadow-xs hover:shadow-md flex flex-col justify-between h-full max-h-full overflow-hidden ${
          feelingsLevel === 'LEVEL_1'
            ? 'w-full max-w-[300px] sm:max-w-[330px] rounded-3xl p-2.5 sm:p-3'
            : 'w-full rounded-2xl p-2 sm:p-2.5 min-w-0'
        }`}
        title={textLang === 'ja' ? 'クリックで別のきもちにチェンジ' : 'Click to spin a new word'}
      >
        {/* Top Header: Word Badge, Conjunction & Quick Controls */}
        <div className="flex items-center justify-between w-full mb-1 gap-1 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            <span
              className={`text-[11px] sm:text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-md shrink-0 ${
                isBlue
                  ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300'
                  : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              #{idx + 1}
            </span>
            {idx === 1 && (
              <span
                className={`text-[11px] sm:text-xs font-black px-1.5 py-0.5 rounded-md shrink-0 ${
                  feelingsLevel === 'LEVEL_3'
                    ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300'
                    : 'bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300'
                }`}
              >
                {feelingsLevel === 'LEVEL_3' ? ', but' : ' and'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSpeakSingleWord(word);
              }}
              className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isBlue
                  ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-800'
                  : 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-800'
              }`}
              title={textLang === 'ja' ? '単語をきく' : 'Hear this word'}
            >
              <Volume2 size={13} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playPop();
                setPickerTarget({ speaker, index: idx });
              }}
              className="w-7 h-7 rounded-xl bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-amber-200 dark:hover:bg-amber-800 hover:text-amber-900 dark:hover:text-amber-100 flex items-center justify-center transition-colors cursor-pointer"
              title={textLang === 'ja' ? 'リストから選ぶ' : 'Choose word manually'}
            >
              <ListFilter size={13} />
            </button>

            <div
              className={`w-7 h-7 rounded-xl flex items-center justify-center opacity-75 group-hover:opacity-100 group-hover:rotate-180 transition-all shrink-0 ${
                isBlue
                  ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300'
                  : 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300'
              }`}
            >
              <RotateCw size={13} />
            </div>
          </div>
        </div>

        {/* Picture on Top (flex-1 min-h-0 so it always fits inside viewport) */}
        <div
          className={`w-full flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-inner my-1 ${
            feelingsLevel === 'LEVEL_1' ? 'p-2' : 'p-1.5'
          }`}
        >
          {hasImage ? (
            <img
              src={imgUrl}
              alt={word.en}
              onError={() => setFailedImages((prev) => ({ ...prev, [imgKey]: true }))}
              className="max-w-full max-h-full w-auto h-auto object-contain"
            />
          ) : (
            <span className={feelingsLevel === 'LEVEL_1' ? 'text-5xl sm:text-6xl' : 'text-3xl sm:text-4xl'}>
              {word.emoji}
            </span>
          )}
        </div>

        {/* Text Underneath */}
        <div className="w-full text-center mt-0.5 min-w-0 shrink-0">
          <div
            className={`font-black text-slate-900 dark:text-white capitalize truncate leading-tight ${
              feelingsLevel === 'LEVEL_1' ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
            }`}
          >
            {word.en}
          </div>
          <div
            className={`text-slate-600 dark:text-slate-300 font-bold truncate mt-0.5 leading-snug ${
              feelingsLevel === 'LEVEL_1' ? 'text-xs sm:text-sm' : 'text-xs'
            }`}
          >
            {word.jaRuby}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col justify-between gap-2.5 sm:gap-3 min-h-0">
      {/* Top Toolbar: Greeting Selector + Challenge Level + Pool Scope */}
      <div className="flex items-center justify-between flex-nowrap gap-2 bg-white dark:bg-slate-900 px-3 py-1.5 sm:py-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto no-scrollbar shrink-0">
        {/* Greeting Variant Pills */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
          {(
            [
              { id: 'morning', en: 'Good morning!', ja: 'おはよう' },
              { id: 'hello', en: 'Hello!', ja: 'こんにちは' },
              { id: 'afternoon', en: 'Good afternoon!', ja: '午後' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              onClick={() => {
                playPop();
                setGreetingVariant(g.id);
              }}
              className={`px-2 sm:px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                greetingVariant === g.id
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {textLang === 'ja' ? g.ja : g.en}
            </button>
          ))}
        </div>

        {/* Equal-Width Challenge Level Selector */}
        <div className="grid grid-cols-3 gap-1.5 flex-1 max-w-xl shrink-0">
          <button
            onClick={() => {
              playPop();
              setFeelingsLevel('LEVEL_1');
            }}
            className={`px-2.5 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer whitespace-nowrap text-center ${
              feelingsLevel === 'LEVEL_1'
                ? 'bg-blue-600 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {t('Lv.1: Single', <>Lv.1：1つ</>)}
          </button>

          <button
            onClick={() => {
              playPop();
              setFeelingsLevel('LEVEL_2');
            }}
            className={`px-2.5 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer whitespace-nowrap text-center ${
              feelingsLevel === 'LEVEL_2'
                ? 'bg-purple-600 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {t('Lv.2: ~ and ~', <>Lv.2：〜 and 〜</>)}
          </button>

          <button
            onClick={() => {
              playPop();
              setFeelingsLevel('LEVEL_3');
            }}
            className={`px-2.5 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer whitespace-nowrap text-center ${
              feelingsLevel === 'LEVEL_3'
                ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-md'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {t('Lv.3: ~, but ~!', <>Lv.3：〜, but 〜！</>)}
          </button>
        </div>

        {/* Core vs All Words Toggle */}
        <button
          onClick={() => {
            playPop();
            setUseCorePoolOnly(!useCorePoolOnly);
          }}
          className={`px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
            useCorePoolOnly
              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
          }`}
          title={
            textLang === 'ja'
              ? '基本の11語と全22語を切り替え'
              : 'Toggle between Core 11 feelings (G3-4) and All 22 feelings'
          }
        >
          {useCorePoolOnly
            ? t('Core (11)', <>きほん (11)</>)
            : t('All Words (22)', <>すべて (22)</>)}
        </button>
      </div>

      {/* Dialogue Cards: Speaker A vs Speaker B */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 flex-1 items-stretch min-h-0">
        {/* Speaker A Box (Teacher / Leader) */}
        <div className="bg-white dark:bg-slate-900 border-3 border-blue-400 dark:border-blue-500/80 rounded-3xl p-3 sm:p-4 shadow-lg flex flex-col gap-2 sm:gap-2.5 min-h-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-2xl shrink-0">{activeTeacherProfile.avatar || '👨‍🏫'}</span>
              <span className="text-sm font-black text-blue-700 dark:text-blue-400 uppercase tracking-wide truncate">
                {t(
                  `Speaker A (${activeTeacherProfile.name})`,
                  <>
                    スピーカー A（{activeTeacherProfile.jaName || <><ruby>先生<rt>せんせい</rt></ruby></>}）
                  </>
                )}
              </span>
            </div>
            <button
              onClick={() => onSpeakSpeaker('A')}
              className="px-3 py-1 rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900 font-black text-xs flex items-center gap-1 transition-all cursor-pointer shrink-0"
              title="Listen to Speaker A"
            >
              <Volume2 size={14} />
              <span>{t('Listen', <>きく</>)}</span>
            </button>
          </div>

          {/* Speech Bubble (Turn 1 & Turn 3) */}
          <div className="bg-blue-50 dark:bg-slate-800/90 border border-blue-200 dark:border-blue-700/60 rounded-2xl py-2 px-3 sm:px-4 text-center shadow-inner shrink-0">
            <div className="flex flex-col gap-1.5 font-sans">
              {/* Turn 1 */}
              <div
                className={`text-sm sm:text-base font-black flex items-center justify-center gap-1.5 rounded-xl px-2 py-0.5 transition-all ${
                  activeDialogueTurn === 1
                    ? 'bg-blue-600 text-white shadow-sm scale-[1.01]'
                    : 'text-blue-700 dark:text-blue-300'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                    activeDialogueTurn === 1
                      ? 'bg-white text-blue-700'
                      : 'bg-blue-200 dark:bg-blue-900 text-blue-800 dark:text-blue-200'
                  }`}
                >
                  1
                </span>
                <span>&ldquo;{greetingEn}&rdquo;</span>
              </div>

              {/* Turn 3 */}
              <div
                className={`text-base sm:text-lg lg:text-xl font-black leading-snug flex items-center justify-center rounded-xl px-2 py-0.5 transition-all ${
                  activeDialogueTurn === 3
                    ? 'bg-blue-600 text-white shadow-sm scale-[1.01]'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-xs font-black inline-flex items-center justify-center mr-1.5 shrink-0 ${
                    activeDialogueTurn === 3
                      ? 'bg-white text-blue-700'
                      : 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                  }`}
                >
                  3
                </span>
                {isMatchingFeelings && feelingsLevel === 'LEVEL_1' ? (
                  <span>
                    &ldquo;Me too! I&apos;m{' '}
                    <span
                      className={`underline decoration-2 underline-offset-4 ${
                        activeDialogueTurn === 3 ? 'text-amber-200 decoration-amber-200' : 'text-blue-600 dark:text-blue-400 decoration-blue-400'
                      }`}
                    >
                      {speakerAWords[0]?.en}
                    </span>
                    , too!&rdquo;
                  </span>
                ) : (
                  <span>
                    &ldquo;I&apos;m{' '}
                    {feelingsLevel === 'LEVEL_1' && speakerAWords[0] && (
                      <>
                        <span
                          className={`underline decoration-2 underline-offset-4 ${
                            activeDialogueTurn === 3 ? 'text-amber-200 decoration-amber-200' : 'text-blue-600 dark:text-blue-400 decoration-blue-400'
                          }`}
                        >
                          {speakerAWords[0].en}
                        </span>
                        !&rdquo;
                      </>
                    )}
                    {feelingsLevel === 'LEVEL_2' && speakerAWords.length >= 2 && (
                      <>
                        <span
                          className={`underline decoration-2 underline-offset-4 ${
                            activeDialogueTurn === 3 ? 'text-amber-200 decoration-amber-200' : 'text-blue-600 dark:text-blue-400 decoration-blue-400'
                          }`}
                        >
                          {speakerAWords[0].en}
                        </span>{' '}
                        <span className={activeDialogueTurn === 3 ? 'text-amber-200 font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
                          and
                        </span>{' '}
                        <span
                          className={`underline decoration-2 underline-offset-4 ${
                            activeDialogueTurn === 3 ? 'text-amber-200 decoration-amber-200' : 'text-blue-600 dark:text-blue-400 decoration-blue-400'
                          }`}
                        >
                          {speakerAWords[1].en}
                        </span>
                        !&rdquo;
                      </>
                    )}
                    {feelingsLevel === 'LEVEL_3' && speakerAWords.length >= 2 && (
                      <>
                        <span
                          className={`underline decoration-2 underline-offset-4 ${
                            activeDialogueTurn === 3 ? 'text-amber-200 decoration-amber-200' : 'text-blue-600 dark:text-blue-400 decoration-blue-400'
                          }`}
                        >
                          {speakerAWords[0].en}
                        </span>
                        <span className={activeDialogueTurn === 3 ? 'text-amber-200 font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
                          , but
                        </span>{' '}
                        <span
                          className={`underline decoration-2 underline-offset-4 ${
                            activeDialogueTurn === 3 ? 'text-amber-200 decoration-amber-200' : 'text-blue-600 dark:text-blue-400 decoration-blue-400'
                          }`}
                        >
                          {speakerAWords[1].en}
                        </span>
                        !&rdquo;
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>

            {textLang === 'ja' && speakerAWords.length > 0 && (
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1 border-t border-blue-200/60 dark:border-blue-800/60 pt-1">
                {isMatchingFeelings && feelingsLevel === 'LEVEL_1' ? (
                  <span>
                    ① {greetingJa} ➔ ③ <ruby>私<rt>わたし</rt></ruby>も！「{speakerAWords[0]?.jaRuby}」です！
                  </span>
                ) : (
                  <span>
                    ① {greetingJa} ➔ ③ <ruby>私<rt>わたし</rt></ruby>は「
                    {speakerAWords.map((w, idx) => (
                      <React.Fragment key={`${w.id}-${idx}`}>
                        {w.jaRuby}
                        {idx === 0 && speakerAWords.length > 1 && (feelingsLevel === 'LEVEL_3' ? 'だけど' : '、そして')}
                      </React.Fragment>
                    ))}
                    」です！
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Illustrated Word Cards */}
          <div
            className={`flex-1 flex min-h-0 ${
              feelingsLevel === 'LEVEL_1' ? 'items-stretch justify-center' : 'grid grid-cols-2 gap-2 sm:gap-2.5 items-stretch'
            }`}
          >
            {speakerAWords.map((word, idx) => renderCardSlot('A', word, idx))}
          </div>
        </div>

        {/* Speaker B Box (Student / Class) */}
        <div className="bg-white dark:bg-slate-900 border-3 border-emerald-400 dark:border-emerald-500/80 rounded-3xl p-3 sm:p-4 shadow-lg flex flex-col gap-2 sm:gap-2.5 min-h-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-2xl shrink-0">🎒</span>
              <span className="text-sm font-black text-emerald-700 dark:text-emerald-400 uppercase tracking-wide truncate">
                {t(
                  'Speaker B (Student / Class)',
                  <>
                    スピーカー B（<ruby>児童<rt>じどう</rt></ruby>・<ruby>回答者<rt>かいとうしゃ</rt></ruby>）
                  </>
                )}
              </span>
            </div>
            <button
              onClick={() => onSpeakSpeaker('B')}
              className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900 font-black text-xs flex items-center gap-1 transition-all cursor-pointer shrink-0"
              title="Listen to Speaker B"
            >
              <Volume2 size={14} />
              <span>{t('Listen', <>きく</>)}</span>
            </button>
          </div>

          {/* Speech Bubble (Turn 2) */}
          <div
            className={`border rounded-2xl py-2 px-3 sm:px-4 text-center shadow-inner transition-all shrink-0 ${
              activeDialogueTurn === 2
                ? 'bg-emerald-600 border-emerald-500 text-white shadow-md scale-[1.01]'
                : 'bg-emerald-50 dark:bg-slate-800/90 border-emerald-200 dark:border-emerald-700/60'
            }`}
          >
            <div className="flex flex-col gap-1 font-sans">
              <div
                className={`text-base sm:text-lg lg:text-xl font-black leading-snug flex items-center justify-center ${
                  activeDialogueTurn === 2 ? 'text-white' : 'text-slate-900 dark:text-white'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-xs font-black inline-flex items-center justify-center mr-1.5 shrink-0 ${
                    activeDialogueTurn === 2
                      ? 'bg-white text-emerald-700'
                      : 'bg-emerald-200 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  2
                </span>
                <span>
                  &ldquo;I&apos;m{' '}
                  {feelingsLevel === 'LEVEL_1' && speakerBWords[0] && (
                    <>
                      <span
                        className={`underline decoration-2 underline-offset-4 ${
                          activeDialogueTurn === 2
                            ? 'text-amber-200 decoration-amber-200'
                            : 'text-emerald-600 dark:text-emerald-400 decoration-emerald-400'
                        }`}
                      >
                        {speakerBWords[0].en}
                      </span>
                      .&rdquo;
                    </>
                  )}
                  {feelingsLevel === 'LEVEL_2' && speakerBWords.length >= 2 && (
                    <>
                      <span
                        className={`underline decoration-2 underline-offset-4 ${
                          activeDialogueTurn === 2
                            ? 'text-amber-200 decoration-amber-200'
                            : 'text-emerald-600 dark:text-emerald-400 decoration-emerald-400'
                        }`}
                      >
                        {speakerBWords[0].en}
                      </span>{' '}
                      <span className={activeDialogueTurn === 2 ? 'text-amber-200 font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
                        and
                      </span>{' '}
                      <span
                        className={`underline decoration-2 underline-offset-4 ${
                          activeDialogueTurn === 2
                            ? 'text-amber-200 decoration-amber-200'
                            : 'text-emerald-600 dark:text-emerald-400 decoration-emerald-400'
                        }`}
                      >
                        {speakerBWords[1].en}
                      </span>
                      .&rdquo;
                    </>
                  )}
                  {feelingsLevel === 'LEVEL_3' && speakerBWords.length >= 2 && (
                    <>
                      <span
                        className={`underline decoration-2 underline-offset-4 ${
                          activeDialogueTurn === 2
                            ? 'text-amber-200 decoration-amber-200'
                            : 'text-emerald-600 dark:text-emerald-400 decoration-emerald-400'
                        }`}
                      >
                        {speakerBWords[0].en}
                      </span>
                      <span className={activeDialogueTurn === 2 ? 'text-amber-200 font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
                        , but
                      </span>{' '}
                      <span
                        className={`underline decoration-2 underline-offset-4 ${
                          activeDialogueTurn === 2
                            ? 'text-amber-200 decoration-amber-200'
                            : 'text-emerald-600 dark:text-emerald-400 decoration-emerald-400'
                        }`}
                      >
                        {speakerBWords[1].en}
                      </span>
                      .&rdquo;
                    </>
                  )}
                </span>
              </div>

              <div
                className={`text-sm sm:text-base font-black ${
                  activeDialogueTurn === 2 ? 'text-emerald-100' : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                &ldquo;Thank you. And you?&rdquo;
              </div>
            </div>

            {textLang === 'ja' && speakerBWords.length > 0 && (
              <div
                className={`text-xs font-bold mt-1 border-t pt-1 ${
                  activeDialogueTurn === 2
                    ? 'text-emerald-100 border-emerald-400/50'
                    : 'text-slate-600 dark:text-slate-300 border-emerald-200/60 dark:border-emerald-800/60'
                }`}
              >
                <span>
                  ② <ruby>私<rt>わたし</rt></ruby>は「
                </span>
                {speakerBWords.map((w, idx) => (
                  <React.Fragment key={`${w.id}-${idx}`}>
                    {w.jaRuby}
                    {idx === 0 && speakerBWords.length > 1 && (feelingsLevel === 'LEVEL_3' ? 'だけど' : '、そして')}
                  </React.Fragment>
                ))}
                <span>」です。ありがとう。あなたは？</span>
              </div>
            )}
          </div>

          {/* Illustrated Word Cards */}
          <div
            className={`flex-1 flex min-h-0 ${
              feelingsLevel === 'LEVEL_1' ? 'items-stretch justify-center' : 'grid grid-cols-2 gap-2 sm:gap-2.5 items-stretch'
            }`}
          >
            {speakerBWords.map((word, idx) => renderCardSlot('B', word, idx))}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between pt-1 shrink-0 gap-2 flex-nowrap">
        <div className="flex items-center gap-2 flex-nowrap">
          <button
            onClick={onRollFeelings}
            className="px-4 sm:px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 text-white font-black text-sm sm:text-base shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <span>🎲</span>
            <span>{t('Roll New (Space)', <>きもちを回す (Space)</>)}</span>
          </button>

          <button
            onClick={onTriggerMeTooMatch}
            className="px-3.5 py-2.5 rounded-2xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-900 border border-indigo-200 dark:border-indigo-800 font-black text-xs sm:text-sm transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title={
              textLang === 'ja'
                ? '同じきもちにして「Me too!」を練習'
                : 'Match Speaker A & B to practice "Me too!"'
            }
          >
            <Handshake size={16} />
            <span>{t('"Me too!" Match', <>「Me too!」練習</>)}</span>
          </button>

          {isPlayingDialogue ? (
            <button
              onClick={onStopDialogue}
              className="px-4 py-2.5 rounded-2xl bg-rose-600 text-white hover:bg-rose-500 font-black text-sm transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-md"
            >
              <Square size={14} fill="currentColor" />
              <span>{t('Stop', <>停止</>)}</span>
            </button>
          ) : (
            <button
              onClick={onSpeakFullDialogue}
              className="px-4 py-2.5 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-sm transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Speech size={16} />
              <span>{t('Play Full Dialogue', <>会話全体を再生</>)}</span>
            </button>
          )}
        </div>

        <button
          onClick={onNextTab}
          className="px-5 py-2.5 rounded-2xl bg-emerald-600 text-white font-black text-sm sm:text-base shadow-md hover:bg-emerald-500 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{t('Next: Calendar ➔', <>次へ：日付 ➔</>)}</span>
        </button>
      </div>

      {/* Manual Feeling Picker Modal */}
      {pickerTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setPickerTarget(null)}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-slate-900 border-2 border-amber-400 rounded-3xl p-4 sm:p-5 shadow-2xl max-h-[82dvh] flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                {t(
                  `Choose Feeling for Speaker ${pickerTarget.speaker} (#${pickerTarget.index + 1})`,
                  <>
                    スピーカー {pickerTarget.speaker}（#{pickerTarget.index + 1}）のきもちを<ruby>選<rt>えら</rt></ruby>ぶ
                  </>
                )}
              </h3>
              <button
                onClick={() => setPickerTarget(null)}
                className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-xs hover:bg-rose-500 hover:text-white cursor-pointer"
              >
                {t('Close', <>閉じる</>)}
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 overflow-y-auto pr-1">
              {feelingsPool.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    onPickWordForSlot(pickerTarget.speaker, pickerTarget.index, item);
                    setPickerTarget(null);
                  }}
                  className={`p-2 rounded-2xl border-2 flex flex-col items-center gap-1 text-center transition-all cursor-pointer hover:scale-105 ${
                    item.polarity === 'positive'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 hover:border-emerald-400'
                      : 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/70 hover:border-sky-400'
                  }`}
                >
                  <span className="text-2xl">{item.emoji}</span>
                  <span className="text-xs font-black text-slate-900 dark:text-white capitalize leading-tight">
                    {item.en}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-tight">
                    {item.jaRuby}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
