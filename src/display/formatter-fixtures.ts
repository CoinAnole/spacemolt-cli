import { arenaFixtureCases, arenaHighValueFixtures } from './arena.fixtures.ts';
import { citizenshipHighValueFixtures } from './citizenship.fixtures.ts';
import { factionAchievementFixtures } from './faction-achievements.fixtures.ts';
import { findRouteHighValueFixtures } from './find-route.fixtures.ts';
import { finesHighValueFixtures } from './fines.fixtures.ts';
import { genericFixtureCases, genericHighValueFixtures } from './generic.fixtures.ts';
import { inspectHighValueFixtures } from './inspect.fixtures.ts';
import { jettisonHighValueFixtures } from './jettison.fixtures.ts';
import { localLawsHighValueFixtures } from './local-laws.fixtures.ts';
import { lootFixtureCases, lootHighValueFixtures } from './loot.fixtures.ts';
import { marketFixtureCases, marketHighValueFixtures } from './market.fixtures.ts';
import { mineFixtureCases, mineHighValueFixtures } from './mine.fixtures.ts';
import { notificationSettingsHighValueFixtures } from './notification-settings.fixtures.ts';
import { notificationsHighValueFixtures } from './notifications.fixtures.ts';
import { passengerHighValueFixtures } from './passenger.fixtures.ts';
import { prizesHighValueFixtures } from './prizes.fixtures.ts';
import { shipFixtureCases, shipHighValueFixtures } from './ship.fixtures.ts';
import { shippingHighValueFixtures } from './shipping.fixtures.ts';
import { socialFixtureCases, socialHighValueFixtures } from './social.fixtures.ts';
import { statusFixtureCases, statusHighValueFixtures } from './status.fixtures.ts';
import { surveyFixtureCases, surveyHighValueFixtures } from './survey.fixtures.ts';
import { treatyHighValueFixtures } from './treaty.fixtures.ts';

export * from './arena.fixtures.ts';
export * from './citizenship.fixtures.ts';
export * from './faction-achievements.fixtures.ts';
export * from './find-route.fixtures.ts';
export * from './fines.fixtures.ts';
export * from './generic.fixtures.ts';
export * from './inspect.fixtures.ts';
export * from './jettison.fixtures.ts';
export * from './local-laws.fixtures.ts';
export * from './loot.fixtures.ts';
export * from './market.fixtures.ts';
export * from './mine.fixtures.ts';
export * from './notification-settings.fixtures.ts';
export * from './notifications.fixtures.ts';
export * from './passenger.fixtures.ts';
export * from './prizes.fixtures.ts';
export * from './ship.fixtures.ts';
export * from './shipping.fixtures.ts';
export * from './social.fixtures.ts';
export * from './status.fixtures.ts';
export * from './survey.fixtures.ts';

/**
 * Optional metadata for high-value fixtures used by the schema divergence reporter.
 * apiRoute overrides the command's default route when a fixture covers a runtime
 * action route rather than the curated command's fallback route.
 * schemaTarget controls whether the reporter compares the fixture against the inner
 * action `details.*Response` (e.g. RefuelResponse) or the top-level structuredContent.
 */
export interface HighValueFixtureEntry {
  command: string;
  fixture: Record<string, unknown>;
  /** Response route used by the fixture-schema reporter (undefined = command default route). */
  apiRoute?: string;
  /** Force comparison target for the fixture-schema reporter (undefined = use heuristic). */
  schemaTarget?: 'details' | 'structuredContent';
}

export const formatterFixtureCases = {
  ...statusFixtureCases,
  ...surveyFixtureCases,
  ...mineFixtureCases,
  ...lootFixtureCases,
  ...marketFixtureCases,
  ...shipFixtureCases,
  ...socialFixtureCases,
  ...factionAchievementFixtures,
  ...findRouteHighValueFixtures,
  ...genericFixtureCases,
  ...arenaFixtureCases,
};

export const highValueCommandFixtures: Record<string, HighValueFixtureEntry> = {
  ...statusHighValueFixtures,
  ...surveyHighValueFixtures,
  ...mineHighValueFixtures,
  ...lootHighValueFixtures,
  ...marketHighValueFixtures,
  ...passengerHighValueFixtures,
  ...shipHighValueFixtures,
  ...prizesHighValueFixtures,
  ...socialHighValueFixtures,
  ...factionAchievementFixtures,
  ...notificationsHighValueFixtures,
  ...notificationSettingsHighValueFixtures,
  ...shippingHighValueFixtures,
  ...genericHighValueFixtures,
  ...inspectHighValueFixtures,
  ...arenaHighValueFixtures,
  ...citizenshipHighValueFixtures,
  ...findRouteHighValueFixtures,
  ...jettisonHighValueFixtures,
  ...localLawsHighValueFixtures,
  ...finesHighValueFixtures,
  ...treatyHighValueFixtures,
};
