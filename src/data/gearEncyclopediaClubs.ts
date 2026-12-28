export type {
  ClubBrandId,
  ClubCategoryId,
  ClubProductEntry,
  ClubVisualTheme,
} from './gearCatalogTypes';
export { CLUB_BRAND_LIST, CLUB_CATEGORY_META } from './gearCatalogTypes';

import type { ClubProductEntry } from './gearCatalogTypes';
import { TAYLORMADE_TITLEIST_CLUBS } from './clubs/taylormadeTitleist';
import { CALLAWAY_PING_CLUBS } from './clubs/callawayPing';
import { MIZUNO_SRIXON_COBRA_PUTTER_CLUBS } from './clubs/mizunoSrixonCobraPutters';
import { COMPLETE_ARCHIVE_2020_2026_CLUBS } from './clubs/completeArchive2020_2026';
import { PUTTERS_EXPANDED_CLUBS } from './clubs/puttersExpanded';
import { CATALOG_EXPANSION_2026_CLUBS } from './clubs/catalogExpansion2026';
import { SCOTTY_CIRCLET_AND_PHANTOM_2026_CLUBS } from './clubs/scottyCircleTAndPhantom2026';
import { CLASSIC_BLADES_PING_TOULON_CLUBS } from './clubs/classicBladesPingToulon';
import { ODYSSEY_2BALL_COMPLETE_CLUBS } from './clubs/odyssey2BallComplete';
import { CLASSIC_PRE_2020_CLUBS } from './clubs/classicPre2020Clubs';

export const CLUB_PRODUCTS_2020_2026: ClubProductEntry[] = [
  ...TAYLORMADE_TITLEIST_CLUBS,
  ...CALLAWAY_PING_CLUBS,
  ...MIZUNO_SRIXON_COBRA_PUTTER_CLUBS,
  ...SCOTTY_CIRCLET_AND_PHANTOM_2026_CLUBS,
  ...ODYSSEY_2BALL_COMPLETE_CLUBS,
  ...PUTTERS_EXPANDED_CLUBS,
  ...CATALOG_EXPANSION_2026_CLUBS,
  ...CLASSIC_BLADES_PING_TOULON_CLUBS,
  ...CLASSIC_PRE_2020_CLUBS,
  ...COMPLETE_ARCHIVE_2020_2026_CLUBS,
];

export { CLUB_MODELS, clubSearch, type CatalogClub } from './clubs/expandedModels';
