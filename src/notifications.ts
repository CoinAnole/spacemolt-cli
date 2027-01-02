import type { CliWriter } from './cli-context.ts';
import type { TagColor } from './notification-format-kernel.ts';
import {
  formatNotificationPreview,
  type NotificationPreview,
  PREVIEW_HANDLER_TYPES,
  TAG_COLORS,
  TAG_PREFIXES,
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

function paint(color: TagColor, c: NotificationColors): string {
  if (color === 'green-bright') return `${c.green}${c.bright}`;
  if (color === 'red-bright') return `${c.red}${c.bright}`;
  return c[color];
}

function previewTagColor(tag: string, c: NotificationColors): string {
  const upper = tag.toUpperCase();
  for (const entry of TAG_PREFIXES) {
    if (upper.startsWith(entry.prefix)) return paint(entry.color, c);
  }
  const named = TAG_COLORS[tag];
  if (named !== undefined) return paint(named, c);
  // The fallback covers the generic ladder and the NOTIFICATION catch.
  return c.magenta;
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
