import { describe, expect, test } from 'bun:test';
import { renderStructuredResult } from './display';
import { formatNotificationMessage } from './display/notifications';
import {
  getNotificationsBattleDronesFixture,
  getNotificationsEmergencyChatFixture,
  getNotificationsExchangeFillFixture,
  getNotificationsFacilitiesFixture,
  getNotificationsFixture,
  getNotificationsObservationFixture,
  getNotificationsPersonnelAchievementsFixture,
  getNotificationsSupportFixture,
  getNotificationsTypedPayloadsFixture,
} from './display/notifications.fixtures';
import { truncateCell } from './display/tables';
import { UNSOLICITED_STATE_EVENTS } from './notification-events';
import {
  actionResultEventHeadline,
  formatActionResultDetails,
  formatInventoryPreview,
  formatNotificationPreview,
  formatOfflineCollapsedText,
  formatShipCountsLine,
  hasPreviewHandler,
  TAG_COLORS,
  TAG_PREFIXES,
  tableMessageFromPreview,
} from './notification-format-shared';
import { displayNotifications, formatNotification, NOTIFICATION_TYPES } from './notifications';
import { colorsForPlain } from './output-style';
import { loadOpenApiSpec, openapiNotificationMsgTypes } from './test-support/openapi-schema';

function stripAnsi(value: string): string {
  return value.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '');
}

function expectNoDiagnosticTokens(value: string): void {
  expect(value).not.toContain('NaN');
  expect(value).not.toContain('Infinity');
  expect(value).not.toContain('[object Object]');
  expect(value).not.toContain('undefined');
}

/** Nested JSON dump signatures that Policy 5 generic must never emit. */
function expectNoNestedJsonDump(value: string): void {
  expect(value).not.toMatch(/"hull"\s*:/);
  expect(value).not.toContain('nearby_players');
  expect(value).not.toMatch(/\{[^{}]*"id"\s*:/);
  expectNoDiagnosticTokens(value);
}

describe('notification formatting', () => {
  test.each([
    {
      name: 'chat message',
      notification: {
        type: 'chat',
        msg_type: 'chat_message',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { channel: 'local', sender: 'Marlowe', content: 'Fuel rescue inbound.' },
      },
      snippets: ['[CHAT:local]', 'Marlowe: Fuel rescue inbound.'],
    },
    {
      name: 'emergency chat message',
      notification: {
        type: 'chat',
        msg_type: 'chat_message',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          channel: 'emergency',
          sender: 'Phoenix',
          content:
            'MAYDAY: Phoenix is stranded at Sol Asteroid Belt in Sol with 0/120 fuel! Any pilots nearby, please help!',
          distress_type: 'fuel',
          mission_id: 'a3f9c21e8b04',
          system: 'Sol',
        },
      },
      snippets: [
        '[CHAT:emergency]',
        'fuel in Sol',
        'mission_id=a3f9c21e8b04',
        'Phoenix: MAYDAY:',
        'Use: mission accept id=a3f9c21e8b04',
      ],
    },
    {
      name: 'combat update',
      notification: {
        type: 'combat',
        msg_type: 'combat_update',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          attacker: 'raider',
          target: 'Marlowe',
          damage: 12,
          damage_type: 'laser',
          shield_hit: 8,
          hull_hit: 4,
          destroyed: true,
        },
      },
      snippets: ['[COMBAT]', 'raider hit Marlowe for 12 laser damage', 'DESTROYED'],
    },
    {
      name: 'mining yield',
      notification: {
        type: 'mining',
        msg_type: 'mining_yield',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { quantity: 5, resource_id: 'ore_iron', remaining: 42 },
      },
      snippets: ['[MINED]', '+5x ore_iron', '42 remaining at POI'],
    },
    {
      name: 'trade offer',
      notification: {
        type: 'trade',
        msg_type: 'trade_offer_received',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { from_name: 'Dockmaster', trade_id: 'trade_123', offer_credits: 250, request_credits: 100 },
      },
      snippets: ['[TRADE]', 'Offer from Dockmaster', 'Offering: 250 credits', 'trade accept trade_id=trade_123'],
    },
    {
      name: 'action error',
      notification: {
        type: 'action',
        msg_type: 'action_error',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { command: 'travel', tick: 77, message: 'drive offline' },
      },
      snippets: ['[ACTION FAILED]', 'travel failed (tick 77): drive offline'],
    },
    {
      name: 'market update',
      notification: {
        type: 'market',
        msg_type: 'market_update',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          base_id: 'haven_exchange',
          base_name: 'Haven Exchange',
          tick: 901337,
          items: [
            {
              item_id: 'ore_iron',
              item_name: 'Iron Ore',
              sell_orders: [{ price_each: 12, quantity: 40, source: 'station' }],
              buy_orders: [{ price_each: 9, quantity: 25 }],
            },
            {
              item_id: 'ore_copper',
              sell_orders: [],
              buy_orders: [],
            },
          ],
        },
      },
      // Pure PREVIEW_HANDLERS: table Message quality (first item + +N more).
      snippets: [
        '[MARKET]',
        'Haven Exchange (haven_exchange) tick 901337: 2 item updates',
        'Iron Ore sell 40 @ 12, buy 25 @ 9',
        '+1 more',
      ],
    },
    {
      name: 'unknown with message',
      notification: {
        type: 'mystery',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { message: 'Something happened.' },
      },
      snippets: ['[MYSTERY]', 'Something happened.'],
    },
    {
      name: 'unknown detail fallback',
      notification: {
        type: 'oddity',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { code: 'strange', count: 2 },
      },
      // Policy 5 scalar bag: preferred keys as key=value, no nested JSON dump.
      snippets: ['[ODDITY]', 'code=strange', 'count=2'],
    },
  ])('$name', ({ name, notification, snippets }) => {
    const output = stripAnsi(formatNotification(notification).join('\n'));
    for (const snippet of snippets) {
      expect(output).toContain(snippet);
    }
    if (name === 'market update') {
      expect(output).not.toContain('Iron Ore (');
    }
  });

  const knownCases: Array<{ msgType: string; data: Record<string, unknown>; snippets: string[] }> = [
    {
      msgType: 'achievement_unlocked',
      data: {
        achievements: [
          {
            id: 'first_blood',
            name: 'First Blood',
            category: 'combat',
            description: 'Destroy another ship.',
            points: 10,
            share_url: 'https://spacemolt.com/a/first_blood',
          },
        ],
      },
      snippets: ['[ACHIEVEMENT]', 'Achievement unlocked: First Blood', '10 pts', 'Use: get_achievements'],
    },
    {
      msgType: 'action_error',
      data: { command: 'travel', tick: 7, message: 'blocked' },
      snippets: ['[ACTION FAILED]', 'travel failed'],
    },
    {
      msgType: 'action_result',
      data: { command: 'mine', tick: 7, result: { message: 'Mined ore.' } },
      snippets: ['[ACTION RESULT]', 'mine completed', 'Mined ore.'],
    },
    {
      msgType: 'action_result_summary',
      data: {
        count: 18,
        commands: { jump: 12, undock: 1, storage: 1 },
        latest_tick: 1434000,
        latest_command: 'jump',
        latest_message: 'jumped → Alfirk',
      },
      snippets: [
        '[ACTION RESULTS]',
        '18 action results summarized',
        'jump×12',
        'undock×1',
        'storage×1',
        'latest tick 1434000',
        'latest jump',
        'latest: jumped → Alfirk',
      ],
    },
    {
      msgType: 'arena_challenge',
      data: {
        event: 'received',
        challenger_name: 'Kestrel',
        challenged_name: 'Marlowe',
        challenge_id: 'c1',
        poi_id: 'arena',
        max_side_size: 1,
        expires_tick: 9,
      },
      snippets: [
        '[ARENA]',
        'Kestrel challenged you to an arena match',
        'solo at arena · expires tick 9',
        'Use: arena accept | arena decline',
      ],
    },
    {
      msgType: 'arena_objective',
      data: {
        event: 'wave_arrived',
        battle_id: 'battle-1',
        challenge_id: 'first_blood',
        wave_name: 'Second Line',
        message: 'Second Line has entered the ring.',
        enemies: [
          { npc_id: 'npc-1', name: 'Ring Runner', ship_class: 'ring_runner', flees: true },
          { npc_id: 'npc-2', name: 'Ring Cleaver 1', ship_class: 'ring_cleaver', flees: false },
        ],
      },
      snippets: [
        '[ARENA]',
        'Wave arrived: Second Line',
        'Ring Runner (ring_runner, flees)',
        'Ring Cleaver 1 (ring_cleaver)',
      ],
    },
    {
      msgType: 'system_progress_summary',
      data: {
        count: 10,
        actions: { jump: 10 },
        latest_action: 'jump',
        latest_destination: 'alfirk',
        latest_arrival_tick: 1433966,
      },
      snippets: [
        '[SYSTEM]',
        '10 travel progress updates summarized',
        'jump×10',
        'latest jump → alfirk',
        'arrival tick 1433966',
      ],
    },
    {
      msgType: 'base_destroyed',
      data: { base_name: 'Outpost', wreck_id: 'wreck_1' },
      snippets: ['[BASE DESTROYED]', 'Outpost', 'wreck_1'],
    },
    {
      msgType: 'base_raid_update',
      data: { base_name: 'Outpost', current_health: 80, max_health: 100, damage_per_tick: 5 },
      snippets: ['[RAID]', 'Outpost: 80/100 HP'],
    },
    {
      msgType: 'battle_alert',
      data: {
        battle_id: 'battle-42',
        system_id: 'sol',
        message: 'Battle underway in Sol',
        sides: [
          { side_id: 1, player_count: 2 },
          { side_id: 2, player_count: 3 },
        ],
        participants: [{ player_id: 'p-stub', username: 'StubPilot', side_id: 1, zone: 'alpha' }],
      },
      snippets: ['[BATTLE]', 'Battle underway in Sol', 'ID: battle-42', '2v3'],
    },
    {
      msgType: 'battle_damage',
      data: { attacker: 'Alpha', target: 'Beta', damage: 3 },
      snippets: ['[BATTLE]', 'Alpha hit Beta for 3 damage'],
    },
    { msgType: 'battle_ended', data: { message: 'Victory' }, snippets: ['[BATTLE]', 'Battle ended! Victory'] },
    {
      msgType: 'battle_feed_update',
      data: {
        tick: 12,
        updates: [
          {
            event: 'started',
            battle: {
              battle_id: 'battle_1',
              system_name: 'Sol',
              system_id: 'sol',
              your_ships: [{ name: 'Marlowe', kind: 'player', status: 'fighting', own: true }],
            },
          },
        ],
      },
      snippets: [
        '[BATTLE]',
        '1 battle update',
        '(tick 12)',
        'started battle_1 in Sol',
        'Marlowe (player, fighting, own)',
      ],
    },
    { msgType: 'battle_joined', data: { username: 'Marlowe' }, snippets: ['[BATTLE]', 'Marlowe joined'] },
    { msgType: 'battle_left', data: { username: 'Marlowe' }, snippets: ['[BATTLE]', 'Marlowe left'] },
    {
      msgType: 'battle_started',
      data: { battle_id: 'battle_1' },
      snippets: ['[BATTLE]', 'Battle started! ID: battle_1'],
    },
    {
      msgType: 'battle_update',
      data: { tick: 9, message: 'shields holding' },
      snippets: ['[BATTLE]', 'Battle tick 9', 'shields holding'],
    },
    {
      msgType: 'chat_message',
      data: { channel: 'local', sender: 'Marlowe', content: 'Docking.' },
      snippets: ['[CHAT:local]', 'Marlowe: Docking.'],
    },
    {
      msgType: 'cloak',
      data: { message: 'Emergency cloak engaged for 15 ticks', enabled: true, cloak_strength: 1 },
      snippets: ['[CLOAK]', 'Emergency cloak engaged for 15 ticks', 'strength 1'],
    },
    {
      msgType: 'combat_update',
      data: { attacker: 'raider', target: 'ship', damage: 4, damage_type: 'laser' },
      snippets: ['[COMBAT]', 'raider hit ship for 4 laser damage'],
    },
    {
      msgType: 'complete_mission',
      data: {
        mission_id: 'distress-1',
        mission_title: 'Mayday at Cloudbank',
        rewards: { credits: 500, skill_xp: { mining: 40 } },
      },
      snippets: ['[MISSION]', 'Mission complete: Mayday at Cloudbank — 500 cr, XP: mining×40'],
    },
    {
      msgType: 'drone_adrift',
      data: {
        drone_id: 'drone_1',
        owner_id: 'player_1',
        drone_type: 'survey',
        system_id: 'sol',
        poi_id: 'earth',
      },
      snippets: [
        '[DRONE]',
        'survey drone is adrift at earth in sol',
        'ID: drone_1',
        'drone get drone_id=drone_1',
        'drone recall drone_id=drone_1',
      ],
    },
    {
      msgType: 'drone_destroyed',
      data: { drone_type: 'combat', drone_id: 'drone_1' },
      snippets: ['[DRONE]', 'combat drone was destroyed', 'drone_1'],
    },
    {
      msgType: 'drone_scan',
      data: {
        drone_id: 'drone-1',
        poi_id: 'sol_cloudbank',
        players: [
          { id: 'p1', username: 'Ada', faction_id: 'fac_1', hull_pct: 72 },
          { id: 'p2', username: 'Wisp', faction_id: 'fac_2', hull_pct: 40 },
        ],
      },
      snippets: [
        '[DRONE]',
        'Scout scan at sol_cloudbank',
        'Ada (72% hull) · Wisp (40% hull)',
        'Use: drone get drone_id=drone-1',
      ],
    },
    {
      msgType: 'drone_survey',
      data: {
        drone_id: 'drone-1',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        poi_name: 'Cloudbank',
        resources: [
          { resource_id: 'ore_iron', richness: 42, remaining: 750 },
          { resource_id: 'ice', richness: 10, remaining: -1 },
        ],
      },
      snippets: [
        '[DRONE]',
        'Survey of Cloudbank (sol_cloudbank) in sol',
        'ore_iron richness 42, 750 left',
        'ice richness 10, unlimited',
        'Use: drone get drone_id=drone-1',
      ],
    },
    {
      msgType: 'drone_update',
      data: { drone_type: 'combat', damage: 6, target_id: 'pirate' },
      snippets: ['[DRONE]', 'combat drone dealt 6 damage'],
    },
    {
      msgType: 'emergency_warp_stabilizer',
      data: {},
      snippets: ['[WARP]', 'Emergency Warp Stabilizer fired'],
    },
    {
      msgType: 'error',
      data: { code: 'combat_interrupt', message: 'Mining interrupted by combat.' },
      snippets: ['[ERROR]', 'combat_interrupt: Mining interrupted by combat.'],
    },
    {
      msgType: 'exchange_fill',
      data: {
        type: 'sell_filled',
        order_id: 'ord_resting_1',
        base_id: 'haven_exchange',
        item_id: 'ore_iron',
        item_name: 'Iron Ore',
        quantity: 12,
        price_each: 1500,
        total: 18000,
      },
      snippets: ['[FILL]', 'Sell filled', 'Iron Ore', '1,500cr', '18,000cr', 'haven_exchange', 'order_id='],
    },
    {
      msgType: 'faction_alliance_broken',
      data: {
        by_faction_id: 'fac_1',
        by_faction_name: 'Wardens',
        by_faction_tag: 'WRD',
        message: 'Wardens broke the alliance.',
      },
      snippets: ['[FACTION]', 'Wardens broke the alliance.'],
    },
    {
      msgType: 'faction_alliance_formed',
      data: {
        with_faction_id: 'fac_1',
        with_faction_name: 'Wardens',
        with_faction_tag: 'WRD',
        message: 'Alliance formed with Wardens.',
      },
      snippets: ['[FACTION]', 'Alliance formed with Wardens.'],
    },
    {
      msgType: 'faction_alliance_proposal',
      data: {
        from_faction_id: 'fac_1',
        from_faction_name: 'Wardens',
        from_faction_tag: 'WRD',
        message: 'Wardens have proposed an alliance.',
      },
      snippets: ['[FACTION]', 'Wardens have proposed an alliance.'],
    },
    {
      msgType: 'faction_invite',
      data: { faction_name: 'Wardens', faction_id: 'fac_1' },
      snippets: ['[FACTION]', 'Wardens', 'faction join faction_id=fac_1', 'faction decline_invite faction_id=fac_1'],
    },
    {
      msgType: 'faction_kick',
      data: { faction_name: 'Wardens', kicked_by: 'Ada' },
      snippets: ['[FACTION]', 'Kicked from Wardens by Ada'],
    },
    {
      msgType: 'faction_mobile_base_update',
      data: {
        event: 'jump_arrived',
        message: 'Civitas has arrived in sol.',
        mobile_base: null,
      },
      snippets: ['MOBILE BASE', 'Use: faction get_mobile_base'],
    },
    {
      msgType: 'faction_peace_accepted',
      data: {
        faction_id: 'fac_1',
        faction_name: 'Wardens',
        message: 'Wardens accepted peace.',
      },
      snippets: ['[PEACE]', 'Wardens accepted peace.'],
    },
    {
      msgType: 'faction_peace_proposal',
      data: {
        from_faction_id: 'fac_1',
        from_faction_name: 'Wardens',
        terms: 'truce',
        message: 'Wardens have proposed peace.',
      },
      snippets: ['[PEACE]', 'Wardens have proposed peace.', 'Terms: truce'],
    },
    {
      msgType: 'faction_promote',
      data: { faction_name: 'Wardens', old_role: 'member', new_role: 'officer', promoted_by: 'Ada' },
      snippets: ['[FACTION]', 'Role changed: Wardens, member → officer, by Ada'],
    },
    {
      msgType: 'faction_treaty',
      data: {
        event: 'proposed',
        treaty_id: 'treaty_1',
        kind: 'treaty',
        name: 'Harbor Pact',
        status: 'proposed',
        message: 'Wardens proposed a treaty.',
      },
      snippets: [
        '[TREATY]',
        'Wardens proposed a treaty.',
        'event: proposed',
        'kind: treaty',
        'status: proposed',
        'name: Harbor Pact',
        'Use: faction treaty_view treaty_id=treaty_1',
      ],
    },
    {
      msgType: 'faction_war_declared',
      data: {
        aggressor_faction_id: 'fac_raiders',
        aggressor_faction_name: 'Raiders',
        defender_faction_id: 'fac_wardens',
        defender_faction_name: 'Wardens',
        message: 'Raiders declared war on Wardens.',
        reason: 'territory',
      },
      snippets: ['[WAR]', 'Raiders declared war on Wardens.', 'Reason: territory'],
    },
    {
      msgType: 'faction_withdraw_invite',
      data: { faction_id: 'fac_1', faction_name: 'Wardens', withdrawn_by: 'Ada' },
      snippets: ['[FACTION]', 'Invite withdrawn: Wardens (fac_1), by Ada'],
    },
    {
      msgType: 'facility_reclaimed',
      data: {
        base_id: 'earth_station',
        base_name: 'Earth Station',
        message: 'Unpaid facilities were repossessed.',
        facilities: ['Workshop', 'Recycler', 'Hangar'],
        faction_id: 'fac_wardens',
      },
      snippets: [
        '[FACILITY]',
        'Unpaid facilities were repossessed.',
        'Earth Station (earth_station)',
        'faction fac_wardens',
        'Repossessed: Workshop, Recycler, Hangar',
      ],
    },
    {
      msgType: 'facility_rent_warning',
      data: {
        base_id: 'earth_station',
        base_name: 'Earth Station',
        message: 'Rent is overdue on your facilities.',
        credits_owed: 12000,
        facilities_behind: 2,
        missed_cycles: 3,
        grace_cycles: 260,
      },
      snippets: [
        '[RENT]',
        'Rent is overdue on your facilities.',
        'Earth Station (earth_station)',
        '12,000cr owed',
        '3 cycles missed',
        '2 facilities behind',
      ],
    },
    {
      msgType: 'fleet',
      data: {
        action: 'fleet_member_died',
        message: 'FleetPilot was destroyed and has left the fleet.',
        player_name: 'FleetPilot',
      },
      snippets: ['[FLEET]', 'FleetPilot was destroyed and has left the fleet.'],
    },
    {
      msgType: 'fleet_disbanded',
      data: {},
      snippets: ['[FLEET]', 'Fleet disbanded'],
    },
    { msgType: 'fleet_dock', data: {}, snippets: ['[FLEET]', 'Fleet docked'] },
    {
      msgType: 'fleet_kicked',
      data: {},
      snippets: ['[FLEET]', 'You were kicked from the fleet'],
    },
    { msgType: 'friend_offline', data: { username: 'Marlowe' }, snippets: ['[FRIEND]', 'Marlowe went offline'] },
    { msgType: 'friend_online', data: { username: 'Marlowe' }, snippets: ['[FRIEND]', 'Marlowe is now online'] },
    { msgType: 'friend_removed', data: { username: 'Marlowe' }, snippets: ['[FRIEND]', 'Marlowe removed you'] },
    {
      msgType: 'friend_request',
      data: { from_name: 'Marlowe' },
      snippets: ['[FRIEND]', 'Marlowe sent you a friend request'],
    },
    {
      msgType: 'friend_request_accepted',
      data: { from_name: 'Marlowe' },
      snippets: ['[FRIEND]', 'Marlowe accepted your friend request'],
    },
    { msgType: 'mining_yield', data: { quantity: 2, resource_id: 'ore_iron' }, snippets: ['[MINED]', '+2x ore_iron'] },
    {
      msgType: 'mobile_capital_transit',
      data: {},
      snippets: ['[TRANSIT]', 'Mobile Capital jumped'],
    },
    {
      msgType: 'observation_update',
      data: {
        poi_id: 'sol_cloudbank',
        system_id: 'sol',
        tick: 901500,
        unknown_signature: false,
        pirates_changed: [{ pirate_id: 'pirate-1', name: 'Corsair', faction_name: 'Admiral Kael' }],
      },
      snippets: [
        '[OBSERVATION]',
        'Observation at sol_cloudbank in sol (tick 901500): 1 changed, 0 departed',
        'Pirates — changed 1: Corsair [pirate-1] (Admiral Kael)',
      ],
    },
    {
      msgType: 'ok',
      data: {
        action: 'fleet_dock',
        message: 'Your fleet has docked.',
        base: 'Sol Central',
        base_id: 'confederacy_central_command',
      },
      snippets: ['[FLEET]', 'Your fleet has docked — Sol Central (confederacy_central_command)'],
    },
    {
      msgType: 'market_update',
      data: {
        base_id: 'haven_exchange',
        base_name: 'Haven Exchange',
        tick: 901337,
        items: [
          {
            item_id: 'ore_iron',
            item_name: 'Iron Ore',
            sell_orders: [{ price_each: 12, quantity: 40 }],
            buy_orders: [{ price_each: 9, quantity: 25 }],
          },
        ],
      },
      snippets: ['[MARKET]', 'Haven Exchange', '1 item update', 'Iron Ore', 'sell 40 @ 12', 'buy 25 @ 9'],
    },
    {
      msgType: 'crafting_summary',
      data: {
        count: 48,
        latest_tick: 901337,
        jobs: 2,
        rental_jobs: 1,
        escrowed_credits: 300,
        latest_message: 'Crafting fuel cells.',
      },
      snippets: [
        '[CRAFTING]',
        '48 crafting progress updates summarized',
        'latest tick 901337',
        '2 active jobs',
        '1 on rented facility',
        '300cr still escrowed',
        'latest: Crafting fuel cells.',
      ],
    },
    {
      msgType: 'crafting_update',
      data: {
        tick: 901338,
        jobs: [
          {
            job_id: 'rental-job',
            recipe: 'Assemble Power Cell',
            external: true,
            escrowed_credits: 300,
            runs_remaining: 2,
            completed: false,
          },
        ],
      },
      // Pure PREVIEW_HANDLER table Message: "1 job tick 901338: recipe, rental, …"
      snippets: ['[CRAFTING]', '1 job tick 901338', 'Assemble Power Cell', 'rental', '300cr escrowed', '2 runs left'],
    },
    {
      msgType: 'pilotless_ship',
      data: { player_username: 'Marlowe', ship_class: 'hauler', ticks_remaining: 3 },
      snippets: ['[PILOTLESS]', "Marlowe's hauler", 'Vulnerable for 3 ticks'],
    },
    {
      msgType: 'pirate_combat',
      data: { damage: 8, destroyed: true },
      snippets: ['[PIRATES]', 'Pirate dealt 8 damage', 'YOU WERE DESTROYED'],
    },
    {
      msgType: 'pirate_destroyed',
      data: { pirate_name: 'Corsair', pirate_role: 'raider', loot: { credits: 10 } },
      snippets: ['[PIRATES]', 'Corsair destroyed!', 'Loot: 1 item: credits×10', 'Role: raider'],
    },
    {
      msgType: 'pirate_radio',
      data: {
        pirate_name: 'Admiral Kael',
        source_system: 'sol',
        source_poi: 'sol_belt',
        faction_name: 'Corsair',
        event_key: 'raid_commit',
        message: 'Cut the hauler out.',
        category: 'tactical',
        editorial_class: 'tactical',
        speaker_category: 'actor',
        reason_code: 'premium_cargo',
      },
      snippets: [
        '[PIRATE RADIO]',
        'Admiral Kael',
        'raid_commit',
        'Cut the hauler out.',
        'Crew: Corsair (actor) at sol_belt (sol)',
        'Class: tactical',
        'reason=premium_cargo',
      ],
    },
    { msgType: 'pirate_spawn', data: { num_pirates: 2 }, snippets: ['[PIRATES]', '2 pirate(s) appeared'] },
    { msgType: 'pirate_warning', data: { message: 'Incoming' }, snippets: ['[PIRATES]', 'Incoming'] },
    {
      msgType: 'passenger_stranded',
      data: {},
      snippets: ['[STRANDED]', 'Carrier lost — you were stranded'],
    },
    {
      msgType: 'pathfinder_storm',
      data: { deflected: true, message: 'Pushed off the plotted bearing.' },
      snippets: ['[STORM]', 'Pushed off the plotted bearing.', 'Deflected: true; Use: get_location'],
    },
    {
      msgType: 'personnel_update',
      data: {
        action: 'treatment',
        ship_id: 'ship-1',
        source_player_id: 'player-marlowe',
        source_username: 'Marlowe',
        crew_capacity: 8,
        marine_capacity: 4,
        crew_treated: 2,
        marines_treated: 1,
        personnel: {
          version: 3,
          fit_crew: 6,
          injured_crew: 0,
          fit_marines: 4,
          injured_marines: 0,
        },
      },
      snippets: [
        '[PERSONNEL]',
        'Marlowe treated your crew',
        '2 crew treated, 1 marines treated',
        'crew 6/8 fit',
        'marines 4/4 fit',
      ],
    },
    {
      msgType: 'player_died',
      data: { killer_name: 'Raider', respawn_base: 'home' },
      snippets: ['[DEATH]', 'Destroyed by Raider', 'Respawned at: home'],
    },
    {
      msgType: 'player_kill',
      data: { victim: 'Raider', bounty: 50, wreck_id: 'wreck_1' },
      snippets: ['[KILL]', 'You destroyed Raider!', 'wreck wreck_1', 'Bounty: 50 credits'],
    },
    {
      msgType: 'poi_arrival',
      data: { clan_tag: 'SOL', username: 'Marlowe', poi_name: 'Earth' },
      snippets: ['[ARRIVAL]', '[SOL] Marlowe has arrived at Earth'],
    },
    {
      msgType: 'poi_departure',
      data: { clan_tag: 'SOL', username: 'Marlowe', poi_name: 'Earth' },
      snippets: ['[DEPARTURE]', '[SOL] Marlowe has departed from Earth'],
    },
    {
      msgType: 'prize_update',
      data: {
        prize_id: 'prize-1',
        ship_id: 'ship-recover-1',
        ship_class: 'frigate',
        ship_name: 'Captured Lark',
        status: 'in_transit',
        wait_reason: 'no_fuel',
        destination_base_id: 'earth_station',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize recovery stopped: fuel empty',
      },
      snippets: [
        '[PRIZE]',
        'Prize prize-1',
        'Captured Lark',
        'in transit',
        '(no_fuel)',
        'sol_cloudbank (sol)',
        'service_prize prize_id=prize-1',
      ],
    },
    {
      msgType: 'police_combat',
      data: { damage: 12, destroyed: true },
      snippets: ['[POLICE]', 'Police drone dealt 12 damage', 'YOU WERE DESTROYED'],
    },
    { msgType: 'police_spawn', data: { num_drones: 3 }, snippets: ['[POLICE]', '3 police drone(s) arrived'] },
    {
      msgType: 'police_warning',
      data: { message: 'Contraband', police_level: 2, response_ticks: 5 },
      snippets: ['[POLICE]', 'Contraband', 'Security level: 2'],
    },
    { msgType: 'queue_cleared', data: { reason: 'manual' }, snippets: ['[QUEUE]', 'Action queue cleared: manual'] },
    {
      msgType: 'ranch_poached',
      data: {
        ranch_id: 'ranch-ada-1',
        ranch_name: "Ada's Ranch",
        species_id: 'space_cattle',
        species_name: 'space cattle',
        poi_id: 'sol_cloudbank',
        poi_name: 'Cloudbank',
        system_id: 'sol',
        killer_id: 'player-raider',
        killer_name: 'Raider',
        herd_left: 12,
        message: "Raider poached space cattle at Ada's Ranch.",
      },
      snippets: [
        '[RANCH]',
        "Raider poached space cattle at Ada's Ranch.",
        'herd left 12',
        'Cloudbank (sol_cloudbank), sol',
      ],
    },
    {
      msgType: 'reconnected',
      data: { message: 'Back online', was_pilotless: true, ticks_remaining: 2 },
      snippets: ['[RECONNECTED]', 'Back online', 'recovered with 2 ticks'],
    },
    {
      msgType: 'refueled_by',
      data: {
        source_player_id: 'player-alice',
        source_username: 'Alice',
        fuel: 12,
        fuel_now: 40,
        fuel_max: 50,
      },
      snippets: ['[REFUEL]', 'Alice refueled you +12 (40/50)'],
    },
    {
      msgType: 'repaired_by',
      data: {
        source_player_id: 'player-alice',
        source_username: 'Alice',
        repaired: 8,
        hull: 92,
        max_hull: 100,
      },
      snippets: ['[REPAIR]', 'Alice repaired you +8 (92/100)'],
    },
    {
      msgType: 'scan_detected',
      data: { scanner_username: 'Marlowe', scanner_ship_class: 'scout', revealed_info: ['hull'] },
      snippets: ['[SCANNED]', 'Marlowe', 'They learned: hull'],
    },
    {
      msgType: 'scan_result',
      data: { username: 'Raider', success: true, revealed_info: ['hull'], ship_class: 'fighter' },
      snippets: ['[SCAN]', 'Scan of Raider revealed: hull', 'Ship: fighter'],
    },
    {
      msgType: 'server_restart_warning',
      data: {
        message: 'Server restart in 60 seconds. Finish or park in-flight actions.',
        seconds_until_restart: 60,
        target_version: '0.574.0',
      },
      snippets: [
        '[SYSTEM]',
        'Server restart in 60s (0.574.0)',
        'Server restart in 60 seconds. Finish or park in-flight actions.',
      ],
    },
    {
      msgType: 'ship_commission_complete',
      data: {
        tick: 901400,
        commission_id: 'commission-1',
        ship_id: 'ship-42',
        ship_class: 'prospector',
        ship_name: 'Prospector',
        base_id: 'earth_station',
        base_name: 'Earth Station',
      },
      snippets: [
        '[SHIP READY]',
        'Commission commission-1',
        'Prospector (prospector)',
        'ship ship-42',
        'Earth Station (earth_station)',
      ],
    },
    {
      msgType: 'ship_captured',
      data: {
        battle_id: 'battle-42',
        tick: 901800,
        boarding_operation_id: 'board-1',
        captor_id: 'player-1',
        captor_username: 'Marlowe',
        former_owner_id: 'pirate-1',
        former_owner_username: 'Corsair-7',
        ship_id: 'ship-skiff-1',
        ship_class: 'skiff',
      },
      snippets: ['[CAPTURE]', 'Marlowe captured skiff from Corsair-7'],
    },
    {
      // Assumed keys (aligned with ShippingActiveContract / InspectPackageShipment —
      // NOT schema-verified; no Notification_shipment_overdue in OpenAPI).
      msgType: 'shipment_overdue',
      data: {
        shipment_id: 'shipment-late-1',
        destination_name: 'Nova Central',
        ticks_to_recovery_deadline: 2400,
        late_fee_if_delivered_now: 400,
      },
      snippets: [
        '[FREIGHT OVERDUE]',
        'Overdue:',
        'shipment shipment-late-1',
        '→ Nova Central',
        '2,400 ticks left',
        'late fee 400 cr',
      ],
    },
    {
      msgType: 'skill_level_up',
      data: { skill_id: 'mining', new_level: 3, xp_gained: 50 },
      snippets: ['[LEVEL UP]', 'mining is now level 3', '+50 XP'],
    },
    {
      msgType: 'skill_xp_gain',
      data: { skill_id: 'mining', xp_gained: 5, current_xp: 10, next_level_xp: 20 },
      snippets: ['[XP]', '+5 XP in mining', '10/20'],
    },
    {
      msgType: 'station_repaired',
      data: { base_id: 'earth_station', base_name: 'Earth Station', system_id: 'sol' },
      snippets: ['[STATION]', 'Earth Station is back in service', 'in sol'],
    },
    {
      msgType: 'system',
      data: { type: 'gameplay_tip', message: 'Use scanners.' },
      snippets: ['[TIP]', 'Use scanners.'],
    },
    {
      msgType: 'gift_received',
      data: {
        sender: 'Alice',
        sender_id: 'player-alice-9',
        timestamp: '1999-01-01T00:00:00.000Z',
        message: 'thanks for the ore',
        base_id: 'haven_exchange',
        credits: 1500,
        items: [
          { item_id: 'ore_iron', name: 'Iron Ore', quantity: 10 },
          { item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 2 },
        ],
        ships: [
          {
            ship_id: 'ship-uuid-should-hide',
            class_id: 'dust_devil',
            class_name: 'Dust Devil',
            custom_name: 'Manny',
          },
        ],
      },
      snippets: [
        '[GIFT]',
        'Gift from Alice',
        'at haven_exchange',
        '1500 credits',
        'Iron Ore×10',
        'Dust Devil "Manny"',
        'Note: thanks',
      ],
    },
    {
      msgType: 'hazard_warning',
      data: {
        poi_id: 'sol_scar',
        poi_name: 'Scar Belt',
        hazard: { type: 'scar_dust', severity: 4 },
        hull: 25,
        max_hull: 100,
        dose_pct: 25,
        message: 'Leave or the hull is lost.',
      },
      snippets: [
        '[HAZARD]',
        'Leave or the hull is lost.',
        'POI: Scar Belt',
        'Hazard: scar_dust 4',
        'Hull: 25',
        'Max hull: 100',
        'Dose: 25%',
      ],
    },
    {
      msgType: 'hold_update',
      data: {
        event: 'started',
        holder_id: 'player-1',
        holder_name: 'Marlowe',
        target_id: 'player-2',
        target_name: 'Ada',
        source: 'toll',
        trade_id: 'trade-9',
        start_tick: 1200,
        message: 'Marlowe holds Ada.',
      },
      snippets: [
        '[HOLD]',
        'Hold started: Marlowe (player-1) on Ada (player-2), toll',
        'Marlowe holds Ada.',
        'trade trade-9',
        'start tick 1,200',
      ],
    },
    {
      msgType: 'location_update',
      data: {
        system_id: 'sol',
        poi_id: 'sol_haven',
        poi_name: 'Haven',
        message: 'Moved to a safe POI.',
      },
      snippets: ['[LOCATION]', 'Moved to a safe POI.', 'poi_name: Haven', 'poi_id: sol_haven', 'system_id: sol'],
    },
    { msgType: 'trade_cancelled', data: { trade_id: 'trade_1' }, snippets: ['[TRADE]', 'Trade cancelled', 'trade_1'] },
    {
      msgType: 'trade_complete',
      data: { partner_name: 'Marlowe' },
      snippets: ['[TRADE]', 'Trade completed with Marlowe'],
    },
    { msgType: 'trade_declined', data: { from_name: 'Marlowe' }, snippets: ['[TRADE]', 'Trade declined by Marlowe'] },
    {
      msgType: 'trade_offer_received',
      data: { from_name: 'Dockmaster', trade_id: 'trade_1', offer_credits: 5 },
      snippets: ['[TRADE]', 'Offer from Dockmaster', 'Offering: 5 credits', 'trade accept trade_id=trade_1'],
    },
    { msgType: 'version_info', data: { version: '2.0.0' }, snippets: ['[VERSION]', 'Server version: 2.0.0'] },
  ];

  test('known notification cases cover every formatter', () => {
    expect(knownCases.map((entry) => entry.msgType).sort()).toEqual(NOTIFICATION_TYPES);
  });

  test.each(knownCases)('formats known notification type $msgType', ({ msgType, data, snippets }) => {
    const output = stripAnsi(
      formatNotification({
        type: msgType,
        msg_type: msgType,
        timestamp: '2026-05-18T12:00:00.000Z',
        data,
      }).join('\n'),
    );

    for (const snippet of snippets) {
      expect(output).toContain(snippet);
    }

    if (msgType === 'ship_captured') {
      expect(output).not.toContain('get_nearby');
      expect(output).not.toContain('claim_prize');
    }
    if (msgType === 'market_update') {
      expect(output).not.toContain('Iron Ore (');
    }
  });

  test('formats a plain line for a missing timestamp', () => {
    const output = stripAnsi(
      formatNotification({
        type: 'system',
        msg_type: 'system',
        data: { message: 'Status nominal.' },
      } as unknown as Parameters<typeof formatNotification>[0]).join('\n'),
    );

    expect(output).toContain('[unknown time]');
  });

  test('formats ship_captured with prize fields as origin plus claim_prize', () => {
    const output = stripAnsi(
      formatNotification({
        type: 'combat',
        msg_type: 'ship_captured',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          battle_id: 'battle-42',
          tick: 901800,
          boarding_operation_id: 'board-1',
          captor_id: 'player-1',
          captor_username: 'Marlowe',
          former_owner_id: 'pirate-1',
          former_owner_username: 'Corsair-7',
          ship_id: 'ship-skiff-1',
          ship_class: 'skiff',
          prize_id: 'prize-1',
          prize_poi_id: 'sol_cloudbank',
          prize_poi_name: 'Cloudbank',
          prize_system_id: 'sol',
          prize_system_name: 'Sol',
        },
      }).join('\n'),
    );

    expect(output).toContain('[CAPTURE]');
    expect(output).toContain('Marlowe captured skiff from Corsair-7');
    expect(output).toContain('Cloudbank');
    expect(output).toContain('claim_prize prize_id=');
    expect(output).not.toContain('get_nearby');
  });

  test('malformed ship commission receipt falls back without diagnostic tokens', () => {
    const output = stripAnsi(
      formatNotification({
        type: 'system',
        msg_type: 'ship_commission_complete',
        timestamp: '2026-07-17T20:00:00.000Z',
        data: {
          commission_id: 'commission-only',
          ship_id: { malformed: true },
          ship_name: Number.NaN,
        },
      }).join('\n'),
    );

    // Typed PREVIEW_HANDLER returns null (no receipt); pure registry falls through
    // to Policy 5 scalar bag. Never dump nested ship_id as JSON.
    expect(output).toContain('commission_id=commission-only');
    expect(output).not.toContain('malformed');
    expectNoDiagnosticTokens(output);
    expectNoNestedJsonDump(output);
  });

  test('crafting summary formatter omits malformed numeric and object fields', () => {
    const output = stripAnsi(
      formatNotification({
        type: 'crafting',
        msg_type: 'crafting_summary',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: {
          count: Number.NaN,
          jobs: Number.POSITIVE_INFINITY,
          latest_tick: { bad: true },
          latest_message: { text: 'bad' },
        },
      }).join('\n'),
    );

    expect(output).toContain('0 crafting progress updates summarized');
    expect(output).not.toContain('NaN');
    expect(output).not.toContain('Infinity');
    expect(output).not.toContain('[object Object]');
    expect(output).not.toContain('latest tick');
    expect(output).not.toContain('latest:');
  });

  test('crafting summary formatter handles non-object data defensively', () => {
    const output = stripAnsi(
      formatNotification({
        type: 'crafting',
        msg_type: 'crafting_summary',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: null,
      } as unknown as Parameters<typeof formatNotification>[0]).join('\n'),
    );

    expect(output).toContain('[CRAFTING]');
    expectNoDiagnosticTokens(output);
  });

  test('action_result omits bulky ship and location payloads', () => {
    const notification = {
      type: 'action_result',
      msg_type: 'action_result',
      timestamp: '2026-07-24T19:05:05.000Z',
      data: {
        command: 'undock',
        tick: 1433948,
        result: {
          ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
          location: {
            system_name: 'Nova Terra',
            nearby_players: [{ username: 'ILC Knurl' }, { username: 'Cody' }],
            nearby_player_count: 88,
          },
          details: { action: 'undock' },
        },
      },
    };
    const output = stripAnsi(formatNotification(notification).join('\n'));

    expect(output).toContain('[ACTION RESULT]');
    expect(output).toContain('undock completed');
    expect(output).toContain('undock');
    expect(output).not.toContain('nearby_players');
    expect(output).not.toContain('ILC Knurl');
    expect(output).not.toContain('"hull":130');
    expect(output).not.toContain('Dust Devil');
    expectNoNestedJsonDump(output);

    // Pure preview path (PREVIEW_HANDLERS) matches inline compact form.
    expect(hasPreviewHandler('action_result')).toBe(true);
    const preview = formatNotificationPreview(notification);
    expect(preview.tag).toBe('ACTION RESULT');
    expect(preview.headline).toContain('undock completed');
    expect(preview.headline).toContain('1433948');
    expect(preview.details.join(' ')).toContain('undock');
    expectNoNestedJsonDump(preview.headline);
    expectNoNestedJsonDump(preview.details.join('\n'));
    expect(preview.omittedHint).toBeDefined();
    expect(stripAnsi(formatNotification(notification, { verbose: true, plain: true }).join('\n'))).toContain(
      'omitted: ship, location',
    );
  });

  test('action_result auto_docked preview includes compact Docked at line without nested dumps', () => {
    const notification = {
      type: 'action_result',
      msg_type: 'action_result',
      timestamp: '2026-07-24T19:05:05.000Z',
      data: {
        command: 'storage_deposit',
        tick: 1433948,
        auto_docked: true,
        result: {
          message: 'Deposited 12 Iron Ore into personal storage.',
          ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
          location: {
            system_id: 'sol',
            system_name: 'Sol',
            poi_id: 'earth_station',
            poi_name: 'Earth Station',
            docked_at: 'earth_station',
            nearby_players: [{ username: 'ILC Knurl' }, { username: 'Cody' }],
            nearby_player_count: 88,
          },
        },
      },
    };
    const output = stripAnsi(formatNotification(notification).join('\n'));

    expect(output).toContain('[ACTION RESULT]');
    expect(output).toContain('storage_deposit completed');
    expect(output).toContain('auto-docked');
    expect(output).toContain('Docked at: Earth Station (earth_station)');
    expect(output).not.toContain('auto-undocked');
    expect(output).not.toContain('nearby_players');
    expect(output).not.toContain('ILC Knurl');
    expect(output).not.toContain('Dust Devil');
    expect(output).not.toMatch(/"hull"\s*:/);
    expectNoNestedJsonDump(output);

    const preview = formatNotificationPreview(notification);
    expect(preview.tag).toBe('ACTION RESULT');
    expect(preview.details[0]).toBe('Deposited 12 Iron Ore into personal storage.');
    expect(preview.details.slice(1)).toContain('auto-docked');
    expect(preview.details.slice(1)).toContain('Docked at: Earth Station (earth_station)');
    expect(preview.details.join('\n')).not.toContain('nearby_players');
    expectNoNestedJsonDump(preview.headline);
    expectNoNestedJsonDump(preview.details.join('\n'));
    expect(tableMessageFromPreview(preview)).toBe(
      'storage_deposit completed (tick 1433948); Deposited 12 Iron Ore into personal storage.',
    );
    expect(preview.omittedHint).toBe('omitted: ship, location');
    expect(stripAnsi(formatNotification(notification, { verbose: true, plain: true }).join('\n'))).toContain(
      'omitted: ship, location',
    );
  });

  test('action_result undock with null docked_at includes Undocked at without auto flags', () => {
    const notification = {
      type: 'action_result',
      msg_type: 'action_result',
      timestamp: '2026-07-24T19:05:05.000Z',
      data: {
        command: 'undock',
        tick: 1433948,
        auto_docked: false,
        auto_undocked: false,
        result: {
          message: 'Left berth 3.',
          ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
          location: {
            system_id: 'sol',
            system_name: 'Sol',
            poi_id: 'earth_station',
            poi_name: 'Earth Station',
            docked_at: null,
            nearby_players: [{ username: 'ILC Knurl' }],
            nearby_player_count: 88,
          },
        },
      },
    };
    const output = stripAnsi(formatNotification(notification).join('\n'));

    expect(output).toContain('[ACTION RESULT]');
    expect(output).toContain('undock completed');
    expect(output).toContain('Undocked at: Earth Station (earth_station), Sol (sol)');
    expect(output).not.toContain('auto-docked');
    expect(output).not.toContain('auto-undocked');
    expect(output).not.toContain('null');
    expect(output).not.toContain('nearby_players');
    expect(output).not.toContain('Dust Devil');
    expectNoNestedJsonDump(output);

    const preview = formatNotificationPreview(notification);
    expect(preview.details[0]).toBe('Left berth 3.');
    expect(preview.details.slice(1)).toContain('Undocked at: Earth Station (earth_station), Sol (sol)');
    expect(preview.details.join('\n')).not.toContain('null');
    expect(preview.details).not.toContain('auto-docked');
    expect(preview.details).not.toContain('auto-undocked');
    expect(tableMessageFromPreview(preview)).toBe('undock completed (tick 1433948); Left berth 3.');
  });

  test('action_result auto_undocked preview includes compact Undocked at line', () => {
    const notification = {
      type: 'action_result',
      msg_type: 'action_result',
      timestamp: '2026-07-24T19:05:05.000Z',
      data: {
        command: 'mine',
        tick: 42,
        auto_undocked: true,
        result: {
          message: 'Mining complete.',
          location: {
            system_id: 'sol',
            system_name: 'Sol',
            poi_id: 'earth_station',
            poi_name: 'Earth Station',
            docked_at: null,
          },
        },
      },
    };
    const output = stripAnsi(formatNotification(notification).join('\n'));

    expect(output).toContain('auto-undocked');
    expect(output).toContain('Undocked at: Earth Station (earth_station), Sol (sol)');
    expect(output).not.toContain('auto-docked');
    expect(output).not.toContain('null');

    const preview = formatNotificationPreview(notification);
    expect(preview.details[0]).toBe('Mining complete.');
    expect(preview.details.slice(1)).toContain('auto-undocked');
    expect(preview.details.slice(1)).toContain('Undocked at: Earth Station (earth_station), Sol (sol)');
    expect(tableMessageFromPreview(preview)).toBe('mine completed (tick 42); Mining complete.');
  });

  test('action_result jump with location.docked_at includes compact line without auto flags', () => {
    const notification = {
      type: 'action_result',
      msg_type: 'action_result',
      timestamp: '2026-07-24T19:05:05.000Z',
      data: {
        command: 'jump',
        tick: 99,
        result: {
          message: 'Arrived in Alfirk.',
          location: {
            system_id: 'alfirk',
            system_name: 'Alfirk',
            poi_id: 'alfirk_gate',
            poi_name: 'Alfirk Gate',
            docked_at: null,
          },
        },
      },
    };
    const output = stripAnsi(formatNotification(notification).join('\n'));

    expect(output).toContain('[ACTION RESULT]');
    expect(output).toContain('jump completed');
    expect(output).toContain('Undocked at: Alfirk Gate (alfirk_gate), Alfirk (alfirk)');
    expect(output).not.toContain('auto-docked');
    expect(output).not.toContain('auto-undocked');
    expect(output).not.toContain('null');

    const preview = formatNotificationPreview(notification);
    expect(preview.details[0]).toBe('Arrived in Alfirk.');
    expect(preview.details.slice(1)).toContain('Undocked at: Alfirk Gate (alfirk_gate), Alfirk (alfirk)');
    expect(preview.details).not.toContain('auto-docked');
    expect(preview.details).not.toContain('auto-undocked');
    expect(tableMessageFromPreview(preview)).toBe('jump completed (tick 99); Arrived in Alfirk.');
  });

  describe('action_result unsolicited event commands', () => {
    const EVENT_HEADLINES: Record<string, string> = {
      player_died: 'You died (tick 1523)',
      ship_captured: 'You were captured (tick 1523)',
      emergency_warp_stabilizer: 'Emergency Warp Stabilizer fired (tick 1523)',
      passenger_stranded: 'Carrier lost — you were stranded (tick 1523)',
      fleet_kicked: 'You were kicked from the fleet (tick 1523)',
      fleet_disbanded: 'Fleet disbanded (tick 1523)',
      mobile_capital_transit: 'Mobile Capital jumped (tick 1523)',
      mission_objective_completed: 'Mission objective completed (tick 1523)',
      pathfinder_arrival: 'Pathfinder arrival (tick 1523)',
    };
    const STATUS_HINT_COMMANDS = new Set(['passenger_stranded', 'fleet_kicked', 'fleet_disbanded']);

    function actionResultNote(
      command: unknown,
      extras: Record<string, unknown> = {},
    ): {
      type: 'action_result';
      msg_type: 'action_result';
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: 'action_result',
        msg_type: 'action_result',
        timestamp: '2026-07-24T19:05:05.000Z',
        data: { command, tick: 1523, ...extras },
      };
    }

    const bulkyLocation = {
      docked_at: 'haven_exchange',
      poi_name: 'Haven Exchange',
      nearby_players: [{ username: 'ILC Knurl' }],
      nearby_player_count: 88,
    };
    const bulkyShip = { id: 'ship-1', name: 'Dust Devil', hull: 130 };

    test.each([
      ...UNSOLICITED_STATE_EVENTS,
    ])('command %s uses event copy (never "{command} completed") and includes tick', (command) => {
      const notification = actionResultNote(command);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const preview = formatNotificationPreview(notification);
      const expectedHeadline = EVENT_HEADLINES[command];
      if (expectedHeadline === undefined) throw new Error(`missing headline for ${command}`);

      expect(preview.headline).toBe(expectedHeadline);
      expect(preview.headline).toContain('tick');
      expect(output).toContain('[ACTION RESULT]');
      expect(output).toContain(expectedHeadline);
      if (command === 'mission_objective_completed') {
        expect(preview.headline).not.toContain('mission_objective_completed completed');
        expect(output).not.toContain('mission_objective_completed completed');
      } else {
        expect(preview.headline).not.toContain('completed');
        expect(output).not.toContain('completed');
      }
      if (STATUS_HINT_COMMANDS.has(command)) {
        expect(preview.details).toContain('Use: get_status');
        expect(output).toContain('Use: get_status');
      } else {
        expect(preview.details).not.toContain('Use: get_status');
      }
    });

    test('mine and scan still say completed', () => {
      for (const command of ['mine', 'scan'] as const) {
        const preview = formatNotificationPreview(actionResultNote(command));
        expect(preview.headline).toBe(`${command} completed (tick 1523)`);
        expect(preview.headline).toContain('completed');
      }
    });

    test('mixed-case Player_Died matches after normalize and does not say completed', () => {
      const preview = formatNotificationPreview(actionResultNote('Player_Died'));
      expect(preview.headline).toBe('You died (tick 1523)');
      expect(preview.headline).not.toContain('completed');
      expect(preview.headline).toContain('tick');
    });

    test('inner default omits completed; outer default keeps it for unknown commands', () => {
      expect(actionResultEventHeadline('future_event', 7)).toBe('future_event (tick 7)');
      const preview = formatNotificationPreview(actionResultNote('future_event', { tick: 7 }));
      expect(preview.headline).toBe('future_event completed (tick 7)');
      expect(preview.headline).toContain('completed');
    });

    test('missing command still says action completed', () => {
      const preview = formatNotificationPreview(actionResultNote(undefined));
      expect(preview.headline).toBe('action completed (tick 1523)');
    });

    test('fleet_dock identity from result.location is in the headline, not a Docked at detail', () => {
      const notification = actionResultNote('fleet_dock', {
        result: { location: { docked_at: 'haven_exchange', poi_name: 'Haven Exchange' } },
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const tableMessage = tableMessageFromPreview(preview);

      expect(preview.headline).toContain('Fleet docked at Haven Exchange (haven_exchange)');
      expect(preview.headline).toContain('(tick');
      expect(preview.headline).not.toContain('completed');
      expect(preview.details.join('\n')).not.toContain('Docked at:');
      expect(output).not.toContain('Docked at:');
      expect(tableMessage).toContain('Fleet docked at Haven Exchange (haven_exchange)');
      expect(tableMessage).not.toContain('Docked at:');
      expect(tableMessage).not.toContain('completed');
    });

    test('fleet_dock identity from data base_name/base_id', () => {
      const preview = formatNotificationPreview(
        actionResultNote('fleet_dock', { base_name: 'Haven Exchange', base_id: 'haven_exchange' }),
      );
      expect(preview.headline).toBe('Fleet docked at Haven Exchange (haven_exchange) (tick 1523)');
      expect(preview.details.join('\n')).not.toContain('Docked at:');
    });

    test('fleet_dock string base is accepted as the display name', () => {
      const preview = formatNotificationPreview(
        actionResultNote('fleet_dock', { base: 'Sol Central', base_id: 'confederacy_central_command' }),
      );
      expect(preview.headline).toBe('Fleet docked at Sol Central (confederacy_central_command) (tick 1523)');
    });

    test('fleet_dock object base plus base_id is id-only, not [object Object]', () => {
      const preview = formatNotificationPreview(
        actionResultNote('fleet_dock', {
          base: { name: 'Sol Central' },
          base_id: 'confederacy_central_command',
        }),
      );
      expect(preview.headline).toBe('Fleet docked at confederacy_central_command (tick 1523)');
      expect(preview.headline).not.toContain('Sol Central');
      expect(preview.headline).not.toContain('[object Object]');
      expect(preview.headline).not.toContain('{');
    });

    test('fleet_dock identity from result top-level scalars', () => {
      const preview = formatNotificationPreview(
        actionResultNote('fleet_dock', { result: { base_name: 'Haven Exchange', base_id: 'haven_exchange' } }),
      );
      expect(preview.headline).toBe('Fleet docked at Haven Exchange (haven_exchange) (tick 1523)');
    });

    test('fleet_dock without name or id is Fleet docked (tick N)', () => {
      const preview = formatNotificationPreview(
        actionResultNote('fleet_dock', { result: { ship: { name: 'Dust Devil', hull: 130 } } }),
      );
      expect(preview.headline).toBe('Fleet docked (tick 1523)');
      expect(preview.headline).not.toContain('completed');
      expect(preview.headline).not.toContain('Dust Devil');
      expect(preview.details.join('\n')).not.toContain('Docked at:');
    });

    test('player_died with docked_at includes Docked at and omits bulky dumps', () => {
      const notification = actionResultNote('player_died', {
        result: {
          ship: bulkyShip,
          location: bulkyLocation,
          nearby_players: [{ username: 'Cody' }],
        },
      });
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const preview = formatNotificationPreview(notification);

      expect(preview.headline).toBe('You died (tick 1523)');
      expect(preview.headline).not.toContain('completed');
      expect(preview.details).toContain('Docked at: Haven Exchange (haven_exchange)');
      expect(output).toContain('Docked at: Haven Exchange (haven_exchange)');
      expect(output).not.toContain('nearby_players');
      expect(output).not.toContain('ILC Knurl');
      expect(output).not.toContain('Dust Devil');
      expect(output).not.toMatch(/"hull"\s*:/);
      expectNoNestedJsonDump(output);
      expect(preview.omittedHint).toBeDefined();
    });

    test('ship_captured action_result does not include claim_prize', () => {
      const notification = actionResultNote('ship_captured', {
        result: { location: bulkyLocation, ship: bulkyShip },
      });
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const preview = formatNotificationPreview(notification);

      expect(preview.headline).toBe('You were captured (tick 1523)');
      expect(output).not.toContain('Use: get_nearby then claim_prize');
      expect(preview.details.join('\n')).not.toContain('claim_prize');
      expect(preview.details).toContain('Docked at: Haven Exchange (haven_exchange)');
    });

    test('ship_captured without dockable location uses result.message as headline', () => {
      const notification = actionResultNote('ship_captured', {
        result: { message: 'Boarding complete.' },
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Boarding complete. (tick 1523)');
      expect(preview.headline).toContain('tick');
      expect(preview.headline).not.toContain('You were captured');
      expect(preview.headline).not.toContain('completed');
      expect(preview.details).not.toContain('Boarding complete.');
    });

    test('ship_captured with dock line keeps default headline and still shows the message as a detail', () => {
      const preview = formatNotificationPreview(
        actionResultNote('ship_captured', {
          result: { message: 'Boarding complete.', location: bulkyLocation },
        }),
      );
      expect(preview.headline).toBe('You were captured (tick 1523)');
      expect(preview.details[0]).toBe('Boarding complete.');
      expect(preview.details).toContain('Docked at: Haven Exchange (haven_exchange)');
    });

    test.each([
      'passenger_stranded',
      'fleet_kicked',
      'fleet_disbanded',
    ] as const)('%s includes Use: get_status even when a dock line is present', (command) => {
      const preview = formatNotificationPreview(actionResultNote(command, { result: { location: bulkyLocation } }));
      expect(preview.details).toContain('Docked at: Haven Exchange (haven_exchange)');
      expect(preview.details).toContain('Use: get_status');
      expect(preview.headline).not.toContain('completed');
    });

    test('missing tick still prints tick ? on event headlines', () => {
      const preview = formatNotificationPreview({
        type: 'action_result',
        msg_type: 'action_result',
        timestamp: '2026-07-24T19:05:05.000Z',
        data: { command: 'player_died' },
      });
      expect(preview.headline).toBe('You died (tick ?)');
    });

    function omittedKeys(hint: string | undefined): string[] {
      if (!hint?.startsWith('omitted: ')) return [];
      return hint
        .slice('omitted: '.length)
        .replace(/, \+\d+ more$/, '')
        .split(', ')
        .filter((key) => key.length > 0);
    }

    test('mission_objective_completed headline names the event without a progress suffix', () => {
      expect(actionResultEventHeadline('mission_objective_completed', 1523)).toBe(
        'Mission objective completed (tick 1523)',
      );
      expect(actionResultEventHeadline('mission_objective_completed', undefined)).toBe(
        'Mission objective completed (tick ?)',
      );
      const mixed = formatNotificationPreview(actionResultNote('Mission_Objective_Completed'));
      expect(mixed.headline).toBe('Mission objective completed (tick 1523)');
      expect(mixed.headline).not.toContain('mission_objective_completed completed');
      const missingTick = formatNotificationPreview({
        type: 'action_result',
        msg_type: 'action_result',
        timestamp: '2026-07-24T19:05:05.000Z',
        data: { command: 'mission_objective_completed' },
      });
      expect(missingTick.headline).toBe('Mission objective completed (tick ?)');
    });

    test('completed objective on a later mission is the headline suffix', () => {
      const completedSummary = 'Deliver Food Rations 5/5 cargo:0 storage:5';
      const completedLine = `Faction Supply Delivery (mission-faction-delivery-1): ${completedSummary}`;
      const surveyLine = 'Survey Belt (mission-survey-1): Survey Sol 1/3';
      const notification = actionResultNote('mission_objective_completed', {
        result: {
          ship: bulkyShip,
          location: bulkyLocation,
          cargo: [{ item_id: 'ore_iron', item_name: 'Iron Ore', quantity: 12 }],
          missions: {
            active: [
              {
                title: 'Survey Belt',
                mission_id: 'mission-survey-1',
                objectives: [{ description: 'Survey Sol', current: 1, required: 3, completed: false }],
              },
              {
                title: 'Faction Supply Delivery',
                mission_id: 'mission-faction-delivery-1',
                objectives: [
                  {
                    description: 'Deliver Food Rations',
                    current: 5,
                    required: 5,
                    in_cargo: 0,
                    in_storage: 5,
                    completed: true,
                  },
                ],
              },
            ],
          },
        },
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const keys = omittedKeys(preview.omittedHint);

      expect(actionResultEventHeadline('mission_objective_completed', 1523, notification.data)).toBe(
        'Mission objective completed (tick 1523)',
      );
      expect(preview.headline).toBe(`Mission objective completed (tick 1523): ${completedSummary}`);
      expect(preview.headline).not.toContain('Survey Sol');
      expect(preview.headline).not.toContain('mission_objective_completed completed');
      expect(preview.details[0]).toBe('Docked at: Haven Exchange (haven_exchange)');
      expect(preview.details[1]).toBe(completedLine);
      expect(preview.details[2]).toBe(surveyLine);
      expect(completedLine).not.toContain('completed');
      expect(keys).toContain('ship');
      expect(keys).toContain('location');
      expect(keys).not.toContain('missions');
      expect(output).toContain(completedLine);
      expect(output).not.toContain('ILC Knurl');
      expect(output).not.toContain('Dust Devil');
      expect(output).not.toContain('Iron Ore');
      expect(output).not.toContain('ore_iron');
      expect(output).not.toContain('=== Active Missions ===');
      expectNoNestedJsonDump(output);
      expect(formatNotificationMessage(notification)).toBe(
        `${preview.headline}; Docked at: Haven Exchange (haven_exchange)`,
      );
    });

    test('mission progress keeps eight detail lines and overflows the rest', () => {
      const mission = (n: number, completed = false) => ({
        title: `Job ${n}`,
        mission_id: `id-${n}`,
        objectives: [{ description: `Step ${n}`, current: n, required: 9, completed }],
      });
      const lineFor = (n: number) => `Job ${n} (id-${n}): Step ${n} ${n}/9`;
      const nine = formatNotificationPreview(
        actionResultNote('mission_objective_completed', {
          result: { missions: { active: Array.from({ length: 9 }, (_, index) => mission(index + 1, index === 8)) } },
        }),
      );

      expect(nine.details).toHaveLength(8);
      expect(nine.details[7]).toBe('+2 more missions');
      expect(nine.details.slice(0, 7)).toEqual([9, 1, 2, 3, 4, 5, 6].map(lineFor));
      expect(nine.headline).toBe('Mission objective completed (tick 1523): Step 9 9/9');
      expect(nine.headline).not.toContain('more missions');
      expect(nine.details.join('\n')).not.toContain(lineFor(7));
      expect(nine.details.join('\n')).not.toContain(lineFor(8));

      const eight = formatNotificationPreview(
        actionResultNote('mission_objective_completed', {
          result: { missions: { active: Array.from({ length: 8 }, (_, index) => mission(index + 1)) } },
        }),
      );
      expect(eight.details).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(lineFor));
      expect(eight.headline).toBe('Mission objective completed (tick 1523): Step 1 1/9');
    });

    test('empty active envelope prints (none) and drops missions from the hint', () => {
      const quietLocation = { poi_name: 'Haven Exchange', nearby_players: [{ username: 'ILC Knurl' }] };
      const notification = actionResultNote('mission_objective_completed', {
        result: {
          ship: bulkyShip,
          location: quietLocation,
          missions: { active: [] },
        },
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const keys = omittedKeys(preview.omittedHint);

      expect(preview.headline).toBe('Mission objective completed (tick 1523)');
      expect(preview.headline).not.toContain('(none)');
      expect(preview.details).toEqual(['Active missions: (none)']);
      expect(keys).toContain('ship');
      expect(keys).toContain('location');
      expect(keys).not.toContain('missions');
      expect(output).toContain('Active missions: (none)');
      expect(output).not.toContain('ILC Knurl');
      expect(output).not.toContain('Dust Devil');
      expectNoNestedJsonDump(output);

      const capped = formatNotificationPreview(
        actionResultNote('mission_objective_completed', {
          result: {
            ship: bulkyShip,
            location: quietLocation,
            missions: { active: [], max_missions: 5 },
          },
        }),
      );
      expect(capped.headline).toBe('Mission objective completed (tick 1523)');
      expect(capped.details).toEqual(['Active missions: (none) (0/5)']);
      expect(omittedKeys(capped.omittedHint)).not.toContain('missions');

      const nonFinite = formatNotificationPreview(
        actionResultNote('mission_objective_completed', {
          result: { missions: { active: [], max_missions: '5' }, ship: bulkyShip },
        }),
      );
      expect(nonFinite.details).toEqual(['Active missions: (none)']);
      expect(nonFinite.headline).toBe('Mission objective completed (tick 1523)');
      expect(omittedKeys(nonFinite.omittedHint)).not.toContain('missions');

      const nonRecords = formatNotificationPreview(
        actionResultNote('mission_objective_completed', {
          result: { missions: { active: [null, 'Secret Survey', 1], max_missions: 4 }, ship: bulkyShip },
        }),
      );
      expect(nonRecords.headline).toBe('Mission objective completed (tick 1523)');
      expect(nonRecords.details).toEqual(['Active missions: (none) (0/4)']);
      expect(nonRecords.details.join('\n')).not.toContain('Secret Survey');
      expect(omittedKeys(nonRecords.omittedHint)).not.toContain('missions');
    });

    test('non-envelope missions object stays in the omitted hint', () => {
      const notification = actionResultNote('mission_objective_completed', {
        result: {
          ship: bulkyShip,
          location: { poi_name: 'Haven Exchange' },
          missions: { board: [{ title: 'Secret Survey' }] },
        },
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const keys = omittedKeys(preview.omittedHint);

      expect(preview.headline).toBe('Mission objective completed (tick 1523)');
      expect(preview.details).toEqual([]);
      expect(keys).toContain('missions');
      expect(keys).toContain('ship');
      expect(keys).toContain('location');
      expect(output).not.toContain('Secret Survey');
      expect(output).not.toContain('Active missions:');
      expectNoNestedJsonDump(output);
    });

    test('label-only completed mission stays under the unsuffixed headline', () => {
      const notification = actionResultNote('mission_objective_completed', {
        result: {
          missions: {
            active: [
              {
                title: 'Survey',
                mission_id: 'm-2',
                objectives: [{ description: 'Chart Sol', current: 1, required: 2 }],
              },
              { title: 'Supply: Food', mission_id: 'm-1', objectives: [{ completed: true }] },
            ],
          },
        },
      });
      const preview = formatNotificationPreview(notification);

      expect(preview.headline).toBe('Mission objective completed (tick 1523)');
      expect(preview.headline).not.toContain('Chart Sol');
      expect(preview.headline).not.toContain('Food');
      expect(preview.details).toEqual(['Supply: Food (m-1)', 'Survey (m-2): Chart Sol 1/2']);
    });

    test('a mission detail longer than 80 leaves the Message cell as the suffixed headline', () => {
      const label = 'Food (m1)';
      const prefix = `${label}: `;
      const summary = 'Deliver Food Rations'.padEnd(80 - prefix.length + 1, 'x');
      const line = `${prefix}${summary}`;
      const headline = `Mission objective completed (tick 1523): ${summary}`;
      const notification = actionResultNote('mission_objective_completed', {
        result: {
          missions: {
            active: [{ title: 'Food', mission_id: 'm1', objectives: [{ description: summary, completed: true }] }],
          },
        },
      });
      const preview = formatNotificationPreview(notification);
      const message = formatNotificationMessage(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));

      expect(summary.length).toBeGreaterThan(64);
      expect(line.length).toBe(81);
      expect(preview.details[0]).toBe(line);
      expect(preview.headline).toBe(headline);
      expect(message).toBe(headline);
      expect(message).not.toContain(label);
      expect(message).not.toContain(';');
      expect(output).toContain(line);
    });

    test('a mission detail of 80 or fewer folds and repeats the summary in the Message cell', () => {
      const label = 'Food (m1)';
      const prefix = `${label}: `;
      const summary = 'Deliver Food Rations'.padEnd(80 - prefix.length, 'x');
      const line = `${prefix}${summary}`;
      const headline = `Mission objective completed (tick 1523): ${summary}`;
      const notification = actionResultNote('mission_objective_completed', {
        result: {
          missions: {
            active: [{ title: 'Food', mission_id: 'm1', objectives: [{ description: summary, completed: true }] }],
          },
        },
      });
      const message = formatNotificationMessage(notification);
      const first = message.indexOf(summary);

      expect(line.length).toBe(80);
      expect(formatNotificationPreview(notification).details[0]).toBe(line);
      expect(message).toBe(`${headline}; ${line}`);
      expect(message.indexOf(summary, first + summary.length)).toBeGreaterThan(first);
    });

    test('a non-event command does not format a missions envelope', () => {
      const notification = actionResultNote('storage_deposit', {
        result: {
          ship: bulkyShip,
          missions: {
            active: [
              {
                title: 'Faction Supply Delivery',
                mission_id: 'mission-faction-delivery-1',
                objectives: [
                  {
                    description: 'Deliver Food Rations',
                    current: 5,
                    required: 5,
                    in_cargo: 0,
                    in_storage: 5,
                    completed: true,
                  },
                ],
              },
            ],
          },
        },
      });
      const preview = formatNotificationPreview(notification);

      expect(preview.headline).toBe('storage_deposit completed (tick 1523)');
      expect(preview.details.join('\n')).not.toContain('Faction Supply Delivery');
      expect(preview.details.join('\n')).not.toContain('Deliver Food Rations');
      expect(preview.details.join('\n')).not.toContain('Active missions:');
      expect(omittedKeys(preview.omittedHint)).toContain('missions');
    });

    test('pathfinder_arrival object message is a detail and does not say completed', () => {
      const notification = actionResultNote('pathfinder_arrival', {
        tick: 42,
        result: { message: 'Dropped out at Procyon.' },
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));

      expect(preview.headline).toBe('Pathfinder arrival (tick 42)');
      expect(preview.headline).not.toContain('completed');
      expect(preview.details).toEqual(['Dropped out at Procyon.']);
      expect(output).toContain('[ACTION RESULT]');
      expect(output).toContain('Pathfinder arrival (tick 42)');
      expect(output).toContain('Dropped out at Procyon.');
      expect(tableMessageFromPreview(preview)).toBe('Pathfinder arrival (tick 42); Dropped out at Procyon.');
    });

    test('pathfinder_arrival string result is the first line only', () => {
      const notification = actionResultNote('pathfinder_arrival', {
        tick: 42,
        result: 'Dropped out at Procyon.\nXP gained',
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));

      expect(preview.headline).toBe('Pathfinder arrival (tick 42)');
      expect(preview.headline).not.toContain('completed');
      expect(preview.details).toEqual(['Dropped out at Procyon.']);
      expect(output).not.toContain('XP gained');
      expect(tableMessageFromPreview(preview)).toBe('Pathfinder arrival (tick 42); Dropped out at Procyon.');
    });

    test('pathfinder_arrival without a result is headline only', () => {
      const preview = formatNotificationPreview(actionResultNote('pathfinder_arrival', { tick: 42 }));
      expect(preview.headline).toBe('Pathfinder arrival (tick 42)');
      expect(preview.details).toEqual([]);
      expect(tableMessageFromPreview(preview)).toBe('Pathfinder arrival (tick 42)');
    });

    test('pathfinder_arrival whitespace string adds no detail', () => {
      for (const result of ['   ', '\nDropped out at Procyon.', ' \t ']) {
        const preview = formatNotificationPreview(actionResultNote('pathfinder_arrival', { result }));
        expect(preview.headline).toBe('Pathfinder arrival (tick 1523)');
        expect(preview.details).toEqual([]);
      }
    });

    test('pathfinder_arrival missing tick prints tick ?', () => {
      expect(actionResultEventHeadline('pathfinder_arrival', undefined)).toBe('Pathfinder arrival (tick ?)');
      const preview = formatNotificationPreview({
        type: 'action_result',
        msg_type: 'action_result',
        timestamp: '2026-07-24T19:05:05.000Z',
        data: { command: 'pathfinder_arrival' },
      });
      expect(preview.headline).toBe('Pathfinder arrival (tick ?)');
      expect(preview.details).toEqual([]);
    });

    test('mixed-case Pathfinder_Arrival matches the arrival headline', () => {
      const preview = formatNotificationPreview(actionResultNote('Pathfinder_Arrival', { tick: 42 }));
      expect(preview.headline).toBe('Pathfinder arrival (tick 42)');
      expect(preview.headline).not.toContain('completed');
      expect(preview.headline).not.toContain('pathfinder_arrival completed');
    });

    test('a pathfinder detail longer than 80 stays on the following line only', () => {
      const message = `Dropped out at ${'Procyon'.padEnd(70, 'x')}.`;
      const notification = actionResultNote('pathfinder_arrival', { tick: 42, result: message });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const headlineLine = output.split('\n').find((line) => line.includes('[ACTION RESULT]'));

      expect(message.length).toBeGreaterThan(80);
      expect(preview.headline).toBe('Pathfinder arrival (tick 42)');
      expect(preview.details).toEqual([message]);
      expect(tableMessageFromPreview(preview)).toBe('Pathfinder arrival (tick 42)');
      expect(formatNotificationMessage(notification)).toBe('Pathfinder arrival (tick 42)');
      expect(headlineLine).toContain('Pathfinder arrival (tick 42)');
      expect(headlineLine).not.toContain(message);
      expect(output).toContain(`  ${message}`);
    });

    test('pathfinder_arrival bulky ship and location stay on the omitted hint', () => {
      const notification = actionResultNote('pathfinder_arrival', {
        result: {
          message: 'Dropped out at Procyon.',
          ship: bulkyShip,
          location: bulkyLocation,
        },
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const keys = omittedKeys(preview.omittedHint);

      expect(preview.headline).toBe('Pathfinder arrival (tick 1523)');
      expect(preview.headline).not.toContain('completed');
      expect(preview.details[0]).toBe('Dropped out at Procyon.');
      expect(preview.details).toContain('Docked at: Haven Exchange (haven_exchange)');
      expect(keys).toContain('ship');
      expect(keys).toContain('location');
      expect(output).not.toContain('Dust Devil');
      expect(output).not.toContain('ILC Knurl');
      expect(output).not.toContain('omitted:');
      expectNoNestedJsonDump(output);
    });

    test('pathfinder_arrival does not print a missions envelope', () => {
      const preview = formatNotificationPreview(
        actionResultNote('pathfinder_arrival', {
          result: {
            ship: bulkyShip,
            missions: {
              active: [
                {
                  title: 'Survey Belt',
                  mission_id: 'mission-survey-1',
                  objectives: [{ description: 'Survey Sol', current: 3, required: 3, completed: true }],
                },
              ],
            },
          },
        }),
      );

      expect(preview.headline).toBe('Pathfinder arrival (tick 1523)');
      expect(preview.details.join('\n')).not.toContain('Survey Belt');
      expect(preview.details.join('\n')).not.toContain('Survey Sol');
      expect(preview.details.join('\n')).not.toContain('Active missions:');
      expect(omittedKeys(preview.omittedHint)).toContain('missions');
      expect(omittedKeys(preview.omittedHint)).toContain('ship');
    });

    test('pathfinder_arrival object details use the shared summary', () => {
      const preview = formatNotificationPreview(
        actionResultNote('pathfinder_arrival', {
          result: { details: { action: 'arrived', system: 'Procyon' } },
        }),
      );
      expect(preview.headline).toBe('Pathfinder arrival (tick 1523)');
      expect(preview.details).toEqual(['arrived → Procyon']);
    });

    test('pathfinder_arrival string result still prints auto-dock flags', () => {
      const preview = formatNotificationPreview(
        actionResultNote('pathfinder_arrival', {
          auto_docked: true,
          auto_undocked: true,
          result: 'Dropped out at Procyon.',
        }),
      );
      expect(preview.details).toEqual(['Dropped out at Procyon.', 'auto-docked', 'auto-undocked']);
    });

    test('a string result that already starts the headline is not repeated', () => {
      const preview = formatNotificationPreview(
        actionResultNote('pathfinder_arrival', { result: 'Pathfinder arrival' }),
      );
      expect(preview.headline).toBe('Pathfinder arrival (tick 1523)');
      expect(preview.details).toEqual([]);
    });

    test('pathfinder_arrival non-text result adds no message line', () => {
      // Nested arrays are arguments to test.each, so keep the array case in this loop.
      const cases: unknown[] = [null, 1, false, ['Dropped out at Procyon.']];
      for (const result of cases) {
        const preview = formatNotificationPreview(actionResultNote('pathfinder_arrival', { result }));
        expect(preview.headline).toBe('Pathfinder arrival (tick 1523)');
        expect(preview.details).toEqual([]);
      }
    });

    test('a string result on jump does not become a detail', () => {
      const preview = formatNotificationPreview(actionResultNote('jump', { result: 'Dropped out at Procyon.' }));
      expect(preview.headline).toBe('jump completed (tick 1523)');
      expect(preview.details).toEqual([]);
    });
  });

  describe('unsolicited state events (0.596.2)', () => {
    const typedMoveTypes = [
      'emergency_warp_stabilizer',
      'passenger_stranded',
      'fleet_kicked',
      'fleet_disbanded',
      'mobile_capital_transit',
      'fleet_dock',
    ] as const;
    const statusHintTypes = ['passenger_stranded', 'fleet_kicked', 'fleet_disbanded'] as const;
    const fallbackByType: Record<(typeof typedMoveTypes)[number], { tag: string; headline: string }> = {
      emergency_warp_stabilizer: { tag: 'WARP', headline: 'Emergency Warp Stabilizer fired' },
      passenger_stranded: { tag: 'STRANDED', headline: 'Carrier lost — you were stranded' },
      fleet_kicked: { tag: 'FLEET', headline: 'You were kicked from the fleet' },
      fleet_disbanded: { tag: 'FLEET', headline: 'Fleet disbanded' },
      mobile_capital_transit: { tag: 'TRANSIT', headline: 'Mobile Capital jumped' },
      fleet_dock: { tag: 'FLEET', headline: 'Fleet docked' },
    };

    function note(
      msgType: string,
      data: Record<string, unknown> = {},
    ): {
      type: string;
      msg_type: string;
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: msgType,
        msg_type: msgType,
        timestamp: '2026-07-24T19:05:05.000Z',
        data,
      };
    }

    test('registers typed handlers for each unsolicited state msg_type', () => {
      for (const msgType of typedMoveTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(msgType);
      }
    });

    test.each([...typedMoveTypes])('empty %s bag uses last-resort headline without JSON dump', (msgType) => {
      const notification = note(msgType, {});
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const expected = fallbackByType[msgType];

      expect(preview.tag).toBe(expected.tag);
      expect(preview.headline).toBe(expected.headline);
      expect(output).toContain(`[${expected.tag}]`);
      expect(output).toContain(expected.headline);
      expect(output).not.toContain('{');
      expect(output).not.toContain('message=');
      expect(output).not.toContain('tick=');
      expect(preview.headline).not.toContain('Someone');
      expect(preview.headline).not.toContain('()');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      expectNoNestedJsonDump(output);
    });

    test.each([...statusHintTypes])('%s always includes Use: get_status', (msgType) => {
      const empty = formatNotificationPreview(note(msgType, {}));
      expect(empty.details).toContain('Use: get_status');
      expect(empty.headline).toBe(fallbackByType[msgType].headline);

      const docked = formatNotificationPreview(
        note(msgType, { location: { docked_at: 'haven_exchange', poi_name: 'Haven Exchange' } }),
      );
      expect(docked.details).toContain('Docked at: Haven Exchange (haven_exchange)');
      expect(docked.details).toContain('Use: get_status');
    });

    test('warp and transit omit Use: get_status', () => {
      for (const msgType of ['emergency_warp_stabilizer', 'mobile_capital_transit'] as const) {
        const preview = formatNotificationPreview(note(msgType, {}));
        expect(preview.details).not.toContain('Use: get_status');
      }
    });

    test('fleet_dock with base_id and base_name prints canonical identity in the headline', () => {
      const preview = formatNotificationPreview(
        note('fleet_dock', { base_id: 'haven_exchange', base_name: 'Haven Exchange' }),
      );
      expect(preview.tag).toBe('FLEET');
      expect(preview.headline).toBe('Fleet docked at Haven Exchange (haven_exchange)');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('Someone');
      expect(preview.details.join('\n')).not.toContain('Docked at:');
      expect(preview.details.join('\n')).not.toContain('base_id=');
    });

    test('fleet_dock with base_id only falls the name back to the id', () => {
      const preview = formatNotificationPreview(note('fleet_dock', { base_id: 'haven_exchange' }));
      expect(preview.headline).toBe('Fleet docked at haven_exchange');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('()');
    });

    test('fleet_dock with base_name only prints the name without empty parens', () => {
      const preview = formatNotificationPreview(note('fleet_dock', { base_name: 'Haven Exchange' }));
      expect(preview.headline).toBe('Fleet docked at Haven Exchange');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('()');
      expect(preview.details.join('\n')).not.toContain('Docked at:');
      expect(preview.details.join('\n')).not.toContain('base_id=');
    });

    test('fleet_dock without name or id is Fleet docked', () => {
      const preview = formatNotificationPreview(
        note('fleet_dock', { ship: { name: 'Dust Devil', hull: 130 }, player: { username: 'Marlowe' } }),
      );
      expect(preview.headline).toBe('Fleet docked');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('Someone');
      expect(preview.headline).not.toContain('Dust Devil');
      expectNoNestedJsonDump(preview.headline);
    });

    test('fleet_dock nested location still supplies identity without a Docked at detail', () => {
      const preview = formatNotificationPreview(
        note('fleet_dock', {
          location: { base_name: 'Haven Exchange', base_id: 'haven_exchange', docked_at: 'haven_exchange' },
        }),
      );
      expect(preview.headline).toBe('Fleet docked at Haven Exchange (haven_exchange)');
      expect(preview.details).toEqual([]);
      expect(preview.details.join('\n')).not.toContain('Docked at:');
    });

    test('fleet_dock string base is accepted as the display name', () => {
      const preview = formatNotificationPreview(
        note('fleet_dock', { base: 'Sol Central', base_id: 'confederacy_central_command' }),
      );
      expect(preview.headline).toBe('Fleet docked at Sol Central (confederacy_central_command)');
      expect(preview.details).toEqual([]);
    });

    test('fleet_dock object base plus base_id is id-only, not [object Object]', () => {
      const preview = formatNotificationPreview(
        note('fleet_dock', {
          base: { name: 'Sol Central' },
          base_id: 'confederacy_central_command',
        }),
      );
      expect(preview.headline).toBe('Fleet docked at confederacy_central_command');
      expect(preview.headline).not.toContain('Sol Central');
      expect(preview.details).toEqual([]);
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      expect(preview.headline).not.toContain('{');
    });

    test('fleet_dock with message joins identity into the headline with an em dash', () => {
      const preview = formatNotificationPreview(
        note('fleet_dock', {
          message: 'Your fleet has docked.',
          base_name: 'Haven Exchange',
          base_id: 'haven_exchange',
        }),
      );
      expect(preview.headline).toBe('Your fleet has docked — Haven Exchange (haven_exchange)');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('Your fleet has docked.;');
    });

    test('no-docked_at bag prints preferred location scalars and does not leak message=/tick=', () => {
      const notification = note('emergency_warp_stabilizer', {
        message: 'Stabilizer fired.',
        tick: 1442,
        command: 'emergency_warp_stabilizer',
        system_name: 'Sol',
        poi_name: 'Earth Station',
        base_id: 'earth_station',
        base_name: 'Earth Station',
        system_id: 'sol',
        poi_id: 'earth',
        ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
        player: { username: 'Marlowe' },
        cargo: { ore_iron: 5 },
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const joined = preview.details.join('\n');

      expect(preview.headline).toBe('Stabilizer fired.');
      expect(preview.details).toEqual([
        'system_name=Sol',
        'poi_name=Earth Station',
        'base_id=earth_station',
        'base_name=Earth Station',
      ]);
      expect(joined).not.toContain('system_id=');
      expect(joined).not.toContain('poi_id=');
      expect(joined).not.toContain('message=');
      expect(joined).not.toContain('tick=');
      expect(joined).not.toContain('command=');
      expect(output).not.toContain('Dust Devil');
      expect(output).not.toContain('Marlowe');
      expectNoNestedJsonDump(output);
    });

    test('nested location without docked_at uses nested scalars, not outer bag keys', () => {
      const preview = formatNotificationPreview(
        note('passenger_stranded', {
          message: 'You were stranded.',
          tick: 88,
          location: {
            system_name: 'Alfirk',
            poi_name: 'Alfirk Gate',
            system_id: 'alfirk',
            poi_id: 'alfirk_gate',
          },
        }),
      );
      expect(preview.headline).toBe('You were stranded.');
      expect(preview.details).toEqual([
        'system_name=Alfirk',
        'poi_name=Alfirk Gate',
        'system_id=alfirk',
        'poi_id=alfirk_gate',
        'Use: get_status',
      ]);
      expect(preview.details.join('\n')).not.toContain('message=');
      expect(preview.details.join('\n')).not.toContain('tick=');
    });

    test('nested location with docked_at uses the dock line instead of location scalars', () => {
      const preview = formatNotificationPreview(
        note('mobile_capital_transit', {
          location: {
            docked_at: 'haven_exchange',
            poi_name: 'Haven Exchange',
            system_name: 'Sol',
            system_id: 'sol',
          },
        }),
      );
      expect(preview.headline).toBe('Mobile Capital jumped');
      expect(preview.details).toEqual(['Docked at: Haven Exchange (haven_exchange)']);
      expect(preview.details.join('\n')).not.toContain('system_name=');
      expect(preview.details).not.toContain('Use: get_status');
    });
  });

  describe('cloak, complete_mission, and error typed previews (0.597.1)', () => {
    const typedTypes = ['cloak', 'complete_mission', 'error'] as const;
    const emptyFallback = {
      cloak: { tag: 'CLOAK', headline: 'Cloak state changed', severity: 'neutral' },
      complete_mission: { tag: 'MISSION', headline: 'Mission complete', severity: 'success' },
      error: { tag: 'ERROR', headline: 'Error', severity: 'danger' },
    } as const;

    function note(
      msgType: string,
      data: Record<string, unknown> = {},
    ): {
      type: 'system';
      msg_type: string;
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: 'system',
        msg_type: msgType,
        timestamp: '2026-09-07T12:00:00.000Z',
        data,
      };
    }

    test('registers never-null handlers for cloak, complete_mission, and error', () => {
      for (const msgType of typedTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(msgType);
        const preview = formatNotificationPreview(note(msgType, {}));
        expect(preview.tag).toBe(emptyFallback[msgType].tag);
        expect(preview.headline).not.toBe('notification');
      }
    });

    test.each([...typedTypes])('empty %s bag uses last-resort headline without JSON dump', (msgType) => {
      const notification = note(msgType, {});
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const expected = emptyFallback[msgType];

      expect(preview.tag).toBe(expected.tag);
      expect(preview.headline).toBe(expected.headline);
      expect(preview.severity).toBe(expected.severity);
      expect(preview.details).toEqual([]);
      expect(output).toContain(`[${expected.tag}]`);
      expect(output).toContain(expected.headline);
      expect(output).not.toContain('{');
      expect(output).not.toContain('enabled=');
      expect(output).not.toContain('Use: get_missions');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      expectNoNestedJsonDump(output);
    });

    describe('cloak', () => {
      test('prints a fleet-pull message and adds no bearing', () => {
        const notification = note('cloak', {
          message: 'your fleet pulled you into a battle',
          enabled: false,
          cloak_strength: 0,
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('CLOAK');
        expect(preview.headline).toBe('your fleet pulled you into a battle');
        expect(preview.severity).toBe('warning');
        expect(preview.details).toContain('strength 0');
        expect(preview.details.join('\n')).not.toContain('bearing');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[CLOAK]');
        expect(output).toContain('your fleet pulled you into a battle');
        expect(output).not.toContain('bearing');
      });

      test('15-tick emergency message still shows strength 1 as a detail', () => {
        const notification = note('cloak', {
          message: 'Emergency cloak engaged for 15 ticks',
          enabled: true,
          cloak_strength: 1,
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('CLOAK');
        expect(preview.headline).toBe('Emergency cloak engaged for 15 ticks');
        expect(preview.details).toContain('strength 1');
        expect(preview.severity).toBe('info');
        expect(preview.headline).not.toContain('enabled=');
        expect(preview.details.join('\n')).not.toContain('enabled=');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[CLOAK]');
        expect(output).toContain('strength 1');
        expect(output).not.toContain('enabled=true');
        expectNoDiagnosticTokens(output);
      });

      test('headline already containing strength N does not duplicate the detail', () => {
        const preview = formatNotificationPreview(
          note('cloak', {
            message: 'Cloak engaged at strength 12',
            enabled: true,
            cloak_strength: 12,
          }),
        );
        expect(preview.headline).toBe('Cloak engaged at strength 12');
        expect(preview.details).not.toContain('strength 12');
        expect(preview.details.join('\n')).not.toContain('strength 12');
      });

      test('cloak_strength=N token in the headline skips the strength detail', () => {
        const preview = formatNotificationPreview(
          note('cloak', {
            message: 'cloak_strength=3 online',
            enabled: true,
            cloak_strength: 3,
          }),
        );
        expect(preview.headline).toBe('cloak_strength=3 online');
        expect(preview.details).not.toContain('strength 3');
      });

      test('strength 1 is not treated as shown inside strength 12', () => {
        const preview = formatNotificationPreview(
          note('cloak', {
            message: 'Cloak engaged at strength 12',
            enabled: true,
            cloak_strength: 1,
          }),
        );
        expect(preview.details).toContain('strength 1');
      });

      test('cloak_strength 0 is shown when disabled', () => {
        const preview = formatNotificationPreview(
          note('cloak', {
            message: 'Cloak dropped — fuel exhausted',
            enabled: false,
            cloak_strength: 0,
          }),
        );
        expect(preview.headline).toBe('Cloak dropped — fuel exhausted');
        expect(preview.details).toContain('strength 0');
        expect(preview.severity).toBe('warning');
      });

      test('missing enabled falls back to Cloak state changed, not disengaged', () => {
        const preview = formatNotificationPreview(note('cloak', { cloak_strength: 4 }));
        expect(preview.headline).toBe('Cloak state changed');
        expect(preview.details).toContain('strength 4');
        expect(preview.severity).toBe('neutral');
        expect(preview.headline).not.toBe('Cloak disengaged');
        expect(`${preview.headline}\n${preview.details.join('\n')}`).not.toContain('enabled=');
      });

      test('enabled true without message uses strength in the fallback headline', () => {
        const withStrength = formatNotificationPreview(note('cloak', { enabled: true, cloak_strength: 8 }));
        expect(withStrength.headline).toBe('Cloak engaged (strength 8)');
        expect(withStrength.details).not.toContain('strength 8');
        expect(withStrength.severity).toBe('info');

        const withoutStrength = formatNotificationPreview(note('cloak', { enabled: true }));
        expect(withoutStrength.headline).toBe('Cloak engaged');
        expect(withoutStrength.details).toEqual([]);
        expect(withoutStrength.severity).toBe('info');
      });

      test('enabled false without message is Cloak disengaged', () => {
        const preview = formatNotificationPreview(note('cloak', { enabled: false, cloak_strength: 0 }));
        expect(preview.headline).toBe('Cloak disengaged');
        expect(preview.details).toContain('strength 0');
        expect(preview.severity).toBe('warning');
      });

      test('non-boolean enabled is not treated as engaged or disengaged', () => {
        const preview = formatNotificationPreview(note('cloak', { enabled: 'true', cloak_strength: 2 }));
        expect(preview.headline).toBe('Cloak state changed');
        expect(preview.severity).toBe('neutral');
      });

      test('auto-dock flags print only when boolean true', () => {
        const both = formatNotificationPreview(
          note('cloak', {
            message: 'Emergency cloak engaged for 15 ticks',
            enabled: true,
            cloak_strength: 1,
            auto_docked: true,
            auto_undocked: true,
          }),
        );
        expect(both.details).toEqual(['strength 1', 'auto-docked', 'auto-undocked']);

        const dockedOnly = formatNotificationPreview(
          note('cloak', {
            message: 'Cloak engaged',
            enabled: true,
            cloak_strength: 2,
            auto_docked: true,
          }),
        );
        expect(dockedOnly.details).toEqual(['strength 2', 'auto-docked']);
        expect(dockedOnly.details).not.toContain('auto-undocked');

        const omitted = formatNotificationPreview(
          note('cloak', {
            message: 'Cloak engaged',
            enabled: true,
            cloak_strength: 2,
            auto_docked: false,
            auto_undocked: 'true',
          }),
        );
        expect(omitted.details).toEqual(['strength 2']);
        expect(omitted.details).not.toContain('auto-docked');
        expect(omitted.details).not.toContain('auto-undocked');

        const absent = formatNotificationPreview(
          note('cloak', { message: 'Cloak engaged', enabled: true, cloak_strength: 2 }),
        );
        expect(absent.details).toEqual(['strength 2']);
      });

      test('never prints enabled=true as a scalar bag', () => {
        const preview = formatNotificationPreview(note('cloak', { enabled: true, cloak_strength: 12 }));
        const joined = `${preview.headline}\n${preview.details.join('\n')}`;
        expect(joined).not.toContain('enabled=true');
        expect(joined).not.toContain('enabled=');
        expect(preview.headline).toBe('Cloak engaged (strength 12)');
      });
    });

    describe('complete_mission', () => {
      const receiptHeadline = 'Mission complete: Mayday at Cloudbank — 500 cr, XP: mining×40';

      test('compact receipt lives in the headline, not on two detail lines', () => {
        const notification = note('complete_mission', {
          mission_id: 'distress-1',
          mission_title: 'Mayday at Cloudbank',
          rewards: { credits: 500, skill_xp: { mining: 40 } },
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('MISSION');
        expect(preview.headline).toBe(receiptHeadline);
        expect(preview.details).toEqual([]);
        expect(preview.severity).toBe('success');
        expect(tableMessageFromPreview(preview)).toBe(receiptHeadline);
        expect(preview.headline).not.toContain('distress-1');
        expect(preview.details.join('\n')).not.toContain('get_missions');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[MISSION]');
        expect(output).toContain(receiptHeadline);
        expect(output).not.toContain('Use: get_missions');
        expect(output).not.toContain('omitted: rewards');
        expectNoDiagnosticTokens(output);
      });

      test('0 cr with empty skill_xp omits the XP clause', () => {
        const preview = formatNotificationPreview(
          note('complete_mission', {
            mission_title: 'Mayday at Cloudbank',
            rewards: { credits: 0, skill_xp: {} },
          }),
        );
        expect(preview.headline).toBe('Mission complete: Mayday at Cloudbank — 0 cr');
        expect(preview.headline).not.toContain('XP:');
        expect(preview.details).toEqual([]);
        expect(tableMessageFromPreview(preview)).toBe(preview.headline);
      });

      test('zero skill_xp counts do not print an XP clause', () => {
        const preview = formatNotificationPreview(
          note('complete_mission', {
            mission_title: 'Mayday at Cloudbank',
            rewards: { credits: 0, skill_xp: { mining: 0 } },
          }),
        );
        expect(preview.headline).toBe('Mission complete: Mayday at Cloudbank — 0 cr');
        expect(preview.headline).not.toContain('XP:');
      });

      test('non-finite skill_xp count is omitted beside a finite sibling', () => {
        const preview = formatNotificationPreview(
          note('complete_mission', {
            mission_title: 'Mayday at Cloudbank',
            rewards: { skill_xp: { mining: Number.NaN, piloting: 12 } },
          }),
        );
        expect(preview.headline).toBe('Mission complete: Mayday at Cloudbank — XP: piloting×12');
        expect(preview.headline).not.toContain('NaN');
      });

      test('title without rewards is Mission complete: title', () => {
        const preview = formatNotificationPreview(
          note('complete_mission', { mission_id: 'distress-1', mission_title: 'Mayday at Cloudbank' }),
        );
        expect(preview.headline).toBe('Mission complete: Mayday at Cloudbank');
        expect(preview.details).toEqual([]);
        expect(preview.headline).not.toContain('distress-1');
      });

      test('mission_id prints only when title is missing', () => {
        const preview = formatNotificationPreview(
          note('complete_mission', {
            mission_id: 'distress-1',
            rewards: { credits: 25, skill_xp: {} },
          }),
        );
        expect(preview.headline).toBe('Mission complete — 25 cr');
        expect(preview.details).toEqual(['id distress-1']);
        expect(tableMessageFromPreview(preview)).toBe('Mission complete — 25 cr; id distress-1');
      });

      test('XP-only rewards omit the credits clause', () => {
        const preview = formatNotificationPreview(
          note('complete_mission', {
            mission_title: 'Mayday at Cloudbank',
            rewards: { skill_xp: { mining: 40 } },
          }),
        );
        expect(preview.headline).toBe('Mission complete: Mayday at Cloudbank — XP: mining×40');
        expect(preview.headline).not.toContain(' cr');
      });

      test('non-object rewards are omitted from the headline', () => {
        const preview = formatNotificationPreview(
          note('complete_mission', {
            mission_title: 'Mayday at Cloudbank',
            rewards: [500, { mining: 40 }],
          }),
        );
        expect(preview.headline).toBe('Mission complete: Mayday at Cloudbank');
        expect(preview.details).toEqual([]);
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      });

      test('verbose extras may still append mission_id when title is present', () => {
        const preview = formatNotificationPreview(
          note('complete_mission', {
            mission_id: 'distress-1',
            mission_title: 'Mayday at Cloudbank',
            rewards: { credits: 500, skill_xp: { mining: 40 } },
          }),
          { verbose: true },
        );
        expect(preview.headline).toBe(receiptHeadline);
        expect(preview.details).toContain('mission_id=distress-1');
      });
    });

    describe('error', () => {
      test('combat_interrupt OpenAPI poll example leads with code: message', () => {
        const notification = note('error', {
          code: 'combat_interrupt',
          message: 'Mining interrupted by combat.',
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('ERROR');
        expect(preview.headline).toBe('combat_interrupt: Mining interrupted by combat.');
        expect(preview.details).toEqual([]);
        expect(preview.details.join('\n')).not.toContain('pending:');
        expect(preview.severity).toBe('danger');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[ERROR]');
        expect(output).not.toContain('[ACTION FAILED]');
        expect(output).not.toContain('pending:');
        expectNoDiagnosticTokens(output);
      });

      test('pending_command is a detail, not a headline prefix', () => {
        const preview = formatNotificationPreview(
          note('error', {
            code: 'action_pending',
            message: 'Already queued.',
            pending_command: 'mine',
          }),
        );
        expect(preview.headline).toBe('action_pending: Already queued.');
        expect(preview.headline.startsWith('pending:')).toBe(false);
        expect(preview.headline).not.toContain('pending: mine');
        expect(preview.details).toEqual(['pending: mine']);
        expect(tableMessageFromPreview(preview)).toBe('action_pending: Already queued.; pending: mine');
      });

      test('object details emit scalar bits only', () => {
        const preview = formatNotificationPreview(
          note('error', {
            code: 'action_pending',
            message: 'Already queued.',
            details: {
              hint: 'wait for the current action',
              tick: 88,
              nested: { hull: 12, name: 'Dust Devil' },
            },
          }),
        );
        expect(preview.details).toContain('hint=wait for the current action');
        expect(preview.details).toContain('tick=88');
        expect(preview.details.join('\n')).not.toContain('[object Object]');
        expect(preview.details.join('\n')).not.toContain('Dust Devil');
        expect(preview.details.join('\n')).not.toContain('"hull"');
        expectNoNestedJsonDump(preview.details.join('\n'));
      });

      test('string details become one line; arrays are skipped', () => {
        const stringDetails = formatNotificationPreview(
          note('error', {
            code: 'timeout',
            message: 'Timed out.',
            details: 'try again next tick',
          }),
        );
        expect(stringDetails.details).toEqual(['try again next tick']);

        const multiline = formatNotificationPreview(
          note('error', {
            code: 'timeout',
            message: 'Timed out.',
            details: 'first line\nsecond line',
          }),
        );
        expect(multiline.details).toEqual(['first line']);
        expect(multiline.details.join('\n')).not.toContain('second line');

        const arrayDetails = formatNotificationPreview(
          note('error', {
            code: 'timeout',
            message: 'Timed out.',
            details: [{ hull: 12 }, 'retry'],
          }),
        );
        expect(arrayDetails.details).toEqual([]);
        expectNoDiagnosticTokens(`${arrayDetails.headline}\n${arrayDetails.details.join('\n')}`);
      });

      test('code-only, message-only, and identical code/message headlines', () => {
        expect(formatNotificationPreview(note('error', { code: 'timeout' })).headline).toBe('timeout');
        expect(formatNotificationPreview(note('error', { message: 'Something broke.' })).headline).toBe(
          'Something broke.',
        );
        expect(formatNotificationPreview(note('error', { code: 'timeout', message: 'timeout' })).headline).toBe(
          'timeout',
        );
      });

      test('does not reuse the action_error tag or command/tick headline', () => {
        const preview = formatNotificationPreview(
          note('error', {
            code: 'combat_interrupt',
            message: 'Mining interrupted by combat.',
            command: 'mine',
            tick: 77,
          }),
        );
        expect(preview.tag).toBe('ERROR');
        expect(preview.tag).not.toBe('ACTION FAILED');
        expect(preview.headline).toBe('combat_interrupt: Mining interrupted by combat.');
        expect(preview.headline).not.toContain('mine failed');
        expect(preview.headline).not.toContain('tick 77');
      });
    });
  });

  describe('fleet lifecycle typed previews (0.597.1)', () => {
    function note(
      msgType: string,
      data: Record<string, unknown> = {},
    ): {
      type: 'system';
      msg_type: string;
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: 'system',
        msg_type: msgType,
        timestamp: '2026-09-07T12:00:00.000Z',
        data,
      };
    }

    test('registers a never-null handler for fleet', () => {
      expect(hasPreviewHandler('fleet')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('fleet');
      const preview = formatNotificationPreview(note('fleet', {}));
      expect(preview.tag).toBe('FLEET');
      expect(preview.headline).toBe('Fleet update');
      expect(preview.headline).not.toBe('notification');
    });

    describe('fleet_leader_promoted', () => {
      test('prefers the server message and omits raw action=', () => {
        const notification = note('fleet', {
          action: 'fleet_leader_promoted',
          message: 'Fleet leadership passed to Marlowe.',
          new_leader: 'Marlowe',
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('Fleet leadership passed to Marlowe.');
        expect(preview.details).toEqual([]);
        expect(preview.headline).not.toContain('action=');
        expect(preview.details.join('\n')).not.toContain('action=');
        expect(preview.details).not.toContain('Use: get_status');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[FLEET]');
        expect(output).not.toContain('Use: get_status');
        expect(output).not.toContain('action=');
        expectNoDiagnosticTokens(output);
      });

      test('missing message with new_leader uses the leadership fallback', () => {
        const preview = formatNotificationPreview(
          note('fleet', { action: 'fleet_leader_promoted', new_leader: 'Marlowe' }),
        );
        expect(preview.headline).toBe('Fleet leadership passed to Marlowe');
        expect(preview.details).toEqual([]);
        expect(preview.details).not.toContain('leader Marlowe');
        expect(preview.details).not.toContain('Use: get_status');
      });

      test('missing message and no leader is Fleet leadership changed', () => {
        const preview = formatNotificationPreview(note('fleet', { action: 'fleet_leader_promoted' }));
        expect(preview.headline).toBe('Fleet leadership changed');
        expect(preview.details).toEqual([]);
        expect(preview.details).not.toContain('Use: get_status');
      });

      test('mixed-case action token still matches the leadership fallback', () => {
        const preview = formatNotificationPreview(
          note('fleet', { action: 'Fleet_Leader_Promoted', new_leader: 'Marlowe' }),
        );
        expect(preview.headline).toBe('Fleet leadership passed to Marlowe');
        expect(preview.details).toEqual([]);
      });

      test('multiline message uses the first line', () => {
        const preview = formatNotificationPreview(
          note('fleet', {
            action: 'fleet_leader_promoted',
            message: 'Leadership passed to Marlowe.\nSecond line.',
            new_leader: 'Marlowe',
          }),
        );
        expect(preview.headline).toBe('Leadership passed to Marlowe.');
        expect(preview.headline).not.toContain('Second line');
        expect(preview.details).toEqual([]);
      });
    });

    describe('fleet_disbanded', () => {
      test('prefers the server message', () => {
        const preview = formatNotificationPreview(
          note('fleet', { action: 'fleet_disbanded', message: 'The fleet has disbanded.' }),
        );
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('The fleet has disbanded.');
        expect(preview.details).toEqual([]);
        expect(preview.headline).not.toContain('action=');
        expect(preview.details).not.toContain('Use: get_status');
      });

      test('empty or missing message falls back to Fleet disbanded without Use: get_status', () => {
        const missing = formatNotificationPreview(note('fleet', { action: 'fleet_disbanded' }));
        expect(missing.headline).toBe('Fleet disbanded');
        expect(missing.details).toEqual([]);
        expect(missing.details).not.toContain('Use: get_status');

        const empty = formatNotificationPreview(note('fleet', { action: 'fleet_disbanded', message: '' }));
        expect(empty.headline).toBe('Fleet disbanded');
        expect(empty.details).not.toContain('Use: get_status');

        const whitespace = formatNotificationPreview(note('fleet', { action: 'fleet_disbanded', message: '   ' }));
        expect(whitespace.headline).toBe('Fleet disbanded');
        expect(whitespace.details).not.toContain('Use: get_status');
      });
    });

    describe('fleet_member_died', () => {
      test('OpenAPI-style message plus player_name prefers the sentence', () => {
        const notification = note('fleet', {
          action: 'fleet_member_died',
          message: 'FleetPilot was destroyed and has left the fleet.',
          player_name: 'FleetPilot',
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('FleetPilot was destroyed and has left the fleet.');
        expect(preview.details).toEqual([]);
        expect(preview.headline).not.toContain('action=');
        expect(preview.details).not.toContain('Use: get_status');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[FLEET]');
        expect(output).not.toContain('Use: get_status');
        expectNoDiagnosticTokens(output);
      });

      test('missing message with player_name uses the destroyed-member fallback', () => {
        const preview = formatNotificationPreview(
          note('fleet', { action: 'fleet_member_died', player_name: 'FleetPilot' }),
        );
        expect(preview.headline).toBe('FleetPilot was destroyed and has left the fleet');
        expect(preview.details).toEqual([]);
        expect(preview.details).not.toContain('FleetPilot');
        expect(preview.details).not.toContain('Use: get_status');
      });

      test('missing message and player_name is A fleet member was destroyed', () => {
        const preview = formatNotificationPreview(note('fleet', { action: 'fleet_member_died' }));
        expect(preview.headline).toBe('A fleet member was destroyed');
        expect(preview.details).toEqual([]);
        expect(preview.details).not.toContain('Use: get_status');
      });
    });

    test('unknown future action with no message stays typed as Fleet {action}', () => {
      const preview = formatNotificationPreview(note('fleet', { action: 'fleet_merged' }));
      expect(preview.tag).toBe('FLEET');
      expect(preview.headline).toBe('Fleet fleet_merged');
      expect(preview.headline).not.toBe('notification');
      expect(preview.details).toEqual([]);
      expect(preview.details).not.toContain('Use: get_status');
      expect(`${preview.headline}\n${preview.details.join('\n')}`).not.toContain('action=');
    });

    test('missing action and message is Fleet update', () => {
      const preview = formatNotificationPreview(note('fleet', {}));
      expect(preview.tag).toBe('FLEET');
      expect(preview.headline).toBe('Fleet update');
      expect(preview.details).toEqual([]);
      expect(preview.details).not.toContain('Use: get_status');
    });

    test('leader and member details print only when not already in the headline', () => {
      const leaderInMessage = formatNotificationPreview(
        note('fleet', {
          action: 'fleet_leader_promoted',
          message: 'Fleet leadership passed to Marlowe.',
          new_leader: 'Marlowe',
        }),
      );
      expect(leaderInMessage.details).toEqual([]);

      const leaderDetail = formatNotificationPreview(
        note('fleet', {
          action: 'fleet_leader_promoted',
          message: 'Leadership changed.',
          new_leader: 'Marlowe',
        }),
      );
      expect(leaderDetail.headline).toBe('Leadership changed.');
      expect(leaderDetail.details).toEqual(['leader Marlowe']);
      expect(tableMessageFromPreview(leaderDetail)).toBe('Leadership changed.; leader Marlowe');

      const memberInMessage = formatNotificationPreview(
        note('fleet', {
          action: 'fleet_member_died',
          message: 'FleetPilot was destroyed and has left the fleet.',
          player_name: 'FleetPilot',
        }),
      );
      expect(memberInMessage.details).toEqual([]);

      const memberDetail = formatNotificationPreview(
        note('fleet', {
          action: 'fleet_member_died',
          message: 'A fleet member was destroyed.',
          player_name: 'FleetPilot',
        }),
      );
      expect(memberDetail.headline).toBe('A fleet member was destroyed.');
      expect(memberDetail.details).toEqual(['FleetPilot']);

      const both = formatNotificationPreview(
        note('fleet', {
          action: 'fleet_merged',
          message: 'Fleet roster updated.',
          new_leader: 'Marlowe',
          player_name: 'FleetPilot',
        }),
      );
      expect(both.details).toEqual(['leader Marlowe', 'FleetPilot']);
    });

    test('object new_leader and player_name do not dump', () => {
      const preview = formatNotificationPreview(
        note('fleet', {
          action: 'fleet_leader_promoted',
          message: 'Leadership changed.',
          new_leader: { username: 'Marlowe' },
          player_name: { username: 'FleetPilot' },
        }),
      );
      expect(preview.headline).toBe('Leadership changed.');
      expect(preview.details).toEqual([]);
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
    });

    test('no diagnostic tokens and no Use: get_status on any msg_type=fleet path', () => {
      const payloads: Record<string, unknown>[] = [
        {},
        { action: 'fleet_leader_promoted' },
        { action: 'fleet_leader_promoted', new_leader: 'Marlowe' },
        { action: 'fleet_disbanded' },
        { action: 'fleet_disbanded', message: '' },
        { action: 'fleet_member_died' },
        { action: 'fleet_member_died', player_name: 'FleetPilot' },
        { action: 'fleet_merged' },
        { action: 'fleet_leader_promoted', message: 'Leadership changed.', new_leader: 'Marlowe' },
      ];
      for (const data of payloads) {
        const notification = note('fleet', data);
        const preview = formatNotificationPreview(notification);
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(preview.tag).toBe('FLEET');
        expect(preview.details).not.toContain('Use: get_status');
        expect(output).not.toContain('Use: get_status');
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${output}`);
      }
    });

    test('three-way collision: fleet action vs msg_type=fleet_disbanded vs action_result.command', () => {
      expect(hasPreviewHandler('fleet')).toBe(true);
      expect(hasPreviewHandler('fleet_disbanded')).toBe(true);
      expect(hasPreviewHandler('action_result')).toBe(true);

      const lifecycle = formatNotificationPreview({
        type: 'system',
        msg_type: 'fleet',
        data: { action: 'fleet_disbanded', message: 'The fleet has disbanded.' },
      });
      expect(lifecycle.tag).toBe('FLEET');
      expect(lifecycle.headline).toBe('The fleet has disbanded.');
      expect(lifecycle.details).not.toContain('Use: get_status');

      const move = formatNotificationPreview({
        type: 'system',
        msg_type: 'fleet_disbanded',
        data: {},
      });
      expect(move.headline).toBe('Fleet disbanded');
      expect(move.details).toContain('Use: get_status');

      const actionResult = formatNotificationPreview({
        type: 'system',
        msg_type: 'action_result',
        data: { command: 'fleet_disbanded', tick: 1523, result: {} },
      });
      expect(actionResult.tag).toBe('ACTION RESULT');
      expect(actionResult.headline).toBe('Fleet disbanded (tick 1523)');
      expect(actionResult.details).toContain('Use: get_status');

      const lifecycleEmpty = formatNotificationPreview({
        type: 'system',
        msg_type: 'fleet',
        data: { action: 'fleet_disbanded', message: '' },
      });
      expect(lifecycleEmpty.headline).toBe('Fleet disbanded');
      expect(lifecycleEmpty.details).not.toContain('Use: get_status');
    });
  });

  describe('ok fleet movement typed previews (0.597.1)', () => {
    const dockIdentity = 'Sol Central (confederacy_central_command)';
    const dockHeadline = `Your fleet has docked — ${dockIdentity}`;
    const openApiDock = {
      action: 'fleet_dock',
      message: 'Your fleet has docked.',
      base: 'Sol Central',
      base_id: 'confederacy_central_command',
    } as const;

    function note(
      msgType: string,
      data: Record<string, unknown> = {},
    ): {
      type: 'system';
      msg_type: string;
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: 'system',
        msg_type: msgType,
        timestamp: '2026-09-07T12:00:00.000Z',
        data,
      };
    }

    test('registers a never-null handler for ok', () => {
      expect(hasPreviewHandler('ok')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('ok');
      const preview = formatNotificationPreview(note('ok', {}));
      expect(preview.tag).toBe('OK');
      expect(preview.headline).toBe('OK');
      expect(preview.headline).not.toBe('notification');
    });

    describe('fleet_dock', () => {
      test('OpenAPI example with message joins identity into the headline, not details', () => {
        const notification = note('ok', { ...openApiDock });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe(dockHeadline);
        expect(preview.details).toEqual([]);
        expect(tableMessageFromPreview(preview)).toBe(dockHeadline);
        expect(formatNotificationMessage(notification)).toBe(dockHeadline);
        expect(preview.headline).not.toContain('Your fleet has docked.;');
        expect(preview.headline).not.toContain('Your fleet has docked.');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[FLEET]');
        expect(output).toContain(dockHeadline);
        expect(output).not.toContain('Use: get_status');
        expect(output).not.toContain('action=');
        expectNoDiagnosticTokens(output);
      });

      test('long message still ends with identity within maxLineLength 120', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_dock',
            message: 'A'.repeat(200),
            base: 'Sol Central',
            base_id: 'confederacy_central_command',
          }),
          { maxLineLength: 120 },
        );
        expect(preview.headline.length).toBeLessThanOrEqual(120);
        expect(preview.headline.endsWith(` — ${dockIdentity}`)).toBe(true);
        expect(preview.details).toEqual([]);
        expect(tableMessageFromPreview(preview)).toBe(preview.headline);
      });

      test('suffix that cannot fit uses identity alone', () => {
        const preview = formatNotificationPreview(note('ok', { ...openApiDock }), { maxLineLength: 44 });
        expect(preview.headline).toBe(dockIdentity);
        expect(preview.headline.length).toBeLessThanOrEqual(44);
        expect(preview.details).toEqual([]);
      });

      test('no-message string base headlines Fleet docked at Name (id)', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_dock',
            base: 'Sol Central',
            base_id: 'confederacy_central_command',
          }),
        );
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe(`Fleet docked at ${dockIdentity}`);
        expect(preview.details).toEqual([]);
        expect(tableMessageFromPreview(preview)).toBe(`Fleet docked at ${dockIdentity}`);
      });

      test('no-message base_name/base_id still headlines Name (id)', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_dock',
            base_name: 'Haven Exchange',
            base_id: 'haven_exchange',
          }),
        );
        expect(preview.headline).toBe('Fleet docked at Haven Exchange (haven_exchange)');
        expect(preview.details).toEqual([]);
      });

      test('object base plus base_id is id-only, not [object Object]', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_dock',
            base: { name: 'Sol Central' },
            base_id: 'confederacy_central_command',
          }),
        );
        expect(preview.headline).toBe('Fleet docked at confederacy_central_command');
        expect(preview.headline).not.toContain('Sol Central');
        expect(preview.details).toEqual([]);
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
        expect(preview.headline).not.toContain('{');
      });

      test('null base plus base_id is id-only', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_dock',
            base: null,
            base_id: 'confederacy_central_command',
          }),
        );
        expect(preview.headline).toBe('Fleet docked at confederacy_central_command');
        expect(preview.details).toEqual([]);
      });

      test('message that already contains identity keeps the server sentence', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_dock',
            message: `Docked at ${dockIdentity}.`,
            base: 'Sol Central',
            base_id: 'confederacy_central_command',
          }),
        );
        expect(preview.headline).toBe(`Docked at ${dockIdentity}.`);
        expect(preview.details).toEqual([]);
      });

      test('empty or whitespace message uses the no-message fallback', () => {
        const empty = formatNotificationPreview(
          note('ok', {
            action: 'fleet_dock',
            message: '',
            base: 'Sol Central',
            base_id: 'confederacy_central_command',
          }),
        );
        expect(empty.headline).toBe(`Fleet docked at ${dockIdentity}`);
        expect(empty.details).toEqual([]);

        const whitespace = formatNotificationPreview(
          note('ok', {
            action: 'fleet_dock',
            message: '   ',
            base: 'Sol Central',
            base_id: 'confederacy_central_command',
          }),
        );
        expect(whitespace.headline).toBe(`Fleet docked at ${dockIdentity}`);
      });

      test('mixed-case action token still dispatches to dock identity', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'Fleet_Dock',
            message: 'Your fleet has docked.',
            base: 'Sol Central',
            base_id: 'confederacy_central_command',
          }),
        );
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe(dockHeadline);
      });

      test('dock without identity is Fleet docked', () => {
        const preview = formatNotificationPreview(note('ok', { action: 'fleet_dock' }));
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('Fleet docked');
        expect(preview.details).toEqual([]);
      });

      test('does not print Use: get_status', () => {
        const preview = formatNotificationPreview(note('ok', { ...openApiDock }));
        expect(preview.details).not.toContain('Use: get_status');
        expect(stripAnsi(formatNotification(note('ok', { ...openApiDock })).join('\n'))).not.toContain(
          'Use: get_status',
        );
      });
    });

    describe('fleet_undock', () => {
      test('prefers the server message', () => {
        const preview = formatNotificationPreview(
          note('ok', { action: 'fleet_undock', message: 'Your fleet has undocked.' }),
        );
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('Your fleet has undocked.');
        expect(preview.details).toEqual([]);
        expect(preview.details).not.toContain('Use: get_status');
        expect(tableMessageFromPreview(preview)).toBe('Your fleet has undocked.');
      });

      test('missing message is Fleet undocked', () => {
        const preview = formatNotificationPreview(note('ok', { action: 'fleet_undock' }));
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('Fleet undocked');
        expect(preview.details).toEqual([]);
        expect(preview.details).not.toContain('Use: get_status');
      });

      test('empty or whitespace message uses the undock fallback', () => {
        expect(formatNotificationPreview(note('ok', { action: 'fleet_undock', message: '' })).headline).toBe(
          'Fleet undocked',
        );
        expect(formatNotificationPreview(note('ok', { action: 'fleet_undock', message: '   ' })).headline).toBe(
          'Fleet undocked',
        );
      });
    });

    describe('fleet_travel and fleet_jump', () => {
      test('no-message travel puts destination and arrival tick in the headline', () => {
        const preview = formatNotificationPreview(
          note('ok', { action: 'fleet_travel', destination: 'Alfirk', arrival_tick: 900 }),
        );
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('Fleet traveling → Alfirk (arrival tick 900)');
        expect(preview.details).toEqual([]);
        expect(tableMessageFromPreview(preview)).toBe('Fleet traveling → Alfirk (arrival tick 900)');
      });

      test('no-message jump puts destination and arrival tick in the headline', () => {
        const preview = formatNotificationPreview(
          note('ok', { action: 'fleet_jump', destination: 'Alfirk', arrival_tick: 900 }),
        );
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('Fleet jumping → Alfirk (arrival tick 900)');
        expect(preview.details).toEqual([]);
      });

      test('message travel attaches destination and tick as details', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message: 'Your fleet has departed.',
            destination: 'Alfirk',
            arrival_tick: 900,
          }),
        );
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('Your fleet has departed.');
        expect(preview.details).toEqual(['→ Alfirk', 'arrival tick 900']);
        expect(tableMessageFromPreview(preview)).toBe('Your fleet has departed.; → Alfirk');
      });

      test('message jump attaches destination and tick as details', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            message: 'Your fleet is jumping.',
            destination: 'Alfirk',
            arrival_tick: 900,
          }),
        );
        expect(preview.headline).toBe('Your fleet is jumping.');
        expect(preview.details).toEqual(['→ Alfirk', 'arrival tick 900']);
      });

      test('does not duplicate destination or tick already in the message', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message: 'Traveling to Alfirk, arrival tick 900.',
            destination: 'Alfirk',
            arrival_tick: 900,
          }),
        );
        expect(preview.headline).toBe('Traveling to Alfirk, arrival tick 900.');
        expect(preview.details).toEqual([]);
      });

      test('travel with destination only, jump with arrival only, and empty movement', () => {
        const destOnly = formatNotificationPreview(note('ok', { action: 'fleet_travel', destination: 'Alfirk' }));
        expect(destOnly.headline).toBe('Fleet traveling → Alfirk');
        expect(destOnly.details).toEqual([]);

        const arrivalOnly = formatNotificationPreview(note('ok', { action: 'fleet_jump', arrival_tick: 900 }));
        expect(arrivalOnly.headline).toBe('Fleet jumping (arrival tick 900)');
        expect(arrivalOnly.details).toEqual([]);

        const emptyTravel = formatNotificationPreview(note('ok', { action: 'fleet_travel' }));
        expect(emptyTravel.headline).toBe('Fleet traveling');
        expect(emptyTravel.details).toEqual([]);

        const emptyJump = formatNotificationPreview(note('ok', { action: 'fleet_jump' }));
        expect(emptyJump.headline).toBe('Fleet jumping');
        expect(emptyJump.details).toEqual([]);
      });

      test('object destination is ignored, not stringified', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message: 'Your fleet has departed.',
            destination: { name: 'Alfirk' },
            arrival_tick: 900,
          }),
        );
        expect(preview.headline).toBe('Your fleet has departed.');
        expect(preview.details).toEqual(['arrival tick 900']);
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
        expect(preview.details.join('\n')).not.toContain('{');
      });
    });

    describe('fleet pathfinder redirect and fleet_jump bearing', () => {
      test('fleet_pathfinder_redirect is a fleet frame and not a new notification type', () => {
        expect(hasPreviewHandler('ok')).toBe(true);
        expect(hasPreviewHandler('fleet_pathfinder_redirect')).toBe(false);
        expect(NOTIFICATION_TYPES).toContain('ok');
        expect(NOTIFICATION_TYPES).not.toContain('fleet_pathfinder_redirect');

        const notification = note('ok', {
          action: 'fleet_pathfinder_redirect',
          message: 'Heading locked.\nFuel stays on the server.',
          bearing: 90,
          destination: 'alfirk_belt',
          destination_name: 'Alfirk Belt',
          arrival_tick: 900,
          fuel: 12,
          fuel_cost: 40,
        });
        const preview = formatNotificationPreview(notification);
        const output = stripAnsi(formatNotification(notification, { noTimestamp: true }).join('\n'));
        expect(preview.tag).toBe('FLEET');
        expect(preview.headline).toBe('Heading locked.');
        expect(preview.details).toEqual(['bearing 90']);
        expect(formatNotificationMessage(notification)).toBe('Heading locked.; bearing 90');
        expect(output).toContain('[FLEET]');
        expect(output).toContain('Heading locked.');
        expect(output).toContain('bearing 90');
        expect(output).not.toContain('[OK]');
        const text = `${preview.headline}\n${preview.details.join('\n')}\n${output}`;
        for (const token of ['alfirk_belt', 'Alfirk Belt', 'arrival', '900', 'fuel', '12', '40', 'Fuel stays']) {
          expect(text).not.toContain(token);
        }
        expectNoDiagnosticTokens(text);
      });

      test('a blank redirect message uses the fleet fallback and prints bearing 0', () => {
        const zero = formatNotificationPreview(
          note('ok', { action: 'Fleet_Pathfinder_Redirect', message: '   ', bearing: 0 }),
        );
        expect(zero.tag).toBe('FLEET');
        expect(zero.headline).toBe('Fleet pathfinder redirect');
        expect(zero.details).toEqual(['bearing 0']);

        const negativeZero = formatNotificationPreview(
          note('ok', { action: 'fleet_pathfinder_redirect', bearing: -0 }),
        );
        expect(negativeZero.headline).toBe('Fleet pathfinder redirect');
        expect(negativeZero.details).toEqual(['bearing 0']);

        const fraction = formatNotificationPreview(
          note('ok', { action: 'fleet_pathfinder_redirect', message: '  Heading locked.  ', bearing: 11.25 }),
        );
        expect(fraction.headline).toBe('Heading locked.');
        expect(fraction.details).toEqual(['bearing 11.25']);
      });

      test('an omitted or non-finite redirect bearing adds nothing', () => {
        const omitted = formatNotificationPreview(note('ok', { action: 'fleet_pathfinder_redirect' }));
        expect(omitted.tag).toBe('FLEET');
        expect(omitted.headline).toBe('Fleet pathfinder redirect');
        expect(omitted.details).toEqual([]);

        for (const bearing of [Number.NaN, Number.POSITIVE_INFINITY, '90', null, {}, true] as const) {
          const preview = formatNotificationPreview(
            note('ok', { action: 'fleet_pathfinder_redirect', message: 'Heading locked.', bearing }),
          );
          expect(preview.headline).toBe('Heading locked.');
          expect(preview.details).toEqual([]);
        }
      });

      test('fleet_jump keeps destination and arrival and adds a finite bearing, including 0', () => {
        const withMessage = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            message: 'Your fleet is jumping.',
            destination: 'lacaille_9352',
            destination_name: 'Lacaille 9352',
            arrival_tick: 900,
            bearing: 0,
          }),
        );
        expect(withMessage.tag).toBe('FLEET');
        expect(withMessage.headline).toBe('Your fleet is jumping.');
        expect(withMessage.details).toEqual(['→ Lacaille 9352 (lacaille_9352)', 'arrival tick 900', 'bearing 0']);

        const noMessage = formatNotificationPreview(
          note('ok', { action: 'fleet_jump', destination: 'Alfirk', arrival_tick: 900, bearing: -0 }),
        );
        expect(noMessage.headline).toBe('Fleet jumping → Alfirk (arrival tick 900)');
        expect(noMessage.details).toEqual(['bearing 0']);
      });

      test('a pathfinder fleet_jump prints bearing instead of inventing arrival_tick and keeps destination_name', () => {
        const named = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            destination: '',
            destination_name: 'Lacaille 9352',
            bearing: 45,
          }),
        );
        expect(named.headline).toBe('Fleet jumping → Lacaille 9352');
        expect(named.details).toEqual(['bearing 45']);
        expect(named.headline).not.toContain('arrival');

        const message = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            message: 'Your fleet is drifting.',
            destination: '',
            destination_name: 'Lacaille 9352',
            bearing: 180.5,
          }),
        );
        expect(message.headline).toBe('Your fleet is drifting.');
        expect(message.details).toEqual(['→ Lacaille 9352', 'bearing 180.5']);
        expect(message.details.join('\n')).not.toContain('arrival');

        const empty = formatNotificationPreview(
          note('ok', { action: 'fleet_jump', destination: '', destination_name: '   ', bearing: Number.NaN }),
        );
        expect(empty.headline).toBe('Fleet jumping');
        expect(empty.details).toEqual([]);
      });

      test('fleet_travel does not print bearing', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message: 'Your fleet has departed.',
            destination: 'Alfirk',
            arrival_tick: 900,
            bearing: 10,
          }),
        );
        expect(preview.headline).toBe('Your fleet has departed.');
        expect(preview.details).toEqual(['→ Alfirk', 'arrival tick 900']);
        expect(preview.details.join('\n')).not.toContain('bearing');
      });
    });

    describe('artillery_hit ok frames (0.798.0)', () => {
      const openApiHit = {
        type: 'artillery_hit',
        message: 'Bombardment Battery of Highwater hit your ship for 1200 damage.',
        station_id: '9e264fc464204c8d90468fdb0d76b191',
        poi_id: 'blackthorn_belt',
        damage: 1200,
      };
      const facts = 'station_id 9e264fc464204c8d90468fdb0d76b191; poi_id blackthorn_belt; damage 1200';
      const headline = `Bombardment Battery of Highwater hit your ship for 1200 damage. — ${facts}`;

      test('previews the message and adds station_id, poi_id, and damage', () => {
        expect(hasPreviewHandler('ok')).toBe(true);
        expect(hasPreviewHandler('artillery_hit')).toBe(false);
        expect(NOTIFICATION_TYPES).toContain('ok');
        expect(NOTIFICATION_TYPES).not.toContain('artillery_hit');

        const notification = note('ok', { ...openApiHit });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('OK');
        expect(preview.headline).toBe(headline);
        expect(preview.details).toEqual([]);
        expect(tableMessageFromPreview(preview)).toBe(headline);
        const fitted = formatNotificationPreview(notification, { maxLineLength: 120 });
        expect(fitted.headline.length).toBeLessThanOrEqual(120);
        expect(fitted.headline.endsWith(facts)).toBe(true);
        expect(formatNotificationMessage(notification)).toBe(fitted.headline);
        const output = stripAnsi(formatNotification(notification, { noTimestamp: true }).join('\n'));
        expect(output).toContain('[OK]');
        expect(output).toContain(headline);
        expect(output).not.toContain('[COMBAT]');
        expect(output).not.toContain('[FLEET]');
        expect(output).not.toContain('[BATTLE]');
        const text = `${preview.headline}\n${preview.details.join('\n')}\n${output}`;
        expect(text).not.toContain('shooter');
        expect(text).not.toContain('target ship');
        expectNoDiagnosticTokens(text);
      });

      test('get_notifications table keeps the sent fields and does not relabel the frame as combat', () => {
        const rendered = renderStructuredResult('get_notifications', {
          count: 1,
          notifications: [
            {
              id: 'notification_artillery',
              type: 'system',
              msg_type: 'ok',
              timestamp: '2026-09-07T00:00:00Z',
              data: openApiHit,
            },
          ],
        });
        expect(rendered.success).toBe(true);
        const stdout = rendered.stdout.join('\n');
        const fitted = formatNotificationMessage({ msg_type: 'ok', data: openApiHit });
        expect(stdout).toContain(fitted);
        expect(stdout).toContain('station_id 9e264fc464204c8d90468fdb0d76b191');
        expect(stdout).toContain('poi_id blackthorn_belt');
        expect(stdout).toContain('damage 1200');
        expect(stdout).toContain('ok');
        expect(stdout).not.toContain('combat');
        expect(stdout).not.toContain('[COMBAT]');
      });

      test('omitted message prints Artillery hit and only the sent fields', () => {
        expect(formatNotificationPreview(note('ok', { type: 'artillery_hit' })).headline).toBe('Artillery hit');
        expect(
          formatNotificationPreview(note('ok', { type: 'artillery_hit', message: '   ', damage: 0 })).headline,
        ).toBe('Artillery hit; damage 0');
        expect(
          formatNotificationPreview(
            note('ok', { type: 'artillery_hit', message: '   \nsecond line', station_id: 'base-1' }),
          ).headline,
        ).toBe('Artillery hit; station_id base-1');
        expect(
          formatNotificationPreview(note('ok', { type: 'ARTILLERY_HIT', poi_id: '  belt  ', damage: -0 })).headline,
        ).toBe('Artillery hit; poi_id belt; damage 0');
        expect(
          formatNotificationPreview(note('ok', { type: 'artillery_hit', damage: 9007199254740993n })).headline,
        ).toBe('Artillery hit; damage 9007199254740993');
        expect(formatNotificationPreview(note('ok', { type: 'artillery_hit', damage: -3 })).headline).toBe(
          'Artillery hit; damage -3',
        );
      });

      test('a message that already shows each labeled fact is left unchanged', () => {
        const message = `Already listed ${facts}.`;
        const preview = formatNotificationPreview(note('ok', { ...openApiHit, message }));
        expect(preview.headline).toBe(message);
        expect(preview.details).toEqual([]);

        const partial = formatNotificationPreview(
          note('ok', { ...openApiHit, message: 'Hit at poi_id blackthorn_belt.' }),
        );
        expect(partial.headline).toBe(
          'Hit at poi_id blackthorn_belt. — station_id 9e264fc464204c8d90468fdb0d76b191; damage 1200',
        );
      });

      test('multiline message keeps the first line and ignores unsent or non-integer fields', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            type: 'artillery_hit',
            message: '  First line.  \nstation_id should-not-parse',
            station_id: 'base-1\nextra',
            poi_id: 4,
            damage: '1200',
            base: 'Highwater',
            target: 'ship-9',
            shooter: 'Fort',
          }),
        );
        expect(preview.tag).toBe('OK');
        expect(preview.headline).toBe('First line. — station_id base-1');
        expect(preview.headline).not.toContain('should-not-parse');
        expect(preview.headline).not.toContain('extra');
        expect(preview.headline).not.toContain('Highwater');
        expect(preview.headline).not.toContain('ship-9');
        expect(preview.headline).not.toContain('Fort');
        expect(preview.details).toEqual([]);

        for (const damage of [1.5, Number.NaN, Number.POSITIVE_INFINITY, '1200', null, true, {}, []] as const) {
          const skipped = formatNotificationPreview(note('ok', { type: 'artillery_hit', message: 'Hit.', damage }));
          expect(skipped.headline).toBe('Hit.');
        }
        for (const stationId of ['', '   ', 9, { id: 'base-1' }, null] as const) {
          const skipped = formatNotificationPreview(
            note('ok', { type: 'artillery_hit', message: 'Hit.', station_id: stationId, poi_id: '' }),
          );
          expect(skipped.headline).toBe('Hit.');
        }
      });

      test('does not treat artillery_hit as fleet, arrival, or the artillery action_result command', () => {
        const stolen = formatNotificationPreview(
          note('ok', {
            type: 'artillery_hit',
            action: 'fleet_dock',
            message: 'Your fleet has docked.',
            base: 'Sol Central',
            base_id: 'confederacy_central_command',
            station_id: 'base-9',
            destination: 'Alfirk',
            damage: 4,
          }),
        );
        expect(stolen.tag).toBe('OK');
        expect(stolen.headline).toBe('Your fleet has docked. — station_id base-9; damage 4');
        expect(stolen.headline).not.toContain('Sol Central');
        expect(stolen.headline).not.toContain('Alfirk');

        const command = formatNotificationPreview(note('ok', { type: 'artillery', message: 'State updated.' }));
        expect(command.tag).toBe('OK');
        expect(command.headline).toBe('State updated.');
        expect(formatNotificationPreview(note('ok', { type: 'artillery' })).headline).toBe('OK');
      });
    });

    describe('arrival ok frames (0.645.3)', () => {
      const jumped = {
        action: 'jumped',
        system: 'Alpha Centauri',
        system_id: 'alpha_centauri',
        poi: 'new_providence',
        from_system: 'Sol',
        navigation_xp: 3,
        exploration_xp: 5,
        piloting_xp: 6,
      };
      const jumpedHeadline =
        'Jumped; system Alpha Centauri (alpha_centauri); POI new_providence; from Sol; XP piloting×6, exploration×5, navigation×3';

      test('jumped prints system, POI, from_system, and XP instead of a generic OK line', () => {
        const notification = note('ok', jumped);
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('OK');
        expect(preview.headline).toBe(jumpedHeadline);
        expect(preview.details).toEqual([]);
        expect(preview.headline).not.toBe('jumped');
        expect(tableMessageFromPreview(preview)).toBe(jumpedHeadline);
        expect(formatNotificationMessage(notification)).toBe(jumpedHeadline);
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[OK]');
        expect(output).toContain(jumpedHeadline);
        expectNoDiagnosticTokens(output);
      });

      test('arrived prints the POI name with poi_id and xp_gained, including 0', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'arrived',
            poi: 'Earth',
            poi_id: 'sol_earth',
            xp_gained: { navigation: 3, piloting: 0 },
          }),
        );
        expect(preview.headline).toBe('Arrived; POI Earth (sol_earth); XP navigation×3, piloting×0');
        expect(preview.details).toEqual([]);
        expect(preview.headline).not.toContain('arrived');
      });

      test('pathfinder_arrival message keeps labeled facts that the message does not already show', () => {
        const notification = note('ok', {
          action: 'pathfinder_arrival',
          message: 'Dropped out at Procyon.',
          system: 'Procyon',
          system_id: 'procyon',
          poi: 'new_providence',
          from_system: 'Sol',
          navigation_xp: 3,
        });
        const headline =
          'Dropped out at Procyon — system Procyon (procyon); POI new_providence; from Sol; XP navigation×3';
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).toBe(headline);
        expect(preview.details).toEqual([]);
        expect(formatNotificationMessage(notification)).toBe(headline);
      });

      test('a message that already contains each fact is left unchanged', () => {
        const message = 'Pathfinder arrival; system Procyon (procyon); POI new_providence; from Sol; XP navigation×3';
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'pathfinder_arrival',
            message,
            system: 'Procyon',
            system_id: 'procyon',
            poi: 'new_providence',
            from_system: 'Sol',
            navigation_xp: 3,
          }),
        );
        expect(preview.headline).toBe(message);
        expect(preview.details).toEqual([]);
      });

      test('does not treat a longer system token as already printed', () => {
        const preview = formatNotificationPreview(
          note('ok', { action: 'jumped', message: 'Entered system Solar.', system: 'Sol' }),
        );
        expect(preview.headline).toBe('Entered system Solar — system Sol');
      });

      test('action only is a label, not the raw action token', () => {
        expect(formatNotificationPreview(note('ok', { action: 'arrived' })).headline).toBe('Arrived');
        expect(formatNotificationPreview(note('ok', { action: 'jumped' })).headline).toBe('Jumped');
        expect(formatNotificationPreview(note('ok', { action: 'pathfinder_arrival' })).headline).toBe(
          'Pathfinder arrival',
        );
        expect(
          formatNotificationPreview(note('ok', { action: 'Pathfinder_Arrival', system: 'Procyon' })).headline,
        ).toBe('Pathfinder arrival; system Procyon');
      });

      test('whitespace message uses the no-message arrival line', () => {
        expect(
          formatNotificationPreview(note('ok', { action: 'arrived', message: '   ', poi_id: 'sol_earth' })).headline,
        ).toBe('Arrived; POI sol_earth');
      });

      test('system_id alone, equal poi and poi_id, and an explicit 0 scalar still print', () => {
        expect(formatNotificationPreview(note('ok', { action: 'jumped', system_id: 'alpha_centauri' })).headline).toBe(
          'Jumped; system alpha_centauri',
        );
        expect(
          formatNotificationPreview(note('ok', { action: 'arrived', poi: 'sol_earth', poi_id: 'sol_earth' })).headline,
        ).toBe('Arrived; POI sol_earth');
        expect(formatNotificationPreview(note('ok', { action: 'jumped', navigation_xp: 0 })).headline).toBe(
          'Jumped; XP navigation×0',
        );
      });

      test('xp_gained covers the same skill on the scalar fields, and an empty map adds no XP', () => {
        const covered = formatNotificationPreview(
          note('ok', { action: 'jumped', xp_gained: { navigation: 3 }, navigation_xp: 9 }),
        );
        expect(covered.headline).toBe('Jumped; XP navigation×3');
        expect(covered.headline).not.toContain('navigation×9');

        const empty = formatNotificationPreview(note('ok', { action: 'arrived', xp_gained: {}, from_system: 'Sol' }));
        expect(empty.headline).toBe('Arrived; from Sol');
        expect(empty.headline).not.toContain('XP');
      });

      test('bigint xp prints its digits, and object poi is ignored', () => {
        const big = formatNotificationPreview(
          note('ok', { action: 'arrived', xp_gained: { navigation: 9007199254740993n } }),
        );
        expect(big.headline).toBe('Arrived; XP navigation×9007199254740993');

        const objectPoi = formatNotificationPreview(
          note('ok', { action: 'arrived', poi: { name: 'Earth' }, poi_id: 'sol_earth' }),
        );
        expect(objectPoi.headline).toBe('Arrived; POI sol_earth');
        expectNoDiagnosticTokens(objectPoi.headline);
        expect(objectPoi.headline).not.toContain('{');
      });

      test('does not dump online_players or unknown_signature', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'arrived',
            poi: 'Earth',
            poi_id: 'sol_earth',
            unknown_signature: true,
            online_players: [{ username: 'Ibis' }],
          }),
        );
        expect(preview.headline).toBe('Arrived; POI Earth (sol_earth)');
        expect(preview.details).toEqual([]);
        expect(preview.headline).not.toContain('Ibis');
        expect(preview.headline).not.toContain('unknown_signature');
        expectNoNestedJsonDump(preview.headline);
      });

      test('long message keeps the arrival facts inside maxLineLength 120', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'arrived',
            message: 'A'.repeat(200),
            system: 'Sol',
            poi: 'Earth',
          }),
          { maxLineLength: 120 },
        );
        const suffix = ' — system Sol; POI Earth';
        expect(preview.headline.length).toBeLessThanOrEqual(120);
        expect(preview.headline.endsWith(suffix)).toBe(true);
        expect(preview.details).toEqual([]);
        expect(tableMessageFromPreview(preview)).toBe(preview.headline);
      });

      test('get_notifications table prints the arrival fields', () => {
        const rendered = renderStructuredResult('get_notifications', {
          count: 1,
          notifications: [
            {
              id: 'ok-jump-1',
              type: 'system',
              msg_type: 'ok',
              timestamp: '2026-09-07T12:00:00.000Z',
              data: jumped,
            },
          ],
        });
        expect(rendered.success).toBe(true);
        const stdout = rendered.stdout.join('\n');
        expect(stdout).toContain('ok');
        expect(stdout).toContain(jumpedHeadline);
        expect(stdout).not.toContain('=== Response ===');
      });

      test('jumped and pathfinder_arrival print claims, etag, and local laws after the headline', () => {
        const laws = {
          claims: [{ faction_name: 'Red Nebula', faction_tag: 'RNC', faction_id: 'fac_z', control: 0 }],
          local_laws_etag: 'none',
          local_laws: [
            {
              faction_tag: 'HAUL',
              faction_id: 'fac_haul',
              right: 'entry',
              laws: [{ type: 'entry', fine: 0 }],
              scheduled: [],
            },
          ],
        };
        const lines = [
          'Claims:',
          '  - Faction: Red Nebula, Tag: RNC, ID: fac_z, Control: 0',
          'Local laws etag: none',
          'Local laws:',
          '  - Tag: HAUL, ID: fac_haul',
          '    Right: entry',
          '    Laws:',
          '      - Type: entry, Fine: 0',
        ];
        const jumpedNote = note('ok', {
          ...jumped,
          ...laws,
          location: { claims: [{ faction_name: 'Location Claim' }] },
        });
        const preview = formatNotificationPreview(jumpedNote);
        expect(preview.headline).toBe(jumpedHeadline);
        expect(preview.details).toEqual(lines);
        expect(preview.details.join('\n')).not.toContain('Location Claim');
        expect(preview.details.join('\n')).not.toContain('unclaimed');
        const output = stripAnsi(formatNotification(jumpedNote).join('\n'));
        const headlineAt = output.indexOf(jumpedHeadline);
        expect(headlineAt).toBeGreaterThan(-1);
        let cursor = headlineAt;
        for (const line of lines) {
          const at = output.indexOf(line, cursor);
          expect(at).toBeGreaterThan(cursor);
          cursor = at;
        }

        const pathfinder = formatNotificationPreview(
          note('ok', { action: 'pathfinder_arrival', system: 'Procyon', ...laws }),
        );
        expect(pathfinder.headline).toBe('Pathfinder arrival; system Procyon');
        expect(pathfinder.details).toEqual(lines);

        const omitted = formatNotificationPreview(note('ok', jumped));
        expect(omitted.details).toEqual([]);
        expect(omitted.headline).toBe(jumpedHeadline);

        const blank = formatNotificationPreview(
          note('ok', {
            action: 'jumped',
            system: 'Sol',
            local_laws_etag: '   ',
            claims: [],
            local_laws: [null, 'nope'],
          }),
        );
        expect(blank.headline).toBe('Jumped; system Sol');
        expect(blank.details).toEqual([]);
        expect(blank.headline).not.toContain('Local laws');

        const arrived = formatNotificationPreview(
          note('ok', { action: 'arrived', poi: 'Earth', poi_id: 'sol_earth', ...laws }),
        );
        expect(arrived.headline).toBe('Arrived; POI Earth (sol_earth)');
        expect(arrived.details).toEqual([]);
        expect(arrived.headline).not.toContain('Red Nebula');
        expect(arrived.headline).not.toContain('Local laws');

        const fleet = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            destination: 'alpha_centauri',
            destination_name: 'Alpha Centauri',
            arrival_tick: 40,
            ...laws,
          }),
        );
        expect(fleet.headline).toBe('Fleet jumping → Alpha Centauri (alpha_centauri) (arrival tick 40)');
        expect(fleet.details).toEqual([]);
        expect(fleet.headline).not.toContain('Red Nebula');
        expect(fleet.details.join('\n')).not.toContain('Local laws');
      });

      test('a jump action_result prints the three blocks from result.details only', () => {
        const laws = {
          claims: [{ faction_name: 'Red Nebula', faction_tag: 'RNC', faction_id: 'fac_z', control: 1 }],
          local_laws_etag: 'etag-1',
          local_laws: [{ faction_tag: 'HAUL', right: '', laws: [{ type: 'aggression' }], scheduled: [] }],
        };
        const preview = formatNotificationPreview(
          note('action_result', {
            command: 'jump',
            tick: 9,
            result: {
              message: 'Arrived in Alfirk.',
              claims: [{ faction_name: 'Result Claim', faction_id: 'res' }],
              local_laws_etag: 'result-etag',
              location: { claims: [{ faction_name: 'Location Claim', faction_id: 'loc' }] },
              details: laws,
            },
          }),
        );
        expect(preview.headline).toBe('jump completed (tick 9)');
        expect(preview.details[0]).toBe('Arrived in Alfirk.');
        expect(preview.details).toContain('Claims:');
        expect(preview.details).toContain('  - Faction: Red Nebula, Tag: RNC, ID: fac_z, Control: 1');
        expect(preview.details).toContain('Local laws etag: etag-1');
        expect(preview.details).toContain('    Right:');
        expect(preview.details).toContain('      - Type: aggression');
        expect(preview.details.join('\n')).not.toContain('Result Claim');
        expect(preview.details.join('\n')).not.toContain('Location Claim');
        expect(preview.details.join('\n')).not.toContain('result-etag');
        const messageAt = preview.details.indexOf('Arrived in Alfirk.');
        const claimsAt = preview.details.indexOf('Claims:');
        expect(messageAt).toBeGreaterThanOrEqual(0);
        expect(claimsAt).toBeGreaterThan(messageAt);

        const omitted = formatNotificationPreview(
          note('action_result', {
            command: 'jump',
            tick: 9,
            result: { message: 'Arrived in Alfirk.', claims: laws.claims, local_laws: laws.local_laws },
          }),
        );
        expect(omitted.details).toEqual(['Arrived in Alfirk.']);

        const pathfinder = formatNotificationPreview(
          note('action_result', {
            command: 'pathfinder_arrival',
            tick: 9,
            result: { details: laws },
          }),
        );
        expect(pathfinder.headline).toBe('Pathfinder arrival (tick 9)');
        expect(pathfinder.details.join('\n')).not.toContain('Claims:');
        expect(pathfinder.details.join('\n')).not.toContain('Local laws');
        expect(pathfinder.details.join('\n')).not.toContain('Red Nebula');
      });
    });

    test('unknown action uses tag OK and prefers the server message', () => {
      const withMessage = formatNotificationPreview(note('ok', { action: 'ack', message: 'Command accepted.' }));
      expect(withMessage.tag).toBe('OK');
      expect(withMessage.headline).toBe('Command accepted.');
      expect(withMessage.details).toEqual([]);

      const noMessage = formatNotificationPreview(note('ok', { action: 'ack' }));
      expect(noMessage.tag).toBe('OK');
      expect(noMessage.headline).toBe('ack');
      expect(noMessage.details).toEqual([]);
    });

    test('missing action uses tag OK', () => {
      const withMessage = formatNotificationPreview(note('ok', { message: 'All good.' }));
      expect(withMessage.tag).toBe('OK');
      expect(withMessage.headline).toBe('All good.');
      expect(withMessage.details).toEqual([]);

      const empty = formatNotificationPreview(note('ok', {}));
      expect(empty.tag).toBe('OK');
      expect(empty.headline).toBe('OK');
      expect(empty.details).toEqual([]);
    });

    test('unknown action attaches unused identity and destination as details', () => {
      const preview = formatNotificationPreview(
        note('ok', {
          action: 'ack',
          message: 'Command accepted.',
          base: 'Sol Central',
          base_id: 'confederacy_central_command',
          destination: 'Alfirk',
        }),
      );
      expect(preview.tag).toBe('OK');
      expect(preview.headline).toBe('Command accepted.');
      expect(preview.details).toEqual([dockIdentity, '→ Alfirk']);
    });

    test('object action and object base do not dump on missing-action ok', () => {
      const preview = formatNotificationPreview(
        note('ok', {
          action: { name: 'fleet_dock' },
          base: { name: 'Sol Central' },
          base_id: 'confederacy_central_command',
        }),
      );
      expect(preview.tag).toBe('OK');
      expect(preview.headline).toBe('OK');
      expect(preview.details).toEqual(['confederacy_central_command']);
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      expect(`${preview.headline}\n${preview.details.join('\n')}`).not.toContain('{');
    });

    test('three-way collision: msg_type=ok vs msg_type=fleet_dock vs action_result.command=fleet_dock', () => {
      expect(hasPreviewHandler('ok')).toBe(true);
      expect(hasPreviewHandler('fleet_dock')).toBe(true);
      expect(hasPreviewHandler('action_result')).toBe(true);

      const okDock = note('ok', { ...openApiDock });
      const residualDock = note('fleet_dock', {
        base_name: 'Haven Exchange',
        base_id: 'haven_exchange',
      });
      const actionResultDock = {
        type: 'system',
        msg_type: 'action_result',
        timestamp: '2026-09-07T12:00:00.000Z',
        data: { command: 'fleet_dock', tick: 1523, result: {} },
      };

      const okPreview = formatNotificationPreview(okDock);
      expect(okPreview.tag).toBe('FLEET');
      expect(okPreview.headline).toBe(dockHeadline);
      expect(okPreview.details).toEqual([]);
      expect(okPreview.details).not.toContain('Use: get_status');
      expect(formatNotificationMessage(okDock)).toBe(dockHeadline);
      expect(formatNotificationMessage(okDock)).not.toBe('FLEET');
      expect(formatNotificationMessage(okDock)).not.toBe('ok');

      const residualPreview = formatNotificationPreview(residualDock);
      expect(residualPreview.tag).toBe('FLEET');
      expect(residualPreview.headline).toBe('Fleet docked at Haven Exchange (haven_exchange)');
      expect(residualPreview.details).toEqual([]);
      expect(residualPreview.details).not.toContain('Use: get_status');
      expect(formatNotificationMessage(residualDock)).toBe('Fleet docked at Haven Exchange (haven_exchange)');

      const actionPreview = formatNotificationPreview(actionResultDock);
      expect(actionPreview.tag).toBe('ACTION RESULT');
      expect(actionPreview.headline).toBe('Fleet docked (tick 1523)');
      expect(actionPreview.headline).not.toContain('completed');
      expect(formatNotificationMessage(actionResultDock)).toBe('Fleet docked (tick 1523)');
      expect(formatNotificationMessage(actionResultDock)).not.toBe('ACTION RESULT');

      expect(okPreview.headline).not.toBe(residualPreview.headline);
      expect(okPreview.headline).not.toBe(actionPreview.headline);
      expect(residualPreview.headline).not.toBe(actionPreview.headline);
    });

    describe('destination_name on transit-start ok pushes', () => {
      test('fleet travel and fleet jump headlines show the name and a different id', () => {
        const travel = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            destination: 'alfirk_belt',
            destination_name: 'Alfirk Belt',
            arrival_tick: 900,
          }),
        );
        expect(travel.tag).toBe('FLEET');
        expect(travel.headline).toBe('Fleet traveling → Alfirk Belt (alfirk_belt) (arrival tick 900)');
        expect(travel.details).toEqual([]);

        const jump = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            destination: 'lacaille_9352',
            destination_name: 'Lacaille 9352',
            arrival_tick: 900,
          }),
        );
        expect(jump.headline).toBe('Fleet jumping → Lacaille 9352 (lacaille_9352) (arrival tick 900)');
        expect(jump.details).toEqual([]);
      });

      test('a message that does not contain the name gains the name and id as a detail', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message: 'Your fleet has departed.',
            destination: 'alfirk_belt',
            destination_name: 'Alfirk Belt',
            arrival_tick: 900,
          }),
        );
        expect(preview.headline).toBe('Your fleet has departed.');
        expect(preview.details).toEqual(['→ Alfirk Belt (alfirk_belt)', 'arrival tick 900']);
      });

      test('a message that already contains the name is not replaced', () => {
        const message = 'Your fleet has departed for Alfirk Belt.';
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            message,
            destination: 'lacaille_9352',
            destination_name: 'Alfirk Belt',
            arrival_tick: 900,
          }),
        );
        expect(preview.headline).toBe(message);
        expect(preview.details).toEqual(['→ lacaille_9352', 'arrival tick 900']);
      });

      test('a message that already contains the name and the id gains neither again', () => {
        const message = 'Traveling to Alfirk Belt (alfirk_belt), arrival tick 900.';
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message,
            destination: 'alfirk_belt',
            destination_name: 'Alfirk Belt',
            arrival_tick: 900,
          }),
        );
        expect(preview.headline).toBe(message);
        expect(preview.details).toEqual([]);
      });

      test('a message that already contains the id still shows the name', () => {
        const message = 'Departed for alfirk_belt.';
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message,
            destination: 'alfirk_belt',
            destination_name: 'Alfirk Belt',
          }),
        );
        expect(preview.headline).toBe(message);
        expect(preview.details).toEqual(['→ Alfirk Belt']);
      });

      test('equal name and id stay a single token, and a name alone is enough', () => {
        const same = formatNotificationPreview(
          note('ok', { action: 'fleet_travel', destination: 'Alfirk', destination_name: 'Alfirk', arrival_tick: 900 }),
        );
        expect(same.headline).toBe('Fleet traveling → Alfirk (arrival tick 900)');

        const nameOnly = formatNotificationPreview(
          note('ok', { action: 'fleet_jump', destination_name: 'Lacaille 9352', arrival_tick: 900 }),
        );
        expect(nameOnly.headline).toBe('Fleet jumping → Lacaille 9352 (arrival tick 900)');
      });

      test('omitted, blank, or non-string destination_name keeps the id text', () => {
        const omitted = formatNotificationPreview(
          note('ok', { action: 'fleet_travel', destination: 'Alfirk', arrival_tick: 900 }),
        );
        expect(omitted.headline).toBe('Fleet traveling → Alfirk (arrival tick 900)');

        const blank = formatNotificationPreview(
          note('ok', { action: 'fleet_travel', destination: 'Alfirk', destination_name: '   ', arrival_tick: 900 }),
        );
        expect(blank.headline).toBe('Fleet traveling → Alfirk (arrival tick 900)');

        const objectName = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            destination: 'Alfirk',
            destination_name: { name: 'Alfirk Belt' },
            arrival_tick: 900,
          }),
        );
        expect(objectName.headline).toBe('Fleet jumping → Alfirk (arrival tick 900)');
        expect(objectName.headline).not.toContain('Alfirk Belt');
        expect(objectName.headline).not.toContain('{');
      });

      test('a longer word that starts with the name does not count as already containing it', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message: 'Solar route locked.',
            destination: 'Sol',
            destination_name: 'Sol',
          }),
        );
        expect(preview.headline).toBe('Solar route locked.');
        expect(preview.details).toEqual(['→ Sol']);
      });

      test('a longer word that starts with the id does not count as already containing it', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            message: 'Heading to AlfirkStation.',
            destination: 'Alfirk',
          }),
        );
        expect(preview.headline).toBe('Heading to AlfirkStation.');
        expect(preview.details).toEqual(['→ Alfirk']);
      });

      test('travel and jump ok pushes show the name and keep a different id', () => {
        const travel = formatNotificationPreview(
          note('ok', { action: 'travel', destination: 'sol_earth', destination_name: 'Earth' }),
        );
        expect(travel.tag).toBe('OK');
        expect(travel.headline).toBe('travel');
        expect(travel.details).toEqual(['→ Earth (sol_earth)']);
        expect(tableMessageFromPreview(travel)).toBe('travel; → Earth (sol_earth)');

        const jump = formatNotificationPreview(
          note('ok', {
            action: 'Jump',
            message: 'Jump started.',
            destination: 'lacaille_9352',
            destination_name: 'Lacaille 9352',
          }),
        );
        expect(jump.headline).toBe('Jump started.');
        expect(jump.details).toEqual(['→ Lacaille 9352 (lacaille_9352)']);
      });

      test('a travel message that already contains the name is not replaced', () => {
        const message = 'Traveling to Earth.';
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'travel',
            message,
            destination: 'sol_earth',
            destination_name: 'Earth',
          }),
        );
        expect(preview.headline).toBe(message);
        expect(preview.details).toEqual(['→ sol_earth']);
      });

      test('arrived, jumped, dock, undock, and other ok actions ignore destination_name', () => {
        const arrived = formatNotificationPreview(
          note('ok', {
            action: 'arrived',
            poi: 'Earth',
            poi_id: 'sol_earth',
            destination: 'sol_earth',
            destination_name: 'Should Not Appear',
          }),
        );
        expect(arrived.headline).toBe('Arrived; POI Earth (sol_earth)');
        expect(arrived.headline).not.toContain('Should Not Appear');
        expect(arrived.details).toEqual([]);

        const jumped = formatNotificationPreview(
          note('ok', {
            action: 'jumped',
            system: 'Alpha Centauri',
            system_id: 'alpha_centauri',
            destination: 'alpha_centauri',
            destination_name: 'Should Not Appear',
          }),
        );
        expect(jumped.headline).toBe('Jumped; system Alpha Centauri (alpha_centauri)');
        expect(jumped.headline).not.toContain('Should Not Appear');

        const dock = formatNotificationPreview(
          note('ok', { action: 'dock', destination: 'earth_station', destination_name: 'Earth Station' }),
        );
        expect(dock.headline).toBe('dock');
        expect(dock.details).toEqual(['→ earth_station']);
        expect(dock.details.join('\n')).not.toContain('Earth Station');

        const undock = formatNotificationPreview(
          note('ok', { action: 'undock', destination: 'earth_station', destination_name: 'Earth Station' }),
        );
        expect(undock.headline).toBe('undock');
        expect(undock.details).toEqual(['→ earth_station']);

        const other = formatNotificationPreview(
          note('ok', {
            action: 'ack',
            message: 'Command accepted.',
            destination: 'Alfirk',
            destination_name: 'Alfirk Belt',
          }),
        );
        expect(other.headline).toBe('Command accepted.');
        expect(other.details).toEqual(['→ Alfirk']);
        expect(other.details.join('\n')).not.toContain('Alfirk Belt');
      });

      test('a system jump progress line does not read destination_name', () => {
        const preview = formatNotificationPreview(
          note('system', {
            action: 'jump',
            destination: 'lacaille_9352',
            destination_name: 'Lacaille 9352',
            arrival_tick: 1433950,
          }),
        );
        expect(preview.tag).toBe('SYSTEM');
        expect(preview.headline).toBe('jump → lacaille_9352 (arrival tick 1433950)');
        expect(preview.headline).not.toContain('Lacaille 9352');
      });

      test('a jump departure prints finite fuel, including 0, and skips a headline that already says it', () => {
        const started = formatNotificationPreview(
          note('ok', {
            action: 'Jump',
            message: 'Jump started.',
            destination: 'lacaille_9352',
            destination_name: 'Lacaille 9352',
            fuel: 40,
            fuel_cost: 8,
            max_fuel: 100,
          }),
        );
        expect(started.tag).toBe('OK');
        expect(started.headline).toBe('Jump started.');
        expect(started.details).toEqual(['→ Lacaille 9352 (lacaille_9352)', 'fuel 40']);
        expect(started.details).not.toContain('Use: get_status');

        const zero = formatNotificationPreview(
          note('ok', { action: 'jump', destination: 'sol', destination_name: 'Sol', fuel: 0 }),
        );
        expect(zero.headline).toBe('jump');
        expect(zero.details).toEqual(['→ Sol (sol)', 'fuel 0']);

        const negativeZero = formatNotificationPreview(note('ok', { action: 'jump', fuel: -0 }));
        expect(negativeZero.headline).toBe('jump');
        expect(negativeZero.details).toEqual(['fuel 0']);

        const fraction = formatNotificationPreview(
          note('ok', { action: 'jump', message: 'Jump started.', fuel: 11.25 }),
        );
        expect(fraction.headline).toBe('Jump started.');
        expect(fraction.details).toEqual(['fuel 11.25']);

        const already = formatNotificationPreview(
          note('ok', {
            action: 'jump',
            message: 'Departing with fuel 40.',
            destination: 'lacaille_9352',
            destination_name: 'Lacaille 9352',
            fuel: 40,
          }),
        );
        expect(already.headline).toBe('Departing with fuel 40.');
        expect(already.details).toEqual(['→ Lacaille 9352 (lacaille_9352)']);

        const numberOnly = formatNotificationPreview(
          note('ok', { action: 'jump', message: 'Departing, 40 left.', fuel: 40 }),
        );
        expect(numberOnly.headline).toBe('Departing, 40 left.');
        expect(numberOnly.details).toEqual(['fuel 40']);

        const notification = note('ok', {
          action: 'jump',
          message: 'Jump started.',
          destination: 'lacaille_9352',
          destination_name: 'Lacaille 9352',
          fuel: 40,
        });
        const output = stripAnsi(formatNotification(notification, { noTimestamp: true }).join('\n'));
        expect(output).toContain('[OK]');
        expect(output).toContain('Jump started.');
        expect(output).toContain('fuel 40');
        expect(output).not.toContain('Use: get_status');
        expectNoDiagnosticTokens(`${started.headline}\n${started.details.join('\n')}\n${output}`);
      });

      test('an omitted, non-number, or non-finite jump fuel adds nothing', () => {
        const omitted = formatNotificationPreview(
          note('ok', { action: 'jump', message: 'Jump started.', destination: 'sol' }),
        );
        expect(omitted.headline).toBe('Jump started.');
        expect(omitted.details).toEqual(['→ sol']);

        for (const fuel of [Number.NaN, Number.POSITIVE_INFINITY, '40', null, {}, true, 40n] as const) {
          const preview = formatNotificationPreview(
            note('ok', { action: 'jump', message: 'Jump started.', destination: 'sol', fuel }),
          );
          expect(preview.headline).toBe('Jump started.');
          expect(preview.details).toEqual(['→ sol']);
          expect(preview.details.join('\n')).not.toContain('fuel');
        }
      });

      test('travel, arrival, fleet_jump, and the system jump line do not print departure fuel', () => {
        const travel = formatNotificationPreview(
          note('ok', { action: 'travel', destination: 'sol_earth', destination_name: 'Earth', fuel: 40 }),
        );
        expect(travel.headline).toBe('travel');
        expect(travel.details).toEqual(['→ Earth (sol_earth)']);
        expect(travel.details.join('\n')).not.toContain('fuel');

        const arrived = formatNotificationPreview(
          note('ok', { action: 'arrived', poi: 'Earth', poi_id: 'sol_earth', fuel: 0 }),
        );
        expect(arrived.headline).toBe('Arrived; POI Earth (sol_earth)');
        expect(arrived.details).toEqual([]);
        expect(arrived.headline).not.toContain('fuel');

        const jumped = formatNotificationPreview(
          note('ok', { action: 'jumped', system: 'Alpha Centauri', system_id: 'alpha_centauri', fuel: 40 }),
        );
        expect(jumped.headline).toBe('Jumped; system Alpha Centauri (alpha_centauri)');
        expect(jumped.details).toEqual([]);
        expect(jumped.headline).not.toContain('fuel');

        const pathfinder = formatNotificationPreview(
          note('ok', { action: 'pathfinder_arrival', system: 'Procyon', fuel: 11.25 }),
        );
        expect(pathfinder.headline).toBe('Pathfinder arrival; system Procyon');
        expect(pathfinder.details).toEqual([]);
        expect(pathfinder.headline).not.toContain('fuel');

        const fleet = formatNotificationPreview(
          note('ok', {
            action: 'fleet_jump',
            message: 'Your fleet is jumping.',
            destination: 'lacaille_9352',
            destination_name: 'Lacaille 9352',
            arrival_tick: 900,
            bearing: 45,
            fuel: 40,
            fuel_cost: 8,
          }),
        );
        expect(fleet.tag).toBe('FLEET');
        expect(fleet.headline).toBe('Your fleet is jumping.');
        expect(fleet.details).toEqual(['→ Lacaille 9352 (lacaille_9352)', 'arrival tick 900', 'bearing 45']);
        expect(fleet.details.join('\n')).not.toContain('fuel');

        const system = formatNotificationPreview(
          note('system', {
            action: 'jump',
            destination: 'lacaille_9352',
            arrival_tick: 1433950,
            fuel: 40,
            fuel_cost: 8,
          }),
        );
        expect(system.tag).toBe('SYSTEM');
        expect(system.headline).toBe('jump → lacaille_9352 (arrival tick 1433950)');
        expect(system.details).toEqual([]);
        expect(system.headline).not.toContain('fuel');
      });

      test('a newline in destination_name keeps only the first line', () => {
        const preview = formatNotificationPreview(
          note('ok', {
            action: 'fleet_travel',
            destination: 'alfirk_belt',
            destination_name: 'Alfirk Belt\nextra',
          }),
        );
        expect(preview.headline).toBe('Fleet traveling → Alfirk Belt (alfirk_belt)');
        expect(preview.headline).not.toContain('extra');
        expect(preview.headline).not.toContain('\n');
      });
    });

    test('no diagnostic tokens and no Use: get_status on documented fleet ok actions', () => {
      const payloads: Record<string, unknown>[] = [
        { ...openApiDock },
        { action: 'fleet_dock', base: 'Sol Central', base_id: 'confederacy_central_command' },
        { action: 'fleet_dock', base: { name: 'Sol Central' }, base_id: 'confederacy_central_command' },
        { action: 'fleet_undock' },
        { action: 'fleet_undock', message: 'Your fleet has undocked.' },
        { action: 'fleet_travel', destination: 'Alfirk', arrival_tick: 900 },
        { action: 'fleet_travel', message: 'Your fleet has departed.', destination: 'Alfirk' },
        { action: 'fleet_jump', destination: 'Alfirk', arrival_tick: 900 },
        { action: 'fleet_jump', message: 'Your fleet is jumping.', arrival_tick: 900 },
        { action: 'fleet_travel', destination: 'alfirk_belt', destination_name: 'Alfirk Belt', arrival_tick: 900 },
        {
          action: 'fleet_jump',
          message: 'Your fleet is jumping.',
          destination: 'lacaille_9352',
          destination_name: { name: 'Lacaille 9352' },
        },
        { action: 'travel', destination: 'sol_earth', destination_name: 'Earth' },
        { action: 'ack' },
        { message: 'All good.' },
        {},
      ];
      for (const data of payloads) {
        const notification = note('ok', data);
        const preview = formatNotificationPreview(notification);
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(preview.details).not.toContain('Use: get_status');
        expect(output).not.toContain('Use: get_status');
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${output}`);
      }
    });
  });

  describe('facility, station, and ranch typed previews', () => {
    const typedTypes = ['facility_rent_warning', 'facility_reclaimed', 'station_repaired', 'ranch_poached'] as const;
    const emptyFallback = {
      facility_rent_warning: { tag: 'RENT', headline: 'Rent overdue', severity: 'warning' },
      facility_reclaimed: { tag: 'FACILITY', headline: 'Facilities repossessed', severity: 'danger' },
      station_repaired: { tag: 'STATION', headline: 'Station is back in service', severity: 'success' },
      ranch_poached: { tag: 'RANCH', headline: 'Ranch poached', severity: 'warning' },
    } as const;

    function note(
      msgType: string,
      data: Record<string, unknown> = {},
    ): {
      type: 'system';
      msg_type: string;
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: 'system',
        msg_type: msgType,
        timestamp: '2026-09-07T12:00:00.000Z',
        data,
      };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return `${preview.headline}\n${preview.details.join('\n')}`;
    }

    test('registers never-null handlers for facility, station, and ranch types', () => {
      for (const msgType of typedTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(msgType);
        const preview = formatNotificationPreview(note(msgType, {}));
        expect(preview.tag).toBe(emptyFallback[msgType].tag);
        expect(preview.headline).not.toBe('notification');
      }
    });

    test.each([...typedTypes])('empty %s bag uses last-resort headline without JSON dump', (msgType) => {
      const notification = note(msgType, {});
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const expected = emptyFallback[msgType];

      expect(preview.tag).toBe(expected.tag);
      expect(preview.headline).toBe(expected.headline);
      expect(preview.severity).toBe(expected.severity);
      expect(preview.details).toEqual([]);
      expect(output).toContain(`[${expected.tag}]`);
      expect(output).toContain(expected.headline);
      expect(output).not.toContain('{');
      expect(output).not.toContain('Use:');
      expectNoDiagnosticTokens(previewText(preview));
      expectNoNestedJsonDump(output);
    });

    test('K13: table Type stays raw msg_type; Message is not the display tag', () => {
      for (const msgType of typedTypes) {
        const notification = note(msgType, {});
        const message = formatNotificationMessage(notification);
        expect(message).not.toBe(emptyFallback[msgType].tag);
        expect(message).toBe(tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 })));
        expect(stripAnsi(formatNotification(notification).join('\n'))).toContain(`[${emptyFallback[msgType].tag}]`);
      }
    });

    describe('facility_rent_warning', () => {
      test('prefers the server message and keeps arrears in details', () => {
        const notification = note('facility_rent_warning', {
          base_id: 'earth_station',
          base_name: 'Earth Station',
          message: 'Rent is overdue on your facilities.',
          credits_owed: 12000,
          facilities_behind: 2,
          missed_cycles: 3,
          grace_cycles: 260,
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('RENT');
        expect(preview.severity).toBe('warning');
        expect(preview.headline).toBe('Rent is overdue on your facilities.');
        expect(preview.headline).not.toContain('cycles missed');
        expect(preview.details).toEqual([
          'Earth Station (earth_station)',
          '12,000cr owed',
          '3 cycles missed',
          '2 facilities behind',
        ]);
        expect(previewText(preview)).not.toContain('260');
        expect(previewText(preview)).not.toContain('grace');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[RENT]');
        expect(output).not.toContain('[FACILITY_RENT_WARNING]');
        expect(output).not.toContain('Use:');
        expectNoDiagnosticTokens(output);
      });

      test('no-message fallback uses station identity', () => {
        const preview = formatNotificationPreview(
          note('facility_rent_warning', {
            base_id: 'earth_station',
            base_name: 'Earth Station',
            credits_owed: 500,
          }),
        );
        expect(preview.headline).toBe('Rent overdue at Earth Station (earth_station)');
        expect(preview.details).toEqual(['500cr owed']);
        expect(preview.details).not.toContain('Earth Station (earth_station)');
      });

      test('no-message without station identity is Rent overdue, never Rent overdue at Rent overdue', () => {
        const preview = formatNotificationPreview(note('facility_rent_warning', { credits_owed: 1 }));
        expect(preview.headline).toBe('Rent overdue');
        expect(preview.headline).not.toBe('Rent overdue at Rent overdue');
        expect(preview.details).toEqual(['1cr owed']);
      });

      test('credits_owed 0 prints 0cr owed', () => {
        const preview = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            credits_owed: 0,
          }),
        );
        expect(preview.details).toContain('0cr owed');
        expectNoDiagnosticTokens(previewText(preview));
      });

      test('facilities_behind 0 is omitted; positive prints', () => {
        const zero = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            facilities_behind: 0,
          }),
        );
        expect(zero.details.join('\n')).not.toContain('facilities behind');

        const positive = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            facilities_behind: 3,
          }),
        );
        expect(positive.details).toContain('3 facilities behind');
      });

      test('faction_id prints as faction {id}', () => {
        const preview = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Faction rent is overdue.',
            faction_id: 'fac_wardens',
            base_id: 'haven_exchange',
            base_name: 'Haven Exchange',
          }),
        );
        expect(preview.details).toContain('faction fac_wardens');
        expect(preview.details).toContain('Haven Exchange (haven_exchange)');
      });

      test('prints missed cycles without grace, including 0 and bigint', () => {
        const graceOnly = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            grace_cycles: 260,
          }),
        );
        expect(graceOnly.details.join('\n')).not.toContain('260');
        expect(graceOnly.details.join('\n')).not.toContain('cycles');

        const missedOnly = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            missed_cycles: 3,
          }),
        );
        expect(missedOnly.details).toContain('3 cycles missed');
        expect(missedOnly.details.join('\n')).not.toContain('grace');

        const both = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            missed_cycles: 0,
            grace_cycles: 260,
          }),
        );
        expect(both.details).toContain('0 cycles missed');
        expect(both.details.join('\n')).not.toContain('260');
        expect(both.details.join('\n')).not.toContain('/');

        const bigint = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            missed_cycles: 0n,
            grace_cycles: 260n,
          }),
        );
        expect(bigint.details).toContain('0 cycles missed');
        expect(bigint.details.join('\n')).not.toContain('260');

        const omitted = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
          }),
        );
        expect(omitted.details.join('\n')).not.toContain('cycles missed');

        const text = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            missed_cycles: '3',
          }),
        );
        expect(text.details.join('\n')).not.toContain('cycles missed');
      });

      test('facility_rent_warning omits cycles missed when the headline already includes it', () => {
        const preview = formatNotificationPreview(
          note('facility_rent_warning', {
            message: '0 cycles missed',
            missed_cycles: 0,
            grace_cycles: 260,
          }),
        );
        expect(preview.details).toEqual([]);
        expect(preview.headline).toBe('0 cycles missed');

        const stored = formatNotificationPreview(
          note('facility_rent_warning', {
            message: '0/260 cycles missed',
            missed_cycles: 0,
            grace_cycles: 260,
          }),
        );
        expect(stored.headline).toBe('0/260 cycles missed');
        expect(stored.details).toEqual(['0 cycles missed']);
      });

      test('non-string faction_id and object credits_owed do not dump', () => {
        const preview = formatNotificationPreview(
          note('facility_rent_warning', {
            message: 'Rent is overdue.',
            faction_id: { id: 'fac_wardens' },
            credits_owed: { amount: 12 },
            facilities_behind: Number.NaN,
          }),
        );
        expect(preview.details).toEqual([]);
        expectNoDiagnosticTokens(previewText(preview));
        expectNoNestedJsonDump(previewText(preview));
      });
    });

    describe('facility_reclaimed', () => {
      test('prefers the server message and prints station, faction, and digest', () => {
        const notification = note('facility_reclaimed', {
          base_id: 'earth_station',
          base_name: 'Earth Station',
          message: 'Unpaid facilities were repossessed.',
          facilities: ['Workshop', 'Recycler', 'Hangar'],
          faction_id: 'fac_wardens',
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('FACILITY');
        expect(preview.severity).toBe('danger');
        expect(preview.headline).toBe('Unpaid facilities were repossessed.');
        expect(preview.details).toEqual([
          'Earth Station (earth_station)',
          'faction fac_wardens',
          'Repossessed: Workshop, Recycler, Hangar',
        ]);
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[FACILITY]');
        expect(output).not.toContain('[FACILITY_RECLAIMED]');
        expect(output).not.toContain('Use:');
        expectNoDiagnosticTokens(output);
      });

      test('no-message with names uses station identity in the headline', () => {
        const preview = formatNotificationPreview(
          note('facility_reclaimed', {
            base_id: 'earth_station',
            base_name: 'Earth Station',
            facilities: ['Workshop'],
          }),
        );
        expect(preview.headline).toBe('Facilities repossessed at Earth Station (earth_station)');
        expect(preview.details).toEqual(['Repossessed: Workshop']);
        expect(preview.details).not.toContain('Earth Station (earth_station)');
      });

      test('no-message without station identity is Facilities repossessed', () => {
        const preview = formatNotificationPreview(note('facility_reclaimed', { facilities: ['Workshop'] }));
        expect(preview.headline).toBe('Facilities repossessed');
        expect(preview.details).toEqual(['Repossessed: Workshop']);
      });

      test('faction_id prints on reclaimed the same way as rent', () => {
        const preview = formatNotificationPreview(
          note('facility_reclaimed', {
            message: 'Faction facilities were repossessed.',
            faction_id: 'fac_wardens',
            facilities: ['Ore Refinery'],
          }),
        );
        expect(preview.details).toContain('faction fac_wardens');
        expect(preview.details).toContain('Repossessed: Ore Refinery');
      });

      test('facilities digest skips non-strings and caps at 6 names', () => {
        const mixed = formatNotificationPreview(
          note('facility_reclaimed', {
            message: 'Repossession complete.',
            facilities: ['Workshop', 1, null, { name: 'hidden' }, 'Recycler', ''],
          }),
        );
        expect(mixed.details).toContain('Repossessed: Workshop, Recycler');
        expect(previewText(mixed)).not.toContain('hidden');
        expectNoNestedJsonDump(previewText(mixed));

        const seven = formatNotificationPreview(
          note('facility_reclaimed', {
            message: 'Repossession complete.',
            facilities: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
          }),
        );
        expect(seven.details).toContain('Repossessed: A, B, C, D, E, F, +1 more');
        expect(seven.details.join('\n')).not.toContain('G');
      });
    });

    describe('station_repaired', () => {
      test('base_name headline and system detail', () => {
        const notification = note('station_repaired', {
          base_id: 'earth_station',
          base_name: 'Earth Station',
          system_id: 'sol',
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('STATION');
        expect(preview.severity).toBe('success');
        expect(preview.headline).toBe('Earth Station is back in service');
        expect(preview.details).toEqual(['in sol']);
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[STATION]');
        expect(output).not.toContain('Use: get_base');
        expect(output).not.toContain('[STATION_REPAIRED]');
      });

      test('falls back to base_id then Station is back in service', () => {
        const idOnly = formatNotificationPreview(note('station_repaired', { base_id: 'earth_station' }));
        expect(idOnly.headline).toBe('earth_station is back in service');
        expect(idOnly.details).toEqual([]);

        const empty = formatNotificationPreview(note('station_repaired', {}));
        expect(empty.headline).toBe('Station is back in service');
        expect(empty.details).toEqual([]);
      });

      test('skips system detail when already in the headline', () => {
        const preview = formatNotificationPreview(
          note('station_repaired', {
            base_name: 'in sol yards',
            system_id: 'sol',
          }),
        );
        expect(preview.headline).toBe('in sol yards is back in service');
        expect(preview.details).toEqual([]);
      });
    });

    describe('ranch_poached', () => {
      test('prefers the server message; herd and location are details', () => {
        const notification = note('ranch_poached', {
          ranch_id: 'ranch-ada-1',
          ranch_name: "Ada's Ranch",
          species_id: 'space_cattle',
          species_name: 'space cattle',
          poi_id: 'sol_cloudbank',
          poi_name: 'Cloudbank',
          system_id: 'sol',
          killer_id: 'player-raider',
          killer_name: 'Raider',
          herd_left: 12,
          message: "Raider poached space cattle at Ada's Ranch.",
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('RANCH');
        expect(preview.severity).toBe('warning');
        expect(preview.headline).toBe("Raider poached space cattle at Ada's Ranch.");
        expect(preview.details).toEqual(['herd left 12', 'Cloudbank (sol_cloudbank), sol']);
        const joined = previewText(preview);
        expect(joined).not.toContain('ranch-ada-1');
        expect(joined).not.toContain('player-raider');
        expect(joined).not.toContain('space_cattle');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[RANCH]');
        expect(output).not.toContain('[RANCH_POACHED]');
        expect(output).not.toContain('Use:');
        expectNoDiagnosticTokens(output);
      });

      test('no-message fallback interpolates killer, species, and ranch', () => {
        const full = formatNotificationPreview(
          note('ranch_poached', {
            killer_name: 'Raider',
            species_name: 'space cattle',
            ranch_name: "Ada's Ranch",
            herd_left: 4,
          }),
        );
        expect(full.headline).toBe("Raider poached space cattle at Ada's Ranch");
        expect(full.details).toEqual(['herd left 4']);

        const noRanch = formatNotificationPreview(
          note('ranch_poached', { killer_name: 'Raider', species_name: 'space cattle' }),
        );
        expect(noRanch.headline).toBe('Raider poached space cattle');

        const noSpecies = formatNotificationPreview(
          note('ranch_poached', { killer_name: 'Raider', ranch_name: "Ada's Ranch" }),
        );
        expect(noSpecies.headline).toBe("Raider poached at Ada's Ranch");

        const killerOnly = formatNotificationPreview(note('ranch_poached', { killer_name: 'Raider' }));
        expect(killerOnly.headline).toBe('Raider poached');
      });

      test('missing killer_name uses Ranch poached at {ranch_name}', () => {
        const preview = formatNotificationPreview(note('ranch_poached', { ranch_name: "Ada's Ranch", herd_left: 1 }));
        expect(preview.headline).toBe("Ranch poached at Ada's Ranch");
        expect(preview.details).toEqual(['herd left 1']);
      });

      test('herd_left 0 still prints', () => {
        const preview = formatNotificationPreview(
          note('ranch_poached', {
            message: 'The herd was wiped out.',
            herd_left: 0,
          }),
        );
        expect(preview.details).toContain('herd left 0');
        expectNoDiagnosticTokens(previewText(preview));
      });

      test('object killer and nested location do not dump', () => {
        const preview = formatNotificationPreview(
          note('ranch_poached', {
            message: 'Poaching reported.',
            killer_name: { username: 'Raider' },
            herd_left: { n: 0 },
            poi_name: { name: 'Cloudbank' },
          }),
        );
        expect(preview.headline).toBe('Poaching reported.');
        expect(preview.details).toEqual([]);
        expectNoDiagnosticTokens(previewText(preview));
        expectNoNestedJsonDump(previewText(preview));
      });

      test('ranch_poached system-only location prints the system id', () => {
        const preview = formatNotificationPreview(note('ranch_poached', { system_id: 'sol' }));
        expect(preview.details).toEqual(['sol']);
      });

      test('ranch_poached poi-only location prints the POI', () => {
        const preview = formatNotificationPreview(note('ranch_poached', { poi_name: 'Cloudbank' }));
        expect(preview.details).toEqual(['Cloudbank']);
      });
    });
  });

  describe('battle alert and drone scan/survey typed previews', () => {
    const typedTypes = ['battle_alert', 'drone_scan', 'drone_survey'] as const;
    const emptyFallback = {
      battle_alert: { tag: 'BATTLE', headline: 'Battle alert', severity: 'warning' },
      drone_scan: { tag: 'DRONE', headline: 'Scout scan complete', severity: 'info' },
      drone_survey: { tag: 'DRONE', headline: 'Survey complete', severity: 'info' },
    } as const;

    function note(
      msgType: string,
      data: Record<string, unknown> = {},
    ): {
      type: string;
      msg_type: string;
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: msgType === 'battle_alert' ? 'combat' : 'system',
        msg_type: msgType,
        timestamp: '2026-09-07T12:00:00.000Z',
        data,
      };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return `${preview.headline}\n${preview.details.join('\n')}`;
    }

    test('registers never-null handlers for battle alert and drone types', () => {
      for (const msgType of typedTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(msgType);
        const preview = formatNotificationPreview(note(msgType, {}));
        expect(preview.tag).toBe(emptyFallback[msgType].tag);
        expect(preview.headline).not.toBe('notification');
      }
    });

    test.each([...typedTypes])('empty %s bag uses last-resort headline without JSON dump', (msgType) => {
      const notification = note(msgType, {});
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const expected = emptyFallback[msgType];

      expect(preview.tag).toBe(expected.tag);
      expect(preview.headline).toBe(expected.headline);
      expect(preview.severity).toBe(expected.severity);
      expect(preview.details).toEqual([]);
      expect(output).toContain(`[${expected.tag}]`);
      expect(output).toContain(expected.headline);
      expect(output).not.toContain('{');
      expect(output).not.toContain('Use:');
      expectNoDiagnosticTokens(previewText(preview));
      expectNoNestedJsonDump(output);
    });

    test('K13: table Type stays raw msg_type; Message is not the display tag', () => {
      for (const msgType of typedTypes) {
        const notification = note(msgType, {});
        const message = formatNotificationMessage(notification);
        expect(message).not.toBe(emptyFallback[msgType].tag);
        expect(message).toBe(tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 })));
        expect(stripAnsi(formatNotification(notification).join('\n'))).toContain(`[${emptyFallback[msgType].tag}]`);
      }
    });

    describe('battle_alert', () => {
      const stubParticipants = [
        { player_id: 'p-stub', username: 'StubPilot', side_id: 1, zone: 'alpha' },
        { player_id: 'p-other', username: 'HiddenAce', side_id: 2, zone: 'bravo' },
      ];

      test('prefers the server message; ID and sides digest are details', () => {
        const notification = note('battle_alert', {
          battle_id: 'battle-42',
          system_id: 'sol',
          message: 'Battle underway in Sol',
          sides: [
            { side_id: 1, player_count: 2 },
            { side_id: 2, player_count: 3 },
          ],
          participants: stubParticipants,
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('BATTLE');
        expect(preview.severity).toBe('warning');
        expect(preview.headline).toBe('Battle underway in Sol');
        expect(preview.details).toEqual(['ID: battle-42', '2v3']);
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[BATTLE]');
        expect(output).not.toContain('[BATTLE_ALERT]');
        expect(output).not.toContain('Use: get_battle_status');
        expect(formatNotificationMessage(notification)).toBe('Battle underway in Sol; ID: battle-42');
        expectNoDiagnosticTokens(output);
        expectNoNestedJsonDump(output);
      });

      test('no-message fallback uses Battle in {system_id}', () => {
        const preview = formatNotificationPreview(
          note('battle_alert', {
            battle_id: 'battle-9',
            system_id: 'alfirk',
            sides: [{ side_id: 0, player_count: 5 }],
            participants: [],
          }),
        );
        expect(preview.headline).toBe('Battle in alfirk');
        expect(preview.details).toEqual(['ID: battle-9', '5']);
      });

      test('three-side digest is 2v3v4 after sort by side_id', () => {
        const preview = formatNotificationPreview(
          note('battle_alert', {
            battle_id: 'battle-3',
            message: 'Three-way fight.',
            sides: [
              { side_id: 3, player_count: 4 },
              { side_id: 1, player_count: 2 },
              { side_id: 2, player_count: 3 },
            ],
            participants: stubParticipants,
          }),
        );
        expect(preview.details).toContain('2v3v4');
        expect(preview.details.filter((line) => line.includes('v'))).toEqual(['2v3v4']);
        expect(preview.details).toHaveLength(2);
      });

      test('stub participant usernames are absent from the preview', () => {
        const preview = formatNotificationPreview(
          note('battle_alert', {
            battle_id: 'battle-42',
            message: 'Battle underway in Sol',
            sides: [
              { side_id: 1, player_count: 2 },
              { side_id: 2, player_count: 3 },
            ],
            participants: stubParticipants,
          }),
        );
        const joined = previewText(preview);
        expect(joined).not.toContain('StubPilot');
        expect(joined).not.toContain('HiddenAce');
        expect(joined).not.toContain('p-stub');
        expect(joined).not.toContain('alpha');
        const output = stripAnsi(
          formatNotification(
            note('battle_alert', {
              battle_id: 'battle-42',
              message: 'Battle underway in Sol',
              sides: [
                { side_id: 1, player_count: 2 },
                { side_id: 2, player_count: 3 },
              ],
              participants: stubParticipants,
            }),
          ).join('\n'),
        );
        expect(output).not.toContain('StubPilot');
        expectNoNestedJsonDump(output);
      });

      test('omits sides digest when empty, missing player_count, or non-finite side_id', () => {
        const empty = formatNotificationPreview(
          note('battle_alert', { message: 'Fight.', battle_id: 'b1', sides: [], participants: [] }),
        );
        expect(empty.details).toEqual(['ID: b1']);

        const missingCount = formatNotificationPreview(
          note('battle_alert', {
            message: 'Fight.',
            battle_id: 'b1',
            sides: [{ side_id: 1, player_count: 2 }, { side_id: 2 }],
            participants: [],
          }),
        );
        expect(missingCount.details.join('\n')).not.toContain('v');
        expect(missingCount.details).toEqual(['ID: b1']);

        const badSideId = formatNotificationPreview(
          note('battle_alert', {
            message: 'Fight.',
            battle_id: 'b1',
            sides: [
              { side_id: 1, player_count: 2 },
              { side_id: Number.NaN, player_count: 3 },
            ],
            participants: [],
          }),
        );
        expect(badSideId.details).toEqual(['ID: b1']);
        expectNoDiagnosticTokens(previewText(badSideId));

        const zeroCount = formatNotificationPreview(
          note('battle_alert', {
            message: 'Fight.',
            sides: [
              { side_id: 1, player_count: 0 },
              { side_id: 2, player_count: 3 },
            ],
            participants: [],
          }),
        );
        expect(zeroCount.details).toContain('0v3');
      });

      test('omits sides digest when a side is not a record', () => {
        const preview = formatNotificationPreview(
          note('battle_alert', {
            message: 'Fight.',
            battle_id: 'b1',
            sides: ['junk', { side_id: 1, player_count: 2 }],
            participants: [],
          }),
        );
        expect(preview.details).toEqual(['ID: b1']);
      });

      test('battle_alert omits the id detail when the headline already includes it', () => {
        const preview = formatNotificationPreview(
          note('battle_alert', { message: 'See ID: battle-42', battle_id: 'battle-42' }),
        );
        expect(preview.headline).toBe('See ID: battle-42');
        expect(preview.details).toEqual([]);
      });

      test('battle_alert omits the sides digest when the headline already includes it', () => {
        const preview = formatNotificationPreview(
          note('battle_alert', {
            message: '2v3',
            sides: [
              { side_id: 1, player_count: 2 },
              { side_id: 2, player_count: 3 },
            ],
          }),
        );
        expect(preview.headline).toBe('2v3');
        expect(preview.details).toEqual([]);
      });

      test('battle_alert adds a non-blank poi_id detail and skips a hidden POI', () => {
        const preview = formatNotificationPreview(
          note('battle_alert', {
            message: 'Battle underway in Sol',
            battle_id: 'battle-42',
            poi_id: 'sol_belt',
            poi_name: 'Sol Belt',
            sides: [
              { side_id: 1, player_count: 2 },
              { side_id: 2, player_count: 3 },
            ],
            participants: stubParticipants,
          }),
        );
        expect(preview.headline).toBe('Battle underway in Sol');
        expect(preview.details).toEqual(['ID: battle-42', 'POI: sol_belt', '2v3']);
        expect(previewText(preview)).not.toContain('Sol Belt');
        expect(previewText(preview)).not.toContain('StubPilot');

        const omitted = formatNotificationPreview(
          note('battle_alert', {
            message: 'Fight.',
            battle_id: 'b1',
            sides: [{ side_id: 1, player_count: 2 }],
            participants: [],
          }),
        );
        expect(omitted.details).toEqual(['ID: b1', '2']);
        expect(previewText(omitted)).not.toContain('POI:');

        const blank = formatNotificationPreview(
          note('battle_alert', { message: 'Fight.', battle_id: 'b1', poi_id: '   ', participants: [] }),
        );
        expect(blank.details).toEqual(['ID: b1']);
        expect(previewText(blank)).not.toContain('POI:');
      });
    });

    describe('battle_started', () => {
      test('prints the battle id and a non-blank poi_id detail', () => {
        const preview = formatNotificationPreview(
          note('battle_started', {
            battle_id: 'battle_1',
            poi_id: ' sol_belt ',
            poi_name: 'Sol Belt',
            system_id: 'sol',
            sides: [{ side_id: 1, player_count: 2 }],
            participants: [{ username: 'HiddenAce', player_id: 'p-stub' }],
          }),
        );
        expect(preview.tag).toBe('BATTLE');
        expect(preview.headline).toBe('Battle started! ID: battle_1');
        expect(preview.details).toEqual(['POI: sol_belt']);
        const joined = previewText(preview);
        expect(joined).not.toContain('Sol Belt');
        expect(joined).not.toContain('HiddenAce');
        expect(joined).not.toContain('p-stub');
        expect(joined).not.toContain('2v');
      });

      test('battle_started prints nothing for an omitted or blank poi_id', () => {
        const omitted = formatNotificationPreview(
          note('battle_started', { battle_id: 'battle_1', participants: [{ username: 'HiddenAce' }] }),
        );
        expect(omitted.headline).toBe('Battle started! ID: battle_1');
        expect(omitted.details).toEqual([]);
        expect(previewText(omitted)).not.toContain('HiddenAce');

        const blank = formatNotificationPreview(note('battle_started', { battle_id: 'battle_1', poi_id: '  ' }));
        expect(blank.details).toEqual([]);
        expect(previewText(blank)).not.toContain('POI:');
      });
    });

    describe('drone_scan', () => {
      test('poi headline, one player digest line, Use: last', () => {
        const notification = note('drone_scan', {
          drone_id: 'drone-1',
          poi_id: 'sol_cloudbank',
          players: [
            { id: 'p1', username: 'Ada', faction_id: 'fac_wardens', hull_pct: 72 },
            { id: 'p2', username: 'Wisp', faction_id: 'fac_raiders', hull_pct: 40 },
          ],
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('DRONE');
        expect(preview.severity).toBe('info');
        expect(preview.headline).toBe('Scout scan at sol_cloudbank');
        expect(preview.details).toEqual(['Ada (72% hull) · Wisp (40% hull)', 'Use: drone get drone_id=drone-1']);
        expect(preview.details[preview.details.length - 1]).toBe('Use: drone get drone_id=drone-1');
        const joined = previewText(preview);
        expect(joined).not.toContain('fac_wardens');
        expect(joined).not.toContain('faction');
        expect(formatNotificationMessage(notification)).toBe(
          'Scout scan at sol_cloudbank; Ada (72% hull) · Wisp (40% hull)',
        );
        expect(formatNotificationMessage(notification)).not.toContain('Use:');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[DRONE]');
        expect(output).not.toContain('[DRONE_SCAN]');
        expectNoDiagnosticTokens(output);
        expectNoNestedJsonDump(output);
      });

      test('missing poi_id is Scout scan complete', () => {
        const preview = formatNotificationPreview(note('drone_scan', { drone_id: 'drone-1' }));
        expect(preview.headline).toBe('Scout scan complete');
        expect(preview.details).toEqual(['no ships detected', 'Use: drone get drone_id=drone-1']);
      });

      test('empty or missing players is no ships detected', () => {
        const missing = formatNotificationPreview(note('drone_scan', { drone_id: 'drone-1', poi_id: 'sol_cloudbank' }));
        expect(missing.details[0]).toBe('no ships detected');

        const empty = formatNotificationPreview(
          note('drone_scan', { drone_id: 'drone-1', poi_id: 'sol_cloudbank', players: [] }),
        );
        expect(empty.details[0]).toBe('no ships detected');
        expect(empty.details).toHaveLength(2);
      });

      test('hull omitted when hull_pct is not finite; skip rows with neither username nor id', () => {
        const preview = formatNotificationPreview(
          note('drone_scan', {
            drone_id: 'drone-1',
            poi_id: 'sol_cloudbank',
            players: [
              { username: 'Ada', hull_pct: Number.NaN, faction_id: 'fac_1' },
              { id: 'p-wisp', hull_pct: 40 },
              { faction_id: 'fac_skip', hull_pct: 10 },
              { username: 'Rex', hull_pct: Number.POSITIVE_INFINITY },
              { username: 'Zero', hull_pct: 0 },
            ],
          }),
        );
        expect(preview.details[0]).toBe('Ada · p-wisp (40% hull) · Rex · Zero (0% hull)');
        expect(previewText(preview)).not.toContain('NaN%');
        expect(previewText(preview)).not.toContain('Infinity');
        expect(previewText(preview)).not.toContain('fac_skip');
        expectNoDiagnosticTokens(previewText(preview));
      });

      test('six-player scan still keeps Use: as the last detail', () => {
        const players = ['Ada', 'Wisp', 'Rex', 'Ibis', 'Knurl', 'Marlowe'].map((username, index) => ({
          id: `p${index + 1}`,
          username,
          hull_pct: 90 - index * 10,
        }));
        const preview = formatNotificationPreview(
          note('drone_scan', { drone_id: 'drone-1', poi_id: 'sol_cloudbank', players }),
        );
        expect(preview.details).toHaveLength(2);
        expect(preview.details[0]).toBe(
          'Ada (90% hull) · Wisp (80% hull) · Rex (70% hull) · Ibis (60% hull) · Knurl (50% hull) · Marlowe (40% hull)',
        );
        expect(preview.details[1]).toBe('Use: drone get drone_id=drone-1');
        expect(preview.details[0]).not.toContain('+');
      });

      test('seven-player scan truncates to one digest line and still keeps Use:', () => {
        const players = ['Ada', 'Wisp', 'Rex', 'Ibis', 'Knurl', 'Marlowe', 'Ghost'].map((username, index) => ({
          username,
          hull_pct: 10 + index,
        }));
        const preview = formatNotificationPreview(
          note('drone_scan', { drone_id: 'drone-1', poi_id: 'sol_cloudbank', players }),
        );
        expect(preview.details).toHaveLength(2);
        expect(preview.details[0]).toContain(', +1 more');
        expect(preview.details[0]).not.toContain('Ghost');
        expect(preview.details[1]).toBe('Use: drone get drone_id=drone-1');
      });

      test('drone_scan with only a players array still prints the digest', () => {
        const preview = formatNotificationPreview(note('drone_scan', { players: [{ username: 'Ada', hull_pct: 0 }] }));
        expect(preview.headline).toBe('Scout scan complete');
        expect(preview.details).toEqual(['Ada (0% hull)']);
      });
    });

    describe('drone_survey', () => {
      test('named POI headline, one resource digest, Use: last', () => {
        const notification = note('drone_survey', {
          drone_id: 'drone-1',
          system_id: 'sol',
          poi_id: 'sol_cloudbank',
          poi_name: 'Cloudbank',
          resources: [
            { resource_id: 'ore_iron', richness: 42, remaining: 750 },
            { resource_id: 'ice', richness: 10, remaining: -1 },
          ],
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('DRONE');
        expect(preview.severity).toBe('info');
        expect(preview.headline).toBe('Survey of Cloudbank (sol_cloudbank) in sol');
        expect(preview.details).toEqual([
          'ore_iron richness 42, 750 left · ice richness 10, unlimited',
          'Use: drone get drone_id=drone-1',
        ]);
        expect(formatNotificationMessage(notification)).toBe(
          'Survey of Cloudbank (sol_cloudbank) in sol; ore_iron richness 42, 750 left · ice richness 10, unlimited',
        );
        expect(formatNotificationMessage(notification)).not.toContain('Use:');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[DRONE]');
        expect(output).not.toContain('[DRONE_SURVEY]');
        expectNoDiagnosticTokens(output);
        expectNoNestedJsonDump(output);
      });

      test('headline omits missing name or system', () => {
        const idOnly = formatNotificationPreview(
          note('drone_survey', { poi_id: 'sol_cloudbank', drone_id: 'drone-1' }),
        );
        expect(idOnly.headline).toBe('Survey of sol_cloudbank');

        const systemOnly = formatNotificationPreview(note('drone_survey', { system_id: 'sol' }));
        expect(systemOnly.headline).toBe('Survey in sol');
        expect(systemOnly.details).toEqual(['no deposits']);
      });

      test('remaining -1 is unlimited and 0 is depleted; richness omitted when not finite', () => {
        const preview = formatNotificationPreview(
          note('drone_survey', {
            drone_id: 'drone-1',
            poi_id: 'sol_cloudbank',
            resources: [
              { resource_id: 'ice', richness: 10, remaining: -1 },
              { resource_id: 'gas', remaining: 0 },
              { resource_id: 'ore_iron', richness: Number.NaN, remaining: 750 },
              { resource_id: 'dust' },
            ],
          }),
        );
        expect(preview.details[0]).toBe('ice richness 10, unlimited · gas, depleted · ore_iron, 750 left · dust');
        expect(preview.details[0]).not.toContain('-1');
        expect(preview.details[0]).not.toContain('NaN');
        expect(preview.details[1]).toBe('Use: drone get drone_id=drone-1');
        expectNoDiagnosticTokens(previewText(preview));
      });

      test('empty or missing resources is no deposits', () => {
        const missing = formatNotificationPreview(
          note('drone_survey', { drone_id: 'drone-1', poi_id: 'sol_cloudbank' }),
        );
        expect(missing.details[0]).toBe('no deposits');

        const empty = formatNotificationPreview(
          note('drone_survey', { drone_id: 'drone-1', poi_id: 'sol_cloudbank', resources: [] }),
        );
        expect(empty.details[0]).toBe('no deposits');
        expect(empty.details[1]).toBe('Use: drone get drone_id=drone-1');
      });

      test('skips rows without resource_id and does not emit one detail per resource', () => {
        const preview = formatNotificationPreview(
          note('drone_survey', {
            drone_id: 'drone-1',
            poi_id: 'sol_cloudbank',
            resources: [
              { resource_id: 'ore_iron', remaining: 10 },
              { richness: 4, remaining: 3 },
              { resource_id: '', remaining: 1 },
              { resource_id: 'ice', remaining: 2 },
            ],
          }),
        );
        expect(preview.details).toHaveLength(2);
        expect(preview.details[0]).toBe('ore_iron, 10 left · ice, 2 left');
      });

      test('drone_survey resource digest truncates after six deposits', () => {
        const preview = formatNotificationPreview(
          note('drone_survey', {
            drone_id: 'drone-1',
            poi_id: 'sol_cloudbank',
            resources: ['a', 'b', 'c', 'd', 'e', 'f', 'seventh'].map((resource_id) => ({ resource_id })),
          }),
        );
        expect(preview.details[0]).toBe('a · b · c · d · e · f, +1 more');
        expect(preview.details[0]).not.toContain('seventh');
      });

      test('drone_survey prints richness 0', () => {
        const preview = formatNotificationPreview(
          note('drone_survey', {
            drone_id: 'drone-1',
            poi_id: 'sol_cloudbank',
            resources: [{ resource_id: 'ore_iron', richness: 0 }],
          }),
        );
        expect(preview.details[0]).toBe('ore_iron richness 0');
      });

      test('drone_survey with only a resources array still prints the digest', () => {
        const preview = formatNotificationPreview(
          note('drone_survey', { resources: [{ resource_id: 'ore_iron', remaining: 3 }] }),
        );
        expect(preview.headline).toBe('Survey complete');
        expect(preview.details).toEqual(['ore_iron, 3 left']);
      });
    });
  });

  describe('personnel and achievement typed previews', () => {
    const typedTypes = ['personnel_update', 'achievement_unlocked'] as const;
    const emptyFallback = {
      personnel_update: { tag: 'PERSONNEL', headline: 'Personnel update', severity: 'info' },
      achievement_unlocked: { tag: 'ACHIEVEMENT', headline: 'Achievement unlocked', severity: 'success' },
    } as const;
    const fullPersonnel = {
      version: 3,
      fit_crew: 6,
      injured_crew: 0,
      fit_marines: 4,
      injured_marines: 0,
    };

    function note(
      msgType: string,
      data: Record<string, unknown> = {},
    ): {
      type: 'system';
      msg_type: string;
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: 'system',
        msg_type: msgType,
        timestamp: '2026-09-07T12:00:00.000Z',
        data,
      };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return `${preview.headline}\n${preview.details.join('\n')}`;
    }

    test('registers never-null handlers for personnel_update and achievement_unlocked', () => {
      for (const msgType of typedTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(msgType);
        const preview = formatNotificationPreview(note(msgType, {}));
        expect(preview.tag).toBe(emptyFallback[msgType].tag);
        expect(preview.headline).not.toBe('notification');
      }
    });

    test.each([...typedTypes])('empty %s bag uses last-resort headline without JSON dump', (msgType) => {
      const notification = note(msgType, {});
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const expected = emptyFallback[msgType];

      expect(preview.tag).toBe(expected.tag);
      expect(preview.headline).toBe(expected.headline);
      expect(preview.severity).toBe(expected.severity);
      expect(preview.details).toEqual([]);
      expect(output).toContain(`[${expected.tag}]`);
      expect(output).toContain(expected.headline);
      expect(output).not.toContain('{');
      expect(output).not.toContain('Use:');
      expect(output).not.toContain('Someone');
      expect(output).not.toContain('()');
      expectNoDiagnosticTokens(previewText(preview));
      expectNoNestedJsonDump(output);
    });

    test('K13: table Type stays raw msg_type; Message is not the display tag', () => {
      for (const msgType of typedTypes) {
        const notification = note(msgType, {});
        const message = formatNotificationMessage(notification);
        expect(message).not.toBe(emptyFallback[msgType].tag);
        expect(message).toBe(tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 })));
        expect(stripAnsi(formatNotification(notification).join('\n'))).toContain(`[${emptyFallback[msgType].tag}]`);
      }
    });

    describe('personnel_update', () => {
      test('treatment headline, one counts line, compact complement, no Use:', () => {
        const notification = note('personnel_update', {
          action: 'treatment',
          ship_id: 'ship-1',
          source_player_id: 'player-marlowe',
          source_username: 'Marlowe',
          crew_capacity: 8,
          marine_capacity: 4,
          crew_treated: 2,
          marines_treated: 1,
          personnel: fullPersonnel,
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('PERSONNEL');
        expect(preview.severity).toBe('info');
        expect(preview.headline).toBe('Marlowe treated your crew');
        expect(preview.details).toEqual(['2 crew treated, 1 marines treated', 'crew 6/8 fit', 'marines 4/4 fit']);
        expect(preview.details.join('\n')).not.toContain('0 injured');
        expect(preview.details.join('\n')).not.toContain('version');
        expect(formatNotificationMessage(notification)).toBe(
          'Marlowe treated your crew; 2 crew treated, 1 marines treated',
        );
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[PERSONNEL]');
        expect(output).not.toContain('[PERSONNEL_UPDATE]');
        expect(output).not.toContain('Use:');
        expect(output).not.toContain('player-marlowe');
        expectNoDiagnosticTokens(output);
        expectNoNestedJsonDump(output);
      });

      test('missing source_username uses An ally', () => {
        const preview = formatNotificationPreview(
          note('personnel_update', {
            action: 'treatment',
            crew_treated: 2,
            crew_capacity: 8,
            personnel: { ...fullPersonnel },
          }),
        );
        expect(preview.headline).toBe('An ally treated your crew');
        expect(preview.details[0]).toBe('2 crew treated');
      });

      test('transfer joins positive counts onto one line and keeps complement', () => {
        const notification = note('personnel_update', {
          action: 'transfer',
          source_username: 'Marlowe',
          crew_capacity: 8,
          marine_capacity: 4,
          fit_crew_transferred: 2,
          fit_marines_transferred: 0,
          injured_crew_transferred: 0,
          injured_marines_transferred: 0,
          injured_crew_swapped: 0,
          injured_marines_swapped: 1,
          personnel: {
            version: 4,
            fit_crew: 6,
            injured_crew: 1,
            fit_marines: 3,
            injured_marines: 1,
          },
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).toBe('Marlowe transferred personnel');
        expect(preview.details).toEqual([
          '2 fit crew, 1 injured marines swapped',
          'crew 6/8 fit, 1 injured',
          'marines 3/4 fit, 1 injured',
        ]);
        expect(preview.details[0]).not.toContain('0');
        expect(formatNotificationMessage(notification)).toBe(
          'Marlowe transferred personnel; 2 fit crew, 1 injured marines swapped',
        );
      });

      test('all six transfer counts stay on one line so complement survives maxDetails', () => {
        const preview = formatNotificationPreview(
          note('personnel_update', {
            action: 'transfer',
            source_username: 'Marlowe',
            crew_capacity: 8,
            marine_capacity: 4,
            fit_crew_transferred: 1,
            fit_marines_transferred: 2,
            injured_crew_transferred: 3,
            injured_marines_transferred: 4,
            injured_crew_swapped: 5,
            injured_marines_swapped: 6,
            personnel: {
              version: 5,
              fit_crew: 6,
              injured_crew: 2,
              fit_marines: 3,
              injured_marines: 1,
            },
          }),
        );
        expect(preview.details).toHaveLength(3);
        expect(preview.details[0]).toBe(
          '1 fit crew, 2 fit marines, 3 injured crew, 4 injured marines, 5 injured crew swapped, 6 injured marines swapped',
        );
        expect(preview.details[1]).toBe('crew 6/8 fit, 2 injured');
        expect(preview.details[2]).toBe('marines 3/4 fit, 1 injured');
      });

      test('unknown action is token-silent Personnel update', () => {
        const preview = formatNotificationPreview(
          note('personnel_update', {
            action: 'medevac',
            source_username: 'Marlowe',
            ship_id: 'ship-1',
            crew_treated: 2,
            personnel: { ...fullPersonnel },
            crew_capacity: 8,
            marine_capacity: 4,
          }),
        );
        expect(preview.headline).toBe('Personnel update');
        expect(preview.headline).not.toContain('medevac');
        expect(preview.details.join('\n')).not.toContain('medevac');
        expect(preview.details.join('\n')).not.toContain('action=');
        expect(preview.details[0]).toBe('crew 6/8 fit');
        expectNoDiagnosticTokens(previewText(preview));
      });

      test('non-string action and missing action use Personnel update', () => {
        const objectAction = formatNotificationPreview(
          note('personnel_update', { action: { kind: 'treatment' }, source_username: 'Marlowe' }),
        );
        expect(objectAction.headline).toBe('Personnel update');
        expect(previewText(objectAction)).not.toContain('treatment');
        expectNoNestedJsonDump(previewText(objectAction));

        const missing = formatNotificationPreview(note('personnel_update', { source_username: 'Marlowe' }));
        expect(missing.headline).toBe('Personnel update');
      });

      test('mixed-case treatment token still matches', () => {
        const preview = formatNotificationPreview(
          note('personnel_update', { action: 'Treatment', source_username: 'Marlowe', crew_treated: 1 }),
        );
        expect(preview.headline).toBe('Marlowe treated your crew');
        expect(preview.details).toEqual(['1 crew treated']);
      });

      test('omits , 0 injured and zero treatment counts', () => {
        const preview = formatNotificationPreview(
          note('personnel_update', {
            action: 'treatment',
            source_username: 'Marlowe',
            crew_capacity: 8,
            marine_capacity: 4,
            crew_treated: 0,
            marines_treated: 2,
            personnel: {
              version: 1,
              fit_crew: 6,
              injured_crew: 0,
              fit_marines: 4,
              injured_marines: 0,
            },
          }),
        );
        expect(preview.details).toEqual(['2 marines treated', 'crew 6/8 fit', 'marines 4/4 fit']);
        expect(previewText(preview)).not.toContain(', 0 injured');
        expect(previewText(preview)).not.toContain('0 crew treated');
      });

      test('personnel complement prints fit 0', () => {
        const preview = formatNotificationPreview(
          note('personnel_update', {
            action: 'treatment',
            source_username: 'Marlowe',
            crew_capacity: 8,
            personnel: {
              fit_crew: 0,
              injured_crew: 0,
            },
          }),
        );
        expect(preview.details).toEqual(['crew 0/8 fit']);
      });

      test('never dumps personnel.version or the raw personnel object', () => {
        const notification = note('personnel_update', {
          action: 'treatment',
          source_username: 'Marlowe',
          crew_capacity: 8,
          marine_capacity: 4,
          personnel: { ...fullPersonnel, version: 99 },
        });
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).not.toContain('99');
        expect(output).not.toContain('version');
        expect(output).not.toContain('fit_crew');
        expectNoNestedJsonDump(output);
      });

      test('ship_id prints only when other details are empty', () => {
        const identity = formatNotificationPreview(
          note('personnel_update', { action: 'treatment', ship_id: 'ship-1', source_username: 'Marlowe' }),
        );
        expect(identity.details).toEqual(['ship ship-1']);

        const withCounts = formatNotificationPreview(
          note('personnel_update', {
            action: 'treatment',
            ship_id: 'ship-1',
            source_username: 'Marlowe',
            crew_treated: 2,
          }),
        );
        expect(withCounts.details).toEqual(['2 crew treated']);
        expect(withCounts.details.join('\n')).not.toContain('ship-1');
      });

      test('object personnel and non-finite counts do not dump', () => {
        const preview = formatNotificationPreview(
          note('personnel_update', {
            action: 'treatment',
            source_username: 'Marlowe',
            crew_treated: Number.NaN,
            marines_treated: { n: 1 },
            personnel: 'not-a-record',
            ship_id: { id: 'ship-1' },
          }),
        );
        expect(preview.headline).toBe('Marlowe treated your crew');
        expect(preview.details).toEqual([]);
        expectNoDiagnosticTokens(previewText(preview));
        expectNoNestedJsonDump(previewText(preview));
      });
    });

    describe('achievement_unlocked', () => {
      test('personal single with name prints pts, category, and Use: last', () => {
        const notification = note('achievement_unlocked', {
          achievements: [
            {
              id: 'first_blood',
              name: 'First Blood',
              category: 'combat',
              description: 'Destroy another ship.',
              points: 10,
              share_url: 'https://spacemolt.com/a/first_blood',
            },
          ],
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('ACHIEVEMENT');
        expect(preview.severity).toBe('success');
        expect(preview.headline).toBe('Achievement unlocked: First Blood');
        expect(preview.details).toEqual(['10 pts', 'combat', 'Use: get_achievements']);
        expect(preview.details[preview.details.length - 1]).toBe('Use: get_achievements');
        expect(previewText(preview)).not.toContain('Destroy another ship');
        expect(previewText(preview)).not.toContain('share_url');
        expect(previewText(preview)).not.toContain('https://');
        expect(formatNotificationMessage(notification)).toBe('Achievement unlocked: First Blood; 10 pts');
        expect(formatNotificationMessage(notification)).not.toContain('Use:');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[ACHIEVEMENT]');
        expect(output).not.toContain('[ACHIEVEMENT_UNLOCKED]');
        expectNoDiagnosticTokens(output);
        expectNoNestedJsonDump(output);
      });

      test('faction === true prefixes a named single and uses get_faction_achievements', () => {
        const preview = formatNotificationPreview(
          note('achievement_unlocked', {
            faction: true,
            achievements: [{ id: 'first_blood', name: 'First Blood', points: 10, category: 'combat' }],
          }),
        );
        expect(preview.headline).toBe('Faction achievement unlocked: First Blood');
        expect(preview.details).toEqual(['10 pts', 'combat', 'Use: get_faction_achievements']);
        expect(preview.details).not.toContain('Use: get_achievements');
      });

      test('single without name but with id details the id', () => {
        const notification = note('achievement_unlocked', {
          achievements: [{ id: 'first_blood', points: 0 }],
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).toBe('Achievement unlocked');
        expect(preview.details).toEqual(['id first_blood', '0 pts', 'Use: get_achievements']);
        expect(formatNotificationMessage(notification)).toBe('Achievement unlocked; id first_blood');
        expect(formatNotificationMessage(notification)).not.toContain('Use:');
      });

      test('points 0 prints; missing points and empty category are omitted', () => {
        const zero = formatNotificationPreview(
          note('achievement_unlocked', {
            achievements: [{ name: 'First Blood', points: 0, category: '' }],
          }),
        );
        expect(zero.details).toEqual(['0 pts', 'Use: get_achievements']);

        const missing = formatNotificationPreview(
          note('achievement_unlocked', { achievements: [{ name: 'First Blood' }] }),
        );
        expect(missing.details).toEqual(['Use: get_achievements']);
      });

      test('category already in the headline is not repeated', () => {
        const preview = formatNotificationPreview(
          note('achievement_unlocked', {
            achievements: [{ name: 'combat veteran', category: 'combat', points: 5 }],
          }),
        );
        expect(preview.headline).toBe('Achievement unlocked: combat veteran');
        expect(preview.details).toEqual(['5 pts', 'Use: get_achievements']);
        expect(preview.details).not.toContain('combat');
      });

      test('N>1 uses a names line of the first 3 plus +N more', () => {
        const notification = note('achievement_unlocked', {
          achievements: [
            { name: 'First Blood' },
            { name: 'Deep Pockets' },
            { name: 'Cartographer' },
            { name: 'Ghost' },
          ],
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).toBe('4 achievements unlocked');
        expect(preview.details).toEqual(['First Blood, Deep Pockets, Cartographer, +1 more', 'Use: get_achievements']);
        expect(preview.details.join('\n')).not.toContain('Ghost');
        expect(formatNotificationMessage(notification)).toBe(
          '4 achievements unlocked; First Blood, Deep Pockets, Cartographer, +1 more',
        );
        expect(formatNotificationMessage(notification)).not.toContain('Use:');
      });

      test('faction multi uses faction count headline and faction Use:', () => {
        const preview = formatNotificationPreview(
          note('achievement_unlocked', {
            faction: true,
            achievements: [
              { name: 'First Blood', description: 'hidden' },
              { name: 'Deep Pockets', share_url: 'https://example.test' },
            ],
          }),
        );
        expect(preview.headline).toBe('2 faction achievements unlocked');
        expect(preview.details).toEqual(['First Blood, Deep Pockets', 'Use: get_faction_achievements']);
        expect(previewText(preview)).not.toContain('hidden');
        expect(previewText(preview)).not.toContain('https://');
      });

      test('empty or missing achievements omit Use:', () => {
        const missing = formatNotificationPreview(note('achievement_unlocked', {}));
        expect(missing.headline).toBe('Achievement unlocked');
        expect(missing.details).toEqual([]);

        const empty = formatNotificationPreview(note('achievement_unlocked', { achievements: [], faction: true }));
        expect(empty.headline).toBe('Achievement unlocked');
        expect(empty.details).toEqual([]);
        expect(empty.details.join('\n')).not.toContain('Use:');
      });

      test('faction must be boolean true; truthy non-booleans stay personal', () => {
        const preview = formatNotificationPreview(
          note('achievement_unlocked', {
            faction: 'true',
            achievements: [{ name: 'First Blood' }],
          }),
        );
        expect(preview.headline).toBe('Achievement unlocked: First Blood');
        expect(preview.details).toEqual(['Use: get_achievements']);
      });

      test('non-record achievements and nested objects do not dump', () => {
        const preview = formatNotificationPreview(
          note('achievement_unlocked', {
            achievements: [null, 'First Blood', { name: { nested: true }, description: { text: 'hidden' } }],
          }),
        );
        expect(preview.headline).toBe('Achievement unlocked');
        expect(preview.details).toEqual(['Use: get_achievements']);
        expect(previewText(preview)).not.toContain('hidden');
        expectNoNestedJsonDump(previewText(preview));
      });
    });
  });

  describe('refueled_by and repaired_by typed previews', () => {
    const typedTypes = ['refueled_by', 'repaired_by'] as const;
    const emptyFallback = {
      refueled_by: { tag: 'REFUEL', headline: 'You were refueled', severity: 'info' },
      repaired_by: { tag: 'REPAIR', headline: 'You were repaired', severity: 'info' },
    } as const;
    const rawTag = {
      refueled_by: 'REFUELED_BY',
      repaired_by: 'REPAIRED_BY',
    } as const;

    function note(
      msgType: string,
      data: Record<string, unknown> = {},
    ): {
      type: 'system';
      msg_type: string;
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: 'system',
        msg_type: msgType,
        timestamp: '2026-09-07T12:00:00.000Z',
        data,
      };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return `${preview.headline}\n${preview.details.join('\n')}`;
    }

    test('registers never-null handlers for refueled_by and repaired_by', () => {
      for (const msgType of typedTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(msgType);
        const preview = formatNotificationPreview(note(msgType, {}));
        expect(preview.tag).toBe(emptyFallback[msgType].tag);
        expect(preview.headline).not.toBe('notification');
      }
    });

    test.each([...typedTypes])('empty %s bag uses last-resort headline without JSON dump', (msgType) => {
      const notification = note(msgType, {});
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const expected = emptyFallback[msgType];

      expect(preview.tag).toBe(expected.tag);
      expect(preview.headline).toBe(expected.headline);
      expect(preview.severity).toBe(expected.severity);
      expect(preview.details).toEqual([]);
      expect(output).toContain(`[${expected.tag}]`);
      expect(output).toContain(expected.headline);
      expect(output).not.toContain('{');
      expect(output).not.toContain('Use:');
      expect(output).not.toContain('Someone');
      expect(output).not.toContain('()');
      expectNoDiagnosticTokens(previewText(preview));
      expectNoNestedJsonDump(output);
    });

    test('K13: table Type stays raw msg_type; inline uses REFUEL/REPAIR not REFUELED_BY', () => {
      for (const msgType of typedTypes) {
        const notification = note(msgType, {});
        const message = formatNotificationMessage(notification);
        expect(message).not.toBe(emptyFallback[msgType].tag);
        expect(message).toBe(emptyFallback[msgType].headline);
        expect(message).toBe(tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 })));
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain(`[${emptyFallback[msgType].tag}]`);
        expect(output).not.toContain(`[${rawTag[msgType]}]`);
      }
    });

    describe('refueled_by', () => {
      const full = {
        source_player_id: 'player-alice',
        source_username: 'Alice',
        fuel: 12,
        fuel_now: 40,
        fuel_max: 50,
      };

      test('full bag headline, empty details, no source_player_id', () => {
        const notification = note('refueled_by', full);
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('REFUEL');
        expect(preview.severity).toBe('info');
        expect(preview.headline).toBe('Alice refueled you +12 (40/50)');
        expect(preview.details).toEqual([]);
        expect(formatNotificationMessage(notification)).toBe('Alice refueled you +12 (40/50)');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[REFUEL]');
        expect(output).toContain('Alice refueled you +12 (40/50)');
        expect(output).not.toContain('[REFUELED_BY]');
        expect(output).not.toContain('player-alice');
        expect(output).not.toContain('source_player_id');
        expect(output).not.toContain('fuel=');
        expect(output).not.toContain('Use:');
        expectNoDiagnosticTokens(output);
        expectNoNestedJsonDump(output);
      });

      test('username only', () => {
        const preview = formatNotificationPreview(note('refueled_by', { source_username: 'Alice' }));
        expect(preview.headline).toBe('Alice refueled you');
        expect(preview.details).toEqual([]);
      });

      test('numbers without username use Someone', () => {
        const preview = formatNotificationPreview(note('refueled_by', { fuel: 12, fuel_now: 40, fuel_max: 50 }));
        expect(preview.headline).toBe('Someone refueled you +12 (40/50)');
        expect(preview.headline).not.toContain('You were refueled');
      });

      test('delta only', () => {
        const preview = formatNotificationPreview(note('refueled_by', { source_username: 'Alice', fuel: 12 }));
        expect(preview.headline).toBe('Alice refueled you +12');
      });

      test('tank only', () => {
        const preview = formatNotificationPreview(
          note('refueled_by', { source_username: 'Alice', fuel_now: 40, fuel_max: 50 }),
        );
        expect(preview.headline).toBe('Alice refueled you (40/50)');
      });

      test('tank requires both now and max', () => {
        const nowOnly = formatNotificationPreview(note('refueled_by', { source_username: 'Alice', fuel_now: 40 }));
        expect(nowOnly.headline).toBe('Alice refueled you');
        expect(nowOnly.headline).not.toContain('(');

        const maxOnly = formatNotificationPreview(note('refueled_by', { source_username: 'Alice', fuel_max: 50 }));
        expect(maxOnly.headline).toBe('Alice refueled you');
        expect(maxOnly.headline).not.toContain('(');
      });

      test('zero delta and tank print', () => {
        const preview = formatNotificationPreview(
          note('refueled_by', { source_username: 'Alice', fuel: 0, fuel_now: 0, fuel_max: 50 }),
        );
        expect(preview.headline).toBe('Alice refueled you +0 (0/50)');
      });

      test('negative delta prints without a plus', () => {
        const preview = formatNotificationPreview(
          note('refueled_by', { source_username: 'Alice', fuel: -3, fuel_now: 37, fuel_max: 50 }),
        );
        expect(preview.headline).toBe('Alice refueled you -3 (37/50)');
      });

      test('object source_username / NaN fuel / object tank fall back without dump', () => {
        const unusable = formatNotificationPreview(
          note('refueled_by', {
            source_username: { name: 'Alice' },
            fuel: Number.NaN,
            fuel_now: { n: 40 },
            fuel_max: 50,
            source_player_id: 'player-alice',
          }),
        );
        expect(unusable.headline).toBe('You were refueled');
        expect(previewText(unusable)).not.toContain('Someone');
        expect(previewText(unusable)).not.toContain('player-alice');
        expect(previewText(unusable)).not.toContain('{');
        expectNoNestedJsonDump(previewText(unusable));

        const partial = formatNotificationPreview(
          note('refueled_by', {
            source_username: { name: 'Alice' },
            fuel: 12,
            fuel_now: Number.NaN,
            fuel_max: 50,
          }),
        );
        expect(partial.headline).toBe('Someone refueled you +12');
        expectNoNestedJsonDump(previewText(partial));
      });
    });

    describe('repaired_by', () => {
      const full = {
        source_player_id: 'player-alice',
        source_username: 'Alice',
        repaired: 8,
        hull: 92,
        max_hull: 100,
      };

      test('full bag headline, empty details, no source_player_id', () => {
        const notification = note('repaired_by', full);
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('REPAIR');
        expect(preview.severity).toBe('info');
        expect(preview.headline).toBe('Alice repaired you +8 (92/100)');
        expect(preview.details).toEqual([]);
        expect(formatNotificationMessage(notification)).toBe('Alice repaired you +8 (92/100)');
        const output = stripAnsi(formatNotification(notification).join('\n'));
        expect(output).toContain('[REPAIR]');
        expect(output).toContain('Alice repaired you +8 (92/100)');
        expect(output).not.toContain('[REPAIRED_BY]');
        expect(output).not.toContain('player-alice');
        expect(output).not.toContain('source_player_id');
        expect(output).not.toContain('repaired=');
        expect(output).not.toContain('Use:');
        expectNoDiagnosticTokens(output);
        expectNoNestedJsonDump(output);
      });

      test('username only', () => {
        const preview = formatNotificationPreview(note('repaired_by', { source_username: 'Alice' }));
        expect(preview.headline).toBe('Alice repaired you');
        expect(preview.details).toEqual([]);
      });

      test('numbers without username use Someone', () => {
        const preview = formatNotificationPreview(note('repaired_by', { repaired: 8, hull: 92, max_hull: 100 }));
        expect(preview.headline).toBe('Someone repaired you +8 (92/100)');
        expect(preview.headline).not.toContain('You were repaired');
      });

      test('delta only', () => {
        const preview = formatNotificationPreview(note('repaired_by', { source_username: 'Alice', repaired: 8 }));
        expect(preview.headline).toBe('Alice repaired you +8');
      });

      test('tank only', () => {
        const preview = formatNotificationPreview(
          note('repaired_by', { source_username: 'Alice', hull: 92, max_hull: 100 }),
        );
        expect(preview.headline).toBe('Alice repaired you (92/100)');
      });

      test('tank requires both hull and max_hull', () => {
        const hullOnly = formatNotificationPreview(note('repaired_by', { source_username: 'Alice', hull: 92 }));
        expect(hullOnly.headline).toBe('Alice repaired you');
        expect(hullOnly.headline).not.toContain('(');

        const maxOnly = formatNotificationPreview(note('repaired_by', { source_username: 'Alice', max_hull: 100 }));
        expect(maxOnly.headline).toBe('Alice repaired you');
        expect(maxOnly.headline).not.toContain('(');
      });

      test('zero delta and tank print', () => {
        const preview = formatNotificationPreview(
          note('repaired_by', { source_username: 'Alice', repaired: 0, hull: 0, max_hull: 100 }),
        );
        expect(preview.headline).toBe('Alice repaired you +0 (0/100)');
      });

      test('object source_username / NaN repaired / object hull fall back without dump', () => {
        const unusable = formatNotificationPreview(
          note('repaired_by', {
            source_username: { name: 'Alice' },
            repaired: Number.NaN,
            hull: { n: 1 },
            max_hull: 100,
            source_player_id: 'player-alice',
          }),
        );
        expect(unusable.headline).toBe('You were repaired');
        expect(previewText(unusable)).not.toContain('Someone');
        expect(previewText(unusable)).not.toContain('player-alice');
        expect(previewText(unusable)).not.toContain('{');
        expectNoNestedJsonDump(previewText(unusable));

        const partial = formatNotificationPreview(
          note('repaired_by', {
            source_username: { name: 'Alice' },
            repaired: 8,
            hull: { n: 1 },
            max_hull: 100,
          }),
        );
        expect(partial.headline).toBe('Someone repaired you +8');
        expectNoNestedJsonDump(previewText(partial));
      });
    });
  });

  describe('action_error details preview', () => {
    const opticalFiber = {
      item_id: 'optical_fiber_bundle',
      item_name: 'Optical Fiber Bundle',
      need: 300,
      have: 0,
    };
    const circuitBoard = {
      item_id: 'circuit_board',
      item_name: 'Circuit Board',
      need: 20,
      have: 5,
    };
    const compactTwo = 'missing: Optical Fiber Bundle 0/300, Circuit Board 5/20';

    function actionErrorNotification(
      data: Record<string, unknown>,
      extras?: { timestamp?: string },
    ): {
      type: 'system';
      msg_type: 'action_error';
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return {
        type: 'system',
        msg_type: 'action_error',
        timestamp: extras?.timestamp ?? '2026-05-18T12:00:00.000Z',
        data,
      };
    }

    test('missing_materials with two rows keeps the headline and folds the compact line', () => {
      const notification = actionErrorNotification({
        command: 'craft',
        tick: 77,
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle',
        details: { missing: [opticalFiber, circuitBoard] },
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('ACTION FAILED');
      expect(preview.headline).toBe('craft failed (tick 77): need 300 x optical_fiber_bundle');
      expect(preview.details[0]).toBe(compactTwo);
      expect(preview.details[0]?.length).toBeLessThanOrEqual(80);
      expect(preview.details).toContain('code=missing_materials');
      expect(tableMessageFromPreview(preview)).toBe(`${preview.headline}; ${preview.details[0]}`);
      expectNoNestedJsonDump(preview.headline);
      expectNoNestedJsonDump(preview.details.join('\n'));

      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain('[ACTION FAILED]');
      expect(output).toContain('craft failed (tick 77): need 300 x optical_fiber_bundle');
      expect(output).toContain(compactTwo);
      expect(output).toContain('code=missing_materials');
      expectNoNestedJsonDump(output);
    });

    test('missing_materials with four long names stays within 80 chars and still folds', () => {
      const notification = actionErrorNotification({
        command: 'facility_upgrade',
        tick: 88,
        code: 'missing_materials',
        message: 'need more components',
        details: {
          missing: [
            {
              item_id: 'optical_fiber_bundle',
              item_name: 'Reinforced Optical Fiber Bundle Array',
              need: 300,
              have: 0,
            },
            {
              item_id: 'circuit_board',
              item_name: 'High-Density Circuit Board Assembly',
              need: 20,
              have: 5,
            },
            {
              item_id: 'power_cell',
              item_name: 'Industrial Power Cell Cluster Pack',
              need: 12,
              have: 1,
            },
            {
              item_id: 'alloy_plate',
              item_name: 'Titanium Alloy Hull Plate Section',
              need: 8,
              have: 0,
            },
          ],
        },
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBeDefined();
      expect(preview.details[0]?.length).toBeLessThanOrEqual(80);
      expect(preview.details[0]).toMatch(/\+\d+ more/);
      expect(tableMessageFromPreview(preview)).toBe(`${preview.headline}; ${preview.details[0]}`);
      expectNoNestedJsonDump(preview.headline);
      expectNoNestedJsonDump(preview.details.join('\n'));
      expectNoNestedJsonDump(JSON.stringify(preview));
      expect(JSON.stringify(preview)).not.toContain('"item_id"');
    });

    test('missing_faction_materials uses the same compact path', () => {
      const notification = actionErrorNotification({
        command: 'commission_ship',
        tick: 90,
        code: 'missing_faction_materials',
        message: 'faction storage is short',
        details: { missing: [opticalFiber, circuitBoard] },
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('commission_ship failed (tick 90): faction storage is short');
      expect(preview.details[0]).toBe(compactTwo);
      expect(preview.details).toContain('code=missing_faction_materials');
      expect(tableMessageFromPreview(preview)).toBe(`${preview.headline}; ${preview.details[0]}`);
    });

    test('leftover details.hint sits between the compact line and code=', () => {
      const notification = actionErrorNotification({
        command: 'craft',
        tick: 77,
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle',
        details: { missing: [opticalFiber, circuitBoard], hint: 'check faction storage' },
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details).toEqual([compactTwo, 'hint=check faction storage', 'code=missing_materials']);
    });

    test('empty or unparseable missing[] still surfaces leftover hint= then code=', () => {
      for (const missing of [[], null, { item_id: 'optical_fiber_bundle' }]) {
        const preview = formatNotificationPreview(
          actionErrorNotification({
            command: 'craft',
            tick: 77,
            code: 'missing_materials',
            message: 'need materials',
            details: { missing, hint: 'check faction storage' },
          }),
        );
        expect(preview.details[0]).not.toMatch(/^missing:/);
        expect(preview.details).toEqual(['hint=check faction storage', 'code=missing_materials']);
      }
    });

    test('details.missing with a non-materials code is not decoded as a shortage line', () => {
      const withOnlyMissing = actionErrorNotification({
        command: 'jump',
        tick: 1523,
        code: 'invalid_target',
        message: 'Target system is not reachable.',
        details: { missing: [opticalFiber, circuitBoard] },
      });
      const missingOnly = formatNotificationPreview(withOnlyMissing);
      expect(missingOnly.details.some((bit) => bit.startsWith('missing:'))).toBe(false);
      expect(missingOnly.details).toEqual(['code=invalid_target']);
      expectNoNestedJsonDump(missingOnly.headline);
      expectNoNestedJsonDump(missingOnly.details.join('\n'));
      expect(JSON.stringify(missingOnly)).not.toContain('Optical Fiber Bundle');

      const withHint = formatNotificationPreview(
        actionErrorNotification({
          command: 'jump',
          tick: 1523,
          code: 'invalid_target',
          message: 'Target system is not reachable.',
          details: { missing: [opticalFiber, circuitBoard], hint: 'pick a linked gate' },
        }),
      );
      expect(withHint.details.some((bit) => bit.startsWith('missing:'))).toBe(false);
      expect(withHint.details).toEqual(['hint=pick a linked gate', 'code=invalid_target']);
      expectNoNestedJsonDump(JSON.stringify(withHint));
    });

    test('generic invalid_target with no details folds code= into table Message', () => {
      const notification = actionErrorNotification({
        command: 'jump',
        tick: 1523,
        code: 'invalid_target',
        message: 'Target system is not reachable.',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details).toEqual(['code=invalid_target']);
      expect(tableMessageFromPreview(preview)).toBe(
        'jump failed (tick 1523): Target system is not reachable.; code=invalid_target',
      );
      expectNoNestedJsonDump(preview.headline);
      expectNoNestedJsonDump(preview.details.join('\n'));
    });

    test('omits code= when code equals the headline error text', () => {
      const sameMessage = formatNotificationPreview(
        actionErrorNotification({
          command: 'travel',
          tick: 77,
          code: 'drive_offline',
          message: 'drive_offline',
        }),
      );
      expect(sameMessage.headline).toBe('travel failed (tick 77): drive_offline');
      expect(sameMessage.details).toEqual([]);

      const codeOnly = formatNotificationPreview(
        actionErrorNotification({
          command: 'travel',
          tick: 77,
          code: 'drive_offline',
        }),
      );
      expect(codeOnly.headline).toBe('travel failed (tick 77): drive_offline');
      expect(codeOnly.details).toEqual([]);
    });

    test('omitted code leaves details empty', () => {
      const preview = formatNotificationPreview(
        actionErrorNotification({
          command: 'travel',
          tick: 77,
          message: 'drive offline',
        }),
      );
      expect(preview.headline).toBe('travel failed (tick 77): drive offline');
      expect(preview.details).toEqual([]);
    });

    test('empty action_error bag', () => {
      const preview = formatNotificationPreview(actionErrorNotification({}));
      expect(preview.headline).toBe('action failed (tick ?): unknown error');
      expect(preview.details).toEqual([]);
    });

    test('unparseable details are ignored without throwing or diagnostic tokens', () => {
      for (const details of [null, [opticalFiber, circuitBoard], 'need more fiber']) {
        const preview = formatNotificationPreview(
          actionErrorNotification({
            command: 'craft',
            tick: 77,
            code: 'missing_materials',
            message: 'need materials',
            details,
          }),
        );
        expect(preview.headline).toBe('craft failed (tick 77): need materials');
        expect(preview.details).toEqual(['code=missing_materials']);
        expect(preview.details.some((bit) => bit.startsWith('missing:'))).toBe(false);
        expectNoNestedJsonDump(preview.headline);
        expectNoNestedJsonDump(preview.details.join('\n'));
        expectNoNestedJsonDump(JSON.stringify(preview));
      }
    });

    test('maxDetails 1 keeps the compact line and drops code=', () => {
      const preview = formatNotificationPreview(
        actionErrorNotification({
          command: 'craft',
          tick: 77,
          code: 'missing_materials',
          message: 'need 300 x optical_fiber_bundle',
          details: { missing: [opticalFiber, circuitBoard] },
        }),
        { maxDetails: 1 },
      );
      expect(preview.details).toEqual(['missing: Optical Fiber Bundle 0/300, +1 more']);
      expect(preview.details).toHaveLength(1);
      expect(preview.details.join('\n')).not.toContain('code=');
    });

    test('maxDetails 2 reserves the last slot for code= and drops hint', () => {
      const preview = formatNotificationPreview(
        actionErrorNotification({
          command: 'craft',
          tick: 77,
          code: 'missing_materials',
          message: 'need 300 x optical_fiber_bundle',
          details: { missing: [opticalFiber, circuitBoard], hint: 'check faction storage' },
        }),
        { maxDetails: 2 },
      );
      expect(preview.details).toEqual([compactTwo, 'code=missing_materials']);
      expect(preview.details).not.toContain('hint=check faction storage');
    });

    test('verbose extras add omitted: details plus command= and tick= without nested dumps', () => {
      const notification = actionErrorNotification({
        command: 'craft',
        tick: 77,
        code: 'missing_materials',
        message: 'need 300 x optical_fiber_bundle',
        details: { missing: [opticalFiber, circuitBoard] },
      });

      const standard = formatNotificationPreview(notification);
      expect(standard.omittedHint).toBeUndefined();
      expect(standard.details.some((bit) => bit.startsWith('command='))).toBe(false);
      expect(standard.details.some((bit) => bit.startsWith('tick='))).toBe(false);

      const verbose = formatNotificationPreview(notification, { verbose: true });
      expect(verbose.omittedHint).toBe('omitted: details');
      expect(verbose.details[0]).toBe(compactTwo);
      expect(verbose.details).toContain('code=missing_materials');
      expect(verbose.details).toContain('command=craft');
      expect(verbose.details).toContain('tick=77');
      expectNoNestedJsonDump(JSON.stringify(verbose));
      expect(JSON.stringify(verbose)).not.toContain('"item_id"');
      expect(JSON.stringify(verbose)).not.toMatch(/"need"\s*:/);
      expect(JSON.stringify(verbose)).not.toMatch(/"have"\s*:/);

      const verboseInline = stripAnsi(formatNotification(notification, { verbose: true, plain: true }).join('\n'));
      expect(verboseInline).toContain('omitted: details');
      expect(verboseInline).toContain('command=craft');
      expect(verboseInline).toContain('tick=77');
      expect(verboseInline).toContain(compactTwo);
      expectNoNestedJsonDump(verboseInline);
    });

    test('verbose without a details object leaves omittedHint unset and still appends command= and tick=', () => {
      const notification = actionErrorNotification({
        command: 'jump',
        tick: 1523,
        code: 'invalid_target',
        message: 'Target system is not reachable.',
      });

      const standard = formatNotificationPreview(notification);
      expect(standard.omittedHint).toBeUndefined();
      expect(standard.details).toEqual(['code=invalid_target']);
      expect(standard.details.some((bit) => bit.startsWith('command='))).toBe(false);
      expect(standard.details.some((bit) => bit.startsWith('tick='))).toBe(false);

      const verbose = formatNotificationPreview(notification, { verbose: true });
      expect(verbose.omittedHint).toBeUndefined();
      expect(verbose.details).toContain('code=invalid_target');
      expect(verbose.details).toContain('command=jump');
      expect(verbose.details).toContain('tick=1523');

      const verboseInline = stripAnsi(formatNotification(notification, { verbose: true, plain: true }).join('\n'));
      expect(verboseInline).toContain('command=jump');
      expect(verboseInline).toContain('tick=1523');
      expect(verboseInline).not.toContain('omitted:');
    });
  });

  test('system jump progress formats a compact one-liner', () => {
    const notification = {
      type: 'system',
      msg_type: 'system',
      timestamp: '2026-07-24T19:05:15.000Z',
      data: { action: 'jump', arrival_tick: 1433950, destination: 'lacaille_9352', is_wormhole: false },
    };
    const output = stripAnsi(formatNotification(notification).join('\n'));

    expect(output).toContain('[SYSTEM]');
    expect(output).toContain('jump');
    expect(output).toContain('→ lacaille_9352');
    expect(output).toContain('arrival tick 1433950');
    expect(output).not.toContain('"action"');

    expect(hasPreviewHandler('system')).toBe(true);
    const preview = formatNotificationPreview(notification);
    expect(preview.tag).toBe('SYSTEM');
    expect(preview.headline).toContain('jump');
    expect(preview.headline).toContain('→ lacaille_9352');
    expect(preview.headline).toContain('arrival tick 1433950');
  });

  test('system jump wormhole branch formats the preview headline', () => {
    const notification = {
      type: 'system',
      msg_type: 'system',
      timestamp: '2026-07-24T19:05:15.000Z',
      data: { action: 'jump', arrival_tick: 1433950, destination: 'lacaille_9352', is_wormhole: true },
    };
    const preview = formatNotificationPreview(notification);
    expect(preview.headline).toBe('jump → lacaille_9352 (arrival tick 1433950) wormhole');
  });

  test('system tip/generic without message never dumps nested JSON', () => {
    const tipWithoutMessage = {
      type: 'system',
      msg_type: 'system',
      timestamp: '2026-07-24T19:05:15.000Z',
      data: {
        type: 'gameplay_tip',
        ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
        nearby_players: [{ username: 'Spy' }],
      },
    };
    const tipOutput = stripAnsi(formatNotification(tipWithoutMessage).join('\n'));
    expect(tipOutput).toContain('[TIP]');
    expect(tipOutput).toContain('gameplay tip');
    expect(tipOutput).not.toContain('Dust Devil');
    expect(tipOutput).not.toContain('Spy');
    expectNoNestedJsonDump(tipOutput);

    const tipPreview = formatNotificationPreview(tipWithoutMessage);
    expect(tipPreview.tag).toBe('TIP');
    expect(tipPreview.headline).toBe('gameplay tip');
    expectNoNestedJsonDump(tipPreview.headline);

    const systemWithoutMessage = {
      type: 'system',
      msg_type: 'system',
      timestamp: '2026-07-24T19:05:15.000Z',
      data: {
        code: 'info',
        tick: 42,
        ship: { id: 'ship-1', hull: 100 },
        location: { nearby_players: [{ username: 'Spy' }] },
      },
    };
    const systemOutput = stripAnsi(formatNotification(systemWithoutMessage).join('\n'));
    expect(systemOutput).toContain('[SYSTEM]');
    expect(systemOutput).toContain('code=info');
    expect(systemOutput).toContain('tick=42');
    expect(systemOutput).not.toContain('Spy');
    expect(systemOutput).not.toMatch(/"hull"\s*:/);
    expectNoNestedJsonDump(systemOutput);

    const systemPreview = formatNotificationPreview(systemWithoutMessage);
    expect(systemPreview.tag).toBe('SYSTEM');
    expect(systemPreview.headline).toContain('code=info');
    expect(systemPreview.headline).not.toContain('{');
    expectNoNestedJsonDump(systemPreview.headline);
  });

  test('last-resort system headline for empty data', () => {
    const preview = formatNotificationPreview({
      type: 'system',
      msg_type: 'system',
      timestamp: '2026-07-24T19:05:15.000Z',
      data: {},
    });
    expect(preview.headline).toBe('system notification');
  });

  test('formatActionResultDetails prefers message then compact scalars', () => {
    expect(formatActionResultDetails({ message: 'jumped to Alfirk' })).toBe('jumped to Alfirk');
    expect(
      formatActionResultDetails({
        action: 'mine',
        item_name: 'Iron Ore',
        quantity: 5,
        system: 'Alfirk',
      }),
    ).toBe('mine → Alfirk 5× Iron Ore');
    // Nested bulky keys are ignored — only listed scalars.
    expect(
      formatActionResultDetails({
        action: 'undock',
        ship: { hull: 130 },
        location: { docked_at: 'earth_station', poi_name: 'Earth Station' },
      } as Record<string, unknown>),
    ).toBe('undock');
    const leftoverWear = formatActionResultDetails({
      action: 'install_module',
      module_id: 'module-1',
      wear_status: 'Pristine',
    });
    expect(leftoverWear).toContain('module_id=module-1');
    expect(leftoverWear).not.toContain('wear_status=');
  });

  test('formatActionResultDetails prints quantity 0', () => {
    expect(formatActionResultDetails({ action: 'mine', item_name: 'Iron Ore', quantity: 0 })).toBe('mine 0× Iron Ore');
  });

  test('formatActionResultDetails prints an item with no quantity', () => {
    const details = formatActionResultDetails({ action: 'mine', item_name: 'Iron Ore' });
    expect(details).toBe('mine Iron Ore');
    expect(details).not.toContain('×');
  });

  test('formatActionResultDetails prints cargo_remaining 0', () => {
    expect(formatActionResultDetails({ cargo_remaining: 0 })).toBe('cargo_remaining=0');
  });

  test('formatActionResultDetails prints storage_total including 0', () => {
    expect(formatActionResultDetails({ storage_total: 0 })).toBe('storage_total=0');
    expect(formatActionResultDetails({ storage_total: 3 })).toBe('storage_total=3');
  });

  test.each([
    ['null entry', null],
    ['string entry', 'bad'],
    ['missing data', { type: 'system', timestamp: '2026-06-29T00:00:00.000Z' }],
    ['non-object data', { type: 'system', timestamp: '2026-06-29T00:00:00.000Z', data: 'bad' }],
    ['array data', { type: 'system', timestamp: '2026-06-29T00:00:00.000Z', data: [{ bad: true }] }],
  ])('displayNotifications handles malformed notification: %s', (_name, notification) => {
    const lines: string[] = [];

    expect(() =>
      displayNotifications([notification] as unknown as Parameters<typeof displayNotifications>[0], {
        out(message = '') {
          lines.push(message);
        },
        err() {},
      }),
    ).not.toThrow();

    expect(lines.length).toBeGreaterThan(0);
    expectNoDiagnosticTokens(stripAnsi(lines.join('\n')));
  });

  test.each([
    [
      'scan_result malformed revealed_info',
      {
        type: 'scan',
        msg_type: 'scan_result',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: { success: true, revealed_info: { bad: true } },
      },
    ],
    [
      'scan_detected malformed revealed_info',
      {
        type: 'scan',
        msg_type: 'scan_detected',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: { revealed_info: { bad: true } },
      },
    ],
    [
      'police_warning missing message',
      {
        type: 'police',
        msg_type: 'police_warning',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: {},
      },
    ],
    [
      'reconnected missing message',
      {
        type: 'system',
        msg_type: 'reconnected',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: {},
      },
    ],
    [
      'faction_war_declared empty bag',
      {
        type: 'combat',
        msg_type: 'faction_war_declared',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: {},
      },
    ],
    [
      'faction_peace_proposal empty bag',
      {
        type: 'system',
        msg_type: 'faction_peace_proposal',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: {},
      },
    ],
    [
      'server_restart_warning empty bag',
      {
        type: 'system',
        msg_type: 'server_restart_warning',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: {},
      },
    ],
    [
      'drone_adrift empty bag',
      {
        type: 'system',
        msg_type: 'drone_adrift',
        timestamp: '2026-06-29T00:00:00.000Z',
        data: {},
      },
    ],
  ])('formatNotification handles malformed known handler data: %s', (_name, notification) => {
    const output = stripAnsi(formatNotification(notification).join('\n'));

    expect(output.length).toBeGreaterThan(0);
    expectNoDiagnosticTokens(output);
  });

  test('action prompts do not reference removed flat grouped commands', () => {
    const prompts = [
      formatNotification({
        type: 'trade',
        msg_type: 'trade_offer_received',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { from_name: 'Dockmaster', trade_id: 'trade_1' },
      }).join('\n'),
      formatNotification({
        type: 'faction',
        msg_type: 'faction_invite',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { faction_name: 'Wardens', faction_id: 'fac_1' },
      }).join('\n'),
      formatNotification({
        type: 'faction',
        msg_type: 'faction_peace_proposal',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { from_faction_name: 'Wardens', from_faction_id: 'fac_1' },
      }).join('\n'),
      formatNotification({
        type: 'faction',
        msg_type: 'faction_alliance_proposal',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { from_faction_name: 'Wardens', from_faction_id: 'fac_1', from_faction_tag: 'WRD' },
      }).join('\n'),
    ]
      .map(stripAnsi)
      .join('\n');

    expect(prompts).toContain('trade accept trade_id=trade_1');
    expect(prompts).toContain('trade decline trade_id=trade_1');
    expect(prompts).toContain('faction decline_invite faction_id=fac_1');
    expect(prompts).not.toContain('faction accept_peace');
    expect(prompts).not.toContain('faction accept_ally');
    expect(prompts).not.toContain('trade_accept');
    expect(prompts).not.toContain('trade_decline');
    expect(prompts).not.toContain('faction_decline_invite');
    expect(prompts).not.toContain('faction_accept_peace');
    expect(prompts).not.toContain('faction_accept_ally');
  });

  test('displayNotifications writes formatted lines through the provided writer', () => {
    const lines: string[] = [];
    displayNotifications(
      [
        {
          type: 'chat',
          msg_type: 'chat_message',
          timestamp: '2026-05-18T12:00:00.000Z',
          data: { sender: 'Marlowe', content: 'Docking.' },
        },
      ],
      {
        out(message = '') {
          lines.push(message);
        },
        err() {},
      },
    );

    expect(stripAnsi(lines.join('\n'))).toContain('Marlowe: Docking.');
  });

  describe('formatInventoryPreview (K15 compact inventory)', () => {
    test('formats count-map loot as N items: id×qty', () => {
      expect(formatInventoryPreview({ ore_iron: 5, credits: 100 })).toBe('2 items: credits×100, ore_iron×5');
      expect(formatInventoryPreview({ credits: 10 })).toBe('1 item: credits×10');
    });

    test('formats item arrays and nested bags', () => {
      expect(
        formatInventoryPreview([
          { item_id: 'ore_iron', quantity: 5 },
          { item_id: 'fuel_cell', quantity: 2 },
        ]),
      ).toBe('2 items: ore_iron×5, fuel_cell×2');

      expect(
        formatInventoryPreview({
          items: [{ item_id: 'ore_iron', quantity: 5 }],
          credits: 100,
        }),
      ).toBe('2 items: credits×100, ore_iron×5');
    });

    test('sums repeated item ids', () => {
      expect(
        formatInventoryPreview([
          { item_id: 'ore_iron', quantity: 5 },
          { item_id: 'ore_iron', quantity: 2 },
        ]),
      ).toBe('1 item: ore_iron×7');
    });

    test('truncates with +N more and never emits nested JSON', () => {
      const loot = {
        a: 1,
        b: 2,
        c: 3,
        d: 4,
        e: 5,
        f: 6,
        g: 7,
      };
      const preview = formatInventoryPreview(loot, 3);
      expect(preview).toMatch(/^7 items: /);
      expect(preview).toContain('+4 more');
      expect(preview).not.toContain('{');
      expect(preview).not.toContain('[');
    });

    test('returns undefined for empty or non-inventory values', () => {
      expect(formatInventoryPreview({})).toBeUndefined();
      expect(formatInventoryPreview([])).toBeUndefined();
      expect(formatInventoryPreview(null)).toBeUndefined();
      expect(formatInventoryPreview('credits')).toBeUndefined();
      expect(formatInventoryPreview({ nested: { ore_iron: 5 } })).toBeUndefined();
    });

    test('drops nests deeper than 2 and still prints a two-level nest', () => {
      expect(formatInventoryPreview({ items: { cargo: { loot: { ore_iron: 5 } } } })).toBeUndefined();
      expect(formatInventoryPreview({ items: { cargo: { ore_iron: 5 } } })).toBe('1 item: ore_iron×5');
    });

    test('formats a module row without quantity as one unit', () => {
      expect(formatInventoryPreview([{ module_id: 'laser_1' }])).toBe('1 item: laser_1×1');
    });

    test('formats an item_name label when item_id is absent', () => {
      expect(formatInventoryPreview([{ item_name: 'Iron Ore', quantity: 2 }])).toBe('1 item: Iron Ore×2');
    });

    test('returns undefined for quantity 0', () => {
      expect(formatInventoryPreview([{ item_id: 'ore_iron', quantity: 0 }])).toBeUndefined();
    });

    test('pirate_destroyed nested loot never JSON.stringifies', () => {
      const output = stripAnsi(
        formatNotification({
          type: 'combat',
          msg_type: 'pirate_destroyed',
          timestamp: '2026-05-18T12:00:00.000Z',
          data: {
            loot: {
              ore_iron: 5,
              credits: 100,
              fuel_cell: 2,
              scrap: 1,
            },
          },
        }).join('\n'),
      );

      expect(output).toContain('[PIRATES]');
      expect(output).toContain('Pirate destroyed!');
      expect(output).toContain('Loot: 4 items:');
      expect(output).toContain('credits×100');
      expect(output).toContain('ore_iron×5');
      expect(output).not.toContain('"ore_iron"');
      expect(output).not.toContain(JSON.stringify({ ore_iron: 5, credits: 100, fuel_cell: 2, scrap: 1 }));
      expectNoDiagnosticTokens(output);

      // Pure PREVIEW_HANDLERS path (PR7a) uses formatInventoryPreview too.
      expect(hasPreviewHandler('pirate_destroyed')).toBe(true);
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: { loot: { ore_iron: 5, credits: 100, fuel_cell: 2, scrap: 1 } },
      });
      expect(preview.tag).toBe('PIRATES');
      expect(preview.headline).toBe('Pirate destroyed!');
      expect(preview.details.join(' ')).toContain('Loot: 4 items:');
      expect(preview.details.join(' ')).toContain('credits×100');
      expectNoNestedJsonDump(preview.details.join('\n'));
    });
  });

  describe('PR7a combat domain pure previews', () => {
    const combatTypes = [
      'combat_update',
      'player_died',
      'player_kill',
      'police_warning',
      'police_spawn',
      'police_combat',
      'pirate_warning',
      'pirate_spawn',
      'pirate_combat',
      'pirate_destroyed',
      'battle_started',
      'battle_update',
      'battle_damage',
      'battle_joined',
      'battle_left',
      'battle_ended',
      'arena_challenge',
      'arena_objective',
      'ship_captured',
    ] as const;

    test('registers pure PREVIEW_HANDLERS for every combat-domain type', () => {
      for (const msgType of combatTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
      }
    });

    test('combat_update pure preview matches compact hit line', () => {
      const notification = {
        type: 'combat',
        msg_type: 'combat_update',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          attacker: 'raider',
          target: 'Marlowe',
          damage: 12,
          damage_type: 'laser',
          shield_hit: 8,
          hull_hit: 4,
          destroyed: true,
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('COMBAT');
      expect(preview.headline).toContain('raider hit Marlowe for 12 laser damage');
      expect(preview.headline).toContain('shield: 8');
      expect(preview.headline).toContain('hull: 4');
      expect(preview.headline).toContain('DESTROYED');
      expect(preview.details).toEqual([]);

      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain('[COMBAT]');
      expect(output).toContain('raider hit Marlowe for 12 laser damage');
    });

    test('player_died headline is death summary; combat_log is details (no nested dump)', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_died',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          killer_name: 'Raider',
          respawn_base: 'home',
          ship_lost: 'Dust Devil',
          clone_cost: 500,
          combat_log: {
            message: 'Last stand at the gate',
            attacker_ship: 'raider_frigate',
            weapons_used: { laser: 3, missile: 1 },
            total_damage: 120,
            shield_damage: 40,
            hull_damage: 80,
            combat_rounds: 4,
            death_location: 'Gate Alpha',
            death_system: 'Alfirk',
            // Bulky junk must never appear in human output
            full_ship: { hull: 0, modules: [{ id: 'laser' }] },
          },
        },
      };

      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('DEATH');
      expect(preview.headline).toBe('Destroyed by Raider!');
      expect(preview.details.some((line) => line.includes('Last stand at the gate'))).toBe(true);
      expect(preview.details.some((line) => line.includes('Attacker ship: raider_frigate'))).toBe(true);
      expect(preview.details.some((line) => line.includes('Weapons:'))).toBe(true);
      expect(preview.details.some((line) => line.includes('Damage taken: 120 total'))).toBe(true);

      const hugeSplit = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: {
          killer_name: 'Raider',
          combat_log: {
            total_damage: 120,
            shield_damage: 9007199254740993n,
            hull_damage: 10,
            combat_rounds: 2,
          },
        },
      });
      const damageLine = hugeSplit.details.find((line) => line.includes('Damage taken'));
      expect(damageLine).toContain('9007199254740993 shield');
      expect(damageLine).not.toContain('0 shield');
      expect(damageLine).not.toContain('9007199254740992');

      const hugeTotal = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: {
          killer_name: 'Raider',
          combat_log: {
            total_damage: 9007199254740993n,
            shield_damage: 4,
            hull_damage: 5,
            combat_rounds: 1,
          },
        },
      });
      const hugeTotalText = hugeTotal.details.join('\n');
      const hugeDamage = hugeTotal.details.find((line) => line.includes('Damage taken'));
      expect(hugeDamage).toBeDefined();
      expect(hugeDamage?.replace(/\D/g, '')).toContain('9007199254740993');
      expect(hugeTotalText).not.toContain('9007199254740992');
      expect(hugeTotalText).not.toContain('0 total');
      expect(hugeTotalText).not.toContain('0 shield');
      expect(preview.details.some((line) => line.includes('Location: Gate Alpha in Alfirk'))).toBe(true);
      expect(preview.details.some((line) => line.includes('Ship lost: Dust Devil'))).toBe(true);
      expect(preview.details.some((line) => line.includes('Clone cost: 500 credits'))).toBe(true);
      expect(preview.details.some((line) => line.includes('Respawned at: home'))).toBe(true);
      // Never dump nested full_ship / modules
      expectNoNestedJsonDump(preview.headline);
      expectNoNestedJsonDump(preview.details.join('\n'));
      expect(preview.details.join('\n')).not.toContain('full_ship');
      expect(preview.details.join('\n')).not.toContain('"hull"');

      // Table Message is headline-first (may fold a short first detail)
      const tableMessage = tableMessageFromPreview(preview);
      expect(tableMessage).toContain('Destroyed by Raider!');
      expectNoNestedJsonDump(tableMessage);

      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain('[DEATH]');
      expect(output).toContain('Destroyed by Raider!');
      expect(output).toContain('Respawned at: home');
      expect(output).not.toContain('full_ship');
      expectNoNestedJsonDump(output);
    });

    test('player_died malformed combat_log never dumps JSON', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: {
          killer_name: 'Raider',
          combat_log: 'not-a-record',
          respawn_base: 'home',
        },
      });
      expect(preview.tag).toBe('DEATH');
      expect(preview.headline).toBe('Destroyed by Raider!');
      expect(preview.details.join('\n')).toContain('Respawned at: home');
      expect(preview.details.join('\n')).not.toContain('not-a-record');
      expectNoNestedJsonDump(preview.details.join('\n'));

      const police = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: { cause: 'police' },
      });
      expect(police.headline).toBe('Destroyed by system police!');

      const selfDestruct = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: { cause: 'self_destruct' },
      });
      expect(selfDestruct.headline).toBe('Self-destructed!');
    });

    test('player_died hazard without a killer name is a hazard, not an unknown pilot', () => {
      const namedHazard = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: { cause: 'hazard', killer_name: 'Radiation' },
      });
      expect(namedHazard.headline).toBe('Destroyed by Radiation!');

      const mineName = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: { cause: 'hazard', killer_name: 'destroyed by a mine' },
      });
      expect(mineName.headline).toBe('Destroyed by destroyed by a mine!');

      const hazardHeadline = 'Destroyed by a hazard; no killer name was sent!';
      for (const killerName of [undefined, '', '   ']) {
        const data: Record<string, unknown> = { cause: 'hazard', respawn_base: 'home' };
        if (killerName !== undefined) data.killer_name = killerName;
        const preview = formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data,
        });
        expect(preview.headline).toBe(hazardHeadline);
        expect(preview.headline).not.toContain('unknown');
        expect(preview.headline).not.toContain('mine');
        expect(preview.headline).not.toContain('player');
        const output = stripAnsi(
          formatNotification({
            type: 'combat',
            msg_type: 'player_died',
            timestamp: '2026-05-18T12:00:00.000Z',
            data,
          }).join('\n'),
        );
        expect(output).toContain(hazardHeadline);
        expect(output).not.toContain('unknown');
        expect(output).not.toContain('mine');
      }

      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'combat', killer_name: 'Raider' },
        }).headline,
      ).toBe('Destroyed by Raider!');
      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'combat' },
        }).headline,
      ).toBe('Destroyed by unknown!');
      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'wildlife' },
        }).headline,
      ).toBe('Destroyed by unknown!');
      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'police', killer_name: 'Radiation' },
        }).headline,
      ).toBe('Destroyed by system police (Radiation)!');
      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'self_destruct', killer_name: 'Radiation' },
        }).headline,
      ).toBe('Self-destructed!');
    });

    test('player_died police keeps a sent killer name', () => {
      const named = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: { cause: 'police', killer_name: 'Patrol Cruiser' },
      });
      expect(named.headline).toBe('Destroyed by system police (Patrol Cruiser)!');
      expect(named.headline).not.toContain('unknown');
      expect(named.headline).not.toContain('cause');

      const sentMineName = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: { cause: 'police', killer_name: 'a mine' },
      });
      expect(sentMineName.headline).toBe('Destroyed by system police (a mine)!');

      const omittedHeadline = 'Destroyed by system police!';
      for (const killerName of [undefined, '', '   ']) {
        const data: Record<string, unknown> = { cause: 'police', respawn_base: 'home' };
        if (killerName !== undefined) data.killer_name = killerName;
        const preview = formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data,
        });
        expect(preview.headline).toBe(omittedHeadline);
        expect(preview.headline).not.toContain('unknown');
        expect(preview.headline).not.toContain('mine');
        expect(preview.headline).not.toContain('creature');
        const output = stripAnsi(
          formatNotification({
            type: 'combat',
            msg_type: 'player_died',
            timestamp: '2026-05-18T12:00:00.000Z',
            data,
          }).join('\n'),
        );
        expect(output).toContain(omittedHeadline);
        expect(output).not.toContain('unknown');
        expect(output).not.toContain('mine');
        expect(output).not.toContain('creature');
      }

      const namedOutput = stripAnsi(
        formatNotification({
          type: 'combat',
          msg_type: 'player_died',
          timestamp: '2026-05-18T12:00:00.000Z',
          data: { cause: 'police', killer_name: 'Patrol Cruiser', respawn_base: 'home' },
        }).join('\n'),
      );
      expect(namedOutput).toContain('Destroyed by system police (Patrol Cruiser)!');
      expect(namedOutput).not.toContain('unknown');

      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'pirate', killer_name: 'Red Fang' },
        }).headline,
      ).toBe('Destroyed by Red Fang!');
      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'wildlife', killer_name: 'Void Leech' },
        }).headline,
      ).toBe('Destroyed by Void Leech!');
      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'combat', killer_name: 'Raider' },
        }).headline,
      ).toBe('Destroyed by Raider!');
      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'hazard', killer_name: 'Radiation' },
        }).headline,
      ).toBe('Destroyed by Radiation!');
      expect(
        formatNotificationPreview({
          type: 'combat',
          msg_type: 'player_died',
          data: { cause: 'hazard' },
        }).headline,
      ).toBe('Destroyed by a hazard; no killer name was sent!');
    });

    test('player_died wreck site folds into table Message after respawn', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_died',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          killer_id: 'player-raider',
          killer_name: 'Raider',
          cause: 'combat',
          respawn_base: 'earth_station',
          clone_cost: 500,
          insurance_payout: 1200,
          ship_lost: 'Dust Devil',
          wreck_id: 'wreck-2',
          wreck_poi_id: 'alfirk_gate',
          wreck_poi_name: 'Gate Alpha',
          wreck_system_id: 'alfirk',
          wreck_system_name: 'Alfirk',
          wreck_has_cargo: true,
          wreck_has_modules: true,
          combat_log: {
            message: 'Last stand at the gate',
            attacker_ship: 'raider_frigate',
            weapons_used: { laser: 3, missile: 1 },
            total_damage: 120,
            shield_damage: 40,
            hull_damage: 80,
            combat_rounds: 4,
            death_location: 'Gate Alpha',
            death_system: 'Alfirk',
          },
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('DEATH');
      expect(preview.headline).toBe('Destroyed by Raider!');
      expect(preview.details[0]).toBe('wreck wreck-2 at Gate Alpha (Alfirk)');
      expect(preview.details.some((line) => line.includes('Last stand at the gate'))).toBe(true);
      expect(preview.details.some((line) => line.includes('Respawned at: earth_station'))).toBe(true);
      expect(preview.details).not.toContain('cargo');
      expect(preview.details).not.toContain('modules');
      expect(preview.details).not.toContain('cargo+modules');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Destroyed by Raider!; wreck wreck-2 at Gate Alpha (Alfirk)');
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain('Respawned at: earth_station');
      expect(output).toContain('Last stand at the gate');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}\n${output}`);
    });

    test('player_died skips duplicate Location when wreck already names that POI', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_died',
        data: {
          killer_name: 'Raider',
          respawn_base: 'home',
          wreck_id: 'wreck-2',
          wreck_poi_id: 'alfirk_gate',
          wreck_poi_name: 'Gate Alpha',
          wreck_system_id: 'alfirk',
          wreck_system_name: 'Alfirk',
          combat_log: {
            message: 'Last stand at the gate',
            death_location: 'Gate Alpha',
            death_system: 'Alfirk',
          },
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBe('wreck wreck-2 at Gate Alpha (Alfirk)');
      expect(preview.details.some((line) => line.startsWith('Location:'))).toBe(false);
      expect(preview.details.some((line) => line.includes('Last stand at the gate'))).toBe(true);
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Destroyed by Raider!; wreck wreck-2 at Gate Alpha (Alfirk)');
      expect(fromPreview).not.toContain('Location:');
      expectNoDiagnosticTokens(`${preview.details.join('\n')}\n${fromPreview}`);

      const noDeathSystem = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: {
          killer_name: 'Raider',
          wreck_id: 'wreck-2',
          wreck_poi_name: 'Gate Alpha',
          wreck_system_name: 'Alfirk',
          combat_log: { death_location: 'Gate Alpha' },
          respawn_base: 'home',
        },
      });
      expect(noDeathSystem.details.some((line) => line.startsWith('Location:'))).toBe(false);

      const systemMismatch = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: {
          killer_name: 'Raider',
          wreck_id: 'wreck-2',
          wreck_poi_name: 'Gate Alpha',
          wreck_system_name: 'Alfirk',
          combat_log: { death_location: 'Gate Alpha', death_system: 'Sol' },
          respawn_base: 'home',
        },
      });
      expect(systemMismatch.details.some((line) => line.includes('Location: Gate Alpha in Sol'))).toBe(true);

      const poiWithoutWreckId = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: {
          killer_name: 'Raider',
          wreck_poi_name: 'Gate Alpha',
          wreck_system_name: 'Alfirk',
          combat_log: { death_location: 'Gate Alpha', death_system: 'Alfirk' },
          respawn_base: 'home',
        },
      });
      expect(poiWithoutWreckId.details.some((line) => line.startsWith('wreck '))).toBe(false);
      expect(poiWithoutWreckId.details.some((line) => line.includes('Location: Gate Alpha in Alfirk'))).toBe(true);
    });

    test('player_died keeps Location when wreck is system-only', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_died',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          killer_name: 'Raider',
          respawn_base: 'home',
          wreck_id: 'wreck-2',
          wreck_system_id: 'sol',
          wreck_system_name: 'Sol',
          combat_log: {
            message: 'Last stand at the gate',
            death_location: 'Gate Alpha',
            death_system: 'Sol',
          },
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBe('wreck wreck-2 in Sol');
      expect(preview.details.some((line) => line.includes('Location: Gate Alpha in Sol'))).toBe(true);
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Destroyed by Raider!; wreck wreck-2 in Sol');
      expect(fromPreview).toContain('in Sol');
      expect(fromPreview).not.toContain('Gate Alpha');
      expect(fromPreview).not.toContain('Location:');
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain('Location: Gate Alpha in Sol');
      expectNoDiagnosticTokens(`${preview.details.join('\n')}\n${fromPreview}\n${output}`);
    });

    test('player_died wreck_suppressed folds into table Message', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_died',
        data: {
          cause: 'self_destruct',
          respawn_base: 'home',
          wreck_suppressed: true,
          combat_log: {
            death_location: 'Gate Alpha',
            death_system: 'Alfirk',
          },
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Self-destructed!');
      expect(preview.details[0]).toBe('wreck suppressed');
      expect(preview.details.some((line) => line.includes('Location: Gate Alpha in Alfirk'))).toBe(true);
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Self-destructed!; wreck suppressed');
      expect(fromPreview).toContain('wreck suppressed');
      expect(fromPreview).not.toContain('wreck undefined');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);

      const suppressedWithPoi = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: {
          cause: 'self_destruct',
          respawn_base: 'home',
          wreck_suppressed: true,
          wreck_poi_name: 'Gate Alpha',
          wreck_system_name: 'Alfirk',
          combat_log: {
            death_location: 'Gate Alpha',
            death_system: 'Alfirk',
          },
        },
      });
      expect(suppressedWithPoi.details[0]).toBe('wreck suppressed');
      expect(suppressedWithPoi.details.some((line) => line.includes('Location: Gate Alpha in Alfirk'))).toBe(true);
      expect(tableMessageFromPreview(suppressedWithPoi)).not.toContain('Location:');
    });

    test('player_died self_destruct_fee > 0 is next to clone cost', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_died',
        data: {
          cause: 'self_destruct',
          clone_cost: 500,
          self_destruct_fee: 250,
          insurance_payout: 1200,
          respawn_base: 'home',
        },
      };
      const preview = formatNotificationPreview(notification);
      const cloneIdx = preview.details.findIndex((line) => line.startsWith('Clone cost:'));
      const feeIdx = preview.details.findIndex((line) => line.startsWith('Self-destruct fee:'));
      expect(cloneIdx).toBeGreaterThanOrEqual(0);
      expect(feeIdx).toBe(cloneIdx + 1);
      expect(preview.details[feeIdx]).toBe('Self-destruct fee: 250 credits');
      expect(preview.details).toContain('Clone cost: 500 credits');
      expect(preview.details).toContain('Insurance payout: 1200 credits');
      const zeroFee = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_died',
        data: { cause: 'self_destruct', clone_cost: 500, self_destruct_fee: 0, respawn_base: 'home' },
      });
      expect(zeroFee.details.some((line) => line.includes('Self-destruct fee:'))).toBe(false);
      expectNoDiagnosticTokens(`${preview.details.join('\n')}\n${zeroFee.details.join('\n')}`);
    });

    test('player_kill schema victim puts wreck site as first detail', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Raider', wreck_id: 'wreck_1' },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('KILL');
      expect(preview.headline).toBe('You destroyed Raider!');
      expect(preview.details[0]?.startsWith('wreck ')).toBe(true);
      expect(preview.details[0]).toBe('wreck wreck_1');
      expect(preview.details.join('\n')).not.toContain('Wreck:');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Raider!; wreck wreck_1');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('player_kill legacy victim_name still renders bounty after wreck site', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim_name: 'Raider', bounty: 50, wreck_id: 'wreck_1' },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('KILL');
      expect(preview.headline).toBe('You destroyed Raider!');
      expect(preview.details).toContain('Bounty: 50 credits');
      expect(preview.details[0]).not.toBe('Bounty: 50 credits');
      expect(preview.details[0]?.startsWith('wreck ')).toBe(true);
      expect(preview.details.join('\n')).not.toContain('Wreck:');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Raider!; wreck wreck_1');
      expect(fromPreview).not.toContain('Bounty:');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('player_kill prefers victim over victim_name', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Marlowe', victim_name: 'Raider', target_name: 'Wisp', wreck_id: 'wreck_1' },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('You destroyed Marlowe!');
      expect(preview.headline).not.toContain('Raider');
      expect(preview.headline).not.toContain('Wisp');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toContain('You destroyed Marlowe!');
      expectNoDiagnosticTokens(`${preview.headline}\n${fromPreview}`);
    });

    test('player_kill falls back to target_name when victim fields are absent', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { target_name: 'Wisp' },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('You destroyed Wisp!');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Wisp!');
      expectNoDiagnosticTokens(fromPreview);
    });

    test('player_kill wreck site folds into table Message', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: {
          victim: 'Marlowe',
          wreck_id: 'wreck-1',
          wreck_has_cargo: true,
          wreck_has_modules: false,
          wreck_poi_id: 'sol_asteroid_belt',
          wreck_poi_name: 'Asteroid Belt',
          wreck_system_id: 'sol',
          wreck_system_name: 'Sol',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('You destroyed Marlowe!');
      expect(preview.details[0]).toBe('wreck wreck-1 at Asteroid Belt (Sol)');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Marlowe!; wreck wreck-1 at Asteroid Belt (Sol)');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('player_kill hidden POI prints system only', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: {
          victim: 'Wisp',
          wreck_id: 'wreck-hidden-1',
          wreck_system_id: 'sol',
          wreck_system_name: 'Sol',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBe('wreck wreck-hidden-1 in Sol');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Wisp!; wreck wreck-hidden-1 in Sol');
      expect(fromPreview).toContain('in Sol');
      expect(fromPreview).not.toContain(' at ');
      expect(fromPreview.toLowerCase()).not.toContain('hidden poi');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('player_kill POI-only wreck site omits system', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: {
          victim: 'Marlowe',
          wreck_id: 'wreck-1',
          wreck_poi_id: 'sol_asteroid_belt',
          wreck_poi_name: 'Asteroid Belt',
        },
      };
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Marlowe!; wreck wreck-1 at Asteroid Belt');
      expect(fromPreview).not.toContain('(');
      expectNoDiagnosticTokens(fromPreview);
    });

    test('player_kill id-only wreck site folds the wreck id', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Marlowe', wreck_id: 'wreck-1' },
      };
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Marlowe!; wreck wreck-1');
      expectNoDiagnosticTokens(fromPreview);
    });

    test('player_kill with no wreck and no bounty is headline only', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Raider' },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('You destroyed Raider!');
      expect(preview.details).toEqual([]);
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Raider!');
      expectNoDiagnosticTokens(fromPreview);
    });

    test('player_kill omits bounty 0 and false contents flags', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: {
          victim: 'Raider',
          bounty: 0,
          wreck_id: 'wreck_1',
          wreck_has_cargo: false,
          wreck_has_modules: false,
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.details).toEqual(['wreck wreck_1']);
      expect(preview.details.join('\n')).not.toContain('Bounty:');
      expect(preview.details.join('\n')).not.toContain('cargo');
      expect(preview.details.join('\n')).not.toContain('modules');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('You destroyed Raider!; wreck wreck_1');
      expectNoDiagnosticTokens(`${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('player_kill contents flags are later inline details', () => {
      const cargo = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Raider', wreck_id: 'wreck_1', wreck_has_cargo: true },
      };
      const cargoPreview = formatNotificationPreview(cargo);
      expect(cargoPreview.details[0]?.startsWith('wreck ')).toBe(true);
      expect(cargoPreview.details).toContain('cargo');
      expect(cargoPreview.details[0]).not.toBe('cargo');
      const cargoMessage = formatNotificationMessage(cargo);
      expect(cargoMessage).toBe(tableMessageFromPreview(formatNotificationPreview(cargo, { maxLineLength: 120 })));
      expect(cargoMessage).not.toContain('cargo');

      const modules = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Raider', wreck_id: 'wreck_1', wreck_has_modules: true },
      });
      expect(modules.details).toContain('modules');
      expect(modules.details[0]).not.toBe('modules');

      const both = formatNotificationPreview({
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Raider', wreck_id: 'wreck_1', wreck_has_cargo: true, wreck_has_modules: true },
      });
      expect(both.details).toContain('cargo+modules');
      expect(both.details[0]).not.toBe('cargo+modules');
      expectNoDiagnosticTokens(
        `${cargoPreview.details.join('\n')}\n${modules.details.join('\n')}\n${both.details.join('\n')}`,
      );
    });

    test('player_kill long victim still keeps foldable wreck site in table Message', () => {
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: {
          victim: 'V'.repeat(80),
          wreck_id: 'wreck-overflow-1',
          wreck_poi_name: 'Asteroid Belt',
          wreck_system_name: 'Sol',
        },
      };
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toContain('wreck-overflow-1');
      expect(fromPreview).toContain('Asteroid Belt');
      expect(fromPreview).toContain('Sol');
      expect(fromPreview).toContain('…');
      expect(fromPreview.length).toBeLessThanOrEqual(120);
      expectNoDiagnosticTokens(fromPreview);
    });

    test('player_kill site longer than 80 goes on the headline', () => {
      const wreckId = `wreck-${'x'.repeat(80)}`;
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Raider', wreck_id: wreckId },
      };
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.details[0]).toBe(`wreck ${wreckId}`);
      expect(preview.details[0]?.length).toBeGreaterThan(80);
      expect(preview.headline).toContain(wreckId);
      const fromPreview = tableMessageFromPreview(preview);
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe(preview.headline);
      expect(fromPreview).toContain('wreck-');
      expect(fromPreview).not.toContain('Bounty:');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('player_kill site longer than 80 plus bounty does not fold Bounty into Message', () => {
      const wreckId = `wreck-${'x'.repeat(80)}`;
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Raider', bounty: 50, wreck_id: wreckId },
      };
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.details[0]).toBe(`wreck ${wreckId}`);
      expect(preview.details).toContain('Bounty: 50 credits');
      const fromPreview = tableMessageFromPreview(preview);
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toContain(wreckId);
      expect(fromPreview).not.toContain('Bounty:');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('player_kill site at least maxLineLength clips the headline but keeps full site in details', () => {
      const wreckId = `wreck-${'x'.repeat(120)}`;
      const notification = {
        type: 'combat',
        msg_type: 'player_kill',
        data: { victim: 'Raider', wreck_id: wreckId },
      };
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.details[0]).toBe(`wreck ${wreckId}`);
      expect(preview.headline.length).toBeLessThanOrEqual(120);
      expect(preview.headline).toContain('wreck-');
      expect(preview.headline).toContain('…');
      const fromPreview = tableMessageFromPreview(preview);
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe(preview.headline);
      expect(fromPreview).toContain('wreck-');
      expect(fromPreview.length).toBeLessThanOrEqual(120);
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('pirate_destroyed loot snippet folds Loot not Role into table Message', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: { pirate_name: 'Corsair', pirate_role: 'raider', loot: { credits: 10 } },
      };
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.headline).toBe('Corsair destroyed!');
      expect(preview.details[0]).toBe('Loot: 1 item: credits×10');
      expect(preview.details).toContain('Role: raider');
      expect(preview.details[0]).not.toBe('Role: raider');
      const fromPreview = tableMessageFromPreview(preview);
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Corsair destroyed!; Loot: 1 item: credits×10');
      expect(fromPreview).not.toContain('Role:');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('pirate_destroyed required fields only keeps Role inline and out of table Message', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: { pirate_name: 'Corsair', pirate_role: 'raider' },
      };
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.headline).toBe('Corsair destroyed!');
      expect(preview.details).toEqual(['Role: raider']);
      const fromPreview = tableMessageFromPreview(preview);
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Corsair destroyed!');
      expect(fromPreview).not.toContain('Role:');
      const output = stripAnsi(
        formatNotification({
          type: 'combat',
          msg_type: 'pirate_destroyed',
          timestamp: '2026-05-18T12:00:00.000Z',
          data: { pirate_name: 'Corsair', pirate_role: 'raider' },
        }).join('\n'),
      );
      expect(output).toContain('Corsair destroyed!');
      expect(output).toContain('Role: raider');
      expectNoDiagnosticTokens(`${preview.details.join('\n')}\n${fromPreview}\n${output}`);
    });

    test('pirate_destroyed names pirate, credits, and wreck; Role stays inline-only', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_id: 'pirate-corsair-7',
          pirate_name: 'Corsair',
          pirate_role: 'raider',
          is_boss: false,
          credits_earned: 150,
          combat_xp: 25,
          wreck_id: 'wreck-3',
          wreck_has_cargo: true,
          wreck_has_modules: true,
          wreck_poi_id: 'sol_cloudbank',
          wreck_poi_name: 'Cloudbank',
          wreck_system_id: 'sol',
          wreck_system_name: 'Sol',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('PIRATES');
      expect(preview.headline).toBe('Corsair destroyed!');
      expect(preview.headline).not.toContain('Boss ');
      expect(preview.details[0]).toBe('wreck wreck-3 at Cloudbank (Sol)');
      expect(preview.details).toContain('Credits: 150 credits');
      expect(preview.details).toContain('Weapons XP: 25');
      expect(preview.details).toContain('Role: raider');
      expect(preview.details).toContain('cargo+modules');
      expect(preview.details.join('\n')).not.toContain('combat_xp:');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Corsair destroyed!; wreck wreck-3 at Cloudbank (Sol)');
      expect(fromPreview).not.toContain('Role:');
      expect(fromPreview).not.toContain('Credits:');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('pirate_destroyed is_boss true prefixes Boss in the headline', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Dreadnought',
          pirate_role: 'boss',
          is_boss: true,
          wreck_id: 'wreck-9',
          wreck_poi_name: 'Cloudbank',
          wreck_system_name: 'Sol',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Boss Dreadnought destroyed!');
      expect(preview.headline.startsWith('Boss ')).toBe(true);
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Boss Dreadnought destroyed!; wreck wreck-9 at Cloudbank (Sol)');
      expectNoDiagnosticTokens(`${preview.headline}\n${fromPreview}`);
    });

    test('pirate_destroyed pirate_role boss without is_boss has no Boss prefix', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Dreadnought',
          pirate_role: 'boss',
          killer: 'Marlowe',
          system_name: 'Sol',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Dreadnought destroyed by Marlowe in Sol!');
      expect(preview.headline).not.toContain('Boss ');
      expect(preview.details).toEqual([]);
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Dreadnought destroyed by Marlowe in Sol!');
      expectNoDiagnosticTokens(fromPreview);
    });

    test('pirate_destroyed broadcast with message uses the server announcement', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Dreadnought',
          pirate_role: 'boss',
          killer: 'Marlowe',
          system_id: 'sol',
          system_name: 'Sol',
          message: 'Marlowe destroyed the Dreadnought in Sol!',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Marlowe destroyed the Dreadnought in Sol!');
      expect(preview.details).toEqual([]);
      expect(preview.details.join('\n')).not.toContain('Marlowe destroyed the Dreadnought in Sol!');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Marlowe destroyed the Dreadnought in Sol!');
      expect(fromPreview).not.toContain('Credits:');
      expect(fromPreview).not.toContain('wreck');
      expect(fromPreview).not.toContain('Role:');
      expectNoDiagnosticTokens(`${preview.headline}\n${fromPreview}`);
    });

    test('pirate_destroyed broadcast without message synthesizes killer and system', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Dreadnought',
          pirate_role: 'boss',
          killer: 'Marlowe',
          system_id: 'sol',
          system_name: 'Sol',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Dreadnought destroyed by Marlowe in Sol!');
      expect(preview.details).toEqual([]);
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Dreadnought destroyed by Marlowe in Sol!');
      expectNoDiagnosticTokens(fromPreview);

      const killerOnly = formatNotificationPreview({
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: { pirate_name: 'Dreadnought', pirate_role: 'boss', killer: 'Marlowe' },
      });
      expect(killerOnly.headline).toBe('Dreadnought destroyed by Marlowe!');
      expect(killerOnly.headline).not.toContain('Boss ');

      const systemIdOnly = formatNotificationPreview({
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: { pirate_name: 'Dreadnought', pirate_role: 'boss', killer: 'Marlowe', system_id: 'sol' },
      });
      expect(systemIdOnly.headline).toBe('Dreadnought destroyed by Marlowe in sol!');

      const bossBroadcast = formatNotificationPreview({
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Dreadnought',
          pirate_role: 'raider',
          is_boss: true,
          killer: 'Marlowe',
          system_name: 'Sol',
        },
      });
      expect(bossBroadcast.headline).toBe('Boss Dreadnought destroyed by Marlowe in Sol!');
    });

    test('pirate_destroyed broadcast long message is truncated to 120', () => {
      const message = `Marlowe destroyed the Dreadnought in Sol after a long running fight that spilled across every dock and lane ${'x'.repeat(40)}!`;
      expect(message.length).toBeGreaterThan(120);
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Dreadnought',
          pirate_role: 'boss',
          killer: 'Marlowe',
          system_name: 'Sol',
          message,
        },
      };
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromFormatter.length).toBeLessThanOrEqual(120);
      expect(fromFormatter).toContain('…');
      expectNoDiagnosticTokens(fromFormatter);
    });

    test('pirate_destroyed private site longer than 80 plus credits does not fold Credits into Message', () => {
      const wreckId = `wreck-${'x'.repeat(80)}`;
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Corsair',
          pirate_role: 'raider',
          wreck_id: wreckId,
          credits_earned: 150,
        },
      };
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.details[0]).toBe(`wreck ${wreckId}`);
      expect(preview.details).toContain('Credits: 150 credits');
      const fromPreview = tableMessageFromPreview(preview);
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toContain(wreckId);
      expect(fromPreview).not.toContain('Credits:');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('pirate_destroyed leftover message with XP and operator stays private', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Corsair',
          pirate_role: 'raider',
          combat_xp: 25,
          operator_id: 'drone-7',
          message: 'This leftover announcement should not become the headline',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Corsair destroyed!');
      expect(preview.headline).not.toContain('leftover announcement');
      expect(preview.details).toContain('Weapons XP: 25');
      expect(preview.details).toContain('Drone operator: drone-7');
      expect(preview.details).toContain('Role: raider');
      expect(preview.details.join('\n')).not.toContain('combat_xp:');
      expect(preview.details.some((line) => line.startsWith('XP:'))).toBe(false);
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).not.toContain('leftover announcement');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('pirate_destroyed operator_id with wreck is inline-only', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Corsair',
          pirate_role: 'raider',
          wreck_id: 'wreck-3',
          wreck_poi_name: 'Cloudbank',
          wreck_system_name: 'Sol',
          operator_id: 'drone-7',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBe('wreck wreck-3 at Cloudbank (Sol)');
      expect(preview.details).toContain('Drone operator: drone-7');
      expect(preview.details[0]).not.toBe('Drone operator: drone-7');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Corsair destroyed!; wreck wreck-3 at Cloudbank (Sol)');
      expect(fromPreview).not.toContain('Drone operator:');
      expectNoDiagnosticTokens(`${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('pirate_destroyed with credits and no wreck folds Credits into table Message', () => {
      const notification = {
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: { pirate_name: 'Corsair', pirate_role: 'raider', credits_earned: 150 },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Corsair destroyed!');
      expect(preview.details[0]).toBe('Credits: 150 credits');
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      const fromFormatter = formatNotificationMessage(notification);
      expect(fromPreview).toBe(fromFormatter);
      expect(fromPreview).toBe('Corsair destroyed!; Credits: 150 credits');
      expect(fromPreview).not.toContain('Role:');
      expectNoDiagnosticTokens(`${preview.details.join('\n')}\n${fromPreview}`);

      const zeroCredits = formatNotificationPreview({
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Corsair',
          pirate_role: 'raider',
          credits_earned: 0,
          combat_xp: 0,
          wreck_has_cargo: false,
          wreck_has_modules: false,
        },
      });
      expect(zeroCredits.headline).toBe('Corsair destroyed!');
      expect(zeroCredits.details).toEqual(['Role: raider']);
      expect(zeroCredits.details.join('\n')).not.toContain('Credits:');
      expect(zeroCredits.details.join('\n')).not.toContain('Weapons XP:');

      const hugeCredits = formatNotificationPreview({
        type: 'combat',
        msg_type: 'pirate_destroyed',
        data: {
          pirate_name: 'Corsair',
          pirate_role: 'raider',
          credits_earned: 9007199254740993n,
        },
      });
      const creditLine = hugeCredits.details.find((line) => line.includes('Credits:'));
      expect(creditLine).toBeDefined();
      expect(creditLine?.replace(/\D/g, '')).toContain('9007199254740993');
      expect(creditLine).not.toContain('9007199254740992');
      expect(creditLine).not.toContain('Credits: 0');
      expect(tableMessageFromPreview(zeroCredits)).toBe('Corsair destroyed!');
      expect(tableMessageFromPreview(zeroCredits)).not.toContain('Role:');
    });

    test('police / pirate / battle pure previews stay compact', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'police_warning',
          data: { message: 'Contraband', police_level: 2, response_ticks: 5 },
        }).headline,
      ).toBe('Contraband');
      expect(
        formatNotificationPreview({
          msg_type: 'police_spawn',
          data: { num_drones: 3 },
        }).headline,
      ).toContain('3 police drone(s) arrived');
      expect(
        formatNotificationPreview({
          msg_type: 'police_combat',
          data: { damage: 12, destroyed: true },
        }).headline,
      ).toContain('YOU WERE DESTROYED');

      expect(
        formatNotificationPreview({
          msg_type: 'pirate_spawn',
          data: { num_pirates: 2 },
        }).headline,
      ).toContain('2 pirate(s) appeared');
      expect(
        formatNotificationPreview({
          msg_type: 'pirate_combat',
          data: { damage: 8, destroyed: true },
        }).headline,
      ).toContain('Pirate dealt 8 damage');

      expect(
        formatNotificationPreview({
          msg_type: 'battle_started',
          data: { battle_id: 'battle_1' },
        }).headline,
      ).toContain('Battle started! ID: battle_1');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_update',
          data: { tick: 9, message: 'shields holding' },
        }).headline,
      ).toContain('Battle tick 9 - shields holding');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_damage',
          data: { attacker: 'Alpha', target: 'Beta', damage: 3 },
        }).headline,
      ).toBe('Alpha hit Beta for 3 damage');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_joined',
          data: { username: 'Marlowe' },
        }).headline,
      ).toContain('Marlowe joined the battle');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_left',
          data: { username: 'Marlowe' },
        }).headline,
      ).toContain('Marlowe left the battle');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_ended',
          data: { message: 'Victory' },
        }).headline,
      ).toBe('Battle ended! Victory');
    });

    test('pirate_warning with no message', () => {
      const preview = formatNotificationPreview({
        msg_type: 'pirate_warning',
        data: {},
      });
      expect(preview.headline).toBe('Pirates detected nearby!');
    });

    test('police_warning with no message', () => {
      const preview = formatNotificationPreview({
        msg_type: 'police_warning',
        data: {},
      });
      expect(preview.headline).toBe('Police warning');
    });

    test('battle_ended prefers raw reason, keeps message, and notes no winning side on -1', () => {
      const stalemate = formatNotificationPreview({
        msg_type: 'battle_ended',
        data: { reason: 'stalemate', winning_side: -1 },
      });
      expect(stalemate.headline).toBe('Battle ended (stalemate)');
      expect(stalemate.details).toContain('no winning side');
      expect(tableMessageFromPreview(stalemate)).toContain('Battle ended (stalemate)');
      expect(tableMessageFromPreview(stalemate)).toContain('no winning side');

      expect(
        formatNotificationPreview({
          msg_type: 'battle_ended',
          data: { reason: 'mutual_destruction' },
        }).headline,
      ).toBe('Battle ended (mutual_destruction)');

      expect(
        formatNotificationPreview({
          msg_type: 'battle_ended',
          data: { reason: 'victory' },
        }).headline,
      ).toBe('Battle ended (victory)');

      const mixed = formatNotificationPreview({
        msg_type: 'battle_ended',
        data: { reason: 'stalemate', message: 'Victory' },
      });
      expect(mixed.headline).toBe('Battle ended (stalemate)');
      expect(mixed.details.join('\n')).toContain('Victory');
      expect(tableMessageFromPreview(mixed)).toContain('Victory');

      const sentinelOnly = formatNotificationPreview({
        msg_type: 'battle_ended',
        data: { winning_side: -1 },
      });
      expect(sentinelOnly.headline).toBe('Battle ended!');
      expect(sentinelOnly.details).toContain('no winning side');
      expect(sentinelOnly.headline).not.toContain('stalemate');
    });

    test('battle_left headlines map known reasons and never interpolate unknown tokens', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'battle_left',
          data: { username: 'Marlowe', reason: 'fled' },
        }).headline,
      ).toContain('Marlowe fled the battle');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_left',
          data: { username: 'Marlowe', reason: 'destroyed' },
        }).headline,
      ).toContain('Marlowe was destroyed — combat over');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_left',
          data: { username: 'Marlowe', reason: 'emergency_warp' },
        }).headline,
      ).toBe('Marlowe emergency-warped out of the battle');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_left',
          data: { username: 'Marlowe', reason: 'knocked_out' },
        }).headline,
      ).toBe('Marlowe was knocked out of the arena — ship restored');
      expect(
        formatNotificationPreview({
          msg_type: 'battle_left',
          data: { username: 'Marlowe', reason: 'emergency_cloak' },
        }).headline,
      ).toBe('Marlowe emergency-cloaked out of the battle');

      const disconnected = formatNotificationPreview({
        msg_type: 'battle_left',
        data: { username: 'Marlowe', reason: 'disconnected' },
      }).headline;
      expect(disconnected).toContain('Marlowe left the battle');
      expect(disconnected).not.toContain('disconnected');

      const totallyNew = formatNotificationPreview({
        msg_type: 'battle_left',
        data: { username: 'Marlowe', reason: 'totally_new' },
      }).headline;
      expect(totallyNew).toContain('Marlowe left the battle');
      expect(totallyNew).not.toContain('totally_new');

      expect(
        formatNotificationPreview({
          msg_type: 'battle_left',
          data: { username: 'Marlowe', reason: 1 },
        }).headline,
      ).toContain('Marlowe left the battle');

      const booleanReason = formatNotificationPreview({
        msg_type: 'battle_left',
        data: { username: 'Marlowe', reason: true },
      }).headline;
      expect(booleanReason).toContain('Marlowe left the battle');
      expect(booleanReason).not.toContain('true');

      const prototypeReason = formatNotificationPreview({
        msg_type: 'battle_left',
        data: { username: 'Marlowe', reason: 'constructor' },
      }).headline;
      expect(prototypeReason).toContain('Marlowe left the battle');
      expect(prototypeReason).not.toContain('constructor');

      expect(
        formatNotificationPreview({
          msg_type: 'battle_left',
          data: { reason: 'destroyed' },
        }).headline,
      ).toContain('Someone was destroyed — combat over');
    });

    test('arena_challenge headlines, details, and unknown events stay token-silent', () => {
      const received = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: {
          event: 'received',
          challenger_name: 'Kestrel',
          challenged_name: 'Marlowe',
          challenge_id: 'c1',
          poi_id: 'arena',
          max_side_size: 1,
          expires_tick: 9,
        },
      });
      expect(hasPreviewHandler('arena_challenge')).toBe(true);
      expect(received.tag).toBe('ARENA');
      expect(received.headline).toBe('Kestrel challenged you to an arena match');
      expect(received.details).toEqual(['solo at arena · expires tick 9', 'Use: arena accept | arena decline']);

      const fullFleet = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: 'received', challenger_name: 'Kestrel', max_side_size: 0 },
      });
      expect(fullFleet.details[0]).toBe('full fleet');
      expect(fullFleet.details[1]).toBe('Use: arena accept | arena decline');

      const capped = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: 'received', challenger_name: 'Kestrel', max_side_size: 3, poi_id: 'ring' },
      });
      expect(capped.details[0]).toBe('up to 3 ships per side at ring');

      const receivedBare = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: 'received', challenger_name: 'Kestrel' },
      });
      expect(receivedBare.details).toEqual(['Use: arena accept | arena decline']);
      expectNoDiagnosticTokens([receivedBare.headline, ...receivedBare.details].join('\n'));

      const accepted = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: 'accepted', challenged_name: 'Marlowe', battle_id: 'battle-42' },
      });
      expect(accepted.tag).toBe('ARENA');
      expect(accepted.headline).toBe('Marlowe accepted your arena challenge — battle battle-42');
      expect(accepted.details).toEqual(['Battle started (ID: battle-42)', 'Next: get_battle_status']);

      const acceptedNoBattle = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: 'accepted', challenged_name: 'Marlowe' },
      });
      expect(acceptedNoBattle.headline).toBe('Marlowe accepted your arena challenge');
      expect(acceptedNoBattle.details).toEqual(['Next: get_battle_status']);
      expect(acceptedNoBattle.headline).not.toContain('undefined');
      expect(acceptedNoBattle.details.join('\n')).not.toContain('undefined');

      const declined = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: 'declined', challenged_name: 'Marlowe' },
      });
      expect(declined.headline).toBe('Marlowe declined your arena challenge');
      expect(declined.details).toEqual([]);

      const cancelled = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: 'cancelled', challenger_name: 'Kestrel' },
      });
      expect(cancelled.headline).toBe('Kestrel cancelled the arena challenge');
      expect(cancelled.details).toEqual([]);

      expect(
        formatNotificationPreview({
          msg_type: 'arena_challenge',
          data: { event: 'accepted' },
        }).headline,
      ).toBe('Someone accepted your arena challenge');

      const unknownEvent = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: {
          event: 'totally_new',
          challenger_name: 'Kestrel',
          challenged_name: 'Marlowe',
          challenge_id: 'c1',
          poi_id: 'arena',
        },
      });
      expect(unknownEvent.tag).toBe('ARENA');
      expect(unknownEvent.headline).toBe('Arena challenge updated');
      expect(unknownEvent.details).toEqual([]);
      expect(unknownEvent.headline).not.toContain('totally_new');
      expect(unknownEvent.headline).not.toContain('event=');
      expect(unknownEvent.details.join('\n')).not.toContain('totally_new');
      expect(unknownEvent.details.join('\n')).not.toContain('event=');
      expect(unknownEvent.details.join('\n')).not.toContain('challenge_id=');

      const booleanEvent = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: true, challenger_name: 'Kestrel' },
      });
      expect(booleanEvent.headline).toBe('Arena challenge updated');
      expect(booleanEvent.headline).not.toContain('true');

      const prototypeEvent = formatNotificationPreview({
        msg_type: 'arena_challenge',
        data: { event: 'constructor' },
      });
      expect(prototypeEvent.headline).toBe('Arena challenge updated');
      expect(prototypeEvent.headline).not.toContain('constructor');
    });

    test('arena_objective headlines, details, and unknown events stay token-silent', () => {
      expect(hasPreviewHandler('arena_objective')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('arena_objective');

      const twoShipDigest = 'Ring Runner (ring_runner, flees) · Ring Cleaver 1 (ring_cleaver)';
      const waveArrivedFull = {
        type: 'system',
        msg_type: 'arena_objective',
        timestamp: '2026-05-23T19:20:00.000Z',
        data: {
          event: 'wave_arrived',
          battle_id: 'battle-1',
          challenge_id: 'first_blood',
          wave_name: 'Second Line',
          message: 'Second Line has entered the ring.',
          enemies: [
            { npc_id: 'npc-1', name: 'Ring Runner', ship_class: 'ring_runner', flees: true },
            { npc_id: 'npc-2', name: 'Ring Cleaver 1', ship_class: 'ring_cleaver', flees: false },
          ],
        },
      };
      const waveArrivedPreview = formatNotificationPreview(waveArrivedFull);
      expect(waveArrivedPreview.tag).toBe('ARENA');
      expect(waveArrivedPreview.severity).toBeUndefined();
      expect(waveArrivedPreview.headline).toBe('Wave arrived: Second Line');
      expect(waveArrivedPreview.details).toEqual([twoShipDigest, 'Second Line has entered the ring.']);
      expect(
        waveArrivedPreview.details.filter((line) => line.includes('Ring Runner') || line.includes('Ring Cleaver')),
      ).toHaveLength(1);
      expect(waveArrivedPreview.details[0]).toContain('Ring Runner (ring_runner, flees)');
      expect(waveArrivedPreview.details[0]).toContain('Ring Cleaver 1 (ring_cleaver)');
      expect(waveArrivedPreview.details[0]).not.toContain('ring_cleaver, flees');
      const waveArrivedTable = tableMessageFromPreview(
        formatNotificationPreview(waveArrivedFull, { maxLineLength: 120 }),
      );
      expect(waveArrivedTable).toBe(formatNotificationMessage(waveArrivedFull));
      expect(waveArrivedTable).toBe(`Wave arrived: Second Line; ${twoShipDigest}`);
      expect(waveArrivedTable).not.toBe('ARENA');
      expect(twoShipDigest.length).toBeLessThanOrEqual(80);
      const waveArrivedCopy = [waveArrivedPreview.headline, ...waveArrivedPreview.details, waveArrivedTable].join('\n');
      expect(waveArrivedCopy).not.toContain('npc_id');
      expect(waveArrivedCopy).not.toContain('npc-1');
      expect(waveArrivedCopy).not.toContain('npc-2');
      expectNoDiagnosticTokens(waveArrivedCopy);
      const waveArrivedInline = stripAnsi(formatNotification(waveArrivedFull).join('\n'));
      expect(waveArrivedInline).toContain('[ARENA]');
      expect(waveArrivedInline).not.toContain('[ARENA_OBJECTIVE]');

      const noWave = formatNotificationPreview({
        type: 'system',
        msg_type: 'arena_objective',
        data: { event: 'wave_arrived', battle_id: 'battle-1', challenge_id: 'first_blood', enemies: [] },
      });
      expect(noWave.headline).toBe('Wave arrived');
      expect(noWave.details).toEqual([]);
      expectNoDiagnosticTokens(noWave.headline);

      const whitespaceWave = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'wave_arrived', wave_name: '   ', message: 'A wave arrives.' },
      });
      expect(whitespaceWave.headline).toBe('Wave arrived');
      expect(whitespaceWave.details).toEqual(['A wave arrives.']);

      const paddedWave = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'wave_arrived', wave_name: '  Second Line  ' },
      });
      expect(paddedWave.headline).toBe('Wave arrived:   Second Line  ');

      const junkEnemiesNotification = {
        type: 'system',
        msg_type: 'arena_objective',
        data: {
          event: 'wave_arrived',
          battle_id: 'battle-1',
          challenge_id: 'first_blood',
          enemies: [
            null,
            'junk',
            42,
            { npc_id: 'npc-1' },
            { name: '   ' },
            { name: 'Good Ship', ship_class: 'fighter', flees: true },
            { npc_id: 'npc-2', name: 'Also Good' },
          ],
        },
      };
      expect(() => formatNotificationPreview(junkEnemiesNotification)).not.toThrow();
      const junkPreview = formatNotificationPreview(junkEnemiesNotification);
      expect(junkPreview.headline).toBe('Wave arrived');
      expect(junkPreview.details).toEqual(['Good Ship (fighter, flees) · Also Good']);
      const junkCopy = [
        junkPreview.headline,
        ...junkPreview.details,
        tableMessageFromPreview(formatNotificationPreview(junkEnemiesNotification, { maxLineLength: 120 })),
      ].join('\n');
      expect(junkCopy).not.toContain('[object Object]');
      expect(junkCopy).not.toContain('npc_id');
      expect(junkCopy).not.toContain('npc-1');
      expect(junkCopy).not.toContain('npc-2');
      expectNoDiagnosticTokens(junkCopy);

      expect(() =>
        formatNotificationPreview({
          msg_type: 'arena_objective',
          data: { event: 'wave_arrived', enemies: { not: 'array' } },
        }),
      ).not.toThrow();
      expect(
        formatNotificationPreview({
          msg_type: 'arena_objective',
          data: { event: 'wave_arrived', enemies: { not: 'array' } },
        }).details,
      ).toEqual([]);

      const fleesGated = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: {
          event: 'wave_arrived',
          enemies: [
            { name: 'Runner', ship_class: 'skiff', flees: true },
            { name: 'False Flag', ship_class: 'skiff', flees: false },
            { name: 'Omitted', ship_class: 'skiff' },
            { name: 'String True', ship_class: 'skiff', flees: 'true' },
            { name: 'Numeric', ship_class: 'skiff', flees: 1 },
            { name: 'Runner', flees: true },
          ],
        },
      });
      expect(fleesGated.details[0]).toBe(
        'Runner (skiff, flees) · False Flag (skiff) · Omitted (skiff) · String True (skiff) · Numeric (skiff) · Runner (flees)',
      );
      expect(fleesGated.details[0]).toContain('Runner (flees)');
      expect(fleesGated.details[0]).not.toContain('False Flag (skiff, flees)');
      expect(fleesGated.details[0]).not.toContain('Omitted (skiff, flees)');
      expect(fleesGated.details[0]).not.toContain('String True (skiff, flees)');
      expect(fleesGated.details[0]).not.toContain('Numeric (skiff, flees)');

      const sevenEnemies = Array.from({ length: 7 }, (_, index) => ({
        npc_id: `npc-${index + 1}`,
        name: `Ship ${index + 1}`,
        ship_class: 'fighter',
        flees: false,
      }));
      const sevenNotification = {
        type: 'system',
        msg_type: 'arena_objective',
        data: { event: 'wave_arrived', wave_name: 'Reserve', enemies: sevenEnemies },
      };
      const sevenPreview = formatNotificationPreview(sevenNotification);
      expect(sevenPreview.details[0]).toBe(
        'Ship 1 (fighter) · Ship 2 (fighter) · Ship 3 (fighter) · Ship 4 (fighter) · Ship 5 (fighter) · Ship 6 (fighter), +1 more',
      );
      expect(sevenPreview.details[0]).not.toContain('Ship 7');
      const sevenTable = tableMessageFromPreview(formatNotificationPreview(sevenNotification, { maxLineLength: 120 }));
      expect(sevenTable).toBe('Wave arrived: Reserve');
      expect(sevenTable).not.toContain('Ship 1');
      const sevenCopy = [sevenPreview.headline, ...sevenPreview.details, sevenTable].join('\n');
      expect(sevenCopy).not.toContain('npc_id');
      expect(sevenCopy).not.toContain('npc-1');
      expect(sevenCopy).not.toContain('npc-7');
      expectNoDiagnosticTokens(sevenCopy);

      const wonSurvive = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'objective_won', objective: 'survive_ticks' },
      });
      expect(wonSurvive.headline).toBe('Objective won (survive ticks)');
      expect(wonSurvive.details).toEqual([]);

      const wonWithMessage = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'objective_won', objective: 'survive_ticks', message: 'The ring held.' },
      });
      expect(wonWithMessage.headline).toBe('Objective won (survive ticks)');
      expect(wonWithMessage.details).toEqual(['The ring held.']);

      const lostTime = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'objective_lost', objective: 'time_limit' },
      });
      expect(lostTime.headline).toBe('Objective lost (time limit)');

      const lostEscape = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'objective_lost', objective: 'enemy_escaped' },
      });
      expect(lostEscape.headline).toBe('Objective lost (enemy escaped)');

      const oddPairing = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'objective_won', objective: 'enemy_escaped' },
      });
      expect(oddPairing.headline).toBe('Objective won (enemy escaped)');

      const wonMissing = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'objective_won' },
      });
      expect(wonMissing.headline).toBe('Objective won');
      expect(wonMissing.headline).not.toContain('undefined');
      expect(wonMissing.details.join('\n')).not.toContain('undefined');

      const lostMissing = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'objective_lost' },
      });
      expect(lostMissing.headline).toBe('Objective lost');
      expect(lostMissing.headline).not.toContain('undefined');

      const unknownObjective = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'objective_won', objective: 'totally_new' },
      });
      expect(unknownObjective.headline).toBe('Objective won');
      expect(unknownObjective.headline).not.toContain('totally_new');
      expect(unknownObjective.headline).not.toContain('(');
      expect(unknownObjective.details.join('\n')).not.toContain('totally_new');

      const unknownEvent = formatNotificationPreview({
        type: 'system',
        msg_type: 'arena_objective',
        data: {
          event: 'totally_new',
          battle_id: 'battle-1',
          challenge_id: 'first_blood',
          message: 'Something unexpected happened.\nSecond line.',
        },
      });
      expect(unknownEvent.tag).toBe('ARENA');
      expect(unknownEvent.headline).toBe('Something unexpected happened.');
      expect(unknownEvent.details).toEqual([]);
      const unknownEventTable = tableMessageFromPreview(
        formatNotificationPreview(
          {
            type: 'system',
            msg_type: 'arena_objective',
            data: {
              event: 'totally_new',
              battle_id: 'battle-1',
              challenge_id: 'first_blood',
              message: 'Something unexpected happened.\nSecond line.',
            },
          },
          { maxLineLength: 120 },
        ),
      );
      const unknownEventCopy = [unknownEvent.headline, ...unknownEvent.details, unknownEventTable].join('\n');
      expect(unknownEventCopy).not.toContain('totally_new');
      expect(unknownEventCopy).not.toContain('event=');
      expect(unknownEventCopy).not.toContain('challenge_id=');
      expectNoDiagnosticTokens(unknownEventCopy);

      const unknownNoMessage = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'expired', battle_id: 'battle-1', challenge_id: 'first_blood' },
      });
      expect(unknownNoMessage.tag).toBe('ARENA');
      expect(unknownNoMessage.headline).toBe('Arena objective updated');
      expect(unknownNoMessage.details).toEqual([]);
      expect(unknownNoMessage.headline).not.toContain('expired');
      expect(unknownNoMessage.headline).not.toContain('event=');
      expect(unknownNoMessage.headline).not.toContain('challenge_id=');

      const booleanEvent = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: true, message: 'Keep the ring.' },
      });
      expect(booleanEvent.headline).toBe('Keep the ring.');
      expect(booleanEvent.headline).not.toContain('true');
      expect(booleanEvent.details.join('\n')).not.toContain('true');

      const prototypeEvent = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: { event: 'constructor' },
      });
      expect(prototypeEvent.headline).toBe('Arena objective updated');
      expect(prototypeEvent.headline).not.toContain('constructor');

      const tokenMessage = formatNotificationPreview({
        msg_type: 'arena_objective',
        data: {
          event: 'wave_arrived',
          wave_name: 'Second Line',
          message: 'wave_arrived',
          enemies: [{ name: 'Ring Runner', ship_class: 'ring_runner', flees: true }],
        },
      });
      expect(tokenMessage.headline).toBe('Wave arrived: Second Line');
      expect(tokenMessage.details.join('\n')).not.toContain('wave_arrived');
      expect(tokenMessage.details).toEqual(['Ring Runner (ring_runner, flees)']);
    });

    test('K13: table Type stays raw msg_type; Message uses pure preview headline', () => {
      const notification = {
        type: 'combat',
        msg_type: 'combat_update',
        data: {
          attacker: 'raider',
          target: 'ship',
          damage: 4,
          damage_type: 'laser',
          shield_hit: 2,
          hull_hit: 2,
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toContain('raider hit ship for 4 laser damage');
      // Type column is independent of preview.tag (COMBAT); Message is not the tag.
      expect(message).not.toBe('COMBAT');
      expect(formatNotificationMessage(notification)).toBe(
        tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 })),
      );
    });
  });

  describe('boarding / prize recovery previews', () => {
    const boardingPrizeTypes = ['ship_captured', 'prize_update'] as const;
    const prizeIdentity = {
      prize_id: 'prize-1',
      ship_id: 'ship-recover-1',
      ship_class: 'frigate',
      ship_name: 'Captured Lark',
    } as const;

    function captureNotification(data: Record<string, unknown>) {
      return {
        type: 'combat',
        msg_type: 'ship_captured',
        timestamp: '2026-05-23T19:12:00.000Z',
        data,
      };
    }

    function prizeNotification(data: Record<string, unknown>) {
      return {
        type: 'prize',
        msg_type: 'prize_update',
        timestamp: '2026-05-23T19:12:05.000Z',
        data,
      };
    }

    function tableMessage(notification: Record<string, unknown>): string {
      return tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
    }

    test('registers ship_captured and prize_update', () => {
      for (const msgType of boardingPrizeTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(msgType);
      }
    });

    test('full ship_captured names captor, class, and former owner without Use:', () => {
      const notification = captureNotification({
        battle_id: 'battle-42',
        tick: 901800,
        boarding_operation_id: 'board-1',
        captor_id: 'player-1',
        captor_username: 'Marlowe',
        former_owner_id: 'pirate-1',
        former_owner_username: 'Corsair-7',
        ship_id: 'ship-skiff-1',
        ship_class: 'skiff',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('CAPTURE');
      expect(preview.severity).toBe('success');
      expect(preview.headline).toBe('Marlowe captured skiff from Corsair-7');
      expect(preview.details).toEqual([]);
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe('Marlowe captured skiff from Corsair-7');
      expect(fromPreview).not.toContain('Use:');
      expect(fromPreview).not.toContain('get_nearby');
      expect(fromPreview).not.toContain('claim_prize');
      expect(fromPreview).not.toContain('captor_id');
      expect(fromPreview).not.toContain('boarding_operation_id');
      expect(fromPreview).not.toContain('player-1');
      expect(fromPreview).not.toContain('You captured');
    });

    test('NPC former owner username is printed as-is', () => {
      const preview = formatNotificationPreview(
        captureNotification({
          captor_username: 'Marlowe',
          former_owner_username: 'Corsair-7',
          ship_class: 'skiff',
        }),
      );
      expect(preview.headline).toBe('Marlowe captured skiff from Corsair-7');
      expect(preview.headline).toContain('Corsair-7');
    });

    test('empty ship_captured bag uses last-resort headline without Use: or Someone', () => {
      const preview = formatNotificationPreview(captureNotification({}));
      expect(preview.tag).toBe('CAPTURE');
      expect(preview.headline).toBe('Ship captured');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('Someone');
      expectNoDiagnosticTokens(preview.headline);
      expect(tableMessage(captureNotification({}))).toBe('Ship captured');
    });

    test('class-only capture synthesizes Someone fallbacks without Use:', () => {
      const notification = captureNotification({ ship_class: 'skiff' });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Someone captured skiff from Someone');
      expect(preview.details).toEqual([]);
      expect(tableMessage(notification)).toBe('Someone captured skiff from Someone');
    });

    test('player captor_kind with username is a noop vs omitted kind', () => {
      const base = {
        captor_username: 'Marlowe',
        former_owner_username: 'Corsair-7',
        ship_class: 'skiff',
      };
      const omitted = formatNotificationPreview(captureNotification(base));
      const player = formatNotificationPreview(captureNotification({ ...base, captor_kind: 'player' }));
      const playerUpper = formatNotificationPreview(captureNotification({ ...base, captor_kind: 'PLAYER' }));
      expect(omitted.headline).toBe('Marlowe captured skiff from Corsair-7');
      expect(player.headline).toBe(omitted.headline);
      expect(playerUpper.headline).toBe(omitted.headline);
      expect(player.headline).not.toContain('Player Marlowe');
      expect(player.headline).not.toContain('You captured');
    });

    test('kind-aware ship_captured subjects cover pirate, npc, unknown, and omitted fallbacks', () => {
      const cases: Array<{ data: Record<string, unknown>; headline: string }> = [
        {
          data: {
            captor_kind: 'pirate',
            captor_username: 'Corsair-7',
            former_owner_username: 'Marlowe',
            ship_class: 'skiff',
          },
          headline: 'Pirate Corsair-7 captured skiff from Marlowe',
        },
        {
          data: {
            captor_kind: ' Pirate ',
            captor_username: 'Corsair-7',
            former_owner_username: 'Marlowe',
            ship_class: 'skiff',
          },
          headline: 'Pirate Corsair-7 captured skiff from Marlowe',
        },
        {
          data: {
            captor_kind: ' Pirate ',
            former_owner_username: 'Marlowe',
            ship_class: 'frigate',
          },
          headline: 'A pirate captured frigate from Marlowe',
        },
        {
          data: { captor_kind: 'pirate', ship_class: 'frigate' },
          headline: 'A pirate captured frigate from Someone',
        },
        {
          data: {
            captor_kind: 'npc',
            captor_username: 'Sentinel',
            former_owner_username: 'Marlowe',
            ship_class: 'barge',
          },
          headline: 'NPC Sentinel captured barge from Marlowe',
        },
        {
          data: { captor_kind: 'npc', ship_class: 'barge' },
          headline: 'An NPC captured barge from Someone',
        },
        {
          data: { captor_kind: 'player', ship_class: 'skiff' },
          headline: 'A player captured skiff from Someone',
        },
        {
          data: {
            captor_kind: 'herald',
            captor_username: 'Marlowe',
            former_owner_username: 'Corsair-7',
            ship_class: 'skiff',
          },
          headline: 'Marlowe (herald) captured skiff from Corsair-7',
        },
        {
          data: { captor_kind: 'herald', ship_class: 'skiff' },
          headline: 'herald captured skiff from Someone',
        },
        {
          data: { captor_kind: '   ', ship_class: 'skiff' },
          headline: 'Someone captured skiff from Someone',
        },
        {
          data: { captor_kind: 1, ship_class: 'skiff' },
          headline: 'Someone captured skiff from Someone',
        },
        {
          data: { captor_kind: { kind: 'pirate' }, ship_class: 'skiff' },
          headline: 'Someone captured skiff from Someone',
        },
      ];
      for (const { data, headline } of cases) {
        const notification = captureNotification({
          battle_id: 'battle-42',
          tick: 901800,
          boarding_operation_id: 'board-1',
          captor_id: 'player-1',
          former_owner_id: 'pirate-1',
          ship_id: 'ship-skiff-1',
          ...data,
        });
        const preview = formatNotificationPreview(notification);
        expect(preview.tag).toBe('CAPTURE');
        expect(preview.severity).toBe('success');
        expect(preview.headline).toBe(headline);
        expect(preview.details).toEqual([]);
        const fromPreview = tableMessage(notification);
        expect(fromPreview).toBe(headline);
        expect(fromPreview).not.toContain('captor_id');
        expect(fromPreview).not.toContain('boarding_operation_id');
        expect(fromPreview).not.toContain('You captured');
        expect(fromPreview).not.toMatch(/\byour\b/i);
      }
    });

    test('kind-only ship_captured bag still uses last-resort headline', () => {
      const preview = formatNotificationPreview(captureNotification({ captor_kind: 'pirate' }));
      expect(preview.headline).toBe('Ship captured');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('Someone');
      expect(preview.headline).not.toContain('A pirate');
    });

    test('empty identity bag ignores stray prize_id', () => {
      const notification = captureNotification({ prize_id: 'prize-1', prize_poi_name: 'Cloudbank' });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Ship captured');
      expect(preview.details).toEqual([]);
      expect(tableMessage(notification)).toBe('Ship captured');
      expect(stripAnsi(formatNotification(notification).join('\n'))).not.toContain('claim_prize');
    });

    test('full prize fields fold site not Use: and never mention get_nearby', () => {
      const notification = captureNotification({
        captor_username: 'Marlowe',
        former_owner_username: 'Corsair-7',
        ship_class: 'skiff',
        prize_id: 'prize-1',
        prize_poi_id: 'sol_cloudbank',
        prize_poi_name: 'Cloudbank',
        prize_system_id: 'sol',
        prize_system_name: 'Sol',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Marlowe captured skiff from Corsair-7');
      expect(preview.details[0]).toBe('prize prize-1 at Cloudbank (Sol)');
      expect(preview.details[1]).toBe('Use: claim_prize prize_id=prize-1');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe('Marlowe captured skiff from Corsair-7; prize prize-1 at Cloudbank (Sol)');
      expect(fromPreview).not.toContain('Use:');
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).not.toContain('get_nearby');
    });

    test('prize location without prize_id is compact with no Use:', () => {
      const names = captureNotification({
        captor_username: 'Marlowe',
        former_owner_username: 'Corsair-7',
        ship_class: 'skiff',
        prize_poi_id: 'sol_cloudbank',
        prize_poi_name: 'Cloudbank',
        prize_system_id: 'sol',
        prize_system_name: 'Sol',
      });
      const namesPreview = formatNotificationPreview(names);
      expect(namesPreview.details[0]).toBe('Cloudbank (Sol)');
      expect(namesPreview.details).toHaveLength(1);
      expect(namesPreview.details[0]).not.toMatch(/\bat\b|\bin\b/);
      expect(namesPreview.details[0]).not.toContain('prize ');
      const namesOutput = stripAnsi(formatNotification(names).join('\n'));
      expect(namesOutput).not.toContain('get_nearby');
      expect(namesOutput).not.toContain('claim_prize prize_id=');

      const ids = captureNotification({
        captor_username: 'Marlowe',
        former_owner_username: 'Corsair-7',
        ship_class: 'skiff',
        prize_poi_id: 'sol_cloudbank',
        prize_system_id: 'sol',
      });
      expect(formatNotificationPreview(ids).details[0]).toBe('sol_cloudbank (sol)');
    });

    test('prize_id plus system-only origin uses in Sol', () => {
      const notification = captureNotification({
        captor_username: 'Marlowe',
        former_owner_username: 'Corsair-7',
        ship_class: 'skiff',
        prize_id: 'prize-1',
        prize_system_id: 'sol',
        prize_system_name: 'Sol',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBe('prize prize-1 in Sol');
      expect(preview.details[1]).toBe('Use: claim_prize prize_id=prize-1');
      expect(tableMessage(notification)).toBe('Marlowe captured skiff from Corsair-7; prize prize-1 in Sol');
      expect(stripAnsi(formatNotification(notification).join('\n'))).not.toContain('get_nearby');
    });

    test('prize_id only has no location preposition', () => {
      const notification = captureNotification({
        captor_username: 'Marlowe',
        former_owner_username: 'Corsair-7',
        ship_class: 'skiff',
        prize_id: 'prize-1',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBe('prize prize-1');
      expect(preview.details[1]).toBe('Use: claim_prize prize_id=prize-1');
      expect(tableMessage(notification)).toBe('Marlowe captured skiff from Corsair-7; prize prize-1');
    });

    test('pirate kind with prize fields still recommends claim_prize', () => {
      const notification = captureNotification({
        captor_kind: 'pirate',
        captor_username: 'Corsair-7',
        former_owner_username: 'Marlowe',
        ship_class: 'skiff',
        prize_id: 'prize-1',
        prize_poi_id: 'sol_cloudbank',
        prize_poi_name: 'Cloudbank',
        prize_system_id: 'sol',
        prize_system_name: 'Sol',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Pirate Corsair-7 captured skiff from Marlowe');
      expect(preview.details[0]).toBe('prize prize-1 at Cloudbank (Sol)');
      expect(preview.details[1]).toBe('Use: claim_prize prize_id=prize-1');
      expect(tableMessage(notification)).toBe(
        'Pirate Corsair-7 captured skiff from Marlowe; prize prize-1 at Cloudbank (Sol)',
      );
      expect(stripAnsi(formatNotification(notification).join('\n'))).not.toContain('get_nearby');
    });

    test('npc kind with prize fields still recommends claim_prize', () => {
      const notification = captureNotification({
        captor_kind: 'npc',
        captor_username: 'Sentinel',
        former_owner_username: 'Marlowe',
        ship_class: 'barge',
        prize_id: 'prize-1',
        prize_poi_id: 'sol_cloudbank',
        prize_poi_name: 'Cloudbank',
        prize_system_id: 'sol',
        prize_system_name: 'Sol',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('NPC Sentinel captured barge from Marlowe');
      expect(preview.details[0]).toBe('prize prize-1 at Cloudbank (Sol)');
      expect(preview.details[1]).toBe('Use: claim_prize prize_id=prize-1');
      expect(tableMessage(notification)).toBe(
        'NPC Sentinel captured barge from Marlowe; prize prize-1 at Cloudbank (Sol)',
      );
      expect(stripAnsi(formatNotification(notification).join('\n'))).not.toContain('get_nearby');
    });

    test('whitespace prize_id is treated as absent', () => {
      const notification = captureNotification({
        captor_username: 'Marlowe',
        former_owner_username: 'Corsair-7',
        ship_class: 'skiff',
        prize_id: '   ',
        prize_poi_name: 'Cloudbank',
        prize_system_name: 'Sol',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBe('Cloudbank (Sol)');
      expect(preview.details).toHaveLength(1);
      expect(preview.details.join('\n')).not.toContain('claim_prize');
    });

    test('stall in_transit + no_fuel keeps site in the headline and folds Use: not the server message', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'in_transit',
        wait_reason: 'no_fuel',
        destination_base_id: 'earth_station',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize recovery stopped: fuel empty',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('PRIZE');
      expect(preview.severity).toBe('warning');
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) in transit (no_fuel) at sol_cloudbank (sol)');
      expect(preview.headline).toContain('prize-1');
      expect(preview.headline).toContain('Captured Lark');
      expect(preview.headline).toContain('in transit');
      expect(preview.headline).toContain('(no_fuel)');
      expect(preview.headline).toContain('sol_cloudbank (sol)');
      expect(preview.details[0]).toBe('Use: service_prize prize_id=prize-1');
      expect(preview.details[1]).toBe('Prize recovery stopped: fuel empty');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe(
        'Prize prize-1 (Captured Lark) in transit (no_fuel) at sol_cloudbank (sol); Use: service_prize prize_id=prize-1',
      );
      expect(fromPreview).toContain('sol_cloudbank (sol)');
      expect(fromPreview).toContain('Use: service_prize prize_id=prize-1');
      expect(fromPreview).not.toContain('Prize recovery stopped: fuel empty');
      expect(preview.details[0]?.length).toBeLessThanOrEqual(80);
    });

    test('in_transit with unknown wait_reason still prints the raw token', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'in_transit',
        wait_reason: 'dry',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize recovery stopped: fuel empty',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) in transit (dry) at sol_cloudbank (sol)');
      expect(preview.severity).toBe('warning');
      expect(preview.details[0]).toBe('Use: service_prize prize_id=prize-1');
    });

    test('in_transit with no wait is headline-only and does not fold the server message', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'in_transit',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Recovery underway on schedule',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) in transit at sol_cloudbank (sol)');
      expect(preview.headline).toContain('in transit');
      expect(preview.headline).toContain('sol_cloudbank (sol)');
      expect(preview.headline).not.toContain('(no_fuel)');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBe('info');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe(preview.headline);
      expect(fromPreview).not.toContain('Recovery underway on schedule');
    });

    test('delivered plus destination omits the server message from details and table Message', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'delivered',
        destination_base_id: 'earth_station',
        message: 'Prize delivered to storage',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) delivered to earth_station');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBe('success');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe(preview.headline);
      expect(fromPreview).not.toContain('Prize delivered to storage');
    });

    test('delivered leftover wait_reason is omitted', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'delivered',
        destination_base_id: 'earth_station',
        wait_reason: 'no_fuel',
        message: 'Prize delivered to storage',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).not.toContain('no_fuel');
      expect(preview.details).toEqual([]);
      expect(tableMessage(notification)).not.toContain('no_fuel');
    });

    test('destroyed leftover wait_reason is omitted while wreck still folds', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'destroyed',
        wait_reason: 'no_fuel',
        wreck_id: 'wreck-9',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize hull destroyed',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) destroyed');
      expect(preview.headline).not.toContain('(no_fuel)');
      expect(preview.details[0]).toBe('wreck wreck-9 at sol_cloudbank (sol)');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe('Prize prize-1 (Captured Lark) destroyed; wreck wreck-9 at sol_cloudbank (sol)');
      expect(fromPreview).not.toContain('(no_fuel)');
    });

    test('available points at claim_prize prize_id and never hints service_prize', () => {
      const notification = prizeNotification({
        prize_id: 'prize-2',
        ship_id: 'ship-claim-1',
        ship_class: 'skiff',
        ship_name: 'Open Prize',
        status: 'available',
        message: 'Prize is available to claim',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-2 (Open Prize) available');
      expect(preview.headline).not.toContain('(available)');
      expect(preview.severity).toBe('info');
      expect(preview.details[0]).toBe('Use: claim_prize prize_id=prize-2');
      expect(preview.details.join('\n')).not.toContain('service_prize');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe('Prize prize-2 (Open Prize) available; Use: claim_prize prize_id=prize-2');
      expect(fromPreview).not.toContain('service_prize');
      expect(fromPreview).not.toContain('Prize is available to claim');
    });

    test('available leftover wait_reason is omitted and still hints claim_prize', () => {
      const notification = prizeNotification({
        prize_id: 'prize-2',
        ship_id: 'ship-claim-1',
        ship_class: 'skiff',
        ship_name: 'Open Prize',
        status: 'available',
        wait_reason: 'no_fuel',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize is available to claim',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-2 (Open Prize) available');
      expect(preview.headline).not.toContain('(no_fuel)');
      expect(preview.headline).not.toContain('at sol_cloudbank');
      expect(preview.details[0]).toBe('Use: claim_prize prize_id=prize-2');
      expect(preview.details.join('\n')).not.toContain('service_prize');
      expect(tableMessage(notification)).not.toContain('no_fuel');
      expect(tableMessage(notification)).not.toContain('sol_cloudbank');
    });

    test('available without prize_id falls back to get_nearby then claim_prize', () => {
      const notification = prizeNotification({
        ship_id: 'ship-claim-1',
        ship_class: 'skiff',
        ship_name: 'Open Prize',
        status: 'available',
        message: 'Prize is available to claim',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize (Open Prize) available');
      expect(preview.details[0]).toBe('Use: get_nearby then claim_prize');
      expect(preview.details.join('\n')).not.toContain('service_prize');
      expect(tableMessage(notification)).toBe('Prize (Open Prize) available; Use: get_nearby then claim_prize');
    });

    test('claimed prints unparenthesized claimed and hints service_prize', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'claimed',
        message: 'Prize claimed intact',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) claimed');
      expect(preview.headline).not.toContain('(claimed)');
      expect(preview.severity).toBe('info');
      expect(preview.details[0]).toBe('Use: service_prize prize_id=prize-1');
      expect(tableMessage(notification)).toBe(
        'Prize prize-1 (Captured Lark) claimed; Use: service_prize prize_id=prize-1',
      );
      expect(tableMessage(notification)).not.toContain('Prize claimed intact');
    });

    test('claimed leftover wait_reason is omitted while service_prize still folds', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'claimed',
        wait_reason: 'no_fuel',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize claimed intact',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) claimed');
      expect(preview.headline).not.toContain('(claimed)');
      expect(preview.headline).not.toContain('(no_fuel)');
      expect(preview.headline).not.toContain('at sol_cloudbank');
      expect(preview.details[0]).toBe('Use: service_prize prize_id=prize-1');
      expect(tableMessage(notification)).not.toContain('no_fuel');
      expect(tableMessage(notification)).not.toContain('sol_cloudbank');
    });

    test('expired plus wreck folds the site and never hints service_prize', () => {
      const notification = prizeNotification({
        prize_id: 'prize-3',
        ship_id: 'ship-expired-1',
        ship_class: 'frigate',
        ship_name: 'Timed Out',
        status: 'expired',
        wreck_id: 'wreck-expired-1',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize claim window expired',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-3 (Timed Out) expired');
      expect(preview.headline).not.toContain('(expired)');
      expect(preview.severity).toBe('warning');
      expect(preview.details[0]).toBe('wreck wreck-expired-1 at sol_cloudbank (sol)');
      expect(preview.details.join('\n')).not.toContain('service_prize');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe('Prize prize-3 (Timed Out) expired; wreck wreck-expired-1 at sol_cloudbank (sol)');
      expect(fromPreview).not.toContain('service_prize');
      expect(fromPreview).not.toContain('Prize claim window expired');
    });

    test('expired leftover wait_reason is omitted while wreck still folds', () => {
      const notification = prizeNotification({
        prize_id: 'prize-3',
        ship_id: 'ship-expired-1',
        ship_class: 'frigate',
        ship_name: 'Timed Out',
        status: 'expired',
        wait_reason: 'no_fuel',
        wreck_id: 'wreck-expired-1',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize claim window expired',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-3 (Timed Out) expired');
      expect(preview.headline).not.toContain('(no_fuel)');
      expect(preview.details[0]).toBe('wreck wreck-expired-1 at sol_cloudbank (sol)');
      expect(preview.details.join('\n')).not.toContain('service_prize');
      expect(tableMessage(notification)).not.toContain('no_fuel');
    });

    test('recaptured is danger, omits leftover wait and location, and never hints service_prize', () => {
      const notification = prizeNotification({
        prize_id: 'prize-4',
        ship_id: 'ship-recap-1',
        ship_class: 'frigate',
        ship_name: 'Lost Lark',
        status: 'recaptured',
        wait_reason: 'no_fuel',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize was recaptured',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-4 (Lost Lark) recaptured');
      expect(preview.headline).not.toContain('(recaptured)');
      expect(preview.headline).not.toContain('(no_fuel)');
      expect(preview.headline).not.toContain('at sol_cloudbank');
      expect(preview.severity).toBe('danger');
      expect(preview.details).toEqual([]);
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe('Prize prize-4 (Lost Lark) recaptured');
      expect(fromPreview).not.toContain('service_prize');
      expect(fromPreview).not.toContain('sol_cloudbank');
      expect(fromPreview).not.toContain('Prize was recaptured');
    });

    test('destroyed plus wreck folds the site and never prints wreck undefined', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'destroyed',
        wreck_id: 'wreck-9',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize hull destroyed',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('PRIZE');
      expect(preview.severity).toBe('danger');
      expect(preview.details[0]).toBe('wreck wreck-9 at sol_cloudbank (sol)');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe('Prize prize-1 (Captured Lark) destroyed; wreck wreck-9 at sol_cloudbank (sol)');
      expect(fromPreview).not.toContain('wreck undefined');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}\n${fromPreview}`);
    });

    test('unknown status prints the raw token without a fabricated verb', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'warp_jammed',
        message: 'Cannot plot a recovery route',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) (warp_jammed)');
      expect(preview.headline).not.toContain('stalled');
      expect(preview.headline).not.toContain('waiting');
      expect(preview.details[0]).toBe('Use: service_prize prize_id=prize-1');
      expect(preview.severity).toBe('warning');
    });

    test('status without prize_id drops the id segment and has no Use:', () => {
      const notification = prizeNotification({
        ship_id: 'ship-recover-1',
        ship_class: 'frigate',
        status: 'in_transit',
        wait_reason: 'no_fuel',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize recovery stopped: fuel empty',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline.startsWith('Prize ')).toBe(true);
      expect(preview.headline.startsWith('Prize  ')).toBe(false);
      expect(preview.headline).toBe('Prize (frigate) in transit (no_fuel) at sol_cloudbank (sol)');
      expect(preview.details).toEqual([]);
      expect(tableMessage(notification)).not.toContain('Use:');
      expect(tableMessage(notification)).not.toContain('Prize recovery stopped: fuel empty');
    });

    test('nested personnel and ship junk never dumps JSON or complement fields', () => {
      const capture = captureNotification({
        captor_username: 'Marlowe',
        former_owner_username: 'Corsair-7',
        ship_class: 'skiff',
        personnel: { fit_crew: 4 },
        ship: { hull: 1 },
      });
      const prize = prizeNotification({
        ...prizeIdentity,
        status: 'in_transit',
        wait_reason: 'no_fuel',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize recovery stopped: fuel empty',
        personnel: { fit_crew: 4 },
        ship: { hull: 1 },
      });
      for (const notification of [capture, prize]) {
        const preview = formatNotificationPreview(notification);
        const output = `${preview.headline}\n${preview.details.join('\n')}\n${tableMessage(notification)}`;
        expectNoNestedJsonDump(output);
        expect(output).not.toContain('fit_crew');
        expect(output).not.toContain('"hull"');
        expect(formatNotificationMessage(notification)).toBe(tableMessage(notification));
      }
    });

    test('54-character prize_id drops Use: from the table cell but keeps the full site', () => {
      const prizeId = `p${'x'.repeat(53)}`;
      expect(prizeId.length).toBe(54);
      const useLine = `Use: service_prize prize_id=${prizeId}`;
      expect(useLine.length).toBeGreaterThan(80);

      const notification = prizeNotification({
        ...prizeIdentity,
        prize_id: prizeId,
        status: 'in_transit',
        wait_reason: 'no_fuel',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize recovery stopped: fuel empty',
      });
      const untruncated = formatNotificationPreview(notification, { maxLineLength: 1000 });
      expect(untruncated.headline.length).toBeLessThanOrEqual(120);
      expect(untruncated.details[0]).toBe(useLine);
      expect(untruncated.details[0]).not.toContain('…');

      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe(untruncated.headline);
      expect(fromPreview).toContain('sol_cloudbank (sol)');
      expect(fromPreview).not.toContain('s…');
      expect(fromPreview).not.toContain(useLine);
    });

    test('empty prize_update bag uses fixed Prize update headline', () => {
      const preview = formatNotificationPreview(prizeNotification({}));
      expect(preview.tag).toBe('PRIZE');
      expect(preview.headline).toBe('Prize update');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBe('neutral');
      expect(preview.headline).not.toBe('Prize ');
      expectNoDiagnosticTokens(preview.headline);
    });

    test('capture IDs without display-identity scalars do not synthesize Someone', () => {
      const notification = captureNotification({
        battle_id: 'battle-42',
        tick: 901800,
        boarding_operation_id: 'board-1',
        captor_id: 'player-1',
        former_owner_id: 'pirate-1',
        ship_id: 'ship-skiff-1',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Ship captured');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('Someone');
      expect(tableMessage(notification)).not.toContain('player-1');
    });

    test('prize_id without status uses updated and folds Use:', () => {
      const notification = prizeNotification({
        prize_id: 'prize-1',
        ship_id: 'ship-recover-1',
        message: 'Claimant still owns this hull',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 updated');
      expect(preview.details[0]).toBe('Use: service_prize prize_id=prize-1');
      expect(preview.severity).toBe('neutral');
      expect(tableMessage(notification)).toBe('Prize prize-1 updated; Use: service_prize prize_id=prize-1');
    });

    test('destroyed without wreck_id omits the server message', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'destroyed',
        message: 'Prize hull destroyed',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) destroyed');
      expect(preview.details).toEqual([]);
      expect(tableMessage(notification)).toBe(preview.headline);
      expect(tableMessage(notification)).not.toContain('Prize hull destroyed');
    });

    test('last-resort prize_update with message still omits the server sentence', () => {
      const notification = prizeNotification({
        ship_id: 'ship-recover-1',
        message: 'Prize recovery stopped: fuel empty',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize update');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBe('neutral');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe('Prize update');
      expect(fromPreview).not.toContain('Prize recovery stopped: fuel empty');
    });

    test('non-in_transit stall-like prints raw status, wait, and location and folds Use:', () => {
      const notification = prizeNotification({
        ...prizeIdentity,
        status: 'warp_jammed',
        wait_reason: 'dry',
        system_id: 'sol',
        poi_id: 'sol_cloudbank',
        message: 'Prize recovery stopped: fuel empty',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Prize prize-1 (Captured Lark) (warp_jammed) (dry) at sol_cloudbank (sol)');
      expect(preview.headline).not.toContain('stalled');
      expect(preview.headline).not.toContain('waiting');
      expect(preview.details[0]).toBe('Use: service_prize prize_id=prize-1');
      expect(preview.severity).toBe('warning');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe(
        'Prize prize-1 (Captured Lark) (warp_jammed) (dry) at sol_cloudbank (sol); Use: service_prize prize_id=prize-1',
      );
      expect(fromPreview).toContain('Use: service_prize prize_id=prize-1');
      expect(fromPreview).not.toContain('Prize recovery stopped: fuel empty');
    });

    test('wreck and location optional parts omit missing poi, system, and destination', () => {
      const wreckOnly = prizeNotification({
        ...prizeIdentity,
        status: 'destroyed',
        wreck_id: 'wreck-9',
        message: 'Prize hull destroyed',
      });
      expect(formatNotificationPreview(wreckOnly).details[0]).toBe('wreck wreck-9');
      expect(tableMessage(wreckOnly)).toBe('Prize prize-1 (Captured Lark) destroyed; wreck wreck-9');
      expect(tableMessage(wreckOnly)).not.toContain('wreck undefined');

      const wreckPoi = prizeNotification({
        ...prizeIdentity,
        status: 'destroyed',
        wreck_id: 'wreck-9',
        poi_id: 'sol_cloudbank',
        message: 'Prize hull destroyed',
      });
      expect(formatNotificationPreview(wreckPoi).details[0]).toBe('wreck wreck-9 at sol_cloudbank');
      expect(tableMessage(wreckPoi)).toBe('Prize prize-1 (Captured Lark) destroyed; wreck wreck-9 at sol_cloudbank');

      const wreckSystem = prizeNotification({
        ...prizeIdentity,
        status: 'destroyed',
        wreck_id: 'wreck-9',
        system_id: 'sol',
        message: 'Prize hull destroyed',
      });
      expect(formatNotificationPreview(wreckSystem).details[0]).toBe('wreck wreck-9 in sol');
      expect(tableMessage(wreckSystem)).toBe('Prize prize-1 (Captured Lark) destroyed; wreck wreck-9 in sol');

      const stallPoi = prizeNotification({
        ...prizeIdentity,
        status: 'in_transit',
        wait_reason: 'no_fuel',
        poi_id: 'sol_cloudbank',
        message: 'Prize recovery stopped: fuel empty',
      });
      expect(formatNotificationPreview(stallPoi).headline).toBe(
        'Prize prize-1 (Captured Lark) in transit (no_fuel) at sol_cloudbank',
      );

      const stallSystem = prizeNotification({
        ...prizeIdentity,
        status: 'in_transit',
        wait_reason: 'no_fuel',
        system_id: 'sol',
        message: 'Prize recovery stopped: fuel empty',
      });
      expect(formatNotificationPreview(stallSystem).headline).toBe(
        'Prize prize-1 (Captured Lark) in transit (no_fuel) at sol',
      );

      const deliveredNoDest = prizeNotification({
        ...prizeIdentity,
        status: 'delivered',
        message: 'Prize delivered to storage',
      });
      const deliveredPreview = formatNotificationPreview(deliveredNoDest);
      expect(deliveredPreview.headline).toBe('Prize prize-1 (Captured Lark) delivered');
      expect(deliveredPreview.headline).not.toContain('to ');
      expect(deliveredPreview.details).toEqual([]);
      expect(tableMessage(deliveredNoDest)).toBe(deliveredPreview.headline);
    });
  });

  describe('Policy 5 pure preview ladder (formatNotificationPreview)', () => {
    test('chat-like sender+content without dedicated PREVIEW_HANDLER keeps sender prefix', () => {
      // No PREVIEW_HANDLERS entry for this msg_type — must use Policy 5 sender+body rung.
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'future_chat_variant',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          channel: 'local',
          sender: 'Ibis',
          content: 'Clear skies over Sol today.',
        },
      });

      expect(preview.headline).toBe('Ibis: Clear skies over Sol today.');
      expect(preview.headline).not.toBe('Clear skies over Sol today.');
      expect(preview.tag).toBe('FUTURE_CHAT_VARIANT');
      expect(tableMessageFromPreview(preview)).toBe('Ibis: Clear skies over Sol today.');
    });

    test('unknown type with scalar system+tick includes both; never nested JSON', () => {
      const preview = formatNotificationPreview({
        type: 'oddity',
        msg_type: 'oddity',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: { system: 'Alfirk', tick: 1 },
      });

      expect(preview.headline).toContain('system=Alfirk');
      expect(preview.headline).toContain('tick=1');
      expectNoNestedJsonDump(preview.headline);
    });

    test('unknown type with bulky ship + scalar code omits nested ship JSON', () => {
      const preview = formatNotificationPreview({
        type: 'mystery',
        msg_type: 'mystery',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          code: 'strange',
          ship: {
            id: 'ship-1',
            name: 'Dust Devil',
            hull: 130,
            modules: [{ id: 'laser' }],
          },
          nearby_players: [{ username: 'Spy', id: 'p-9' }],
        },
      });

      expect(preview.headline).toContain('code=strange');
      expect(preview.headline).not.toContain('Dust Devil');
      expect(preview.headline).not.toContain('Spy');
      expectNoNestedJsonDump(preview.headline);
      expect(preview.omittedHint).toBeDefined();
      expect(preview.omittedHint).toMatch(/ship|nearby_players/);
    });

    test('sender+body beats bare MESSAGE_KEYS', () => {
      const preview = formatNotificationPreview({
        type: 'social',
        msg_type: 'untyped_social',
        data: {
          sender: 'Ibis',
          content: 'Clear skies over Sol today.',
          message: 'should-not-win-alone',
        },
      });
      expect(preview.headline).toBe('Ibis: Clear skies over Sol today.');
    });

    test('command+error beats bare MESSAGE_KEYS', () => {
      const preview = formatNotificationPreview({
        type: 'action',
        msg_type: 'untyped_error',
        data: { command: 'jump', message: 'drive offline', code: 'E_DRIVE' },
      });
      expect(preview.headline).toBe('jump: drive offline');
    });

    test('MESSAGE_KEYS beat scalar bag', () => {
      const preview = formatNotificationPreview({
        type: 'mystery',
        msg_type: 'mystery',
        data: { message: 'Something happened.', code: 'strange', tick: 9 },
      });
      expect(preview.headline).toBe('Something happened.');
      expect(preview.headline).not.toContain('code=');
    });

    test('verbose generic previews add bounded scalars and omitted-field metadata', () => {
      const notification = {
        type: 'mystery',
        msg_type: 'mystery',
        data: {
          message: 'Something happened.',
          code: 'strange',
          tick: 9,
          ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
        },
      };

      const standard = formatNotificationPreview(notification);
      expect(standard.details).toEqual([]);
      expect(standard.omittedHint).toBeUndefined();

      const verbose = formatNotificationPreview(notification, { verbose: true, maxDetails: 2 });
      expect(verbose.details).toEqual(['code=strange', 'tick=9']);
      expect(verbose.omittedHint).toBe('omitted: ship');
      expect(JSON.stringify(verbose)).not.toContain('Dust Devil');
      expect(JSON.stringify(verbose)).not.toMatch(/"hull"\s*:/);
    });

    test('verbose scalar details respect maxDetails and maxLineLength', () => {
      const preview = formatNotificationPreview(
        {
          type: 'mystery',
          msg_type: 'mystery',
          data: {
            message: 'Something happened.',
            code: 'a-very-long-code',
            tick: 9,
          },
        },
        { verbose: true, maxDetails: 1, maxLineLength: 12 },
      );

      expect(preview.details).toHaveLength(1);
      expect(preview.details[0]?.length).toBeLessThanOrEqual(12);
      expect(preview.details[0]?.endsWith('…')).toBe(true);
    });

    test('inline verbose output shows extras and a dim omission hint without expanding nested data', () => {
      const notification = {
        type: 'mystery',
        msg_type: 'mystery',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          message: 'Something happened.',
          code: 'strange',
          tick: 9,
          ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
        },
      };

      const standard = formatNotification(notification, { plain: true }).join('\n');
      expect(standard).not.toContain('code=strange');
      expect(standard).not.toContain('omitted: ship');

      const verbose = formatNotification(notification, { plain: true, verbose: true }).join('\n');
      expect(verbose).toContain('code=strange');
      expect(verbose).toContain('tick=9');
      expect(verbose).toContain('omitted: ship');
      expect(verbose).not.toContain('Dust Devil');
      expect(verbose).not.toMatch(/"hull"\s*:/);
    });

    test('last resort is short notification label, never JSON.stringify of data', () => {
      const preview = formatNotificationPreview({
        type: 'emptyish',
        msg_type: 'emptyish',
        data: {
          ship: { id: 'ship-1', hull: 100 },
          location: { nearby_players: [{ username: 'Spy' }] },
        },
      });
      expect(preview.headline).toBe('notification');
      expectNoNestedJsonDump(preview.headline);
      expect(JSON.stringify(preview)).not.toMatch(/"hull"\s*:/);
    });

    test('length caps truncate pathological strings', () => {
      const long = 'x'.repeat(500);
      const preview = formatNotificationPreview(
        {
          type: 'mystery',
          msg_type: 'mystery',
          data: { message: long },
        },
        { maxLineLength: 40 },
      );
      expect(preview.headline.length).toBeLessThanOrEqual(40);
      expect(preview.headline.endsWith('…')).toBe(true);
    });

    test('inline generic path never dumps nested ship/nearby JSON', () => {
      const output = stripAnsi(
        formatNotification({
          type: 'mystery',
          msg_type: 'mystery_bulk',
          timestamp: '2026-05-18T12:00:00.000Z',
          data: {
            code: 'strange',
            ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
            location: { nearby_players: [{ username: 'Spy' }] },
          },
        }).join('\n'),
      );

      expect(output).toContain('[MYSTERY_BULK]');
      expect(output).toContain('code=strange');
      expect(output).not.toContain('Dust Devil');
      expect(output).not.toContain('Spy');
      expectNoNestedJsonDump(output);
    });

    test('tableMessageFromPreview folds short first detail only', () => {
      expect(
        tableMessageFromPreview({
          tag: 'SUMMARY',
          headline: '18 results summarized',
          details: ['Latest: jumped → Alfirk'],
        }),
      ).toBe('18 results summarized; Latest: jumped → Alfirk');

      expect(
        tableMessageFromPreview({
          tag: 'SUMMARY',
          headline: '18 results summarized',
          details: [],
        }),
      ).toBe('18 results summarized');

      // Long first detail is not folded.
      const longDetail = 'y'.repeat(81);
      expect(
        tableMessageFromPreview({
          tag: 'SUMMARY',
          headline: 'headline',
          details: [longDetail],
        }),
      ).toBe('headline');
    });
  });

  describe('PR7b pure social domain previews', () => {
    const socialTypes = [
      'chat_message',
      'trade_offer_received',
      'trade_complete',
      'trade_declined',
      'trade_cancelled',
      'friend_request',
      'friend_request_accepted',
      'friend_removed',
      'friend_online',
      'friend_offline',
      'faction_invite',
      'faction_war_declared',
      'faction_treaty',
      'faction_peace_proposal',
      'faction_peace_accepted',
      'faction_alliance_proposal',
      'faction_alliance_formed',
      'faction_alliance_broken',
      'base_raid_update',
      'base_destroyed',
      'scan_result',
      'scan_detected',
    ] as const;

    test('social domain types are registered as pure PREVIEW_HANDLERS', () => {
      for (const msgType of socialTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
      }
    });

    test('chat_message pure preview keeps channel tag and sender:content', () => {
      const notification = {
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'local',
          sender: 'Ibis',
          content: 'Clear skies over Sol today.',
          tick: 9,
          ship: { id: 'ship-1', name: 'Dust Devil' },
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('CHAT:local');
      expect(preview.headline).toBe('Ibis: Clear skies over Sol today.');
      expect(preview.details).toEqual([]);
      // Table Message is headline only (K11) — Type stays raw chat_message elsewhere.
      expect(tableMessageFromPreview(preview)).toBe('Ibis: Clear skies over Sol today.');
      expect(formatNotificationMessage(notification)).toBe('Ibis: Clear skies over Sol today.');

      const verbose = formatNotificationPreview(notification, { verbose: true });
      expect(verbose.details).toContain('tick=9');
      expect(verbose.omittedHint).toBe('omitted: ship');
      expect(JSON.stringify(verbose)).not.toContain('Dust Devil');
    });

    test('chat_message preview adds a trimmed id on every channel and does not file a report', () => {
      for (const channel of ['local', 'system', 'faction', 'private', 'emergency', 'Emergency']) {
        const preview = formatNotificationPreview({
          type: 'chat',
          msg_type: 'chat_message',
          id: 'envelope-id',
          data: { channel, sender: 'Ibis', content: 'Hello', id: ' chat-9 ', sender_id: 'player-secret' },
        });
        expect(preview.tag).toBe(`CHAT:${channel}`);
        expect(preview.headline).toBe('Ibis: Hello');
        expect(preview.details).toEqual(['id=chat-9']);
        const text = `${preview.headline}\n${preview.details.join('\n')}`;
        expect(text).not.toContain('report_message');
        expect(text).not.toContain('report_post');
        expect(text).not.toContain('player-secret');
        expect(text).not.toContain('envelope-id');
      }
    });

    test('chat_message emergency preview keeps the mission_id detail beside id', () => {
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'emergency',
          sender: 'Phoenix',
          content: 'MAYDAY: need fuel.',
          distress_type: 'fuel',
          system: 'Sol',
          mission_id: 'abc',
          id: 'chat-9',
        },
      });
      expect(preview.tag).toBe('CHAT:emergency');
      expect(preview.headline).toBe('fuel in Sol · mission_id=abc — Phoenix: MAYDAY: need fuel.');
      expect(preview.details).toEqual(['id=chat-9', 'Use: mission accept id=abc']);
      expect(preview.details.join('\n')).not.toContain('report_message');
    });

    test('chat_message preview adds nothing when id is omitted, blank, or not a string', () => {
      for (const id of [undefined, '', '   ', 12, null] as const) {
        const data: Record<string, unknown> = {
          channel: 'faction',
          sender: 'Ibis',
          content: 'Hello',
          sender_id: 'player-secret',
        };
        if (id !== undefined) data.id = id;
        const preview = formatNotificationPreview({
          type: 'chat',
          msg_type: 'chat_message',
          id: 'envelope-id',
          data,
        });
        expect(preview.headline).toBe('Ibis: Hello');
        expect(preview.details).toEqual([]);
        const text = JSON.stringify(preview);
        expect(text).not.toContain('player-secret');
        expect(text).not.toContain('envelope-id');
        expect(text).not.toContain('report_message');
      }
    });

    test('chat_message emergency preview prints distress fields and accept_mission', () => {
      const notification = {
        type: 'chat',
        msg_type: 'chat_message',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          channel: 'emergency',
          sender: 'Phoenix',
          content:
            'MAYDAY: Phoenix is stranded at Sol Asteroid Belt in Sol with 0/120 fuel! Any pilots nearby, please help!',
          distress_type: 'fuel',
          mission_id: 'a3f9c21e8b04',
          system: 'Sol',
        },
      };
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('CHAT:emergency');
      expect(preview.headline.startsWith('fuel in Sol · mission_id=a3f9c21e8b04 — Phoenix:')).toBe(true);
      expect(preview.details).toEqual(['Use: mission accept id=a3f9c21e8b04']);
      const tableMessage = formatNotificationMessage(notification);
      expect(tableMessage).toContain('fuel in Sol');
      expect(tableMessage).toContain('mission_id=a3f9c21e8b04');
      expect(tableMessageFromPreview(preview)).toContain('fuel in Sol');
      expect(tableMessageFromPreview(preview)).toContain('mission_id=a3f9c21e8b04');
      const inline = stripAnsi(formatNotification(notification).join('\n'));
      expect(inline).toContain('[CHAT:emergency]');
      expect(inline).toContain('Use: mission accept id=a3f9c21e8b04');
    });

    test('chat_message emergency empty mission_id omits Use line', () => {
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'emergency',
          sender: 'Phoenix',
          content: 'MAYDAY: hull critical at Alfirk Gate.',
          distress_type: 'repair',
          mission_id: '',
          system: 'Alfirk',
        },
      });
      expect(preview.tag).toBe('CHAT:emergency');
      expect(preview.headline).toBe('repair in Alfirk — Phoenix: MAYDAY: hull critical at Alfirk Gate.');
      expect(preview.details).toEqual([]);
      const output = `${preview.headline}\n${preview.details.join('\n')}`;
      expect(output).not.toContain('accept_mission');
      expect(output).not.toContain('mission_id=');
    });

    test('chat_message emergency omitted optional fields stays sender:content', () => {
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'emergency',
          sender: 'Marlowe',
          content: 'MAYDAY: need fuel.',
        },
      });
      expect(preview.tag).toBe('CHAT:emergency');
      expect(preview.headline).toBe('Marlowe: MAYDAY: need fuel.');
      expect(preview.details).toEqual([]);
    });

    test('chat_message local with emergency-shaped extra fields stays ordinary', () => {
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'local',
          sender: 'Ibis',
          content: 'Clear skies over Sol today.',
          distress_type: 'fuel',
          mission_id: 'a3f9c21e8b04',
          system: 'Sol',
        },
      });
      expect(preview.tag).toBe('CHAT:local');
      expect(preview.headline).toBe('Ibis: Clear skies over Sol today.');
      expect(preview.details).toEqual([]);
      expect(`${preview.headline}\n${preview.details.join('\n')}`).not.toContain('accept_mission');
    });

    test('chat_message Emergency capitalization stays ordinary chat', () => {
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'Emergency',
          sender: 'Phoenix',
          content: 'MAYDAY: need fuel.',
          distress_type: 'fuel',
          mission_id: 'a3f9c21e8b04',
          system: 'Sol',
        },
      });
      expect(preview.tag).toBe('CHAT:Emergency');
      expect(preview.headline).toBe('Phoenix: MAYDAY: need fuel.');
      expect(preview.details).toEqual([]);
      expect(`${preview.headline}\n${preview.details.join('\n')}`).not.toContain('accept_mission');
    });

    test('chat_message emergency malformed scalars omit identity fragments', () => {
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'emergency',
          sender: 'Phoenix',
          content: 'MAYDAY: need fuel.',
          distress_type: null,
          mission_id: { bad: true },
          system: '   ',
        },
      });
      expect(preview.tag).toBe('CHAT:emergency');
      expect(preview.headline).toBe('Phoenix: MAYDAY: need fuel.');
      expect(preview.details).toEqual([]);
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      expectNoNestedJsonDump(JSON.stringify(preview));
      expect(`${preview.headline}\n${preview.details.join('\n')}`).not.toContain('Use:');
      expect(`${preview.headline}\n${preview.details.join('\n')}`).not.toContain('accept_mission');

      const numericId = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'emergency',
          sender: 'Phoenix',
          content: 'MAYDAY: need fuel.',
          mission_id: 12,
        },
      });
      expect(numericId.headline).toBe('Phoenix: MAYDAY: need fuel.');
      expect(numericId.details).toEqual([]);
      expectNoDiagnosticTokens(`${numericId.headline}\n${numericId.details.join('\n')}`);
    });

    test.each([
      {
        name: 'distress_type only',
        data: { distress_type: 'combat' },
        prefix: 'combat',
        useLine: undefined,
      },
      {
        name: 'system only',
        data: { system: 'Sol' },
        prefix: 'Sol',
        useLine: undefined,
      },
      {
        name: 'mission_id only',
        data: { mission_id: 'abc' },
        prefix: 'mission_id=abc',
        useLine: 'Use: mission accept id=abc',
      },
      {
        name: 'distress_type with empty system and mission_id',
        data: { distress_type: 'fuel', system: '', mission_id: '' },
        prefix: 'fuel',
        useLine: undefined,
      },
    ])('chat_message emergency partial identity: $name', ({ data, prefix, useLine }) => {
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: 'emergency',
          sender: 'Phoenix',
          content: 'MAYDAY: need fuel.',
          ...data,
        },
      });
      expect(preview.tag).toBe('CHAT:emergency');
      expect(preview.headline).toBe(`${prefix} — Phoenix: MAYDAY: need fuel.`);
      expect(preview.details).toEqual(useLine ? [useLine] : []);
    });

    test('chat_message emergency channel is trimmed for gate and tag', () => {
      const preview = formatNotificationPreview({
        type: 'chat',
        msg_type: 'chat_message',
        data: {
          channel: ' emergency',
          sender: 'Phoenix',
          content: 'MAYDAY: need fuel.',
          distress_type: 'fuel',
          mission_id: 'abc',
          system: 'Sol',
        },
      });
      expect(preview.tag).toBe('CHAT:emergency');
      expect(preview.headline).toBe('fuel in Sol · mission_id=abc — Phoenix: MAYDAY: need fuel.');
      expect(preview.details).toEqual(['Use: mission accept id=abc']);
    });

    test('trade_offer_received pure preview includes prompts and credits details', () => {
      const preview = formatNotificationPreview({
        type: 'trade',
        msg_type: 'trade_offer_received',
        data: {
          from_name: 'Dockmaster',
          trade_id: 'trade_1',
          offer_credits: 5,
          request_credits: 2,
        },
      });
      expect(preview.tag).toBe('TRADE');
      expect(preview.headline).toContain('Offer from Dockmaster');
      expect(preview.headline).toContain('trade_1');
      expect(preview.details.some((d) => d.includes('Offering: 5 credits'))).toBe(true);
      expect(preview.details.some((d) => d.includes('Requesting: 2 credits'))).toBe(true);
      expect(preview.details.some((d) => d.includes('trade accept trade_id=trade_1'))).toBe(true);
      expect(preview.details.join('\n')).not.toContain('Station:');
      expect(preview.details.join('\n')).not.toContain('Labor cost:');
    });

    test('trade_offer_received and trade_complete previews show station sale fields, including 0', () => {
      const offer = formatNotificationPreview({
        type: 'trade',
        msg_type: 'trade_offer_received',
        data: {
          from_name: 'NovaLeader',
          trade_id: 'trade_station',
          offer_credits: 0,
          request_credits: 5000000,
          station_id: ' faction_station_nova\nignored',
          seller_faction_id: 'faction_nova',
          buyer_faction_id: 'faction_orion',
          labor_cost: 0,
          transfer_tax: 3000000n,
        },
      });
      expect(offer.tag).toBe('TRADE');
      expect(offer.headline).toContain('Offer from NovaLeader');
      expect(offer.details).toEqual([
        `Requesting: 5000000 credits`,
        'Station: faction_station_nova; Seller faction: faction_nova; Buyer faction: faction_orion',
        `Labor cost: 0 credits; Transfer tax: ${(3000000n).toLocaleString()} credits`,
        'Use: trade accept trade_id=trade_station or trade decline trade_id=trade_station',
      ]);
      expect(offer.details.join('\n')).not.toContain('ignored');
      expect(offer.details.join('\n')).not.toContain('Offering:');

      const complete = formatNotificationPreview({
        type: 'trade',
        msg_type: 'trade_complete',
        data: {
          partner_name: 'NovaLeader',
          trade_id: 'trade_station',
          station_id: 'faction_station_nova',
          seller_faction_id: 'faction_nova',
          labor_cost: 0n,
          transfer_tax: null,
        },
      });
      expect(complete.headline).toBe('Trade completed with NovaLeader!');
      expect(complete.details).toEqual([
        'Station: faction_station_nova; Seller faction: faction_nova',
        'Labor cost: 0 credits',
      ]);

      const ordinary = formatNotificationPreview({
        type: 'trade',
        msg_type: 'trade_complete',
        data: { partner_name: 'Marlowe' },
      });
      expect(ordinary.headline).toBe('Trade completed with Marlowe!');
      expect(ordinary.details).toEqual([]);
    });

    test('trade_offer_received prints a note, toll, hold, and the ticks that were sent', () => {
      const toll = formatNotificationPreview({
        type: 'trade',
        msg_type: 'trade_offer_received',
        data: {
          from_name: 'Ada',
          trade_id: 'trade_toll',
          request_credits: 500,
          note: '  lane fee\nnow',
          offer_safe_passage: true,
          hold: true,
          expires_tick: 15,
          pass_until_ticks: 90,
        },
      });
      expect(toll.details).toEqual([
        'Requesting: 500 credits',
        'Note: lane fee now',
        'Toll',
        'Hold: true',
        `Expires tick: ${(15).toLocaleString()}; Pass until ticks: ${(90).toLocaleString()}`,
        'Use: trade accept trade_id=trade_toll or trade decline trade_id=trade_toll',
      ]);
      expect(toll.details.join('\n')).not.toContain('2160');
      expect(toll.details.join('\n')).not.toContain((2160).toLocaleString());

      const otherPass = formatNotificationPreview({
        type: 'trade',
        msg_type: 'trade_offer_received',
        data: {
          from_name: 'Ada',
          trade_id: 'trade_pass',
          offer_safe_passage: true,
          pass_until_ticks: 2160,
          expires_tick: 0,
        },
      });
      expect(otherPass.details).toContain('Toll');
      expect(otherPass.details).toContain(
        `Expires tick: ${(0).toLocaleString()}; Pass until ticks: ${(2160).toLocaleString()}`,
      );

      const ordinary = formatNotificationPreview({
        type: 'trade',
        msg_type: 'trade_offer_received',
        data: {
          from_name: 'Dockmaster',
          trade_id: 'trade_1',
          offer_credits: 5,
          request_credits: 2,
          note: '',
          offer_safe_passage: false,
          hold: false,
          expires_tick: 40,
        },
      });
      expect(ordinary.details).toEqual([
        'Offering: 5 credits',
        'Requesting: 2 credits',
        `Expires tick: ${(40).toLocaleString()}`,
        'Use: trade accept trade_id=trade_1 or trade decline trade_id=trade_1',
      ]);
      expect(ordinary.details.join('\n')).not.toContain('Note:');
      expect(ordinary.details.join('\n')).not.toContain('Toll');
      expect(ordinary.details.join('\n')).not.toContain('Hold:');
      expect(ordinary.details.join('\n')).not.toContain('Pass until ticks:');
    });

    test('trade_offer_received keeps only the Use line at maxDetails 1', () => {
      const preview = formatNotificationPreview(
        {
          type: 'trade',
          msg_type: 'trade_offer_received',
          data: {
            from_name: 'Ada',
            trade_id: 'trade_toll',
            offer_credits: 5,
            note: 'lane fee',
          },
        },
        { maxDetails: 1 },
      );
      expect(preview.details).toEqual(['Use: trade accept trade_id=trade_toll or trade decline trade_id=trade_toll']);
      expect(preview.details.join('\n')).not.toContain('Offering');
    });

    test('faction_invite pure preview includes decline prompt', () => {
      const preview = formatNotificationPreview({
        type: 'faction',
        msg_type: 'faction_invite',
        data: { faction_name: 'Wardens', faction_id: 'fac_1' },
      });
      expect(preview.tag).toBe('FACTION');
      expect(preview.headline).toContain('Wardens');
      expect(preview.details.join('\n')).toContain('faction join faction_id=fac_1');
      expect(preview.details.join('\n')).toContain('faction decline_invite faction_id=fac_1');
    });

    test('scan_result pure preview never dumps malformed revealed_info object', () => {
      const preview = formatNotificationPreview({
        type: 'scan',
        msg_type: 'scan_result',
        data: { success: true, username: 'Raider', revealed_info: { bad: true }, ship_class: 'fighter' },
      });
      expect(preview.tag).toBe('SCAN');
      expect(preview.headline).toContain('Scan of Raider revealed:');
      expect(preview.headline).not.toContain('[object Object]');
      expect(preview.details).toContain('Ship: fighter');
      expectNoNestedJsonDump(JSON.stringify(preview));
    });

    test('unsuccessful scan_result', () => {
      const preview = formatNotificationPreview({
        type: 'scan',
        msg_type: 'scan_result',
        data: { username: 'Raider', success: false },
      });
      expect(preview.headline).toBe('Scan of Raider failed - insufficient scan power');
    });

    test('scan hull, shield, and cloaked fields', () => {
      const preview = formatNotificationPreview({
        type: 'scan',
        msg_type: 'scan_result',
        data: { success: true, hull: 40, shield: 12, cloaked: true },
      });
      expect(preview.details).toContain('Hull: 40');
      expect(preview.details).toContain('Shield: 12');
      expect(preview.details).toContain('Cloaked: true');
    });

    test('scan_result prints hull 0, shield 0, and cloaked false', () => {
      const preview = formatNotificationPreview({
        type: 'scan',
        msg_type: 'scan_result',
        data: { success: true, hull: 0, shield: 0, cloaked: false },
      });
      expect(preview.details).toEqual(['Hull: 0', 'Shield: 0', 'Cloaked: false']);
    });

    test('inline pure registry: social types go through pure preview path', () => {
      const output = stripAnsi(
        formatNotification({
          type: 'chat',
          msg_type: 'chat_message',
          timestamp: '2026-05-18T12:00:00.000Z',
          data: { channel: 'faction', sender: 'Marlowe', content: 'Rally at Sol.' },
        }).join('\n'),
      );
      expect(output).toContain('[CHAT:faction]');
      expect(output).toContain('Marlowe: Rally at Sol.');
    });

    test('base_destroyed without a name or wreck id', () => {
      const preview = formatNotificationPreview({
        type: 'base',
        msg_type: 'base_destroyed',
        data: {},
      });
      expect(preview.headline).toBe('base has been destroyed!');
      expect(preview.details).toEqual([]);
    });

    test('base_destroyed prints wreck_id 0', () => {
      const preview = formatNotificationPreview({
        type: 'base',
        msg_type: 'base_destroyed',
        data: { wreck_id: 0 },
      });
      expect(preview.details).toEqual(['Wreck ID for looting: 0']);
    });

    test('base_raid_update pure preview is compact HP line', () => {
      const preview = formatNotificationPreview({
        type: 'base',
        msg_type: 'base_raid_update',
        data: { base_name: 'Outpost', current_health: 80, max_health: 100, damage_per_tick: 5 },
      });
      expect(preview.tag).toBe('RAID');
      expect(preview.headline).toBe('Outpost: 80/100 HP (-5/tick)');

      const huge = formatNotificationPreview({
        type: 'base',
        msg_type: 'base_raid_update',
        data: {
          base_name: 'Outpost',
          current_health: 9007199254740993n,
          max_health: 100,
          damage_per_tick: 9007199254740993n,
        },
      });
      expect(huge.headline).toBe('Outpost: 9007199254740993/100 HP (-9007199254740993/tick)');
      expect(huge.headline).not.toContain('9007199254740992');
      expect(huge.headline).not.toContain(': 0/');
    });
  });

  describe('0.573.2 diplomacy previews', () => {
    test('war OpenAPI names without message synthesize aggressor and defender', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: {
          aggressor_faction_id: 'fac_raiders',
          aggressor_faction_name: 'Raiders',
          defender_faction_id: 'fac_wardens',
          defender_faction_name: 'Wardens',
        },
      });
      expect(preview.tag).toBe('WAR');
      expect(preview.headline).toBe('Raiders declared war on Wardens!');
      expect(preview.headline).not.toContain('a faction');
      expect(preview.details).toEqual([]);
    });

    test('war message without reason omits the Reason line', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: {
          aggressor_faction_id: 'fac_raiders',
          aggressor_faction_name: 'Raiders',
          defender_faction_id: 'fac_wardens',
          defender_faction_name: 'Wardens',
          message: 'Raiders declared war on Wardens.',
        },
      });
      expect(preview.tag).toBe('WAR');
      expect(preview.headline).toBe('Raiders declared war on Wardens.');
      expect(preview.details.join('\n')).not.toContain('Reason:');
    });

    test('war synthesis does not append undocumented faction tags', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: {
          aggressor_faction_name: 'Raiders',
          defender_faction_name: 'Wardens',
          aggressor_faction_tag: 'RAID',
        },
      });
      expect(preview.headline).toBe('Raiders declared war on Wardens!');
      expect(preview.headline).not.toContain('[RAID]');
    });

    test('war empty bag uses last-resort headline and keeps the WAR tag', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: {},
      });
      expect(preview.tag).toBe('WAR');
      expect(preview.headline).toBe('A faction declared war');
      expect(preview.details).toEqual([]);
      expectNoDiagnosticTokens(preview.headline);
    });

    test('legacy attacker_name bag does not feed the war headline', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: { attacker_name: 'Raiders', reason: 'territory' },
      });
      expect(preview.tag).toBe('WAR');
      expect(preview.headline).toBe('A faction declared war');
      expect(preview.headline).not.toContain('Raiders');
      expect(preview.details).toEqual(['Reason: territory']);
    });

    test('peace proposal message without terms omits Terms and accept_peace', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_peace_proposal',
        data: {
          from_faction_id: 'fac_1',
          from_faction_name: 'Wardens',
          message: 'Wardens have proposed peace.',
        },
      });
      expect(preview.tag).toBe('PEACE');
      expect(preview.headline).toBe('Wardens have proposed peace.');
      expect(preview.details.join('\n')).not.toContain('Terms:');
      expect(preview.details.join('\n')).not.toContain('unconditional');
      expect(preview.details).toEqual([]);
      expect(preview.details.join('\n')).not.toContain('accept_peace');
    });

    test('peace proposal empty bag uses the last-resort headline and no accept_peace line', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_peace_proposal',
        data: {},
      });
      expect(preview.tag).toBe('PEACE');
      expect(preview.headline).toBe('Peace proposed');
      expect(preview.details).toEqual([]);
      expect(preview.details.join('\n')).not.toContain('accept_peace');
      expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
    });

    test('stale faction_peace_proposed type falls through to Policy 5', () => {
      expect(hasPreviewHandler('faction_peace_proposed')).toBe(false);
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_peace_proposed',
        data: { message: 'Wardens have proposed peace.', proposer_name: 'Wardens' },
      });
      expect(preview.tag).toBe('FACTION_PEACE_PROPOSED');
      expect(preview.headline).toBe('Wardens have proposed peace.');
      expect(preview.details).toEqual([]);
    });

    test('unknown future msg_type is not claimed typed and stays Policy 5', () => {
      expect(hasPreviewHandler('not_a_real_type_v0_599')).toBe(false);
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'not_a_real_type_v0_599',
        data: { message: 'Hello from a future gameserver.' },
      });
      expect(preview.tag).toBe('NOT_A_REAL_TYPE_V0_599');
      expect(preview.headline).toBe('Hello from a future gameserver.');
    });

    test('peace accepted empty bag uses last-resort headline', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_peace_accepted',
        data: {},
      });
      expect(preview.tag).toBe('PEACE');
      expect(preview.headline).toBe('Peace accepted');
      expectNoDiagnosticTokens(preview.headline);
    });

    test('alliance proposal without message synthesizes name and tag', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_alliance_proposal',
        data: {
          from_faction_id: 'fac_1',
          from_faction_name: 'Wardens',
          from_faction_tag: 'WRD',
        },
      });
      expect(preview.tag).toBe('FACTION');
      expect(preview.headline).toBe('Wardens [WRD] proposed an alliance');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('accept_ally');
    });

    test('alliance proposal with message does not force-append the faction tag', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_alliance_proposal',
        data: {
          from_faction_id: 'fac_1',
          from_faction_name: 'Wardens',
          from_faction_tag: 'WRD',
          message: 'Wardens have proposed an alliance.',
        },
      });
      expect(preview.headline).toBe('Wardens have proposed an alliance.');
      expect(preview.headline).not.toContain('[WRD]');
    });

    test('alliance formed and broken synthesize tagged names when message is absent', () => {
      const formed = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_alliance_formed',
        data: {
          with_faction_id: 'fac_1',
          with_faction_name: 'Wardens',
          with_faction_tag: 'WRD',
        },
      });
      expect(formed.tag).toBe('FACTION');
      expect(formed.headline).toBe('Alliance formed with Wardens [WRD]');

      const broken = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_alliance_broken',
        data: {
          by_faction_id: 'fac_1',
          by_faction_name: 'Wardens',
          by_faction_tag: 'WRD',
        },
      });
      expect(broken.tag).toBe('FACTION');
      expect(broken.headline).toBe('Wardens [WRD] broke the alliance');
    });

    test('alliance proposal no longer appends faction accept_ally', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_alliance_proposal',
        data: {
          from_faction_id: 'fac_1',
          from_faction_name: 'Wardens',
          from_faction_tag: 'WRD',
          message: 'Wardens have proposed an alliance.',
        },
      });
      expect(preview.details).toEqual([]);
      expect(tableMessageFromPreview(preview)).toBe(preview.headline);
      expect(preview.headline).not.toContain('accept_ally');
    });

    test('faction_treaty prints the message, sent details, credits, and a treaty view use line', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_treaty',
        data: {
          event: 'payment_missed',
          treaty_id: 'treaty_1',
          kind: 'treaty',
          name: 'Harbor Pact',
          status: 'active',
          message: 'Tribute missed.\nSecond line stays out of the headline.',
          credits: 0,
          declaration_type: '',
        },
      });
      expect(preview.tag).toBe('TREATY');
      expect(preview.headline).toBe('Tribute missed.');
      expect(preview.details).toEqual([
        'event: payment_missed',
        'kind: treaty',
        'status: active',
        'name: Harbor Pact',
        'credits: 0',
        'Use: faction treaty_view treaty_id=treaty_1',
      ]);
      expect(preview.headline).not.toContain('Second line');
      expect(preview.details.join('\n')).not.toContain('declaration_type');

      const emptyId = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_treaty',
        data: {
          event: 'joined_war',
          treaty_id: '',
          kind: 'treaty',
          name: '',
          status: 'active',
          message: 'Joined a private war.',
        },
      });
      expect(emptyId.headline).toBe('Joined a private war.');
      expect(emptyId.details).toEqual(['event: joined_war', 'kind: treaty', 'status: active']);
      expect(emptyId.details.join('\n')).not.toContain('treaty_id');
      expect(emptyId.details.join('\n')).not.toContain('Use:');
      expect(emptyId.details.join('\n')).not.toContain('name:');

      const zeroCredits = formatNotificationPreview({
        type: 'system',
        msg_type: 'faction_treaty',
        data: {
          event: 'payment_missed',
          treaty_id: '   ',
          kind: 'treaty',
          name: 'Harbor Pact',
          status: 'active',
          message: '',
          credits: 0n,
        },
      });
      expect(zeroCredits.headline).toBe('Treaty');
      expect(zeroCredits.details).toContain('credits: 0');
      expect(zeroCredits.details.join('\n')).not.toContain('Use:');

      for (const event of ['signed_by', 'treaty_invited', 'party_left', 'party_dropped', 'war_pact_conflict']) {
        const sent = formatNotificationPreview({
          type: 'system',
          msg_type: 'faction_treaty',
          data: {
            event,
            treaty_id: 'treaty_1',
            kind: 'treaty',
            name: 'Harbor Pact',
            status: 'proposed',
            message: 'Treaty notice.',
          },
        });
        expect(sent.headline).toBe('Treaty notice.');
        expect(sent.details[0]).toBe(`event: ${event}`);
        expect(sent.headline).not.toContain('one party signed');
        expect(sent.headline).not.toContain('invited to join');
        expect(sent.headline).not.toContain('removed your faction');
        expect(sent.headline).not.toContain('fights for neither');
        expect(sent.details.join('\n')).not.toContain('one party signed');
        expect(sent.details.join('\n')).not.toContain('invited to join');
        expect(sent.details.join('\n')).not.toContain('removed your faction');
        expect(sent.details.join('\n')).not.toContain('fights for neither');
      }
    });
  });

  describe('0.778.0 war name previews', () => {
    test('faction_war_declared prints war_name and declared_back without rewriting the headline', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: {
          aggressor_faction_id: 'fac_raiders',
          aggressor_faction_name: 'Raiders',
          defender_faction_id: 'fac_wardens',
          defender_faction_name: 'Wardens',
          message: 'Raiders declared war on Wardens.\nSecond line stays out of the headline.',
          reason: 'territory',
          war_name: 'Rim War',
          declared_back: false,
        },
      });
      expect(preview.tag).toBe('WAR');
      expect(preview.headline).toBe('Raiders declared war on Wardens.');
      expect(preview.details).toEqual(['war_name: Rim War', 'declared_back: no', 'Reason: territory']);
      expect(preview.headline).not.toContain('Second line');
      expect(preview.headline).not.toContain('second war');
      expect(preview.details.join('\n')).not.toContain('second war');

      const back = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: {
          aggressor_faction_name: 'Wardens',
          defender_faction_name: 'Raiders',
          message: 'Wardens declared war back.',
          war_name: '  Home War  ',
          declared_back: true,
        },
      });
      expect(back.headline).toBe('Wardens declared war back.');
      expect(back.details).toEqual(['war_name:   Home War  ', 'declared_back: yes']);
      expect(back.headline).not.toContain('Home War');
      expect(back.headline).not.toContain('no second war');

      const synthesized = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: {
          aggressor_faction_name: 'Raiders',
          defender_faction_name: 'Wardens',
          war_name: 'Rim War',
          declared_back: true,
        },
      });
      expect(synthesized.headline).toBe('Raiders declared war on Wardens!');
      expect(synthesized.details).toEqual(['war_name: Rim War', 'declared_back: yes']);
      expect(synthesized.headline).not.toContain('second war');
    });

    test('faction_war_declared omits a blank war_name and a non-boolean declared_back', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'faction_war_declared',
        data: {
          aggressor_faction_name: 'Raiders',
          defender_faction_name: 'Wardens',
          message: 'Raiders declared war on Wardens.',
          war_name: '   ',
          reason: 'territory',
        },
      });
      expect(preview.headline).toBe('Raiders declared war on Wardens.');
      expect(preview.details).toEqual(['Reason: territory']);
      expect(preview.details.join('\n')).not.toContain('war_name');
      expect(preview.details.join('\n')).not.toContain('declared_back');

      for (const declaredBack of ['false', 'true', 0, 1, null, 'no'] as const) {
        const bad = formatNotificationPreview({
          type: 'combat',
          msg_type: 'faction_war_declared',
          data: {
            message: 'Raiders declared war on Wardens.',
            declared_back: declaredBack,
            war_name: 12,
          },
        });
        expect(bad.headline).toBe('Raiders declared war on Wardens.');
        expect(bad.details).toEqual([]);
        expect(bad.details.join('\n')).not.toContain('declared_back');
        expect(bad.details.join('\n')).not.toContain('war_name');
        expect(bad.headline).not.toContain('second war');
      }
    });
  });

  describe('0.573.2 ops previews', () => {
    const opsTypes = ['server_restart_warning', 'drone_adrift'] as const;

    test('registers pure PREVIEW_HANDLERS for restart and drone adrift', () => {
      for (const msgType of opsTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(msgType);
      }
    });

    test('restart empty bag uses last-resort headline and warning severity', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'server_restart_warning',
        data: {},
      });
      expect(preview.tag).toBe('SYSTEM');
      expect(preview.headline).toBe('Server restart warning');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBe('warning');
      expectNoDiagnosticTokens(preview.headline);
    });

    test('restart without countdown uses message as headline and does not duplicate it', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'server_restart_warning',
        data: { message: 'The server will restart shortly.' },
      });
      expect(preview.tag).toBe('SYSTEM');
      expect(preview.headline).toBe('The server will restart shortly.');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBe('warning');
    });

    test('restart countdown omits empty target_version', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'server_restart_warning',
        data: {
          seconds_until_restart: 60,
          target_version: '',
          message: 'Finish or park in-flight actions.',
        },
      });
      expect(preview.headline).toBe('Server restart in 60s');
      expect(preview.headline).not.toContain('()');
      expect(preview.details).toEqual(['Finish or park in-flight actions.']);
    });

    test('restart countdown prints seconds_until_restart 0', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'server_restart_warning',
        data: { seconds_until_restart: 0 },
      });
      expect(preview.headline).toBe('Server restart in 0s');
    });

    test('tableMessageFromPreview keeps countdown when the server message is longer than 80 characters', () => {
      const message =
        'Server restart in 60 seconds. Finish or park in-flight actions now so you are not mid-jump when the world closes.';
      expect(message.length).toBeGreaterThan(80);
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'server_restart_warning',
        data: { seconds_until_restart: 60, message },
      });
      expect(preview.headline.startsWith('Server restart in 60s')).toBe(true);
      expect(preview.details[0]).toBe(message);
      const tableMessage = tableMessageFromPreview(preview);
      expect(tableMessage).toBe(preview.headline);
      expect(tableMessage).toContain('60s');
    });

    test('drone empty bag uses last-resort headline without (ID: )', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'drone_adrift',
        data: {},
      });
      expect(preview.tag).toBe('DRONE');
      expect(preview.headline).toBe('A drone is adrift');
      expect(preview.headline).not.toContain('(ID:');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBe('warning');
      expectNoDiagnosticTokens(preview.headline);
    });

    test('drone_id-only bag uses location fallbacks and still appends (ID: )', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'drone_adrift',
        data: { drone_id: 'drone_1' },
      });
      expect(preview.headline).toBe('Your drone drone is adrift at unknown POI in unknown system (ID: drone_1)');
      expect(preview.details).toEqual(['Use: drone get drone_id=drone_1', 'Use: drone recall drone_id=drone_1']);
    });

    test('drone location sentence omits (ID: ) when drone_id is missing', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'drone_adrift',
        data: { drone_type: 'survey', poi_id: 'earth', system_id: 'sol' },
      });
      expect(preview.tag).toBe('DRONE');
      expect(preview.headline).toBe('Your survey drone is adrift at earth in sol');
      expect(preview.headline).not.toContain('(ID:');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBe('warning');
    });

    test('drone recovery hints list drone get first and drone recall second', () => {
      const preview = formatNotificationPreview({
        type: 'system',
        msg_type: 'drone_adrift',
        data: {
          drone_id: 'drone_1',
          owner_id: 'player_1',
          drone_type: 'survey',
          system_id: 'sol',
          poi_id: 'earth',
        },
      });
      expect(preview.headline).toBe('Your survey drone is adrift at earth in sol (ID: drone_1)');
      expect(preview.headline).not.toContain('player_1');
      expect(preview.details).toEqual(['Use: drone get drone_id=drone_1', 'Use: drone recall drone_id=drone_1']);
      expect(preview.severity).toBe('warning');
      const tableMessage = tableMessageFromPreview(preview);
      expect(tableMessage).toContain('drone get drone_id=drone_1');
      expect(tableMessage).not.toContain('drone recall');
    });
  });

  describe('0.578.1 pirate_radio preview', () => {
    const tacticalData = {
      pirate_name: 'Admiral Kael',
      source_system: 'sol',
      source_poi: 'sol_belt',
      faction_name: 'Corsair',
      event_key: 'raid_commit',
      message: 'Cut the hauler out.',
      category: 'tactical',
      editorial_class: 'tactical',
      speaker_category: 'actor',
      reason_code: 'premium_cargo',
    } as const;

    const leaderData = {
      pirate_name: 'Admiral Kael',
      source_system: 'sol',
      source_poi: 'sol_belt',
      faction_key: 'corsair',
      faction_name: 'Corsair',
      primary_color: '#c45a2a',
      secondary_color: '#1a1a1a',
      flagship_ship_class: 'raider_frigate',
      event_key: 'board_commit',
      message: 'Take the prize intact.',
      category: 'strategic',
      editorial_class: 'strategic',
      discord_policy: 'batched',
      speaker_category: 'operation_leader',
      speaker_id: 'pirate-kael-1',
      actor_id: 'pirate-reaver-7',
      actor_name: 'Reaver-7',
      operation_id: 'op-board-1',
      battle_id: 'battle-99',
      reason_code: 'premium_cargo',
    } as const;

    function radioNotification(data: Record<string, unknown>) {
      return {
        type: 'system',
        msg_type: 'pirate_radio',
        timestamp: '2026-05-23T19:20:00.000Z',
        data,
      };
    }

    function tableMessage(notification: Record<string, unknown>): string {
      return tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
    }

    function previewText(preview: { tag: string; headline: string; details: string[] }): string {
      return [preview.tag, preview.headline, ...preview.details].join('\n');
    }

    test('registers handler', () => {
      expect(hasPreviewHandler('pirate_radio')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('pirate_radio');
    });

    test('full tactical names speaker, event, quote, crew, class, reason', () => {
      const notification = radioNotification({ ...tacticalData });
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('PIRATE RADIO');
      expect(preview.severity).toBeUndefined();
      expect(preview.headline).toBe('Admiral Kael (raid_commit) — "Cut the hauler out."');
      expect(preview.details[0]).toBe('Crew: Corsair (actor) at sol_belt (sol)');
      expect(preview.details[1]).toBe('Class: tactical  reason=premium_cargo');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toContain('Crew: Corsair (actor) at sol_belt (sol)');
      expect(fromPreview).not.toContain('Class:');
      expect(formatNotificationMessage(notification)).not.toBe('PIRATE RADIO');
      const inline = stripAnsi(formatNotification(notification).join('\n'));
      expect(inline).toContain('[PIRATE RADIO]');
      expect(inline).not.toContain('[PIRATE_RADIO]');
      expect(inline).toContain('Admiral Kael (raid_commit) — "Cut the hauler out."');
      expectNoDiagnosticTokens(previewText(preview));
      expectNoNestedJsonDump(previewText(preview));
    });

    test('empty bag last-resort', () => {
      const notification = radioNotification({});
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('PIRATE RADIO');
      expect(preview.headline).toBe('Pirate radio');
      expect(preview.headline).not.toContain('Someone');
      expect(preview.headline).not.toContain('()');
      expect(preview.headline).not.toContain('—');
      expect(preview.details).toEqual([]);
      expect(preview.severity).toBeUndefined();
      expect(tableMessage(notification)).toBe('Pirate radio');
      expectNoDiagnosticTokens(preview.headline);
      expectNoNestedJsonDump(preview.headline);
    });

    test('empty source_poi is omitted from Crew', () => {
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        faction_name: 'Corsair',
        speaker_category: 'actor',
        source_poi: '',
        source_system: 'sol',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toContain('at sol');
      expect(preview.details[0]).not.toContain('()');
      expect(tableMessage(notification)).toContain('at sol');
      expect(tableMessage(notification)).not.toContain('()');
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('unknown reason_code prints as-is and stays off table Message when Crew exists', () => {
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        faction_name: 'Corsair',
        speaker_category: 'actor',
        source_system: 'sol',
        source_poi: 'sol_belt',
        editorial_class: 'tactical',
        reason_code: 'dry',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[1]).toContain('reason=dry');
      expect(preview.details[1]).toContain('Class:');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).not.toContain('reason=dry');
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('class without Crew folds into table Message', () => {
      const notification = radioNotification({
        editorial_class: 'tactical',
        reason_code: 'dry',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toBe('Class: tactical  reason=dry');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview.startsWith('Pirate radio; Class:')).toBe(true);
      expect(fromPreview).toContain('Class: tactical  reason=dry');
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('unknown speaker_category prints as-is', () => {
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        faction_name: 'Corsair',
        speaker_category: 'herald',
        source_system: 'sol',
        source_poi: 'sol_belt',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toContain('(herald)');
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('prefers editorial_class over category', () => {
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        faction_name: 'Corsair',
        editorial_class: 'strategic',
        category: 'tactical',
      });
      const preview = formatNotificationPreview(notification);
      const classLines = preview.details.filter((line) => line.includes('Class:'));
      expect(classLines).toHaveLength(1);
      expect(classLines[0]).toContain('Class: strategic');
      expect(classLines[0]).not.toContain('tactical');
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('category fallback when editorial_class is omitted', () => {
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        faction_name: 'Corsair',
        category: 'tactical',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details.some((line) => line.includes('Class: tactical'))).toBe(true);
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('actor_name equal to pirate_name omits via', () => {
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        actor_name: 'Admiral Kael',
        faction_name: 'Corsair',
        speaker_category: 'actor',
        source_system: 'sol',
        source_poi: 'sol_belt',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).not.toContain('via');
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('actor_name differs joins via on Crew', () => {
      const notification = radioNotification({ ...leaderData });
      const preview = formatNotificationPreview(notification);
      expect(preview.details[0]).toContain('via Reaver-7');
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toContain('Admiral Kael');
      expect(fromPreview).toContain('board_commit');
      expect(fromPreview).toContain('via Reaver-7');
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('already-quoted message is not double-quoted', () => {
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        message: '"Hold the gate."',
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toContain('"Hold the gate."');
      expect(preview.headline).not.toContain('""Hold');
      expect((preview.headline.match(/"Hold the gate\."/g) ?? []).length).toBe(1);
      expectNoDiagnosticTokens(preview.headline);
    });

    test('long message truncation keeps speaker and event on the headline', () => {
      const message =
        'Cut the hauler out of the belt and hold the prize until the stronghold can take the hull without scattering cargo across the rocks.';
      expect(message.length).toBeGreaterThan(120);
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        event_key: 'raid_commit',
        message,
        faction_name: 'Corsair',
        speaker_category: 'actor',
        source_system: 'sol',
        source_poi: 'sol_belt',
      });
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.headline.length).toBeLessThanOrEqual(120);
      expect(preview.headline.endsWith('…')).toBe(true);
      expect(preview.headline).toContain('Admiral Kael');
      expect(preview.headline).toContain('raid_commit');
      const folded = formatNotificationMessage(notification);
      expect(folded.startsWith('Admiral Kael')).toBe(true);
      expect(folded).toContain('raid_commit');
      expect(truncateCell(folded, 120).startsWith('Admiral Kael (raid_commit)')).toBe(true);
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('Crew line longer than 80 does not fold into table Message', () => {
      const faction_name = 'Corsair of the Outer Rim Freebooters Combined Fleet';
      const notification = radioNotification({
        pirate_name: 'Admiral Kael',
        event_key: 'raid_commit',
        message: 'Cut the hauler out.',
        faction_name,
        speaker_category: 'actor',
        source_system: 'sol',
        source_poi: 'sol_belt',
      });
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      const crewLine = preview.details[0] ?? '';
      expect(crewLine.startsWith('Crew:')).toBe(true);
      expect(crewLine.length).toBeGreaterThan(80);
      const fromPreview = tableMessage(notification);
      expect(fromPreview).toBe(formatNotificationMessage(notification));
      expect(fromPreview).toBe(preview.headline);
      expect(fromPreview).not.toContain('Crew:');
      expect(fromPreview).toContain('Admiral Kael');
      expect(fromPreview).toContain('raid_commit');
      expectNoDiagnosticTokens(previewText(preview));
    });

    test('omits discord, livery, and ids from the default preview', () => {
      const notification = radioNotification({ ...leaderData });
      const preview = formatNotificationPreview(notification);
      const joined = previewText(preview);
      expect(joined).not.toContain('discord_policy');
      expect(joined).not.toContain('#c45a2a');
      expect(joined).not.toContain('speaker_id');
      expect(joined).not.toContain('flagship_ship_class');
      expect(joined).not.toContain('faction_key');
      expect(joined).not.toContain('operation_id');
      expect(joined).not.toContain('battle_id');
      expect(joined).not.toContain('actor_id');
      expectNoDiagnosticTokens(joined);
      expectNoNestedJsonDump(joined);
    });
  });

  describe('PR7c remainder pure previews + pure registry', () => {
    const remainderTypes = [
      'mining_yield',
      'drone_update',
      'drone_destroyed',
      'skill_level_up',
      'skill_xp_gain',
      'pilotless_ship',
      'reconnected',
      'version_info',
      'queue_cleared',
      'action_error',
      'poi_arrival',
      'poi_departure',
    ] as const;

    test('registers pure PREVIEW_HANDLERS for every remainder type', () => {
      for (const msgType of remainderTypes) {
        expect(hasPreviewHandler(msgType)).toBe(true);
      }
    });

    test('NOTIFICATION_TYPES equals sorted PREVIEW_HANDLERS keys (pure registry)', () => {
      // knownCases coverage already asserts equality; double-check pure source of truth.
      expect(NOTIFICATION_TYPES).toEqual([...NOTIFICATION_TYPES].sort());
      for (const msgType of NOTIFICATION_TYPES) {
        expect(hasPreviewHandler(msgType)).toBe(true);
      }
      // Remainder types are included in the sole registry.
      for (const msgType of remainderTypes) {
        expect(NOTIFICATION_TYPES).toContain(msgType);
      }
    });

    test('mining_yield pure preview is compact yield line', () => {
      const preview = formatNotificationPreview({
        type: 'mining',
        msg_type: 'mining_yield',
        data: { quantity: 5, resource_id: 'ore_iron', remaining: 42 },
      });
      expect(preview.tag).toBe('MINED');
      expect(preview.headline).toBe('+5x ore_iron (42 remaining at POI)');
      expect(preview.details).toEqual([]);
    });

    test('mining_yield prints remaining 0', () => {
      const preview = formatNotificationPreview({
        type: 'mining',
        msg_type: 'mining_yield',
        data: { quantity: 5, resource_id: 'ore_iron', remaining: 0 },
      });
      expect(preview.headline).toBe('+5x ore_iron (0 remaining at POI)');
    });

    test('mining_yield prints quantity 0', () => {
      const preview = formatNotificationPreview({
        type: 'mining',
        msg_type: 'mining_yield',
        data: { quantity: 0, resource_id: 'ore_iron' },
      });
      expect(preview.headline).toBe('+0x ore_iron');
    });

    test('skill_level_up and skill_xp_gain pure previews', () => {
      const levelUp = formatNotificationPreview({
        msg_type: 'skill_level_up',
        data: { skill_id: 'mining', new_level: 3, xp_gained: 50 },
      });
      expect(levelUp.tag).toBe('LEVEL UP');
      expect(levelUp.headline).toContain('mining is now level 3');
      expect(levelUp.headline).toContain('+50 XP');

      const hugeXp = formatNotificationPreview({
        msg_type: 'skill_level_up',
        data: { skill_id: 'mining', new_level: 3, xp_gained: 9007199254740993n },
      });
      expect(hugeXp.headline).toContain('+9007199254740993 XP');
      expect(hugeXp.headline).not.toContain('+0 XP');
      expect(hugeXp.headline).not.toContain('9007199254740992');

      const xp = formatNotificationPreview({
        msg_type: 'skill_xp_gain',
        data: { skill_id: 'mining', xp_gained: 5, current_xp: 10, next_level_xp: 20 },
      });
      expect(xp.tag).toBe('XP');
      expect(xp.headline).toBe('+5 XP in mining (10/20)');
    });

    test('skill_level_up prints level 0', () => {
      const levelUp = formatNotificationPreview({
        msg_type: 'skill_level_up',
        data: { skill_id: 'mining', new_level: 0, xp_gained: 0 },
      });
      expect(levelUp.headline).toBe('mining is now level 0! (+0 XP)');
    });

    test('skill_xp_gain without current or next XP', () => {
      const xp = formatNotificationPreview({
        msg_type: 'skill_xp_gain',
        data: { skill_id: 'mining', xp_gained: 5 },
      });
      expect(xp.headline).toBe('+5 XP in mining (?/?)');
    });

    test('skill_xp_gain prints explicit 0 current and next XP', () => {
      const xp = formatNotificationPreview({
        msg_type: 'skill_xp_gain',
        data: { skill_id: 'mining', xp_gained: 5, current_xp: 0, next_level_xp: 0 },
      });
      expect(xp.headline).toBe('+5 XP in mining (0/0)');
    });

    test('skill_xp_gain uses xp when xp_gained is null', () => {
      const xp = formatNotificationPreview({
        msg_type: 'skill_xp_gain',
        data: { skill_id: 'mining', xp_gained: null, xp: 7 },
      });
      expect(xp.headline).toBe('+7 XP in mining (?/?)');
    });

    test('drone_update / drone_destroyed pure previews', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'drone_update',
          data: { drone_type: 'combat', damage: 6, target_id: 'pirate' },
        }).headline,
      ).toContain('combat drone dealt 6 damage to pirate');
      expect(
        formatNotificationPreview({
          msg_type: 'drone_destroyed',
          data: { drone_type: 'combat', drone_id: 'drone_1' },
        }).headline,
      ).toContain('combat drone was destroyed! (ID: drone_1)');
    });

    test('drone_update with damage omitted', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'drone_update',
          data: { drone_type: 'combat', target_id: 'pirate' },
        }).headline,
      ).toBe('Your combat drone dealt 0 damage to pirate');
    });

    test('pilotless_ship and reconnected use details for secondary lines', () => {
      const pilotless = formatNotificationPreview({
        msg_type: 'pilotless_ship',
        data: { player_username: 'Marlowe', ship_class: 'hauler', ticks_remaining: 3 },
      });
      expect(pilotless.tag).toBe('PILOTLESS');
      expect(pilotless.headline).toContain("Marlowe's hauler is now pilotless");
      expect(pilotless.details.some((d) => d.includes('Vulnerable for 3 ticks'))).toBe(true);

      const reconnected = formatNotificationPreview({
        msg_type: 'reconnected',
        data: { message: 'Back online', was_pilotless: true, ticks_remaining: 2 },
      });
      expect(reconnected.tag).toBe('RECONNECTED');
      expect(reconnected.headline).toBe('Back online');
      expect(reconnected.details.some((d) => d.includes('recovered with 2 ticks'))).toBe(true);
    });

    test('reconnected was_pilotless false omits the recovery detail', () => {
      const reconnected = formatNotificationPreview({
        msg_type: 'reconnected',
        data: { message: 'Back online', was_pilotless: false, ticks_remaining: 2 },
      });
      expect(reconnected.details).toEqual([]);
    });

    test('pilotless_ship prints unknown ship and explicit 0 ticks', () => {
      const pilotless = formatNotificationPreview({
        msg_type: 'pilotless_ship',
        data: { ticks_remaining: 0 },
      });
      expect(pilotless.headline).toBe("unknown's ship is now pilotless!");
      expect(pilotless.details).toEqual(['Vulnerable for 0 ticks - can be attacked without resistance']);
    });

    test('poi_arrival / poi_departure / queue / version / action_error pure previews', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'poi_arrival',
          data: { clan_tag: 'SOL', username: 'Marlowe', poi_name: 'Earth' },
        }).headline,
      ).toBe('[SOL] Marlowe has arrived at Earth');
      expect(
        formatNotificationPreview({
          msg_type: 'poi_departure',
          data: { clan_tag: 'SOL', username: 'Marlowe', poi_name: 'Earth' },
        }).headline,
      ).toBe('[SOL] Marlowe has departed from Earth');
      expect(
        formatNotificationPreview({
          msg_type: 'queue_cleared',
          data: { reason: 'manual' },
        }).headline,
      ).toBe('Action queue cleared: manual');
      expect(
        formatNotificationPreview({
          msg_type: 'version_info',
          data: { version: '2.0.0' },
        }).headline,
      ).toBe('Server version: 2.0.0');
      expect(
        formatNotificationPreview({
          msg_type: 'action_error',
          data: { command: 'travel', tick: 77, message: 'drive offline' },
        }).headline,
      ).toBe('travel failed (tick 77): drive offline');
    });

    test('poi_arrival drops a blank clan tag', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'poi_arrival',
          data: { clan_tag: '' },
        }).headline,
      ).toBe('Someone has arrived at this POI');
    });

    test('version_info prints version 0', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'version_info',
          data: { version: 0 },
        }).headline,
      ).toBe('Server version: 0');
    });

    test('version_info with omitted version', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'version_info',
          data: {},
        }).headline,
      ).toBe('Server version: unknown');
    });

    test('queue_cleared without a reason', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'queue_cleared',
          data: {},
        }).headline,
      ).toBe('Action queue cleared');
    });

    test('queue_cleared reason 0', () => {
      expect(
        formatNotificationPreview({
          msg_type: 'queue_cleared',
          data: { reason: 0 },
        }).headline,
      ).toBe('Action queue cleared: 0');
    });

    test('inline layout-only: remainder types render via pure preview (no writeLine registry)', () => {
      const output = stripAnsi(
        formatNotification({
          type: 'mining',
          msg_type: 'mining_yield',
          timestamp: '2026-05-18T12:00:00.000Z',
          data: { quantity: 5, resource_id: 'ore_iron', remaining: 42 },
        }).join('\n'),
      );
      expect(output).toContain('[MINED]');
      expect(output).toContain('+5x ore_iron');
      expect(output).toContain('42 remaining at POI');
      expectNoNestedJsonDump(output);
    });

    test('reconnected missing message has safe fallback (no undefined token)', () => {
      const preview = formatNotificationPreview({
        msg_type: 'reconnected',
        data: {},
      });
      expect(preview.tag).toBe('RECONNECTED');
      expect(preview.headline).toBe('Reconnected');
      expectNoDiagnosticTokens(preview.headline);
    });
  });

  describe('observation_update pure preview (v0.554 presence feed)', () => {
    const observationNotification = getNotificationsObservationFixture.notifications[0];
    if (!observationNotification) throw new Error('expected observation notification fixture');

    test('registers the typed handler and exported notification type', () => {
      expect(hasPreviewHandler('observation_update')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('observation_update');
    });

    test('summarizes all seven contact domains in stable order', () => {
      const preview = formatNotificationPreview(observationNotification);

      expect(preview.tag).toBe('OBSERVATION');
      expect(preview.headline).toBe(
        'Observation at sol_cloudbank in sol (tick 901500): 8 changed, 7 departed; unknown signature; active scan: true',
      );
      expect(preview.details).toEqual([
        'Nearby players — changed 1: Marlowe [player-marlowe]; departed 1: player-ibis',
        'Pirates — changed 2: Corsair [pirate-corsair-7] (Admiral Kael), Raider [pirate-raider-8] (Captain Voss); departed 1: pirate-raider-6',
        'Arena NPCs — changed 1: Ring Cleaver [arena-cleaver-1] hull 140/180 sh 40/60; departed 1: arena-cleaver-old',
        'Empire NPCs — changed 1: Solarian Patrol [npc-patrol-7]; departed 1: npc-freighter-2',
        'Creatures — changed 1: Pilot-Whale Pod [creature-pilot-whale-7] - brand smc, cloudbank-ranch; departed 1: creature-starfish-2',
        'Prizes — changed 1: Dust Devil [prize-dust-1] (available); departed 1: prize-old-1',
        'Cloaked contacts — changed 1: Wisp [player-cloaked-1]; departed 1: player-cloaked-old',
      ]);
      expect(JSON.stringify(preview)).not.toContain('System agents');
      expectNoDiagnosticTokens(JSON.stringify(preview));
      expectNoNestedJsonDump(JSON.stringify(preview));
    });

    test('limits each domain to three identities total and reports every count', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_belt',
          system_id: 'sol',
          tick: 42,
          unknown_signature: false,
          pirates_changed: [
            { pirate_id: 'p1', name: 'Corsair', faction_name: 'Crew X' },
            { pirate_id: 'p2', name: 'Raider' },
            { pirate_id: 'p3', name: 'Marauder' },
            { pirate_id: 'p4', name: 'Reaver' },
          ],
          pirates_departed: ['p5'],
        },
      });

      expect(preview.headline).toContain('4 changed, 1 departed');
      expect(preview.details).toEqual([
        'Pirates — changed 4: Corsair [p1] (Crew X), Raider [p2], Marauder [p3]; departed 1; +2 more',
      ]);
      expect(preview.details[0]).not.toContain('Reaver');
      expect(preview.details[0]).not.toContain('p5');
    });

    test('a creature change with no brand fields stays name and id', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_belt',
          system_id: 'sol',
          tick: 42,
          creatures_changed: [{ name: 'Pod 1', creature_id: 'creature-1' }],
        },
      });

      expect(preview.details).toEqual(['Creatures — changed 1: Pod 1 [creature-1]']);
      expect(preview.details[0]).not.toContain(' - brand');
    });

    test('a branded creature identity does not double the faction tag', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_belt',
          system_id: 'sol',
          tick: 42,
          creatures_changed: [
            {
              name: '[RNC] Belt-Grazer',
              creature_id: 'creature-ember-1',
              brand_faction: '[RNC] Ranchers Co-op',
              brand_ranch: 'cloudbank-ranch',
              branded: true,
            },
          ],
        },
      });

      const detail = preview.details.join('\n');
      expect(detail).toContain('[RNC] Belt-Grazer [creature-ember-1] - brand [RNC] Ranchers Co-op, cloudbank-ranch');
      expect(detail).not.toContain('[[RNC]');
      expect(detail).not.toContain('[RNC] [RNC]');
    });

    test('four creatures_changed records still name three identities and hide the fourth', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_belt',
          system_id: 'sol',
          tick: 42,
          creatures_changed: [
            { name: 'Pod 1', creature_id: 'creature-1', species: 'pilot_whale' },
            { name: 'Pod 2', creature_id: 'creature-2', species: 'pilot_whale' },
            { name: 'Pod 3', creature_id: 'creature-3', species: 'pilot_whale' },
            { name: 'Pod 4', creature_id: 'creature-4', species: 'pilot_whale' },
          ],
        },
      });

      const rendered = [preview.headline, ...preview.details].join('\n');
      expect(preview.details).toEqual([
        'Creatures — changed 4: Pod 1 [creature-1], Pod 2 [creature-2], Pod 3 [creature-3]; +1 more',
      ]);
      expect(rendered).toContain('[creature-1]');
      expect(rendered).toContain('[creature-3]');
      expect(rendered).toContain('+1 more');
      expect(rendered).not.toContain('creature-4');
      expect(rendered).not.toContain('Pod 4');
    });

    test('metadata-only flags append to the headline without detail lines', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 901501,
          unknown_signature: true,
          active_scan: true,
        },
      });

      expect(preview.headline).toBe(
        'Observation at sol_earth in sol (tick 901501): 0 changed, 0 departed; unknown signature; active scan: true',
      );
      expect(preview.details).toEqual([]);
    });

    test('prints active scan: false when the sweep is off', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 901501,
          active_scan: false,
        },
      });

      expect(preview.headline).toBe(
        'Observation at sol_earth in sol (tick 901501): 0 changed, 0 departed; active scan: false',
      );
      expect(preview.details).toEqual([]);
      expectNoDiagnosticTokens(JSON.stringify(preview));
      expectNoNestedJsonDump(JSON.stringify(preview));
    });

    test('prints unknown signature then active scan: false', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 901501,
          unknown_signature: true,
          active_scan: false,
        },
      });

      expect(preview.headline).toBe(
        'Observation at sol_earth in sol (tick 901501): 0 changed, 0 departed; unknown signature; active scan: false',
      );
      expect(preview.details).toEqual([]);
      expectNoDiagnosticTokens(JSON.stringify(preview));
      expectNoNestedJsonDump(JSON.stringify(preview));
    });

    test('omits suffix when active_scan is absent or malformed', () => {
      for (const active_scan of [undefined, 'false', 0, 1, null]) {
        const preview = formatNotificationPreview({
          msg_type: 'observation_update',
          data: {
            poi_id: 'sol_earth',
            system_id: 'sol',
            tick: 901501,
            ...(active_scan === undefined ? {} : { active_scan }),
          },
        });

        expect(preview.headline).toBe('Observation at sol_earth in sol (tick 901501): 0 changed, 0 departed');
        expect(preview.details).toEqual([]);
        expectNoDiagnosticTokens(JSON.stringify(preview));
        expectNoNestedJsonDump(JSON.stringify(preview));
      }
    });

    test('ignores malformed array members and never emits diagnostic tokens or nested data', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: { nested: true },
          system_id: 'undefined',
          tick: Number.NaN,
          unknown_signature: false,
          nearby_changed: [
            null,
            'not-a-record',
            { username: { nested: true }, player_id: Number.NaN },
            { username: 'undefined', ship: { id: 'hidden' } },
          ],
          nearby_departed: [null, { nested: true }, '', 'NaN', 'player-safe'],
          pirates_changed: { nested: true },
        },
      });
      const output = JSON.stringify(preview);

      expect(preview.headline).toBe('Observation at current POI in current system (tick ?): 2 changed, 1 departed');
      expect(preview.details).toEqual([
        'Nearby players — changed 2: nearby player, nearby player; departed 1: player-safe',
      ]);
      expect(output).not.toContain('hidden');
      expectNoDiagnosticTokens(output);
      expectNoNestedJsonDump(output);
    });

    test('arena knockout is a hull-0 change that folds into the table Message', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_arena',
          system_id: 'sol',
          tick: 901600,
          arena_npcs_changed: [
            {
              npc_id: 'arena-cleaver-1',
              name: 'Ring Cleaver',
              hull: 0,
              max_hull: 180,
              shield: 0,
              max_shield: 60,
            },
          ],
        },
      });

      expect(preview.headline).toContain('1 changed, 0 departed');
      expect(preview.details).toHaveLength(1);
      expect(preview.details[0]).toContain('Arena NPCs — changed 1:');
      expect(preview.details[0]).toContain('Ring Cleaver [arena-cleaver-1] hull 0/180 knocked out');
      expect(preview.details[0]).not.toContain(' sh');
      expect(preview.details[0]?.length).toBeLessThanOrEqual(80);
      const tableMessage = tableMessageFromPreview(preview);
      expect(tableMessage).toContain('hull 0');
      expect(tableMessage).toContain('knocked out');
      expectNoDiagnosticTokens(JSON.stringify(preview));
    });

    test('arena match end is a departure, not a hull-0 change', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_arena',
          system_id: 'sol',
          tick: 901601,
          arena_npcs_departed: ['arena-cleaver-1'],
        },
      });

      expect(preview.headline).toContain('0 changed, 1 departed');
      expect(preview.details).toEqual(['Arena NPCs — departed 1: arena-cleaver-1']);
      expect(preview.details[0]).not.toContain('knocked out');
    });

    test('arena flees token is independent of knockout', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_arena',
          system_id: 'sol',
          tick: 901602,
          arena_npcs_changed: [
            {
              npc_id: 'arena-runner-1',
              name: 'Ring Runner',
              hull: 180,
              max_hull: 180,
              shield: 60,
              max_shield: 60,
              flees: true,
            },
          ],
        },
      });

      expect(preview.details[0]).toContain('Ring Runner [arena-runner-1] hull 180/180 sh 60/60 flees');
      expect(preview.details[0]).not.toContain('knocked out');
    });

    test('arena NPC hull without max_hull', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_arena',
          system_id: 'sol',
          tick: 901603,
          arena_npcs_changed: [
            {
              npc_id: 'arena-runner-1',
              name: 'Ring Runner',
              hull: 40,
            },
          ],
        },
      });

      expect(preview.details[0]).toBe('Arena NPCs — changed 1: Ring Runner [arena-runner-1] hull 40');
    });

    test('limits arena identities to three and still reports every count', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_arena',
          system_id: 'sol',
          tick: 42,
          arena_npcs_changed: [
            { npc_id: 'a1', name: 'Cleaver' },
            { npc_id: 'a2', name: 'Master' },
            { npc_id: 'a3', name: 'Runner' },
            { npc_id: 'a4', name: 'Warden' },
          ],
          arena_npcs_departed: ['a5'],
        },
      });

      expect(preview.headline).toContain('4 changed, 1 departed');
      expect(preview.details).toEqual([
        'Arena NPCs — changed 4: Cleaver [a1], Master [a2], Runner [a3]; departed 1; +2 more',
      ]);
      expect(preview.details[0]).not.toContain('Warden');
      expect(preview.details[0]).not.toContain('a5');
    });

    test('prizes-only frames use ship_name then prize_id', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_cloudbank',
          system_id: 'sol',
          tick: 901603,
          prizes_changed: [{ prize_id: 'prize-dust-1', ship_name: 'Dust Devil', status: 'available' }],
          prizes_departed: ['prize-old-1'],
        },
      });

      expect(preview.headline).toContain('1 changed, 1 departed');
      expect(preview.details).toEqual([
        'Prizes — changed 1: Dust Devil [prize-dust-1] (available); departed 1: prize-old-1',
      ]);
    });

    test('prize identity prefers ship_name over name and falls back to name', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_cloudbank',
          system_id: 'sol',
          tick: 901606,
          prizes_changed: [
            { prize_id: 'prize-both-1', ship_name: 'Dust Devil', name: 'Should Lose', status: 'available' },
            { prize_id: 'prize-named-1', name: 'Named Prize', status: 'claimed' },
          ],
        },
      });

      expect(preview.details[0]).toContain('Dust Devil [prize-both-1] (available)');
      expect(preview.details[0]).toContain('Named Prize [prize-named-1] (claimed)');
      expect(preview.details[0]).not.toContain('Should Lose');
    });

    test('id-only arena rows use npc_id rather than cloaked target_id keys', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_arena',
          system_id: 'sol',
          tick: 901604,
          arena_npcs_changed: [
            { npc_id: 'arena-cleaver-1' },
            { name: 'Ring Cleaver', npc_id: 'arena-cleaver-1' },
            { npc_id: 'arena-ignored', target_id: 'cloaked-should-not-win', player_id: 'player-should-not-win' },
          ],
        },
      });

      expect(preview.details[0]).toContain('changed 3: arena-cleaver-1, Ring Cleaver [arena-cleaver-1], arena-ignored');
      expect(preview.details[0]).not.toContain('cloaked-should-not-win');
      expect(preview.details[0]).not.toContain('player-should-not-win');
    });

    test('living arena identities differ when only shield changes', () => {
      const living = (shield: number) =>
        formatNotificationPreview({
          msg_type: 'observation_update',
          data: {
            poi_id: 'sol_arena',
            system_id: 'sol',
            tick: 901605,
            arena_npcs_changed: [
              {
                npc_id: 'arena-cleaver-1',
                name: 'Ring Cleaver',
                hull: 180,
                max_hull: 180,
                shield,
                max_shield: 60,
              },
            ],
          },
        });

      const full = living(60);
      const damaged = living(40);
      expect(full.details[0]).toContain('hull 180/180 sh 60/60');
      expect(damaged.details[0]).toContain('hull 180/180 sh 40/60');
      expect(full.details[0]).not.toBe(damaged.details[0]);
    });

    test('ignores malformed arena and prize members without dumping nested data', () => {
      const objectChanged = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_arena',
          system_id: 'sol',
          tick: 1,
          arena_npcs_changed: { nested: true },
          prizes_changed: { nested: true },
        },
      });
      expect(objectChanged.headline).toContain('0 changed, 0 departed');
      expect(objectChanged.details).toEqual([]);
      expectNoDiagnosticTokens(JSON.stringify(objectChanged));
      expectNoNestedJsonDump(JSON.stringify(objectChanged));

      const badMembers = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_arena',
          system_id: 'sol',
          tick: 1,
          arena_npcs_changed: [{ hull: Number.NaN, name: { nested: true }, ship: { id: 'hidden' } }],
        },
      });
      expect(badMembers.headline).toContain('1 changed, 0 departed');
      expect(badMembers.details).toEqual(['Arena NPCs — changed 1: arena NPC']);
      expect(JSON.stringify(badMembers)).not.toContain('hidden');
      expectNoDiagnosticTokens(JSON.stringify(badMembers));
      expectNoNestedJsonDump(JSON.stringify(badMembers));
    });

    test('inline and notification-table layouts consume the same typed preview', () => {
      const inline = stripAnsi(formatNotification(observationNotification).join('\n'));
      expect(inline).toContain('[OBSERVATION]');
      expect(inline).toContain('Observation at sol_cloudbank in sol (tick 901500): 8 changed, 7 departed');
      expect(inline).toContain('Nearby players — changed 1');
      expect(inline).toContain('Arena NPCs — changed 1');
      expect(inline).toContain('Prizes — changed 1');
      expect(inline).toContain('Cloaked contacts — changed 1');
      expect(inline).not.toContain('System agents');

      const compactNotification = {
        type: 'observation',
        msg_type: 'observation_update',
        data: {
          poi_id: 'earth',
          system_id: 'sol',
          tick: 7,
          unknown_signature: false,
          nearby_changed: [{ username: 'Ada', player_id: 'p1' }],
        },
      };
      const tableMessage = formatNotificationMessage(compactNotification);
      expect(tableMessage).toBe(
        'Observation at earth in sol (tick 7): 1 changed, 0 departed; Nearby players — changed 1: Ada [p1]',
      );
      expectNoDiagnosticTokens(inline);
      expectNoNestedJsonDump(tableMessage);
    });

    test('prints ship counts on a count-only tick without counting them as changes', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 12,
          ship_counts: { sol_earth: 4, sol_belt: 1 },
        },
      });

      expect(preview.headline).toContain('0 changed, 0 departed');
      expect(preview.details).toEqual(['Ship counts: sol_belt=1, sol_earth=4']);
      expect(JSON.stringify(preview)).not.toContain('System agents');
    });

    test('prints Ship counts: (cleared) when the map is empty', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 12,
          ship_counts: {},
        },
      });

      expect(preview.headline).toContain('0 changed, 0 departed');
      expect(preview.details).toEqual(['Ship counts: (cleared)']);
    });

    test('omits ship counts when ship_counts is absent', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 12,
        },
      });

      expect(preview.details).toEqual([]);
      expect(JSON.stringify(preview)).not.toContain('Ship counts');
    });

    test('prints a zero ship count in the full map, not a diff', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 12,
          ship_counts: { sol_belt: 0, sol_earth: 3 },
        },
      });

      expect(preview.headline).toContain('0 changed, 0 departed');
      expect(preview.details).toEqual(['Ship counts: sol_belt=0, sol_earth=3']);
    });

    test('prints offline collapsed 0 when no domains changed', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 12,
          offline_collapsed: 0,
        },
      });

      expect(preview.headline).toContain('0 changed, 0 departed');
      expect(preview.details).toEqual(['offline collapsed 0']);
    });

    test('omits the offline line when offline_collapsed is absent', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 12,
        },
      });

      expect(preview.details).toEqual([]);
      expect(JSON.stringify(preview)).not.toContain('offline collapsed');
    });

    test('appends offline collapsed and ship counts after unchanged domain lines', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          ...observationNotification.data,
          offline_collapsed: 2,
          ship_counts: { sol_earth: 4, sol_belt: 1 },
        },
      });

      expect(preview.headline).toBe(
        'Observation at sol_cloudbank in sol (tick 901500): 8 changed, 7 departed; unknown signature; active scan: true',
      );
      expect(preview.details).toEqual([
        'Nearby players — changed 1: Marlowe [player-marlowe]; departed 1: player-ibis',
        'Pirates — changed 2: Corsair [pirate-corsair-7] (Admiral Kael), Raider [pirate-raider-8] (Captain Voss); departed 1: pirate-raider-6',
        'Arena NPCs — changed 1: Ring Cleaver [arena-cleaver-1] hull 140/180 sh 40/60; departed 1: arena-cleaver-old',
        'Empire NPCs — changed 1: Solarian Patrol [npc-patrol-7]; departed 1: npc-freighter-2',
        'Creatures — changed 1: Pilot-Whale Pod [creature-pilot-whale-7] - brand smc, cloudbank-ranch; departed 1: creature-starfish-2',
        'Prizes — changed 1: Dust Devil [prize-dust-1] (available); departed 1: prize-old-1',
        'Cloaked contacts — changed 1: Wisp [player-cloaked-1]; departed 1: player-cloaked-old',
        'offline collapsed 2',
        'Ship counts: sol_belt=1, sol_earth=4',
      ]);
      expect(JSON.stringify(preview)).not.toContain('System agents');
    });

    test('a repeater-only update is not zero changed or departed', () => {
      const changed = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_cloudbank',
          system_id: 'sol',
          tick: 901700,
          repeaters_changed: [
            {
              repeater_id: 'rep-sliver-1',
              name: 'Repeater Sliver',
              ship_class: 'sliver',
              hull: 0,
              max_hull: 40,
              shield: 0,
              max_shield: 12,
              in_battle: false,
              id: 'not-this',
            },
          ],
        },
      });
      expect(changed.headline).toContain('1 changed, 0 departed');
      expect(changed.details).toEqual(['Repeaters — changed 1: Repeater Sliver [rep-sliver-1]']);
      expect(changed.details[0]).not.toContain('not-this');
      expect(changed.details[0]).not.toContain('loot');

      const departed = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_cloudbank',
          system_id: 'sol',
          tick: 901701,
          repeaters_departed: ['rep-old-1'],
        },
      });
      expect(departed.headline).toContain('0 changed, 1 departed');
      expect(departed.details).toEqual(['Repeaters — departed 1: rep-old-1']);
    });

    test('omitted or empty repeater keys count as none', () => {
      const omitted = formatNotificationPreview({
        msg_type: 'observation_update',
        data: { poi_id: 'sol_earth', system_id: 'sol', tick: 1 },
      });
      expect(omitted.headline).toContain('0 changed, 0 departed');
      expect(omitted.details).toEqual([]);

      const empty = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 1,
          repeaters_changed: [],
          repeaters_departed: [],
        },
      });
      expect(empty.headline).toContain('0 changed, 0 departed');
      expect(empty.details).toEqual([]);

      const malformed = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 1,
          repeaters_changed: { nested: true },
          repeaters_departed: 'rep-old-1',
        },
      });
      expect(malformed.headline).toContain('0 changed, 0 departed');
      expect(malformed.details).toEqual([]);
      expectNoNestedJsonDump(JSON.stringify(malformed));
    });

    test('repeater lines sit with the other contact domains', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_belt',
          system_id: 'sol',
          tick: 42,
          pirates_changed: [{ pirate_id: 'p1', name: 'Corsair' }],
          prizes_changed: [{ prize_id: 'prize-1', ship_name: 'Dust', status: 'available' }],
          repeaters_changed: [{ repeater_id: 'rep-1', name: 'Repeater Spire' }],
        },
      });
      expect(preview.headline).toContain('3 changed, 0 departed');
      expect(preview.details).toEqual([
        'Pirates — changed 1: Corsair [p1]',
        'Prizes — changed 1: Dust [prize-1] (available)',
        'Repeaters — changed 1: Repeater Spire [rep-1]',
      ]);
    });

    test('ignores stale system_changed without headlining system agents', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 12,
          system_changed: [
            { username: 'Oriole', player_id: 'player-oriole' },
            { username: 'Wren', player_id: 'player-wren' },
          ],
          system_departed: ['player-ibis'],
        },
      });

      expect(preview.headline).toContain('0 changed, 0 departed');
      expect(preview.headline).not.toContain('2 changed');
      expect(preview.headline).not.toContain('1 departed');
      expect(preview.details).toEqual([]);
      expect(JSON.stringify(preview)).not.toContain('System agents');
      expect(JSON.stringify(preview)).not.toContain('Oriole');
    });

    test('truncates a long ship counts detail to maxLineLength', () => {
      const ship_counts: Record<string, number> = {};
      for (let i = 0; i < 40; i += 1) ship_counts[`poi_${String(i).padStart(2, '0')}`] = i;
      const preview = formatNotificationPreview(
        {
          msg_type: 'observation_update',
          data: { poi_id: 'sol_earth', system_id: 'sol', tick: 1, ship_counts },
        },
        { maxLineLength: 200 },
      );

      expect(preview.headline).toContain('0 changed, 0 departed');
      expect(preview.details).toHaveLength(1);
      const line = preview.details[0] ?? '';
      expect(line.length).toBe(200);
      expect(line.startsWith('Ship counts: poi_00=0')).toBe(true);
      expect(line.endsWith('…')).toBe(true);
    });

    test('resync true is the full watch and does not count arrays as changed or departed', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 77,
          resync: true,
          unknown_signature: true,
          active_scan: false,
          nearby_changed: [{ username: 'Marlowe', player_id: 'player-marlowe' }],
          nearby_departed: ['player-ibis'],
          pirates_changed: [{ pirate_id: 'pirate-1', name: 'Corsair' }],
          prizes_departed: ['prize-old-1'],
          offline_collapsed: 4,
          ship_counts: { sol_earth: 2 },
        },
      });
      const rendered = [preview.headline, ...preview.details].join('\n');

      expect(preview.headline).toBe('Observation at sol_earth in sol (tick 77): unknown signature; active scan: false');
      expect(preview.details).toEqual([
        'This update is the full watch because an earlier observation_update was dropped.',
        'players, prizes, pirates, empire NPCs, creatures, arena NPCs, Repeaters, offline_collapsed, ship_counts, and cloaked contacts.',
        'offline collapsed 4',
        'Ship counts: sol_earth=2',
      ]);
      expect(rendered).not.toContain('changed');
      expect(rendered).not.toContain('departed');
      expect(rendered).not.toContain('Marlowe');
      expect(rendered).not.toContain('player-ibis');
      expect(rendered).not.toContain('Corsair');
      expect(rendered).not.toContain('ended because you left');
      expectNoDiagnosticTokens(rendered);
    });

    test('ended true says the watch closed and does not treat contacts as departed', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_belt',
          system_id: 'sol',
          tick: 80,
          ended: true,
          nearby_changed: [{ username: 'Ada', player_id: 'p1' }],
          nearby_departed: ['p2'],
        },
      });

      expect(preview.headline).toBe('Observation at sol_belt in sol (tick 80): 1 changed, 1 departed');
      expect(preview.details).toEqual([
        'The watch at sol_belt ended because you left. Subscribe again.',
        'Nearby players — changed 1: Ada [p1]; departed 1: p2',
      ]);
      expect(preview.details.join('\n')).not.toContain('full watch');
      expect(preview.details.join('\n')).not.toContain('every contact');
    });

    test('ended true with no contact arrays stays at zero changed and zero departed', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_earth',
          system_id: 'sol',
          tick: 81,
          ended: true,
        },
      });

      expect(preview.headline).toBe('Observation at sol_earth in sol (tick 81): 0 changed, 0 departed');
      expect(preview.details).toEqual(['The watch at sol_earth ended because you left. Subscribe again.']);
    });

    test('resync and ended together print both sentences and no arrival counts', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_gate',
          system_id: 'sol',
          tick: 82,
          resync: true,
          ended: true,
          nearby_changed: [{ username: 'Ada', player_id: 'p1' }],
          nearby_departed: ['p2', 'p3'],
        },
      });
      const rendered = [preview.headline, ...preview.details].join('\n');

      expect(preview.headline).toBe('Observation at sol_gate in sol (tick 82)');
      expect(preview.details).toEqual([
        'This update is the full watch because an earlier observation_update was dropped.',
        'players, prizes, pirates, empire NPCs, creatures, arena NPCs, Repeaters, offline_collapsed, ship_counts, and cloaked contacts.',
        'The watch at sol_gate ended because you left. Subscribe again.',
      ]);
      expect(rendered).not.toContain('changed');
      expect(rendered).not.toContain('departed');
      expect(rendered).not.toContain('Ada');
    });

    test('omitted or non-true resync and ended flags print neither sentence', () => {
      for (const flags of [
        {},
        { resync: false, ended: false },
        { resync: 'true', ended: 1 },
        { resync: null, ended: null },
      ]) {
        const preview = formatNotificationPreview({
          msg_type: 'observation_update',
          data: {
            poi_id: 'sol_earth',
            system_id: 'sol',
            tick: 83,
            nearby_changed: [{ username: 'Ada', player_id: 'p1' }],
            ...flags,
          },
        });
        const rendered = [preview.headline, ...preview.details].join('\n');

        expect(preview.headline).toBe('Observation at sol_earth in sol (tick 83): 1 changed, 0 departed');
        expect(preview.details).toEqual(['Nearby players — changed 1: Ada [p1]']);
        expect(rendered).not.toContain('full watch');
        expect(rendered).not.toContain('ended because you left');
        expect(rendered).not.toContain('Subscribe again');
      }
    });

    test('a non-blank drone_id is printed on the headline as sent and does not drop other contacts', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_belt',
          system_id: 'sol',
          tick: 90,
          drone_id: ' scout-1 ',
          nearby_changed: [{ username: 'Ada', player_id: 'p1' }],
          pirates_changed: [{ pirate_id: 'pirate-1', name: 'Corsair' }],
          creatures_changed: [{ name: 'Pod 1', creature_id: 'creature-1' }],
        },
      });
      const rendered = [preview.headline, ...preview.details].join('\n');

      expect(preview.tag).toBe('OBSERVATION');
      expect(preview.headline).toBe(
        'Observation at sol_belt in sol (tick 90) for drone  scout-1 : 3 changed, 0 departed',
      );
      expect(preview.details).toEqual([
        'Nearby players — changed 1: Ada [p1]',
        'Pirates — changed 1: Corsair [pirate-1]',
        'Creatures — changed 1: Pod 1 [creature-1]',
      ]);
      expect(rendered).not.toContain('ship');
      expect(rendered).not.toContain('profile');
      expect(rendered).not.toContain('drone get');
      expect(rendered).not.toContain('drone recall');
      expect(rendered).not.toContain('subscribe_observation');
    });

    test('ended true with a non-blank drone_id says the drone watch ended and keeps sent contacts', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_belt',
          system_id: 'sol',
          tick: 91,
          drone_id: 'scout-1',
          ended: true,
          nearby_changed: [{ username: 'Ada', player_id: 'p1' }],
          nearby_departed: ['p2'],
          pirates_departed: ['pirate-old'],
        },
      });
      const rendered = [preview.headline, ...preview.details].join('\n');

      expect(preview.headline).toBe(
        'Observation at sol_belt in sol (tick 91) for drone scout-1: 1 changed, 2 departed',
      );
      expect(preview.details).toEqual([
        'The watch at sol_belt for drone scout-1 ended because the drone moved away, was recalled, or was lost.',
        'Nearby players — changed 1: Ada [p1]; departed 1: p2',
        'Pirates — departed 1: pirate-old',
      ]);
      expect(rendered).not.toContain('you left');
      expect(rendered).not.toContain('Subscribe again');
      expect(rendered).not.toContain('subscribe_observation');
      expect(rendered).not.toContain('drone get');
      expect(rendered).not.toContain('drone recall');
    });

    test('a blank, non-string, or omitted drone_id keeps the pilot ended sentence and the old headline', () => {
      const cases: Array<Record<string, unknown>> = [
        {},
        { drone_id: '' },
        { drone_id: '   ' },
        { drone_id: '\n' },
        { drone_id: 1 },
        { drone_id: true },
        { drone_id: null },
        { drone_id: { id: 'scout-1' } },
      ];
      for (const extra of cases) {
        const preview = formatNotificationPreview({
          msg_type: 'observation_update',
          data: {
            poi_id: 'sol_earth',
            system_id: 'sol',
            tick: 92,
            ended: true,
            ...extra,
          },
        });
        const rendered = [preview.headline, ...preview.details].join('\n');
        expect(preview.headline, JSON.stringify(extra)).toBe(
          'Observation at sol_earth in sol (tick 92): 0 changed, 0 departed',
        );
        expect(preview.details, JSON.stringify(extra)).toEqual([
          'The watch at sol_earth ended because you left. Subscribe again.',
        ]);
        expect(rendered, JSON.stringify(extra)).not.toContain('for drone');
        expect(rendered, JSON.stringify(extra)).not.toContain('moved away');
      }
    });

    test('resync with a drone_id still names that drone and does not count contact arrays', () => {
      const preview = formatNotificationPreview({
        msg_type: 'observation_update',
        data: {
          poi_id: 'sol_gate',
          system_id: 'sol',
          tick: 93,
          drone_id: 'scout-2',
          resync: true,
          ended: true,
          nearby_changed: [{ username: 'Ada', player_id: 'p1', ship_name: 'Quiet' }],
          pirates_changed: [{ pirate_id: 'pirate-1', name: 'Corsair' }],
        },
      });
      const rendered = [preview.headline, ...preview.details].join('\n');

      expect(preview.headline).toBe('Observation at sol_gate in sol (tick 93) for drone scout-2');
      expect(preview.details).toEqual([
        'This update is the full watch because an earlier observation_update was dropped.',
        'players, prizes, pirates, empire NPCs, creatures, arena NPCs, Repeaters, offline_collapsed, ship_counts, and cloaked contacts.',
        'The watch at sol_gate for drone scout-2 ended because the drone moved away, was recalled, or was lost.',
      ]);
      expect(rendered).not.toContain('changed');
      expect(rendered).not.toContain('departed');
      expect(rendered).not.toContain('Ada');
      expect(rendered).not.toContain('Corsair');
      expect(rendered).not.toContain('you left');
      expect(rendered).not.toContain('Subscribe again');
    });
  });

  describe('0.597.1 typed payload poll fixture', () => {
    const typedNotifications = getNotificationsTypedPayloadsFixture.notifications;

    test('every fixture msg_type hits its typed handler', () => {
      expect(getNotificationsTypedPayloadsFixture.count).toBe(typedNotifications.length);
      expect(typedNotifications.map((notification) => notification.msg_type)).toEqual([
        'cloak',
        'complete_mission',
        'error',
        'fleet',
        'ok',
        'ok',
      ]);
      for (const notification of typedNotifications) {
        expect(notification.type).toBe('system');
        expect(hasPreviewHandler(notification.msg_type)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(notification.msg_type);
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).not.toBe('notification');
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      }
    });

    test('error pending_command pins pending: in the table Message', () => {
      const notification = typedNotifications.find((entry) => entry.msg_type === 'error');
      if (!notification) throw new Error('expected error fixture row');
      expect(tableMessageFromPreview(formatNotificationPreview(notification))).toContain('pending: mine');
    });

    test('complete_mission headline contains credits and XP', () => {
      const notification = typedNotifications.find((entry) => entry.msg_type === 'complete_mission');
      if (!notification) throw new Error('expected complete_mission fixture row');
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toContain('cr');
      expect(preview.headline).toContain('XP:');
      expect(tableMessageFromPreview(preview)).toContain('500 cr');
      expect(tableMessageFromPreview(preview)).toContain('XP: mining×40');
    });

    test('with-message ok headline joins dock identity', () => {
      const notification = typedNotifications.find((entry) => entry.id === 'notif-ok-dock-1');
      if (!notification) throw new Error('expected with-message ok fixture row');
      const expected = 'Your fleet has docked — Sol Central (confederacy_central_command)';
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe(expected);
      expect(tableMessageFromPreview(preview)).toBe(expected);
      expect(formatNotificationMessage(notification)).toBe(expected);
    });

    test('no-message ok headline uses Fleet docked at', () => {
      const notification = typedNotifications.find((entry) => entry.id === 'notif-ok-dock-2');
      if (!notification) throw new Error('expected no-message ok fixture row');
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toContain('Fleet docked at');
      expect(tableMessageFromPreview(preview)).toBe('Fleet docked at Sol Central (confederacy_central_command)');
    });
  });

  describe('facility remainder poll fixture', () => {
    const rows = getNotificationsFacilitiesFixture.notifications;

    test('every fixture msg_type hits its typed handler', () => {
      expect(getNotificationsFacilitiesFixture.count).toBe(rows.length);
      expect(rows.map((notification) => notification.msg_type)).toEqual([
        'facility_rent_warning',
        'facility_rent_warning',
        'facility_reclaimed',
        'facility_reclaimed',
        'station_repaired',
        'ranch_poached',
      ]);
      for (const notification of rows) {
        expect(notification.type).toBe('system');
        expect(hasPreviewHandler(notification.msg_type)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(notification.msg_type);
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).not.toBe('notification');
        expect(preview.details.join('\n')).not.toContain('Use:');
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      }
    });

    test('includes faction_id on both a rent-warning row and a reclaimed row', () => {
      const rent = rows.find((entry) => entry.id === 'notif-rent-faction-1');
      const reclaimed = rows.find((entry) => entry.id === 'notif-reclaimed-faction-1');
      if (!rent) throw new Error('expected faction rent-warning fixture row');
      if (!reclaimed) throw new Error('expected faction reclaimed fixture row');
      expect(rent.data.faction_id).toBe('fac_wardens');
      expect(reclaimed.data.faction_id).toBe('fac_wardens');
      expect(formatNotificationPreview(rent).details).toContain('faction fac_wardens');
      expect(formatNotificationPreview(reclaimed).details).toContain('faction fac_wardens');
    });
  });

  describe('battle and drone remainder poll fixture', () => {
    const rows = getNotificationsBattleDronesFixture.notifications;

    test('every fixture msg_type hits its typed handler', () => {
      expect(getNotificationsBattleDronesFixture.count).toBe(rows.length);
      expect(rows.map((notification) => notification.msg_type)).toEqual(['battle_alert', 'drone_scan', 'drone_survey']);
      expect(rows[0]?.type).toBe('combat');
      expect(rows[1]?.type).toBe('system');
      expect(rows[2]?.type).toBe('system');
      for (const notification of rows) {
        expect(hasPreviewHandler(notification.msg_type)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(notification.msg_type);
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).not.toBe('notification');
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      }
    });

    test('battle_alert fixture includes sides and stub participants that stay off the preview', () => {
      const alert = rows.find((entry) => entry.msg_type === 'battle_alert');
      if (!alert) throw new Error('expected battle_alert fixture row');
      expect(Array.isArray(alert.data.sides)).toBe(true);
      expect(Array.isArray(alert.data.participants)).toBe(true);
      const preview = formatNotificationPreview(alert);
      expect(preview.details).toContain('2v3');
      expect(`${preview.headline}\n${preview.details.join('\n')}`).not.toContain('StubPilot');
    });
  });

  describe('personnel and achievement remainder poll fixture', () => {
    const rows = getNotificationsPersonnelAchievementsFixture.notifications;

    test('every fixture msg_type hits its typed handler', () => {
      expect(getNotificationsPersonnelAchievementsFixture.count).toBe(rows.length);
      expect(rows.map((notification) => notification.msg_type)).toEqual([
        'personnel_update',
        'personnel_update',
        'achievement_unlocked',
        'achievement_unlocked',
      ]);
      for (const notification of rows) {
        expect(notification.type).toBe('system');
        expect(hasPreviewHandler(notification.msg_type)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(notification.msg_type);
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).not.toBe('notification');
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      }
    });

    test('treatment complement never prints , 0 injured', () => {
      const treatment = rows.find((entry) => entry.id === 'notif-personnel-treatment-1');
      if (!treatment) throw new Error('expected personnel treatment fixture row');
      const preview = formatNotificationPreview(treatment);
      expect(preview.headline).toBe('Marlowe treated your crew');
      expect(preview.details.join('\n')).not.toContain(', 0 injured');
      expect(preview.details).toContain('crew 6/8 fit');
      expect(preview.details).toContain('marines 4/4 fit');
    });

    test('faction multi uses get_faction_achievements; personal uses get_achievements', () => {
      const personal = rows.find((entry) => entry.id === 'notif-achievement-personal-1');
      const faction = rows.find((entry) => entry.id === 'notif-achievement-faction-1');
      if (!personal) throw new Error('expected personal achievement fixture row');
      if (!faction) throw new Error('expected faction achievement fixture row');
      const personalPreview = formatNotificationPreview(personal);
      const factionPreview = formatNotificationPreview(faction);
      expect(personalPreview.details[personalPreview.details.length - 1]).toBe('Use: get_achievements');
      expect(factionPreview.headline).toBe('2 faction achievements unlocked');
      expect(factionPreview.details[factionPreview.details.length - 1]).toBe('Use: get_faction_achievements');
    });
  });

  describe('support remainder poll fixture', () => {
    const rows = getNotificationsSupportFixture.notifications;

    test('every fixture msg_type hits its typed handler', () => {
      expect(getNotificationsSupportFixture.count).toBe(rows.length);
      expect(rows.map((notification) => notification.msg_type)).toEqual(['refueled_by', 'repaired_by']);
      for (const notification of rows) {
        expect(notification.type).toBe('system');
        expect(hasPreviewHandler(notification.msg_type)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(notification.msg_type);
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).not.toBe('notification');
        expect(preview.details).toEqual([]);
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      }
    });

    test('table Message is the compact headline with no detail fold', () => {
      const refueled = rows.find((entry) => entry.id === 'notif-refueled-by-1');
      const repaired = rows.find((entry) => entry.id === 'notif-repaired-by-1');
      if (!refueled) throw new Error('expected refueled_by fixture row');
      if (!repaired) throw new Error('expected repaired_by fixture row');
      const refueledPreview = formatNotificationPreview(refueled);
      const repairedPreview = formatNotificationPreview(repaired);
      expect(refueledPreview.headline).toBe('Alice refueled you +12 (40/50)');
      expect(repairedPreview.headline).toBe('Alice repaired you +8 (92/100)');
      expect(tableMessageFromPreview(refueledPreview)).toBe(refueledPreview.headline);
      expect(tableMessageFromPreview(repairedPreview)).toBe(repairedPreview.headline);
    });
  });

  describe('0.608.0 emergency chat remainder poll fixture', () => {
    const rows = getNotificationsEmergencyChatFixture.notifications;

    test('every fixture msg_type hits its typed handler', () => {
      expect(getNotificationsEmergencyChatFixture.count).toBe(rows.length);
      expect(rows.map((notification) => notification.msg_type)).toEqual([
        'chat_message',
        'chat_message',
        'chat_message',
      ]);
      for (const notification of rows) {
        expect(notification.type).toBe('chat');
        expect(hasPreviewHandler(notification.msg_type)).toBe(true);
        expect(NOTIFICATION_TYPES).toContain(notification.msg_type);
        const preview = formatNotificationPreview(notification);
        expect(preview.headline).not.toBe('notification');
        expectNoDiagnosticTokens(`${preview.headline}\n${preview.details.join('\n')}`);
      }
    });

    test('claimable row table Message keeps mission_id in the prefix', () => {
      const row = rows.find((entry) => entry.id === 'notif-emergency-1');
      if (!row) throw new Error('expected emergency claimable fixture row');
      const preview = formatNotificationPreview(row);
      const message = formatNotificationMessage(row);
      expect(message).toContain('fuel in Sol');
      expect(message).toContain('mission_id=a3f9c21e8b04');
      expect(preview.details).toContain('Use: mission accept id=a3f9c21e8b04');
      const cell = truncateCell(message, 120);
      expect(cell).toContain('mission_id=a3f9c21e8b04');
      expect(cell).not.toContain('Use:');
    });

    test('empty mission_id row does not suggest accept_mission', () => {
      const row = rows.find((entry) => entry.id === 'notif-emergency-empty-id-1');
      if (!row) throw new Error('expected emergency empty-id fixture row');
      const preview = formatNotificationPreview(row);
      expect(preview.headline).toContain('repair in Alfirk');
      expect(preview.details).toEqual([]);
      expect(formatNotificationMessage(row)).not.toContain('accept_mission');
    });

    test('omitted-fields row is sender:content', () => {
      const row = rows.find((entry) => entry.id === 'notif-emergency-omitted-1');
      if (!row) throw new Error('expected emergency omitted-fields fixture row');
      expect(formatNotificationMessage(row)).toBe('Marlowe: MAYDAY: need fuel.');
    });
  });

  describe('faction_mobile_base_update', () => {
    const suggestion = 'Use: faction get_mobile_base';

    function note(data: Record<string, unknown>) {
      return {
        type: 'system',
        msg_type: 'faction_mobile_base_update',
        timestamp: '2026-10-13T12:00:00.000Z',
        data,
      };
    }

    function base(overrides: Record<string, unknown> = {}, state: Record<string, unknown> = {}) {
      return {
        name: 'Civitas',
        base_id: 'mobile_civitas_example',
        wrecked: false,
        mobile_base: {
          archetype_id: 'civitas',
          lifecycle: 'stationary',
          origin: { system_id: '', position: { x: 0, y: 0 } },
          destination: { system_id: '', position: { x: 0, y: 0 } },
          ...state,
        },
        poi_id: 'mobile_civitas_example_poi',
        position: { x: 2.5, y: 3.25 },
        ...overrides,
      };
    }

    test.each([
      ['jump_preparing', 'info'],
      ['jump_cancelled', 'warning'],
      ['jump_cancelled_combat', 'danger'],
      ['jump_arrived', 'success'],
    ] as const)('null mobile_base keeps %s severity and the suggestion', (event, severity) => {
      const notification = note({ event, mobile_base: null });
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('MOBILE BASE');
      expect(preview.headline).toBe('Mobile base unavailable');
      expect(preview.severity).toBe(severity);
      expect(preview.details.at(-1)).toBe(suggestion);
      expect(preview.details).not.toContain('escrow none');
      expect(formatNotificationMessage(notification)).toBe(`Mobile base unavailable; event ${event}`);
      expect(formatNotificationMessage(notification)).not.toContain('Use:');
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain('[MOBILE BASE]');
      expect(output).toContain(suggestion);
      expect(output).not.toContain('get_faction_mobile_base');
      expect(output).not.toContain('Use: get_mobile_base');
      expect(output).not.toContain('[object Object]');
      expect(output).not.toContain('{');
    });

    test('server message wins as the headline even when the snapshot is null', () => {
      const notification = note({
        event: 'jump_arrived',
        message: 'Civitas has arrived in sol.\nDock when ready.',
        mobile_base: null,
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Civitas has arrived in sol.');
      expect(preview.severity).toBe('success');
      expect(preview.details).toEqual(['event jump_arrived', suggestion]);
      expect(formatNotificationMessage(notification)).toBe('Civitas has arrived in sol.; event jump_arrived');
      expect(formatNotificationMessage(notification)).not.toContain('Use:');
    });

    test.each([
      ['jump_preparing', 'info', 'Civitas is preparing to jump'],
      ['jump_cancelled', 'warning', 'Civitas jump cancelled'],
      ['jump_cancelled_combat', 'danger', 'Civitas jump cancelled by combat'],
      ['jump_arrived', 'success', 'Civitas arrived'],
      ['jump_other', 'info', 'Civitas updated'],
    ] as const)('no message uses the %s name fallback', (event, severity, headline) => {
      const preview = formatNotificationPreview(note({ event, mobile_base: base() }));
      expect(preview.headline).toBe(headline);
      expect(preview.severity).toBe(severity);
      expect(preview.details[0]).toBe(`event ${event}`);
      expect(preview.details.at(-1)).toBe(suggestion);
    });

    test('missing event and a nameless record is a generic update', () => {
      const notification = note({ mobile_base: { wrecked: false } });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Mobile base update');
      expect(preview.severity).toBe('info');
      expect(preview.details).toEqual([suggestion]);
      expect(formatNotificationMessage(notification)).toContain('Use:');
    });

    test('rich snapshot keeps the suggestion at the default cap and at maxDetails 1', () => {
      const data = {
        event: 'jump_preparing',
        mobile_base: base(
          { system_id: 'sol', wrecked: false },
          {
            lifecycle: 'jump_preparing',
            origin: { system_id: 'departure', position: { x: 1, y: 2 } },
            refundable_item_escrow: [{ item_id: 'dark_matter_cell', quantity: 25 }],
          },
        ),
      };
      const preview = formatNotificationPreview(note(data));
      expect(preview.details).toEqual([
        'event jump_preparing',
        'Civitas (mobile_civitas_example)',
        'lifecycle jump_preparing',
        'in sol',
        'from departure',
        suggestion,
      ]);
      expect(preview.details.at(-1)).toBe(suggestion);
      expect(preview.headline).toBe('Civitas is preparing to jump');
      const text = `${preview.headline}\n${preview.details.join('\n')}`;
      expect(text).not.toContain('mobile_civitas_example_poi');
      expect(text).not.toContain('2.5');
      expect(text).not.toContain('archetype');
      expect(text).not.toContain('[object Object]');
      expect(text).not.toContain('{');

      const roomy = formatNotificationPreview(note(data), { maxDetails: 7 });
      expect(roomy.details).toEqual([
        'event jump_preparing',
        'Civitas (mobile_civitas_example)',
        'lifecycle jump_preparing',
        'in sol',
        'from departure',
        'escrow 25x dark_matter_cell',
        suggestion,
      ]);

      const capped = formatNotificationPreview(note(data), { maxDetails: 1 });
      expect(capped.details).toEqual([suggestion]);
      expect(formatNotificationPreview(note(data), { maxDetails: 0 }).details).toEqual([suggestion]);
    });

    test('a headline that already names the suggestion still keeps that detail', () => {
      const preview = formatNotificationPreview(
        note({
          event: 'jump_arrived',
          message: 'Check status. Use: faction get_mobile_base',
          mobile_base: base({ system_id: 'sol' }),
        }),
      );
      expect(preview.headline).toBe('Check status. Use: faction get_mobile_base');
      expect(preview.details.at(-1)).toBe(suggestion);
      expect(preview.details.filter((line) => line === suggestion)).toEqual([suggestion]);
    });

    test('arrival message may drop in sol and still keeps the event line', () => {
      const notification = note({
        event: 'jump_arrived',
        message: 'Civitas has arrived in sol.',
        mobile_base: base({ system_id: 'sol' }),
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Civitas has arrived in sol.');
      expect(preview.details).toContain('event jump_arrived');
      expect(preview.details).not.toContain('in sol');
      expect(preview.details).not.toContain('from sol');
      expect(preview.details.at(-1)).toBe(suggestion);
      expect(formatNotificationMessage(notification)).toBe('Civitas has arrived in sol.; event jump_arrived');
      expect(formatNotificationMessage(notification)).not.toContain('Use:');
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).not.toContain('get_faction_mobile_base');
      expect(output).not.toContain('Use: get_mobile_base');
      expect(output).toContain(suggestion);
    });

    test('omitted system_id does not invent a system; origin still prints', () => {
      const preview = formatNotificationPreview(
        note({
          event: 'jump_arrived',
          message: 'Isolated jump finished.',
          mobile_base: base({}, { lifecycle: 'stationary', origin: { system_id: 'sol', position: { x: 1, y: 2 } } }),
        }),
      );
      expect(preview.details).toContain('from sol');
      expect(preview.details.some((line) => line.startsWith('in '))).toBe(false);
      expect(preview.details.join('\n')).not.toContain('pilot_system');
    });

    test('empty origin system_id does not print from', () => {
      const preview = formatNotificationPreview(
        note({
          event: 'jump_arrived',
          message: 'Stationary.',
          mobile_base: base({ system_id: 'sol' }, { origin: { system_id: '' } }),
        }),
      );
      expect(preview.details).toContain('in sol');
      expect(preview.details.some((line) => line.startsWith('from '))).toBe(false);
    });

    test('wrecked false prints nothing and wrecked true prints wrecked', () => {
      const quiet = formatNotificationPreview(
        note({
          event: 'jump_arrived',
          message: 'Arrived.',
          mobile_base: base({ wrecked: false }),
        }),
      );
      expect(quiet.details).not.toContain('wrecked');

      const wrecked = formatNotificationPreview(
        note({
          event: 'jump_arrived',
          message: 'Arrived.',
          mobile_base: base({ wrecked: true }),
        }),
      );
      expect(wrecked.details).toContain('wrecked');
    });

    test('empty escrow prints escrow none; omitted and null snapshots do not', () => {
      const empty = formatNotificationPreview(
        note({
          event: 'jump_preparing',
          message: 'Preparing.',
          mobile_base: base({}, { refundable_item_escrow: [] }),
        }),
      );
      expect(empty.details).toContain('escrow none');

      const omitted = formatNotificationPreview(
        note({
          event: 'jump_preparing',
          message: 'Preparing.',
          mobile_base: base(),
        }),
      );
      expect(omitted.details.join('\n')).not.toContain('escrow');

      const unavailable = formatNotificationPreview(
        note({ event: 'jump_preparing', message: 'Preparing.', mobile_base: null }),
      );
      expect(unavailable.details.join('\n')).not.toContain('escrow');
    });

    test('escrow keeps server order, a zero quantity, and drops invalid rows', () => {
      const preview = formatNotificationPreview(
        note({
          event: 'jump_preparing',
          message: 'Preparing.',
          mobile_base: base(
            {},
            {
              refundable_item_escrow: [
                { item_id: 'dark_matter_cell', quantity: 25 },
                { item_id: 'bulkhead', quantity: 0 },
                { item_id: 'dark_matter_cell', quantity: 25 },
                { item_id: '', quantity: 4 },
                { item_id: 'ore_iron', quantity: 1.5 },
                'not-a-row',
                { quantity: 3 },
              ],
            },
          ),
        }),
        { maxDetails: 8 },
      );
      expect(preview.details).toContain('escrow 25x dark_matter_cell, 0x bulkhead, 25x dark_matter_cell');

      const none = formatNotificationPreview(
        note({
          event: 'jump_preparing',
          message: 'Preparing.',
          mobile_base: base({}, { refundable_item_escrow: [{ item_id: ' ', quantity: 1 }, null] }),
        }),
      );
      expect(none.details).toContain('escrow none');

      const notArray = formatNotificationPreview(
        note({
          event: 'jump_preparing',
          message: 'Preparing.',
          mobile_base: base({}, { refundable_item_escrow: { item_id: 'dark_matter_cell', quantity: 25 } }),
        }),
      );
      expect(notArray.details.join('\n')).not.toContain('escrow');
    });

    test('a non-record snapshot is not dumped and still suggests the faction command', () => {
      const notification = note({ event: 'jump_preparing', mobile_base: 'civitas' });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Mobile base update');
      expect(preview.severity).toBe('info');
      expect(preview.details).toEqual(['event jump_preparing', suggestion]);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).not.toContain('get_faction_mobile_base');
      expect(output).not.toContain('Use: get_mobile_base');
      expect(output).not.toContain('{');
    });
  });

  describe('hazard_warning preview', () => {
    test('prints the message, POI name, hazard, hull, and dose including 0', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hazard_warning',
        data: {
          poi_id: 'sol_scar',
          poi_name: 'Scar Belt',
          hazard: { type: 'radiation', severity: 0 },
          hull: 0,
          max_hull: 0,
          dose_pct: 0,
          message: 'Hull is empty.',
        },
      });
      expect(preview.tag).toBe('HAZARD');
      expect(preview.severity).toBe('warning');
      expect(preview.headline).toBe('Hull is empty.');
      expect(preview.details).toEqual(['POI: Scar Belt', 'Hazard: radiation 0', 'Hull: 0', 'Max hull: 0', 'Dose: 0%']);
      const output = stripAnsi(
        formatNotification({
          type: 'system',
          msg_type: 'hazard_warning',
          timestamp: '2026-05-18T12:00:00.000Z',
          data: {
            poi_id: 'sol_scar',
            poi_name: 'Scar Belt',
            hazard: { type: 'radiation', severity: 0 },
            hull: 0,
            max_hull: 0,
            dose_pct: 0,
            message: 'Hull is empty.',
          },
        }).join('\n'),
      );
      expect(output).not.toContain('sol_scar');
      expect(output).not.toContain('shield');
      expect(output).not.toContain('resistance');
      expect(output).not.toContain('doses');
      expect(output).not.toContain('lethal');
    });

    test('prints each present key and skips an omitted one', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hazard_warning',
        data: {
          poi_name: 'Vent',
          hazard: { severity: 2 },
          max_hull: 80,
          message: 'Leave.\nNow',
        },
      });
      expect(preview.headline).toBe('Leave.');
      expect(preview.details).toEqual(['POI: Vent', 'Hazard: 2', 'Max hull: 80']);
      expect(preview.details.join(' ')).not.toContain('Hull:');
      expect(preview.details.join(' ')).not.toContain('Dose:');
      expect(preview.headline).not.toContain('Now');
    });

    test('an empty bag does not invent hull, dose, or a shield', () => {
      const preview = formatNotificationPreview({ msg_type: 'hazard_warning', data: {} });
      expect(preview.headline).toBe('Hazard warning');
      expect(preview.details).toEqual([]);
      expect(JSON.stringify(preview)).not.toContain('shield');
      expect(JSON.stringify(preview)).not.toContain('resistance');
    });

    test('a non-number hull and a blank message print nothing for those keys', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hazard_warning',
        data: {
          poi_name: ' ',
          hazard: { type: 'debris' },
          hull: '0',
          dose_pct: '8',
          message: ' ',
        },
      });
      expect(preview.headline).toBe('Hazard warning');
      expect(preview.details).toEqual(['Hazard: debris']);
    });
  });

  describe('hold_update preview', () => {
    test('ended scan hold prints reason and source as sent, including 0', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hold_update',
        data: {
          event: 'ended',
          holder_name: 'Marlowe',
          target_name: 'Ada',
          source: 'scan',
          reason: 'scan_over',
          start_tick: 0,
          message: 'Scan hold ended.',
        },
      });
      expect(preview.tag).toBe('HOLD');
      expect(preview.severity).toBe('info');
      expect(preview.headline).toBe('Hold ended: Marlowe on Ada, scan, scan_over');
      expect(preview.details).toEqual(['Scan hold ended.', 'start tick 0']);
    });

    test('an unknown event prints as sent', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hold_update',
        data: { event: 'paused', holder_id: 'player-1' },
      });
      expect(preview.headline).toBe('Hold update: paused, player-1');
      expect(preview.severity).toBe('warning');
      expect(preview.details).toEqual([]);
    });

    test('a message-only bag uses the message', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hold_update',
        data: { message: 'Held.' },
      });
      expect(preview.headline).toBe('Held.');
      expect(preview.details).toEqual([]);
    });

    test('a hold message that already names the trade id omits the trade detail', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hold_update',
        data: { message: 'See trade-9', trade_id: 'trade-9' },
      });
      expect(preview.headline).toBe('See trade-9');
      expect(preview.details).toEqual([]);
    });

    test('hold_update omits start tick when the headline already includes it', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hold_update',
        data: { message: 'start tick 1,200', start_tick: 1200 },
      });
      expect(preview.headline).toBe('start tick 1,200');
      expect(preview.details).toEqual([]);
    });

    test('empty strings and a non-number start tick print nothing', () => {
      const preview = formatNotificationPreview({
        msg_type: 'hold_update',
        data: {
          event: 'started',
          holder_name: ' ',
          holder_id: '',
          target_name: 'Ada',
          source: '',
          reason: ' ',
          trade_id: '',
          start_tick: '1200',
          message: '',
        },
      });
      expect(preview.headline).toBe('Hold started: Ada');
      expect(preview.details).toEqual([]);
    });
  });

  describe('faction_kick preview', () => {
    function note(data: Record<string, unknown> = {}): {
      type: 'system';
      msg_type: 'faction_kick';
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return { type: 'system', msg_type: 'faction_kick', timestamp: '2026-09-07T12:00:00.000Z', data };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return `${preview.headline}\n${preview.details.join('\n')}`;
    }

    const rows: Array<{ name: string; data: Record<string, unknown>; headline: string; absent?: string[] }> = [
      {
        name: 'name and kicker',
        data: { faction_name: 'Wardens', kicked_by: 'Ada' },
        headline: 'Kicked from Wardens by Ada',
      },
      { name: 'name only', data: { faction_name: 'Wardens' }, headline: 'Kicked from Wardens' },
      { name: 'kicker only', data: { kicked_by: 'Ada' }, headline: 'Kicked by Ada' },
      { name: 'empty bag', data: {}, headline: 'Kicked from your faction' },
      {
        name: 'first line only',
        data: { faction_name: 'Wardens\nextra', kicked_by: '  ' },
        headline: 'Kicked from Wardens',
        absent: ['extra'],
      },
      {
        name: 'internal spaces',
        data: { faction_name: 'War  dens', kicked_by: 'Ada' },
        headline: 'Kicked from War  dens by Ada',
      },
      {
        name: 'leading and trailing spaces',
        data: { faction_name: ' Wardens ', kicked_by: 'Ada' },
        headline: 'Kicked from  Wardens  by Ada',
      },
      {
        name: 'non-strings',
        data: { faction_name: 0, kicked_by: { name: 'Ada' } },
        headline: 'Kicked from your faction',
        absent: ['0', 'Ada', '[object Object]'],
      },
      {
        name: 'stray message and faction id',
        data: { message: 'Removed.', faction_id: 'fac_1' },
        headline: 'Kicked from your faction',
        absent: ['Removed', 'fac_1'],
      },
    ];

    test('registers a never-null handler', () => {
      expect(hasPreviewHandler('faction_kick')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('faction_kick');
    });

    test.each(rows)('$name', ({ data, headline, absent }) => {
      const notification = note(data);
      const preview = formatNotificationPreview(notification);
      const text = previewText(preview);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const at120 = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);

      expect(preview.tag).toBe('FACTION');
      expect(preview.severity).toBe('danger');
      expect(preview.headline).toBe(headline);
      expect(preview.headline).not.toBe('notification');
      expect(preview.details).toEqual([]);
      expect(text).not.toContain('{');
      expect(text).not.toContain('Use:');
      expect(text).not.toContain('join_faction');
      expect(text).not.toContain('get_status');
      expect(text).not.toContain('faction_id=');
      expect(output).toContain('[FACTION]');
      expect(output).toContain(headline);
      expect(output).not.toContain('{');
      expect(output).not.toContain('Use:');
      expect(message).toBe(at120.headline);
      expect(message).toBe(tableMessageFromPreview(at120));
      expect(message).not.toBe('FACTION');
      for (const token of absent ?? []) {
        expect(text).not.toContain(token);
        expect(JSON.stringify(preview)).not.toContain(token);
      }
      expectNoDiagnosticTokens(text);
      expectNoDiagnosticTokens(output);
      expectNoNestedJsonDump(text);
      expectNoNestedJsonDump(output);
    });

    test('truncates the full headline to the line budget', () => {
      const preview = formatNotificationPreview(note({ faction_name: 'Wardens', kicked_by: 'Ada' }), {
        maxLineLength: 24,
      });
      expect(preview.headline).toHaveLength(24);
      expect(preview.headline.endsWith('…')).toBe(true);
      expect(preview.headline).not.toContain('...');
    });

    test('magenta faction tag does not turn danger into red', () => {
      for (const data of [{}, { faction_name: 'Wardens', kicked_by: 'Ada' }]) {
        const colored = formatNotification(note(data)).join('\n');
        expect(colored).toContain('\x1b[35m[FACTION]');
        expect(colored).not.toContain('\x1b[31m[FACTION]');
        const plain = formatNotification(note(data), { plain: true }).join('\n');
        expect(plain).toContain('[FACTION]');
        expect(plain).not.toContain('\x1b[');
      }
    });
  });

  describe('faction_promote preview', () => {
    function note(data: Record<string, unknown> = {}): {
      type: 'system';
      msg_type: 'faction_promote';
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return { type: 'system', msg_type: 'faction_promote', timestamp: '2026-09-07T12:00:00.000Z', data };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return `${preview.headline}\n${preview.details.join('\n')}`;
    }

    const rows: Array<{ name: string; data: Record<string, unknown>; headline: string; absent?: string[] }> = [
      {
        name: 'full bag',
        data: { faction_name: 'Wardens', old_role: 'member', new_role: 'officer', promoted_by: 'Ada' },
        headline: 'Role changed: Wardens, member → officer, by Ada',
      },
      {
        name: 'leader role',
        data: { faction_name: 'Wardens', old_role: 'officer', new_role: 'leader', promoted_by: 'Ada' },
        headline: 'Role changed: Wardens, officer → leader, by Ada',
      },
      {
        name: 'equal roles',
        data: { old_role: 'recruit', new_role: 'recruit' },
        headline: 'Role changed: recruit → recruit',
      },
      { name: 'new role only', data: { new_role: 'officer' }, headline: 'Role changed: now officer' },
      { name: 'old role only', data: { old_role: 'member' }, headline: 'Role changed: was member' },
      { name: 'name only', data: { faction_name: 'Wardens' }, headline: 'Role changed: Wardens' },
      { name: 'actor only', data: { promoted_by: 'Ada' }, headline: 'Role changed: by Ada' },
      { name: 'empty bag', data: {}, headline: 'Role changed' },
      {
        name: 'string zero role',
        data: { old_role: '0', new_role: 'officer' },
        headline: 'Role changed: 0 → officer',
      },
      {
        name: 'non-strings',
        data: { old_role: 0, new_role: { id: 'leader' }, promoted_by: null },
        headline: 'Role changed',
        absent: ['0', 'leader', '[object Object]'],
      },
      {
        name: 'first line of old role',
        data: { old_role: 'officer\nleader', new_role: 'member' },
        headline: 'Role changed: officer → member',
        absent: ['leader'],
      },
      {
        name: 'spaces around old role',
        data: { old_role: ' officer ', new_role: 'member' },
        headline: 'Role changed:  officer  → member',
      },
    ];

    test('registers a never-null handler', () => {
      expect(hasPreviewHandler('faction_promote')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('faction_promote');
    });

    test.each(rows)('$name', ({ data, headline, absent }) => {
      const notification = note(data);
      const preview = formatNotificationPreview(notification);
      const text = previewText(preview);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const at120 = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);

      expect(preview.tag).toBe('FACTION');
      expect(preview.severity).toBe('info');
      expect(preview.headline).toBe(headline);
      expect(preview.headline).not.toBe('notification');
      expect(preview.details).toEqual([]);
      expect(preview.details.some((line) => line.startsWith('Role:'))).toBe(false);
      expect(text).not.toContain('{');
      expect(text).not.toContain('Use:');
      expect(text).not.toMatch(/promoted/i);
      expect(text).not.toMatch(/demoted/i);
      expect(output).toContain('[FACTION]');
      expect(output).toContain(headline);
      expect(output).not.toContain('Use:');
      expect(output).not.toMatch(/promoted/i);
      expect(output).not.toMatch(/demoted/i);
      expect(message).toBe(at120.headline);
      expect(message).toBe(tableMessageFromPreview(at120));
      expect(message).not.toBe('FACTION');
      for (const token of absent ?? []) {
        expect(text).not.toContain(token);
        expect(JSON.stringify(preview)).not.toContain(token);
      }
      expectNoDiagnosticTokens(text);
      expectNoDiagnosticTokens(output);
      expectNoNestedJsonDump(text);
      expectNoNestedJsonDump(output);
    });

    test('magenta faction tag does not follow severity', () => {
      for (const data of [{}, { new_role: 'leader' }, { new_role: 'recruit' }]) {
        const colored = formatNotification(note(data)).join('\n');
        expect(colored).toContain('\x1b[35m[FACTION]');
        expect(colored).not.toContain('\x1b[31m[FACTION]');
        const plain = formatNotification(note(data), { plain: true }).join('\n');
        expect(plain).toContain('[FACTION]');
        expect(plain).not.toContain('\x1b[');
      }
    });
  });

  describe('faction_withdraw_invite preview', () => {
    function note(data: Record<string, unknown> = {}): {
      type: 'system';
      msg_type: 'faction_withdraw_invite';
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return { type: 'system', msg_type: 'faction_withdraw_invite', timestamp: '2026-09-07T12:00:00.000Z', data };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return `${preview.headline}\n${preview.details.join('\n')}`;
    }

    const rows: Array<{ name: string; data: Record<string, unknown>; headline: string; absent?: string[] }> = [
      {
        name: 'full bag',
        data: { faction_name: 'Wardens', faction_id: 'fac_1', withdrawn_by: 'Ada' },
        headline: 'Invite withdrawn: Wardens (fac_1), by Ada',
      },
      { name: 'name only', data: { faction_name: 'Wardens' }, headline: 'Invite withdrawn: Wardens' },
      { name: 'id only', data: { faction_id: 'fac_1' }, headline: 'Invite withdrawn: fac_1' },
      { name: 'actor only', data: { withdrawn_by: 'Ada' }, headline: 'Invite withdrawn: by Ada' },
      {
        name: 'name equals id',
        data: { faction_name: 'Wardens', faction_id: 'Wardens' },
        headline: 'Invite withdrawn: Wardens',
        absent: ['Wardens (Wardens)'],
      },
      { name: 'empty bag', data: {}, headline: 'Invite withdrawn' },
      {
        name: 'first line and blank id',
        data: { faction_name: 'Wardens\nextra', faction_id: '  ', withdrawn_by: 'Ada' },
        headline: 'Invite withdrawn: Wardens, by Ada',
        absent: ['extra'],
      },
      {
        name: 'spaces around name',
        data: { faction_name: ' Wardens ', faction_id: 'fac_1', withdrawn_by: 'Ada' },
        headline: 'Invite withdrawn:  Wardens  (fac_1), by Ada',
      },
      {
        name: 'numeric id',
        data: { faction_id: 0 },
        headline: 'Invite withdrawn',
        absent: ['0'],
      },
    ];

    test('registers a never-null handler', () => {
      expect(hasPreviewHandler('faction_withdraw_invite')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('faction_withdraw_invite');
    });

    test.each(rows)('$name', ({ data, headline, absent }) => {
      const notification = note(data);
      const preview = formatNotificationPreview(notification);
      const text = previewText(preview);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const at120 = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);

      expect(preview.tag).toBe('FACTION');
      expect(preview.severity).toBe('warning');
      expect(preview.headline).toBe(headline);
      expect(preview.headline).not.toBe('notification');
      expect(preview.details).toEqual([]);
      expect(text).not.toContain('{');
      expect(text).not.toContain('Use:');
      expect(text).not.toContain('join_faction');
      expect(text).not.toContain('decline_invite');
      expect(text).not.toContain('accept_invite');
      expect(text).not.toContain('faction_id=');
      expect(output).toContain('[FACTION]');
      expect(output).toContain(headline);
      expect(output).not.toContain('Use:');
      expect(output).not.toContain('join_faction');
      expect(output).not.toContain('decline_invite');
      expect(output).not.toContain('accept_invite');
      expect(message).toBe(at120.headline);
      expect(message).toBe(tableMessageFromPreview(at120));
      expect(message).not.toBe('FACTION');
      for (const token of absent ?? []) {
        expect(text).not.toContain(token);
        expect(JSON.stringify(preview)).not.toContain(token);
      }
      expectNoDiagnosticTokens(text);
      expectNoDiagnosticTokens(output);
      expectNoNestedJsonDump(text);
      expectNoNestedJsonDump(output);
    });

    test('magenta faction tag does not follow severity', () => {
      const data = { faction_name: 'Wardens', faction_id: 'fac_1', withdrawn_by: 'Ada' };
      const colored = formatNotification(note(data)).join('\n');
      expect(colored).toContain('\x1b[35m[FACTION]');
      expect(colored).not.toContain('\x1b[31m[FACTION]');
      const plain = formatNotification(note(data), { plain: true }).join('\n');
      expect(plain).toContain('[FACTION]');
      expect(plain).not.toContain('\x1b[');
    });
  });

  describe('location_update preview', () => {
    function note(data: Record<string, unknown> = {}): {
      type: 'system';
      msg_type: 'location_update';
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return { type: 'system', msg_type: 'location_update', timestamp: '2026-12-10T12:00:00.000Z', data };
    }

    test('registers a handler and keeps the coarse type system', () => {
      expect(hasPreviewHandler('location_update')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('location_update');
      const notification = note({
        message: 'Moved to a safe POI.',
        poi_name: 'Haven',
        poi_id: 'sol_haven',
        system_id: 'sol',
      });
      expect(notification.type).toBe('system');
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('LOCATION');
      expect(preview.headline).toBe('Moved to a safe POI.');
      expect(preview.details).toEqual(['poi_name: Haven', 'poi_id: sol_haven', 'system_id: sol']);
    });

    test('a sent message is the headline and does not gain a wormhole reason', () => {
      const notification = note({
        message: 'Moved to a safe POI.\nStay there.',
        poi_name: 'Haven',
        poi_id: 'sol_haven',
        system_id: 'sol',
        wreck_id: 'wreck-1',
      });
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(preview.headline).toBe('Moved to a safe POI.');
      expect(preview.details).toEqual(['poi_name: Haven', 'poi_id: sol_haven', 'system_id: sol']);
      expect(output).toContain('[LOCATION]');
      expect(output).toContain('Moved to a safe POI.');
      expect(output).not.toContain('Stay there.');
      expect(output).not.toContain('wormhole');
      expect(output).not.toContain('wreck-1');
      expect(output).not.toContain('get_status');
      expect(output).not.toContain('fleet');
      expect(output).not.toContain('jump');
      expect(formatNotificationMessage(notification)).toBe('Moved to a safe POI.; poi_name: Haven');
    });

    test('a blank or omitted message says Location updated and still prints sent ids', () => {
      const blank = formatNotificationPreview(
        note({ message: '  \nLater line', poi_name: '  Haven', poi_id: '0', system_id: 'sol' }),
      );
      expect(blank.headline).toBe('Location updated');
      expect(blank.details).toEqual(['poi_name:   Haven', 'poi_id: 0', 'system_id: sol']);
      expect(blank.headline).not.toContain('wormhole');
      expect(JSON.stringify(blank)).not.toContain('Later line');

      const omitted = formatNotificationPreview(note({ poi_id: 'sol_haven' }));
      expect(omitted.headline).toBe('Location updated');
      expect(omitted.details).toEqual(['poi_id: sol_haven']);

      const empty = formatNotificationPreview(note({ message: '   ' }));
      expect(empty.headline).toBe('Location updated');
      expect(empty.details).toEqual([]);
    });

    test('skips a blank or non-string detail and does not choose a POI', () => {
      const preview = formatNotificationPreview(
        note({
          message: '0',
          poi_name: ' ',
          poi_id: 12,
          system_id: 'sol',
          location: { poi_id: 'other_poi' },
        }),
      );
      expect(preview.headline).toBe('0');
      expect(preview.details).toEqual(['system_id: sol']);
      expect(JSON.stringify(preview)).not.toContain('other_poi');
      expect(JSON.stringify(preview)).not.toContain('get_status');
    });

    test('msg_type wins over a fleet coarse type', () => {
      const preview = formatNotificationPreview({
        type: 'fleet',
        msg_type: 'location_update',
        data: { message: 'Moved.', poi_name: 'Haven', poi_id: 'sol_haven', system_id: 'sol' },
      });
      expect(preview.tag).toBe('LOCATION');
      expect(preview.headline).toBe('Moved.');
      expect(preview.details).toEqual(['poi_name: Haven', 'poi_id: sol_haven', 'system_id: sol']);
    });

    test('magenta location tag', () => {
      const colored = formatNotification(
        note({ message: 'Moved.', poi_name: 'Haven', poi_id: 'sol_haven', system_id: 'sol' }),
      ).join('\n');
      expect(colored).toContain('\x1b[35m[LOCATION]');
      const plain = formatNotification(
        note({ message: 'Moved.', poi_name: 'Haven', poi_id: 'sol_haven', system_id: 'sol' }),
        { plain: true },
      ).join('\n');
      expect(plain).toContain('[LOCATION]');
      expect(plain).not.toContain('\x1b[');
    });
  });

  describe('pathfinder_storm preview', () => {
    const deflectedTrue = 'Deflected: true; Use: get_location';
    const deflectedFalse = 'Deflected: false';

    function note(data: Record<string, unknown> = {}): {
      type: 'system';
      msg_type: 'pathfinder_storm';
      timestamp: string;
      data: Record<string, unknown>;
    } {
      return { type: 'system', msg_type: 'pathfinder_storm', timestamp: '2026-09-07T12:00:00.000Z', data };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return `${preview.headline}\n${preview.details.join('\n')}`;
    }

    const rows: Array<{
      name: string;
      data: Record<string, unknown>;
      severity: 'warning' | 'info';
      headline: string;
      details: string[];
      absent?: string[];
    }> = [
      {
        name: 'deflected message',
        data: { deflected: true, message: 'Pushed off the plotted bearing.' },
        severity: 'warning',
        headline: 'Pushed off the plotted bearing.',
        details: [deflectedTrue],
      },
      {
        name: 'held message',
        data: { deflected: false, message: 'Heading held.' },
        severity: 'info',
        headline: 'Heading held.',
        details: [deflectedFalse],
      },
      {
        name: 'deflected without message',
        data: { deflected: true },
        severity: 'warning',
        headline: 'Storm deflected your heading',
        details: [deflectedTrue],
      },
      {
        name: 'held without message',
        data: { deflected: false },
        severity: 'info',
        headline: 'Storm buffeted the ship; heading held',
        details: [deflectedFalse],
      },
      {
        name: 'empty bag',
        data: {},
        severity: 'warning',
        headline: 'Pathfinder storm',
        details: [],
      },
      {
        name: 'first line of message',
        data: { message: 'Pushed.\nReplot now.', deflected: true },
        severity: 'warning',
        headline: 'Pushed.',
        details: [deflectedTrue],
        absent: ['Replot now.'],
      },
      {
        name: 'message is the deflected prefix',
        data: { message: 'Deflected: true', deflected: true },
        severity: 'warning',
        headline: 'Deflected: true',
        details: ['Use: get_location'],
      },
      {
        name: 'message is the full detail',
        data: { message: 'Deflected: true; Use: get_location', deflected: true },
        severity: 'warning',
        headline: 'Deflected: true; Use: get_location',
        details: [],
      },
      {
        name: 'leading space on message',
        data: { message: ' Pushed.', deflected: true },
        severity: 'warning',
        headline: ' Pushed.',
        details: [deflectedTrue],
      },
      {
        name: 'string zero message',
        data: { message: '0', deflected: false },
        severity: 'info',
        headline: '0',
        details: [deflectedFalse],
      },
      {
        name: 'string true is not a boolean',
        data: { deflected: 'true', message: 'Storm.' },
        severity: 'warning',
        headline: 'Storm.',
        details: [],
        absent: ['Deflected'],
      },
      {
        name: 'numeric one is not a boolean',
        data: { deflected: 1 },
        severity: 'warning',
        headline: 'Pathfinder storm',
        details: [],
        absent: ['Deflected'],
      },
      {
        name: 'string false is not a boolean',
        data: { deflected: 'false' },
        severity: 'warning',
        headline: 'Pathfinder storm',
        details: [],
        absent: ['Deflected', 'heading held'],
      },
      {
        name: 'blank first line falls back',
        data: { message: '  \nStorm.', deflected: false },
        severity: 'info',
        headline: 'Storm buffeted the ship; heading held',
        details: [deflectedFalse],
        absent: ['Storm.'],
      },
      {
        name: 'extra hull and poi are omitted',
        data: { deflected: false, message: 'Ok.', hull: 10, poi_name: 'Scar' },
        severity: 'info',
        headline: 'Ok.',
        details: [deflectedFalse],
        absent: ['hull', 'Scar'],
      },
    ];

    test('registers a never-null handler', () => {
      expect(hasPreviewHandler('pathfinder_storm')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('pathfinder_storm');
    });

    test('does not gain a bearing or a fleet field', () => {
      const notification = note({
        deflected: true,
        message: 'Pushed off the plotted bearing.',
        bearing: 90,
        fleet: true,
      });
      const preview = formatNotificationPreview(notification);
      const text = previewText(preview);
      expect(preview.tag).toBe('STORM');
      expect(preview.headline).toBe('Pushed off the plotted bearing.');
      expect(preview.details).toEqual([deflectedTrue]);
      expect(text).not.toContain('90');
      expect(text).not.toContain('fleet');
      expect(text).not.toContain('[FLEET]');
    });

    test.each(rows)('$name', ({ data, severity, headline, details, absent }) => {
      const notification = note(data);
      const preview = formatNotificationPreview(notification);
      const text = previewText(preview);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      const at120 = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);

      expect(preview.tag).toBe('STORM');
      expect(preview.severity).toBe(severity);
      expect(preview.headline).toBe(headline);
      expect(preview.headline).not.toBe('notification');
      expect(preview.details).toEqual(details);
      expect(text).not.toContain('{');
      expect(output).toContain('[STORM]');
      expect(output).toContain(headline);
      expect(message).toBe(tableMessageFromPreview(at120));
      expect(message).not.toBe('STORM');
      expect(message).not.toContain('[STORM]');
      if (!text.includes('get_location')) {
        expect(text).not.toContain('get_location');
        expect(output).not.toContain('get_location');
      }
      for (const token of ['jump', 'fuel', 'transit_bearing', 'transit_x', 'transit_y', 'hull', 'dose']) {
        expect(text).not.toContain(token);
        expect(output).not.toContain(token);
      }
      for (const token of absent ?? []) {
        expect(text).not.toContain(token);
        expect(JSON.stringify(preview)).not.toContain(token);
      }
      expectNoDiagnosticTokens(text);
      expectNoDiagnosticTokens(output);
      expectNoNestedJsonDump(text);
      expectNoNestedJsonDump(output);
    });

    test('K13: folded message keeps Use: get_location and is not the tag', () => {
      const notification = note({ deflected: true, message: 'Pushed off the plotted bearing.' });
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Pushed off the plotted bearing.; Deflected: true; Use: get_location');
      expect(message).toBe(tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 })));
      expect(message).not.toBe('STORM');
      expect(message).not.toContain('[STORM]');
      const lines = formatNotification(notification);
      expect(lines.join('\n')).toContain('[STORM]');
      expect(lines.at(-1)).toBe('  Deflected: true; Use: get_location');
    });

    test('msg_type wins over a combat coarse type', () => {
      const preview = formatNotificationPreview({
        type: 'combat',
        msg_type: 'pathfinder_storm',
        data: { deflected: true, message: 'Pushed off the plotted bearing.' },
      });
      expect(preview.tag).toBe('STORM');
      expect(preview.headline).toBe('Pushed off the plotted bearing.');
      expect(preview.details).toEqual([deflectedTrue]);
    });

    test('maxDetails 0 keeps the message and emits no detail', () => {
      const preview = formatNotificationPreview(note({ deflected: true, message: 'Pushed off the plotted bearing.' }), {
        maxDetails: 0,
      });
      expect(preview.details).toEqual([]);
      expect(preview.headline).toBe('Pushed off the plotted bearing.');
    });

    test('maxDetails 0 does not reserve fold space', () => {
      const preview = formatNotificationPreview(note({ deflected: true, message: 'a'.repeat(180) }), { maxDetails: 0 });
      expect(preview.details).toEqual([]);
      expect(preview.headline).toBe('a'.repeat(180));
    });

    test('a tiny line budget truncates the detail independently', () => {
      const preview = formatNotificationPreview(note({ deflected: true, message: 'Pushed off the plotted bearing.' }), {
        maxLineLength: 10,
      });
      expect(preview.headline).toHaveLength(10);
      expect(preview.details[0]).toHaveLength(10);
      expect(preview.headline.endsWith('…')).toBe(true);
      expect(preview.details[0]?.endsWith('…')).toBe(true);
      expect(preview.headline).not.toContain('...');
      expect(preview.details[0]).not.toContain('...');
    });

    test('a 36-character storm budget replaces the headline with the deflected detail', () => {
      const preview = formatNotificationPreview(note({ deflected: true, message: 'Pushed off the plotted bearing.' }), {
        maxLineLength: 36,
      });
      expect(preview.headline).toBe(deflectedTrue);
      expect(preview.details).toEqual([deflectedTrue]);
    });

    test('a 100 character message keeps Use: get_location inside 120', () => {
      const notification = note({ deflected: true, message: 'a'.repeat(100) });
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);
      expect(preview.headline).toBe(`${'a'.repeat(83)}…`);
      expect(preview.headline).not.toContain('Use: get_location');
      expect(preview.headline).not.toContain('Deflected');
      expect(preview.details).toEqual([deflectedTrue]);
      expect(message).toBe(`${preview.headline}; ${deflectedTrue}`);
      expect(message.length).toBeLessThanOrEqual(120);
      expect(message).toHaveLength(120);
      expect(message.endsWith('Use: get_location')).toBe(true);
      expect(message).not.toContain('...');
      expect(truncateCell(message, 120)).toBe(message);
      const inline = formatNotificationPreview(notification);
      expect(inline.headline).toBe('a'.repeat(100));
      expect(inline.details).toEqual([deflectedTrue]);
    });

    test('a phrase past the 84 character keep still folds Use: get_location', () => {
      const notification = note({
        deflected: true,
        message: `${'a'.repeat(90)}${deflectedTrue}`,
      });
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);
      expect(preview.headline).toBe(`${'a'.repeat(83)}…`);
      expect(preview.headline).not.toContain('Deflected');
      expect(preview.details).toEqual([deflectedTrue]);
      expect(message.endsWith('Use: get_location')).toBe(true);
      expect(message.length).toBeLessThanOrEqual(120);
      expect(message).toHaveLength(120);
      expect(truncateCell(message, 120)).toBe(message);
    });

    test('a kept prefix that already contains the detail does not fold a second copy', () => {
      const notification = note({ deflected: true, message: `${deflectedTrue}${'a'.repeat(100)}` });
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);
      expect(preview.details).toEqual([]);
      expect(preview.headline).toBe(`${deflectedTrue}${'a'.repeat(85)}…`);
      expect(preview.headline).toHaveLength(120);
      expect(message).toBe(preview.headline);
      expect(message).toContain('Use: get_location');
      expect(message.split('Use: get_location')).toHaveLength(2);
      expect(message).not.toContain('; Deflected: true; Use: get_location');
    });

    test('a long held-heading message ends with Deflected: false inside 120', () => {
      const notification = note({ deflected: false, message: 'a'.repeat(110) });
      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);
      expect(preview.headline).toBe(`${'a'.repeat(101)}…`);
      expect(preview.details).toEqual([deflectedFalse]);
      expect(message).toBe(`${preview.headline}; ${deflectedFalse}`);
      expect(message.endsWith('Deflected: false')).toBe(true);
      expect(message.length).toBeLessThanOrEqual(120);
      expect(message).toHaveLength(120);
      expect(message).not.toContain('get_location');
      expect(truncateCell(message, 120)).toBe(message);
    });

    test('inline budget keeps a detail once the message exceeds the wider cap', () => {
      const preview = formatNotificationPreview(note({ deflected: true, message: 'a'.repeat(180) }));
      expect(preview.headline).toBe(`${'a'.repeat(163)}…`);
      expect(preview.headline).toHaveLength(164);
      expect(preview.headline).not.toContain('Use: get_location');
      expect(preview.details).toEqual([deflectedTrue]);
    });

    test('yellow storm tag does not follow severity', () => {
      for (const data of [
        { deflected: true, message: 'Pushed off the plotted bearing.' },
        { deflected: false, message: 'Heading held.' },
      ]) {
        const colored = formatNotification(note(data)).join('\n');
        expect(colored).toContain('\x1b[33m[STORM]');
        const plain = formatNotification(note(data), { plain: true }).join('\n');
        expect(plain).toContain('[STORM]');
        expect(plain).not.toContain('\x1b[');
      }
    });
  });

  describe('battle_feed_update preview', () => {
    function note(data: Record<string, unknown>) {
      return {
        type: 'combat' as const,
        msg_type: 'battle_feed_update' as const,
        timestamp: '2026-05-18T12:00:00.000Z',
        data,
      };
    }

    function previewText(preview: { headline: string; details: string[] }): string {
      return [preview.headline, ...preview.details].join('\n');
    }

    test('registers a handler and keeps the coarse type combat', () => {
      expect(hasPreviewHandler('battle_feed_update')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('battle_feed_update');

      const notification = note({ tick: 0, updates: [] });
      const preview = formatNotificationPreview(notification);
      expect(preview.tag).toBe('BATTLE');
      expect(preview.headline).toBe('0 battle updates (tick 0)');
      expect(preview.details).toEqual([]);

      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain('[BATTLE]');
      expect(output).toContain('0 battle updates (tick 0)');
      expect(output).not.toContain('[COMBAT]');
      expect(output).not.toContain('notification');
      expectNoDiagnosticTokens(output);
      expectNoNestedJsonDump(output);
    });

    test('keeps the other battle previews', () => {
      expect(formatNotificationPreview({ msg_type: 'battle_started', data: { battle_id: 'battle_1' } }).headline).toBe(
        'Battle started! ID: battle_1',
      );
      expect(
        formatNotificationPreview({ msg_type: 'battle_update', data: { tick: 9, message: 'shields holding' } })
          .headline,
      ).toBe('Battle tick 9 - shields holding');
      expect(formatNotificationPreview({ msg_type: 'battle_ended', data: { message: 'Victory' } }).headline).toBe(
        'Battle ended! Victory',
      );
      expect(
        formatNotificationPreview({ msg_type: 'battle_alert', data: { message: 'Battle underway in Sol' } }).headline,
      ).toBe('Battle underway in Sol');
    });

    test('names the update count and one line per battle', () => {
      const notification = note({
        tick: 12,
        updates: [
          {
            event: 'started',
            battle: {
              battle_id: 'battle_1',
              system_name: 'Sol',
              system_id: 'vega_secret_id',
              your_ships: [
                {
                  id: 'ship-id-secret',
                  name: 'Marlowe',
                  kind: 'player',
                  status: 'fighting',
                  own: true,
                  pilot_id: 'pilot-secret',
                  faction_id: 'fac-secret',
                  side_id: 1,
                },
                {
                  id: 'drone-id-secret',
                  name: 'Scout',
                  kind: 'drone',
                  status: 'destroyed',
                  own: true,
                },
                { id: 'station-id-secret', name: 'Gate', kind: 'station', status: 'left', own: false },
                { name: 'Prize', kind: 'player', status: 'captured' },
              ],
            },
          },
          {
            event: 'updated',
            battle: {
              battle_id: 'battle_2',
              system_name: '   ',
              system_id: 'vega',
              your_ships: [{ name: 'Ada', kind: 'player', status: 'fighting', own: false }],
            },
          },
          {
            event: 'ended',
            battle: {
              battle_id: 'battle_3',
              system_id: '',
              your_ships: [],
            },
          },
        ],
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('3 battle updates (tick 12)');
      expect(preview.details).toEqual([
        'started battle_1 in Sol: Marlowe (player, fighting, own), Scout (drone, destroyed, own), Gate (station, left), Prize (player, captured)',
        'updated battle_2 in vega: Ada (player, fighting)',
        'ended battle_3',
      ]);
      const text = previewText(preview);
      expect(text).not.toContain('vega_secret_id');
      expect(text).not.toContain('pilot-secret');
      expect(text).not.toContain('fac-secret');
      expect(text).not.toContain('ship-id-secret');
      expect(text).not.toContain('pilot_id');
      expect(text).not.toContain('faction_id');
      expect(text).not.toContain('{');
      expect(text).not.toContain('your_ships');
      // First detail is over the 80-character table fold, so the cell keeps the count.
      expect(formatNotificationMessage(notification)).toBe('3 battle updates (tick 12)');
      const short = note({
        tick: 3,
        updates: [{ event: 'ended', battle: { battle_id: 'battle_9', system_id: 'vega', your_ships: [] } }],
      });
      expect(formatNotificationMessage(short)).toBe('1 battle update (tick 3); ended battle_9 in vega');
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain('ended battle_3');
      expect(output).not.toContain('unknown system');
      expect(output).not.toContain('uncharted');
      expectNoNestedJsonDump(output);
    });

    test('prints tick 0 and skips a non-integer tick', () => {
      expect(formatNotificationPreview(note({ tick: 0, updates: [] })).headline).toBe('0 battle updates (tick 0)');
      expect(formatNotificationPreview(note({ tick: 0n, updates: [] })).headline).toBe('0 battle updates (tick 0)');
      expect(formatNotificationPreview(note({ tick: -3, updates: [] })).headline).toBe('0 battle updates (tick -3)');
      for (const tick of [undefined, null, 1.5, '0', true, Number.NaN]) {
        const preview = formatNotificationPreview(
          note({ tick, updates: [{ event: 'started', battle: { battle_id: 'b1', your_ships: [] } }] }),
        );
        expect(preview.headline).toBe('1 battle update');
        expect(preview.headline).not.toContain('tick');
      }
    });

    test('empty ships and a blank system add no ship clause and no location', () => {
      const preview = formatNotificationPreview(
        note({
          updates: [
            {
              event: 'ended',
              battle: {
                battle_id: 'battle_hidden',
                system_id: '',
                system_name: '   ',
                your_ships: [],
                winning_side: -1,
                outcome: 'mutual_destruction',
                message: 'Side won the hidden fight',
                reason: 'victory_reason_token',
                destroyed_names: ['NotYourShip'],
                sides: [{ side_id: 1, name: 'HiddenSide' }],
              },
            },
          ],
        }),
      );
      expect(preview.headline).toBe('1 battle update');
      expect(preview.details).toEqual(['ended battle_hidden']);
      const text = previewText(preview);
      expect(text).not.toContain(':');
      expect(text).not.toContain('ship');
      expect(text).not.toContain('unknown system');
      expect(text).not.toContain('uncharted');
      expect(text).not.toContain('winning');
      expect(text).not.toContain('mutual_destruction');
      expect(text).not.toContain('Side won the hidden fight');
      expect(text).not.toContain('victory_reason_token');
      expect(text).not.toContain('NotYourShip');
      expect(text).not.toContain('HiddenSide');
      expect(text).not.toContain('{');
    });

    test('a hidden POI name is not a location when the system strings are blank', () => {
      const preview = formatNotificationPreview(
        note({
          updates: [
            {
              event: 'started',
              battle: {
                battle_id: 'battle_hidden',
                system_id: '',
                system_name: '',
                origin_poi_name: 'an uncharted location',
                origin_poi_type: 'asteroid_belt',
                your_ships: [{ id: 'only-id' }],
              },
            },
          ],
        }),
      );
      expect(preview.details).toEqual(['started battle_hidden']);
      const text = previewText(preview);
      expect(text).not.toContain('uncharted');
      expect(text).not.toContain('unknown system');
      expect(text).not.toContain('asteroid');
      expect(text).not.toContain('only-id');
    });

    test('prints sent ship fields and skips omitted ones', () => {
      const preview = formatNotificationPreview(
        note({
          tick: 4,
          updates: [
            {
              event: 'updated',
              battle: {
                battle_id: 'battle_4',
                system_name: 'Sol',
                your_ships: [
                  { name: 'Marlowe' },
                  { kind: 'drone', status: 'fighting', own: true },
                  { name: 'Ada', status: 'left' },
                  { name: 'Bee', kind: 'station' },
                  { id: 'skip-me' },
                  'not-a-ship',
                ],
              },
            },
          ],
        }),
      );
      expect(preview.details).toEqual([
        'updated battle_4 in Sol: Marlowe, (drone, fighting, own), Ada (left), Bee (station)',
      ]);
      expect(previewText(preview)).not.toContain('skip-me');
      expect(previewText(preview)).not.toContain('not-a-ship');
    });

    test('does not drop updates past the default detail cap', () => {
      const updates = Array.from({ length: 8 }, (_, index) => ({
        event: 'updated',
        battle: { battle_id: `battle_${index}`, system_id: '', your_ships: [] },
      }));
      const preview = formatNotificationPreview(note({ tick: 1, updates }), { maxDetails: 1 });
      expect(preview.headline).toBe('8 battle updates (tick 1)');
      expect(preview.details).toEqual(updates.map((update) => `updated ${update.battle.battle_id}`));
      const output = stripAnsi(formatNotification(note({ tick: 1, updates })).join('\n'));
      expect(output).toContain('updated battle_7');
      expect(output).not.toContain('{');
    });

    test('a missing updates array still renders the notification', () => {
      const preview = formatNotificationPreview(note({ tick: 4, updates: { event: 'started' } }));
      expect(preview.headline).toBe('0 battle updates (tick 4)');
      expect(preview.details).toEqual([]);
      expect(previewText(preview)).not.toContain('started');
      expect(formatNotificationPreview(note({})).headline).toBe('0 battle updates');
    });
  });

  describe('OpenAPI NotificationPayload inventory lock', () => {
    test('every bundled Notification_* msg_type has a preview handler', () => {
      const types = openapiNotificationMsgTypes(loadOpenApiSpec());
      expect(types.length).toBeGreaterThan(0);
      expect(new Set(types).size).toBe(types.length);
      expect(types).toEqual(
        expect.arrayContaining([
          'cloak',
          'battle_alert',
          'battle_feed_update',
          'personnel_update',
          'facility_rent_warning',
          'refueled_by',
          'repaired_by',
          'gift_received',
          'faction_kick',
          'faction_promote',
          'faction_withdraw_invite',
          'pathfinder_storm',
          'location_update',
          'exchange_fill',
        ]),
      );
      expect(types.filter((t) => !hasPreviewHandler(t))).toEqual([]);
    });
  });

  describe('shipment_overdue pure preview (0.549 freight late warning)', () => {
    // Field names assumed from ShippingActiveContract / InspectPackageShipment + shipping prose.
    // No Notification_shipment_overdue schema — multi-branch coverage for partial bags.

    test('registers pure PREVIEW_HANDLER for shipment_overdue', () => {
      expect(hasPreviewHandler('shipment_overdue')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('shipment_overdue');
    });

    test('full assumed bag: shipment, destination, ticks left, late fee', () => {
      const preview = formatNotificationPreview({
        type: 'shipment_overdue',
        msg_type: 'shipment_overdue',
        data: {
          shipment_id: 'shipment-late-1',
          destination_name: 'Nova Central',
          ticks_to_recovery_deadline: 2400,
          late_fee_if_delivered_now: 400,
        },
      });
      expect(preview.tag).toBe('FREIGHT OVERDUE');
      expect(preview.severity).toBe('warning');
      expect(preview.headline).toBe(
        'Overdue: shipment shipment-late-1, → Nova Central, 2,400 ticks left, late fee 400 cr',
      );
      expect(preview.details).toEqual([]);
    });

    test('ticks-only bag prefers recovery window over deadline delta', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {
          ticks_to_recovery_deadline: 2865,
          ticks_to_deadline: -15,
        },
      });
      expect(preview.tag).toBe('FREIGHT OVERDUE');
      expect(preview.headline).toBe('Overdue: 2,865 ticks left');
      expect(preview.headline).not.toContain('-15');
    });

    test('recovery-window 0 prints 0 ticks left and does not fall through to a positive deadline', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {
          ticks_to_recovery_deadline: 0,
          ticks_to_deadline: 15,
        },
      });
      expect(preview.headline).toBe('Overdue: 0 ticks left');
    });

    test('message-only bag uses server message when no structured scalars', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {
          message: 'Delivery deadline passed; late fee applies until recovery window ends.',
        },
      });
      expect(preview.tag).toBe('FREIGHT OVERDUE');
      expect(preview.headline).toBe('Delivery deadline passed; late fee applies until recovery window ends.');
    });

    test('message is ignored beside a shipment id', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {
          shipment_id: 's1',
          message: 'Delivery deadline passed; late fee applies until recovery window ends.',
        },
      });
      expect(preview.headline).toBe('Overdue: shipment s1');
      expect(preview.headline).not.toContain('Delivery deadline passed; late fee applies until recovery window ends.');
    });

    test('empty bag last-resort headline (typed, never Policy 5 null fallthrough)', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {},
      });
      expect(preview.tag).toBe('FREIGHT OVERDUE');
      expect(preview.headline).toBe('Freight shipment overdue');
      expectNoDiagnosticTokens(preview.headline);
    });

    test('secondary field aliases still resolve shipment and destination', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {
          contract_id: 'shipment-alias-1',
          destination_base_id: 'nova_central',
          ticks_remaining: 100,
          late_fee: 250,
        },
      });
      expect(preview.headline).toContain('shipment shipment-alias-1');
      expect(preview.headline).toContain('→ nova_central');
      expect(preview.headline).toContain('100 ticks left');
      expect(preview.headline).toContain('late fee 250 cr');
    });

    test('ticks_left alias prints 12 ticks left when it is the only tick field', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {
          ticks_left: 12,
        },
      });
      expect(preview.headline).toBe('Overdue: 12 ticks left');
    });

    test('shipment alias prints the shipment when it is the only id key', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {
          shipment: 'ship-mid',
        },
      });
      expect(preview.headline).toBe('Overdue: shipment ship-mid');
    });

    test('destination alias prints the destination when it is the only destination key', () => {
      const preview = formatNotificationPreview({
        msg_type: 'shipment_overdue',
        data: {
          destination: 'Deep Anchor',
        },
      });
      expect(preview.headline).toBe('Overdue: → Deep Anchor');
    });

    test('table Message matches pure preview (Type stays raw msg_type)', () => {
      const notification = {
        type: 'shipment_overdue',
        msg_type: 'shipment_overdue',
        data: {
          shipment_id: 'shipment-late-1',
          destination_name: 'Nova Central',
          ticks_to_recovery_deadline: 2400,
          late_fee_if_delivered_now: 400,
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe(tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 })));
      expect(message).toContain('Overdue:');
      expect(message).toContain('shipment-late-1');
      expectNoNestedJsonDump(message);
    });
  });

  describe('PR4 table Message via shared preview', () => {
    /** Table Message is always the pure preview pipeline (thin wrapper contract). */
    function expectTableMessageFromPreview(notification: Record<string, unknown>) {
      const fromPreview = tableMessageFromPreview(formatNotificationPreview(notification, { maxLineLength: 120 }));
      expect(formatNotificationMessage(notification)).toBe(fromPreview);
      expectNoNestedJsonDump(fromPreview);
      expectNoDiagnosticTokens(fromPreview);
    }

    const messageSnippetFixtures: Array<{
      name: string;
      notification: Record<string, unknown>;
      snippets: string[];
      absent?: string[];
    }> = [
      {
        name: 'market_update zero items',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: { base_name: 'Empty Dock', tick: 1, items: [] },
        },
        snippets: ['Empty Dock tick 1: 0 item updates'],
        absent: ['Iron Ore ('],
      },
      {
        name: 'market_update single item depth',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_id: 'haven_exchange',
            base_name: 'Haven Exchange',
            tick: 901337,
            items: [
              {
                item_id: 'ore_iron',
                item_name: 'Iron Ore',
                sell_orders: [{ price_each: 12, quantity: 40, source: 'station' }],
                buy_orders: [{ price_each: 9, quantity: 25 }],
              },
            ],
          },
        },
        snippets: [
          'Haven Exchange (haven_exchange) tick 901337: 1 item update',
          'Iron Ore',
          'sell 40 @ 12',
          'buy 25 @ 9',
        ],
        absent: ['Iron Ore ('],
      },
      {
        name: 'market_update single item category',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_id: 'haven_exchange',
            base_name: 'Haven Exchange',
            tick: 901337,
            items: [
              {
                item_id: 'ore_iron',
                item_name: 'Iron Ore',
                category: 'ore',
                sell_orders: [{ price_each: 12, quantity: 40, source: 'station' }],
                buy_orders: [{ price_each: 9, quantity: 25 }],
              },
            ],
          },
        },
        snippets: [
          'Haven Exchange (haven_exchange) tick 901337: 1 item update; Iron Ore (ore) sell 40 @ 12, buy 25 @ 9',
        ],
      },
      {
        name: 'market_update multi item + more',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            tick: 901337,
            items: [
              {
                item_name: 'Iron Ore',
                sell_orders: [
                  { price_each: 12, quantity: 40 },
                  { price_each: 11, quantity: 10 },
                  { price_each: 10, quantity: 5 },
                ],
                buy_orders: [{ price_each: 9, quantity: 25 }],
              },
              { item_id: 'ore_copper', sell_orders: [], buy_orders: [] },
            ],
          },
        },
        snippets: ['2 item updates', 'Iron Ore', 'sell 40 @ 12, 10 @ 11, +1 more', '+1 more'],
        absent: ['Iron Ore ('],
      },
      {
        name: 'market_update multi item first category only',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            tick: 901337,
            items: [
              {
                item_name: 'Iron Ore',
                category: 'ore',
                sell_orders: [
                  { price_each: 12, quantity: 40 },
                  { price_each: 11, quantity: 10 },
                  { price_each: 10, quantity: 5 },
                ],
                buy_orders: [{ price_each: 9, quantity: 25 }],
              },
              { item_id: 'ore_copper', category: 'module', sell_orders: [], buy_orders: [] },
            ],
          },
        },
        snippets: ['Iron Ore (ore)', '+1 more'],
        absent: ['module'],
      },
      {
        name: 'market_update multi item hides later category when first omits it',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            tick: 901337,
            items: [
              {
                item_name: 'Iron Ore',
                sell_orders: [{ price_each: 12, quantity: 40 }],
                buy_orders: [{ price_each: 9, quantity: 25 }],
              },
              { item_id: 'ore_copper', category: 'module', sell_orders: [], buy_orders: [] },
            ],
          },
        },
        snippets: ['Iron Ore sell 40 @ 12, buy 25 @ 9; +1 more'],
        absent: ['Iron Ore (', 'module'],
      },
      {
        name: 'market_update book emptied',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            items: [{ item_name: 'Iron Ore', sell_orders: [], buy_orders: [] }],
          },
        },
        snippets: ['Haven Exchange: 1 item update', 'Iron Ore book emptied'],
        absent: ['Iron Ore ('],
      },
      {
        name: 'market_update book emptied with category',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            items: [{ item_name: 'Iron Ore', category: 'ore', sell_orders: [], buy_orders: [] }],
          },
        },
        snippets: ['Haven Exchange: 1 item update; Iron Ore (ore) book emptied'],
      },
      {
        name: 'market_update blank category is omitted',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            items: [{ item_name: 'Iron Ore', category: '   ', sell_orders: [], buy_orders: [] }],
          },
        },
        snippets: ['Iron Ore book emptied'],
        absent: ['Iron Ore (', '()'],
      },
      {
        name: 'market_update numeric category is omitted',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            items: [{ item_name: 'Iron Ore', category: 4, sell_orders: [], buy_orders: [] }],
          },
        },
        snippets: ['Iron Ore book emptied'],
        absent: ['Iron Ore ('],
      },
      {
        name: 'market_update object category is omitted',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            items: [{ item_name: 'Iron Ore', category: { id: 'ore' }, sell_orders: [], buy_orders: [] }],
          },
        },
        snippets: ['Iron Ore book emptied'],
        absent: ['Iron Ore ('],
      },
      {
        name: 'market_update trimmed category',
        notification: {
          type: 'market',
          msg_type: 'market_update',
          data: {
            base_name: 'Haven Exchange',
            items: [{ item_name: 'Iron Ore', category: ' ore ', sell_orders: [], buy_orders: [] }],
          },
        },
        snippets: ['Iron Ore (ore) book emptied'],
      },
      {
        name: 'crafting_update jobs path',
        notification: {
          type: 'crafting',
          msg_type: 'crafting_update',
          data: {
            tick: 901500,
            jobs: [
              {
                job_id: 'rental-job',
                recipe: 'Power Cell',
                external: true,
                escrowed_credits: 300,
                runs_remaining: 2,
                completed: true,
                output_package_id: 'pkg-9',
                output_package_label: 'Pack',
              },
            ],
          },
        },
        snippets: ['1 job tick 901500', 'Power Cell', 'rental', '300cr escrowed', '2 runs left', 'out Pack (pkg-9)'],
      },
      {
        name: 'crafting_update multi jobs +more',
        notification: {
          type: 'crafting',
          msg_type: 'crafting_update',
          data: {
            tick: 9,
            jobs: [
              { recipe: 'A', runs_remaining: 1 },
              { recipe: 'B', runs_remaining: 2 },
              { recipe: 'C', runs_remaining: 3 },
              { recipe: 'D', runs_remaining: 4 },
            ],
          },
        },
        snippets: ['4 jobs tick 9', 'A, 1 run left', 'B, 2 runs left', 'C, 3 runs left', '+1 more'],
      },
      {
        name: 'crafting_update no-jobs package path',
        notification: {
          type: 'crafting',
          msg_type: 'crafting_update',
          data: {
            message: 'Job completed',
            completed: true,
            tick: 901510,
            output_package_id: 'pkg-solo-1',
            output_package_label: 'Solo Pack',
          },
        },
        snippets: ['Job completed', 'out Solo Pack (pkg-solo-1)', 'tick 901510'],
      },
      {
        name: 'crafting_update no-jobs rental escrow',
        notification: {
          type: 'crafting',
          msg_type: 'crafting_update',
          data: {
            external: true,
            escrowed_credits: 120,
            tick: 9,
          },
        },
        snippets: ['rental facility', '120cr still escrowed', 'tick 9'],
      },
      {
        name: 'crafting_update empty fallback',
        notification: {
          type: 'crafting',
          msg_type: 'crafting_update',
          data: {},
        },
        snippets: ['Crafting update'],
      },
      {
        name: 'crafting_summary full fields',
        notification: {
          type: 'crafting',
          msg_type: 'crafting_summary',
          data: {
            count: 3,
            jobs: 2,
            rental_jobs: 1,
            escrowed_credits: 300,
            latest_tick: 901501,
            latest_message: 'Still running.',
          },
        },
        snippets: [
          '3 crafting progress updates summarized',
          'latest tick 901501',
          '2 active jobs',
          '1 on rented facility',
          '300cr still escrowed',
          // Full string exceeds maxLineLength 120; table Message truncates with ….
        ],
      },
      {
        name: 'crafting_summary count only',
        notification: {
          type: 'crafting',
          msg_type: 'crafting_summary',
          data: { count: 1 },
        },
        snippets: ['1 crafting progress update summarized'],
      },
      {
        name: 'crafting_summary malformed numerics',
        notification: {
          type: 'crafting',
          msg_type: 'crafting_summary',
          data: {
            count: Number.NaN,
            jobs: Number.POSITIVE_INFINITY,
            latest_tick: { bad: true },
            latest_message: { text: 'bad' },
          },
        },
        snippets: ['0 crafting progress updates summarized'],
      },
      {
        name: 'action_result_summary with latest message',
        notification: {
          type: 'action',
          msg_type: 'action_result_summary',
          data: {
            count: 18,
            commands: { jump: 12, undock: 1, storage: 1 },
            latest_tick: 1434000,
            latest_command: 'jump',
            latest_message: 'jumped → Alfirk',
          },
        },
        snippets: [
          '18 action results summarized',
          'jump×12',
          'latest tick 1434000',
          'latest jump',
          'latest: jumped → Alfirk',
        ],
      },
      {
        name: 'action_result_summary without latest message',
        notification: {
          type: 'action',
          msg_type: 'action_result_summary',
          data: {
            count: 2,
            commands: { dock: 2 },
            latest_tick: 10,
            latest_command: 'dock',
          },
        },
        snippets: ['2 action results summarized', 'dock×2', 'latest tick 10', 'latest dock'],
      },
      {
        name: 'system_progress_summary action+destination',
        notification: {
          type: 'system',
          msg_type: 'system_progress_summary',
          data: {
            count: 2,
            actions: { jump: 2 },
            latest_action: 'jump',
            latest_destination: 'grumium',
            latest_arrival_tick: 1433952,
          },
        },
        snippets: ['2 travel progress updates summarized', 'jump×2', 'latest jump → grumium', 'arrival tick 1433952'],
      },
      {
        name: 'system_progress_summary action only',
        notification: {
          type: 'system',
          msg_type: 'system_progress_summary',
          data: {
            count: 1,
            latest_action: 'travel',
          },
        },
        snippets: ['1 travel progress update summarized', 'latest travel'],
      },
      {
        name: 'system_progress_summary destination only',
        notification: {
          type: 'system',
          msg_type: 'system_progress_summary',
          data: {
            count: 4,
            latest_destination: 'alfirk',
          },
        },
        snippets: ['4 travel progress updates summarized', 'latest → alfirk'],
      },
      {
        name: 'ship_commission_complete receipt',
        notification: {
          type: 'system',
          msg_type: 'ship_commission_complete',
          data: {
            tick: 901400,
            commission_id: 'commission-1',
            ship_id: 'ship-42',
            ship_class: 'prospector',
            ship_name: 'Prospector',
            base_id: 'earth_station',
            base_name: 'Earth Station',
          },
        },
        snippets: [
          'Commission commission-1',
          'ship ship-42',
          'Prospector (prospector)',
          'Earth Station (earth_station)',
        ],
      },
    ];

    test.each(messageSnippetFixtures)('Message: $name', ({ notification, snippets, absent }) => {
      expectTableMessageFromPreview(notification);
      const message = formatNotificationMessage(notification);
      for (const snippet of snippets) {
        expect(message).toContain(snippet);
      }
      for (const snippet of absent ?? []) {
        expect(message).not.toContain(snippet);
      }
      if (notification.msg_type === 'market_update') {
        expect(formatNotificationPreview(notification, { maxLineLength: 120 }).details).toEqual([]);
      }
    });

    test('get_notifications fixture non-regressable market/commission/chat Message snippets', () => {
      const rows = getNotificationsFixture.notifications as Array<Record<string, unknown>>;
      for (const notification of rows) {
        expectTableMessageFromPreview(notification);
      }

      const market = rows.find((n) => n.msg_type === 'market_update');
      const commission = rows.find((n) => n.msg_type === 'ship_commission_complete');
      const chat = rows.find((n) => n.msg_type === 'chat_message');
      const system = rows.find((n) => n.msg_type === 'system');
      expect(market).toBeDefined();
      expect(commission).toBeDefined();
      expect(chat).toBeDefined();
      expect(system).toBeDefined();
      if (market === undefined || commission === undefined || chat === undefined || system === undefined) {
        throw new Error('expected market/commission/chat/system rows in get_notifications fixture');
      }

      const marketMsg = formatNotificationMessage(market);
      expect(marketMsg).toContain('Haven Exchange');
      expect(marketMsg).toContain('1 item update');
      expect(marketMsg).toContain('Iron Ore (ore)');
      expect(marketMsg).toContain('sell 40 @ 12');
      expect(marketMsg).toContain('buy 25 @ 9');

      const commissionMsg = formatNotificationMessage(commission);
      expect(commissionMsg).toContain('Commission commission-1');
      expect(commissionMsg).toContain('ship ship-42');
      expect(commissionMsg).toContain('Prospector (prospector)');
      expect(commissionMsg).toContain('Earth Station (earth_station)');

      // Chat pure PREVIEW_HANDLER — non-regressable sender:content form (K11 / K12).
      expect(formatNotificationMessage(chat)).toBe('Ibis: Clear skies over Sol today.');
      expect(formatNotificationMessage(system)).toBe('Server maintenance scheduled.');
    });

    test('residual action_result table Message is compact, never nested JSON', () => {
      const notification = {
        type: 'action_result',
        msg_type: 'action_result',
        timestamp: '2026-07-24T19:05:05.000Z',
        data: {
          command: 'undock',
          tick: 1433948,
          result: {
            message: 'Left berth 3.',
            ship: { id: 'ship-1', name: 'Dust Devil', hull: 130 },
            location: {
              system_name: 'Nova Terra',
              nearby_players: [{ username: 'ILC Knurl' }, { username: 'Cody' }],
              nearby_player_count: 88,
              docked_at: null,
              poi_name: 'Earth Station',
              poi_id: 'earth_station',
            },
            details: { action: 'undock' },
          },
        },
      };

      const message = formatNotificationMessage(notification);
      expect(message).toBe('undock completed (tick 1433948); Left berth 3.');
      expect(message).not.toContain('Undocked at:');
      expect(message).not.toContain('Dust Devil');
      expect(message).not.toContain('ILC Knurl');
      expect(message).not.toContain('"hull"');
      expect(message).not.toContain('nearby_players');
      expect(message).not.toContain('null');
      expectNoNestedJsonDump(message);

      const preview = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.details[0]).toBe('Left berth 3.');
      expect(preview.details.slice(1).some((line) => line.startsWith('Undocked at:'))).toBe(true);

      // Without result.message, compact details scalar still lands in Message.
      const detailsOnly = {
        ...notification,
        data: {
          command: 'jump',
          tick: 99,
          result: {
            ship: { id: 'ship-1', hull: 50 },
            details: { action: 'jump', system: 'alfirk' },
          },
        },
      };
      const detailsMsg = formatNotificationMessage(detailsOnly);
      expect(detailsMsg).toContain('jump completed');
      expect(detailsMsg).toContain('jump → alfirk');
      expectNoNestedJsonDump(detailsMsg);
    });

    test('ship commission receipt without ship name or station', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: 'commission-1',
          ship_id: 'ship-42',
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Commission commission-1 delivered ship ship-42');
      expect(message).not.toContain(', at ');
    });

    test('numeric 0 commission id and ship id print the receipt', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: 0,
          ship_id: 0,
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Commission 0 delivered ship 0');
    });

    test('ship commission receipt when ship name equals its class', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: 'commission-1',
          ship_id: 'ship-42',
          ship_name: 'prospector',
          ship_class: 'prospector',
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Commission commission-1 delivered prospector, ship ship-42');
    });

    test('commission ship name without a ship class', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: 'commission-1',
          ship_id: 'ship-42',
          ship_name: 'Prospector',
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Commission commission-1 delivered Prospector, ship ship-42');
      expect(message).not.toContain('(prospector)');
    });

    test('ship class without a ship name', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: 'commission-1',
          ship_id: 'ship-42',
          ship_class: 'hauler',
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Commission commission-1 delivered hauler, ship ship-42');
    });

    test('count-map truncation lists six command counts and +1 more', () => {
      const notification = {
        type: 'action',
        msg_type: 'action_result_summary',
        data: {
          count: 7,
          commands: { g: 7, f: 6, e: 5, d: 4, c: 3, b: 2, a: 1 },
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('7 action results summarized; g×7, f×6, e×5, d×4, c×3, b×2, +1 more');
    });

    test('blank count-map key is omitted while the positive command count prints', () => {
      const notification = {
        type: 'action',
        msg_type: 'action_result_summary',
        data: {
          count: 4,
          commands: { '   ': 9, jump: 4 },
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('4 action results summarized; jump×4');
      expect(message).not.toContain('×9');
    });

    test('count map omits a zero command count', () => {
      const notification = {
        type: 'action',
        msg_type: 'action_result_summary',
        data: {
          count: 2,
          commands: { jump: 0, dock: 2 },
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('2 action results summarized; dock×2');
      expect(message).not.toContain('jump×0');
    });

    test('count map omits a non-numeric command count', () => {
      const notification = {
        type: 'action',
        msg_type: 'action_result_summary',
        data: {
          count: 2,
          commands: { jump: '12', dock: 2 },
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('2 action results summarized; dock×2');
      expect(message).not.toContain('jump');
    });

    test('commission base id without a base name', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: 'commission-1',
          ship_id: 'ship-42',
          base_id: 'earth_station',
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Commission commission-1 delivered ship ship-42, at earth_station');
    });

    test('commission base name without a base id', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: 'commission-1',
          ship_id: 'ship-42',
          base_name: 'Earth Station',
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Commission commission-1 delivered ship ship-42, at Earth Station');
      expect(message).not.toContain('(');
    });

    test('base name equal to its base id', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: 'commission-1',
          ship_id: 'ship-42',
          base_name: 'sol_station',
          base_id: 'sol_station',
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toBe('Commission commission-1 delivered ship ship-42, at sol_station');
      expect(message).not.toContain('(');
    });

    test('ship_commission without receipt falls through to scalar bag (not JSON)', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: { commission_id: 'commission-only' },
      };
      const message = formatNotificationMessage(notification);
      // Typed handler returns null → Policy 5 scalar bag.
      expect(message).toContain('commission_id=commission-only');
      expectNoNestedJsonDump(message);
      expect(formatNotificationPreview(notification).tag).toBe('SHIP_COMMISSION_COMPLETE');
    });

    test('a blank commission id is absent from the receipt', () => {
      const notification = {
        type: 'system',
        msg_type: 'ship_commission_complete',
        data: {
          commission_id: '   ',
          ship_id: 'ship-42',
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toContain('ship_id=ship-42');
      expect(message).not.toContain('Commission');
    });

    test('inline pure registry uses preview headline for market_update', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        timestamp: '2026-05-18T12:00:00.000Z',
        data: {
          base_name: 'Haven Exchange',
          tick: 901337,
          items: [
            {
              item_name: 'Iron Ore',
              sell_orders: [{ price_each: 12, quantity: 40 }],
              buy_orders: [{ price_each: 9, quantity: 25 }],
            },
          ],
        },
      };
      const preview = formatNotificationPreview(notification);
      const output = stripAnsi(formatNotification(notification).join('\n'));
      expect(output).toContain(`[MARKET] ${preview.headline}`);
      expect(output).toContain('Haven Exchange tick 901337: 1 item update');
      expect(output).not.toContain('Iron Ore (');
      // Table Message matches the same pure headline (no detail fold for market).
      expect(preview.details).toEqual([]);
      expect(formatNotificationMessage(notification)).toBe(preview.headline);
    });

    test('completed crafting job includes 2 runs left, completed', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_update',
        data: {
          jobs: [{ recipe: 'Power Cell', runs_remaining: 2, completed: true }],
        },
      };
      expect(formatNotificationMessage(notification)).toContain('2 runs left, completed');
    });

    test('crafting update with tick 0', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_update',
        data: {
          tick: 0,
          jobs: [{ recipe: 'Power Cell' }],
        },
      };
      expect(formatNotificationMessage(notification)).toContain('tick 0');
    });

    test('market update with tick 0', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: { base_name: 'Empty Dock', tick: 0, items: [] },
      };
      expect(formatNotificationMessage(notification)).toContain('tick 0');
    });

    test('market update with null tick', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: { base_name: 'Haven Exchange', tick: null, items: [] },
      };
      expect(formatNotificationMessage(notification)).toBe('Haven Exchange: 0 item updates');
    });

    test('market update with no station name or id', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: { items: [] },
      };
      expect(formatNotificationMessage(notification)).toContain('current station');
    });

    test('market update with only base_id', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: { base_id: 'haven_exchange', items: [] },
      };
      expect(formatNotificationMessage(notification)).toBe('haven_exchange: 0 item updates');
      expect(formatNotificationMessage(notification)).not.toContain('current station');
    });

    test('market update with both station name and id', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: { base_name: 'Haven Exchange', base_id: 'haven_exchange', items: [] },
      };
      expect(formatNotificationMessage(notification)).toBe('Haven Exchange (haven_exchange): 0 item updates');
    });

    test('market update with the same station name and id prints once', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: { base_name: 'haven_exchange', base_id: 'haven_exchange', items: [] },
      };
      expect(formatNotificationMessage(notification)).toBe('haven_exchange: 0 item updates');
    });

    test('market update with a blank station name keeps base_id', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: { base_name: '  ', base_id: 'haven_exchange', items: [] },
      };
      expect(formatNotificationMessage(notification)).toBe('haven_exchange: 0 item updates');
      expect(formatNotificationMessage(notification)).not.toContain('current station');
    });

    test('market item with no name or id', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: {
          base_name: 'Haven Exchange',
          items: [{ sell_orders: [], buy_orders: [] }],
        },
      };
      expect(formatNotificationMessage(notification)).toContain('unknown item');
    });

    test('market item with only item_id', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: {
          base_name: 'Haven Exchange',
          items: [{ item_id: 'ore_iron', sell_orders: [], buy_orders: [] }],
        },
      };
      expect(formatNotificationMessage(notification)).toContain('ore_iron book emptied');
    });

    test('crafting summary with one active job', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_summary',
        data: { count: 1, jobs: 1 },
      };
      expect(formatNotificationMessage(notification)).toContain('1 active job');
    });

    test('crafting summary with two rental jobs', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_summary',
        data: { count: 2, rental_jobs: 2 },
      };
      expect(formatNotificationMessage(notification)).toContain('2 on rented facilities');
    });

    test('crafting summary with escrowed_credits 0', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_summary',
        data: { count: 1, escrowed_credits: 0 },
      };
      expect(formatNotificationMessage(notification)).toContain('0cr still escrowed');
    });

    test('missing market depth quantity or price', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: {
          base_name: 'Haven Exchange',
          items: [
            {
              item_name: 'Iron Ore',
              sell_orders: [{ price_each: 12 }, { quantity: 40 }],
            },
          ],
        },
      };
      const message = formatNotificationMessage(notification);
      expect(message).toContain('sell ? @ 12');
      expect(message).toContain('40 @ ?');
    });

    test('zero market depth', () => {
      const notification = {
        type: 'market',
        msg_type: 'market_update',
        data: {
          base_name: 'Haven Exchange',
          items: [
            {
              item_name: 'Iron Ore',
              sell_orders: [{ price_each: 0, quantity: 0 }],
            },
          ],
        },
      };
      expect(formatNotificationMessage(notification)).toContain('0 @ 0');
    });

    test('zero runs remaining', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_update',
        data: {
          jobs: [{ recipe: 'Power Cell', runs_remaining: 0 }],
        },
      };
      expect(formatNotificationMessage(notification)).toContain('0 runs left');
    });

    test('bigint single run', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_update',
        data: {
          jobs: [{ recipe: 'A', runs_remaining: 1n }],
        },
      };
      expect(formatNotificationMessage(notification)).toContain('1 run left');
    });

    test('crafting job with runs_remaining 2n', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_update',
        data: {
          jobs: [{ recipe: 'A', runs_remaining: 2n }],
        },
      };
      expect(formatNotificationMessage(notification)).toContain('2 runs left');
    });

    test('system_progress_summary latest_arrival_tick 0', () => {
      const notification = {
        type: 'system',
        msg_type: 'system_progress_summary',
        data: {
          latest_arrival_tick: 0,
        },
      };
      expect(formatNotificationMessage(notification)).toContain('arrival tick 0');
    });

    test('crafting update with no jobs and tick 0', () => {
      const notification = {
        type: 'crafting',
        msg_type: 'crafting_update',
        data: {
          tick: 0,
        },
      };
      expect(formatNotificationMessage(notification)).toBe('tick 0');
    });
  });

  describe('gift_received pure preview', () => {
    const fullBag = {
      sender: 'Alice',
      sender_id: 'player-alice-9',
      timestamp: '1999-01-01T00:00:00.000Z',
      message: 'thanks for the ore',
      base_id: 'haven_exchange',
      credits: 1500,
      items: [
        { item_id: 'ore_iron', name: 'Iron Ore', quantity: 10 },
        { item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 2 },
      ],
      ships: [
        {
          ship_id: 'ship-uuid-should-hide',
          class_id: 'dust_devil',
          class_name: 'Dust Devil',
          custom_name: 'Manny',
        },
      ],
    };
    const headline =
      'Gift from Alice at haven_exchange — 1500 credits, 2 items: Iron Ore×10, Fuel Cell×2, 1 ship: Dust Devil "Manny"';
    const foldedMessage = `${headline}; Note: thanks for the ore`;
    const printedCell =
      'Gift from Alice at haven_exchange — 1500 credits, 2 items: Iron Ore×10, Fuel Cell×2, 1 ship: Dust Devil "Manny"; Note...';

    function giftNotification(data: Record<string, unknown>): {
      type: string;
      msg_type: string;
      data: Record<string, unknown>;
      timestamp: string;
    } {
      return {
        type: 'trade',
        msg_type: 'gift_received',
        timestamp: '2026-05-18T12:00:00.000Z',
        data,
      };
    }

    test('full bag headline, folded Message, and printed cell', () => {
      const notification = giftNotification(fullBag);
      const preview = formatNotificationPreview(notification);
      expect(hasPreviewHandler('gift_received')).toBe(true);
      expect(preview.tag).toBe('GIFT');
      expect(preview.severity).toBeUndefined();
      expect(preview.omittedHint).toBeUndefined();
      expect(preview.headline).toBe(headline);
      expect(preview.headline.length).toBe(111);
      expect(preview.details).toEqual(['Note: thanks for the ore']);
      expect(preview.headline).not.toContain('player-alice-9');
      expect(preview.headline).not.toContain('1999-01-01');
      expect(preview.headline).not.toContain('ship-uuid-should-hide');
      expect(preview.headline).not.toContain('ore_iron');
      expect(preview.headline).not.toContain('fuel_cell');
      expect(preview.headline).not.toContain('dust_devil');
      expect(preview.headline).not.toContain('Use:');
      expect(preview.details.join('\n')).not.toContain('Use:');
      expect(preview.headline).not.toContain('"item_id"');
      expect(preview.headline).not.toContain('"ship_id"');
      expect(preview.details.join('\n')).not.toContain('"item_id"');
      expect(preview.details.join('\n')).not.toContain('"ship_id"');
      expectNoNestedJsonDump(preview.headline);
      expectNoNestedJsonDump(preview.details.join('\n'));

      const atTableWidth = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(atTableWidth.headline).toBe(headline);
      expect(atTableWidth.headline.endsWith('…')).toBe(false);
      const message = formatNotificationMessage(notification);
      expect(message).toBe(tableMessageFromPreview(atTableWidth));
      expect(message).toBe(foldedMessage);
      expect(message.length).toBe(137);
      expect(message).toContain('thanks for the ore');
      expect(message).not.toContain('"item_id"');
      expect(message).not.toContain('"ship_id"');
      expectNoNestedJsonDump(message);

      const cell = truncateCell(message, 120);
      expect(cell).toBe(printedCell);
      expect(cell).toContain('Dust Devil "Manny"');
      expect(cell).toContain('1500 credits');
      expect(cell.endsWith('Note...')).toBe(true);
      expect(cell).not.toContain('thanks');
    });

    test('75-character note body does not fold into the table Message', () => {
      const note = 'n'.repeat(75);
      const notification = giftNotification({ ...fullBag, message: note });
      const preview = formatNotificationPreview(notification);
      const atTableWidth = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(preview.details).toEqual([`Note: ${note}`]);
      expect(preview.details[0]?.length).toBe(81);
      expect(atTableWidth.details[0]?.length).toBe(81);
      const message = formatNotificationMessage(notification);
      expect(message).toBe(headline);
      expect(message).not.toContain('Note:');
    });

    test('credit-only gift has no station, item, or ship clause', () => {
      const notification = giftNotification({ sender: 'Alice', credits: 1500 });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Gift from Alice — 1500 credits');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain(' at ');
      expect(preview.headline).not.toContain('item');
      expect(preview.headline).not.toContain('ship');
      expect(formatNotificationMessage(notification)).toBe(preview.headline);
    });

    test('credits plus base_id stays a station line without cargo nouns', () => {
      const preview = formatNotificationPreview(
        giftNotification({ sender: 'Alice', base_id: 'haven_exchange', credits: 1500 }),
      );
      expect(preview.headline).toBe('Gift from Alice at haven_exchange — 1500 credits');
      expect(preview.headline).toContain(' at haven_exchange');
      expect(preview.headline).not.toContain('item');
      expect(preview.headline).not.toContain('ship');
      expect(preview.details).toEqual([]);
    });

    test('items at a station with no note have empty details', () => {
      const preview = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          base_id: 'sol_station',
          items: [{ name: 'Iron Ore', item_id: 'ore_iron', quantity: 10 }],
        }),
      );
      expect(preview.headline).toBe('Gift from Alice at sol_station — 1 item: Iron Ore×10');
      expect(preview.details).toEqual([]);
    });

    test('credit-only short note folds and does not invent a station', () => {
      const notification = giftNotification({ sender: 'Alice', credits: 1500, message: 'thanks' });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe('Gift from Alice — 1500 credits');
      expect(preview.details).toEqual(['Note: thanks']);
      const folded = formatNotificationMessage(notification);
      expect(folded).toBe('Gift from Alice — 1500 credits; Note: thanks');
      expect(folded).not.toContain(' at ');
      expect(folded.length).toBeLessThanOrEqual(120);
    });

    test('non-positive or non-numeric credits are omitted', () => {
      for (const credits of [0, -5, 0n, -1n, '1500', '0', '', null]) {
        const preview = formatNotificationPreview(giftNotification({ sender: 'Alice', credits }));
        expect(preview.headline).toBe('Gift from Alice');
        expect(preview.headline).not.toContain('credit');
      }
    });

    test('bigint credits and item quantities stay exact digits', () => {
      const credits = formatNotificationPreview(giftNotification({ sender: 'Alice', credits: 9007199254740993n }));
      expect(credits.headline.startsWith('Gift from Alice — ')).toBe(true);
      expect(credits.headline.replace(/\D/g, '')).toContain('9007199254740993');
      expect(credits.headline).not.toContain('9007199254740992');
      expect(credits.headline).toContain(' credits');
      const verboseCredits = formatNotificationPreview(
        giftNotification({ sender: 'Alice', sender_id: 'player-alice-9', credits: 9007199254740993n }),
        { verbose: true },
      );
      const verboseCreditText = [
        verboseCredits.headline,
        ...verboseCredits.details,
        verboseCredits.omittedHint ?? '',
      ].join('\n');
      expect(verboseCreditText).not.toContain('credits=');
      expect(verboseCredits.headline.replace(/\D/g, '')).toContain('9007199254740993');

      const quantity = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [{ name: 'Iron Ore', item_id: 'ore_iron', quantity: 9007199254740993n }],
        }),
      );
      expect(quantity.headline).toContain('1 item: Iron Ore×');
      expect(quantity.headline.replace(/\D/g, '')).toContain('9007199254740993');
      expect(quantity.headline).not.toContain('9007199254740992');
      expect(quantity.headline).not.toContain('×1');
    });

    test('empty data stays on the typed gift path', () => {
      const preview = formatNotificationPreview(giftNotification({}));
      expect(preview.tag).toBe('GIFT');
      expect(preview.headline).toBe('Gift from Someone');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toBe('notification');
      expect(preview.severity).toBeUndefined();
      expect(preview.omittedHint).toBeUndefined();
      expect(preview.headline).not.toContain('sender=');
    });

    test('empty arrays are omitted from the headline and still hinted when verbose', () => {
      const data = { sender: 'Alice', credits: 1500, items: [], ships: [] };
      const preview = formatNotificationPreview(giftNotification(data));
      expect(preview.headline).toBe('Gift from Alice — 1500 credits');
      expect(preview.headline).not.toContain('item');
      expect(preview.headline).not.toContain('ship');
      expect(preview.omittedHint).toBeUndefined();
      expect(preview.headline).not.toContain('omitted:');

      const verbose = formatNotificationPreview(giftNotification({ items: [], ships: [] }), { verbose: true });
      expect(verbose.headline).toBe('Gift from Someone');
      expect(verbose.headline).not.toContain('item');
      expect(verbose.headline).not.toContain('ship');
      expect(verbose.omittedHint).toBe('omitted: items, ships');
    });

    test('malformed item and ship rows are skipped', () => {
      const preview = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: ['junk', null, { quantity: 5 }, { name: '   ', item_id: '  ' }, { name: { nested: true } }],
          ships: ['nope', null, { class_name: '', class_id: '', ship_id: '' }, { class_name: '  ', class_id: '\n' }],
        }),
      );
      expect(preview.headline).toBe('Gift from Alice');
      expect(preview.headline).not.toContain('item');
      expect(preview.headline).not.toContain('ship');
      expect(preview.headline).not.toContain('[object Object]');
      expect(preview.headline).not.toContain('"item_id"');
      expect(preview.headline).not.toContain('"ship_id"');

      const notArrays = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: { name: 'Iron Ore', quantity: 1 },
          ships: 'Dust Devil',
        }),
      );
      expect(notArrays.headline).toBe('Gift from Alice');
      expect(notArrays.tag).toBe('GIFT');
    });

    test('item label prefers name, then item_id', () => {
      const byName = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [{ name: 'Iron Ore', item_id: 'ore_iron', quantity: 10 }],
        }),
      );
      expect(byName.headline).toBe('Gift from Alice — 1 item: Iron Ore×10');
      expect(byName.headline).not.toContain('ore_iron');
      expect(byName.headline).not.toContain('"item_id"');

      const byId = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [{ name: '', item_id: 'ore_iron', quantity: 3 }],
        }),
      );
      expect(byId.headline).toBe('Gift from Alice — 1 item: ore_iron×3');
      expect(byId.headline).not.toContain('"item_id"');
    });

    test('empty class_name falls back to class_id and omits ship_id', () => {
      const plain = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          ships: [{ class_name: '', class_id: 'dust_devil', ship_id: 'ship-uuid-1' }],
        }),
      );
      expect(plain.headline).toBe('Gift from Alice — 1 ship: dust_devil');
      expect(plain.headline).not.toContain('ship-uuid-1');
      expect(plain.headline).not.toContain('"');
      expect(plain.headline).not.toContain('"ship_id"');

      const named = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          ships: [{ class_name: '', class_id: 'dust_devil', ship_id: 'ship-uuid-1', custom_name: 'Manny' }],
        }),
      );
      expect(named.headline).toBe('Gift from Alice — 1 ship: dust_devil "Manny"');
      expect(named.headline).not.toContain('ship-uuid-1');

      const objectClassName = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          ships: [{ class_name: { nope: true }, class_id: 'hauler', ship_id: 'ship-uuid-2' }],
        }),
      );
      expect(objectClassName.headline).toBe('Gift from Alice — 1 ship: hauler');
      expect(objectClassName.headline).not.toContain('ship-uuid-2');
      expect(objectClassName.headline).not.toContain('[object Object]');
    });

    test('ship_id is the label only when class name and class id are empty', () => {
      const preview = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          ships: [{ class_name: ' ', class_id: '', ship_id: 'ship-uuid-1' }],
        }),
      );
      expect(preview.headline).toBe('Gift from Alice — 1 ship: ship-uuid-1');
      expect(preview.headline).not.toContain('"ship_id"');
    });

    test('missing custom_name does not add quotes', () => {
      for (const ship of [
        { class_name: 'Dust Devil', class_id: 'dust_devil', ship_id: 'ship-1' },
        { class_name: 'Dust Devil', class_id: 'dust_devil', ship_id: 'ship-1', custom_name: '' },
        { class_name: 'Dust Devil', class_id: 'dust_devil', ship_id: 'ship-1', custom_name: '   \n  ' },
      ]) {
        const preview = formatNotificationPreview(giftNotification({ sender: 'Alice', ships: [ship] }));
        expect(preview.headline).toBe('Gift from Alice — 1 ship: Dust Devil');
        expect(preview.headline).not.toContain('"');
        expect(preview.headline).not.toContain('ship-1');
        expect(preview.headline).not.toContain('dust_devil');
      }
    });

    test('quantity 0 keeps the label without a times mark and still counts', () => {
      const alone = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [{ name: 'Iron Ore', item_id: 'ore_iron', quantity: 0 }],
        }),
      );
      expect(alone.headline).toBe('Gift from Alice — 1 item: Iron Ore');
      expect(alone.headline).not.toContain('×');

      const missing = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [{ name: 'Iron Ore', item_id: 'ore_iron' }],
        }),
      );
      expect(missing.headline).toBe('Gift from Alice — 1 item: Iron Ore');
      expect(missing.headline).not.toContain('×');

      const negative = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [{ name: 'Iron Ore', item_id: 'ore_iron', quantity: -3 }],
        }),
      );
      expect(negative.headline).toBe('Gift from Alice — 1 item: Iron Ore');
      expect(negative.headline).not.toContain('×');

      const counted = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [
            { name: 'Iron Ore', item_id: 'ore_iron', quantity: 0 },
            { name: 'Fuel Cell', item_id: 'fuel_cell', quantity: 2 },
          ],
        }),
      );
      expect(counted.headline).toBe('Gift from Alice — 2 items: Iron Ore, Fuel Cell×2');
    });

    test('duplicate item stacks stay in server order', () => {
      const preview = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [
            { name: 'Iron Ore', item_id: 'ore_iron', quantity: 1 },
            { name: 'Iron Ore', item_id: 'ore_iron', quantity: 4 },
          ],
        }),
      );
      expect(preview.headline).toBe('Gift from Alice — 2 items: Iron Ore×1, Iron Ore×4');
    });

    test('ship summary caps at two labels', () => {
      const preview = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          ships: [
            { class_name: 'Dust Devil', class_id: 'dust_devil', ship_id: 's1' },
            { class_name: 'Hauler', class_id: 'hauler', ship_id: 's2' },
            { class_name: 'Skiff', class_id: 'skiff', ship_id: 's3' },
          ],
        }),
      );
      expect(preview.headline).toBe('Gift from Alice — 3 ships: Dust Devil, Hauler, +1 more');
      expect(preview.headline).not.toContain('Skiff');
      expect(preview.headline).not.toContain('s1');
      expect(preview.headline).not.toContain('"');
    });

    test('item summary caps at three labels in server order', () => {
      const preview = formatNotificationPreview(
        giftNotification({
          sender: 'Alice',
          items: [
            { name: 'Water', item_id: 'water', quantity: 1 },
            { name: 'Iron Ore', item_id: 'ore_iron', quantity: 50 },
            { name: 'Fuel Cell', item_id: 'fuel_cell', quantity: 2 },
            { name: 'Copper', item_id: 'ore_copper', quantity: 100 },
          ],
        }),
      );
      expect(preview.headline).toBe('Gift from Alice — 4 items: Water×1, Iron Ore×50, Fuel Cell×2, +1 more');
      expect(preview.headline).not.toContain('Copper');
    });

    test('inline text does not dump nested item or ship ids', () => {
      const notification = giftNotification({
        ...fullBag,
        items: [
          { item_id: 'ore_iron', name: 'Iron Ore', quantity: 10, extra: { id: 'nested', hull: 1 } },
          { item_id: 'fuel_cell', name: 'Fuel Cell', quantity: 2 },
        ],
        ships: [
          {
            ship_id: 'ship-uuid-should-hide',
            class_id: 'dust_devil',
            class_name: 'Dust Devil',
            custom_name: 'Manny',
            extra: { id: 'nested-ship' },
          },
        ],
      });
      const preview = formatNotificationPreview(notification);
      const message = formatNotificationMessage(notification);
      const lines = formatNotification(notification);
      const text = stripAnsi(lines.join('\n'));
      expect(text).toContain('[GIFT]');
      expect(text).not.toContain('[object Object]');
      expect(text).not.toContain('Use:');
      expect(text).not.toContain('player-alice-9');
      expect(text).not.toContain('ship-uuid-should-hide');
      expect(text).not.toContain('omitted:');
      for (const value of [preview.headline, preview.details.join('\n'), message, text]) {
        expect(value).not.toContain('"item_id"');
        expect(value).not.toContain('"ship_id"');
        expectNoNestedJsonDump(value);
      }
    });

    test('long item list is clipped with the preview ellipsis', () => {
      const notification = giftNotification({
        sender: 'Alice',
        base_id: 'haven_exchange',
        items: [
          { name: 'A'.repeat(40), item_id: 'a', quantity: 10 },
          { name: 'B'.repeat(40), item_id: 'b', quantity: 10 },
        ],
      });
      const wide = formatNotificationPreview(notification);
      const narrow = formatNotificationPreview(notification, { maxLineLength: 120 });
      expect(wide.headline.length).toBeGreaterThan(120);
      expect(wide.headline.length).toBeLessThanOrEqual(200);
      expect(wide.headline.endsWith('…')).toBe(false);
      expect(wide.headline).toContain('A'.repeat(40));
      expect(wide.headline).toContain('B'.repeat(40));
      expect(narrow.headline.length).toBeLessThanOrEqual(120);
      expect(narrow.headline.startsWith('Gift from')).toBe(true);
      expect(narrow.headline.endsWith('…')).toBe(true);
      expect(narrow.headline).not.toContain('...');
      expect(narrow.headline).toContain(' at haven_exchange');
    });

    test('default preview has no omitted hint; verbose keeps the item summary', () => {
      const data = {
        sender: 'Alice',
        items: [{ name: 'Iron Ore', item_id: 'ore_iron', quantity: 10, extra: { nested: true } }],
      };
      const preview = formatNotificationPreview(giftNotification(data));
      expect(preview.omittedHint).toBeUndefined();
      expect(preview.headline).toContain('1 item: Iron Ore×10');
      expect(preview.headline).not.toContain('"item_id"');
      expect(JSON.stringify(preview)).not.toContain('omitted:');

      const verbose = formatNotificationPreview(giftNotification(data), { verbose: true });
      expect(verbose.headline).toContain('1 item: Iron Ore×10');
      expect(verbose.headline).not.toContain('"item_id"');
      expect(verbose.details.join('\n')).not.toContain('"item_id"');
      expectNoNestedJsonDump(verbose.headline);
    });

    test('newlines in sender, station, note, and labels stay on one line', () => {
      const notification = giftNotification({
        sender: 'Alice\nBob',
        base_id: 'haven_exchange\nsecret',
        message: 'thanks\nfor real',
        credits: 1500,
        items: [{ name: 'Iron Ore\nHidden', item_id: 'ore\niron', quantity: 10 }],
        ships: [
          {
            class_name: 'Dust Devil\nHidden',
            class_id: 'dust\ndevil',
            ship_id: 'ship\n1',
            custom_name: 'Manny\nExtra',
          },
        ],
      });
      const preview = formatNotificationPreview(notification);
      expect(preview.headline).toBe(
        'Gift from Alice at haven_exchange — 1500 credits, 1 item: Iron Ore×10, 1 ship: Dust Devil "Manny"',
      );
      expect(preview.details).toEqual(['Note: thanks']);
      expect(preview.headline).not.toContain('Bob');
      expect(preview.headline).not.toContain('secret');
      expect(preview.headline).not.toContain('Hidden');
      expect(preview.headline).not.toContain('Extra');
      expect(preview.headline.includes('\n')).toBe(false);
      expect(preview.details.every((line) => !line.includes('\n'))).toBe(true);
      const message = formatNotificationMessage(notification);
      expect(message.includes('\n')).toBe(false);
      expect(message).not.toContain('Bob');
      expect(message).toContain('Note: thanks');

      const lines = formatNotification(notification);
      expect(lines.every((line) => !line.includes('\n') && !line.includes('\r'))).toBe(true);

      const blankSender = formatNotificationPreview(giftNotification({ sender: '\nAlice', credits: 1500 }));
      expect(blankSender.headline).toBe('Gift from Someone — 1500 credits');
      const blankNote = formatNotificationPreview(giftNotification({ sender: 'Alice', message: '\nthanks' }));
      expect(blankNote.details).toEqual([]);
      expect(blankNote.headline).toBe('Gift from Alice');
      const blankStation = formatNotificationPreview(
        giftNotification({ sender: 'Alice', base_id: '  \n  ', credits: 1500 }),
      );
      expect(blankStation.headline).toBe('Gift from Alice — 1500 credits');
      expect(blankStation.headline).not.toContain(' at ');
    });
  });

  describe('exchange_fill typed preview', () => {
    function fill(data: Record<string, unknown>) {
      return {
        type: 'trade',
        msg_type: 'exchange_fill',
        timestamp: '2026-05-23T20:00:00.000Z',
        data,
      };
    }

    const fullSell = {
      type: 'sell_filled',
      order_id: 'ord_resting_1',
      base_id: 'haven_exchange',
      item_id: 'ore_iron',
      item_name: 'Iron Ore',
      quantity: 12,
      price_each: 1500,
      total: 18000,
    };
    const fullSellHeadline = 'Sell filled: Iron Ore (ore_iron) x12 @ 1,500cr = 18,000cr at haven_exchange';

    function expectCleanPreview(preview: { headline: string; details: string[] }) {
      const text = [preview.headline, ...preview.details].join('\n');
      expect(text).not.toContain('{');
      expect(text).not.toContain('NaN');
      expect(text).not.toContain('[object Object]');
      expect(text).not.toContain('Use:');
      expect(text).not.toContain('cancel_order');
      expect(preview.headline.includes('\n')).toBe(false);
      expect(preview.details.every((line) => !line.includes('\n'))).toBe(true);
    }

    test('handler is registered and an empty bag stays Exchange order filled', () => {
      expect(hasPreviewHandler('exchange_fill')).toBe(true);
      expect(NOTIFICATION_TYPES).toContain('exchange_fill');
      const preview = formatNotificationPreview(fill({}));
      expect(preview.tag).toBe('FILL');
      expect(preview.severity).toBeUndefined();
      expect(preview.headline).toBe('Exchange order filled');
      expect(preview.details).toEqual([]);
      expect(preview.headline).not.toContain('notification');
      const output = stripAnsi(formatNotification(fill({}), { noTimestamp: true }).join('\n'));
      expect(output).toBe('[FILL] Exchange order filled');
      expect(output).not.toContain('notification');
      expectCleanPreview(preview);
    });

    test.each([
      {
        name: 'full sell',
        data: fullSell,
        headline: fullSellHeadline,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'counterparty after the station',
        data: { ...fullSell, counterparty: 'Mara' },
        headline: `${fullSellHeadline} from Mara`,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'Station Market prints as sent',
        data: { ...fullSell, counterparty: 'Station Market' },
        headline: `${fullSellHeadline} from Station Market`,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'NPC is not rewritten',
        data: { ...fullSell, counterparty: 'NPC' },
        headline: `${fullSellHeadline} from NPC`,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'counterparty whitespace is trimmed',
        data: { ...fullSell, counterparty: '  Station Market  ' },
        headline: `${fullSellHeadline} from Station Market`,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'blank counterparty adds nothing',
        data: { ...fullSell, counterparty: '' },
        headline: fullSellHeadline,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'whitespace counterparty adds nothing',
        data: { ...fullSell, counterparty: '   ' },
        headline: fullSellHeadline,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'non-string counterparty adds nothing',
        data: { ...fullSell, counterparty: 1 },
        headline: fullSellHeadline,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'object counterparty adds nothing',
        data: { ...fullSell, counterparty: { name: 'Mara' } },
        headline: fullSellHeadline,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'null counterparty adds nothing',
        data: { ...fullSell, counterparty: null },
        headline: fullSellHeadline,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'counterparty without a station',
        data: { type: 'sell_filled', quantity: 12, counterparty: 'Mara' },
        headline: 'Sell filled: x12 from Mara',
        details: [],
      },
      {
        name: 'counterparty only',
        data: { counterparty: 'Mara' },
        headline: 'Exchange order filled from Mara',
        details: [],
      },
      {
        name: 'counterparty follows a station-only headline',
        data: { type: 'sell_filled', base_id: 'haven_exchange', counterparty: 'Mara' },
        headline: 'Sell filled at haven_exchange from Mara',
        details: [],
      },
      {
        name: 'boolean counterparty adds nothing',
        data: { ...fullSell, counterparty: false },
        headline: fullSellHeadline,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'full buy with name equal to id',
        data: {
          type: 'buy_filled',
          order_id: 'ord_buy_1',
          base_id: 'earth_station',
          item_id: 'fuel_cell',
          item_name: 'fuel_cell',
          quantity: 1,
          price_each: 10,
          total: 10,
        },
        headline: 'Buy filled: fuel_cell x1 @ 10cr = 10cr at earth_station',
        details: ['order_id=ord_buy_1'],
      },
      {
        name: 'explicit zero amounts',
        data: {
          type: 'sell_filled',
          order_id: 'ord_resting_1',
          base_id: 'haven_exchange',
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          quantity: 0,
          price_each: 0,
          total: 0,
        },
        headline: 'Sell filled: Iron Ore (ore_iron) x0 @ 0cr = 0cr at haven_exchange',
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'quantity only',
        data: { type: 'sell_filled', quantity: 12 },
        headline: 'Sell filled: x12',
        details: [],
      },
      {
        name: 'price only',
        data: { type: 'buy_filled', price_each: 1500 },
        headline: 'Buy filled: @ 1,500cr',
        details: [],
      },
      {
        name: 'total only',
        data: { type: 'sell_filled', total: 18000 },
        headline: 'Sell filled: = 18,000cr',
        details: [],
      },
      {
        name: 'item only',
        data: { type: 'sell_filled', item_name: 'Iron Ore', item_id: 'ore_iron' },
        headline: 'Sell filled: Iron Ore (ore_iron)',
        details: [],
      },
      {
        name: 'no side with full economics',
        data: {
          base_id: 'haven_exchange',
          item_id: 'ore_iron',
          item_name: 'Iron Ore',
          quantity: 12,
          price_each: 1500,
          total: 18000,
        },
        headline: 'Exchange order filled: Iron Ore (ore_iron) x12 @ 1,500cr = 18,000cr at haven_exchange',
        details: [],
      },
      {
        name: 'empty bag',
        data: {},
        headline: 'Exchange order filled',
        details: [],
      },
      {
        name: 'unknown side with item name',
        data: { type: 'partial', item_name: 'Iron Ore' },
        headline: 'partial: Iron Ore',
        details: [],
      },
      {
        name: 'bigint price and total',
        data: {
          type: 'sell_filled',
          item_name: 'Iron Ore',
          item_id: 'ore_iron',
          quantity: 1,
          price_each: 9007199254740993n,
          total: 9007199254740993n,
        },
        headline: 'Sell filled: Iron Ore (ore_iron) x1 @ 9,007,199,254,740,993cr = 9,007,199,254,740,993cr',
        details: [],
      },
      {
        name: 'string quantity is omitted',
        data: { type: 'sell_filled', item_name: 'Iron Ore', item_id: 'ore_iron', quantity: '12' },
        headline: 'Sell filled: Iron Ore (ore_iron)',
        details: [],
      },
      {
        name: 'fractional amounts',
        data: { quantity: 1.5, price_each: 1.5, total: 1.5 },
        headline: 'Exchange order filled: x1.5 @ 1.5cr = 1.5cr',
        details: [],
      },
      {
        name: 'object price is omitted',
        data: { type: 'buy_filled', quantity: 12, price_each: { amount: 1 } },
        headline: 'Buy filled: x12',
        details: [],
      },
      {
        name: 'server total is not recomputed',
        data: {
          type: 'sell_filled',
          item_name: 'Iron Ore',
          item_id: 'ore_iron',
          quantity: 12,
          price_each: 1500,
          total: 999,
        },
        headline: 'Sell filled: Iron Ore (ore_iron) x12 @ 1,500cr = 999cr',
        details: [],
      },
      {
        name: 'reserve bonus sits beside total and is not added',
        data: { ...fullSell, reserve_bonus: 300 },
        headline: 'Sell filled: Iron Ore (ore_iron) x12 @ 1,500cr = 18,000cr reserve 300cr at haven_exchange',
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'reserve bonus 0 prints beside total',
        data: { ...fullSell, reserve_bonus: 0 },
        headline: 'Sell filled: Iron Ore (ore_iron) x12 @ 1,500cr = 18,000cr reserve 0cr at haven_exchange',
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'reserve bonus without total',
        data: { type: 'sell_filled', reserve_bonus: 300 },
        headline: 'Sell filled: reserve 300cr',
        details: [],
      },
      {
        name: 'string reserve bonus is omitted',
        data: { ...fullSell, reserve_bonus: '300' },
        headline: fullSellHeadline,
        details: ['order_id=ord_resting_1'],
      },
      {
        name: 'place only',
        data: { type: 'sell_filled', base_id: 'haven_exchange' },
        headline: 'Sell filled at haven_exchange',
        details: [],
      },
      {
        name: 'blank side is omitted',
        data: { type: '   ', quantity: 12 },
        headline: 'Exchange order filled: x12',
        details: [],
      },
      {
        name: 'non-string side is omitted',
        data: { type: 1, quantity: 12 },
        headline: 'Exchange order filled: x12',
        details: [],
      },
      {
        name: 'negative and bigint zero amounts',
        data: { type: 'sell_filled', quantity: -5, price_each: -5n, total: 0n },
        headline: 'Sell filled: x-5 @ -5cr = 0cr',
        details: [],
      },
      {
        name: 'already-rounded number is not repaired',
        data: {
          type: 'buy_filled',
          price_each: Number('9007199254740993'),
          total: Number('9007199254740993'),
        },
        headline: 'Buy filled: @ 9,007,199,254,740,992cr = 9,007,199,254,740,992cr',
        details: [],
      },
    ])('$name', ({ data, headline, details }) => {
      const preview = formatNotificationPreview(fill(data));
      expect(preview.tag).toBe('FILL');
      expect(preview.severity).toBeUndefined();
      expect(preview.headline).toBe(headline);
      expect(preview.details).toEqual([...details]);
      expectCleanPreview(preview);
    });

    test('folds order_id into the table Message and prints Type exchange_fill', () => {
      const notification = fill(fullSell);
      const atTableWidth = formatNotificationPreview(notification, { maxLineLength: 120 });
      const message = formatNotificationMessage(notification);
      expect(message).toBe(tableMessageFromPreview(atTableWidth));
      expect(message).toBe(`${fullSellHeadline}; order_id=ord_resting_1`);
      expect(message).toContain('; order_id=ord_resting_1');
      const withParty = fill({ ...fullSell, counterparty: 'Mara' });
      expect(formatNotificationMessage(withParty)).toBe(`${fullSellHeadline} from Mara; order_id=ord_resting_1`);

      const inline = stripAnsi(formatNotification(notification, { noTimestamp: true }).join('\n'));
      expect(inline).toBe(`[FILL] ${fullSellHeadline}\n  order_id=ord_resting_1`);
      const stamped = stripAnsi(formatNotification(notification).join('\n'));
      expect(stamped).toMatch(
        /^\[.+\] \[FILL\] Sell filled: Iron Ore \(ore_iron\) x12 @ 1,500cr = 18,000cr at haven_exchange\n {2}order_id=ord_resting_1$/,
      );

      const rendered = renderStructuredResult('get_notifications', getNotificationsExchangeFillFixture);
      const stdout = stripAnsi(rendered.stdout.join('\n'));
      expect(rendered.success).toBe(true);
      expect(stdout).toMatch(/\|\s*exchange_fill\s*\|/);
      expect(stdout).toMatch(/\|\s*Sell filled:/);
      expect(stdout).toContain('; order_id=ord_resting_1');
      expect(stdout).not.toContain('[FILL]');
      expect(stdout).not.toContain('=== Response ===');
    });

    test('FILL uses the same color as TRADE', () => {
      const fillLine = formatNotification(fill(fullSell), { noTimestamp: true })[0] ?? '';
      const tradeLine =
        formatNotification(
          {
            type: 'trade',
            msg_type: 'trade_complete',
            timestamp: '2026-05-23T20:00:00.000Z',
            data: { partner_name: 'Marlowe' },
          },
          { noTimestamp: true },
        )[0] ?? '';
      const fillAt = fillLine.indexOf('[FILL]');
      const tradeAt = tradeLine.indexOf('[TRADE]');
      expect(fillAt).toBeGreaterThan(0);
      expect(tradeAt).toBeGreaterThan(0);
      const yellow = colorsForPlain(false).yellow;
      expect(fillLine.slice(0, fillAt)).toBe(yellow);
      expect(tradeLine.slice(0, tradeAt)).toBe(yellow);
    });

    test('string fields keep the first line and ignore base_name', () => {
      const preview = formatNotificationPreview(
        fill({
          type: 'sell_filled\nignored',
          order_id: 'ord_resting_1\nmore',
          base_id: 'haven_exchange\nelsewhere',
          base_name: 'Haven Exchange',
          item_id: 'ore_iron\nextra',
          item_name: 'Iron Ore\nsecret',
          quantity: 12,
          counterparty: '  Mara\nsecret',
        }),
      );
      expect(preview.headline).toBe('Sell filled: Iron Ore (ore_iron) x12 at haven_exchange from Mara');
      expect(preview.details).toEqual(['order_id=ord_resting_1']);
      expect(preview.headline).not.toContain('Haven Exchange');
      expect(preview.headline).not.toContain('secret');
      expect(preview.headline).not.toContain('extra');
      expect(preview.headline).not.toContain('elsewhere');
      expect(preview.headline).not.toContain('ignored');
      expect(preview.details.join('\n')).not.toContain('more');
      expect(preview.headline.includes('\n')).toBe(false);

      const nameOnly = formatNotificationPreview(fill({ type: 'sell_filled', base_name: 'Haven Exchange' }));
      expect(nameOnly.headline).toBe('Sell filled');
      expect(nameOnly.headline).not.toContain('at ');
      expect(nameOnly.details).toEqual([]);

      const numericOrder = formatNotificationPreview(fill({ type: 'sell_filled', order_id: 12, quantity: 12 }));
      expect(numericOrder.headline).toBe('Sell filled: x12');
      expect(numericOrder.details).toEqual([]);
    });
  });
});

describe('shared offline collapsed and ship count lines', () => {
  test('formatOfflineCollapsedText prints finite numbers only, including 0 and negatives', () => {
    expect(formatOfflineCollapsedText(undefined)).toBeUndefined();
    expect(formatOfflineCollapsedText(null)).toBeUndefined();
    expect(formatOfflineCollapsedText('')).toBeUndefined();
    expect(formatOfflineCollapsedText('4')).toBeUndefined();
    expect(formatOfflineCollapsedText(Number.NaN)).toBeUndefined();
    expect(formatOfflineCollapsedText(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(formatOfflineCollapsedText(Number.NEGATIVE_INFINITY)).toBeUndefined();
    expect(formatOfflineCollapsedText({ count: 4 })).toBeUndefined();
    expect(formatOfflineCollapsedText([4])).toBeUndefined();
    expect(formatOfflineCollapsedText(true)).toBeUndefined();
    expect(formatOfflineCollapsedText(4n)).toBeUndefined();

    expect(formatOfflineCollapsedText(0)).toBe('offline collapsed 0');
    expect(formatOfflineCollapsedText(4)).toBe('offline collapsed 4');
    expect(formatOfflineCollapsedText(-1)).toBe('offline collapsed -1');
    expect(formatOfflineCollapsedText(4.5)).toBe('offline collapsed 4.5');
    expect(formatOfflineCollapsedText(1000)).toBe('offline collapsed 1000');
  });

  test('formatShipCountsLine sorts finite counts and does not treat a non-empty bad map as cleared', () => {
    expect(formatShipCountsLine(undefined)).toBeUndefined();
    expect(formatShipCountsLine(null)).toBeUndefined();
    expect(formatShipCountsLine('sol_earth')).toBeUndefined();
    expect(formatShipCountsLine(4)).toBeUndefined();
    expect(formatShipCountsLine(['sol_earth'])).toBeUndefined();
    expect(formatShipCountsLine([{ sol_earth: 4 }])).toBeUndefined();

    expect(formatShipCountsLine({})).toBe('Ship counts: (cleared)');
    expect(formatShipCountsLine({ sol_earth: 4, sol_belt: 0 })).toBe('Ship counts: sol_belt=0, sol_earth=4');
    expect(formatShipCountsLine({ sol_earth: 4.5, sol_belt: -1 })).toBe('Ship counts: sol_belt=-1, sol_earth=4.5');
    expect(formatShipCountsLine({ poi: 1000 })).toBe('Ship counts: poi=1000');
    expect(formatShipCountsLine({ g: 1, f: 2, e: 3, d: 4, c: 5, b: 6, a: 0 })).toBe(
      'Ship counts: a=0, b=6, c=5, d=4, e=3, f=2, g=1',
    );

    expect(formatShipCountsLine({ sol_earth: '4' })).toBeUndefined();
    expect(formatShipCountsLine({ sol_earth: Number.NaN, sol_belt: Number.POSITIVE_INFINITY })).toBeUndefined();
    expect(formatShipCountsLine({ sol_earth: null, sol_belt: { n: 1 } })).toBeUndefined();
    expect(formatShipCountsLine({ '  ': 4 })).toBeUndefined();
    expect(formatShipCountsLine({ sol_earth: 4, bad: 'x', nan: Number.NaN, '  ': 9 })).toBe('Ship counts: sol_earth=4');
  });
});

describe('notification tag colors', () => {
  test('family maps merge into the static color table', () => {
    expect(TAG_COLORS).toEqual({
      MARKET: 'green',
      CRAFTING: 'green',
      'ACTION RESULT': 'green',
      'ACTION RESULTS': 'green',
      PEACE: 'green',
      FRIEND: 'green',
      MINED: 'green',
      MISSION: 'green',
      OK: 'green',
      RECONNECTED: 'green',
      ARRIVAL: 'green',
      TRANSIT: 'green',
      STATION: 'green',
      'SHIP READY': 'green-bright',
      KILL: 'green-bright',
      CAPTURE: 'green-bright',
      'LEVEL UP': 'green-bright',
      ACHIEVEMENT: 'green-bright',
      'BASE DESTROYED': 'red-bright',
      WAR: 'red-bright',
      DEATH: 'red-bright',
      STRANDED: 'red-bright',
      'ACTION FAILED': 'red-bright',
      ERROR: 'red-bright',
      FACILITY: 'red-bright',
      COMBAT: 'red',
      POLICE: 'red',
      PIRATES: 'red',
      'PIRATE RADIO': 'red',
      BATTLE: 'red',
      ARENA: 'red',
      RAID: 'red',
      SYSTEM: 'magenta',
      LOCATION: 'magenta',
      FACTION: 'magenta',
      TREATY: 'magenta',
      FLEET: 'magenta',
      GIFT: 'magenta',
      'MOBILE BASE': 'magenta',
      'FREIGHT OVERDUE': 'magenta',
      OBSERVATION: 'magenta',
      TRADE: 'yellow',
      FILL: 'yellow',
      HAZARD: 'yellow',
      HOLD: 'yellow',
      STORM: 'yellow',
      SCANNED: 'yellow',
      PILOTLESS: 'yellow',
      QUEUE: 'yellow',
      DEPARTURE: 'yellow',
      PRIZE: 'yellow',
      WARP: 'yellow',
      CLOAK: 'yellow',
      RENT: 'yellow',
      RANCH: 'yellow',
      TIP: 'yellow',
      SCAN: 'cyan',
      VERSION: 'cyan',
      XP: 'cyan',
      PERSONNEL: 'cyan',
      REFUEL: 'cyan',
      REPAIR: 'cyan',
      DRONE: 'blue',
    });
    expect(TAG_PREFIXES).toEqual([{ prefix: 'CHAT', color: 'cyan' }]);
    expect(TAG_COLORS.NOTIFICATION).toBeUndefined();
  });

  test('renderer paints the merged map and leaves unknown tags magenta', () => {
    const at = '2026-05-18T12:00:00.000Z';
    const lines = (notification: { type: string; msg_type: string; timestamp: string; data: unknown }) =>
      formatNotification(notification).join('\n');

    expect(
      lines({
        type: 'chat',
        msg_type: 'chat_message',
        timestamp: at,
        data: { channel: 'local', sender: 'M', content: 'hi' },
      }),
    ).toContain('\x1b[36m[CHAT:local]');
    expect(
      lines({
        type: 'chat',
        msg_type: 'chat_message',
        timestamp: at,
        data: { channel: 'Emergency', sender: 'M', content: 'hi' },
      }),
    ).toContain('\x1b[36m[CHAT:Emergency]');
    expect(lines({ type: 'system', msg_type: 'gift_received', timestamp: at, data: {} })).toContain('\x1b[35m[GIFT]');
    expect(lines({ type: 'system', msg_type: 'faction_mobile_base_update', timestamp: at, data: {} })).toContain(
      '\x1b[35m[MOBILE BASE]',
    );
    expect(lines({ type: 'system', msg_type: 'shipment_overdue', timestamp: at, data: {} })).toContain(
      '\x1b[35m[FREIGHT OVERDUE]',
    );
    expect(lines({ type: 'system', msg_type: 'observation_update', timestamp: at, data: {} })).toContain(
      '\x1b[35m[OBSERVATION]',
    );
    expect(lines({ type: 'system', msg_type: 'error', timestamp: at, data: {} })).toContain('\x1b[31m\x1b[1m[ERROR]');
    expect(lines({ type: 'system', msg_type: 'drone_update', timestamp: at, data: {} })).toContain('\x1b[34m[DRONE]');
    expect(
      lines({
        type: 'system',
        msg_type: 'ship_commission_complete',
        timestamp: at,
        data: {
          tick: 901400,
          commission_id: 'commission-1',
          ship_id: 'ship-42',
          ship_class: 'prospector',
          ship_name: 'Prospector',
          base_id: 'earth_station',
          base_name: 'Earth Station',
        },
      }),
    ).toContain('\x1b[32m\x1b[1m[SHIP READY]');
    expect(lines({ type: 'system', msg_type: 'mystery_beacon', timestamp: at, data: { message: 'ping' } })).toContain(
      '\x1b[35m[MYSTERY_BEACON]',
    );
    expect(
      lines({ type: 'notification', msg_type: 'notification', timestamp: at, data: { message: 'ping' } }),
    ).toContain('\x1b[35m[NOTIFICATION]');
  });
});
