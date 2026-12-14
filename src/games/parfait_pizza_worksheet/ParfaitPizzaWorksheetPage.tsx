import React, { useState } from 'react';
import {
  WORKSHEET_ICE_CREAM_FLAVORS,
  WORKSHEET_PARFAIT_FRUITS,
  WORKSHEET_PIZZA_TOPPINGS,
} from './catalog';
import type {
  ParfaitPizzaWorksheetOptions,
  WorksheetDishSide,
  WorksheetIngredientItem,
} from './types';

interface ParfaitPizzaWorksheetPageProps {
  dish: WorksheetDishSide;
  options: ParfaitPizzaWorksheetOptions;
  isLastPage: boolean;
}

const MEXT_FONT =
  "'UD Digi Kyokasho NP-R', 'UD Digi Kyokasho NK-R', 'UD Digi Kyokasho N-R', 'BIZ UDPGothic', 'Zen Maru Gothic', sans-serif";

const CIRCLED_STEPS = ['①', '②', '③', '④', '⑤'] as const;

interface IngredientThumbProps {
  item: WorksheetIngredientItem;
  isBw: boolean;
  className: string;
  emojiClassName?: string;
}

const IngredientThumb: React.FC<IngredientThumbProps> = ({
  item,
  isBw,
  className,
  emojiClassName = 'text-2xl',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} flex items-center justify-center rounded-md bg-slate-50 border border-dashed border-slate-300 select-none`}
        aria-label={item.labelLine1}
      >
        <span className={`${emojiClassName} leading-none ${isBw ? 'grayscale' : ''}`}>
          {item.fallbackEmoji}
        </span>
      </div>
    );
  }

  return (
    <img
      src={item.imageUrl}
      alt={item.labelLine1}
      onError={() => setFailed(true)}
      className={`${className} object-contain select-none ${isBw ? 'grayscale contrast-110' : ''}`}
      loading="eager"
      decoding="sync"
    />
  );
};

interface QuantitySelectorProps {
  styleMode: 'circle' | 'blank';
  maxCount: number;
  isBw: boolean;
  accentCircleClass: string;
  compact?: boolean;
}

const QuantitySelector: React.FC<QuantitySelectorProps> = ({
  styleMode,
  maxCount,
  isBw,
  accentCircleClass,
  compact = false,
}) => {
  if (styleMode === 'blank') {
    return (
      <div
        className={`flex items-center justify-center gap-1 ${compact ? 'mt-0.5' : 'mt-1'}`}
      >
        <span className="text-[10px] font-bold text-slate-600">×</span>
        <span
          className={`inline-block border-[1.5px] rounded bg-white ${
            isBw ? 'border-slate-800' : 'border-slate-500'
          } ${compact ? 'w-7 h-4' : 'w-8 h-5'}`}
        />
      </div>
    );
  }

  const numbers = Array.from({ length: maxCount }, (_, idx) => idx + 1);
  const tightGap = maxCount >= 4;

  return (
    <div
      className={`flex items-center justify-center ${
        compact ? 'gap-1 mt-0.5' : tightGap ? 'gap-1 mt-1' : 'gap-1.5 mt-1'
      }`}
    >
      {numbers.map((n) => (
        <span
          key={n}
          className={`inline-flex items-center justify-center rounded-full border-[1.5px] font-black leading-none bg-white ${
            compact
              ? 'w-[18px] h-[18px] text-[10px]'
              : tightGap
                ? 'w-[20px] h-[20px] text-[10.5px]'
                : 'w-[21px] h-[21px] text-[11px]'
          } ${isBw ? 'border-slate-800 text-slate-900' : accentCircleClass}`}
        >
          {n}
        </span>
      ))}
    </div>
  );
};

export const ParfaitPizzaWorksheetPage: React.FC<ParfaitPizzaWorksheetPageProps> = ({
  dish,
  options,
  isLastPage,
}) => {
  const isParfait = dish === 'parfait';
  const isBw = options.inkTheme === 'bw';
  const useRuby = options.japaneseNotation === 'ruby';
  const showIceCream = isParfait && options.includeIceCreamRow;
  const items = isParfait ? WORKSHEET_PARFAIT_FRUITS : WORKSHEET_PIZZA_TOPPINGS;

  // Parfait: up to 3 fruits × 3 each = 9 max | Pizza: up to 4 toppings × 4 each = 16 max
  const maxKinds = isParfait ? 3 : 4;
  const maxEach = isParfait ? 3 : 4;
  const maxTotal = maxKinds * maxEach;
  const countChoices = isParfait ? [1, 2, 3] : [1, 2, 3, 4];
  const orderSlots = Array.from({ length: maxKinds }, (_, idx) => idx);

  const showCustomerPres =
    options.presentationScriptMode === 'both' ||
    options.presentationScriptMode === 'customer';
  const showShopWorkerPres =
    options.presentationScriptMode === 'both' ||
    options.presentationScriptMode === 'shop_worker';
  const compactOrderSlots = showCustomerPres && (showIceCream || maxKinds >= 4);

  // Color palette per dish side so Front (Parfait) and Back (Pizza) are visually distinct at a glance
  const palette = isBw
    ? {
        headerBg: 'bg-white',
        headerBorder: 'border-slate-900',
        badgeBg: 'bg-slate-900 text-white',
        shopBg: 'bg-white',
        shopBorder: 'border-slate-800',
        shopHeaderBg: 'bg-slate-100 text-slate-950 border-b border-slate-800',
        menuBg: 'bg-white',
        menuBorder: 'border-slate-900',
        menuHeaderBg: 'bg-slate-900 text-white',
        cardBorder: 'border-slate-700',
        circleAccent: 'border-slate-800 text-slate-900',
        customerBg: 'bg-white',
        customerBorder: 'border-slate-800',
        customerHeaderBg: 'bg-slate-100 text-slate-950 border-b border-slate-800',
        stepBadge: 'bg-slate-900 text-white',
        ruleBg: 'bg-slate-50 border-slate-800 text-slate-900',
        iceCreamBg: 'bg-white border-slate-800',
        iceCreamPill: 'border-slate-700 bg-white',
        scriptBoxBg: 'bg-white border-slate-700',
      }
    : isParfait
      ? {
          headerBg: 'bg-rose-50/70',
          headerBorder: 'border-rose-400',
          badgeBg: 'bg-rose-600 text-white',
          shopBg: 'bg-amber-50/40',
          shopBorder: 'border-amber-400',
          shopHeaderBg: 'bg-amber-500 text-white',
          menuBg: 'bg-white',
          menuBorder: 'border-rose-400',
          menuHeaderBg: 'bg-rose-600 text-white',
          cardBorder: 'border-rose-200',
          circleAccent: 'border-rose-400 text-rose-700',
          customerBg: 'bg-sky-50/40',
          customerBorder: 'border-sky-400',
          customerHeaderBg: 'bg-sky-600 text-white',
          stepBadge: 'bg-sky-600 text-white',
          ruleBg: 'bg-amber-50 border-amber-300 text-slate-900',
          iceCreamBg: 'bg-pink-50/60 border-pink-300',
          iceCreamPill: 'border-pink-200 bg-white',
          scriptBoxBg: 'bg-white border-sky-200',
        }
      : {
          headerBg: 'bg-emerald-50/70',
          headerBorder: 'border-emerald-500',
          badgeBg: 'bg-emerald-700 text-white',
          shopBg: 'bg-amber-50/40',
          shopBorder: 'border-amber-400',
          shopHeaderBg: 'bg-amber-600 text-white',
          menuBg: 'bg-white',
          menuBorder: 'border-emerald-500',
          menuHeaderBg: 'bg-emerald-700 text-white',
          cardBorder: 'border-emerald-200',
          circleAccent: 'border-emerald-500 text-emerald-800',
          customerBg: 'bg-orange-50/40',
          customerBorder: 'border-orange-400',
          customerHeaderBg: 'bg-orange-600 text-white',
          stepBadge: 'bg-orange-600 text-white',
          ruleBg: 'bg-amber-50 border-amber-300 text-slate-900',
          iceCreamBg: 'bg-white border-slate-300',
          iceCreamPill: 'border-slate-300 bg-white',
          scriptBoxBg: 'bg-white border-orange-200',
        };

  // Helper labels in Hiragana-only (default) or Kanji + Furigana (ruby)
  const titleNode = isParfait ? (
    useRuby ? (
      <>
        くだもの パフェ<ruby>屋<rt>や</rt></ruby>さん
      </>
    ) : (
      'くだもの パフェ やさん'
    )
  ) : useRuby ? (
    <>
      <ruby>野菜<rt>やさい</rt></ruby> ピザ<ruby>屋<rt>や</rt></ruby>さん
    </>
  ) : (
    'やさい ピザ やさん'
  );

  const myNameLabel = useRuby ? (
    <>
      <ruby>自分<rt>じぶん</rt></ruby>の <ruby>名前<rt>なまえ</rt></ruby>
    </>
  ) : (
    'じぶんの なまえ'
  );

  const partnerNameLabel = useRuby ? (
    <>
      ペア（お<ruby>客<rt>きゃく</rt></ruby>さん）の <ruby>名前<rt>なまえ</rt></ruby>
    </>
  ) : (
    'ペア（おきゃくさん）の なまえ'
  );

  const customerColTitle = useRuby ? (
    <>
      お<ruby>客<rt>きゃく</rt></ruby>さん
    </>
  ) : (
    'おきゃくさん'
  );

  const customerColSub = useRuby ? (
    <>
      まず <ruby>自分<rt>じぶん</rt></ruby>の <ruby>注文<rt>ちゅうもん</rt></ruby>を つくろう！
    </>
  ) : (
    'まず じぶんの ちゅうもんを つくろう！'
  );

  const menuColTitle = useRuby ? (
    <>
      お<ruby>客<rt>きゃく</rt></ruby>さんの <ruby>注文表<rt>ちゅうもんひょう</rt></ruby>
    </>
  ) : (
    'おきゃくさんの ちゅうもんひょう'
  );

  const ruleKindsText = useRuby ? (
    <>
      {maxKinds}
      <ruby>種類<rt>しゅるい</rt></ruby> まで
    </>
  ) : (
    `${maxKinds}しゅるい まで`
  );

  const ruleMaxTotalText = useRuby ? (
    <>
      1つ {maxEach}こ まで（<ruby>全部<rt>ぜんぶ</rt></ruby>で {maxTotal}こ まで）
    </>
  ) : (
    `1つ ${maxEach}こ まで（ぜんぶで ${maxTotal}こ まで）`
  );

  const menuColSub =
    options.quantityStyle === 'circle' ? (
      useRuby ? (
        <>
          ペアで きいた <ruby>数<rt>かず</rt></ruby>に まる（○）をつけよう！（{ruleKindsText}）
        </>
      ) : (
        `ペアで きいた かずに まる（○）をつけよう！（${maxKinds}しゅるい まで）`
      )
    ) : useRuby ? (
      <>
        ペアで きいた <ruby>数<rt>かず</rt></ruby>を かこう！（{ruleKindsText}）
      </>
    ) : (
      `ペアで きいた かずを かこう！（${maxKinds}しゅるい まで）`
    );

  const shopColTitle = useRuby ? (
    <>
      お<ruby>店屋<rt>みせや</rt></ruby>さん
    </>
  ) : (
    'おみせやさん'
  );

  const shopColSub = useRuby ? (
    <>
      ペアで <ruby>注文<rt>ちゅうもん</rt></ruby>を きこう！
    </>
  ) : (
    'ペアで ちゅうもんを きこう！'
  );

  const classLineNode = options.classHeaderPreset.trim() ? (
    <span className="text-[12px] font-black text-slate-900">
      {options.classHeaderPreset.trim()}
      <span className="inline-block w-7 border-b-[1.5px] border-slate-700 mx-1" />
      {useRuby ? <ruby>番<rt>ばん</rt></ruby> : 'ばん'}
    </span>
  ) : (
    <span className="text-[11.5px] font-bold text-slate-800 whitespace-nowrap">
      <span className="inline-block w-6 border-b-[1.5px] border-slate-700 mr-0.5" />
      {useRuby ? <ruby>年<rt>ねん</rt></ruby> : 'ねん'}
      <span className="inline-block w-6 border-b-[1.5px] border-slate-700 ml-1.5 mr-0.5" />
      {useRuby ? <ruby>組<rt>くみ</rt></ruby> : 'くみ'}
      <span className="inline-block w-6 border-b-[1.5px] border-slate-700 ml-1.5 mr-0.5" />
      {useRuby ? <ruby>番<rt>ばん</rt></ruby> : 'ばん'}
    </span>
  );

  return (
    <div
      className="culinary-a4-page landscape bg-white text-slate-900 border-2 border-slate-300 print:border-none shadow-lg print:shadow-none p-[6mm] print:p-0 flex flex-col gap-2 mx-auto box-border overflow-hidden"
      style={{
        fontFamily: MEXT_FONT,
        width: '297mm',
        height: '210mm',
        maxHeight: '210mm',
        pageBreakAfter: isLastPage ? 'auto' : 'always',
        breakAfter: isLastPage ? 'auto' : 'page',
        breakInside: 'avoid',
      }}
    >
      {/* =====================================================================
          TOP HEADER BAR (100% Japanese Administrative Metadata + 2 Name Fields)
          ===================================================================== */}
      <div
        className={`rounded-xl border-2 px-3 py-1.5 shrink-0 flex flex-col gap-1.5 ${palette.headerBg} ${palette.headerBorder}`}
      >
        {/* Row 1: Shop Title + Class/Number */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`px-2.5 py-0.5 rounded-lg text-[15px] font-black tracking-wide inline-flex items-center gap-1.5 shrink-0 ${palette.badgeBg}`}
            >
              <span className={isBw ? 'grayscale' : ''}>{isParfait ? '🍨' : '🍕'}</span>
              <span>{titleNode}</span>
            </span>
            {options.sideMode === 'both' && (
              <span className="text-[11px] font-bold text-slate-700 truncate">
                {isParfait ? 'おもて（1ページめ）' : 'うら（2ページめ）'}
              </span>
            )}
          </div>

          <div className="shrink-0">{classLineNode}</div>
        </div>

        {/* Row 2: My Name (Left) + Partner / Customer's Name (Right) */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-end gap-1.5 bg-white rounded-lg border border-slate-400 px-2.5 py-1">
            <span className="text-[11px] font-black text-slate-800 whitespace-nowrap shrink-0">
              {myNameLabel}：
            </span>
            <span className="flex-1 border-b-[1.5px] border-slate-500 h-4" />
          </div>
          <div className="flex items-end gap-1.5 bg-white rounded-lg border border-slate-400 px-2.5 py-1">
            <span className="text-[11px] font-black text-slate-800 whitespace-nowrap shrink-0">
              {partnerNameLabel}：
            </span>
            <span className="flex-1 border-b-[1.5px] border-slate-500 h-4" />
          </div>
        </div>
      </div>

      {/* =====================================================================
          3-COLUMN MAIN CAFE COUNTER BODY
          Col 1 (31%): ① Customer Order Plan & 1st-Person Presentation Script
          Col 2 (46%): Shared Illustrated Order Menu (Partner's Order Tally)
          Col 3 (23%): ② Shop Worker Dialogue & Rules
          ===================================================================== */}
      <div
        className="flex-1 min-h-0 grid gap-2.5"
        style={{ gridTemplateColumns: '31fr 46fr 23fr' }}
      >
        {/* -----------------------------------------------------------------
            LEFT COLUMN: ① CUSTOMER ORDER PLAN & PRESENTATION SCRIPT
            ----------------------------------------------------------------- */}
        <div
          className={`rounded-xl border-2 flex flex-col min-h-0 overflow-hidden ${palette.customerBg} ${palette.customerBorder}`}
        >
          <div className={`px-2.5 py-1.5 shrink-0 ${palette.customerHeaderBg}`}>
            <div className="text-[14px] font-black leading-tight flex items-center gap-1.5">
              <span>①</span>
              <span>{customerColTitle}</span>
            </div>
            <div className="text-[10px] font-bold opacity-95 mt-0.5">{customerColSub}</div>
          </div>

          <div className="flex-1 min-h-0 p-2 flex flex-col justify-between gap-1.5">
            {/* Optional Ice Cream Plan Box on Parfait side (1-3 scoops: all the same OR mix & match!) */}
            {showIceCream && (
              <div
                className={`rounded-lg border-[1.5px] px-2 py-1 bg-white shrink-0 ${
                  isBw ? 'border-slate-700' : 'border-pink-300'
                }`}
              >
                <div className="flex items-center justify-between text-[9px] font-black text-slate-700 mb-0.5">
                  <span>🍨 アイス（1〜3こ・おなじあじも まぜても OK!）</span>
                </div>
                <div className="text-[11px] font-black text-slate-950 leading-[1.6]">
                  “I want{' '}
                  <span className="inline-block w-[86px] border-b-[1.5px] border-slate-700 align-baseline" />
                  ,{' '}
                  <span className="inline-block w-[86px] border-b-[1.5px] border-slate-700 align-baseline" />
                  ,
                  <br />
                  and{' '}
                  <span className="inline-block w-[96px] border-b-[1.5px] border-slate-700 align-baseline" />{' '}
                  ice cream, please.”
                </div>
              </div>
            )}

            {/* Order Lines: compact when presentation script is active so the script box gets generous writing room */}
            <div
              className={
                showCustomerPres
                  ? 'shrink-0 flex flex-col gap-1'
                  : 'flex-1 min-h-0 flex flex-col justify-between gap-1.5'
              }
            >
              {orderSlots.map((slotIdx) => (
                <div
                  key={slotIdx}
                  className={`${
                    showCustomerPres ? 'shrink-0 py-1 gap-0.5' : 'flex-1 py-1.5 gap-1'
                  } rounded-lg border-[1.5px] px-2 flex flex-col justify-center ${palette.scriptBoxBg}`}
                >
                  <div className="flex items-baseline gap-1">
                    <span className="text-[11.5px] font-black text-slate-800 shrink-0">
                      {CIRCLED_STEPS[slotIdx]}
                    </span>
                    <div className="text-[12px] font-black text-slate-950 leading-tight flex-1">
                      “I want{' '}
                      <span className="inline-block w-[132px] border-b-[1.5px] border-slate-800 align-baseline" />
                      , please.”
                    </div>
                  </div>

                  {/* Quantity Response Line: Circle 1..maxEach OR Write-in Blank */}
                  <div className="flex items-center gap-1 pl-4">
                    <span className="text-[11.5px] font-black text-slate-950">“</span>
                    {options.quantityStyle === 'circle' ? (
                      <span className="inline-flex items-center gap-1.5">
                        {countChoices.map((n) => (
                          <span
                            key={n}
                            className={`inline-flex items-center justify-center rounded-full border-[1.5px] font-black leading-none bg-white ${
                              compactOrderSlots
                                ? 'w-[18px] h-[18px] text-[10px]'
                                : 'w-[20px] h-[20px] text-[10.5px]'
                            } ${
                              isBw
                                ? 'border-slate-900 text-slate-950'
                                : isParfait
                                  ? 'border-sky-500 text-sky-800'
                                  : 'border-orange-500 text-orange-800'
                            }`}
                          >
                            {n}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="inline-block w-14 border-b-[1.5px] border-slate-800 h-4" />
                    )}
                    <span className="text-[11.5px] font-black text-slate-950">, please.”</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Closing Thank You */}
            <div
              className={`shrink-0 rounded-lg border-[1.5px] px-2 py-1 flex items-center justify-between bg-white ${
                isBw
                  ? 'border-slate-800'
                  : isParfait
                    ? 'border-sky-300'
                    : 'border-orange-300'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-4.5 h-4.5 rounded-full text-[10.5px] font-black inline-flex items-center justify-center shrink-0 ${palette.stepBadge}`}
                >
                  {maxKinds + 1}
                </span>
                <span className="text-[12.5px] font-black text-slate-950">“Thank you!”</span>
              </div>
              {options.showScriptJaHints && (
                <span className="text-[9px] font-bold text-slate-600">ありがとう！</span>
              )}
            </div>

            {/* Spacious Customer 1st-Person Presentation Script (expands with flex-1 for comfortable G4 handwriting!) */}
            {showCustomerPres && (
              <div
                className={`flex-1 min-h-0 rounded-lg border-[1.5px] px-2.5 py-2 bg-white flex flex-col justify-between ${
                  isBw
                    ? 'border-slate-800'
                    : isParfait
                      ? 'border-sky-400'
                      : 'border-orange-400'
                }`}
              >
                <div
                  className={`text-[10px] font-black px-2 py-0.5 rounded inline-flex items-center gap-1 self-start shrink-0 ${palette.stepBadge}`}
                >
                  <span>🎤</span>
                  <span>
                    {useRuby ? (
                      <>
                        じぶんの <ruby>発表<rt>はっぴょう</rt></ruby>
                      </>
                    ) : (
                      'じぶんの はっぴょう'
                    )}
                  </span>
                </div>

                <div className="flex-1 min-h-0 flex flex-col justify-evenly text-[12px] font-black text-slate-950 leading-none py-0.5">
                  <div>“This is my {isParfait ? 'parfait' : 'pizza'}.</div>

                  {showIceCream && (
                    <>
                      <div className="flex items-baseline gap-1">
                        <span className="shrink-0">It has</span>
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-baseline gap-1 pl-6">
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">, and</span>
                      </div>
                      <div className="flex items-baseline gap-1 pl-6">
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">ice cream.</span>
                      </div>
                    </>
                  )}

                  {isParfait ? (
                    <>
                      <div className="flex items-center gap-1">
                        <span className="shrink-0">It has</span>
                        <span className="w-[19px] h-[17px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-center gap-1 pl-6">
                        <span className="w-[19px] h-[17px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">, and</span>
                      </div>
                      <div className="flex items-center gap-1 pl-6">
                        <span className="w-[19px] h-[17px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">.</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1">
                        <span className="shrink-0">It has</span>
                        <span className="w-[20px] h-[18px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-4" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-center gap-1 pl-6">
                        <span className="w-[20px] h-[18px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-4" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-center gap-1 pl-6">
                        <span className="w-[20px] h-[18px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-4" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-center gap-1 pl-6">
                        <span className="w-[20px] h-[18px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-4" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="pl-6">tomato sauce, and cheese.</div>
                    </>
                  )}

                  <div>I like my {isParfait ? 'parfait' : 'pizza'}!”</div>
                </div>
              </div>
            )}

            <div
              className={`shrink-0 rounded-lg border px-2 py-0.5 text-[9px] font-bold leading-snug text-center ${
                isBw
                  ? 'bg-slate-50 border-slate-700 text-slate-900'
                  : isParfait
                    ? 'bg-sky-50 border-sky-200 text-slate-800'
                    : 'bg-orange-50 border-orange-200 text-slate-800'
              }`}
            >
              ★ {ruleKindsText}・{ruleMaxTotalText}
            </div>
          </div>
        </div>

        {/* -----------------------------------------------------------------
            CENTER COLUMN: ILLUSTRATED ORDER MENU
            ----------------------------------------------------------------- */}
        <div
          className={`rounded-xl border-2 flex flex-col min-h-0 overflow-hidden ${palette.menuBg} ${palette.menuBorder}`}
        >
          <div className={`px-2.5 py-1.5 shrink-0 flex items-center justify-between gap-2 ${palette.menuHeaderBg}`}>
            <div className="min-w-0">
              <div className="text-[13.5px] font-black leading-tight">{menuColTitle}</div>
              <div className="text-[9.5px] font-bold opacity-95 mt-0.5">{menuColSub}</div>
            </div>
          </div>

          <div className="flex-1 min-h-0 p-2 flex flex-col gap-1.5">
            {/* PARFAIT: 3x3 Fruit Grid — large artwork on top, label tucked right above ①②③ */}
            {isParfait ? (
              <div className="flex-1 min-h-0 grid grid-cols-3 grid-rows-3 gap-1.5">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-lg border-[1.5px] bg-white px-1.5 pt-1 pb-1.5 flex flex-col items-center min-h-0 ${palette.cardBorder}`}
                  >
                    {/* Maximized artwork area */}
                    <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
                      <IngredientThumb
                        item={item}
                        isBw={isBw}
                        className={
                          showIceCream
                            ? 'w-full h-full max-h-[76px] max-w-[118px]'
                            : 'w-full h-full max-h-[104px] max-w-[128px]'
                        }
                        emojiClassName={showIceCream ? 'text-4xl' : 'text-5xl'}
                      />
                    </div>

                    {/* Label + Quantity circles grouped tightly together at bottom */}
                    <div className="shrink-0 w-full flex flex-col items-center pt-0.5">
                      <div className="text-center leading-[1.06]">
                        <div className="text-[11.5px] font-black text-slate-950 tracking-tight">
                          {item.labelLine1}
                        </div>
                        {item.labelLine2 && (
                          <div className="text-[10px] font-bold text-slate-700 tracking-tight">
                            {item.labelLine2}
                          </div>
                        )}
                      </div>

                      <QuantitySelector
                        styleMode={options.quantityStyle}
                        maxCount={maxEach}
                        isBw={isBw}
                        accentCircleClass={palette.circleAccent}
                        compact={showIceCream}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* PIZZA: 2x5 Horizontal Order Cards — large artwork on left, label tucked right above ①②③④ */
              <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-5 gap-1.5">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-lg border-[1.5px] bg-white px-2 py-1 flex items-center gap-2 min-h-0 ${palette.cardBorder}`}
                  >
                    <div className="w-[78px] h-full flex items-center justify-center shrink-0 overflow-hidden">
                      <IngredientThumb
                        item={item}
                        isBw={isBw}
                        className="w-full h-full max-h-[78px]"
                        emojiClassName="text-4xl"
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-end self-stretch pb-1">
                      <div className="leading-[1.08]">
                        <div className="text-[13px] font-black text-slate-950">
                          {item.labelLine1}
                        </div>
                        {item.labelLine2 && (
                          <div className="text-[11px] font-bold text-slate-700">
                            {item.labelLine2}
                          </div>
                        )}
                      </div>
                      <div className="flex justify-start">
                        <QuantitySelector
                          styleMode={options.quantityStyle}
                          maxCount={maxEach}
                          isBw={isBw}
                          accentCircleClass={palette.circleAccent}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* OPTIONAL ICE CREAM FLAVOR ROW (Parfait Side Only — Balanced 2-row pills, zero truncation) */}
            {showIceCream && (
              <div
                className={`rounded-lg border-[1.5px] px-2 py-1 shrink-0 ${palette.iceCreamBg}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9.5px] font-black text-slate-900">
                    🍨 アイス（1〜3こ・おなじあじも まぜても OK！）
                  </span>
                  <span className="text-[8.5px] font-bold text-slate-600">
                    かずをかいても OK
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-[3px]">
                  {WORKSHEET_ICE_CREAM_FLAVORS.map((flavor) => (
                    <div
                      key={flavor.id}
                      className={`rounded-full border px-1 py-0.5 flex items-center gap-[3px] shrink-0 ${palette.iceCreamPill}`}
                    >
                      <span
                        className="w-2 h-2 rounded-full border shrink-0"
                        style={
                          isBw
                            ? { backgroundColor: '#ffffff', borderColor: '#1e293b' }
                            : { backgroundColor: flavor.swatch, borderColor: flavor.accentSwatch }
                        }
                      />
                      <span className="text-[8.5px] font-black text-slate-900 leading-none whitespace-nowrap">
                        {flavor.label}
                      </span>
                      <span
                        className={`w-3.5 h-3.5 rounded-full border shrink-0 bg-white ${
                          isBw ? 'border-slate-800' : 'border-pink-400'
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* -----------------------------------------------------------------
            RIGHT COLUMN: ② SHOP WORKER SCRIPT (+ Optional Spacious 3rd-person Script)
            ----------------------------------------------------------------- */}
        <div
          className={`rounded-xl border-2 flex flex-col min-h-0 overflow-hidden ${palette.shopBg} ${palette.shopBorder}`}
        >
          <div className={`px-2.5 py-1.5 shrink-0 ${palette.shopHeaderBg}`}>
            <div className="text-[14px] font-black leading-tight flex items-center gap-1.5">
              <span>②</span>
              <span>{shopColTitle}</span>
            </div>
            <div className="text-[10px] font-bold opacity-95 mt-0.5">{shopColSub}</div>
          </div>

          <div className="flex-1 min-h-0 p-2 flex flex-col justify-between gap-1.5">
            {/* Dialogue Steps */}
            <div className="shrink-0 flex flex-col gap-1.5">
              {/* Step 1 */}
              <div
                className={`rounded-lg border-[1.5px] px-2 py-1.5 bg-white ${
                  isBw ? 'border-slate-700' : 'border-amber-300'
                }`}
              >
                <div className="flex items-start gap-1.5">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 ${
                      isBw ? 'bg-slate-900 text-white' : 'bg-amber-500 text-white'
                    }`}
                  >
                    1
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-black leading-snug text-slate-950">
                      “Hello!
                      <br />
                      What do you want?”
                    </div>
                    {options.showScriptJaHints && (
                      <div className="text-[9px] font-bold text-slate-600 mt-0.5">
                        こんにちは！なにが ほしいですか？
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Step 2 */}
              <div
                className={`rounded-lg border-[1.5px] px-2 py-1.5 bg-white ${
                  isBw ? 'border-slate-700' : 'border-amber-300'
                }`}
              >
                <div className="flex items-start gap-1.5">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 ${
                      isBw ? 'bg-slate-900 text-white' : 'bg-amber-500 text-white'
                    }`}
                  >
                    2
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-black leading-snug text-slate-950">
                      “How many?”
                    </div>
                    {options.showScriptJaHints && (
                      <div className="text-[9px] font-bold text-slate-600 mt-0.5">
                        いくつ ですか？
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Loop reminder */}
              <div
                className={`rounded-lg border border-dashed px-2 py-1 text-center text-[10px] font-black leading-snug ${
                  isBw
                    ? 'border-slate-700 bg-slate-50 text-slate-900'
                    : 'border-amber-400 bg-amber-100/70 text-amber-950'
                }`}
              >
                <div>
                  ↻ 1 と 2 を くりかえそう！（{ruleKindsText}）
                </div>
                {showIceCream && (
                  <div className="mt-0.5 pt-0.5 border-t border-amber-300/80 text-[9.5px]">
                    🍨 さいしょに アイスも きこう！
                  </div>
                )}
              </div>

              {/* Step 3 */}
              <div
                className={`rounded-lg border-[1.5px] px-2 py-1.5 bg-white ${
                  isBw ? 'border-slate-700' : 'border-amber-300'
                }`}
              >
                <div className="flex items-start gap-1.5">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 ${
                      isBw ? 'bg-slate-900 text-white' : 'bg-amber-500 text-white'
                    }`}
                  >
                    3
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-black leading-snug text-slate-950">
                      “Here you are!”
                    </div>
                    {options.showScriptJaHints && (
                      <div className="text-[9px] font-bold text-slate-600 mt-0.5">
                        どうぞ！
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Spacious Shop Worker 3rd-Person Presentation Script (expands with flex-1 when enabled) */}
            {showShopWorkerPres && (
              <div
                className={`flex-1 min-h-0 rounded-lg border-[1.5px] px-2 py-2 bg-white flex flex-col justify-between ${
                  isBw ? 'border-slate-800' : 'border-amber-400'
                }`}
              >
                <div
                  className={`text-[9.5px] font-black px-1.5 py-0.5 rounded inline-flex items-center gap-1 self-start shrink-0 ${
                    isBw ? 'bg-slate-900 text-white' : 'bg-amber-500 text-white'
                  }`}
                >
                  <span>🎤</span>
                  <span>
                    {useRuby ? (
                      <>
                        お<ruby>店屋<rt>みせや</rt></ruby>さんの <ruby>発表<rt>はっぴょう</rt></ruby>
                      </>
                    ) : (
                      'おみせやさんの はっぴょう'
                    )}
                  </span>
                </div>

                <div className="flex-1 min-h-0 flex flex-col justify-evenly text-[11px] font-black text-slate-950 leading-none py-0.5">
                  <div className="flex items-baseline gap-1">
                    <span className="shrink-0">“This is</span>
                    <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                    <span className="shrink-0">’s</span>
                  </div>
                  <div className="pl-3">{isParfait ? 'parfait.' : 'pizza.'}</div>

                  {showIceCream && (
                    <>
                      <div className="flex items-baseline gap-1">
                        <span className="shrink-0">It has</span>
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-baseline gap-1 pl-3">
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">, and</span>
                      </div>
                      <div className="flex items-baseline gap-1 pl-3">
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">ice cream.</span>
                      </div>
                    </>
                  )}

                  {isParfait ? (
                    <>
                      <div className="flex items-center gap-1">
                        <span className="shrink-0">It has</span>
                        <span className="w-[17px] h-[16px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-center gap-1 pl-3">
                        <span className="w-[17px] h-[16px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">, and</span>
                      </div>
                      <div className="flex items-center gap-1 pl-3">
                        <span className="w-[17px] h-[16px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">.</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1">
                        <span className="shrink-0">It has</span>
                        <span className="w-[17px] h-[16px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-center gap-1 pl-3">
                        <span className="w-[17px] h-[16px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-center gap-1 pl-3">
                        <span className="w-[17px] h-[16px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="flex items-center gap-1 pl-3">
                        <span className="w-[17px] h-[16px] border-[1.5px] border-slate-600 rounded-[3px] shrink-0 bg-white" />
                        <span className="flex-1 border-b-[1.5px] border-slate-700 h-3.5" />
                        <span className="shrink-0">,</span>
                      </div>
                      <div className="pl-3">tomato sauce, and cheese.</div>
                    </>
                  )}

                  <div>Here you are!”</div>
                </div>
              </div>
            )}

            {/* Bottom Rule Reminder Box */}
            <div className={`shrink-0 rounded-lg border-[1.5px] px-2 py-1.5 text-[9.5px] leading-snug ${palette.ruleBg}`}>
              <div className="font-black text-[10.5px] mb-0.5">★ ルール</div>
              <ul className="space-y-0.5 font-bold">
                <li>
                  ・{ruleKindsText}／{ruleMaxTotalText}
                </li>
                <li>
                  ・
                  {options.quantityStyle === 'circle'
                    ? 'まんなかの ひょうに まる（○）をつけよう！'
                    : 'まんなかの ひょうに かずを かこう！'}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
