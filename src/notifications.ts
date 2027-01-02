import type { CliWriter } from './cli-context.ts';
import {
  formatNotificationPreview,
  type NotificationPreview,
  PREVIEW_HANDLER_TYPES,
} from './notification-format-shared.ts';
import { colorsForPlain } from './output-style.ts';
import type { APIResponse } from './types.ts';

type Notification = NonNullable<APIResponse['notifications']>[number];
type NotificationColors = ReturnType<typeof colorsForPlain>;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function formatTime(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return 'unknown time';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleTimeString() : 'unknown time';
}

function previewTagColor(tag: string, c: NotificationColors): string {
  const upper = tag.toUpperCase();
  if (upper.startsWith('CHAT')) return c.cyan;
  switch (tag) {
    case 'MARKET':
    case 'CRAFTING':
    case 'ACTION RESULT':
    case 'ACTION RESULTS':
    case 'PEACE':
    case 'FRIEND':
    case 'MINED':
    case 'MISSION':
    case 'OK':
    case 'RECONNECTED':
    case 'ARRIVAL':
    case 'TRANSIT':
    case 'STATION':
      return c.green;
    case 'SHIP READY':
    case 'KILL':
    case 'CAPTURE':
    case 'LEVEL UP':
    case 'ACHIEVEMENT':
      return `${c.green}${c.bright}`;
    case 'BASE DESTROYED':
    case 'WAR':
    case 'DEATH':
    case 'STRANDED':
    case 'ACTION FAILED':
    case 'ERROR':
    case 'FACILITY':
      return `${c.red}${c.bright}`;
    case 'SYSTEM':
    case 'LOCATION':
    case 'FACTION':
    case 'TREATY':
    case 'FLEET':
      return c.magenta;
    case 'COMBAT':
    case 'POLICE':
    case 'PIRATES':
    case 'PIRATE RADIO':
    case 'BATTLE':
    case 'ARENA':
    case 'RAID':
      return c.red;
    case 'TRADE':
    case 'FILL':
    case 'HAZARD':
    case 'HOLD':
    case 'STORM':
    case 'SCANNED':
    case 'PILOTLESS':
    case 'QUEUE':
    case 'DEPARTURE':
    case 'PRIZE':
    case 'WARP':
    case 'CLOAK':
    case 'RENT':
    case 'RANCH':
      return c.yellow;
    case 'SCAN':
    case 'VERSION':
    case 'XP':
    case 'PERSONNEL':
    case 'REFUEL':
    case 'REPAIR':
      return c.cyan;
    case 'DRONE':
      return c.blue;
    case 'TIP':
      return c.yellow;
    default:
      return c.magenta;
  }
}

function renderPreviewInline(
  preview: NotificationPreview,
  time: string,
  c: NotificationColors,
  writeLine: (message?: string) => void,
  verbose = false,
  noTimestamp = false,
): void {
  const tagColor = previewTagColor(preview.tag, c);
  const timestamp = noTimestamp ? '' : `${c.dim}[${time}]${c.reset} `;
  writeLine(`${timestamp}${tagColor}[${preview.tag}]${c.reset} ${preview.headline}`);
  for (const detail of preview.details) {
    writeLine(`  ${detail}`);
  }
  if (verbose && preview.omittedHint) {
    writeLine(`  ${c.dim}${preview.omittedHint}${c.reset}`);
  }
}

export const NOTIFICATION_TYPES = [...PREVIEW_HANDLER_TYPES];

export function formatNotification(
  notification: Notification,
  options?: { plain?: boolean; verbose?: boolean; noTimestamp?: boolean },
): string[] {
  const lines: string[] = [];
  const record = asRecord(notification);
  const time = formatTime(record?.timestamp);
  const c = colorsForPlain(Boolean(options?.plain));
  const preview = formatNotificationPreview(notification, { verbose: Boolean(options?.verbose) });
  renderPreviewInline(
    preview,
    time,
    c,
    (message = '') => lines.push(message),
    Boolean(options?.verbose),
    Boolean(options?.noTimestamp),
  );
  return lines;
}

export function displayNotifications(
  notifications?: APIResponse['notifications'],
  writer?: CliWriter,
  quiet = false,
  options?: { plain?: boolean; verbose?: boolean; noTimestamp?: boolean },
): void {
  if (!Array.isArray(notifications) || !notifications.length) return;
  if (quiet) return;

  const out = writer?.out.bind(writer) ?? console.log;
  for (const notification of notifications) {
    for (const line of formatNotification(notification, {
      plain: options?.plain,
      verbose: options?.verbose,
      noTimestamp: options?.noTimestamp,
    })) {
      out(line);
    }
  }
}
