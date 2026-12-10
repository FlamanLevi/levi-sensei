import React, { useState, useMemo } from 'react';
import { VocabularyItem, GradeLevel } from '@data/types';
import { resolveCardImage, shuffleArray } from '@/utils/cardUtils';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { Printer, X, ExternalLink, ChevronLeft, ChevronRight, Sun, Moon } from 'lucide-react';

interface BingoPrintModalProps {
  words: VocabularyItem[];
  grade?: GradeLevel;
  unitName?: string;
  onClose: () => void;
}

export const BingoPrintModal: React.FC<BingoPrintModalProps> = ({
  words,
  grade,
  unitName,
  onClose,
}) => {
  const { t } = useLanguage();
  const { theme, toggleTheme } = useClassroom();
  const [cardCount, setCardCount] = useState<number>(40);
  const [includeFreeCenter, setIncludeFreeCenter] = useState<boolean>(true);
  const [displayMode, setDisplayMode] = useState<'picture_word' | 'picture_only'>('picture_word');
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(0);

  // Filter only words that actually have valid illustration assets!
  const wordsWithImages = useMemo(() => {
    return words.filter((w) => {
      const img = resolveCardImage(w, 'picture_only', grade);
      return Boolean(img && img.trim() !== '');
    });
  }, [words, grade]);

  // Generate unique randomized cards
  const generatedCards = useMemo(() => {
    if (wordsWithImages.length < 4) return [];

    const neededItemsPerCard = includeFreeCenter ? 8 : 9;
    const cards: VocabularyItem[][] = [];

    for (let i = 0; i < cardCount; i++) {
      const shuffled = shuffleArray(wordsWithImages);
      const selected: VocabularyItem[] = [];
      let poolIdx = 0;
      while (selected.length < neededItemsPerCard) {
        selected.push(shuffled[poolIdx % shuffled.length]);
        poolIdx++;
      }
      cards.push(selected);
    }
    return cards;
  }, [wordsWithImages, cardCount, includeFreeCenter]);

  const totalPages = Math.ceil(generatedCards.length / 2);

  // Construct self-contained standalone printable HTML
  const buildPrintHTML = () => {
    let pagesHTML = '';

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      const card1 = generatedCards[pageIdx * 2];
      const card2 = generatedCards[pageIdx * 2 + 1];

      const renderCard = (card: VocabularyItem[] | undefined, cardNum: number) => {
        if (!card) return '<div class="card card-empty" aria-hidden="true"></div>';
        let cellsHTML = '';

        for (let gridIdx = 0; gridIdx < 9; gridIdx++) {
          const isCenter = includeFreeCenter && gridIdx === 4;
          const wordIdx = includeFreeCenter
            ? (gridIdx > 4 ? gridIdx - 1 : gridIdx)
            : gridIdx;
          const item = card[wordIdx];

          if (isCenter) {
            cellsHTML += `
              <div class="cell free">
                <span class="star">⭐</span>
                <span class="free-text">FREE</span>
              </div>
            `;
          } else if (item) {
            const imgUrl = resolveCardImage(
              item,
              'picture_only',
              grade
            ) || '';

            const imgTag = imgUrl
              ? `<img src="${imgUrl}" alt="${item.english}" />`
              : `<div class="no-img">🖼️</div>`;

            const labelTag = displayMode !== 'picture_only'
              ? `<div class="label">${item.english}</div>`
              : '';

            cellsHTML += `
              <div class="cell">
                <div class="img-wrapper">${imgTag}</div>
                ${labelTag}
              </div>
            `;
          } else {
            cellsHTML += `<div class="cell"></div>`;
          }
        }

        return `
          <div class="card">
            <div class="card-header">
              <span class="title">★ LEVI-SENSEI ENGLISH BINGO ★</span>
              <span class="meta">Card #${cardNum} &nbsp;|&nbsp; Name: _______________</span>
            </div>
            <div class="grid">${cellsHTML}</div>
          </div>
        `;
      };

      const card1HTML = renderCard(card1, pageIdx * 2 + 1);
      const card2HTML = renderCard(card2, pageIdx * 2 + 2);

      pagesHTML += `
        <div class="page">
          ${card1HTML}
          <div class="cut-guide" aria-hidden="true">
            <div class="cut-line"></div>
          </div>
          ${card2HTML}
        </div>
      `;
    }

    return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <base href="${window.location.origin}/" />
  <title>Levi-Sensei Bingo Cards (${cardCount} Sheets)</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 10mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: 'UD Digi Kyokasho NP-R', 'UD Digi Kyokasho NK-R', 'BIZ UDPGothic', 'Zen Maru Gothic', -apple-system, BlinkMacSystemFont, sans-serif;
    }
    .page {
      width: 100%;
      height: 268mm;
      max-height: 268mm;
      display: flex;
      flex-direction: column;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: hidden;
    }
    .page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    @media screen {
      body {
        background: #e2e8f0;
        padding: 16px;
      }
      .page {
        width: 210mm;
        max-width: 100%;
        height: 297mm;
        max-height: 297mm;
        margin: 0 auto 20px;
        padding: 12mm 10mm;
        background: #ffffff;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
        border-radius: 4px;
      }
      .page:last-child {
        margin-bottom: 0;
      }
    }
    .card {
      flex: 1 1 0;
      min-height: 0;
      border: 3px solid #000000;
      border-radius: 12px;
      padding: 6px 9px;
      display: flex;
      flex-direction: column;
      background: #ffffff;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .card.card-empty {
      border-color: transparent;
      background: transparent;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
      border-bottom: 2px solid #000000;
      padding-bottom: 4px;
      margin-bottom: 5px;
    }
    .card-header .title {
      font-size: 12.5px;
      font-weight: 900;
      letter-spacing: 0.3px;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .card-header .meta {
      font-size: 11.5px;
      font-weight: 700;
      flex-shrink: 0;
      white-space: nowrap;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-template-rows: repeat(3, minmax(0, 1fr));
      gap: 5px;
      flex: 1 1 0;
      min-height: 0;
    }
    .cell {
      border: 2px solid #000000;
      border-radius: 8px;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 3px;
      min-height: 0;
      min-width: 0;
      overflow: hidden;
      text-align: center;
    }
    .cell.free {
      background: #fef3c7;
    }
    .cell .star {
      font-size: 26px;
      line-height: 1;
    }
    .cell .free-text {
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 1px;
      margin-top: 2px;
    }
    .cell .img-wrapper {
      flex: 1 1 0;
      width: 100%;
      min-height: 0;
      min-width: 0;
      position: relative;
      overflow: hidden;
    }
    .cell img {
      position: absolute;
      inset: 2px;
      width: calc(100% - 4px);
      height: calc(100% - 4px);
      object-fit: contain;
      object-position: center;
      display: block;
    }
    .cell .label {
      flex-shrink: 0;
      font-size: 11px;
      font-weight: 900;
      color: #000000;
      line-height: 1.15;
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 96%;
    }
    .cut-guide {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 3.5mm 0;
    }
    .cut-line {
      width: 100%;
      border-top: 1.5px dashed #6b7280;
    }
  </style>
</head>
<body>
  ${pagesHTML}
</body>
</html>`;
  };

  // 1. Bulletproof Print Trigger via Isolated Hidden Iframe
  const handlePrint = () => {
    const html = buildPrintHTML();

    // Remove any leftover hidden print iframe before creating a new one
    document.querySelectorAll('iframe[data-bingo-print="true"]').forEach((el) => el.remove());

    // Create a hidden iframe
    const iframe = document.createElement('iframe');
    iframe.setAttribute('data-bingo-print', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = win?.document;
    if (!win || !doc) {
      iframe.remove();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const cleanup = () => {
      if (document.body.contains(iframe)) {
        iframe.remove();
      }
    };

    const triggerPrint = () => {
      try {
        win.addEventListener('afterprint', cleanup, { once: true });
        win.focus();
        win.print();
      } catch (err) {
        console.error('Print error:', err);
        cleanup();
      } finally {
        // Fallback cleanup for browsers that do not fire afterprint on iframes
        setTimeout(cleanup, 60000);
      }
    };

    // Wait for all images in the iframe to load & decode (with a safety timeout)
    const imgs = Array.from(doc.querySelectorAll('img'));
    const imagePromises = imgs.map((img) => {
      const waitLoad = img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          });
      return waitLoad.then(() => (typeof img.decode === 'function' ? img.decode().catch(() => {}) : undefined));
    });

    const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, 2500));
    Promise.race([Promise.all(imagePromises), timeoutPromise]).then(() => {
      requestAnimationFrame(() => triggerPrint());
    });
  };

  // 2. Open in New Tab (lets teacher inspect all pages or save manually)
  const handleOpenInNewTab = () => {
    const html = buildPrintHTML();
    const newTab = window.open('', '_blank');
    if (newTab) {
      newTab.document.open();
      newTab.document.write(html);
      newTab.document.close();
    }
  };

  // Preview cards for currently selected preview page
  const previewCard1 = generatedCards[previewPageIdx * 2];
  const previewCard2 = generatedCards[previewPageIdx * 2 + 1];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[95dvh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="p-2.5 rounded-2xl bg-amber-500 text-slate-950 font-black shrink-0">
              <Printer size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-black text-slate-900 dark:text-white truncate">
                {t('Classroom Bingo Card Generator', 'ビンゴカード印刷')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {unitName || t('Current Unit', '選択中単元')} • {words.length} {t('Vocabulary Words', '単語')} • {cardCount} {t(`Unique Cards (${totalPages} A4 Pages)`, `枚のカード (${totalPages}枚のA4用紙)`)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun size={20} className="text-amber-400" /> : <Moon size={20} className="text-indigo-400" />}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Options Toolbar */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-100 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-nowrap items-center justify-between gap-2 text-xs overflow-x-auto no-scrollbar shrink-0">
          {/* Card Count */}
          <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <span className="font-bold text-slate-600 dark:text-slate-300">{t('Sheets:', '印刷枚数:')}</span>
            <div className="flex bg-white dark:bg-slate-800 rounded-xl p-0.5 border border-slate-300 dark:border-slate-700">
              {[10, 20, 35, 40].map((num) => (
                <button
                  key={num}
                  onClick={() => {
                    setCardCount(num);
                    setPreviewPageIdx(0);
                  }}
                  className={`px-2.5 py-1 font-black rounded-lg transition whitespace-nowrap cursor-pointer ${
                    cardCount === num
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {num}{t(' sheets', '枚')}
                </button>
              ))}
            </div>
          </div>

          {/* Mode */}
          <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <span className="font-bold text-slate-600 dark:text-slate-300">{t('Mode:', '表示形式:')}</span>
            <div className="flex bg-white dark:bg-slate-800 rounded-xl p-0.5 border border-slate-300 dark:border-slate-700">
              <button
                onClick={() => setDisplayMode('picture_word')}
                className={`px-2.5 py-1 font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  displayMode === 'picture_word'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t('Picture + English', 'イラスト＋英語')}
              </button>
              <button
                onClick={() => setDisplayMode('picture_only')}
                className={`px-2.5 py-1 font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  displayMode === 'picture_only'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t('Picture Only', 'イラストのみ')}
              </button>
            </div>
          </div>

          {/* Center Free Space */}
          <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-700 dark:text-slate-300 shrink-0 whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeFreeCenter}
              onChange={(e) => setIncludeFreeCenter(e.target.checked)}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400 w-4 h-4"
            />
            {t('Center FREE Star ⭐', '中央をFREE星 ⭐')}
          </label>
        </div>

        {/* Live Preview Area with Page Paging */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-slate-200 dark:bg-slate-950/60">
          <div className="mb-2.5 flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 font-bold">
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span className="truncate">
                {previewCard2
                  ? t(
                      `PREVIEW: A4 Page ${previewPageIdx + 1} of ${totalPages} (Cards #${previewPageIdx * 2 + 1} & #${previewPageIdx * 2 + 2})`,
                      `プレビュー: A4 ${previewPageIdx + 1}/${totalPages}ページ (カード #${previewPageIdx * 2 + 1}・#${previewPageIdx * 2 + 2})`
                    )
                  : t(
                      `PREVIEW: A4 Page ${previewPageIdx + 1} of ${totalPages} (Card #${previewPageIdx * 2 + 1})`,
                      `プレビュー: A4 ${previewPageIdx + 1}/${totalPages}ページ (カード #${previewPageIdx * 2 + 1})`
                    )}
              </span>
            </div>
            {/* Paging controls */}
            <div className="flex items-center gap-1 bg-white dark:bg-slate-800 rounded-xl p-1 border border-slate-300 dark:border-slate-700 shrink-0 flex-nowrap">
              <button
                onClick={() => setPreviewPageIdx((p) => Math.max(0, p - 1))}
                disabled={previewPageIdx === 0}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-2 text-xs font-mono font-bold whitespace-nowrap">
                {previewPageIdx + 1} / {totalPages}
              </span>
              <button
                onClick={() => setPreviewPageIdx((p) => Math.min(totalPages - 1, p + 1))}
                disabled={previewPageIdx >= totalPages - 1}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Interactive Page Preview (Shows 2 cards side-by-side on landscape with dashed fold/cut line) */}
          <div className="w-full max-w-4xl mx-auto bg-white text-slate-900 border-4 border-slate-900 rounded-2xl p-3 sm:p-4 shadow-2xl grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 items-stretch overflow-hidden">
            {/* Card 1 */}
            {previewCard1 && (
              <div className="border-2 border-slate-800 rounded-xl p-2.5 bg-white flex flex-col min-w-0 overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b-2 border-slate-900 pb-1 mb-1.5 shrink-0">
                  <span className="font-black text-[11px] tracking-wide min-w-0 truncate">
                    ★ LEVI-SENSEI ENGLISH BINGO ★
                  </span>
                  <span className="text-[10px] font-bold font-mono shrink-0 whitespace-nowrap">
                    #{previewPageIdx * 2 + 1} | Name: ______
                  </span>
                </div>

                <div className="grid grid-cols-3 grid-rows-3 gap-1.5 aspect-[19/13] w-full min-w-0">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((gridIdx) => {
                    const isCenter = includeFreeCenter && gridIdx === 4;
                    const wordIdx = includeFreeCenter
                      ? (gridIdx > 4 ? gridIdx - 1 : gridIdx)
                      : gridIdx;
                    const item = previewCard1[wordIdx];

                    if (isCenter) {
                      return (
                        <div
                          key={gridIdx}
                          className="border border-slate-900 rounded-lg bg-amber-100 flex flex-col items-center justify-center p-1 text-center font-black min-h-0 min-w-0 overflow-hidden"
                        >
                          <span className="text-xl leading-none">⭐</span>
                          <span className="text-[9px] tracking-wider mt-0.5">FREE</span>
                        </div>
                      );
                    }

                    if (!item) return <div key={gridIdx} className="border border-slate-900 rounded-lg min-h-0 min-w-0" />;

                    const imgUrl = resolveCardImage(
                      item,
                      'picture_only',
                      grade
                    );

                    return (
                      <div
                        key={gridIdx}
                        className="border border-slate-900 rounded-lg bg-white flex flex-col items-center justify-center p-1 text-center min-h-0 min-w-0 overflow-hidden"
                      >
                        <div className="relative flex-1 w-full min-h-0 min-w-0 overflow-hidden">
                          {imgUrl && (
                            <img
                              src={imgUrl}
                              alt={item.english}
                              className="absolute inset-0.5 w-[calc(100%-4px)] h-[calc(100%-4px)] object-contain"
                            />
                          )}
                        </div>
                        {displayMode !== 'picture_only' && (
                          <span className="text-[9px] font-black text-slate-900 truncate w-full mt-0.5 shrink-0 leading-tight">
                            {item.english}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dashed fold/cut divider */}
            <div className="w-full md:w-auto flex md:flex-col items-center justify-center py-1 md:py-0 md:px-0.5 shrink-0" aria-hidden="true">
              <span className="border-t-2 md:border-t-0 md:border-l-2 border-dashed border-slate-300 w-full md:w-0 md:h-full"></span>
            </div>

            {/* Card 2 */}
            {previewCard2 ? (
              <div className="border-2 border-slate-800 rounded-xl p-2.5 bg-white flex flex-col min-w-0 overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b-2 border-slate-900 pb-1 mb-1.5 shrink-0">
                  <span className="font-black text-[11px] tracking-wide min-w-0 truncate">
                    ★ LEVI-SENSEI ENGLISH BINGO ★
                  </span>
                  <span className="text-[10px] font-bold font-mono shrink-0 whitespace-nowrap">
                    #{previewPageIdx * 2 + 2} | Name: ______
                  </span>
                </div>

                <div className="grid grid-cols-3 grid-rows-3 gap-1.5 aspect-[19/13] w-full min-w-0">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((gridIdx) => {
                    const isCenter = includeFreeCenter && gridIdx === 4;
                    const wordIdx = includeFreeCenter
                      ? (gridIdx > 4 ? gridIdx - 1 : gridIdx)
                      : gridIdx;
                    const item = previewCard2[wordIdx];

                    if (isCenter) {
                      return (
                        <div
                          key={gridIdx}
                          className="border border-slate-900 rounded-lg bg-amber-100 flex flex-col items-center justify-center p-1 text-center font-black min-h-0 min-w-0 overflow-hidden"
                        >
                          <span className="text-xl leading-none">⭐</span>
                          <span className="text-[9px] tracking-wider mt-0.5">FREE</span>
                        </div>
                      );
                    }

                    if (!item) return <div key={gridIdx} className="border border-slate-900 rounded-lg min-h-0 min-w-0" />;

                    const imgUrl = resolveCardImage(
                      item,
                      'picture_only',
                      grade
                    );

                    return (
                      <div
                        key={gridIdx}
                        className="border border-slate-900 rounded-lg bg-white flex flex-col items-center justify-center p-1 text-center min-h-0 min-w-0 overflow-hidden"
                      >
                        <div className="relative flex-1 w-full min-h-0 min-w-0 overflow-hidden">
                          {imgUrl && (
                            <img
                              src={imgUrl}
                              alt={item.english}
                              className="absolute inset-0.5 w-[calc(100%-4px)] h-[calc(100%-4px)] object-contain"
                            />
                          )}
                        </div>
                        {displayMode !== 'picture_only' && (
                          <span className="text-[9px] font-black text-slate-900 truncate w-full mt-0.5 shrink-0 leading-tight">
                            {item.english}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="border-2 border-dashed border-slate-200 rounded-xl p-3 flex items-center justify-center text-xs font-bold text-slate-400 min-w-0">
                {t('Blank half-sheet', '余白')}
              </div>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-nowrap items-center justify-between gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto no-scrollbar shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleOpenInNewTab}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition whitespace-nowrap cursor-pointer"
              title={t('Open full document in a new tab', '全ページを別ウィンドウで開く')}
            >
              <ExternalLink size={14} />
              {t('Open in New Tab', '別タブで開く')}
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-nowrap">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap cursor-pointer"
            >
              {t('Close', '閉じる')}
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm shadow-lg hover:shadow-xl transition transform active:scale-95 whitespace-nowrap cursor-pointer"
            >
              <Printer size={18} />
              {t(`Print ${cardCount} Cards (${totalPages} A4 Pages)`, `${cardCount}枚のカードを印刷 (${totalPages}ページ)`)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
