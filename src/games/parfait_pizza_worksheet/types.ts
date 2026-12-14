export type WorksheetDishSide = 'parfait' | 'pizza';

export type WorksheetSideMode = 'both' | 'parfait' | 'pizza';

export type PrintInkTheme = 'color' | 'bw';

export type JapaneseNotation = 'hiragana' | 'ruby';

export type QuantityInputStyle = 'circle' | 'blank';

export type PresentationScriptMode = 'both' | 'shop_worker' | 'customer' | 'off';

export interface WorksheetIngredientItem {
  id: string;
  dish: WorksheetDishSide;
  /** Primary line printed under the illustration (e.g. "melon(s)", "peach", "cabbage"). */
  labelLine1: string;
  /** Optional second line in parentheses for irregular plurals (e.g. "(peaches)", "(cherries)", "(strawberries)", "(tomatoes)", "(potatoes)"). */
  labelLine2?: string;
  /** Official Let's Try! 2 Unit 7 full-color illustration path served from /media/images/. */
  imageUrl: string;
  /** Graceful fallback emoji if image is unavailable in a bare local checkout. */
  fallbackEmoji: string;
  /** Accent tint for subtle framing in color mode. */
  accentHex: string;
}

export interface WorksheetIceCreamItem {
  id: string;
  label: string;
  swatch: string;
  accentSwatch: string;
}

export interface ParfaitPizzaWorksheetOptions {
  sideMode: WorksheetSideMode;
  inkTheme: PrintInkTheme;
  japaneseNotation: JapaneseNotation;
  quantityStyle: QuantityInputStyle;
  presentationScriptMode: PresentationScriptMode;
  includeIceCreamRow: boolean;
  showScriptJaHints: boolean;
  /** Optional pre-filled grade/class label (leave blank for master copier sheets). */
  classHeaderPreset: string;
}

export const DEFAULT_WORKSHEET_OPTIONS: ParfaitPizzaWorksheetOptions = {
  sideMode: 'both',
  inkTheme: 'color',
  japaneseNotation: 'hiragana',
  quantityStyle: 'circle',
  presentationScriptMode: 'customer',
  includeIceCreamRow: true,
  showScriptJaHints: false,
  classHeaderPreset: '',
};
