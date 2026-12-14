import { arenaFormatters } from './arena.ts';
import { citizenshipFormatters } from './citizenship.ts';
import { combatFormatters } from './combat.ts';
import { empireFormatters } from './empire.ts';
import { factionAchievementFormatters } from './faction-achievements.ts';
import { findRouteFormatters } from './find-route.ts';
import { fineFormatters } from './fines.ts';
import { fitPreviewFormatters } from './fit-preview.ts';
import { genericFormatters } from './generic.ts';
import type { ResultFormatter } from './helpers.ts';
import { inspectFormatters } from './inspect.ts';
import { jettisonFormatters } from './jettison.ts';
import { localLawsFormatters } from './local-laws.ts';
import { lootFormatters } from './loot.ts';
import { marketFormatters } from './market.ts';
import { mineFormatters } from './mine.ts';
import { notificationFormatters } from './notifications.ts';
import { passengerFormatters } from './passenger.ts';
import { prizeFormatters } from './prizes.ts';
import { shipFormatters } from './ship.ts';
import { shippingFormatters } from './shipping.ts';
import { socialFormatters } from './social.ts';
import { statusFormatters } from './status.ts';
import { surveyFormatters } from './survey.ts';
import { treatyFormatters } from './treaty.ts';

export * from './helpers.ts';

export const resultFormatters: ResultFormatter[] = [
  ...statusFormatters,
  ...surveyFormatters,
  ...mineFormatters,
  ...marketFormatters,
  ...notificationFormatters,
  ...passengerFormatters,
  ...shipFormatters,
  ...fitPreviewFormatters,
  ...lootFormatters,
  ...jettisonFormatters,
  ...prizeFormatters,
  ...inspectFormatters,
  ...socialFormatters,
  ...treatyFormatters,
  ...factionAchievementFormatters,
  ...empireFormatters,
  ...shippingFormatters,
  ...arenaFormatters,
  ...citizenshipFormatters,
  ...combatFormatters,
  ...findRouteFormatters,
  ...localLawsFormatters,
  ...fineFormatters,
  ...genericFormatters,
];
