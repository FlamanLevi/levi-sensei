/**
 * Registry mapping Town Navigator ActiveModel IDs to lightweight transparent
 * isometric diorama WebP illustrations in `/media/town_buildings/`.
 */

const AVAILABLE_BUILDING_SPRITES: ReadonlySet<string> = new Set([
  'AMUSEMENT_PARK',
  'APARTMENT',
  'AQUARIUM',
  'BOOKSTORE',
  'BUS_STOP',
  'CASTLE',
  'CITY_HALL',
  'CONVENIENCE_STORE',
  'CRAM_SCHOOL',
  'DEPARTMENT_STORE',
  'FIRE_STATION',
  'FLOWER_SHOP',
  'GARDEN',
  'GYM',
  'HOSPITAL',
  'HOUSE',
  'JUNIOR_HIGH_SCHOOL',
  'LIBRARY',
  'MUSEUM',
  'PARK',
  'POLICE_BOX',
  'POLICE_STATION',
  'POST_OFFICE',
  'RESTAURANT',
  'SCHOOL',
  'SHRINE',
  'STADIUM',
  'STATION',
  'SUPERMARKET',
  'SWIMMING_POOL',
  'TEMPLE',
  'ZOO',
]);

export function getBuildingSpriteUrl(buildingId?: string | null): string | undefined {
  if (!buildingId) return undefined;
  const key = buildingId.toUpperCase();
  if (!AVAILABLE_BUILDING_SPRITES.has(key)) return undefined;
  return `/media/town_buildings/${key}.webp`;
}
