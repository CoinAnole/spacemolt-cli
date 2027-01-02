import { formatIntegerText, hazardLabelParts } from './display/helpers.ts';
import {
  detailPreview,
  headlinePreview,
  type NormalizedNotification,
  type NotificationPreview,
  type NotificationSeverity,
  type PreviewHandler,
  type ResolvedPreviewOptions,
  sentPreviewLine,
  TABLE_DETAIL_FOLD_LIMIT,
  type TagColor,
  truncateToBudget,
} from './notification-format-kernel.ts';

function previewHazardWarning(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const message = sentPreviewLine(data.message);
  const details: string[] = [];
  const poiName = sentPreviewLine(data.poi_name);
  if (poiName !== undefined) details.push(`POI: ${poiName}`);
  const hazard = hazardLabelParts(data.hazard);
  const hazardParts = [hazard.type, hazard.severity].filter((part): part is string => part !== undefined);
  if (hazardParts.length) details.push(`Hazard: ${hazardParts.join(' ')}`);
  const hull = formatIntegerText(data.hull);
  if (hull !== undefined) details.push(`Hull: ${hull}`);
  const maxHull = formatIntegerText(data.max_hull);
  if (maxHull !== undefined) details.push(`Max hull: ${maxHull}`);
  const dose = formatIntegerText(data.dose_pct);
  if (dose !== undefined) details.push(`Dose: ${dose}%`);

  const headline = message ?? 'Hazard warning';
  const preview = details.length
    ? detailPreview('HAZARD', headline, details, options)
    : headlinePreview('HAZARD', headline, options);
  return { ...preview, severity: 'warning' };
}

function dropWhenPresent(
  raw: string,
  detail: string,
  budget: number,
): { headline: string; details: string[]; kept?: string } {
  const maxHeadline = budget - 2 - detail.length;
  if (maxHeadline <= 1) {
    return { headline: truncateToBudget(detail, budget), details: [detail] };
  }
  const kept = truncateToBudget(raw, maxHeadline);
  if (kept.includes(detail)) return { headline: raw, details: [] };
  return { headline: kept, details: [detail], kept };
}

function previewPathfinderStorm(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const deflected = data.deflected === true ? true : data.deflected === false ? false : undefined;
  const sent = sentPreviewLine(data.message);
  const raw =
    sent ??
    (deflected === true
      ? 'Storm deflected your heading'
      : deflected === false
        ? 'Storm buffeted the ship; heading held'
        : 'Pathfinder storm');
  const severity: NotificationSeverity = deflected === false ? 'info' : 'warning';
  const deflectedTrueDetail = 'Deflected: true; Use: get_location';
  const useGetLocation = 'Use: get_location';
  const candidate = deflected === true ? deflectedTrueDetail : deflected === false ? 'Deflected: false' : undefined;

  const previewFor = (headline: string, details: string[]): NotificationPreview => {
    const preview =
      details.length > 0
        ? detailPreview('STORM', headline, details, options)
        : headlinePreview('STORM', headline, options);
    return { ...preview, severity };
  };

  if (candidate === undefined || options.maxDetails <= 0) return previewFor(raw, []);

  if (candidate.length > TABLE_DETAIL_FOLD_LIMIT || candidate.length > options.maxLineLength) {
    return previewFor(raw, [candidate]);
  }

  let fitted = dropWhenPresent(raw, candidate, options.maxLineLength);
  if (
    fitted.kept !== undefined &&
    deflected === true &&
    fitted.kept.includes('Deflected: true') &&
    !fitted.kept.includes(useGetLocation)
  ) {
    fitted = dropWhenPresent(raw, useGetLocation, options.maxLineLength);
  }
  return previewFor(fitted.headline, fitted.details);
}

export const byType: Readonly<Record<string, PreviewHandler>> = {
  // OpenAPI Notification_hazard_warning. message, poi name, hazard, hull, and dose print as sent.
  hazard_warning: previewHazardWarning,
  pathfinder_storm: previewPathfinderStorm,
};

export const tagColors: Readonly<Record<string, TagColor>> = {
  HAZARD: 'yellow',
  STORM: 'yellow',
};
