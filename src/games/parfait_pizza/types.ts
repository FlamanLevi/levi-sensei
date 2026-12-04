import type {
  BurgerConfig,
  DishAllowMode,
  DishType,
  IceCreamFlavorId,
  ScriptStyle,
  ToppingId,
} from './orderRules';

export interface ParfaitPizzaOrder {
  playerId: string;
  nickname: string;
  attendanceNumber?: number;
  avatar?: string;
  dish: DishType;
  toppings: ToppingId[];
  /** Student's chosen 1-3 parfait ice cream scoop flavors (defaults to ['vanilla'] if omitted). */
  iceCreamFlavors?: IceCreamFlavorId[];
  /** Student's custom burger meal configuration (protein, patties, extras, veggies, sauces, side, drink). */
  burgerConfig?: BurgerConfig;
  submittedAt: number;
  updatedAt: number;
}

export interface ParfaitPizzaRoomState {
  dishAllowMode: DishAllowMode;
  scriptStyle: ScriptStyle;
  kitchenLocked: boolean;
  spotlightPlayerId: string | null;
  presentedIds: Record<string, boolean>;
  highlightedToppingId: ToppingId | null;
  studentSpeechEnabled: boolean;
  updatedAt: number;
}

export const DEFAULT_PARFAIT_PIZZA_STATE: ParfaitPizzaRoomState = {
  dishAllowMode: 'both',
  scriptStyle: 'intro',
  kitchenLocked: false,
  spotlightPlayerId: null,
  presentedIds: {},
  highlightedToppingId: null,
  studentSpeechEnabled: false,
  updatedAt: 0,
};
