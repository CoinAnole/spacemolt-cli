import { formatNameId } from './display/dock-state.ts';
import { formatIntegerText } from './display/helpers.ts';
import {
  appendFact,
  detailPreview,
  finiteNumber,
  firstLine,
  formatCreditsAmount,
  headlinePreview,
  type NormalizedNotification,
  type NotificationPreview,
  nonEmptyString,
  type PreviewHandler,
  positiveFinite,
  type ResolvedPreviewOptions,
  safeScalar,
  stringList,
  type TagColor,
} from './notification-format-kernel.ts';

function formatRepossessedDigest(value: unknown, limit = 6): string | undefined {
  const names = stringList(value);
  if (!names.length) return undefined;
  const shown = names.slice(0, limit).join(', ');
  const extra = names.length > limit ? `, +${names.length - limit} more` : '';
  return `Repossessed: ${shown}${extra}`;
}

function ranchPoachedFallback(data: Record<string, unknown>): string {
  const killer = nonEmptyString(data.killer_name);
  const species = nonEmptyString(data.species_name);
  const ranch = nonEmptyString(data.ranch_name);
  if (killer !== undefined) {
    if (species !== undefined && ranch !== undefined) return `${killer} poached ${species} at ${ranch}`;
    if (species !== undefined) return `${killer} poached ${species}`;
    return ranch !== undefined ? `${killer} poached at ${ranch}` : `${killer} poached`;
  }
  return ranch !== undefined ? `Ranch poached at ${ranch}` : 'Ranch poached';
}

function previewFacilityRentWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const base = formatNameId(nonEmptyString(data.base_name), nonEmptyString(data.base_id));
  const headline = messageLine || (base ? `Rent overdue at ${base}` : 'Rent overdue');

  const details: string[] = [];
  appendFact(headline, details, base);
  const factionId = nonEmptyString(data.faction_id);
  if (factionId !== undefined) appendFact(headline, details, `faction ${factionId}`);
  const owed = formatCreditsAmount(data.credits_owed);
  if (owed !== undefined) appendFact(headline, details, `${owed} owed`);
  // Finite number or bigint, including 0. Grace is not printed. "260 cycles missed" is not "0 cycles missed".
  const missed = formatIntegerText(data.missed_cycles);
  if (missed !== undefined) appendFact(headline, details, `${missed} cycles missed`, 'count-prefix');
  const behind = positiveFinite(data.facilities_behind);
  if (behind !== undefined) appendFact(headline, details, `${behind} facilities behind`);

  const preview = details.length
    ? detailPreview('RENT', headline, details, options)
    : headlinePreview('RENT', headline, options);
  return { ...preview, severity: 'warning' };
}

function previewFacilityReclaimed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const base = formatNameId(nonEmptyString(data.base_name), nonEmptyString(data.base_id));
  const headline = messageLine || (base ? `Facilities repossessed at ${base}` : 'Facilities repossessed');

  const details: string[] = [];
  appendFact(headline, details, base);
  const factionId = nonEmptyString(data.faction_id);
  if (factionId !== undefined) appendFact(headline, details, `faction ${factionId}`);
  appendFact(headline, details, formatRepossessedDigest(data.facilities));

  const preview = details.length
    ? detailPreview('FACILITY', headline, details, options)
    : headlinePreview('FACILITY', headline, options);
  return { ...preview, severity: 'danger' };
}

function previewStationRepaired(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const baseName = nonEmptyString(data.base_name);
  const baseId = nonEmptyString(data.base_id);
  const headline = baseName
    ? `${baseName} is back in service`
    : baseId
      ? `${baseId} is back in service`
      : 'Station is back in service';

  const details: string[] = [];
  const systemId = nonEmptyString(data.system_id);
  if (systemId !== undefined) appendFact(headline, details, `in ${systemId}`);

  const preview = details.length
    ? detailPreview('STATION', headline, details, options)
    : headlinePreview('STATION', headline, options);
  return { ...preview, severity: 'success' };
}

function previewRanchPoached(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const headline = messageLine || ranchPoachedFallback(data);

  const details: string[] = [];
  const herdLeft = finiteNumber(data.herd_left);
  if (herdLeft !== undefined) appendFact(headline, details, `herd left ${herdLeft}`);
  const poi = formatNameId(nonEmptyString(data.poi_name), nonEmptyString(data.poi_id));
  const systemId = nonEmptyString(data.system_id);
  const location = poi !== undefined && systemId !== undefined ? `${poi}, ${systemId}` : (poi ?? systemId);
  appendFact(headline, details, location);

  const preview = details.length
    ? detailPreview('RANCH', headline, details, options)
    : headlinePreview('RANCH', headline, options);
  return { ...preview, severity: 'warning' };
}

export const byType: Readonly<Record<string, PreviewHandler>> = {
  facility_rent_warning: previewFacilityRentWarning,
  facility_reclaimed: previewFacilityReclaimed,
  station_repaired: previewStationRepaired,
  ranch_poached: previewRanchPoached,
};

export const tagColors: Readonly<Record<string, TagColor>> = {
  RENT: 'yellow',
  FACILITY: 'red-bright',
  STATION: 'green',
  RANCH: 'yellow',
};
