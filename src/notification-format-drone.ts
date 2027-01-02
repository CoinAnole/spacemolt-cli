import { formatNameId } from './display/dock-state.ts';
import {
  appendFact,
  damageLabel,
  detailPreview,
  finiteNumber,
  headlinePreview,
  type NormalizedNotification,
  type NotificationPreview,
  nonEmptyString,
  type PreviewHandler,
  type ResolvedPreviewOptions,
  records,
  safeScalar,
  scalarOr,
  type TagColor,
} from './notification-format-kernel.ts';

function previewDroneAdrift(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const droneType = safeScalar(data.drone_type);
  const poiId = safeScalar(data.poi_id);
  const systemId = safeScalar(data.system_id);
  const droneId = safeScalar(data.drone_id);
  const hasLocation = droneType !== undefined || poiId !== undefined || systemId !== undefined || droneId !== undefined;

  let headline: string;
  if (!hasLocation) {
    headline = 'A drone is adrift';
  } else {
    headline = `Your ${droneType !== undefined ? droneType : 'drone'} drone is adrift at ${poiId !== undefined ? poiId : 'unknown POI'} in ${systemId !== undefined ? systemId : 'unknown system'}`;
    if (droneId !== undefined) headline += ` (ID: ${droneId})`;
  }

  const details: string[] = [];
  if (droneId !== undefined) {
    details.push(`Use: drone get drone_id=${droneId}`);
    details.push(`Use: drone recall drone_id=${droneId}`);
  }

  return {
    ...detailPreview('DRONE', headline, details, options),
    severity: 'warning',
  };
}

function previewDroneUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview(
    'DRONE',
    `Your ${scalarOr(data.drone_type, 'drone')} drone dealt ${damageLabel(data.damage, 0)} damage to ${scalarOr(data.target_id, 'target')}`,
    options,
  );
}

function previewDroneDestroyed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview(
    'DRONE',
    `Your ${scalarOr(data.drone_type, 'drone')} drone was destroyed! (ID: ${scalarOr(data.drone_id, '')})`,
    options,
  );
}

function formatPlayerScanDigest(players: unknown, limit = 6): string {
  const rows = records(players);
  const entries: string[] = [];
  for (const row of rows) {
    const name = nonEmptyString(row.username) ?? nonEmptyString(row.id);
    if (name === undefined) continue;
    const hull = finiteNumber(row.hull_pct);
    entries.push(hull === undefined ? name : `${name} (${hull}% hull)`);
  }
  if (!entries.length) return 'no ships detected';
  const shown = entries.slice(0, limit).join(' · ');
  const extra = entries.length > limit ? `, +${entries.length - limit} more` : '';
  return `${shown}${extra}`;
}

function surveyRemainingLabel(remaining: unknown): string | undefined {
  if (remaining === -1) return 'unlimited';
  if (remaining === 0) return 'depleted';
  const n = finiteNumber(remaining);
  return n === undefined ? undefined : `${n} left`;
}

function formatSurveyResourceDigest(resources: unknown, limit = 6): string {
  const rows = records(resources);
  const entries: string[] = [];
  for (const row of rows) {
    const resourceId = nonEmptyString(row.resource_id);
    if (resourceId === undefined) continue;
    const richness = finiteNumber(row.richness);
    const remainingLabel = surveyRemainingLabel(row.remaining);
    let token = resourceId;
    if (richness !== undefined) token = `${resourceId} richness ${richness}`;
    if (remainingLabel !== undefined) token = `${token}, ${remainingLabel}`;
    entries.push(token);
  }
  if (!entries.length) return 'no deposits';
  const shown = entries.slice(0, limit).join(' · ');
  const extra = entries.length > limit ? `, +${entries.length - limit} more` : '';
  return `${shown}${extra}`;
}

function previewDroneScan(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const poiId = nonEmptyString(data.poi_id);
  const droneId = nonEmptyString(data.drone_id);
  const headline = poiId !== undefined ? `Scout scan at ${poiId}` : 'Scout scan complete';

  const details: string[] = [];
  if (poiId !== undefined || droneId !== undefined || Array.isArray(data.players)) {
    appendFact(headline, details, formatPlayerScanDigest(data.players));
  }
  if (droneId !== undefined) appendFact(headline, details, `Use: drone get drone_id=${droneId}`);

  const preview = details.length
    ? detailPreview('DRONE', headline, details, options)
    : headlinePreview('DRONE', headline, options);
  return { ...preview, severity: 'info' };
}

function droneSurveyHeadline(data: Record<string, unknown>): string {
  const poi = formatNameId(nonEmptyString(data.poi_name), nonEmptyString(data.poi_id));
  const systemId = nonEmptyString(data.system_id);
  if (poi !== undefined && systemId !== undefined) return `Survey of ${poi} in ${systemId}`;
  if (poi !== undefined) return `Survey of ${poi}`;
  if (systemId !== undefined) return `Survey in ${systemId}`;
  return 'Survey complete';
}

function previewDroneSurvey(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const headline = droneSurveyHeadline(data);
  const droneId = nonEmptyString(data.drone_id);
  const hasSurveyFrame =
    droneId !== undefined ||
    nonEmptyString(data.system_id) !== undefined ||
    nonEmptyString(data.poi_id) !== undefined ||
    nonEmptyString(data.poi_name) !== undefined ||
    Array.isArray(data.resources);

  const details: string[] = [];
  if (hasSurveyFrame) appendFact(headline, details, formatSurveyResourceDigest(data.resources));
  if (droneId !== undefined) appendFact(headline, details, `Use: drone get drone_id=${droneId}`);

  const preview = details.length
    ? detailPreview('DRONE', headline, details, options)
    : headlinePreview('DRONE', headline, options);
  return { ...preview, severity: 'info' };
}

export const byType: Readonly<Record<string, PreviewHandler>> = {
  drone_adrift: previewDroneAdrift,
  drone_update: previewDroneUpdate,
  drone_destroyed: previewDroneDestroyed,
  drone_scan: previewDroneScan,
  drone_survey: previewDroneSurvey,
};

export const tagColors: Readonly<Record<string, TagColor>> = {
  DRONE: 'blue',
};
