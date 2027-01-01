import React, { useState } from 'react';
import type { ActiveModel } from '../buildingCatalog';
import { getBuildingSpriteUrl } from '../buildingSprites';

const MODEL_FALLBACK_EMOJI: Record<ActiveModel, string> = {
  HOUSE: '🏠',
  EMPTY_LOT: '🌳',
  APARTMENT: '🏢',
  BUS_STOP: '🚌',
  POST_OFFICE: '📮',
  CONVENIENCE_STORE: '🏪',
  POLICE_BOX: '👮',
  BOOKSTORE: '📚',
  FLOWER_SHOP: '💐',
  RESTAURANT: '🍽️',
  SCHOOL: '🏫',
  JUNIOR_HIGH_SCHOOL: '🎓',
  DEPARTMENT_STORE: '🛍️',
  SWIMMING_POOL: '🏊',
  FIRE_STATION: '🚒',
  POLICE_STATION: '🚓',
  HOSPITAL: '🏥',
  CITY_HALL: '🏛️',
  STATION: '🚆',
  LIBRARY: '📖',
  SUPERMARKET: '🛒',
  GYM: '🏀',
  MUSEUM: '🦕',
  TEMPLE: '🛕',
  SHRINE: '⛩️',
  PARK: '🛝',
  GARDEN: '🎋',
  STADIUM: '⚽',
  ZOO: '🦁',
  AQUARIUM: '🐬',
  CASTLE: '🏯',
  AMUSEMENT_PARK: '🎡',
};

interface BuildingThumbProps {
  modelId: ActiveModel;
  alt?: string;
  className?: string;
}

/**
 * Displays the isometric building WebP sprite when available, falling back cleanly to a
 * crisp emoji badge if media assets are unavailable (e.g., offline or minimal dev clones).
 */
export const BuildingThumb: React.FC<BuildingThumbProps> = ({
  modelId,
  alt,
  className = 'w-12 h-12',
}) => {
  const src = getBuildingSpriteUrl(modelId);
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-700 flex items-center justify-center text-2xl shadow-inner shrink-0`}
        aria-label={alt ?? modelId}
      >
        <span role="img" aria-hidden="true">
          {MODEL_FALLBACK_EMOJI[modelId] ?? '🏘️'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt ?? modelId}
      onError={() => setFailed(true)}
      className={`${className} object-contain drop-shadow shrink-0`}
    />
  );
};
