import { formatNameId } from './display/dock-state.ts';
import { formatIntegerText } from './display/helpers.ts';
import {
  appendFact,
  detailPreview,
  exactIntegerDigits,
  finiteNumber,
  firstLine,
  formatCreditsAmount,
  headlinePreview,
  isRecord,
  type NormalizedNotification,
  type NotificationPreview,
  type NotificationSeverity,
  nonEmptyString,
  type PreviewHandler,
  positiveNumber,
  preferDiplomacyMessage,
  previewId,
  type ResolvedPreviewOptions,
  safeScalar,
  scalarOr,
  sentPreviewLine,
  stringList,
  truncate,
} from './notification-format-kernel.ts';

// ── Social / trade / friends / faction / base / scan (PR7b) ──────────────────

function previewChatMessage(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const channel = scalarOr(data.channel, 'local').trim();
  const sender = scalarOr(data.sender, 'Unknown');
  const content = data.content === undefined || data.content === null ? '' : String(data.content);
  const body = `${sender}: ${content}`;
  const tag = `CHAT:${channel}`;
  const messageId = nonEmptyString(data.id);
  const idDetail = messageId === undefined ? undefined : `id=${messageId}`;

  if (channel !== 'emergency') {
    return idDetail === undefined ? headlinePreview(tag, body, options) : detailPreview(tag, body, [idDetail], options);
  }

  // Emergency-only OpenAPI fields; empty mission_id omits the claim prompt.
  const distressType = nonEmptyString(data.distress_type);
  const system = nonEmptyString(data.system);
  const missionId = nonEmptyString(data.mission_id);

  const identity: string[] = [];
  if (distressType !== undefined && system !== undefined) identity.push(`${distressType} in ${system}`);
  else if (distressType !== undefined) identity.push(distressType);
  else if (system !== undefined) identity.push(system);
  if (missionId !== undefined) identity.push(`mission_id=${missionId}`);

  const headline = identity.length > 0 ? `${identity.join(' · ')} — ${body}` : body;
  const details: string[] = [];
  if (idDetail !== undefined) details.push(idDetail);
  if (missionId !== undefined) details.push(`Use: mission accept id=${missionId}`);
  return details.length > 0 ? detailPreview(tag, headline, details, options) : headlinePreview(tag, headline, options);
}

function previewIntegerCredits(value: unknown): string | undefined {
  if (typeof value !== 'number' && typeof value !== 'bigint') return undefined;
  if (typeof value === 'number' && !Number.isFinite(value)) return undefined;
  const text = formatIntegerText(value);
  return text === undefined ? undefined : `${text} credits`;
}

function stationSalePreviewLines(data: Record<string, unknown>): string[] {
  const identity: string[] = [];
  const stationId = previewId(data.station_id);
  if (stationId !== undefined) identity.push(`Station: ${stationId}`);
  const seller = previewId(data.seller_faction_id);
  if (seller !== undefined) identity.push(`Seller faction: ${seller}`);
  const buyer = previewId(data.buyer_faction_id);
  if (buyer !== undefined) identity.push(`Buyer faction: ${buyer}`);
  const fees: string[] = [];
  const labor = previewIntegerCredits(data.labor_cost);
  if (labor !== undefined) fees.push(`Labor cost: ${labor}`);
  const tax = previewIntegerCredits(data.transfer_tax);
  if (tax !== undefined) fees.push(`Transfer tax: ${tax}`);
  const lines: string[] = [];
  if (identity.length > 0) lines.push(identity.join('; '));
  if (fees.length > 0) lines.push(fees.join('; '));
  return lines;
}

function tradeOfferNote(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/[\r\n]+/g, ' ').trim();
  return nonEmptyString(value) === undefined ? undefined : text;
}

function tradeOfferNoticeLines(data: Record<string, unknown>): string[] {
  const lines: string[] = [];
  const note = tradeOfferNote(data.note);
  if (note !== undefined) lines.push(`Note: ${note}`);
  if (data.offer_safe_passage === true) lines.push('Toll');
  if (data.hold === true) lines.push('Hold: true');
  const ticks: string[] = [];
  const expires = formatIntegerText(data.expires_tick);
  if (expires !== undefined) ticks.push(`Expires tick: ${expires}`);
  const pass = formatIntegerText(data.pass_until_ticks);
  if (pass !== undefined) ticks.push(`Pass until ticks: ${pass}`);
  if (ticks.length > 0) lines.push(ticks.join('; '));
  return lines;
}

function previewTradeOfferReceived(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const from = scalarOr(data.from_name, 'Someone');
  const tradeId = scalarOr(data.trade_id, '');
  const details: string[] = [];
  const offer = positiveNumber(data.offer_credits);
  if (offer !== undefined) details.push(`Offering: ${offer} credits`);
  const request = positiveNumber(data.request_credits);
  if (request !== undefined) details.push(`Requesting: ${request} credits`);
  details.push(...stationSalePreviewLines(data));
  details.push(...tradeOfferNoticeLines(data));
  const useLine = `Use: trade accept trade_id=${tradeId} or trade decline trade_id=${tradeId}`;
  const capacity = Math.max(0, options.maxDetails - 1);
  const kept = details.length > capacity ? details.slice(details.length - capacity) : details;
  return detailPreview('TRADE', `Offer from ${from} (ID: ${tradeId})`, [...kept, useLine], options);
}

function previewTradeComplete(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const partner = scalarOr(data.partner_name, scalarOr(data.with, 'someone'));
  const headline = `Trade completed with ${partner}!`;
  const details = stationSalePreviewLines(data);
  if (details.length === 0) return headlinePreview('TRADE', headline, options);
  return detailPreview('TRADE', headline, details, options);
}

function previewTradeDeclined(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('TRADE', `Trade declined by ${scalarOr(data.from_name, 'someone')}`, options);
}

function previewTradeCancelled(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('TRADE', `Trade cancelled (ID: ${scalarOr(data.trade_id, 'unknown')})`, options);
}

function previewExchangeFill(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const sideRaw = firstLine(nonEmptyString(data.type) ?? '');
  let side: string | undefined;
  if (sideRaw === 'buy_filled') side = 'Buy filled';
  else if (sideRaw === 'sell_filled') side = 'Sell filled';
  else if (sideRaw) side = sideRaw;

  const item = formatNameId(
    firstLine(nonEmptyString(data.item_name) ?? '') || undefined,
    firstLine(nonEmptyString(data.item_id) ?? '') || undefined,
  );
  const quantity = formatIntegerText(data.quantity);
  const price = formatCreditsAmount(data.price_each);
  const total = formatCreditsAmount(data.total);
  const reserve = formatCreditsAmount(data.reserve_bonus);
  const baseId = firstLine(nonEmptyString(data.base_id) ?? '');
  const orderId = firstLine(nonEmptyString(data.order_id) ?? '');
  const counterparty = firstLine(nonEmptyString(data.counterparty) ?? '');

  let economics: string | undefined;
  if (item !== undefined && quantity !== undefined) economics = `${item} x${quantity}`;
  else if (item !== undefined) economics = item;
  else if (quantity !== undefined) economics = `x${quantity}`;
  if (price !== undefined) economics = economics === undefined ? `@ ${price}` : `${economics} @ ${price}`;
  if (total !== undefined) economics = economics === undefined ? `= ${total}` : `${economics} = ${total}`;
  // Beside total. Not added to it.
  if (reserve !== undefined) {
    economics = economics === undefined ? `reserve ${reserve}` : `${economics} reserve ${reserve}`;
  }

  const place = baseId ? `at ${baseId}` : undefined;
  const stem = side ?? 'Exchange order filled';
  let headline = stem;
  if (economics !== undefined && place !== undefined) headline = `${stem}: ${economics} ${place}`;
  else if (economics !== undefined) headline = `${stem}: ${economics}`;
  else if (place !== undefined) headline = `${stem} ${place}`;
  if (counterparty) headline = `${headline} from ${counterparty}`;

  if (!orderId) return headlinePreview('FILL', headline, options);
  return detailPreview('FILL', headline, [`order_id=${orderId}`], options);
}

function cappedCountSummary(labels: readonly string[], singular: string, cap: number): string | undefined {
  if (labels.length === 0) return undefined;
  const shown = labels.slice(0, cap);
  const noun = labels.length === 1 ? `1 ${singular}` : `${labels.length} ${singular}s`;
  const suffix = labels.length > shown.length ? `, +${labels.length - shown.length} more` : '';
  return `${noun}: ${shown.join(', ')}${suffix}`;
}

function summarizeGiftItems(value: unknown, cap: number): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const labels: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const label = firstLine(nonEmptyString(row.name) ?? nonEmptyString(row.item_id) ?? '');
    if (!label) continue;
    const quantity = positiveNumber(row.quantity);
    labels.push(quantity !== undefined ? `${label}×${quantity}` : label);
  }
  return cappedCountSummary(labels, 'item', cap);
}

function summarizeGiftShips(value: unknown, cap: number): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const labels: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const classLabel = firstLine(
      nonEmptyString(row.class_name) ?? nonEmptyString(row.class_id) ?? nonEmptyString(row.ship_id) ?? '',
    );
    if (!classLabel) continue;
    const customName = firstLine(nonEmptyString(row.custom_name) ?? '');
    labels.push(customName ? `${classLabel} "${customName}"` : classLabel);
  }
  return cappedCountSummary(labels, 'ship', cap);
}

function previewGiftReceived(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const sender = firstLine(scalarOr(data.sender, 'Someone')) || 'Someone';
  const baseId = firstLine(nonEmptyString(data.base_id) ?? '');
  const parts: string[] = [];
  const credits = positiveNumber(data.credits);
  if (credits !== undefined) parts.push(`${credits} credits`);
  const items = summarizeGiftItems(data.items, 3);
  if (items !== undefined) parts.push(items);
  const ships = summarizeGiftShips(data.ships, 2);
  if (ships !== undefined) parts.push(ships);

  let headline = `Gift from ${sender}`;
  if (baseId) headline += ` at ${baseId}`;
  if (parts.length > 0) headline += ` — ${parts.join(', ')}`;

  const note = safeScalar(data.message);
  const noteLine = note !== undefined ? firstLine(String(note)) : '';
  const details = noteLine ? [`Note: ${noteLine}`] : [];
  return details.length > 0
    ? detailPreview('GIFT', headline, details, options)
    : headlinePreview('GIFT', headline, options);
}

function previewFriendRequest(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('FRIEND', `${scalarOr(data.from_name, 'Someone')} sent you a friend request`, options);
}

function previewFriendRequestAccepted(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const who = scalarOr(data.from_name, scalarOr(data.username, 'Someone'));
  return headlinePreview('FRIEND', `${who} accepted your friend request!`, options);
}

function previewFriendRemoved(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const who = scalarOr(data.from_name, scalarOr(data.username, 'Someone'));
  return headlinePreview('FRIEND', `${who} removed you as a friend`, options);
}

function previewFriendOnline(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('FRIEND', `${scalarOr(data.username, 'A friend')} is now online`, options);
}

function previewFriendOffline(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  return headlinePreview('FRIEND', `${scalarOr(data.username, 'A friend')} went offline`, options);
}

function previewFactionInvite(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const factionId = scalarOr(data.faction_id, '');
  return detailPreview(
    'FACTION',
    `You've been invited to join ${scalarOr(data.faction_name, 'a faction')}`,
    [`Use: faction join faction_id=${factionId} or faction decline_invite faction_id=${factionId}`],
    options,
  );
}

function factionMembershipHeadline(prefix: string, parts: readonly string[]): string {
  return parts.length > 0 ? `${prefix}: ${parts.join(', ')}` : prefix;
}

function previewFactionKick(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const name = sentPreviewLine(data.faction_name);
  const actor = sentPreviewLine(data.kicked_by);
  let headline = 'Kicked from your faction';
  if (name !== undefined && actor !== undefined) headline = `Kicked from ${name} by ${actor}`;
  else if (name !== undefined) headline = `Kicked from ${name}`;
  else if (actor !== undefined) headline = `Kicked by ${actor}`;
  return { ...headlinePreview('FACTION', headline, options), severity: 'danger' };
}

function previewFactionPromote(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const name = sentPreviewLine(data.faction_name);
  const oldRole = sentPreviewLine(data.old_role);
  const newRole = sentPreviewLine(data.new_role);
  const actor = sentPreviewLine(data.promoted_by);
  const parts: string[] = [];
  if (name !== undefined) parts.push(name);
  if (oldRole !== undefined && newRole !== undefined) parts.push(`${oldRole} → ${newRole}`);
  else if (newRole !== undefined) parts.push(`now ${newRole}`);
  else if (oldRole !== undefined) parts.push(`was ${oldRole}`);
  if (actor !== undefined) parts.push(`by ${actor}`);
  return { ...headlinePreview('FACTION', factionMembershipHeadline('Role changed', parts), options), severity: 'info' };
}

function previewFactionWithdrawInvite(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const identity = formatNameId(sentPreviewLine(data.faction_name), sentPreviewLine(data.faction_id));
  const actor = sentPreviewLine(data.withdrawn_by);
  const parts: string[] = [];
  if (identity !== undefined) parts.push(identity);
  if (actor !== undefined) parts.push(`by ${actor}`);
  return {
    ...headlinePreview('FACTION', factionMembershipHeadline('Invite withdrawn', parts), options),
    severity: 'warning',
  };
}

function factionName(data: Record<string, unknown>, nameKey: string, tagKey?: string, fallback = 'a faction'): string {
  const name = scalarOr(data[nameKey], fallback);
  const tag = tagKey !== undefined ? safeScalar(data[tagKey]) : undefined;
  return tag !== undefined ? `${name} [${tag}]` : name;
}

function previewFactionWarDeclared(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const aggressor = safeScalar(data.aggressor_faction_name);
  const defender = safeScalar(data.defender_faction_name);
  const synthesized =
    aggressor !== undefined || defender !== undefined
      ? `${factionName(data, 'aggressor_faction_name')} declared war on ${factionName(data, 'defender_faction_name', undefined, 'your faction')}!`
      : 'A faction declared war';
  const details: string[] = [];
  const warName = previewNonBlank(data.war_name);
  if (warName !== undefined) details.push(`war_name: ${warName}`);
  if (typeof data.declared_back === 'boolean') details.push(`declared_back: ${data.declared_back ? 'yes' : 'no'}`);
  const reason = safeScalar(data.reason);
  if (reason !== undefined) details.push(`Reason: ${reason}`);
  return detailPreview('WAR', preferDiplomacyMessage(data, synthesized), details, options);
}

function previewFactionPeaceProposal(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const from = safeScalar(data.from_faction_name);
  const synthesized = from !== undefined ? `${from} proposed peace!` : 'Peace proposed';
  const details: string[] = [];
  const terms = safeScalar(data.terms);
  if (terms !== undefined) details.push(`Terms: ${terms}`);
  const headline = preferDiplomacyMessage(data, synthesized);
  return details.length > 0
    ? detailPreview('PEACE', headline, details, options)
    : headlinePreview('PEACE', headline, options);
}

function previewFactionPeaceAccepted(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const name = safeScalar(data.faction_name);
  const synthesized = name !== undefined ? `${name} accepted peace` : 'Peace accepted';
  return headlinePreview('PEACE', preferDiplomacyMessage(data, synthesized), options);
}

function previewFactionAllianceProposal(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const from = factionName(data, 'from_faction_name', 'from_faction_tag');
  return headlinePreview('FACTION', preferDiplomacyMessage(data, `${from} proposed an alliance`), options);
}

function previewCountText(value: unknown): string | undefined {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isFinite(value)) return Object.is(value, -0) ? '0' : String(value);
  return undefined;
}

function previewNonBlank(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.trim() !== '' ? value : undefined;
}

function previewFactionTreaty(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const firstLine = typeof data.message === 'string' ? (data.message.split(/\r?\n/, 1)[0] ?? '') : '';
  const headline = firstLine.trim() !== '' ? firstLine : 'Treaty';
  const details: string[] = [];
  for (const key of ['event', 'kind', 'status', 'name', 'declaration_type'] as const) {
    const value = previewNonBlank(data[key]);
    if (value !== undefined) details.push(`${key}: ${value}`);
  }
  const credits = previewCountText(data.credits);
  if (credits !== undefined) details.push(`credits: ${credits}`);
  const treatyIdLine = typeof data.treaty_id === 'string' ? (data.treaty_id.split(/\r?\n/, 1)[0] ?? '') : '';
  const use = treatyIdLine.trim() !== '' ? `Use: faction treaty_view treaty_id=${treatyIdLine}` : undefined;
  const room = use !== undefined ? Math.max(0, options.maxDetails - 1) : options.maxDetails;
  const kept = details.slice(0, room);
  if (use !== undefined) kept.push(use);
  return kept.length > 0
    ? detailPreview('TREATY', headline, kept, options)
    : headlinePreview('TREATY', headline, options);
}

function previewFactionAllianceFormed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const withFaction = factionName(data, 'with_faction_name', 'with_faction_tag');
  return headlinePreview('FACTION', preferDiplomacyMessage(data, `Alliance formed with ${withFaction}`), options);
}

function previewFactionAllianceBroken(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const by = factionName(data, 'by_faction_name', 'by_faction_tag');
  return headlinePreview('FACTION', preferDiplomacyMessage(data, `${by} broke the alliance`), options);
}

function mobileBaseEscrowDetail(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts: string[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const itemId = nonEmptyString(row.item_id);
    const quantity = row.quantity;
    if (itemId === undefined || typeof quantity !== 'number' || !Number.isInteger(quantity)) continue;
    parts.push(`${quantity}x ${itemId}`);
  }
  return parts.length > 0 ? `escrow ${parts.join(', ')}` : 'escrow none';
}

function previewFactionMobileBaseUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const event = nonEmptyString(data.event);
  const message = safeScalar(data.message);
  const messageLine = message !== undefined ? firstLine(String(message)) : '';
  const base = isRecord(data.mobile_base) ? data.mobile_base : undefined;
  const name = base !== undefined ? nonEmptyString(base.name) : undefined;

  let phrase = 'updated';
  if (event === 'jump_preparing') phrase = 'is preparing to jump';
  else if (event === 'jump_cancelled') phrase = 'jump cancelled';
  else if (event === 'jump_cancelled_combat') phrase = 'jump cancelled by combat';
  else if (event === 'jump_arrived') phrase = 'arrived';

  let severity: NotificationSeverity = 'info';
  if (event === 'jump_arrived') severity = 'success';
  else if (event === 'jump_cancelled') severity = 'warning';
  else if (event === 'jump_cancelled_combat') severity = 'danger';

  const headline = messageLine
    ? messageLine
    : name !== undefined
      ? `${name} ${phrase}`
      : data.mobile_base === null
        ? 'Mobile base unavailable'
        : 'Mobile base update';

  const details: string[] = [];
  if (event !== undefined) details.push(`event ${event}`);

  if (base !== undefined) {
    const baseId = nonEmptyString(base.base_id);
    if (name !== undefined && baseId !== undefined) appendFact(headline, details, `${name} (${baseId})`);
    const state = isRecord(base.mobile_base) ? base.mobile_base : undefined;
    const lifecycle = state !== undefined ? nonEmptyString(state.lifecycle) : undefined;
    if (lifecycle !== undefined) appendFact(headline, details, `lifecycle ${lifecycle}`);
    const systemId = nonEmptyString(base.system_id);
    if (systemId !== undefined) appendFact(headline, details, `in ${systemId}`);
    const origin = state !== undefined && isRecord(state.origin) ? state.origin : undefined;
    const originSystem = origin !== undefined ? nonEmptyString(origin.system_id) : undefined;
    if (originSystem !== undefined) appendFact(headline, details, `from ${originSystem}`);
    if (base.wrecked === true) appendFact(headline, details, 'wrecked');
    if (state !== undefined && 'refundable_item_escrow' in state) {
      appendFact(headline, details, mobileBaseEscrowDetail(state.refundable_item_escrow));
    }
  }

  const kept = details
    .map((line) => truncate(line, options))
    .filter((line) => line.length > 0)
    .slice(0, Math.max(0, options.maxDetails - 1));
  kept.push(truncate('Use: faction get_mobile_base', options));

  return {
    tag: 'MOBILE BASE',
    headline: truncate(headline, options),
    details: kept,
    severity,
  };
}

function previewBaseRaidUpdate(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const current = finiteNumber(data.current_health) ?? exactIntegerDigits(data.current_health) ?? 0;
  const max = finiteNumber(data.max_health) ?? exactIntegerDigits(data.max_health) ?? 0;
  const dpt = finiteNumber(data.damage_per_tick) ?? exactIntegerDigits(data.damage_per_tick) ?? 0;
  return headlinePreview('RAID', `${scalarOr(data.base_name, 'base')}: ${current}/${max} HP (-${dpt}/tick)`, options);
}

function previewBaseDestroyed(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const details: string[] = [];
  const wreckId = safeScalar(data.wreck_id);
  if (wreckId !== undefined) details.push(`Wreck ID for looting: ${wreckId}`);
  return detailPreview('BASE DESTROYED', `${scalarOr(data.base_name, 'base')} has been destroyed!`, details, options);
}

function previewScanResult(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const target = scalarOr(data.username, scalarOr(data.target_id, 'unknown'));
  if (data.success) {
    const revealed = stringList(data.revealed_info);
    const details: string[] = [];
    const shipClass = safeScalar(data.ship_class);
    if (shipClass !== undefined) details.push(`Ship: ${shipClass}`);
    const hull = safeScalar(data.hull);
    if (hull !== undefined) details.push(`Hull: ${hull}`);
    const shield = safeScalar(data.shield);
    if (shield !== undefined) details.push(`Shield: ${shield}`);
    const cloaked = safeScalar(data.cloaked);
    if (cloaked !== undefined) details.push(`Cloaked: ${cloaked}`);
    return detailPreview('SCAN', `Scan of ${target} revealed: ${revealed.join(', ')}`, details, options);
  }
  return headlinePreview('SCAN', `Scan of ${target} failed - insufficient scan power`, options);
}

function previewScanDetected(
  data: Record<string, unknown>,
  _notification: NormalizedNotification,
  options: ResolvedPreviewOptions,
): NotificationPreview {
  const revealed = stringList(data.revealed_info);
  return detailPreview(
    'SCANNED',
    `You were scanned by ${scalarOr(data.scanner_username, 'Unknown')} (${scalarOr(data.scanner_ship_class, 'unknown')})`,
    [`They learned: ${revealed.join(', ')}`],
    options,
  );
}

type TagColor = 'green' | 'green-bright' | 'red' | 'red-bright' | 'yellow' | 'cyan' | 'blue' | 'magenta';

export const tagColors: Readonly<Record<string, TagColor>> = {
  TRADE: 'yellow',
  FILL: 'yellow',
  GIFT: 'magenta',
  FRIEND: 'green',
  FACTION: 'magenta',
  WAR: 'red-bright',
  PEACE: 'green',
  TREATY: 'magenta',
  'MOBILE BASE': 'magenta',
  RAID: 'red',
  'BASE DESTROYED': 'red-bright',
  SCAN: 'cyan',
  SCANNED: 'yellow',
};

export const tagPrefixes: readonly { prefix: string; color: TagColor }[] = [{ prefix: 'CHAT', color: 'cyan' }];

export const byType: Readonly<Record<string, PreviewHandler>> = {
  chat_message: previewChatMessage,
  trade_offer_received: previewTradeOfferReceived,
  trade_complete: previewTradeComplete,
  trade_declined: previewTradeDeclined,
  trade_cancelled: previewTradeCancelled,
  exchange_fill: previewExchangeFill,
  gift_received: previewGiftReceived,
  friend_request: previewFriendRequest,
  friend_request_accepted: previewFriendRequestAccepted,
  friend_removed: previewFriendRemoved,
  friend_online: previewFriendOnline,
  friend_offline: previewFriendOffline,
  faction_invite: previewFactionInvite,
  faction_kick: previewFactionKick,
  faction_promote: previewFactionPromote,
  faction_withdraw_invite: previewFactionWithdrawInvite,
  faction_mobile_base_update: previewFactionMobileBaseUpdate,
  faction_war_declared: previewFactionWarDeclared,
  faction_treaty: previewFactionTreaty,
  faction_peace_proposal: previewFactionPeaceProposal,
  faction_peace_accepted: previewFactionPeaceAccepted,
  faction_alliance_proposal: previewFactionAllianceProposal,
  faction_alliance_formed: previewFactionAllianceFormed,
  faction_alliance_broken: previewFactionAllianceBroken,
  base_raid_update: previewBaseRaidUpdate,
  base_destroyed: previewBaseDestroyed,
  scan_result: previewScanResult,
  scan_detected: previewScanDetected,
};
