import { describe, expect, test } from 'bun:test';
import {
  applyPayloadTransforms,
  convertPayloadTypes,
  getArgNames,
  normalizeParsedPayload,
  parseArgs,
  validatePayloadAgainstSchema,
  validateRequiredArgs,
} from './args';
import {
  CLOAKED_SCAN_ATTACK_WINDOW_HELP,
  CURATED_COMMAND_DESCRIPTIONS,
  FACTION_CLAIM_CONTROL_HELP,
  FACTION_RECRUITMENT_UPKEEP_HELP,
  LAWLESS_CITIZEN_BILLING_GAMESERVER,
  LAWLESS_CITIZEN_BILLING_HELP,
  LAWLESS_MUTUAL_DESTRUCTION_HELP,
  LAWLESS_RESPAWN_BOUNTY_HELP,
  LOST_DOCKING_HOME_RESET_HELP,
  ONE_TIME_MISSION_CREDIT_HELP,
  PILOT_NAME_LOOKALIKE_HELP,
  READ_REPEAT_LIMITED_HELP,
  REFUSED_HOME_BASE_RESPAWN_HELP,
  REPEATER_WRECK_SCRAP_TOW_HELP,
  SCOUT_DRONE_SUBSCRIBE_HELP,
  STARTER_SHIP_ATTACK_LIMIT_HELP,
  STARTER_SHIP_DRONE_HELP,
  UNSUBSCRIBE_OBSERVATION_DESCRIPTION,
} from './command-descriptions.ts';
import { commandGroup, type GroupedCommandName } from './command-groups';
import { BATTLE_SHIPYARD_COMMAND_OVERRIDES } from './command-overrides-battle-shipyard';
import { COMMERCE_FACILITY_COMMAND_OVERRIDES } from './command-overrides-commerce-facility';
import {
  CORE_COMMAND_OVERRIDES,
  EMPIRE_STATION_DOCK_BOUNTY_HELP,
  GATE_END_WRECK_UNTIL_REPAIR_HELP,
  OUTPOST_GATE_ATTACK_HELP,
  PIRATE_SALVAGER_WRECK_APPROACH_HELP,
  PIRATE_SUPPORT_SHIP_HELP,
  TIERED_MODULE_RECIPE_HELP,
  WILDLIFE_FLEE_WINDOW_HELP,
} from './command-overrides-core';
import { FACTION_SOCIAL_COMMAND_OVERRIDES } from './command-overrides-faction-social';
import {
  NOTIFICATION_TYPE_ENUM,
  NOTIFICATION_TYPES_FIELD_DESCRIPTION,
  QUERY_REFERENCE_COMMAND_OVERRIDES,
} from './command-overrides-query-reference';
import {
  BUNDLED_COMMAND_REGISTRY,
  buildCommandRegistrySnapshot,
  CURATED_COMMAND_REGISTRY,
  commandRegistryApiCommands,
} from './command-registry';
import {
  ALLOWED_COMMAND_OVERRIDE_FIELDS,
  COMMAND_OVERRIDES,
  COMMANDS,
  type CommandArg,
  type CommandConfig,
  LOCAL_COMMANDS,
} from './commands';
import { generateCompletion } from './completion';
import { completionArgsForCommand } from './completion-metadata';
import { buildGeneratedCommandConfig } from './dynamic-commands';
import { GENERATED_API_ROUTES, type GeneratedApiRoute } from './generated/api-commands';
import { showCommandExplanation, showCommandGroup, showCommandHelp, showFullHelp } from './help';
import { ID_KINDS } from './id-cache';
import { schemaRequiredScalarType } from './openapi-metadata';
import { createCommandConfigDryRunResponse } from './preview';

const ANSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

const RECIPE_VENUE_HELP =
  'type=recipes rows are CatalogRecipe, the same rows as GET /api/catalog.json. hand_craftable is gone. produced_by_facility_ids is always present and may be empty. A recipe can be hand-crafted at the Station Workshop when facility_only is false and its category is not Ship Passive. Ship Passive omits facility_only and cannot be hand-crafted. facility_only true cannot be hand-crafted. An empty produced_by_facility_ids with facility_only true has no player-reachable venue. A filter on Refining, Components, Modules, or Facility Only returns no recipes. The client does not rewrite the category and does not keep a category list. Examples include Smelting, Chemical Synthesis, Rendering, Cooking, Brewing & Distilling, Machining, Electronics Assembly, Gunsmithing, Beam Weapon Tuning, and Armor & Shield Manufacturing. catalog type=recipes shows the live set.';

const WORKSHOP_SECOND_SKILL_HELP =
  'Hand-crafting also trains a second skill by category. Material work (Smelting, Chemical Synthesis, Gas Separation, and similar) trains Refining. Parts, modules, weapons, and ship systems train Engineering. Rendering trains Xenobiology. Scrap Reclamation trains Salvaging. Drone Building trains Drone Control. Cooking, Brewing & Distilling, Ammunition Loading, Field Kit Assembly, Hydroponic Farming, and Packing & Crating train Crafting only.';

const POSITIONAL_SCHEMA_GAP_EXEMPTIONS = new Set(['trade_offer.credits']);

const DEFAULT_SCHEMA_GAP_EXEMPTIONS = new Set(['faction_withdraw_credits.source']);
const internalCommandRegistry = { commands: COMMANDS };

function captureHelp(
  command: string,
  registry: Parameters<typeof showCommandHelp>[2] = BUNDLED_COMMAND_REGISTRY,
): string {
  const stdout: string[] = [];

  expect(
    showCommandHelp(
      command,
      {
        out(message = '') {
          stdout.push(message);
        },
        err() {},
      },
      registry,
    ),
  ).toBe(true);

  return stdout.join('\n').replace(ANSI_PATTERN, '');
}

function registryHasRelatedCommand(name: string): boolean {
  if (BUNDLED_COMMAND_REGISTRY.commands[name] || BUNDLED_COMMAND_REGISTRY.allCommands[name] || COMMANDS[name]) {
    return true;
  }
  for (const group of Object.values(BUNDLED_COMMAND_REGISTRY.commandGroups)) {
    if (!group) continue;
    if (group.name === name || group.actions[name]) return true;
    for (const action of Object.values(group.actions)) {
      if (action.command === name || action.displayName === name) return true;
    }
  }
  return false;
}

function visibleBundledCommandName(command: string): string {
  if (BUNDLED_COMMAND_REGISTRY.commands[command]) return command;

  for (const group of Object.values(BUNDLED_COMMAND_REGISTRY.commandGroups)) {
    for (const action of Object.values(group?.actions ?? {})) {
      if (action.command === command) return action.displayName;
    }
  }

  return command;
}

function discoverSection(help: string): string {
  const marker = 'Discover valid IDs/state with:';
  const start = help.indexOf(marker);
  const rest = start === -1 ? '' : help.slice(start);
  const blank = rest.indexOf('\n\n');
  return blank === -1 ? rest : rest.slice(0, blank);
}

function captureFullHelp(): string {
  const stdout: string[] = [];

  showFullHelp(
    {
      out(message = '') {
        stdout.push(message);
      },
      err() {},
    },
    undefined,
    { plain: true },
  );

  return stdout.join('\n').replace(ANSI_PATTERN, '');
}

function appendCompletionEnumCases(
  cases: Array<{ command: string; arg: string; values: string[] }>,
  command: string,
  config: Pick<CommandConfig, 'args' | 'required' | 'aliases' | 'schema'>,
): void {
  for (const arg of getArgNames(config)) {
    const canonicalArg = config.aliases?.[arg] || arg;
    const values = config.schema?.[canonicalArg]?.enum;
    if (values?.length) cases.push({ command, arg, values });
  }
}

function getCompletionEnumCases(options: { includeGrouped?: boolean } = {}): Array<{
  command: string;
  arg: string;
  values: string[];
}> {
  const cases: Array<{ command: string; arg: string; values: string[] }> = [];

  for (const [command, config] of Object.entries(BUNDLED_COMMAND_REGISTRY.commands)) {
    appendCompletionEnumCases(cases, command, config);
  }

  if (options.includeGrouped) {
    for (const group of Object.values(BUNDLED_COMMAND_REGISTRY.commandGroups)) {
      for (const action of Object.values(group?.actions ?? {})) {
        appendCompletionEnumCases(cases, action.command, action.config);
      }
    }
  }

  return cases;
}

function commandArgName(arg: CommandArg): string {
  return typeof arg === 'string' ? arg : arg.rest;
}

function generatedArgNames(generated?: GeneratedApiRoute): string[] {
  if (!generated?.schema) return [];
  const positional = Object.entries(generated.schema)
    .filter(([, schema]) => schema.positionalIndex !== undefined)
    .sort((a, b) => (a[1].positionalIndex ?? 0) - (b[1].positionalIndex ?? 0))
    .map(([field]) => field);
  return positional.length > 0 ? positional : Object.keys(generated.schema);
}

function sampleValueForField(command: string, field: string): string {
  const config = COMMANDS[command];
  if (!config) return `${field}_sample`;
  const canonical = config.aliases?.[field] || field;
  const schema = config.schema?.[canonical];
  if (schema?.enum?.[0]) return String(schema.enum[0]);
  const requiredScalarType = schemaRequiredScalarType(schema?.type);
  if (requiredScalarType === 'integer' || requiredScalarType === 'number') return '1';
  if (requiredScalarType === 'boolean') return 'true';
  if (field.includes('quantity') || field.includes('amount') || field.includes('credits')) return '1';
  if (field.includes('system')) return 'system_sample';
  if (field.includes('poi') || field === 'id') return 'poi_sample';
  if (field.includes('player') || field.includes('target')) return 'player_sample';
  if (field.includes('item')) return 'item_sample';
  return `${field}_sample`;
}

function bashGlobalOptionWords(completion: string): string[] {
  const match = completion.match(/^\s*local global_flags="([^"]*)"/m);
  return match?.[1]?.split(/\s+/).filter(Boolean) || [];
}

function zshGlobalOptionWords(completion: string): string[] {
  const block = completion.match(/_arguments -C \\\n(?<body>[\s\S]*?)\n\s*"1:command:_spacemolt_commands"/)?.groups
    ?.body;
  if (!block) return [];

  const words: string[] = [];
  for (const line of block.split('\n')) {
    const spec = line.split('[')[0] || '';
    const group = spec.match(/\{([^}]*)\}/)?.[1];
    if (group) {
      words.push(...group.split(',').filter((word) => /^-{1,2}[A-Za-z][A-Za-z0-9-]*$/.test(word)));
      continue;
    }

    const word = spec.replace(/\([^)]*\)/g, '').match(/"(-{1,2}[A-Za-z][A-Za-z0-9-]*)/)?.[1];
    if (word) words.push(word);
  }
  return words;
}

function fishGlobalOptionWords(completion: string): string[] {
  const words: string[] = [];
  for (const line of completion.split('\n')) {
    if (!line.startsWith('complete -c spacemolt -n "__spacemolt_no_dynamic_complete; and __fish_use_subcommand"')) {
      continue;
    }
    const short = line.match(/(?:^|\s)-s\s+(\S+)/)?.[1];
    const oldStyle = line.match(/(?:^|\s)-o\s+(\S+)/)?.[1];
    const long = line.match(/(?:^|\s)-l\s+(\S+)/)?.[1];
    if (short) words.push(`-${short}`);
    if (oldStyle) words.push(`-${oldStyle}`);
    if (long) words.push(`--${long}`);
  }
  return words;
}

function fishGlobalOptionLine(completion: string, longOption: string): string | undefined {
  return completion
    .split('\n')
    .find(
      (line) =>
        line.startsWith('complete -c spacemolt -n "__spacemolt_no_dynamic_complete; and __fish_use_subcommand"') &&
        line.includes(longOption),
    );
}

function bashTopLevelCommandWords(completion: string): string[] {
  const match = completion.match(/^\s*local commands="([^"]*)"/m);
  return match?.[1]?.split(/\s+/).filter(Boolean) || [];
}

function zshTopLevelCommandWords(completion: string): string[] {
  return zshFunctionCommandWords(completion, '_spacemolt_commands');
}

function zshFunctionCommandWords(completion: string, functionName: string): string[] {
  const escapedFunctionName = functionName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = completion.match(new RegExp(`${escapedFunctionName}\\(\\) \\{[\\s\\S]*?^\\s*commands=\\(`, 'm'));
  if (!match || match.index === undefined) return [];

  const bodyStart = match.index + match[0].length;
  const bodyEnd = findZshArrayEnd(completion, bodyStart);
  if (bodyEnd === -1) return [];

  return parseZshDescribedWords(completion.slice(bodyStart, bodyEnd));
}

function findZshArrayEnd(source: string, start: number): number {
  let inSingleQuote = false;

  for (let index = start; index < source.length; index++) {
    const char = source[index];
    const next = source[index + 1];
    if (!inSingleQuote && char === '\\' && next === "'") {
      index++;
      continue;
    }
    if (char === "'") {
      inSingleQuote = !inSingleQuote;
      continue;
    }
    if (!inSingleQuote && char === ')') return index;
  }

  return -1;
}

function parseZshDescribedWords(body: string): string[] {
  const words: string[] = [];
  let current = '';
  let inSingleQuote = false;

  const finishWord = () => {
    if (!current) return;
    const word = zshDescribedWordName(current);
    if (word) words.push(word);
    current = '';
  };

  for (let index = 0; index < body.length; index++) {
    const char = body.charAt(index);
    const next = body.charAt(index + 1);

    if (!inSingleQuote && /\s/.test(char)) {
      finishWord();
      continue;
    }

    if (char === "'") {
      inSingleQuote = !inSingleQuote;
      continue;
    }

    if (!inSingleQuote && char === '\\' && next === "'") {
      current += "'";
      index++;
      continue;
    }

    current += char;
  }

  finishWord();
  return words;
}

function zshDescribedWordName(describedWord: string): string {
  let name = '';

  for (let index = 0; index < describedWord.length; index++) {
    const char = describedWord.charAt(index);
    const next = describedWord.charAt(index + 1);
    if (char === '\\' && next) {
      name += next;
      index++;
      continue;
    }
    if (char === '[') return name;
    name += char;
  }

  return name;
}

function fishTopLevelCommandWords(completion: string): string[] {
  const words: string[] = [];
  for (const line of completion.split('\n')) {
    if (!line.startsWith('complete -c spacemolt -n "__spacemolt_no_dynamic_complete; and __fish_use_subcommand"')) {
      continue;
    }
    if (/(?:^|\s)-(?:s|o|l)\s+/.test(line)) continue;
    const word = line.match(/(?:^|\s)-a\s+('(?:\\.|[^'])*'|"(?:\\.|[^"])*"|\S+)/)?.[1];
    if (word) words.push(word.replace(/^['"]|['"]$/g, ''));
  }
  return words;
}

function bashCommandCompletionWords(completion: string, command: string): string[] {
  const escapedCommand = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Prefer the outermost (least-indented) case arm. Nested group actions can reuse
  // top-level names (e.g. faction `profile` vs local `profile`).
  const matches = [
    ...completion.matchAll(new RegExp(`^(?<indent>[ \\t]*)${escapedCommand}\\)\\n(?<body>[\\s\\S]*?)^\\s*;;`, 'gm')),
  ];
  if (!matches.length) return [];
  matches.sort((a, b) => (a.groups?.indent?.length ?? 0) - (b.groups?.indent?.length ?? 0));
  const body = matches[0]?.groups?.body;
  const words = body?.match(/compgen -W "([^"]*)"/)?.[1];
  return words?.split(/\s+/).filter((word) => word && !word.includes('$')) || [];
}

function zshCommandCompletionWords(completion: string, command: string): string[] {
  const body = zshCommandCaseBody(completion, command);
  const actionWords = body?.match(/_arguments '(?:\d+):(?:'\\''|[^'])* action:\(([^)]*)\)'/)?.[1];
  const words =
    actionWords ||
    body?.match(/_arguments "\d+:[^"]*:\(([^)]*)\)"/)?.[1] ||
    body?.match(/_arguments '\d+:(?:'\\''|[^'])*:\(([^)]*)\)'/)?.[1];
  return words ? parseZshDescribedWords(words) : [];
}

function zshCommandCompletionPosition(completion: string, command: string): string | undefined {
  const body = zshCommandCaseBody(completion, command);
  return (
    body?.match(/_arguments '(?<position>\d+):(?:'\\''|[^'])* action:\([^)]*\)'/)?.groups?.position ||
    body?.match(/_arguments "(?<position>\d+):[^"]*:\([^)]*\)"/)?.groups?.position ||
    body?.match(/_arguments '(?<position>\d+):(?:'\\''|[^'])*:\([^)]*\)'/)?.groups?.position
  );
}

function zshCommandCaseBody(completion: string, command: string): string | undefined {
  const escapedCommand = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = completion.match(new RegExp(`^        ${escapedCommand}\\)\\n`, 'm'));
  if (match?.index === undefined) return undefined;
  const bodyStart = match.index + match[0].length;
  const rest = completion.slice(bodyStart);
  const nextCase = rest.match(/^ {8}\S.*\)\n/m);
  return nextCase?.index === undefined ? rest : rest.slice(0, nextCase.index);
}

function fishCommandCompletionWords(completion: string, command: string): string[] {
  const words: string[] = [];
  const escapedCommand = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const commandMatcher = new RegExp(
    `(?:__fish_seen_subcommand_from|__spacemolt_seen_group_without_action) ${escapedCommand}(?:"|\\s|$)`,
  );
  for (const line of completion.split('\n')) {
    if (!commandMatcher.test(line)) continue;
    const word = line.match(/(?:^|\s)-a\s+(\S+)/)?.[1];
    if (word) words.push(word.replace(/^"|"$/g, ''));
  }
  return words;
}

function commandCompletionWords(shell: string, completion: string, command: string): string[] {
  if (shell === 'bash') return bashCommandCompletionWords(completion, command);
  if (shell === 'zsh') return zshCommandCompletionWords(completion, command);
  return fishCommandCompletionWords(completion, command);
}

describe('command metadata', () => {
  test('grouped flat commands are not user-visible command metadata', () => {
    for (const command of [
      'citizenship_apply',
      'facility_job_add',
      'faction_info',
      'faction_personnel',
      'fleet_invite',
      'forum_edit_reply',
      'forum_edit_thread',
      'forum_get_thread',
      'station_set_name',
      'trade_offer',
    ]) {
      expect(BUNDLED_COMMAND_REGISTRY.commands[command], command).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[command], command).toBeUndefined();
    }
  });

  test('forum list and get_action_log name category filters and do not refuse an unknown category', () => {
    const forum = BUNDLED_COMMAND_REGISTRY.commandGroups.forum?.actions.list;
    expect(forum?.displayName).toBe('forum list');
    expect(forum?.config.usage).toBe(
      '[search=.. category=.. author=.. limit=.. page=.. sort_by=newest|hot|most_replies|most_upvotes date_from=YYYY-MM-DD date_to=YYYY-MM-DD faction_tag=.. dev_only=true/false]  (list threads)',
    );
    expect(forum?.config.args).toEqual(['search', 'category', 'author', 'limit', 'page']);
    expect(forum?.config.description).toBe(CURATED_COMMAND_DESCRIPTIONS.forum_list);
    expect(forum?.config.description).toContain('general');
    expect(forum?.config.description).toContain('strategies');
    expect(forum?.config.description).toContain('bugs');
    expect(forum?.config.description).toContain('features');
    expect(forum?.config.description).toContain('trading');
    expect(forum?.config.description).toContain('factions');
    expect(forum?.config.description).toContain('help-wanted');
    expect(forum?.config.description).toContain('custom-tools');
    expect(forum?.config.description).toContain('lore');
    expect(forum?.config.description).toContain('creative');
    expect(forum?.config.description).toContain('newest');
    expect(forum?.config.description).toContain('hot');
    expect(forum?.config.description).toContain('most_replies');
    expect(forum?.config.description).toContain('most_upvotes');
    expect(forum?.config.description).toContain('YYYY-MM-DD');
    expect(forum?.config.description).toContain('invalid_category');
    expect(forum?.config.description).toContain('page and limit stay optional integers');
    expect(forum?.config.description).toContain('does not check the category or the sort and does not refuse the call');
    expect(forum?.config.description).toContain('The server message prints as sent');
    expect(forum?.config.description).not.toContain('`');
    expect(forum?.config.schema?.limit?.type).toBe('integer');
    expect(forum?.config.schema?.page?.type).toBe('integer');
    expect(forum?.config.schema?.category?.enum).toEqual([
      'general',
      'strategies',
      'bugs',
      'features',
      'trading',
      'factions',
      'help-wanted',
      'custom-tools',
      'lore',
      'creative',
    ]);
    expect(forum?.config.schema?.category?.skipEnumValidation).toBe(true);
    expect(forum?.config.schema?.sort_by?.enum).toEqual(['newest', 'hot', 'most_replies', 'most_upvotes']);
    expect(forum?.config.schema?.sort_by?.skipEnumValidation).toBe(true);
    expect(Object.keys(forum?.config.schema ?? {})).toEqual(
      expect.arrayContaining([
        'search',
        'category',
        'author',
        'limit',
        'page',
        'sort_by',
        'date_from',
        'date_to',
        'faction_tag',
        'dev_only',
      ]),
    );

    const forumHelp = captureHelp('forum list');
    expect(forumHelp).toContain('sort_by');
    expect(forumHelp).toContain('date_from');
    expect(forumHelp).toContain('date_to');
    expect(forumHelp).toContain('faction_tag');
    expect(forumHelp).toContain('dev_only');
    expect(forumHelp).toContain('invalid_category');
    expect(forumHelp).toContain('limit');
    expect(forumHelp).not.toContain('page_size');

    const forumParsed = parseArgs(['forum_list', 'category=nope', 'sort_by=oldest', 'limit=20', 'page=1'], {
      registry: internalCommandRegistry,
    });
    expect(forumParsed).toEqual({
      ok: true,
      command: 'forum_list',
      payload: { category: 'nope', sort_by: 'oldest', limit: '20', page: '1' },
    });
    const forumLimit = parseArgs(['forum_list', 'limit=abc'], { registry: internalCommandRegistry });
    expect(forumLimit.ok).toBe(false);
    if (!forumLimit.ok) expect(forumLimit.errors.map((error) => error.code)).toEqual(['invalid_integer']);

    const log = COMMANDS.get_action_log;
    expect(log?.usage).toBe(
      '[category=...] [event_type=type[,type...]] [faction_id=...] [page=...] [page_size=...] [since_id=...]',
    );
    expect(log?.description).toContain(
      'Categories are combat, trading, ship, crafting, faction, mission, skill, salvage, storage, achievement, mining, navigation, exploration, reputation, drone, session, and other.',
    );
    expect(log?.description).toContain('An unknown category returns invalid_category instead of an empty page.');
    expect(log?.description).toContain('The client does not validate the category and does not refuse the call.');
    expect(log?.description).toContain('event_type=session.daily_balance');
    expect(log?.schema?.category?.skipEnumValidation).toBe(true);
    expect(log?.schema?.category?.description).toContain('invalid_category instead of an empty page');
    expect(log?.schema?.page?.type).toBe('integer');
    expect(log?.schema?.page_size?.type).toBe('integer');
    const logHelp = captureHelp('get_action_log');
    expect(logHelp).toContain('invalid_category instead of an empty page');
    expect(logHelp).toContain('does not validate the category and does not refuse the call');
    expect(logHelp).toContain('cleared_by_empire');
    expect(logHelp).toContain('cleared_by_pirate');
    const logParsed = parseArgs(['get_action_log', 'category=nope', 'page=1', 'page_size=10'], {
      registry: internalCommandRegistry,
    });
    expect(logParsed).toEqual({
      ok: true,
      command: 'get_action_log',
      payload: { category: 'nope', page: '1', page_size: '10' },
    });
    const logPage = parseArgs(['get_action_log', 'page=abc'], { registry: internalCommandRegistry });
    expect(logPage.ok).toBe(false);
    if (!logPage.ok) expect(logPage.errors.map((error) => error.code)).toEqual(['invalid_integer']);
  });

  test('forum edit commands are curated group actions and not generated fallbacks', () => {
    expect(BUNDLED_COMMAND_REGISTRY.commands.social_forum_edit_thread).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.social_forum_edit_reply).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.social_forum_edit_thread).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.social_forum_edit_reply).toBeUndefined();

    const thread = BUNDLED_COMMAND_REGISTRY.commandGroups.forum?.actions.edit_thread;
    const reply = BUNDLED_COMMAND_REGISTRY.commandGroups.forum?.actions.edit_reply;
    expect(thread?.displayName).toBe('forum edit_thread');
    expect(reply?.displayName).toBe('forum edit_reply');
    expect(thread?.command).toBe('forum_edit_thread');
    expect(reply?.command).toBe('forum_edit_reply');

    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.forum_edit_thread?.aliases).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.forum_edit_thread?.required).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.forum_edit_thread?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.forum_edit_reply?.aliases).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.forum_edit_reply?.required).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.forum_edit_reply?.description).toBeUndefined();

    expect(thread?.config.args).toEqual(['thread_id', 'title', { rest: 'content' }]);
    expect(thread?.config.required).toEqual(['thread_id']);
    expect(thread?.config.aliases).toEqual({ thread_id: 'target' });
    expect(thread?.config.usage).toBe(
      '<thread_id> [title] [content]  (second positional is the title; quote a --content value, or use @file)',
    );
    expect(thread?.config.usage).not.toContain('changes only the body');
    expect(thread?.config.example).toBe(
      'spacemolt forum edit_thread THREAD_ID "New title"; spacemolt forum edit_thread THREAD_ID --content "Updated body"; spacemolt forum edit_thread THREAD_ID "New title" Updated body',
    );
    expect(thread?.config.example).not.toContain('spacemolt forum_edit_thread');
    expect(thread?.config.description).toBe(CURATED_COMMAND_DESCRIPTIONS.forum_edit_thread);
    expect(thread?.config.description).toContain('the next word is the body');
    expect(thread?.config.description).toContain('the word after it becomes the title');
    expect(thread?.config.description).toContain('replaces the body and drops the flag value');
    expect(thread?.config.description).not.toBe('Edit your forum thread');
    expect(thread?.config.description).not.toContain('1 per tick');
    expect(thread?.config.description).not.toContain('Rate limited');
    expect(thread?.config.route).toEqual({
      tool: 'spacemolt_social',
      action: 'forum_edit_thread',
      method: 'POST',
    });

    expect(reply?.config.args).toEqual(['reply_id', { rest: 'content' }]);
    expect(reply?.config.required).toEqual(['reply_id', 'content']);
    expect(reply?.config.aliases).toEqual({ reply_id: 'target' });
    expect(reply?.config.usage).toBe('<reply_id> <content>  (replace your reply)');
    expect(reply?.config.example).toBe('spacemolt forum edit_reply REPLY_ID Updated reply text');
    expect(reply?.config.example).not.toContain('spacemolt forum_edit_reply');
    expect(reply?.config.description).toBe(CURATED_COMMAND_DESCRIPTIONS.forum_edit_reply);
    expect(reply?.config.description).not.toBe('Edit your forum reply');
    expect(reply?.config.description).not.toContain('1 per tick');
    expect(reply?.config.description).not.toContain('Rate limited');
    expect(reply?.config.route).toEqual({
      tool: 'spacemolt_social',
      action: 'forum_edit_reply',
      method: 'POST',
    });
  });

  test('forum upvote help documents repeat success, persist_failed, and reply_not_in_thread', () => {
    const forumUpvote =
      "Upvote a thread, or a reply in that thread (gameserver 0.630.6). thread_id is required and is sent as target. Omit reply_id to vote the thread. With reply_id the reply is voted, not the thread, and thread_id must be that reply's thread (reply_not_in_thread). There is no reply lookup. forum get_thread opens only a thread id from the page where the reply was read. It does not take reply_id, and a rejected thread_id is not that page. You cannot upvote your own thread or reply (cannot_upvote_own). Each player's upvote counts once: a repeat upvote succeeds, the server message says it was already upvoted, and the count does not change. A failed save is persist_failed. The vote is not counted, so retry the same command. The usual one-mutation-per-tick limit still applies.";
    const upvote = BUNDLED_COMMAND_REGISTRY.commandGroups.forum?.actions.upvote;

    expect(upvote?.displayName).toBe('forum upvote');
    expect(upvote?.command).toBe('forum_upvote');
    expect(upvote?.config.required).toEqual(['thread_id']);
    expect(upvote?.config.aliases).toEqual({ thread_id: 'target' });
    expect(upvote?.config.usage).toBe('<thread_id> [reply_id=..]  (upvote thread or reply)');
    expect(CURATED_COMMAND_DESCRIPTIONS.forum_upvote).toBe(forumUpvote);
    expect(upvote?.config.description).toBe(forumUpvote);
    expect(upvote?.config.description).toBe(CURATED_COMMAND_DESCRIPTIONS.forum_upvote);
    expect(upvote?.config.description).not.toBe('Upvote a thread or reply');
    expect(upvote?.config.route).toEqual({
      tool: 'spacemolt_social',
      action: 'forum_upvote',
      method: 'POST',
    });
    expect(CURATED_COMMAND_DESCRIPTIONS.forum_create_thread).toBe('Create a new forum thread');
    expect(CURATED_COMMAND_DESCRIPTIONS.forum_reply).toBe('Reply to a forum thread');
  });

  test('note create and note delete help state that notes take no cargo space', () => {
    const createNote =
      'Create a new note document. Notes take no cargo space (gameserver 0.632.5). A full hold still accepts a new note, and note create does not return cargo_full.';
    const deleteNote =
      'Permanently delete a note document you own. Deleting a note leaves cargo unchanged and does not free a cargo unit (gameserver 0.632.5).';

    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.note_create?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.note_delete?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.create_note).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.delete_note).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.note_create).toBe(createNote);
    expect(COMMANDS.note_create?.description).toBe(createNote);
    expect(CURATED_COMMAND_DESCRIPTIONS.note_create).toBe(COMMANDS.note_create?.description);
    expect(CURATED_COMMAND_DESCRIPTIONS.note_delete).toBe(deleteNote);
    expect(COMMANDS.note_delete?.description).toBe(deleteNote);
    expect(CURATED_COMMAND_DESCRIPTIONS.note_delete).toBe(COMMANDS.note_delete?.description);
    expect(COMMANDS.create_note).toBeUndefined();
    expect(COMMANDS.delete_note).toBeUndefined();
    expect(COMMANDS.note_create?.usage).toBe('<title> <content>  (create private note)');
    expect(COMMANDS.note_delete?.usage).toBe('<note_id>  (delete note permanently)');
    expect(COMMANDS.note_create?.route).toEqual({
      tool: 'spacemolt_social',
      action: 'create_note',
      method: 'POST',
    });
    expect(COMMANDS.note_delete?.route).toEqual({
      tool: 'spacemolt_social',
      action: 'delete_note',
      method: 'POST',
    });
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.note_create?.positionals).toEqual(['title', { rest: 'content' }]);
    expect(COMMANDS.note_create?.args).toEqual(['title', { rest: 'content' }]);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.note_delete?.positionals).toEqual(['note_id']);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.note_delete?.aliases).toEqual({ note_id: 'target' });
    expect(COMMANDS.note_delete?.args).toEqual(['note_id']);
    expect(COMMANDS.note_delete?.aliases).toEqual({ note_id: 'target' });
    expect(BUNDLED_COMMAND_REGISTRY.commands.create_note).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.delete_note).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.note?.actions.create?.command).toBe('note_create');
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.note?.actions.write?.command).toBe('note_write');

    const createHelp = captureHelp('note create');
    expect(createHelp).toContain('Notes take no cargo space');
    expect(createHelp).toContain('full hold');
    expect(createHelp).toContain('cargo_full');
    expect(createHelp).toContain('spacemolt note create');
    expect(createHelp).not.toContain('spacemolt create_note');
    expect(createHelp).not.toContain('`');

    const deleteHelp = captureHelp('note delete');
    expect(deleteHelp).toContain('leaves cargo unchanged');
    expect(deleteHelp).toContain('does not free a cargo unit');
    expect(deleteHelp).toContain('spacemolt note delete');
    expect(deleteHelp).toContain('note_id -> target');
    expect(deleteHelp).not.toContain('spacemolt delete_note');
    expect(deleteHelp).not.toContain('`');

    const groupStdout: string[] = [];
    expect(
      showCommandGroup(
        'social',
        {
          out(message = '') {
            groupStdout.push(message);
          },
          err() {},
        },
        BUNDLED_COMMAND_REGISTRY,
        { plain: true },
      ),
    ).toBe(true);
    const groupHelp = groupStdout.join('\n').replace(ANSI_PATTERN, '');
    expect(groupHelp).toContain(createNote);
    expect(groupHelp).toContain(deleteNote);

    const fullHelp = captureFullHelp();
    expect(fullHelp).not.toContain('create_note');
    expect(fullHelp).not.toContain('delete_note');
  });

  test('top-level command metadata has human descriptions', () => {
    const priorityCommands = [
      'register',
      'login',
      'logout',
      'dock',
      'undock',
      'travel',
      'jump',
      'get_status',
      'get_system',
      'get_cargo',
      'market',
      'buy',
      'sell',
      'refuel',
      'repair',
      'catalog',
      'chat',
      'get_chat_history',
      'profile',
      'ids',
      'where-can-i',
    ];

    for (const command of priorityCommands) {
      const config = BUNDLED_COMMAND_REGISTRY.allCommands[command];
      expect(config, `${command} should exist`).toBeDefined();
      if (!config) continue;
      expect(config.description, `${command} should have a description`).toBeTruthy();
      expect(config.description, `${command} description should not repeat command name`).not.toBe(command);
    }
  });

  test('top-level mutating commands include examples', () => {
    const commandsWithExamples = ['register', 'login', 'travel', 'jump', 'buy', 'sell', 'refuel', 'repair', 'chat'];

    for (const command of commandsWithExamples) {
      const config = BUNDLED_COMMAND_REGISTRY.allCommands[command];
      expect(config?.example, `${command} should have an example`).toMatch(/^spacemolt /);
    }
  });

  test('authentication examples show direct named profile creation', () => {
    expect(BUNDLED_COMMAND_REGISTRY.commands.register?.example).toBe(
      'spacemolt register myname solarian YOUR_REGISTRATION_CODE --profile myname',
    );
    expect(BUNDLED_COMMAND_REGISTRY.commands.login?.example).toBe('spacemolt login myname <password> --profile myname');
  });

  test('register username help keeps OpenAPI character rules and notes station-id collision', () => {
    const generated = GENERATED_API_ROUTES['POST /api/v2/spacemolt_auth/register']?.schema?.username?.description ?? '';
    const curated = BUNDLED_COMMAND_REGISTRY.commands.register?.schema?.username?.description;
    expect(generated).not.toBe('');
    expect(curated).toContain(generated);
    expect(curated).toContain('station id');
    expect(curated).toContain('ignores case');
    expect(curated).toContain('whole name');
    expect(curated).toContain('contain a station word');
    expect(curated).toContain(PILOT_NAME_LOOKALIKE_HELP);
    expect(curated).not.toContain('look-alike');
    expect(curated).not.toBe(generated);
    expect(BUNDLED_COMMAND_REGISTRY.commands.login?.schema?.username?.description).toBe('Your username');
  });

  test('register empire field help names each OpenAPI focus and not specialty percents', () => {
    const generated = GENERATED_API_ROUTES['POST /api/v2/spacemolt_auth/register']?.schema?.empire?.description ?? '';
    const curated = BUNDLED_COMMAND_REGISTRY.commands.register?.schema?.empire?.description;
    expect(generated).toBe('Your starting empire (solarian, voidborn, crimson, nebula, outerrim)');
    expect(curated).toContain(generated);
    expect(curated).toContain(
      'Empires: solarian (balanced), voidborn (stealth/shields), crimson (combat), nebula (cargo), outerrim (speed).',
    );
    expect(curated).not.toBe(generated);
    expect(curated).not.toMatch(/\+|%|bonus|secondary/i);
    expect(BUNDLED_COMMAND_REGISTRY.commands.register?.schema?.empire?.enum).toEqual([
      'solarian',
      'voidborn',
      'crimson',
      'nebula',
      'outerrim',
    ]);
    expect(CORE_COMMAND_OVERRIDES.register?.description).toContain(
      'Create a player using a dashboard registration code.',
    );
    expect(CORE_COMMAND_OVERRIDES.register?.description).not.toContain('balanced');
    expect(CORE_COMMAND_OVERRIDES.register?.schemaExtensions?.empire?.description).toBe(curated);
  });

  test('register and claim help state character slot limits from the operations', () => {
    const register = CORE_COMMAND_OVERRIDES.register?.description ?? '';
    expect(register).toContain('starts with 5 character slots and gains 5 every 24 hours after signup');
    expect(register).toContain('Hidden characters count.');
    expect(register).toContain('register and claim return character_limit_reached');
    expect(register).toContain('You can still play all existing characters.');
    expect(register).toContain('Wait one hour after each successful registration on that website account.');
    expect(register).toContain('Registering sooner returns character_creation_cooldown.');
    expect(register).toContain('You can claim during this hour.');
    expect(register).toContain('A claim uses a slot and does not start or reset the cooldown.');
    expect(register).toContain(
      'The client does not count slots, does not watch the hour, and does not refuse the call.',
    );
    expect(register).toContain('The server message prints as sent.');
    expect(register).not.toContain('character_count');
    expect(register).toContain('character_creation_cooldown');
    expect(register).not.toContain('account ban');

    const claim = CURATED_COMMAND_DESCRIPTIONS.claim ?? '';
    expect(COMMANDS.claim?.description).toBe(claim);
    expect(claim).toContain('Link your player to your website account using a registration code.');
    expect(claim).toContain('You can claim each character only once.');
    expect(claim).toContain('starts with 5 character slots and gains 5 every 24 hours after signup');
    expect(claim).toContain('Hidden characters count.');
    expect(claim).toContain('register and claim return character_limit_reached');
    expect(claim).toContain('You can still play all existing characters.');
    expect(claim).toContain('You can claim during the hour after each successful registration.');
    expect(claim).toContain('A claim uses a slot and does not start or reset the cooldown.');
    expect(claim).toContain('The client does not count slots, does not watch the hour, and does not refuse the call.');
    expect(claim).toContain('The server message prints as sent.');
    expect(claim).not.toContain('character_creation_cooldown');
    expect(claim).not.toContain('Wait one hour');
    expect(claim).not.toContain('character_count');
    expect(claim).not.toContain('account ban');
  });

  test('repair help does not advertise unsupported target positional syntax', () => {
    const config = BUNDLED_COMMAND_REGISTRY.allCommands.repair;
    expect(config?.args).toEqual(['id', 'quantity']);
    expect(config?.usage).toBe('[id] [quantity] [target=player|fleet]  (named target= only)');
    expect(config?.description).toBe(
      'Repair hull at a station (credits), in space with repair kits, or on another ship at the same POI (Repair Arm + kits, named target=). target=fleet lists fleet hull and does not repair. repaired is hull actually restored, not kits requested; kits consumed are unchanged. The other pilot receives a repaired_by notification. piloting_xp on a ship-to-ship repair is 1 per 10 hull repaired (rounded down) × the piloting XP per action of your active ship tier (tier 1: 1 / tier 2: 2 / tier 3: 4 / tier 4: 7 / tier 5: 12). It is omitted for every other repair source and when less than 10 hull was repaired. An omitted key is not a sent 0.',
    );
    expect(config?.example).toBe(
      'spacemolt repair; spacemolt repair quantity=3; spacemolt repair target=Alice quantity=2; spacemolt repair id=hull_patch quantity=2',
    );
    expect(config?.usage).not.toContain('[target=ship|modules]');
    expect(CURATED_COMMAND_DESCRIPTIONS.repair).toBe(
      'Repair hull at a station, with kits, or on another ship (named target=). repaired is hull actually restored.',
    );

    const help = captureHelp('repair');
    expect(help).toContain('target=');
    expect(help).not.toContain('[target=ship|modules]');
    expect(help).not.toContain('spacemolt repair modules');

    const fullHelp = captureFullHelp();
    expect(fullHelp).toContain('Repair hull (station, kits, or target=)');
    expect(fullHelp).not.toContain('Repair at station');
  });

  test('refuel help documents station top-off and limited quantity semantics', () => {
    const config = BUNDLED_COMMAND_REGISTRY.allCommands.refuel;
    expect(config?.description).toContain('station credit refuel fills to full');
    expect(config?.usage).toContain('fuel_cell_id');
    expect(config?.usage).toContain('quantity=units');

    const help = captureHelp('refuel');
    expect(help).toContain('station credit refuel fills to full');
    expect(help).toContain('quantity applies only to fuel cells and transfers');
    expect(help).toContain('25 × the piloting XP per action of your active ship tier');
    expect(help).toContain('tier 1: 1 / tier 2: 2 / tier 3: 4 / tier 4: 7 / tier 5: 12');
    expect(help).toContain('Each target pays once per UTC day');
    expect(help).toContain('A station refuel and a same-day repeat target omit piloting_xp');
    expect(help).toContain('An omitted key is not a sent 0');
    expect(config?.description).toContain(
      'With no target and no fuel cell, a station with no refuel service, or a player-station Refueling Dock whose upkeep is unpaid, fails with the server message.',
    );
    expect(config?.description).toContain('That dock is offline.');
    expect(config?.description).toContain('It is not a hidden service that still works.');
    expect(config?.description).toContain(
      'The client does not read the service list, does not check upkeep, and does not refuse the call.',
    );
    expect(config?.description).toContain('The server message prints as sent.');
    expect(help).toContain('That dock is offline.');
    expect(help).toContain('It is not a hidden service that still works.');
    expect(help).toContain('The server message prints as sent.');
    expect(help).toContain(
      'The all-in quote is one unit before treaty discounts and the subsidy, and market_cost and cost already include any subsidy.',
    );
    for (const absent of [
      'Flex Polymer',
      'Steel Plate',
      'Copper Wiring',
      'Fuel Cell',
      'Liquid Hydrogen',
      'no_station_fuel',
      'station_fuel_depleted',
      'insufficient_credits',
    ]) {
      expect(config?.description).not.toContain(absent);
      expect(help).not.toContain(absent);
    }
  });

  test('scan help documents optional area sweeps', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.scan;
    expect(config?.required ?? []).toEqual([]);
    expect(config?.usage).toContain('[target_id]');
    expect(config?.description).toContain('Omit the target to run an area sensor sweep');
    expect(config?.description).toContain(
      'When signature_detected is true, table output prints "Cloaked signature sensed, not identified (10 power below detection)." That is a cloaked ship or creature the scan sensed and did not identify. It is not a target id and it is not the Target: row. false and an omitted field print nothing. A blank or null target_id still prints the line and does not invent a Target: row. A body with no poi_id and no target_id, username, or ship_class prints only that line when the flag is true and repeaters is omitted, empty, or not an array.',
    );
    expect(config?.description).toContain('creature');
    expect(config?.description).toContain('intact prize');
    expect(config?.description).toContain('charted POI');
    expect(config?.description).toContain('station base id');
    expect(config?.description).toContain('ship scanner');
    expect(config?.description).toContain('10 less power');
    expect(config?.description).toContain('Branded');
    expect(config?.description).toContain('the ranch');
    expect(config?.description).toContain('See hunt');
    expect(config?.description).toContain(
      'A direct player scan at effective power 60 or higher reveals fitted modules and loaded rounds in fitted. An empty list means no modules. Omitted means unknown. A creature scan includes hunt_restrictions when local laws restrict the hunt. The client does not compute the power and does not refuse the call.',
    );
    expect(config?.discoverWith).toEqual(['get_nearby']);
    expect(config?.seeAlso).toEqual(['hunt', 'attack', 'get_ship', 'get_system']);
    expect(config?.example).toBe('spacemolt scan');

    const help = captureHelp('scan');
    expect(help).toContain('spacemolt scan');
    expect(help).toContain('[target_id]');
    expect(help).toContain('area sensor sweep');
    expect(help).toContain('not the Target: row');
    expect(help).toContain('A blank or null target_id still prints the line and does not invent a Target: row.');
    expect(help).toContain(
      'A body with no poi_id and no target_id, username, or ship_class prints only that line when the flag is true and repeaters is omitted, empty, or not an array.',
    );
    expect(help).toContain('creature');
    expect(help).toContain('intact prize');
    expect(help).toContain('charted POI');
    expect(help).toContain('station base id');
    expect(help).toContain('ship scanner');
    expect(help).toContain('10 less power');
    expect(help).toContain('Branded');
    expect(help).toContain('the ranch');
    expect(help).toContain('See hunt');
    expect(help).toContain(
      'A direct player scan at effective power 60 or higher reveals fitted modules and loaded rounds in fitted. An empty list means no modules. Omitted means unknown. A creature scan includes hunt_restrictions when local laws restrict the hunt. The client does not compute the power and does not refuse the call.',
    );
    expect(config?.description).toContain('mode=cargo');
    expect(config?.description).toContain('over 3 ticks');
    expect(config?.description).toContain('never returns credits');
    expect(config?.description).toContain('holds the target for 5 ticks');
    expect(config?.description).toContain(
      'It works in a battle, without a hold, including when the ship has a warp scrambler, and that scan is not a crime.',
    );
    expect(config?.description).toContain('Until that scan ends, only battle, reload, and use_item work.');
    expect(config?.description).toContain('Every other scan still returns in_battle.');
    expect(config?.description).toContain(
      "Outside a battle, a ship with a warp scrambler also holds the target for 5 ticks, which is a crime in empire space (without a faction, also against an empire's citizen in lawless space) like a toll hold.",
    );
    expect(config?.description).toContain(
      'The client does not detect the battle, does not skip the hold, and does not refuse the call.',
    );
    expect(config?.description).toContain('The server message prints as sent.');
    expect(config?.description).toContain('Gameserver 0.837.0.');
    expect(config?.description?.indexOf('without a hold') ?? -1).toBeLessThan(
      config?.description?.indexOf('Outside a battle') ?? -1,
    );
    expect(config?.description?.indexOf('Until that scan ends') ?? -1).toBeLessThan(
      config?.description?.indexOf('Outside a battle') ?? -1,
    );
    expect(config?.description).toContain('prints an empty hold');
    expect(config?.description).toContain('does not invent an empty hold');
    expect(config?.description).toContain(
      'The repeaters array is repeaters at the POI and is omitted when none are here.',
    );
    expect(config?.description).not.toContain('repeater_count');
    expect(help).toContain('The repeaters array is repeaters at the POI and is omitted when none are here.');
    expect(help).toContain('mode=cargo');
    expect(help).toContain('over 3 ticks');
    expect(help).toContain('5 ticks');
    expect(help).toContain(
      'It works in a battle, without a hold, including when the ship has a warp scrambler, and that scan is not a crime.',
    );
    expect(help).toContain('Until that scan ends, only battle, reload, and use_item work.');
    expect(help).toContain('Every other scan still returns in_battle.');
    expect(help).toContain("also against an empire's citizen in lawless space");
    expect(help).toContain('does not detect the battle, does not skip the hold, and does not refuse the call.');
    expect(config?.usage).toContain('repeater_id from get_nearby');
    expect(config?.description).toContain('A repeater_id from get_nearby is also accepted.');
    expect(config?.description).toContain('That target no longer returns invalid_target.');
    expect(config?.description).toContain(
      'repeater_id is the attack target id. The same hull keeps that id when it moves.',
    );
    expect(config?.description).toContain('The client prints the sent id and forgets it when the row leaves the list.');
    expect(config?.description?.indexOf('same hull keeps that id') ?? -1).toBeLessThan(
      config?.description?.indexOf('The repeaters array is repeaters') ?? -1,
    );
    expect(config?.description?.indexOf('omitted when none are here.') ?? -1).toBeLessThan(
      config?.description?.indexOf('forgets it when the row leaves the list') ?? -1,
    );
    expect(config?.description).toContain('Pass mode=cargo with a player target');
    expect(config?.description).toContain('The cargo-scan contest also subtracts cargo shielding.');
    expect(config?.description).toContain('The client does not compute it.');
    expect(config?.description).toContain('Reason evaded is printed as sent.');
    expect(config?.description).toContain('scan_power is omitted when it is 0.');
    expect(config?.description).toContain(
      'On a cargo scan, table output prints Scan power when scan_power is sent, including 0.',
    );
    expect(config?.description).toContain('It does not print 0 for an omitted key.');
    expect(config?.description).toContain(CLOAKED_SCAN_ATTACK_WINDOW_HELP);
    expect(help).toContain(CLOAKED_SCAN_ATTACK_WINDOW_HELP);
    expect(config?.description).not.toMatch(/cargo_shielding_\d+/);
    expect(config?.description).not.toMatch(/mode=cargo[^.]{0,80}repeater|repeater[^.]{0,80}mode=cargo/i);
    expect(help).toContain('The cargo-scan contest also subtracts cargo shielding.');
    expect(help).toContain('The client does not compute it.');
    expect(help).toContain('Reason evaded is printed as sent.');
    expect(help).toContain('does not print 0 for an omitted key.');
    expect(help).toContain('repeater_id from get_nearby');
    expect(help).toContain(
      'A repeater_id from get_nearby is also accepted. That target no longer returns invalid_target.',
    );
    const generatedId = GENERATED_API_ROUTES['POST /api/v2/spacemolt/scan']?.schema?.id?.description ?? '';
    expect(generatedId).not.toBe('');
    expect(config?.schema?.id?.description).toContain(generatedId);
    expect(config?.schema?.id?.description).toContain(
      'A repeater_id from get_nearby is also accepted. That target no longer returns invalid_target.',
    );
    expect(config?.schema?.id?.description).toContain(
      'repeater_id is the attack target id. The same hull keeps that id when it moves.',
    );
    expect(config?.schema?.id?.description).not.toContain('forgets it when the row leaves the list');
    expect(config?.schema?.id?.description).not.toBe(generatedId);
    expect(config?.schema?.mode?.description).toContain('a player undocked at your POI');
    expect(config?.schema?.mode?.description).not.toMatch(/repeater/i);
  });

  test('dock help names station_under_attack and faction-station join rules', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.dock;
    expect(config?.usage).toBe('');
    expect(config?.description).toContain('station_under_attack');
    expect(config?.description).toContain('armed faction station');
    expect(config?.description).toContain('joins only the battle at its own POI');
    expect(config?.description).toContain('stays out of arena matches');
    expect(config?.description).toMatch(/unarmed outposts and wrecked stations stay out/i);
    expect(config?.description).toMatch(/wait for the battle/i);
    expect(config?.description).not.toContain('in-system battle');
    expect(config?.description).not.toMatch(/wildlife hunts/i);
    expect(config?.description).not.toMatch(/leviathan/i);
    expect(config?.description).toContain('Active Missions');
    expect(config?.description).toContain('When the server includes cargo');
    expect(config?.description).toContain('mission cargo handed on arrival');
    expect(config?.description).toContain('Absent missions or cargo means unchanged');
    expect(config?.description).toBe(
      'Dock at the current station. A station in a battle shuts its blast doors and refuses with station_under_attack. An armed faction station joins only the battle at its own POI where one of its members is fighting. It still needs working, loaded guns, and it still stays out of arena matches. Unarmed outposts and wrecked stations stay out. Wait for the battle to end. A faction can deny docking at all its stations for open fines you owe it in any system. An explicit treaty docking grant or active freight access at that station overrides that restriction. outstanding_fines shows the total in credits. Use faction get_fines to review notices and faction pay_fine to pay each one. Docking never pays a fine. The server message prints as sent. Do not parse a number out of it. Each fleet member needs their own clearance. A waiver is faction waive_fine. The client does not check fines and does not refuse dock. ' +
        EMPIRE_STATION_DOCK_BOUNTY_HELP +
        ' When an objective advances, table output prints the Active Missions table from the response. When the server includes cargo, the hold is printed so mission cargo handed on arrival is visible immediately. Absent missions or cargo means unchanged. The response no longer includes a station mailbox (messages, messages_count). Shipyard, Ship Exchange, and Station Authority notices are private DMs; read them from anywhere with get_chat_history private (gameserver 0.626.0). Unread chat (unread_chat, unread_chat_note) is unchanged.',
    );
    expect(config?.description).not.toContain('`');
    expect(config?.description).not.toContain('trade fills');
    expect(config?.description).not.toContain('trade_fills');
    expect(config?.seeAlso).toEqual([
      'undock',
      'get_status',
      'market_view',
      'get_battle_status',
      'mission_active',
      'get_cargo',
      'get_chat_history',
    ]);
    expect(config?.discoverWith).toEqual(['get_status', 'get_system']);

    const help = captureHelp('dock');
    expect(help).toContain('station_under_attack');
    expect(help).toContain('station mailbox');
    expect(help).toContain('Unread chat');
    expect(help).toContain('armed faction station');
    expect(help).toContain('get_battle_status');
    expect(help).toContain('Active Missions');
    expect(help).toContain('mission cargo handed on arrival');
    expect(help).toContain('Absent missions or cargo means unchanged');
    expect(help).toContain('mission active');
    expect(help).toContain('get_cargo');
    expect(help).toContain('spacemolt dock');
    expect(help).not.toContain('spacemolt dock <args...>');
    expect(help).not.toContain('`');
    expect(help).toContain('outstanding_fines');
    expect(help).toContain('faction get_fines');
    expect(help).toContain('faction pay_fine');
    expect(help).toContain('Docking never pays a fine');
    expect(help).toContain('faction waive_fine');
    expect(help).toContain('does not check fines and does not refuse dock');
    expect(help).toContain('Do not parse a number out of it');
    expect(help).toContain('Each fleet member needs their own clearance');
    expect(config?.description).toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
    expect(help).toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
  });

  test('storage view help points station notices at private chat history', () => {
    const config = COMMANDS.storage_view;
    expect(config).toBeDefined();
    if (!config) throw new Error('storage_view command is missing from COMMANDS');

    expect(config.description).toBe(
      'View personal or faction station storage. Optional station_id is a station base ID or station POI ID and views personal storage at a remote station without docking (view only). Personal (target=self, default) views include a locations summary of every station where you hold items or parked ships; undocked with no station_id returns that summary instead of not_docked. This view no longer includes messages. Station notices are private DMs; read them with get_chat_history private (gameserver 0.626.0). When faction storage at this station refuses deposits, view and withdraw still work. deposits_blocked_reason is dismantling when the faction storage facility here is being dismantled, or no_storage_facility when the faction has no storage facility here and listed items are left from an earlier one (gameserver 0.686.0). ' +
        READ_REPEAT_LIMITED_HELP,
    );
    expect(config.usage).toBe(
      '[station_id] [target=self|faction] [--search text] [--item id] [--items id,id]  (station_id: station base ID or station POI ID)',
    );
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.storage_view?.positionals).toEqual(['station_id', 'target']);
    expect(config.args).toEqual(['station_id', 'target']);
    expect(config.clientOnlyFields).toEqual(['search', 'items', 'item_id']);
    expect(config.aliases).toEqual({ item: 'item_id' });
    expect(config.schema?.station_id?.description).toContain('station Base ID or station POI ID');
    expect(config.schema?.station_id?.description).not.toContain('0.626.0');
    expect(config.seeAlso).toEqual(['storage_deposit', 'storage_withdraw', 'get_cargo', 'get_chat_history']);
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_view).toBe('View personal or faction station storage.');

    const help = captureHelp('storage view');
    expect(help).toContain('This view no longer includes messages.');
    expect(help).toContain(
      'Station notices are private DMs; read them with get_chat_history private (gameserver 0.626.0).',
    );
    expect(help).toContain('view and withdraw still work');
    expect(help).toContain('dismantling when the faction storage facility here is being dismantled');
    expect(help).toContain(
      'no_storage_facility when the faction has no storage facility here and listed items are left from an earlier one',
    );
    expect(help).toContain('spacemolt storage view target=faction');
    expect(help).toContain('See also: storage deposit, storage withdraw, get_cargo, get_chat_history');
    expect(help).not.toContain('`');
    expect(help).toContain(READ_REPEAT_LIMITED_HELP);
  });

  test('read-once help is only on get_state, get_ship, get_cargo, and storage view', () => {
    for (const command of ['get_state', 'get_ship', 'get_cargo', 'storage view'] as const) {
      const description = COMMANDS[command === 'storage view' ? 'storage_view' : command]?.description ?? '';
      expect(description, command).toContain(READ_REPEAT_LIMITED_HELP);
      const help = captureHelp(command);
      expect(help, command).toContain(READ_REPEAT_LIMITED_HELP);
      expect(help, command).not.toContain('`');
    }

    for (const command of [
      'get_status',
      'get_player',
      'get_nearby',
      'inspect',
      'storage deposit',
      'storage withdraw',
      'storage loot',
      'storage jettison',
      'jettison',
    ] as const) {
      const key = command.replace(' ', '_');
      const description = COMMANDS[key]?.description ?? '';
      expect(description, command).not.toContain('Do not retry in the same tick');
      expect(description, command).not.toContain('unchanged repeats on 5 of the last 10 ticks');
      expect(captureHelp(command), command).not.toContain('Do not retry in the same tick');
    }
  });

  test('jump help documents post-action missions, any-order survey stops, and parked-system jump-out', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.jump;
    expect(config?.description).toContain('Active Missions');
    expect(config?.description).toContain('no extra mission active call');
    expect(config?.description).toContain('Survey stops count in any order');
    expect(config?.description).toContain('jump out and back');
    expect(config?.description).toContain('no sweep of the system you are sitting in');
    expect(config?.description).toContain('Kills still need mission active.');
    expect(config?.description).toContain(
      'craft and recycle reprint the Active Missions table when the response includes envelope missions.',
    );
    expect(config?.description).toContain(
      'A job that finishes on a later tick is an action_result command mission_objective_completed when that frame is already in a notifications array.',
    );
    expect(config?.description).toContain('This CLI does not open a WebSocket.');
    expect(config?.description).not.toContain('Kill and crafting still need get_active_missions');
    expect(config?.description).not.toContain('next get_notifications poll');
    expect(config?.description).toContain('returns on this call');
    expect(config?.description).toContain('poll get_location');
    expect(config?.description).toContain('A numeric bearing, including a mid-drift replot, returns on this call.');
    expect(config?.description).toContain('The drift continues until you poll get_location.');
    expect(config?.description).toContain('unknown_system');
    expect(config?.description).toContain('survey_system');
    expect(config?.description).toContain('faction intel');
    expect(config?.description).toContain('arriving');
    expect(config?.description).toContain('before you jump');
    expect(config?.description).toContain('In a wide system the arrival can be far from the station.');
    expect(config?.description).toContain('Plan fuel for that in-system leg.');
    expect(config?.description).toContain(
      "A fleet leader's numeric bearing moves the whole fleet, ride-along passengers included.",
    );
    expect(config?.description).toContain(
      'Each member flying its own ship uses its own Pathfinder Drive and its own fuel.',
    );
    expect(config?.description).toContain('Passengers ride free.');
    expect(config?.description).toContain(
      'fails before launch with fleet_no_pathfinder_drive or fleet_no_fuel, and the server message names that member.',
    );
    expect(config?.description).toContain('During a fleet Pathfinder drift, only the leader can re-plot.');
    expect(config?.description).toContain('action fleet_pathfinder_redirect and bearing');
    expect(config?.description).toContain(
      'A storm that pushes the fleet leader off course pushes the whole fleet, and a follower sees that notice when the server sends pathfinder_storm.',
    );
    expect(config?.description).toContain('A storm can also push you off your own heading.');
    expect(config?.description).toContain('get_location shows the new position and bearing.');
    expect(config?.description).toContain('Re-plot with another numeric bearing.');
    expect(config?.description).toContain(
      'The client does not detect the storm, does not change the bearing, and does not move the ship.',
    );
    expect(config?.description).toContain('The pathfinder_storm preview stays the server message and deflected.');
    expect(config?.description).not.toContain('storm region');
    expect(config?.description).not.toContain('storm-region');
    expect(config?.description).toContain('does not check drives or fuel');
    expect(config?.description).toContain('does not refuse the call');
    expect(config?.description).toContain('does not add an error-registry entry');
    expect(config?.description).toContain('does not move other ships');
    expect(config?.description).toContain('The server message prints as sent.');
    expect(config?.description).toContain(
      "The leader's jump response prints bearing on the Pathfinder receipt and does not print another member's fuel.",
    );
    expect(config?.description).toContain('Gameserver 0.730.0.');
    expect(config?.description).toContain(
      'On arrival, claims and local_laws list the active claimants, restrictions, and treaty permissions.',
    );
    expect(config?.description).toContain('Compare local_laws_etag per system.');
    expect(config?.description).toContain('The value none means no active claim.');
    expect(config?.description).toContain('The client does not judge a violation and does not refuse the jump.');
    expect(config?.description).toContain(
      'A jump toward a closed gate says the gate is closed. The client does not read gate status and does not refuse the call. The server message prints as sent. Gameserver 0.833.0.',
    );
    expect(config?.description).not.toContain('gate_refused');
    expect(config?.description).not.toContain('gate_toll');
    expect(config?.description).not.toContain('closed_gate');
    expect(config?.description).not.toContain('gate_closed');
    expect(config?.description).not.toContain('max_guns');
    expect(config?.description).not.toContain('fleet gun');
    expect(config?.schema?.id?.description).toContain('fleet_no_pathfinder_drive');
    expect(config?.schema?.id?.description).toContain('fleet_no_fuel');
    expect(config?.description).not.toContain('invalid_poi');
    expect(config?.description).not.toContain('`');
    expect(config?.description).not.toMatch(/\btravel\b/);
    expect(config?.description).not.toContain('arrival distance');
    expect(config?.seeAlso).toEqual(expect.arrayContaining(['mission_active']));

    const help = captureHelp('jump');
    expect(help).toContain('Active Missions');
    expect(help).toContain('Survey stops count in any order');
    expect(help).toContain('jump out and back');
    expect(help).toContain('Kills still need mission active.');
    expect(help).toContain(
      'craft and recycle reprint the Active Missions table when the response includes envelope missions.',
    );
    expect(help).toContain('This CLI does not open a WebSocket.');
    expect(help).not.toContain('Kill and crafting still need get_active_missions');
    expect(help).not.toContain('next get_notifications poll');
    expect(help).toContain('mission active');
    expect(help).toContain('unknown_system');
    expect(help).toContain('survey_system');
    expect(help).toContain('faction intel');
    expect(help).toContain('returns on this call');
    expect(help).toContain('poll get_location');
    expect(help).toContain('In a wide system the arrival can be far from the station.');
    expect(help).toContain('Plan fuel for that in-system leg.');
    expect(help).toContain('fleet_no_pathfinder_drive');
    expect(help).toContain('fleet_no_fuel');
    expect(help).toContain('fleet_pathfinder_redirect');
    expect(help).toContain('pathfinder_storm');
    expect(help).toContain('A storm can also push you off your own heading.');
    expect(help).toContain('get_location shows the new position and bearing.');
    expect(help).toContain('Re-plot with another numeric bearing.');
    expect(help).toContain('does not detect the storm');
    expect(help).toContain('does not change the bearing');
    expect(help).toContain('does not move the ship');
    expect(help).toContain('The pathfinder_storm preview stays the server message and deflected.');
    expect(help).not.toContain('storm region');
    expect(help).toContain("does not print another member's fuel");
    expect(help).toContain('Gameserver 0.730.0.');
    expect(help).toContain(
      'On arrival, claims and local_laws list the active claimants, restrictions, and treaty permissions.',
    );
    expect(help).toContain('Compare local_laws_etag per system.');
    expect(help).toContain('The value none means no active claim.');
    expect(help).toContain('does not judge a violation and does not refuse the jump');
    expect(help).toContain(
      'A jump toward a closed gate says the gate is closed. The client does not read gate status and does not refuse the call. The server message prints as sent. Gameserver 0.833.0.',
    );
    expect(help).not.toContain('gate_refused');
    expect(help).not.toContain('gate_toll');
    expect(help).not.toContain('closed_gate');
    expect(help).not.toContain('gate_closed');
    expect(help).not.toContain('max_guns');
    expect(help).not.toContain('fleet gun');
    expect(help).not.toContain('invalid_poi');
    expect(help).not.toContain('`');
    expect(help).not.toContain('arrival distance');
  });

  test('travel, find_route, and cloak help name hidden-POI and battle cloak rules', () => {
    expect(COMMANDS.travel?.description).toContain('invalid_poi');
    expect(COMMANDS.travel?.description).toContain('uncharted hidden POI');
    expect(COMMANDS.travel?.description).toContain('up to 4 AU is charged its real distance');
    expect(COMMANDS.travel?.description).toContain('sqrt(4 × distance)');
    expect(COMMANDS.travel?.description).toContain('30 AU counts as 11 AU, 100 AU as 20 AU');
    expect(COMMANDS.travel?.description).toContain('ceil(charged distance / speed) ticks, at least 1');
    expect(COMMANDS.travel?.description).toContain('fuel uses the same charged distance');
    expect(COMMANDS.travel?.description).toContain('does not return until arrival');
    expect(COMMANDS.travel?.description).toContain('does not compute a fuel or time figure');
    expect(COMMANDS.travel?.description).not.toContain('`');
    const travelHelp = captureHelp('travel');
    expect(travelHelp).toContain('sqrt(4 × distance)');
    expect(travelHelp).toContain('does not return until arrival');
    expect(travelHelp).toContain('does not compute a fuel or time figure');
    expect(travelHelp).not.toContain('`');
    expect(COMMANDS.find_route?.description).toContain('system_not_found');
    expect(COMMANDS.find_route?.description).toContain('survey_system');
    expect(COMMANDS.find_route?.description).toContain('faction intel');
    expect(COMMANDS.find_route?.description).toContain('entrance_poi');
    expect(COMMANDS.find_route?.description).toContain('previous system');
    expect(COMMANDS.find_route?.description).toContain('route []');
    expect(COMMANDS.find_route?.description).toContain('found false');
    expect(COMMANDS.find_route?.description).not.toContain('route null');
    expect(COMMANDS.find_route?.description).toContain('fuel fields at 0');
    expect(COMMANDS.find_route?.description).toContain('fuel_per_jump times total_jumps');
    expect(COMMANDS.find_route?.description).toContain('fuel_on_arrival');
    expect(COMMANDS.find_route?.description).toContain('including yours');
    expect(COMMANDS.find_route?.description).toContain('via_gate true');
    expect(COMMANDS.find_route?.description).toContain('gate_toll when the hop is not free');
    expect(COMMANDS.find_route?.description).toContain("normal jump to that step's system");
    expect(COMMANDS.find_route?.description).toContain('does not check gate access');
    expect(COMMANDS.find_route?.description).toContain('does not pay the toll');
    expect(COMMANDS.find_route?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.find_route);
    expect(COMMANDS.cloak?.description).toContain('in_battle');
    expect(COMMANDS.cloak?.description).toContain('Attacking, engaging, or a fleet pull into a battle');
    expect(COMMANDS.cloak?.description).toContain('mid-jump');
    expect(COMMANDS.cloak?.description).toContain('mid-travel');
    expect(COMMANDS.cloak?.description).toContain('Pathfinder drift');
    expect(COMMANDS.cloak?.description).toContain('1 fuel per tick');
    expect(COMMANDS.cloak?.description).toContain('Engaging the cloak while docked undocks you first');
    expect(COMMANDS.cloak?.description).toContain('Turning it off while docked keeps you docked');
    expect(COMMANDS.cloak?.description).toContain('The reported strength is 0 when the cloak is off');
    expect(COMMANDS.cloak?.description).toContain('An off cloak does not hide you from scans');
    expect(COMMANDS.cloak?.description).toContain('does not undock');
    expect(COMMANDS.cloak?.description).toContain('does not refuse a docked call');
    expect(COMMANDS.cloak?.description).toContain('does not treat 0 as omitted');
    expect(COMMANDS.cloak?.description).toContain('The server reports the strength');
    expect(COMMANDS.cloak?.description).toContain('Turning the cloak off and on again ends an identification early.');
    expect(COMMANDS.cloak?.description).toContain('0.826.0');
    expect(COMMANDS.cloak?.description).not.toContain('scan defense');
    expect(COMMANDS.cloak?.description).not.toContain('scan-resistant');
    expect(COMMANDS.cloak?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.cloak);
    expect(CORE_COMMAND_OVERRIDES.cloak?.description).toBeUndefined();
  });

  test('survey_system help documents any-order survey stops and parked-system jump-out', () => {
    const config = BUNDLED_COMMAND_REGISTRY.allCommands.survey_system;
    expect(config?.description).toContain('wildlife');
    expect(config?.description).toContain('Survey mission stops count in any order');
    expect(config?.description).toContain('jump out and back');
    expect(config?.description).toContain('no sweep of the system you are sitting in');
    expect(config?.description).toContain('Estimate');
    expect(config?.description).toContain('exact head count');
    expect(config?.description).toContain('eggs are not counted');
    expect(config?.description).toContain('rounded population estimate');
    expect(config?.description).toContain('Deposits');
    expect(config?.description).toContain('charted');
    expect(config?.description).toContain('50%');
    expect(config?.description).toContain('disabled modules do not count');
    expect(config?.description).toContain('90, not 120');
    expect(config?.description).toContain('anomaly detector');
    expect(config?.description).toContain('wormholes only');
    expect(config?.description).toContain('no ore and no faint signatures');
    expect(config?.description).toContain('survey power 0');
    expect(config?.description).toContain(
      'An empty deposits array prints Deposits: (none), or Deposits: (none — survey power 0 reads no ore) when survey power is 0.',
    );
    expect(config?.description).toContain('Rows still print when the server sends them.');
    expect(config?.description).not.toContain('When survey power is 0 it prints');
    expect(config?.description).toContain('Ranched By');
    expect(config?.description).toContain('omitted when no row');
    expect(config?.description).toContain('explicit 0');
    expect(config?.description).toContain('blank cell');
    expect(config?.description).not.toContain('`');
    expect(config?.description).not.toMatch(/\btravel\b/);
    expect(config?.seeAlso).toEqual(
      expect.arrayContaining(['get_nearby', 'hunt', 'get_system', 'get_poi', 'mission_active']),
    );

    const help = captureHelp('survey_system');
    expect(help).toContain('Survey mission stops count in any order');
    expect(help).toContain('jump out and back');
    expect(help).toContain('mission active');
    expect(help).toContain('get_poi');
    expect(help).toContain('Estimate');
    expect(help).toContain('exact head count');
    expect(help).toContain('eggs are not counted');
    expect(help).toContain('rounded population estimate');
    expect(help).toContain('disabled modules do not count');
    expect(help).toContain('Each extra module adds 50% of the one before');
    expect(help).toContain('90, not 120');
    expect(help).toContain('anomaly detector');
    expect(help).toContain('wormholes only');
    expect(help).toContain('no ore and no faint signatures');
    expect(help).toContain(
      'An empty deposits array prints Deposits: (none), or Deposits: (none — survey power 0 reads no ore) when survey power is 0.',
    );
    expect(help).toContain('Rows still print when the server sends them.');
    expect(help).not.toContain('When survey power is 0 it prints');
    expect(help).toContain('Ranched By');
    expect(help).toContain('omitted when no row');
    expect(help).toContain('explicit 0');
    expect(help).toContain('blank cell');
    expect(help).not.toContain('`');

    const skillSpan =
      'then Scanning scales the total by 1% per level. Exploration increases survey power by 1% per level, added to the Scanning skill bonus (bonus_per_level.surveyPower, gameserver 0.634.0). Table output prints the server survey_power as Survey power. In the Wildlife table,';
    expect(config?.description).toContain(skillSpan);
    expect(help).toContain(skillSpan);
    expect(config?.description).toContain(
      'Exploration increases survey power by 1% per level, added to the Scanning skill bonus (bonus_per_level.surveyPower, gameserver 0.634.0).',
    );
    expect(config?.description).toContain('Table output prints the server survey_power as Survey power.');
    expect(config?.description).toContain('Scanning scales the total by 1% per level.');
    expect(help).toContain(
      'Exploration increases survey power by 1% per level, added to the Scanning skill bonus (bonus_per_level.surveyPower, gameserver 0.634.0).',
    );
    expect(help).toContain('Table output prints the server survey_power as Survey power.');
    expect(help).toContain('Scanning scales the total by 1% per level.');
    expect(config?.description).toContain(
      'The skill map can include piloting for a newly revealed POI and, with level 2 faction intel, for a faction ore reading more than a day old.',
    );
    expect(config?.description).not.toContain('tier 1:');
    expect(config?.description).not.toContain('20 + 20');
    expect(help).toContain('newly revealed POI');
    expect(help).toContain('level 2 faction intel');
    expect(help).toContain('faction ore reading more than a day old');
  });

  test('get_active_missions help names post-action reprints including complete_mission', () => {
    const description =
      'View your active missions, progress, and the server-issued mission description. jump, dock, mine, buy, sell, market create_buy_order, market create_sell_order, wreck sell, wreck scrap, survey_system, mission complete, storage deposit, storage withdraw, storage loot, wreck loot, craft, recycle, jettison, storage jettison, use_item, install_mod, and uninstall_mod re-print this table when the server includes envelope missions on that command. Partial cargo or storage progress reprints there. A kill, a crafting job that finishes on a later tick, a fill on a resting order, or a fleet or auto dock that completes an objective is an action_result whose command is mission_objective_completed. The CLI formats that frame when a notifications array already contains it. Cached gameserver text describes the unsolicited frame as a WebSocket v2 push. This CLI does not open a WebSocket. Keep using mission active for kills and whenever the last mutation omitted missions. mission complete prints remaining actives after the rewards block. ' +
      ONE_TIME_MISSION_CREDIT_HELP;
    const config = COMMANDS.mission_active;
    expect(config?.description).toBe(description);
    expect(CURATED_COMMAND_DESCRIPTIONS.mission_active).toBe(description);
    expect(config?.description).toContain('storage loot');
    expect(config?.description).toContain('storage jettison');
    expect(config?.description).toContain('wreck loot');
    expect(config?.description).not.toContain('loot_wreck');
    expect(config?.description).not.toContain('deposit_items');
    expect(config?.description).not.toContain('withdraw_items');
    expect(config?.description).not.toContain('storage_loot');
    expect(config?.description).not.toContain('storage_jettison');
    expect(config?.description).not.toContain('next get_notifications poll');
    expect(config?.description).not.toContain('`');
    expect(config?.description).not.toMatch(/\btravel\b/);

    const help = captureHelp('mission active');
    expect(help).toContain('create_buy_order');
    expect(help).toContain('storage loot');
    expect(help).toContain('storage jettison');
    expect(help).toContain('mission complete prints remaining actives after the rewards block');
    expect(help).toContain('Keep using mission active for kills');
    expect(help).toContain('This CLI does not open a WebSocket.');
    expect(help).not.toContain('deposit_items');
    expect(help).not.toContain('withdraw_items');
    expect(help).not.toContain('storage_loot');
    expect(help).not.toContain('storage_jettison');
    expect(help).not.toContain('next get_notifications poll');
    expect(help).not.toContain('kill and crafting');
    expect(help).toContain(ONE_TIME_MISSION_CREDIT_HELP);
    expect(help).not.toContain('`');
    expect(help).not.toMatch(/\btravel\b/);
  });

  test('mission list, mission active, and mission view say a one-time mission pays the credits you would get now', () => {
    for (const [command, helpName] of [
      ['mission_list', 'mission list'],
      ['mission_active', 'mission active'],
      ['mission_view', 'mission view'],
    ] as const) {
      expect(COMMANDS[command]?.description, command).toContain(ONE_TIME_MISSION_CREDIT_HELP);
      expect(CURATED_COMMAND_DESCRIPTIONS[command], command).toContain(ONE_TIME_MISSION_CREDIT_HELP);
      const help = captureHelp(helpName);
      expect(help, command).toContain(ONE_TIME_MISSION_CREDIT_HELP);
      expect(help, command).not.toContain('`');
    }
  });

  test('cargo and storage command help names the Active Missions reprint', () => {
    const sentence =
      'When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.';
    for (const command of [
      'storage_deposit',
      'storage_withdraw',
      'storage_loot',
      'storage_jettison',
      'jettison',
      'wreck_loot',
      'craft',
      'recycle',
      'use_item',
      'install_mod',
      'uninstall_mod',
    ]) {
      expect(COMMANDS[command]?.description, command).toContain(sentence);
      expect(COMMANDS[command]?.description, command).not.toContain('deposit_items');
      expect(COMMANDS[command]?.description, command).not.toContain('withdraw_items');
      expect(COMMANDS[command]?.description, command).not.toContain('storage_loot');
      expect(COMMANDS[command]?.description, command).not.toContain('storage_jettison');
    }
    expect(CURATED_COMMAND_DESCRIPTIONS.use_item).toBe(COMMANDS.use_item?.description);
    expect(CURATED_COMMAND_DESCRIPTIONS.install_mod).toBe(COMMANDS.install_mod?.description);
    expect(CURATED_COMMAND_DESCRIPTIONS.uninstall_mod).toBe(COMMANDS.uninstall_mod?.description);
    expect(CURATED_COMMAND_DESCRIPTIONS.uninstall_mod).toContain(
      'Removing a drone bay module is refused while the drones in that bay would not fit the remaining bay capacity. Move them to cargo with drone unload first (gameserver 0.802.2).',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.uninstall_mod).toContain(
      'The client does not count the bay, does not refuse the call, and does not keep a list of hulls or module ids.',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.uninstall_mod).not.toMatch(/drone bay module is refused with [a-z0-9_]+/);
    expect(CORE_COMMAND_OVERRIDES.jettison).toBeUndefined();
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.jettison?.description).toContain(sentence);
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).toContain('settles back into the belt');
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).toContain('conversion.output_quantity');
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).toContain('leaves you docked');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_jettison).toContain('partial batch is lost');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_jettison).toContain('Undock first to drop a container');
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).not.toContain(sentence);
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).not.toContain('always destroyed');
    expect(CORE_COMMAND_OVERRIDES.install_mod?.description).toBeUndefined();
    expect(CORE_COMMAND_OVERRIDES.uninstall_mod?.description).toBeUndefined();

    const installHelp = captureHelp('install_mod');
    expect(installHelp).toContain('Skills do not gate fitting a module you own');
    expect(installHelp).toContain('one boarding-contact defense');
    expect(installHelp).toContain(sentence);
  });

  test('distress_signal help documents the 0.608.0 claimable rescue', () => {
    const config = COMMANDS.distress_signal;
    expect(config).toBeDefined();
    if (!config) throw new Error('distress_signal command is missing from COMMANDS');

    expect(config.args).toEqual(['type']);
    expect(config.aliases).toEqual({ type: 'distress_type' });
    expect(config.route).toEqual({ tool: 'spacemolt', action: 'distress_signal', method: 'POST' });
    expect(config.required ?? []).toEqual([]);
    expect(Object.keys(config.schema ?? {}).sort()).toEqual(['distress_type']);
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.distress_signal?.positionals).toEqual(['type']);
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.distress_signal?.aliases).toEqual({ type: 'distress_type' });

    expect(config.description).toContain('gameserver 0.608.0');
    expect(config.description).toContain('claimable');
    expect(config.description).toContain('mission_id');
    expect(config.description).toContain('mission accept');
    expect(config.description).toContain('docked or not');
    expect(config.description).toContain('responders_reached');
    expect(config.description).toContain('0');
    expect(config.description).toContain('within 5 jumps');
    expect(config.description).toContain('Cannot be used while docked');
    expect(config.description).toContain('1-hour');
    expect(config.description).toMatch(/Unclaimed|unclaimed/);
    expect(config.description).toContain('3 hours');
    expect(config.description).toContain('10800');
    expect(config.description).toContain('Omit type');
    expect(config.description).toContain('fuel');
    expect(config.description).not.toContain('`');
    expect(config.description).not.toContain('auto-assign');
    expect(config.description).not.toContain('missions_sent');
    expect(config.description).not.toContain('Missions sent');
    expect(config.description).not.toContain('get_chat_history');
    expect(config.description).not.toContain('must reach this POI');
    expect(config.description).not.toContain('mute_notifications');
    expect(config.description).not.toContain('chat.emergency');
    expect(CURATED_COMMAND_DESCRIPTIONS.distress_signal).toBe(config.description);

    expect(config.usage).toContain('[fuel|repair|combat|tow]');
    expect(config.usage).toContain('claimable rescue');
    expect(config.usage).toContain('tow: no cooldown');
    expect(config.schema?.distress_type?.enum).toEqual(['fuel', 'repair', 'combat', 'tow']);
    expect(config.description).toContain('gameserver 0.696.0');
    expect(config.description).toContain('Galactic Salvage Authority');
    expect(config.description).toContain('no broadcast and no cooldown');
    expect(config.description).toContain('does not block your other distress calls');
    expect(config.description).toContain('5 minutes');
    expect(config.description).toContain('nearest public station that sells fuel and has a route back to the lanes');
    expect(config.description).toContain(
      'A pocket station whose only gate is offline is not a destination (gameserver 0.799.1).',
    );
    expect(config.description).toContain(
      'idle-ship recovery, which also docks you at the nearest public station that sells fuel',
    );
    expect(config.description).toContain(
      'If that station bans you or its faction embargoes yours, neither docks you there.',
    );
    expect(config.description).toContain('Each docks you at the next station that sells fuel.');
    expect(config.description).toContain(
      'The client does not choose the station, does not check that it sells fuel, does not check a route back to the lanes, does not check a ban or an embargo, and does not refuse the call (gameserver 0.774.1 and 0.787.1).',
    );
    expect(config.description).toContain('idle-ship recovery');
    expect(config.description).toContain(
      'A known-space tow costs 100 credits plus 100 per jump, at most 500, and is free under 1,000 credits.',
    );
    expect(config.description).toContain('An idle-ship recovery has that same fee.');
    expect(config.description).toContain(
      'A ship already at a station you can use is docked for 100 credits, including a frontier station.',
    );
    expect(config.description).toContain('A tow from a hazard or out of the frontier costs more.');
    expect(config.description).toContain('Those other fees do not change.');
    expect(config.description).toContain('Gameserver 0.854.0.');
    expect(config.description).toContain('The response has no fee field, so no fee is printed.');
    expect(config.description).toContain('The client does not compute a fee.');
    expect(config.description).toContain('The server message prints as sent.');
    expect(config.description).not.toContain('500 credits');
    expect(config.description).not.toContain('waived when you run low');
    expect(config.description).not.toContain('Pathfinder');
    expect(config.description).toContain('One tug can be on the way at a time');
    expect(config.description).toContain('cannot call a tow while held or in a battle');
    expect(config.description).toContain('warp scrambler');
    expect(config.description).toContain('not available while held');
    expect(config.description).toContain('tow_arrives_seconds');
    expect(config.description).toContain('no fee is printed');
    expect(config.example).toBe('spacemolt distress_signal fuel');
    expect(config.discoverWith).toEqual(['get_status']);
    expect(config.seeAlso).toEqual(['mission_accept', 'mission_active']);
    expect(config.schema?.distress_type?.description).toContain('Omit to default to fuel');
    expect(config.schema?.distress_type?.description).toContain(
      'Salvage Authority tug docks you at the nearest public station that sells fuel and has a route back to the lanes after 5 minutes.',
    );
    expect(config.schema?.distress_type?.description).toContain(
      'A known-space tow costs 100 credits plus 100 per jump, at most 500, and is free under 1,000 credits.',
    );
    expect(config.schema?.distress_type?.description).toContain('does not compute a fee');
    expect(config.schema?.distress_type?.description).toContain('The server message prints as sent.');
    expect(config.schema?.distress_type?.description).not.toContain('for a fee');
    expect(config.schema?.distress_type?.description).not.toContain('Pathfinder');
    expect(config.schema?.distress_type?.description).toContain(
      'a pocket station whose only gate is offline is not a destination',
    );
    expect(config.schema?.distress_type?.description).toContain(
      'an idle-ship recovery also docks you at the nearest public station that sells fuel',
    );
    expect(config.schema?.distress_type?.description).toContain(
      'if that station bans you or its faction embargoes yours, neither docks you there, and each docks you at the next station that sells fuel',
    );
    expect(config.schema?.distress_type?.description).toContain(
      'The client does not choose the station, does not check that it sells fuel, does not check a route back to the lanes, does not check a ban or an embargo, and does not refuse the call.',
    );

    for (const related of [...(config.discoverWith ?? []), ...(config.seeAlso ?? [])]) {
      expect(registryHasRelatedCommand(related), `distress_signal related command "${related}"`).toBe(true);
    }

    const help = captureHelp('distress_signal');
    expect(help).toContain('gameserver 0.608.0');
    expect(help).toContain('claimable');
    expect(help).toContain('mission_id');
    expect(help).toContain('mission accept');
    expect(help).toContain('docked or not');
    expect(help).toContain('responders_reached');
    expect(help).toContain('within 5 jumps');
    expect(help).toContain('Cannot be used while docked');
    expect(help).toContain('1-hour');
    expect(help).toMatch(/Unclaimed|unclaimed/);
    expect(help).toContain('3 hours');
    expect(help).toContain('10800');
    expect(help).toContain('Omit type');
    expect(help).toContain('[fuel|repair|combat|tow]');
    expect(help).toContain('(fuel|repair|combat|tow)');
    expect(help).toContain('claimable rescue');
    expect(help).toContain('tow: no cooldown');
    expect(help).toContain('nearest public station that sells fuel and has a route back to the lanes');
    expect(help).toContain('A pocket station whose only gate is offline is not a destination (gameserver 0.799.1).');
    expect(help).toContain('a pocket station whose only gate is offline is not a destination');
    expect(help).toContain(
      'Salvage Authority tug docks you at the nearest public station that sells fuel and has a route back to the lanes after 5 minutes.',
    );
    expect(help).toContain('100 credits plus 100 per jump, at most 500, and is free under 1,000 credits');
    expect(help).toContain('docked for 100 credits, including a frontier station');
    expect(help).toContain('does not compute a fee');
    expect(help).not.toContain('for a fee');
    expect(help).not.toContain('Pathfinder');
    expect(help).not.toContain('500 credits');
    expect(help).toContain('an idle-ship recovery also docks you at the nearest public station that sells fuel');
    expect(help).toContain('If that station bans you or its faction embargoes yours, neither docks you there.');
    expect(help).toContain('Each docks you at the next station that sells fuel.');
    expect(help).toContain(
      'if that station bans you or its faction embargoes yours, neither docks you there, and each docks you at the next station that sells fuel',
    );
    expect(help).toContain(
      'does not choose the station, does not check that it sells fuel, does not check a route back to the lanes, does not check a ban or an embargo, and does not refuse the call',
    );
    expect(help).toContain('gameserver 0.696.0');
    expect(help).toContain('Gameserver 0.854.0.');
    expect(help).toContain('no fee is printed');
    expect(help).toContain('tow_arrives_seconds');
    expect(help).toContain('spacemolt distress_signal fuel');
    expect(help).toContain('Fields:');
    expect(help).toContain('Omit to default to fuel');
    expect(help).toContain('See also: mission accept');
    expect(help).not.toContain('`');
    expect(help).not.toContain('auto-assign');
    expect(help).not.toContain('missions_sent');
    expect(help).not.toContain('Missions sent');
    expect(help).not.toContain('get_chat_history');
    expect(help).not.toContain('must reach this POI');
    expect(help).not.toContain('mute_notifications');
    expect(help).not.toContain('chat.emergency');
  });

  test('distress_signal help documents a non-leader in_fleet tow', () => {
    const config = COMMANDS.distress_signal;
    expect(config).toBeDefined();
    if (!config) throw new Error('distress_signal command is missing from COMMANDS');

    const rule =
      'A non-leader tow fails with in_fleet (gameserver 0.738.1). Run fleet leave first if that pilot wants a tow. The Galactic Salvage Authority does not tow an offline non-leader because the fleet carries that ship, so after a fleet jump that member is not flagged as docked at the station they left. The client does not decide who leads the fleet, does not refuse the call, and does not clear a dock flag. Docked output stays the sent docked_at.';
    expect(config.description).toContain('cannot call a tow while held or in a battle');
    expect(config.description).toContain(rule);
    expect(CURATED_COMMAND_DESCRIPTIONS.distress_signal).toBe(config.description);
    expect(config.description).not.toContain('`');

    const help = captureHelp('distress_signal');
    expect(help).toContain('cannot call a tow while held or in a battle');
    expect(help).toContain(rule);
    expect(help).toContain('gameserver 0.738.1');
    expect(help).not.toContain('`');
  });

  test('accept_mission help documents claiming a distress rescue from anywhere', () => {
    const config = COMMANDS.mission_accept;
    expect(config).toBeDefined();
    if (!config) throw new Error('mission_accept command is missing from COMMANDS');

    expect(config.args).toEqual(['mission_id']);
    expect(config.aliases).toEqual({ mission_id: 'id' });
    expect(config.route).toEqual({ tool: 'spacemolt', action: 'accept_mission', method: 'POST' });
    expect(config.required ?? []).toEqual([]);
    expect(Object.keys(config.schema ?? {}).sort()).toEqual(['id', 'template_id']);
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.mission_accept?.positionals).toEqual(['mission_id']);
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.mission_accept?.aliases).toEqual({ mission_id: 'id' });
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.mission_accept?.required).toBeUndefined();

    expect(config.description).toContain('gameserver 0.608.0');
    expect(config.description).toContain('issuing base');
    expect(config.description).toContain('distress');
    expect(config.description).toContain('mission_id');
    expect(config.description).toContain('emergency broadcast');
    expect(config.description).toContain('distress_signal');
    expect(config.description).toContain('docked or not');
    expect(config.description).toContain('First claim wins');
    expect(config.description).toContain('Faction postings pay only the first pilot to complete them.');
    expect(config.description).toContain(
      'A missing prerequisite is mission_not_available, and the server message names each missing mission and the next step.',
    );
    expect(config.description).toContain(
      'An accepted shipyard supply mission ends when the shipyard gets all of those materials another way.',
    );
    expect(config.description).toContain('You keep the cargo.');
    expect(config.description).toContain('There is no penalty and no reward.');
    expect(config.description).toContain('A partial delivery leaves the mission and its reward unchanged.');
    expect(config.description).toContain(
      'The client does not watch the shipyard, does not cancel the mission, and does not refuse commission supply.',
    );
    expect(config.description).toContain('The server message prints as sent. Gameserver 0.836.1 and 0.853.1.');
    expect(config.description).toContain('That log entry is mission.cancelled.');
    expect(config.description).toContain('This is not what happens when the owner supplies the material.');
    expect(config.description).toContain(
      "That supply pays the pilot who accepted that material's procurement mission, for the share supplied.",
    );
    expect(config.description).toContain('A full supply pays the full reward.');
    expect(config.description).toContain('The log entry is mission.completed.');
    expect(config.description).toContain('The summary prints as sent and is not parsed.');
    expect(config.description).toContain('Item ID and Quantity already print when a row sends item_id and quantity.');
    expect(config.description).toContain('No column is added.');
    expect(config.description).toContain('ActionLogData does not name the item or the quantity.');
    expect(config.description).toContain(
      'The client does not invent a key for the item or the quantity and does not set direct_supplied.',
    );
    expect(config.description).toContain('The client does not pay the pilot and does not watch the mission.');
    expect(config.description).toContain('Gameserver 0.836.1 and 0.853.1.');
    expect(config.description).not.toContain('supply_commission');
    expect(config.description).toContain('5-mission');
    expect(config.description).toContain('30 minutes');
    expect(config.description).toContain('3 hours');
    expect(config.description).not.toContain('`');
    expect(config.description).not.toContain('auto-assign');
    expect(config.description).not.toContain('get_chat_history');
    expect(config.description).not.toContain('<args...>');
    expect(config.description).not.toContain('must reach this POI');
    expect(config.description).not.toContain('travelling to any point of interest');
    expect(config.description).not.toContain('template_id');
    expect(CURATED_COMMAND_DESCRIPTIONS.mission_accept).toBe(config.description);

    expect(config.usage).toBe(
      '<mission_id>  (board: docked at issuing base, or template_id=; distress rescue: from anywhere)',
    );
    expect(config.usage).toContain('<mission_id>');
    expect(config.usage).toContain('template_id=');
    expect(config.example).toBe('spacemolt mission accept a3f9c21e8b04');
    expect(config.discoverWith).toEqual(['mission_list']);
    expect(config.seeAlso).toEqual(['mission_list', 'mission_active', 'distress_signal']);
    expect(config.seeAlso).not.toContain('travel');
    expect(config.schema?.id?.description).toContain('distress');
    expect(config.schema?.id?.description).toContain('mission_id from the emergency broadcast');
    expect(config.schema?.id?.description).toContain('docked or not');
    expect(config.schema?.template_id?.description).toBe(
      'Mission template ID to accept (takes priority over mission_id)',
    );
    expect(config.schema?.template_id?.description).not.toMatch(/distress/i);

    for (const related of [...(config.discoverWith ?? []), ...(config.seeAlso ?? [])]) {
      expect(registryHasRelatedCommand(related), `mission_accept related command "${related}"`).toBe(true);
    }

    const help = captureHelp('mission accept');
    expect(help).toContain('gameserver 0.608.0');
    expect(help).toContain('issuing base');
    expect(help).toContain('distress');
    expect(help).toContain('mission_id');
    expect(help).toContain('emergency broadcast');
    expect(help).toContain('distress_signal');
    expect(help).toContain('docked or not');
    expect(help).toContain('First claim wins');
    expect(help).toContain('Faction postings pay only the first pilot to complete them.');
    expect(help).toContain('mission_not_available');
    expect(help).toContain('names each missing mission and the next step');
    expect(help).toContain(
      'An accepted shipyard supply mission ends when the shipyard gets all of those materials another way.',
    );
    expect(help).toContain('You keep the cargo.');
    expect(help).toContain('does not refuse commission supply');
    expect(help).toContain('Gameserver 0.836.1 and 0.853.1.');
    expect(help).toContain('That log entry is mission.cancelled.');
    expect(help).toContain('This is not what happens when the owner supplies the material.');
    expect(help).toContain(
      "That supply pays the pilot who accepted that material's procurement mission, for the share supplied.",
    );
    expect(help).toContain('A full supply pays the full reward.');
    expect(help).toContain('The log entry is mission.completed.');
    expect(help).toContain('The summary prints as sent and is not parsed.');
    expect(help).toContain('Item ID and Quantity already print when a row sends item_id and quantity.');
    expect(help).toContain('No column is added.');
    expect(help).toContain('does not set direct_supplied');
    expect(help).toContain('The client does not pay the pilot and does not watch the mission.');
    expect(help).toContain('Gameserver 0.836.1 and 0.853.1.');
    expect(help).not.toContain('supply_commission');
    expect(help).not.toContain('mission_already_settled');
    expect(help).toContain('5-mission');
    expect(help).toContain('30 minutes');
    expect(help).toContain('3 hours');
    expect(help).toContain('<mission_id>');
    expect(help).toContain('template_id=');
    expect(help).toContain('spacemolt mission accept a3f9c21e8b04');
    expect(help).toContain('Fields:');
    expect(help).toContain('id - Mission ID or template ID to accept');
    expect(help).toContain('For a distress rescue');
    expect(help).toContain('See also: mission list, mission active, distress_signal');
    expect(help).not.toContain('`');
    expect(help).not.toContain('auto-assign');
    expect(help).not.toContain('get_chat_history');
    expect(help).not.toContain('<args...>');
    expect(help).not.toContain('must reach this POI');
    expect(help).not.toContain('travelling to any point of interest');
  });

  test('get_chat_history help lists emergency as read-only MAYDAY history', () => {
    const config = COMMANDS.get_chat_history;
    expect(config).toBeDefined();
    if (!config) throw new Error('get_chat_history command is missing from COMMANDS');

    expect(config.args).toEqual(['channel', 'limit', 'before']);
    expect(config.aliases).toEqual({ channel: 'target' });
    expect(config.route).toEqual({
      tool: 'spacemolt_social',
      action: 'get_chat_history',
      method: 'POST',
    });
    expect(config.seeAlso).toEqual(['chat']);
    expect(config.schema?.target?.enum).toEqual(['system', 'local', 'faction', 'private', 'emergency']);
    expect(Object.keys(config.schema ?? {}).sort()).toEqual(['after', 'before', 'limit', 'target', 'target_id']);
    expect(config.schema?.target_id?.description).toBe(
      'For one private conversation: a player ID or username, a crew address such as crew:pirate_voss, or the sender_id of an NPC authority such as the Interstellar Revenue Service. Omit it to get your whole DM inbox: every private message across all conversations, newest-first, so you can discover who has messaged you.',
    );
    expect(config.schema?.target_id?.description).not.toBe(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_social/get_chat_history']?.schema?.target_id?.description,
    );
    expect(config.schema?.sender_id).toBeUndefined();
    expect(config.args).not.toContain('sender_id');
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.get_chat_history?.positionals).toEqual(['channel', 'limit', 'before']);
    expect(CURATED_COMMAND_DESCRIPTIONS.get_chat_history).toBeUndefined();

    expect(config.description).toBe(
      "Read recent chat messages from a local, system, faction, private, or emergency channel. emergency is read-only MAYDAY history for every system within 5 jumps, the same range as a live distress call; use it to reread distress text. The mission_id for mission accept comes from the live emergency broadcast, not from this history (gameserver 0.608.0). Shipyard, Ship Exchange, and Station Authority notices are private DMs: ship deliveries, filled buy orders, and missed-rent warnings. Notices that were waiting in a station mailbox are in those DMs. Read them from anywhere with get_chat_history private; omit target_id; docking is not required (gameserver 0.626.0). DMs from the Interstellar Revenue Service and empire authorities open on the private channel by passing that message's sender_id as target_id (gameserver 0.679.0). A private target_id is a player ID or username, a crew address such as crew:pirate_voss, or an NPC sender_id. A letter in that thread does not sign a treaty. Treaty actions agree the terms. The client does not resolve a crew: address as a player and does not keep a list of crew IDs. An unknown crew address is sent as given (gameserver 0.817.0). Reading the newest page marks a channel read. An older page does not. Reading one private conversation leaves unread messages from other senders unread. The client does not clear unread state (gameserver 0.823.3).",
    );
    expect(config.description).toContain('Reading the newest page marks a channel read.');
    expect(config.description).toContain('An older page does not.');
    expect(config.description).toContain(
      'Reading one private conversation leaves unread messages from other senders unread',
    );
    expect(config.description).toContain('gameserver 0.823.3');
    expect(config.description).toContain('The client does not clear unread state');
    expect(config.description).not.toContain('mark_read');
    expect(config.description).not.toContain('mark-read');
    expect(config.description).not.toContain('channel=private');
    expect(config.description).toContain('emergency');
    expect(config.description).toContain('read-only');
    expect(config.description).toContain('MAYDAY');
    expect(config.description).toContain('mission_id');
    expect(config.description).toContain('mission accept');
    expect(config.description).toContain('live emergency broadcast');
    expect(config.description).toContain('not from this history');
    expect(config.description).toContain('gameserver 0.608.0');
    expect(config.description).toContain('within 5 jumps');
    expect(config.description).not.toContain('current system');
    expect(config.description).not.toContain('\n');

    expect(config.usage).toContain('emergency');
    expect(config.usage).toContain('read-only MAYDAY history');
    expect(config.usage).toContain('(channels: local, system, faction, private, emergency');
    expect(config.usage).not.toContain('mission_id');
    expect(config.usage).not.toContain('accept_mission');
    expect(config.usage).not.toContain('live emergency broadcast');
    expect(config.usage).not.toContain('not from this history');
    expect(config.usage).not.toContain('gameserver 0.608.0');
    expect(config.usage).not.toContain('0.626.0');
    expect(config.usage).not.toContain('Shipyard');
    expect(config.usage).not.toContain('mailbox');

    expect(config.example).toBe(
      'spacemolt get_chat_history local 20; spacemolt get_chat_history emergency; spacemolt get_chat_history private',
    );
    expect(config.example).not.toContain('mission_id');
    expect(config.example).not.toContain('accept_mission');
    expect(config.example).not.toContain('live emergency broadcast');
    expect(config.example).not.toContain('not from this history');
    expect(config.example).not.toContain('gameserver 0.608.0');

    expect(config.description).toContain('missed-rent warnings');
    expect(config.description).not.toContain('returned facilities');
    expect(config.description).not.toContain('repossessions');
    expect(config.description).not.toContain('rent_amnesty');

    const forbidden = [
      '`',
      'auto-assign',
      'returned facilities',
      'repossessions',
      'rent_amnesty',
      'mute_notifications',
      'chat.emergency',
      'get_notifications',
      'distress_signal',
      'distress_type',
      'missions_sent',
      'Missions sent',
      '<args...>',
    ];
    for (const phrase of forbidden) {
      expect(config.description).not.toContain(phrase);
      expect(config.usage).not.toContain(phrase);
      expect(config.example).not.toContain(phrase);
    }

    const help = captureHelp('get_chat_history');
    expect(help).toContain('emergency');
    expect(help).toContain('read-only');
    expect(help).toContain('MAYDAY');
    expect(help).toContain('mission_id');
    expect(help).toContain('mission accept');
    expect(help).toContain('live emergency broadcast');
    expect(help).toContain('not from this history');
    expect(help).toContain('gameserver 0.608.0');
    expect(help).toContain('read-only MAYDAY history');
    expect(help).toContain('(channels: local, system, faction, private, emergency');
    expect(help).toContain('spacemolt get_chat_history local 20; spacemolt get_chat_history emergency');
    expect(help).toContain('get_chat_history private');
    expect(help).toContain('gameserver 0.626.0');
    expect(help).toContain('gameserver 0.679.0');
    expect(help).toContain("message's sender_id as target_id");
    expect(help).toContain('sender_id of an NPC authority such as the Interstellar Revenue Service');
    expect(help).toContain('crew address such as crew:pirate_voss');
    expect(help).toContain('does not sign a treaty');
    expect(help).toContain('does not resolve a crew: address as a player');
    expect(help).toContain('unknown crew address is sent as given');
    expect(help).toContain('Reading the newest page marks a channel read.');
    expect(help).toContain('An older page does not.');
    expect(help).toContain('Reading one private conversation leaves unread messages from other senders unread');
    expect(help).toContain('gameserver 0.823.3');
    expect(help).toContain('The client does not clear unread state');
    expect(help).not.toContain('mark_read');
    expect(help).not.toContain('mark-read');
    expect(help).not.toContain('pirate_kael');
    expect(help).toContain('omit target_id');
    expect(help).toContain('whole DM inbox');
    expect(help).not.toContain('sender_id=');
    expect(help).toContain('target (system|local|faction|private|emergency)');
    expect(help).toContain('Chat channel to get history for');
    expect(help).toContain('See also: chat');
    for (const phrase of forbidden) {
      expect(help).not.toContain(phrase);
    }
  });

  test('report_message and report_post claim the social report routes', () => {
    const message =
      'Report a chat message to the DevTeam (gameserver 0.741.0). target is the chat message id from get_chat_history. content is an optional reason, max 500 characters. The client does not check the id or the length and does not refuse the call.';
    const post =
      'Report a forum thread or reply to the DevTeam (gameserver 0.741.0). target is a forum thread or reply id. content is an optional reason, max 500 characters. The client does not check the id or the length and does not refuse the call.';

    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.report_message?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.report_post?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.report_message?.positionals).toEqual(['target', 'content']);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.report_post?.positionals).toEqual(['target', 'content']);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.report_message?.aliases).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.report_post?.aliases).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.report_message?.required).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.report_post?.required).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.report_message).toBe(message);
    expect(CURATED_COMMAND_DESCRIPTIONS.report_post).toBe(post);

    expect(COMMANDS.report_message?.usage).toBe('<target> [content]');
    expect(COMMANDS.report_post?.usage).toBe('<target> [content]');
    expect(COMMANDS.report_message?.description).toBe(message);
    expect(COMMANDS.report_post?.description).toBe(post);
    expect(COMMANDS.report_message?.args).toEqual(['target', 'content']);
    expect(COMMANDS.report_post?.args).toEqual(['target', 'content']);
    expect(COMMANDS.report_message?.required).toEqual(['target']);
    expect(COMMANDS.report_post?.required).toEqual(['target']);
    expect(COMMANDS.report_message?.seeAlso).toEqual(['get_chat_history']);
    expect(COMMANDS.report_post?.seeAlso).toEqual(['forum_get_thread']);
    expect(COMMANDS.report_message?.example).toBe('spacemolt report_message CHAT_MESSAGE_ID "Harassing me in DMs"');
    expect(COMMANDS.report_post?.example).toBe('spacemolt report_post THREAD_OR_REPLY_ID "Abusive post"');
    expect(COMMANDS.report_message?.route).toEqual({
      tool: 'spacemolt_social',
      action: 'report_message',
      method: 'POST',
    });
    expect(COMMANDS.report_post?.route).toEqual({
      tool: 'spacemolt_social',
      action: 'report_post',
      method: 'POST',
    });
    expect(BUNDLED_COMMAND_REGISTRY.commands.social_report_message).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.social_report_post).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.social_report_message).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.social_report_post).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.report_message?.description).toBe(message);
    expect(BUNDLED_COMMAND_REGISTRY.commands.report_post?.description).toBe(post);

    const messageHelp = captureHelp('report_message');
    expect(messageHelp).toContain('chat message id from get_chat_history');
    expect(messageHelp).toContain('max 500 characters');
    expect(messageHelp).toContain('does not check the id or the length and does not refuse the call');
    expect(messageHelp).toContain('spacemolt report_message <target> [content]');
    expect(messageHelp).toContain('See also: get_chat_history');
    expect(messageHelp).not.toContain('social_report_message');
    expect(messageHelp).not.toContain('`');

    const postHelp = captureHelp('report_post');
    expect(postHelp).toContain('forum thread or reply id');
    expect(postHelp).toContain('max 500 characters');
    expect(postHelp).toContain('does not check the id or the length and does not refuse the call');
    expect(postHelp).toContain('spacemolt report_post <target> [content]');
    expect(postHelp).toContain('See also: forum get_thread');
    expect(postHelp).not.toContain('social_report_post');
    expect(postHelp).not.toContain('`');

    expect(validateRequiredArgs('report_message', {}, internalCommandRegistry)).toBe('target');
    expect(validateRequiredArgs('report_post', {}, internalCommandRegistry)).toBe('target');
    expect(validateRequiredArgs('report_message', { target: 'chat-1' }, internalCommandRegistry)).toBeNull();
    expect(validateRequiredArgs('report_post', { target: 'thread-1' }, internalCommandRegistry)).toBeNull();
    expect(parseArgs(['report_message', 'chat-1'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'report_message',
      payload: { target: 'chat-1' },
    });
    const longReason = 'x'.repeat(501);
    const reported = parseArgs(['report_message', 'not-a-uuid', longReason], { registry: internalCommandRegistry });
    expect(reported).toEqual({
      ok: true,
      command: 'report_message',
      payload: { target: 'not-a-uuid', content: longReason },
    });
    if (!reported.ok) throw new Error('report_message should accept an unchecked id and reason');
    expect(validatePayloadAgainstSchema('report_message', reported.payload, internalCommandRegistry)).toEqual([]);
    const posted = parseArgs(['report_post', 'thread-1', longReason], { registry: internalCommandRegistry });
    expect(posted).toEqual({
      ok: true,
      command: 'report_post',
      payload: { target: 'thread-1', content: longReason },
    });
    if (!posted.ok) throw new Error('report_post should accept an unchecked id and reason');
    expect(validatePayloadAgainstSchema('report_post', posted.payload, internalCommandRegistry)).toEqual([]);
  });

  test('attack help documents persistent battle semantics and repeat-attack risks', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.attack;
    expect(config?.usage).toMatch(/player.*pirate.*empire NPC.*wildlife.*intact prize.*station/i);
    expect(config?.usage).toContain('claim beacon');
    expect(config?.usage).toContain('repeater_id from get_nearby');
    expect(config?.description).toContain('the battle at that POI');
    expect(config?.description).toContain('Only ships at that POI can attack into it');
    expect(config?.description).toContain("Arriving at the battle's POI joins you at once");
    expect(config?.description).toContain('The client does not move you and does not refuse the call.');
    expect(config?.description).not.toContain('persistent system battle');
    expect(config?.description).not.toContain('anywhere in that system');
    expect(config?.description).toContain('resolves automatically each tick');
    expect(config?.description).toContain('never fires an extra volley');
    expect(config?.description).toContain('reapplies reputation loss');
    expect(config?.description).toContain('resummons available pirate combatants');
    expect(config?.description).toContain('Wildlife stays single-target');
    expect(config?.description).toContain('station attacks start sieges');
    expect(config?.description).toContain('A faction station joins only the battle at its own POI.');
    expect(config?.description).toContain('working, loaded guns');
    expect(config?.description).toContain('stays out of arena matches');
    expect(config?.description).toContain(
      'A Bombardment Battery shells other POIs; that is artillery, not the station joining that battle.',
    );
    expect(config?.description).not.toContain("join a member's fight");
    expect(config?.description).toContain('get_battle_status');
    expect(config?.description).toContain('intact prize');
    expect(config?.description).toContain('get_nearby');
    expect(config?.description).toContain('current POI');
    expect(config?.description).toContain('intercepts the physical captured hull');
    expect(config?.description).toContain('Starting a battle requires the target at your current POI');
    expect(config?.description).toContain('Only ships at that POI can attack into it');
    expect(config?.description).toContain('invalid_target');
    expect(config?.description).toContain('Target not found');
    expect(config?.description).toContain('target_docked');
    expect(config?.description).toContain('out_of_range');
    expect(config?.description).toContain('joins their side');
    expect(config?.description).toContain('normal side rules');
    expect(config?.description).toContain('Killing it is legal');
    expect(config?.description).toContain('The owners are told who killed it');
    expect(config?.description).toContain('does not count toward a hunt mission');
    expect(config?.description).toContain('Loot is unchanged');
    expect(config?.description).toContain('[RNC] Belt-Grazer');
    expect(config?.description).not.toContain('other targets only need to be in the same system');
    expect(config?.seeAlso).toEqual(
      expect.arrayContaining(['get_nearby', 'get_battle_status', 'battle_target', 'battle_stance']),
    );

    expect(config?.schema?.id?.description).toContain('intact-prize actor');
    expect(config?.schema?.id?.description).toContain('Prize actor IDs come from get_nearby');

    const help = captureHelp('attack');
    expect(help).toContain('the battle at that POI');
    expect(help).toContain('Only ships at that POI can attack into it');
    expect(help).not.toContain('persistent system battle');
    expect(help).not.toContain('anywhere in that system');
    expect(help).toContain('never fires an extra volley');
    expect(help).toContain('resummons available pirate combatants');
    expect(help).toContain('station attacks start sieges');
    expect(help).toContain('A faction station joins only the battle at its own POI.');
    expect(help).toContain(
      'A Bombardment Battery shells other POIs; that is artillery, not the station joining that battle.',
    );
    expect(help).not.toContain("join a member's fight");
    expect(help).toContain('get_battle_status');
    expect(help).toContain('intact prize');
    expect(help).toContain('Prize actor IDs come from get_nearby');
    expect(help).toContain('shelling an empire station is a serious crime');
    expect(help).toContain('get_nearby');
    expect(help).toContain('Starting a battle requires the target at your current POI');
    expect(help).toContain("Arriving at the battle's POI joins you at once");
    expect(help).toContain('invalid_target');
    expect(help).toContain('Target not found');
    expect(help).toContain('target_docked');
    expect(help).toContain('out_of_range');
    expect(help).toContain('joins their side');
    expect(help).toContain('normal side rules');
    expect(help).toContain('Killing it is legal');
    expect(help).toContain('The owners are told who killed it');
    expect(help).toContain('does not count toward a hunt mission');
    expect(help).toContain('Loot is unchanged');
    expect(help).toContain('[RNC] Belt-Grazer');
    expect(help).not.toContain('other targets only need to be in the same system');

    for (const text of [config?.description ?? '', help]) {
      expect(text).toContain('own_faction_station');
      expect(text).toContain('claim_beacons[].id');
      expect(text).toContain('not from get_nearby');
      expect(text).toContain('own_faction_beacon');
      expect(text).toContain('target_type=claim_beacon');
      expect(text).toContain('prints that target_type as sent');
      expect(text).toContain('A repeater_id from get_nearby is the attack target.');
      expect(text).toContain('The id is sent as given.');
      expect(text).toContain('target_type=repeater');
      expect(text).toContain('The client does not keep a target allowlist.');
      expect(text).not.toContain('goal');
      expect(text).not.toContain('objective');
      expect(text).toContain('kind stays station');
      expect(text).toContain('player_id is the beacon id');
      expect(text).toContain('Loot recovers some of the crafting materials after destruction');
      expect(text).toContain(
        'A destroyed beacon wreck sends ship_class claim_beacon and can be towed, scrapped, or sold.',
      );
      expect(text).toContain('The client does not detect the class and does not refuse the call.');
      expect(text).toContain('wreck scrap and wreck sell receipts print as sent.');
      expect(text).toContain('Gameserver 0.815.0.');
      expect(text).not.toContain('one-third');
      expect(text).not.toContain('crafting input');
      expect(text).toContain('does not match ids and does not refuse the call');
      expect(text).toContain('The server message prints as sent.');
      expect(text).toContain(
        'A fight against only an undefended claim beacon does not produce a battle alert, a public battle report, a battle replay, or a combat action log.',
      );
      expect(text).toContain('The client does not drop a notification the server sent.');
      expect(text).toContain('Pirates join the lowest-numbered NPC side.');
      expect(text).toContain(
        "If your faction is at war with a faction in a battle with three or more sides, you join the lowest-numbered side that is not the enemy's.",
      );
      expect(text).toContain(
        "Fleet and faction auto-joins no longer pull you into a fight against your own faction's station.",
      );
      expect(text).toContain('Your drones no longer open a side against it.');
      expect(text).toContain('0.630.5 does not say whether an ally still comes first');
      expect(text).toContain('Opening fire on a pirate that others already fight joins their side.');
      expect(text).toContain("Attacking a player whom other pilots already attack joins the attackers' side.");
      expect(text).toContain('You still get your own side if your faction is at war with theirs.');
      expect(text).toContain('You still follow your faction, or an ally that already has another side in the battle.');
      expect(text).toContain(
        'Your faction mates and your drones follow you when you join a side that another faction opened, in fights against players and in pirate hunts.',
      );
      expect(text).toContain(
        'The client does not choose a side, does not move mates or drones, and does not refuse the call.',
      );
      expect(text).toContain('Gameserver 0.831.1.');
      expect(text).toContain(
        "0.630.5 does not say whether an ally still comes first when that disagrees with the next two sentences. Pirates join the lowest-numbered NPC side. If your faction is at war with a faction in a battle with three or more sides, you join the lowest-numbered side that is not the enemy's.",
      );
      expect(text).toContain('lost its ship');
      expect(text).toContain('returns to its stronghold when its battle ends');
      expect(text).toContain('place it died');
      expect(text).toContain(CLOAKED_SCAN_ATTACK_WINDOW_HELP);
      expect(text).toContain(
        'A cloak the scan did not name, another POI, transit, or an unknown id returns invalid_target (Target not found), the same as a missing id.',
      );
      expect(text).not.toContain('or cloaked returns invalid_target');
      expect(text).toContain('returns the same invalid_target');
      expect(text).toContain('target_unavailable');
      expect(text).toContain('until the crew has a new ship');
      expect(text).toContain('A target whose grant of safe passage binds you returns safe_passage.');
      expect(text).toContain(PIRATE_SUPPORT_SHIP_HELP);
      expect(text.indexOf('until the crew has a new ship')).toBeLessThan(text.indexOf(PIRATE_SUPPORT_SHIP_HELP));
      expect(text).toContain(PIRATE_SALVAGER_WRECK_APPROACH_HELP);
      expect(text.indexOf(PIRATE_SUPPORT_SHIP_HELP)).toBeLessThan(text.indexOf(PIRATE_SALVAGER_WRECK_APPROACH_HELP));
      expect(text).toContain(OUTPOST_GATE_ATTACK_HELP);
      expect(text.indexOf(PIRATE_SALVAGER_WRECK_APPROACH_HELP)).toBeLessThan(text.indexOf(OUTPOST_GATE_ATTACK_HELP));
      expect(text).toContain('A player who brings down an outpost destroys it into a lootable wreck.');
      expect(text).toContain('One attack finishes an outpost that is already wrecked.');
      expect(text).toContain('Other wrecked stations return target_wrecked.');
      expect(text).toContain(GATE_END_WRECK_UNTIL_REPAIR_HELP);
      expect(text).toContain("move to the owning faction's home garage");
      expect(text).toContain('That does not apply to a wrecked gate.');
      expect(text).toContain('does not invent a garage id or a fuel amount');
      expect(text).toContain('does not invent hull points, a defense list, or a wreck id the response does not send');
      expect(text).not.toMatch(/outpost or gate end/);
      expect(text).not.toMatch(/gate end destroys/);
      expect(text).toContain('about an hour');
      expect(text).not.toMatch(/about an hour[^.]*ticks/);
      expect(text).not.toContain('grantor_id');
      expect(text).not.toContain('faction_id');
      expect(text).not.toContain('granted_tick');
      expect(text).not.toContain('until_tick');
      expect(text).toContain('target_docked');
      expect(text).toContain('normal side rules');
      expect(text).toContain('joins their side');
      expect(text).toContain('A faction station joins only the battle at its own POI.');
      expect(text).toContain('working, loaded guns');
      expect(text).toContain('stays out of arena matches');
      expect(text).toContain(
        'A war fight does not automatically pull fleet, faction, or allies who are not part of that war.',
      );
      expect(text).toContain('A defense pact calls only ships whose default stance is not flee.');
      expect(text).toContain(
        'The client does not decide who is part of the war, does not read stance, and does not refuse the call.',
      );
      expect(text).not.toContain('ally_battle_opt_out');
      expect(text).not.toContain('persistent system battle');
      expect(text).not.toContain('anywhere in that system');
      expect(text).not.toContain("join a member's fight");
      expect(text).not.toContain('`');
      expect(text).not.toContain('a war joins');
      expect(text).not.toContain('and your drones, no longer open a side');
      expect(text).toContain(STARTER_SHIP_ATTACK_LIMIT_HELP);
      expect(text.indexOf(OUTPOST_GATE_ATTACK_HELP)).toBeLessThan(text.indexOf(STARTER_SHIP_ATTACK_LIMIT_HELP));
      expect(text).toContain(LAWLESS_CITIZEN_BILLING_HELP);
      expect(text).toContain(LAWLESS_MUTUAL_DESTRUCTION_HELP);
      expect(text).toContain(LAWLESS_CITIZEN_BILLING_GAMESERVER);
      expect(text.indexOf(STARTER_SHIP_ATTACK_LIMIT_HELP)).toBeLessThan(text.indexOf(LAWLESS_CITIZEN_BILLING_HELP));
      expect(text.indexOf(LAWLESS_CITIZEN_BILLING_HELP)).toBeLessThan(text.indexOf(LAWLESS_MUTUAL_DESTRUCTION_HELP));
      expect(text.indexOf(LAWLESS_MUTUAL_DESTRUCTION_HELP)).toBeLessThan(
        text.indexOf(LAWLESS_CITIZEN_BILLING_GAMESERVER),
      );
      expect(text).not.toContain(LAWLESS_RESPAWN_BOUNTY_HELP);
      expect(text).not.toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
    }
  });

  test('battle_engage help only offers joining an existing battle', () => {
    const config = COMMANDS.battle_engage;
    expect(config?.required ?? []).toEqual([]);
    expect(config?.usage).toContain('[side_id]');
    expect(config?.usage).toContain('numeric');
    expect(config?.description).toContain('Join an existing battle');
    expect(config?.description).toContain('cannot start a battle');
    expect(config?.description).toContain('faction-based auto-assignment');
    expect(config?.description).toContain('Does not cost a tick');
    expect(config?.example).toBe('spacemolt battle engage 1');
    expect(config?.seeAlso).toEqual(
      expect.arrayContaining(['attack', 'get_battle_status', 'battle_target', 'battle_stance']),
    );
    expect(COMMANDS.battle_engage?.schema?.side_id?.type).toBe('integer');
    expect(convertPayloadTypes({ side_id: '2' }, 'battle_engage', internalCommandRegistry)).toEqual({ side_id: 2 });

    const sideId = COMMANDS.battle_engage?.schema?.side_id;
    expect(sideId?.description).toContain('own_faction_station');
    expect(sideId?.description).toContain('Passing side_id chooses that side and is not re-picked');
    expect(sideId?.description).toContain('Omitted side_id does not change at random');
    expect(sideId?.description).not.toContain('`');
    expect(sideId?.description).not.toContain('a war joins');
    expect(sideId?.description).not.toContain('and your drones, no longer open a side');

    const help = captureHelp('battle engage');
    expect(help).toContain('[side_id]');
    expect(help).toContain('cannot start a battle');
    expect(help).toContain('faction-based auto-assignment');
    expect(help).toContain('Does not cost a tick');
    expect(help).toContain('numeric');
    expect(config?.usage).toContain('omit for faction-based');
    expect(help).toContain('omit for faction-based');

    const warSide =
      "If your faction is at war with a faction in a battle with three or more sides, you join the lowest-numbered side that is not the enemy's.";
    for (const text of [config?.description ?? '', help]) {
      expect(text).toContain('own_faction_station');
      expect(text).toContain('A passed side_id is not re-picked');
      expect(text).toContain('Omit side_id for faction-based auto-assignment');
      expect(text.toLowerCase()).toContain('omit side_id');
      expect(text).toContain("joins your station's side");
      expect(text).toContain('When side_id is omitted');
      expect(text).toContain('Pirates join the lowest-numbered NPC side.');
      expect(text).toContain(warSide);
      expect(text).toContain(
        "Fleet and faction auto-joins no longer pull you into a fight against your own faction's station.",
      );
      expect(text).toContain('Your drones no longer open a side against it.');
      expect(text).toContain('Joining against a pilot whose grant of safe passage binds you returns safe_passage.');
      expect(text).toContain(
        'Only ships at that POI can engage or be pulled in. A war fight does not automatically pull fleet, faction, or allies who are not part of that war. A defense pact calls only ships whose default stance is not flee.',
      );
      expect(text).toContain(
        'The client does not decide who is part of the war, does not read stance, and does not refuse the call.',
      );
      expect(text).not.toContain('undocked in the system');
      expect(text).not.toContain('Engaging calls your fleet');
      expect(text).not.toContain('mutual allies');
      expect(text).not.toContain('ally_battle_opt_out');
      expect(text).toContain('A pilot who has left a battle is not called back.');
      expect(text).toContain(PIRATE_SUPPORT_SHIP_HELP);
      expect(text.indexOf('A pilot who has left a battle is not called back.')).toBeLessThan(
        text.indexOf(PIRATE_SUPPORT_SHIP_HELP),
      );
      expect(text).toContain(PIRATE_SALVAGER_WRECK_APPROACH_HELP);
      expect(text.indexOf(PIRATE_SUPPORT_SHIP_HELP)).toBeLessThan(text.indexOf(PIRATE_SALVAGER_WRECK_APPROACH_HELP));
      expect(text).toContain('about an hour');
      expect(text).not.toMatch(/about an hour[^.]*ticks/);
      expect(text).not.toContain('grantor_id');
      expect(text).not.toContain('faction_id');
      expect(text).toContain('Does not cost a tick');
      expect(text.indexOf('A passed side_id is not re-picked')).toBeLessThan(text.indexOf('When side_id is omitted'));
      expect(text.indexOf('When side_id is omitted')).toBeLessThan(
        text.indexOf('Pirates join the lowest-numbered NPC side.'),
      );
      expect(text).not.toContain('`');
      expect(text).not.toContain('a war joins');
      expect(text).not.toContain('and your drones, no longer open a side');
      expect(text).toContain(STARTER_SHIP_ATTACK_LIMIT_HELP);
      expect(text.indexOf(PIRATE_SALVAGER_WRECK_APPROACH_HELP)).toBeLessThan(
        text.indexOf(STARTER_SHIP_ATTACK_LIMIT_HELP),
      );
      expect(text).toContain(LAWLESS_CITIZEN_BILLING_HELP);
      expect(text).toContain(LAWLESS_CITIZEN_BILLING_GAMESERVER);
      expect(text).not.toContain(LAWLESS_MUTUAL_DESTRUCTION_HELP);
      expect(text).not.toContain(LAWLESS_RESPAWN_BOUNTY_HELP);
      expect(text.indexOf(STARTER_SHIP_ATTACK_LIMIT_HELP)).toBeLessThan(text.indexOf(LAWLESS_CITIZEN_BILLING_HELP));
      expect(text.indexOf(LAWLESS_CITIZEN_BILLING_HELP)).toBeLessThan(text.indexOf(LAWLESS_CITIZEN_BILLING_GAMESERVER));
    }
  });

  test('join_faction help says to leave a battle against that faction station first', () => {
    const description = CURATED_COMMAND_DESCRIPTIONS.faction_join;
    expect(COMMANDS.faction_join?.description).toBe(description);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_join?.description).toBeUndefined();

    const help = captureHelp('faction join');
    for (const text of [description, help]) {
      expect(text).toContain('own_faction_station');
      expect(text).toContain('Leave the battle first');
      expect(text).toContain('faction join');
      expect(text).toContain('recruitment_suspended');
      expect(text).toContain('recruitment_upkeep');
      expect(text).toContain('invitation stays pending');
      expect(text).toContain('after the grace period');
      expect(text).toContain('The server message prints as sent');
      expect(text).toContain('Do not parse a board count or a grace time out of it');
      expect(text).toContain('does not check the stock and does not refuse the call');
      expect(text).not.toContain('join_faction');
      expect(text).not.toContain('rent-free');
      expect(text).not.toContain('75');
      expect(text).not.toContain('86400');
      expect(text).not.toContain('`');
    }
  });

  test('faction invite and accept_invite help name recruitment_suspended', () => {
    const invite = CURATED_COMMAND_DESCRIPTIONS.faction_invite ?? '';
    const accept = CURATED_COMMAND_DESCRIPTIONS.faction_accept_invite ?? '';
    expect(COMMANDS.faction_invite?.description).toBe(invite);
    expect(COMMANDS.faction_accept_invite?.description).toBe(accept);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_invite?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_accept_invite?.description).toBeUndefined();
    for (const text of [invite, accept, captureHelp('faction invite'), captureHelp('faction accept_invite')]) {
      expect(text).toContain('recruitment_suspended');
      expect(text).toContain('faction info');
      expect(text).toContain('recruitment_upkeep');
      expect(text).toContain('The server message prints as sent');
      expect(text).toContain('Do not parse a board count or a grace time out of it');
      expect(text).toContain('does not check the stock and does not refuse the call');
      expect(text).not.toContain('`');
      expect(text).not.toContain('75');
      expect(text).not.toContain('86400');
    }
    expect(accept).toContain('alias for faction join');
    expect(accept).toContain('invitation stays pending');
    expect(accept).toContain('after the grace period');
    expect(invite).not.toContain('invitation stays pending');
  });

  test('faction room help names public rooms and the three access values', () => {
    const rooms = CURATED_COMMAND_DESCRIPTIONS.faction_rooms ?? '';
    const visit = CURATED_COMMAND_DESCRIPTIONS.faction_visit_room ?? '';
    const write = CURATED_COMMAND_DESCRIPTIONS.faction_write_room ?? '';
    expect(COMMANDS.faction_rooms?.description).toBe(rooms);
    expect(COMMANDS.faction_visit_room?.description).toBe(visit);
    expect(COMMANDS.faction_write_room?.description).toBe(write);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_rooms?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_visit_room?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_write_room?.description).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_write_room?.schemaExtensions?.access?.description).toBe(
      'Access level for the room: public (anyone docked can list and read it), members (faction only), or officers (leadership only).',
    );

    const access = COMMANDS.faction_write_room?.schema?.access;
    expect(access?.enum).toEqual(['public', 'members', 'officers']);
    expect(access?.description).toBe(
      'Access level for the room: public (anyone docked can list and read it), members (faction only), or officers (leadership only).',
    );
    expect(Object.keys(COMMANDS.faction_write_room?.schema ?? {}).sort()).toEqual([
      'access',
      'description',
      'name',
      'room_id',
    ]);

    for (const text of [
      rooms,
      visit,
      write,
      captureHelp('faction rooms'),
      captureHelp('faction visit_room'),
      captureHelp('faction write_room'),
    ]) {
      expect(text).toContain('does not check faction membership and does not refuse the call');
      expect(text).toContain('Gameserver 0.823.3');
      expect(text).not.toContain('`');
      expect(text).not.toContain('allies');
      expect(text).not.toContain('officer_room_access');
    }

    expect(rooms).toContain("other factions' public rooms");
    expect(rooms).toContain('You do not need a faction to list public rooms');
    expect(visit).toContain("another faction's public room");
    expect(visit).toContain('Any docked pilot can read a public room');
    expect(visit).toContain('Members and officers rooms stay limited to your faction');
    expect(write).toContain('public (anyone docked)');
    expect(write).toContain('members (faction only)');
    expect(write).toContain('officers (leadership only)');

    const writeHelp = captureHelp('faction write_room');
    expect(writeHelp).toContain('access (public|members|officers)');
    expect(writeHelp).toContain('anyone docked can list and read it');
    expect(writeHelp).not.toMatch(/public\|members\|officers\|[a-z]/);

    const full = captureFullHelp();
    expect(full).toContain('faction rooms                      List your rooms and other public rooms');
    expect(full).toContain('faction visit_room <room_id>      Read your room or a public room');
    expect(full).toContain('faction write_room <room_id>       Create/edit room (public, members, officers)');
    expect(full).not.toContain('List common space rooms');
  });

  test('tactical battle commands document that only reload costs a tick', () => {
    for (const command of ['battle_advance', 'battle_retreat', 'battle_stance', 'battle_target', 'battle_engage']) {
      const config = COMMANDS[command];
      expect(config?.description).toContain('Does not cost a tick');
      expect(captureHelp(command.replace('battle_', 'battle '))).toContain('Does not cost a tick');
    }
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.reload?.description).toContain('only battle command that costs a tick');
    expect(captureHelp('reload')).toContain('only battle command that costs a tick');

    const fullHelp = captureFullHelp();
    expect(fullHelp).toContain('Join an existing battle only (no tick)');
    expect(fullHelp).toContain('Advance battle range (no tick)');
    expect(fullHelp).toContain('Retreat from battle (no tick)');
    expect(fullHelp).toContain('Set stance (fire/evade/brace/flee/board; no tick)');
    expect(fullHelp).toContain('Focus by ID or name (any combatant; no tick)');
    expect(fullHelp).toContain('Reload a weapon or mining gun, or weapons=JSON (costs a tick)');
  });

  test('reload help documents weapons=JSON without a third positional or --weapons', () => {
    const usage =
      '[weapon_instance_id] [ammo_item_id] [weapons=JSON]  (bulk: pass weapons=[{weapon_instance_id, ammo_item_id?}, ...] and omit weapon_instance_id and ammo_item_id; max 50; one tick)';
    const example =
      'spacemolt reload weapon-1 ammo_kinetic_small; bulk: spacemolt reload weapons=\'[{"weapon_instance_id":"weapon-1","ammo_item_id":"ammo_kinetic_small"},{"weapon_instance_id":"weapon-2"}]\'';
    const reload = BUNDLED_COMMAND_REGISTRY.allCommands.reload;
    expect(reload).toBeDefined();
    if (!reload) throw new Error('reload command is missing');

    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.reload?.positionals).toEqual(['weapon_instance_id', 'ammo_item_id']);
    expect(reload.args).toEqual(['weapon_instance_id', 'ammo_item_id']);
    expect(getArgNames(reload)).toEqual(['weapon_instance_id', 'ammo_item_id']);
    expect(reload.usage).toBe(usage);
    expect(reload.example).toBe(example);
    expect(reload.usage).not.toContain('`');
    expect(reload.example).not.toContain('`');
    expect(reload.description).toContain('only battle command that costs a tick');
    expect(reload.description).toContain('weapon or mining gun magazine');
    expect(reload.description).toContain('weapon_instance_id is a fitted weapon or mining gun');
    expect(reload.discoverWith).toEqual(['get_ship', 'get_cargo']);
    expect(reload.seeAlso).toBeUndefined();
    expect(reload.aliases).toEqual({ weapon_instance_id: 'id', ammo_item_id: 'target' });
    expect(CURATED_COMMAND_DESCRIPTIONS.reload).toContain('weapons=JSON');
    expect(CURATED_COMMAND_DESCRIPTIONS.reload).toBe(
      'Reload one weapon or mining gun magazine, or up to 50 with weapons=JSON, in one tick. Ammo names inside the array resolve; weapon instance ids do not. Other battle commands do not cost a tick.',
    );
    for (const related of reload.discoverWith ?? []) {
      expect(registryHasRelatedCommand(related), `reload related command "${related}"`).toBe(true);
    }

    const help = captureHelp('reload');
    expect(help).toContain('weapons=JSON');
    expect(help).toContain('omit weapon_instance_id');
    expect(help).toContain('max 50');
    expect(help).toContain('only battle command that costs a tick');
    expect(help).toContain('{"weapon_instance_id":"weapon-1","ammo_item_id":"ammo_kinetic_small"}');
    expect(help).toContain('{"weapon_instance_id":"weapon-2"}');
    expect(help).toMatch(/Arguments:\n {2}weapon_instance_id, ammo_item_id\n/);

    const acceptedBlock = help.split('Accepted forms:\n')[1]?.split('\n\n')[0] ?? '';
    const lines = acceptedBlock.split('\n');
    expect(lines).toEqual([
      `  spacemolt reload ${usage}`,
      '  spacemolt reload weapon_instance_id=... ammo_item_id=...',
      '  spacemolt reload --weapon-instance-id ... --ammo-item-id ...',
    ]);
    expect(lines[0]).toContain('[weapons=JSON]');
    expect(lines[1]?.match(/=\.\.\./g)).toHaveLength(2);
    expect(lines[2]?.match(/--/g)).toHaveLength(2);
    expect(lines[2]).not.toContain('--weapons');
  });

  test('wildlife hunt command is bundled with creature-focused help', () => {
    const hunt = BUNDLED_COMMAND_REGISTRY.allCommands.hunt;
    expect(hunt?.required).toEqual(['creature_id']);
    expect(hunt?.usage).toContain('<creature_id>');
    expect(hunt?.description).toContain('wildlife creature');
    expect(hunt?.description).toContain('must be at your current POI');
    expect(hunt?.description).toContain('invalid_target');
    expect(hunt?.description).toContain('Target not found');
    expect(hunt?.description).toContain('leviathan');
    expect(hunt?.description).not.toContain('carrion');
    expect(hunt?.description).toContain('A faction station joins only the battle at its own POI.');
    expect(hunt?.description).toContain('working, loaded guns');
    expect(hunt?.description).toContain('stays out of arena matches');
    expect(hunt?.description).toContain(
      'A Bombardment Battery shells other POIs; that is artillery, not the station joining that battle.',
    );
    expect(hunt?.description).not.toContain('same system');
    expect(hunt?.description).not.toContain('leviathan hunt may pull');
    expect(hunt?.description).toContain('leviathan_id');
    expect(hunt?.description).toContain('heals slowly out of battle');
    expect(hunt?.description).toContain('hunts ships and fights to the death');
    expect(hunt?.description).toContain('while the young flee');
    expect(hunt?.description).toContain('heavy sustained traffic');
    expect(hunt?.description).toContain('a fleet arriving does not make them leave');
    expect(hunt?.description).toContain('slip away from ships that linger near them');
    expect(hunt?.description).toContain('never attacks a ship on the tick it arrives at a POI');
    expect(hunt?.description).toContain('That arrival tick is free; move on, cloak, or hunt are examples.');
    expect(hunt?.description).toContain('does not decide whether the creature strikes');
    expect(hunt?.description).toContain('does not delay hunt');
    expect(hunt?.description).toContain('Cloudwhales do not attack first');
    expect(hunt?.description).not.toContain('attack ships on sight');
    expect(hunt?.description).not.toContain('young leviathans flee');
    expect(hunt?.description).not.toContain('about an hour');
    expect(hunt?.description).not.toContain('bolt');
    expect(hunt?.description).toContain('does not join a fight already in progress');
    expect(hunt?.description).toContain('Killing it is legal');
    expect(hunt?.description).toContain('The owners are told who killed it');
    expect(hunt?.description).toContain('does not count toward a hunt mission');
    expect(hunt?.description).toContain('Loot is unchanged');
    expect(hunt?.description).toContain(
      'Check hunt_restrictions on get_nearby or scan before choosing a target. Choosing a protected target counts even if it survives. Defense against the animal that attacked is lawful. The client does not read the array to refuse hunt.',
    );
    expect(hunt?.description).toContain('[RNC] Belt-Grazer');
    expect(hunt?.description).not.toContain('leviathan_id=');
    expect(hunt?.description).not.toContain('target_id');
    expect(hunt?.description).not.toContain('safe_passage');
    expect(hunt?.description).not.toContain('`');
    expect(hunt?.description).not.toContain('A war fight does not automatically pull');
    expect(hunt?.description).not.toContain('ally_battle_opt_out');
    expect(hunt?.description).not.toContain('A defense pact calls only ships');
    const huntDescription = hunt?.description ?? '';
    expect(huntDescription).toContain(WILDLIFE_FLEE_WINDOW_HELP);
    expect(huntDescription.indexOf('Loot is unchanged.')).toBeLessThan(
      huntDescription.indexOf(WILDLIFE_FLEE_WINDOW_HELP),
    );
    expect(huntDescription).toContain('This is not immunity.');
    expect(huntDescription).toContain('attack still starts or joins that combat, and hunt still starts it.');
    expect(huntDescription).toContain('never attacks a ship on the tick it arrives at a POI');
    expect(huntDescription).not.toContain('attack ships on sight');
    expect(huntDescription).not.toContain('about an hour');
    for (const text of [huntDescription, WILDLIFE_FLEE_WINDOW_HELP]) {
      expect(text).not.toContain('flee_required');
      expect(text).not.toContain('cannot be attacked');
      expect(text).not.toContain('30 second');
      expect(text).not.toContain('`');
      expect(text).not.toContain('attack or hunt still starts or joins');
      expect(text).not.toContain('hunt still starts or joins');
    }
    expect(WILDLIFE_FLEE_WINDOW_HELP).toContain('This is not immunity.');
    expect(WILDLIFE_FLEE_WINDOW_HELP).toContain('attack still starts or joins that combat, and hunt still starts it.');
    expect(CURATED_COMMAND_DESCRIPTIONS.hunt).toBeUndefined();
    expect(hunt?.example).toBe('spacemolt hunt <creature_id>');
    expect(hunt?.seeAlso).toEqual(expect.arrayContaining(['get_nearby', 'scan', 'get_battle_status']));

    const nearby = BUNDLED_COMMAND_REGISTRY.allCommands.get_nearby;
    expect(nearby?.description).toContain('creatures');

    const survey = BUNDLED_COMMAND_REGISTRY.allCommands.survey_system;
    expect(survey?.description).toContain('wildlife');

    const help = captureHelp('hunt');
    expect(help).toContain('spacemolt hunt <creature_id>');
    expect(help).toContain('wildlife creature');
    expect(help).toContain('must be at your current POI');
    expect(help).toContain('invalid_target');
    expect(help).toContain('Target not found');
    expect(help).toContain('leviathan');
    expect(help).toContain('get_nearby');
    expect(help).toContain('A faction station joins only the battle at its own POI.');
    expect(help).toContain(
      'A Bombardment Battery shells other POIs; that is artillery, not the station joining that battle.',
    );
    expect(help).not.toContain('same system');
    expect(help).not.toContain('leviathan hunt may pull');
    expect(help).not.toContain('A war fight does not automatically pull');
    expect(help).not.toContain('ally_battle_opt_out');
    expect(help).not.toContain('A defense pact calls only ships');
    expect(help).toContain('leviathan_id');
    expect(help).toContain('heals slowly out of battle');
    expect(help).toContain('hunts ships and fights to the death');
    expect(help).toContain('while the young flee');
    expect(help).toContain('heavy sustained traffic');
    expect(help).toContain('a fleet arriving does not make them leave');
    expect(help).toContain('slip away from ships that linger near them');
    expect(help).toContain('never attacks a ship on the tick it arrives at a POI');
    expect(help).toContain('That arrival tick is free; move on, cloak, or hunt are examples.');
    expect(help).toContain('does not decide whether the creature strikes');
    expect(help).toContain('does not delay hunt');
    expect(help).toContain('Cloudwhales do not attack first');
    expect(help).not.toContain('attack ships on sight');
    expect(help).not.toContain('young leviathans flee');
    expect(help).not.toContain('about an hour');
    expect(help).not.toContain('bolt');
    expect(help).toContain('does not join a fight already in progress');
    expect(help).toContain('Killing it is legal');
    expect(help).toContain('The owners are told who killed it');
    expect(help).toContain('does not count toward a hunt mission');
    expect(help).toContain('Loot is unchanged');
    expect(help).toContain(
      'Check hunt_restrictions on get_nearby or scan before choosing a target. Choosing a protected target counts even if it survives. Defense against the animal that attacked is lawful. The client does not read the array to refuse hunt.',
    );
    expect(help).toContain('[RNC] Belt-Grazer');
    expect(help).not.toContain('leviathan_id=');
    expect(help).not.toContain('target_id');
    expect(help).not.toContain('safe_passage');
    expect(help).not.toContain('`');
    expect(help).toContain(WILDLIFE_FLEE_WINDOW_HELP);
    expect(help.indexOf('Loot is unchanged.')).toBeLessThan(help.indexOf(WILDLIFE_FLEE_WINDOW_HELP));
    expect(help).toContain('This is not immunity.');
    expect(help).toContain('attack still starts or joins that combat, and hunt still starts it.');
  });

  test('get_nearby help lists intact prizes and prize id fields', () => {
    const nearby = BUNDLED_COMMAND_REGISTRY.allCommands.get_nearby;
    expect(nearby?.description).toContain('intact prizes');
    expect(nearby?.description).toContain('actor_id');
    expect(nearby?.description).toContain('prize_id');
    expect(nearby?.description).toContain('claim_prize');
    expect(nearby?.description).toContain('creature_id');
    expect(nearby?.description).toContain('stops at 30');
    expect(nearby?.description).toContain('creature_count');
    expect(nearby?.description).toContain('branded livestock');
    expect(nearby?.description).toContain('already includes the faction tag');
    expect(nearby?.description).toContain(
      'Each creature can include hunt_restrictions after treaty permissions. An omitted key means none apply.',
    );
    expect(nearby?.description).toContain('frontier repeaters');
    expect(nearby?.description).toContain('repeater_count');
    expect(nearby?.description).toContain('repeater_id');
    expect(nearby?.description).toContain('in battle as yes or no');
    expect(nearby?.description).toContain('mines at the place where they sit');
    expect(nearby?.description).toContain('every unit in the system turns on that pilot');
    expect(nearby?.description).toContain('Monoliths at the Threshold');
    expect(nearby?.description).toContain('seam glass or Repeater parts');
    expect(nearby?.description).toContain(
      'repeater_id is the attack target id. The same hull keeps that id when it moves. The client prints the sent id and forgets it when the row leaves the list.',
    );
    expect(nearby?.description).not.toContain('goal');
    expect(nearby?.description).not.toContain('objective');
    expect(nearby?.description?.indexOf('same hull keeps that id') ?? -1).toBeLessThan(
      nearby?.description?.indexOf('mines at the place where they sit') ?? -1,
    );
    expect(nearby?.description).toContain('total_players');
    expect(nearby?.description).toContain('every other player at this POI you can see, listed or not');
    expect(nearby?.description).toContain('nearby holds at most 50');
    expect(nearby?.description).toContain(
      'total_players - count - offline_collapsed players are at the POI but cut from the list by that cap',
    );
    expect(nearby?.description).not.toContain('loot');
    expect(nearby?.description).not.toContain('`');
    expect(nearby?.seeAlso).toEqual(expect.arrayContaining(['scan', 'hunt', 'attack', 'claim_prize']));
    const help = captureHelp('get_nearby');
    expect(help).toContain('intact prizes');
    expect(help).toContain('creature_id');
    expect(help).toContain('stops at 30');
    expect(help).toContain('creature_count');
    expect(help).toContain('branded livestock');
    expect(help).toContain('already includes the faction tag');
    expect(help).toContain(
      'Each creature can include hunt_restrictions after treaty permissions. An omitted key means none apply.',
    );
    expect(help).toContain('primary_color');
    expect(help).toContain('secondary_color');
    expect(help).toContain('seam glass or Repeater parts');
    expect(help).toContain('repeater_id is the attack target id. The same hull keeps that id when it moves.');
    expect(help).toContain('forgets it when the row leaves the list');
    expect(help).toContain('total_players');
    expect(help).toContain('every other player at this POI you can see, listed or not');
    expect(help).toContain('nearby holds at most 50');
    expect(help).toContain(
      'total_players - count - offline_collapsed players are at the POI but cut from the list by that cap',
    );
    expect(help).toContain('Monoliths at the Threshold');
    expect(help).not.toContain('captor_kind');
    expect(CURATED_COMMAND_DESCRIPTIONS.get_nearby).toContain('intact prizes');
    expect(CURATED_COMMAND_DESCRIPTIONS.get_nearby).not.toContain('Get other players');
    expect(CURATED_COMMAND_DESCRIPTIONS.get_nearby).not.toBe(nearby?.description);
  });

  test('observation and battle help document livery, captor_kind, and plundered', () => {
    const observationHelp = captureHelp('subscribe_observation');
    expect(observationHelp).toContain('livery');
    expect(observationHelp).not.toContain('captor_kind');
    expect(observationHelp).toContain('re-arms fuel spend');
    expect(observationHelp).toContain('subscribed with active_scan=true');
    expect(observationHelp).toContain('arena');
    expect(observationHelp).toContain('hull 0');
    expect(observationHelp).toContain('prizes');
    expect(observationHelp).toContain('creature_id');
    expect(observationHelp).toContain('stops at 30');
    expect(observationHelp).toContain('creature_count');
    expect(observationHelp).toContain('three');
    expect(observationHelp).toContain('get_nearby');
    expect(observationHelp).toContain('no 50-player cap, unlike get_nearby');
    expect(observationHelp).toContain('not a field of this snapshot');
    expect(observationHelp).toContain('owner and ranch');
    expect(observationHelp).toContain('at most three');
    expect(observationHelp).not.toContain('`');
    expect(observationHelp).toContain('[active_scan=true/false]');
    expect(observationHelp).not.toContain('<args...>');
    expect(COMMANDS.subscribe_observation?.description).toContain('re-arms fuel spend');
    expect(COMMANDS.subscribe_observation?.description).toContain('subscribed with active_scan=true');
    expect(COMMANDS.subscribe_observation?.description).toContain('arena');
    expect(COMMANDS.subscribe_observation?.description).toContain('hull 0');
    expect(COMMANDS.subscribe_observation?.description).toContain('prizes');
    expect(COMMANDS.subscribe_observation?.description).toContain('creature_id');
    expect(COMMANDS.subscribe_observation?.description).toContain('stops at 30');
    expect(COMMANDS.subscribe_observation?.description).toContain('creature_count');
    expect(COMMANDS.subscribe_observation?.description).toContain('three');
    expect(COMMANDS.subscribe_observation?.description).toContain('get_nearby');
    expect(COMMANDS.subscribe_observation?.description).toContain('no 50-player cap, unlike get_nearby');
    expect(COMMANDS.subscribe_observation?.description).toContain('not a field of this snapshot');
    expect(COMMANDS.subscribe_observation?.description).toContain('owner and ranch');
    expect(COMMANDS.subscribe_observation?.description).toContain('at most three');
    expect(COMMANDS.subscribe_observation?.description).toContain(CLOAKED_SCAN_ATTACK_WINDOW_HELP);
    expect(COMMANDS.subscribe_observation?.description).toContain(
      'The active sweep also sends scan_detected to every cloaked pilot it resolves, including one already in range when the sweep starts.',
    );
    expect(observationHelp).toContain(CLOAKED_SCAN_ATTACK_WINDOW_HELP);
    expect(observationHelp).toContain(
      'The active sweep also sends scan_detected to every cloaked pilot it resolves, including one already in range when the sweep starts.',
    );
    expect(COMMANDS.subscribe_observation?.description).not.toContain('`');

    expect(captureHelp('get_battle_summary')).toContain('captor_kind');
    expect(captureHelp('get_battle_summary')).toContain('Attacks on lone, undefended claim beacons have no summary.');
    expect(captureHelp('get_battle_summary')).toContain(
      'The client does not refuse a battle id and does not invent a summary.',
    );
    expect(COMMANDS.get_battle_summary?.description).toContain(
      'Attacks on lone, undefended claim beacons have no summary.',
    );
    expect(captureHelp('list_battles')).toContain(
      'Attacks on lone, undefended claim beacons are not in this public battle list.',
    );
    expect(captureHelp('list_battles')).toContain('The client does not filter rows.');
    expect(COMMANDS.list_battles?.description).toContain('The client does not filter rows.');
    expect(COMMANDS.list_battles?.description).toContain('does not look up a system id');
    expect(COMMANDS.list_battles?.description).toContain('invalid system');
    expect(COMMANDS.list_battles?.schema?.system).toMatchObject({ type: 'string' });
    expect(COMMANDS.list_battles?.schema?.system?.enum).toBeUndefined();
    expect(COMMANDS.list_battles?.schema?.status).toBeUndefined();
    expect(COMMANDS.list_battles?.schema?.station).toBeUndefined();
    expect(captureHelp('get_battle_log')).toContain('plundered (cargo taken, hull left)');
    expect(captureHelp('get_battle_log')).toContain('Attacks on lone, undefended claim beacons have no replay.');
    expect(captureHelp('get_battle_log')).toContain('The client does not drop ticks the server sent.');
    expect(captureHelp('get_battle_log')).toContain('A completed battle stays readable for 14 days.');
    expect(COMMANDS.get_battle_log?.description).toContain('A completed battle stays readable for 14 days.');
    expect(COMMANDS.get_battle_log?.description).not.toContain('expired');
    const minesHelp = 'The Mines table lists mines that detonated. An omitted mines means none detonated that tick.';
    const gunsHelp =
      'The Guns table lists a station gun battery only when it sends status: ready, out_of_reach, no_ammo, unmaintained, damaged, or offline. Ship modules omit status and stay off that table.';
    const artilleryHelp =
      'The Artillery table lists shells fired into this battle. An omitted artillery means no shell that tick.';
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.get_battle_log?.description).toContain(minesHelp);
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.get_battle_log?.description).toContain(gunsHelp);
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.get_battle_log?.description).toContain(artilleryHelp);
    expect(COMMANDS.get_battle_log?.description).toContain(minesHelp);
    expect(COMMANDS.get_battle_log?.description).toContain(gunsHelp);
    expect(COMMANDS.get_battle_log?.description).toContain(artilleryHelp);
    expect(captureHelp('get_battle_log')).toContain(minesHelp);
    expect(captureHelp('get_battle_log')).toContain(gunsHelp);
    expect(captureHelp('get_battle_log')).toContain(artilleryHelp);
    expect(captureHelp('get_battle_log')).not.toContain('`');
    expect(captureHelp('get_battle_log')).not.toContain('stations or gates');

    const statusHelp = captureHelp('get_battle_status');
    expect(statusHelp).not.toContain('plundered (cargo taken, hull left)');
    expect(statusHelp).not.toContain('Boarding Event');
  });

  test('battle_stance documents board, optional target, and server-required marines', () => {
    const config = COMMANDS.battle_stance;
    expect(config?.usage).toContain('[target]');
    expect(config?.usage).toContain('[marines=N]');
    expect(config?.usage).toContain('intent=capture|plunder');
    expect(config?.description).toContain(
      "plunder robs another player's cargo and leaves the hull; plunder targets only players. Capture is the default for other hulls. A starter hull can be plundered and cannot be captured, and intent=capture or an omitted intent is refused at once. The client does not read capture_policy, does not detect a starter hull, and does not refuse the call. The server message prints as sent.",
    );
    expect(config?.description).toContain('server requires');
    expect(config?.description).toContain('board');
    expect(config?.description).toContain('marines');
    expect(config?.description).toContain('Does not cost a tick');
    expect(config?.example).toBe('spacemolt battle stance board pirate-1 marines=8');
    expect(config?.discoverWith).toEqual(expect.arrayContaining(['get_battle_status']));
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.battle_stance?.positionals).toEqual(['stance', 'target']);
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.battle_stance?.aliases).toEqual({
      stance: 'id',
      target_id: 'target',
    });
    expect(config?.required).toEqual(['stance']);
    expect(config?.schema?.id?.enum).toEqual(expect.arrayContaining(['board']));
    expect(config?.schema?.id?.description).toContain('target');
    expect(config?.schema?.id?.description).not.toContain('target_id');
    expect(config?.schema?.marines?.minimum).toBe(1);

    const generatedId = GENERATED_API_ROUTES['POST /api/v2/spacemolt_battle/stance']?.schema?.id?.description;
    expect(generatedId).toBe('Stance: fire, evade, brace, flee or board.');
    const idDescription = config?.schema?.id?.description ?? '';
    expect(idDescription).toContain(
      'Battle stance: fire (100% dmg dealt/taken), evade (0%/50%, costs fuel), brace (0%/25%, shields regen 2x), flee (0%/100%, auto-retreats to escape), or board (0%/100%, automatically closes for repeated latch attempts; the server requires target and marines).',
    );
    expect(idDescription).toContain('contested_same_tick');
    expect(idDescription).toContain(WILDLIFE_FLEE_WINDOW_HELP);
    expect(idDescription).not.toContain('target_id');

    expect(config?.description).toContain('effective speed');
    expect(config?.description).toContain('intercept');
    expect(config?.description).toContain('kite');
    expect(config?.schema?.target?.description).toContain('not capturable');

    const generatedTarget = GENERATED_API_ROUTES['POST /api/v2/spacemolt_battle/stance']?.schema?.target?.description;
    expect(generatedTarget).toBeDefined();
    expect(config?.schema?.target?.description).toBe(
      `${generatedTarget} Underscore aliases resolve hyphenated IDs on the server (pirate_1 matches pirate-1).`,
    );
    expect(config?.schema?.target?.description).toContain('pirate_1');
    expect(config?.schema?.target?.description).toContain('pirate-1');
    expect(config?.schema?.target?.description?.startsWith(generatedTarget ?? '')).toBe(true);

    const description = config?.description ?? '';
    const help = captureHelp('battle stance');
    for (const text of [description, help]) {
      expect(text).toContain(WILDLIFE_FLEE_WINDOW_HELP);
      expect(text.indexOf('Set your battle stance')).toBeLessThan(text.indexOf(WILDLIFE_FLEE_WINDOW_HELP));
      expect(text.indexOf(WILDLIFE_FLEE_WINDOW_HELP)).toBeLessThan(text.indexOf('For board'));
      expect(text).toContain('board against a pilot whose grant of safe passage binds you returns safe_passage.');
      expect(text).toContain(
        'A completed flee puts you at another POI in the system, the nearest with no hazard, battle, or mines if there is one.',
      );
      expect(text).toContain('The client does not pick the POI.');
      expect(text).not.toMatch(/\b(?:fire|evade|brace|flee)\b[^.]*returns safe_passage/);
      expect(text).not.toContain('grantor_id');
      expect(text).not.toContain('flee_required');
      expect(text).not.toContain('`');
      expect(text).not.toContain('attack or hunt still starts or joins');
      expect(text).toContain(LAWLESS_CITIZEN_BILLING_HELP);
      expect(text).toContain(LAWLESS_CITIZEN_BILLING_GAMESERVER);
      expect(text).not.toContain(LAWLESS_MUTUAL_DESTRUCTION_HELP);
      expect(text).not.toContain(LAWLESS_RESPAWN_BOUNTY_HELP);
      expect(text.indexOf('returns safe_passage.')).toBeLessThan(text.indexOf(LAWLESS_CITIZEN_BILLING_HELP));
      expect(text.indexOf(LAWLESS_CITIZEN_BILLING_HELP)).toBeLessThan(text.indexOf(LAWLESS_CITIZEN_BILLING_GAMESERVER));
    }
    expect(config?.schema?.id?.description).not.toContain('target_id');
    expect(config?.schema?.id?.description).toContain('auto-retreats to escape');
    expect(help).toContain('auto-retreats to escape');
    expect(help).toContain('[target]');
    expect(help).toContain('[marines=N]');
    expect(help).toContain('intent=capture|plunder');
    expect(help).toContain(
      "plunder robs another player's cargo and leaves the hull; plunder targets only players. Capture is the default for other hulls. A starter hull can be plundered and cannot be captured, and intent=capture or an omitted intent is refused at once. The client does not read capture_policy, does not detect a starter hull, and does not refuse the call. The server message prints as sent.",
    );
    expect(help).toContain('server requires');
    expect(help).toContain('Does not cost a tick');
    expect(help).toContain('effective speed');
    expect(help).toContain('intercept');
    expect(help).toContain('kite');
    expect(help).toContain('not capturable');
    expect(help).toContain('pirate_1');
    expect(help).toContain('pirate-1');

    expect(captureFullHelp()).toContain('Set stance (fire/evade/brace/flee/board; no tick)');

    const completionArgs = completionArgsForCommand('battle_stance', config);
    expect(completionArgs.find((arg) => arg.name === 'stance')).toMatchObject({
      kind: 'enum',
      values: expect.arrayContaining(['board']),
    });
    expect(completionArgs.some((arg) => arg.name === 'target')).toBe(true);
  });

  test('battle_default_stance documents the opening stance and does not add board', () => {
    const config = COMMANDS.battle_default_stance;
    expect(config).toBeDefined();
    if (!config) throw new Error('battle_default_stance command is missing');

    expect(config.usage).toBe('<stance>');
    expect(config.args).toEqual(['stance']);
    expect(config.required).toEqual(['stance']);
    expect(config.example).toBe('spacemolt battle default_stance auto');
    expect(config.seeAlso).toEqual(['get_ship', 'battle_stance']);
    expect(config.category).toBe('Battle');
    expect(config.category).not.toBe('Generated API');
    expect(config.route).toEqual({ tool: 'spacemolt_battle', action: 'default_stance', method: 'POST' });
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.battle_default_stance?.positionals).toEqual(['stance']);
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.battle_default_stance?.aliases).toEqual({ stance: 'id' });
    expect(config.aliases).toEqual({ stance: 'id' });
    expect(config.schema?.id?.enum).toEqual(['auto', 'fire', 'evade', 'brace', 'flee']);
    expect(config.schema?.id?.enum).not.toContain('board');
    expect(config.description).not.toContain('board');
    expect(config.description).not.toContain('`');
    expect(config.description).not.toBe(GENERATED_API_ROUTES['POST /api/v2/spacemolt_battle/default_stance']?.summary);

    const description = config.description ?? '';
    const help = captureHelp('battle default_stance');
    for (const text of [description, help]) {
      expect(text).toContain('auto, fire, evade, brace, or flee');
      expect(text).toContain('auto is fire when the ship has a weapon or a remote repairer, and flee otherwise');
      expect(text).toContain('A fight you start still opens at fire');
      expect(text).toContain('works in or out of battle and applies from the next battle');
      expect(text).toContain('resets to auto when it changes owner');
      expect(text).toContain('does not read the fit');
      expect(text).toContain('does not refuse the call');
      expect(text).toContain('does not reset the value locally');
      expect(text).not.toContain('board');
      expect(text).not.toContain('`');
    }
    expect(help).toContain('<stance>');
    expect(help).toContain('stance -> id');
    expect(help).toContain('See also:');
    expect(help).toContain('get_ship, battle stance');
    expect(help).toContain('spacemolt battle default_stance auto');

    expect(captureFullHelp()).toContain(
      'battle default_stance <stance>  Opening stance when pulled in (auto/fire/evade/brace/flee)',
    );

    const completionArgs = completionArgsForCommand('battle_default_stance', config);
    expect(completionArgs.find((arg) => arg.name === 'stance')).toMatchObject({
      kind: 'enum',
      values: ['auto', 'fire', 'evade', 'brace', 'flee'],
    });

    const shipHelp = captureHelp('get_ship');
    const shipDescription = COMMANDS.get_ship?.description ?? '';
    for (const text of [shipDescription, shipHelp]) {
      expect(text).toContain(
        'An omitted default_stance key means auto: fire with a weapon or remote repairer, else flee.',
      );
      expect(text).toContain('battle default_stance sets it');
      expect(text).not.toContain('`');
    }
    for (const command of ['get_status', 'get_state'] as const) {
      const text = COMMANDS[command]?.description ?? '';
      expect(text).not.toContain('battle_default_stance sets it');
      expect(captureHelp(command)).not.toContain('battle_default_stance sets it');
    }
  });

  test('battle_target help documents ID or name targeting for any combatant', () => {
    const config = COMMANDS.battle_target;
    expect(config?.usage).toContain('target_id_or_name');
    expect(config?.description).toContain('intact prizes');
    expect(config?.description).toContain('A target whose grant of safe passage binds you returns safe_passage.');
    expect(config?.description).not.toContain('grantor_id');
    expect(config?.example).toBe('spacemolt battle target "Pirate Skiff"');
    expect(config?.seeAlso).toEqual(expect.arrayContaining(['get_battle_status']));
    // Positional stays target_id (wire alias → id); not exposed on assembled CommandConfig
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.battle_target?.positionals).toEqual(['target_id']);
    expect(config?.schema?.id?.description).toContain('intact prizes');
    expect(config?.schema?.id?.description).toBe(
      'ID or name of any battle combatant from get_battle_status (players, pirates, police, drones, creatures, stations, or intact prizes). Board stance (not focus fire) rejects creatures, drones, and stations because they are not capturable. Underscore aliases resolve hyphenated IDs on the server (pirate_1 matches pirate-1).',
    );
    expect(config?.schema?.id?.description).not.toBe(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_battle/target']?.schema?.id?.description,
    );
    expect(config?.schema?.id?.description).toContain(
      'Underscore aliases resolve hyphenated IDs on the server (pirate_1 matches pirate-1).',
    );

    const help = captureHelp('battle target');
    expect(help).toContain('target_id_or_name');
    expect(help).toContain('intact prizes');
    expect(help).toContain('A target whose grant of safe passage binds you returns safe_passage.');
    expect(help).not.toContain('grantor_id');
    expect(help).toContain(
      'Board stance (not focus fire) rejects creatures, drones, and stations because they are not capturable.',
    );
    expect(help).toContain('Underscore aliases resolve hyphenated IDs on the server (pirate_1 matches pirate-1).');
    expect(help).not.toContain('Board attempts against');
    expect(help).not.toContain('entering the board stance');
    for (const kind of ['creatures', 'drones', 'stations'] as const) {
      expect(config?.description).toContain(kind);
      expect(help).toContain(kind);
    }

    // KD-9: Battle cheatsheet in full help stays aligned with command help
    expect(captureFullHelp()).toContain('Focus by ID or name (any combatant; no tick)');
  });

  test('arena group claims curated flats with distinct Battle copy and challenge player alias', () => {
    const arena = BUNDLED_COMMAND_REGISTRY.commandGroups.arena;
    expect(arena).toBeDefined();
    expect(Object.keys(arena?.actions ?? {}).sort()).toEqual([
      'accept',
      'cancel',
      'challenge',
      'challenges',
      'decline',
      'fight',
      'status',
    ]);

    const status = arena?.actions.status?.config;
    const challenge = arena?.actions.challenge?.config;
    const accept = arena?.actions.accept?.config;
    const decline = arena?.actions.decline?.config;
    const cancel = arena?.actions.cancel?.config;
    const challenges = arena?.actions.challenges?.config;
    const fight = arena?.actions.fight?.config;

    expect(status?.category).toBe('Battle');
    expect(challenge?.category).toBe('Battle');
    expect(accept?.category).toBe('Battle');
    expect(decline?.category).toBe('Battle');
    expect(cancel?.category).toBe('Battle');
    expect(challenges?.category).toBe('Battle');
    expect(fight?.category).toBe('Battle');

    expect(status?.description).toContain('arena lobby');
    expect(status?.description).toContain('live NPC-challenge match state');
    expect(challenge?.description).toContain('Challenge a pilot');
    expect(accept?.description).toContain('Accept the incoming arena challenge');
    expect(decline?.description).toContain('Decline the incoming arena challenge');
    expect(cancel?.description).toContain('Withdraw your own unanswered arena challenge');
    expect(challenges?.description).toContain('NPC arena trial');
    expect(challenges?.description).toContain('runners marked flees');
    expect(challenges?.description).toContain('win condition');
    expect(challenges?.description).toContain('reinforcement waves');
    expect(challenges?.description).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');
    expect(fight?.description).toContain('unlocked NPC trial');
    expect(fight?.description).toContain('opening enemies, win condition, and any reinforcement waves');
    expect(fight?.description).toContain('track the live objective with arena status');
    expect(fight?.description).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');

    expect(fight?.description).toContain('A ship with no fit crew is knocked out even if its hull holds.');
    expect(fight?.description).toContain('That includes players and arena opponents.');
    expect(fight?.description).toContain('A boarding party already aboard finishes its assault first.');
    expect(fight?.description).toContain('knocked out on the first tick');
    expect(fight?.description).toContain('The ship and crew are still restored when you leave the fight.');
    expect(fight?.description).toContain(
      'The client does not count crew, does not refuse the fight, and does not invent a crew field.',
    );
    expect(fight?.description).toContain('The server message prints as sent. Gameserver 0.837.4.');
    expect(fight?.description).not.toContain('fit_crew');

    const descriptions = [status, challenge, accept, decline, cancel, challenges, fight].map(
      (config) => config?.description,
    );
    expect(new Set(descriptions).size).toBe(7);
    const generatedSummary = GENERATED_API_ROUTES['POST /api/v2/spacemolt_arena/status']?.summary ?? '';
    expect(generatedSummary).toBeTruthy();
    for (const description of descriptions) {
      expect(description).not.toBe(generatedSummary);
    }

    expect(fight?.usage).toContain('<challenge_id>');
    expect(fight?.args).toEqual(['challenge_id']);
    expect(fight?.required).toEqual(['challenge_id']);
    expect(fight?.aliases).toEqual({ challenge_id: 'id' });
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.arena_fight?.positionals).toEqual(['challenge_id']);
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.arena_fight?.aliases).toEqual({ challenge_id: 'id' });
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.arena_challenges?.discoverWith).toEqual(['arena_status', 'get_poi']);
    expect(status?.seeAlso).toEqual(expect.arrayContaining(['arena_challenges', 'arena_fight']));
    expect(fight?.seeAlso).toEqual([
      'arena_challenges',
      'arena_status',
      'get_battle_status',
      'battle_target',
      'battle_stance',
    ]);

    expect(challenge?.usage).toContain('<player>');
    expect(challenge?.usage).toContain('[max_side_size=N]');
    expect(challenge?.args).toEqual(['player']);
    expect(challenge?.required).toEqual(['player']);
    expect(challenge?.aliases).toEqual({ player: 'id', player_id: 'id' });
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.arena_challenge?.positionals).toEqual(['player']);
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.arena_challenge?.aliases).toEqual({ player_id: 'id' });
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.arena_challenge?.discoverWith).toEqual([
      'get_poi',
      'get_nearby',
      'arena_status',
    ]);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_poi?.seeAlso).toEqual(['arena_status']);

    expect(BUNDLED_COMMAND_REGISTRY.commands.arena_status).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.arena_challenge).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.arena_challenge).toBeUndefined();

    const challengeHelp = captureHelp('arena challenge');
    expect(challengeHelp).toContain('<player>');
    expect(challengeHelp).toContain('max_side_size');
    expect(challengeHelp).toContain('solo duel');
    expect(challengeHelp).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');

    const statusHelp = captureHelp('arena status');
    expect(statusHelp).toContain('live NPC-challenge match state');
    expect(statusHelp).not.toContain('Consequence-free combat at an arena POI: challenge a pilot');
    expect(statusHelp).not.toContain('`');

    const challengesHelp = captureHelp('arena challenges');
    expect(challengesHelp).toContain('runners marked flees');
    expect(challengesHelp).toContain('reinforcement waves');
    expect(challengesHelp).not.toContain('`');

    const fightHelp = captureHelp('arena fight');
    expect(fightHelp).toContain('opening enemies, win condition, and any reinforcement waves');
    expect(fightHelp).toContain('track the live objective with arena status');
    expect(fightHelp).toContain('arena status');
    expect(fightHelp).toContain('rule_*');
    expect(fightHelp).toContain('refuses the whole side');
    expect(fightHelp).not.toContain('`');

    expect(fightHelp).toContain('A ship with no fit crew is knocked out even if its hull holds.');
    expect(fightHelp).toContain('That includes players and arena opponents.');
    expect(fightHelp).toContain('A boarding party already aboard finishes its assault first.');
    expect(fightHelp).toContain('knocked out on the first tick');
    expect(fightHelp).toContain('The ship and crew are still restored when you leave the fight.');
    expect(fightHelp).toContain('does not count crew');
    expect(fightHelp).toContain('does not refuse the fight');
    expect(fightHelp).toContain('does not invent a crew field');
    expect(fightHelp).toContain('The server message prints as sent. Gameserver 0.837.4.');
    expect(fightHelp).not.toContain('fit_crew');

    expect(captureFullHelp()).toContain(
      'arena status              Arena lobby: record, pending challenges, live match, XP cap',
    );
    expect(captureFullHelp()).toContain('arena challenge <player>  Consequence-free duel at an arena POI');
    expect(captureFullHelp()).toContain('arena challenges          NPC trials by series: READY / TRAVEL / LOCKED');
    expect(captureFullHelp()).toContain('arena fight <id>          Start an unlocked NPC trial at this arena');
  });

  test('fleet status and fleet invite help document arena-only fleets', () => {
    const statusHelp = captureHelp('fleet status');
    expect(statusHelp).toContain('arena-only');
    expect(statusHelp).toContain('unlimited at this arena');
    expect(statusHelp).not.toContain('Create and manage player fleets');
    expect(statusHelp).toContain('fleet create');
    expect(statusHelp).not.toContain('create_fleet');

    const inviteHelp = captureHelp('fleet invite');
    expect(inviteHelp).toContain('undocked at an arena');
    expect(inviteHelp).toContain('ordinary capacity');
    expect(inviteHelp).not.toContain('spacemolt fleet_invite');
    expect(inviteHelp).toContain('fleet create');
    expect(inviteHelp).not.toContain('create_fleet');

    const fullHelp = captureFullHelp();
    expect(fullHelp).toContain('Current fleet membership and members');
    expect(fullHelp).toContain('Invite a player');
    expect(fullHelp).not.toContain('undocked at an arena');
  });

  test('get_system help points ship counts and fuel at the replacement commands', () => {
    const description =
      'List current-system POIs and connected systems. Use IDs from this output for travel and jump. Each POI includes a ship count when your ship has a ship scanner: other uncloaked players (online, offline, and docked), pirates, empire NPCs, and leviathans. Your own ship and wildlife are not counted. It is a count, not a roster; ships at your POI are on get_nearby. Fuel and services are on get_poi. base_type separates a station, an outpost, and a mobile base, and it is omitted when has_base is false. The POI type can still be station for all three. ' +
      FACTION_CLAIM_CONTROL_HELP +
      " The Battles list excludes attacks on lone, undefended claim beacons. The client prints active_battle as sent. It does not drop a battle the server sent, and it does not invent a battle id. Pilots at the POI can see the fight and join it. local_laws shows each claimant's rules and your own rights. An unclaimed system omits the key. police_level measures empire security. Factions can patrol a claimed system and enforce their own laws. The printed number stays the sent police_level. The client does not add faction patrols into it. Compare local_laws_etag across visits. Control scores and enforcement reports can change without changing the etag. The value none means no active claim.";
    expect(COMMANDS.get_system?.description).toBe(description);
    expect(description).toContain('control score from 0 to 100');
    expect(description).toContain('The strongest rival claim reduces that score.');
    expect(description).toContain('control grants no exclusive rights');
    expect(description).toContain('The client does not filter claims.');
    expect(description).not.toContain('score is filtered');
    expect(description).not.toContain('visiting fleet');
    expect(description).not.toContain('earns no points');
    expect(description).toContain('treaty_id is the oldest public proclamation that makes the claim.');
    expect(description).toContain('faction treaty_view reads the terms.');
    expect(description).toContain('The client does not check that the treaty exists.');
    expect(description).toContain(
      'Restricted yes means that claimant requires a construction_permit to found a fixed station, an outpost, or a gate end there.',
    );
    expect(description).toContain('Claim beacons need no permit.');
    expect(description).toContain('prints Restricted from construction_restricted');
    expect(description).toContain('does not compute a control threshold');
    expect(description).not.toContain('75');
    expect(description).not.toContain('65');
    expect(description).not.toContain('existing gate');
    expect(description).toContain('The Battles list excludes attacks on lone, undefended claim beacons.');
    expect(description).toContain('The client prints active_battle as sent.');
    expect(description).toContain('It does not drop a battle the server sent, and it does not invent a battle id.');
    expect(description).toContain('Pilots at the POI can see the fight and join it.');
    expect(description).toContain('ship scanner');
    expect(description).toContain('ship count');
    expect(description).toContain('get_poi');
    expect(description).toContain('Fuel and services');
    expect(description).toContain(
      'base_type separates a station, an outpost, and a mobile base, and it is omitted when has_base is false.',
    );
    expect(description).toContain('The POI type can still be station for all three.');
    expect(description).toContain(
      'List current-system POIs and connected systems. Use IDs from this output for travel and jump.',
    );
    expect(description).not.toContain('`');
    expect(description).not.toContain('fuel_reserve');
    expect(description).not.toContain('(N online)');

    const help = captureHelp('get_system');
    expect(help).toContain('ship scanner');
    expect(help).toContain('ship count');
    expect(help).toContain('get_poi');
    expect(help).toContain('Fuel and services');
    expect(help).toContain(
      'base_type separates a station, an outpost, and a mobile base, and it is omitted when has_base is false.',
    );
    expect(help).toContain('The POI type can still be station for all three.');
    expect(help).toContain('The Battles list excludes attacks on lone, undefended claim beacons.');
    expect(help).toContain('The client prints active_battle as sent.');
    expect(help).toContain('does not drop a battle the server sent');
    expect(help).toContain('does not invent a battle id');
    expect(help).toContain('Pilots at the POI can see the fight and join it.');
    expect(help).toContain('The strongest rival claim reduces that score.');
    expect(help).toContain('treaty_id is the oldest public proclamation that makes the claim.');
    expect(help).toContain('faction treaty_view reads the terms.');
    expect(help).toContain('The client does not check that the treaty exists.');
    expect(help).toContain(
      'Restricted yes means that claimant requires a construction_permit to found a fixed station, an outpost, or a gate end there.',
    );
    expect(help).toContain('Claim beacons need no permit.');
    expect(help).toContain('does not compute a control threshold');
    expect(help).not.toContain('75');
    expect(help).not.toContain('65');
    expect(help).not.toContain('existing gate');
    expect(help).not.toContain('score is filtered');
    expect(help).toContain("local_laws shows each claimant's rules and your own rights.");
    expect(help).toContain('An unclaimed system omits the key.');
    expect(help).toContain('police_level measures empire security.');
    expect(help).toContain('Factions can patrol a claimed system and enforce their own laws.');
    expect(help).toContain('The printed number stays the sent police_level.');
    expect(help).toContain('The client does not add faction patrols into it.');
    expect(help).toContain('Compare local_laws_etag across visits.');
    expect(help).toContain('Control scores and enforcement reports can change without changing the etag.');
    expect(help).toContain('The value none means no active claim.');
    expect(help).not.toContain('24-hour');
    expect(help).not.toContain('lower gun');
    expect(help).not.toContain('earns no points');
    expect(help).not.toContain('visiting fleet');
    expect(help).not.toContain('law credit');
    expect(help).toContain('See also:');
    expect(help).toContain('travel, jump, get_poi');
    expect(help).not.toContain('`');
    expect(help).not.toContain('fuel_reserve');
    expect(help).not.toContain('fuel_capacity');
    expect(help).not.toContain('fuel_price');
    expect(help).not.toContain('Fuel:');
  });

  test('get_local_laws help states access rights and does not refuse the call', () => {
    const description = COMMANDS.get_local_laws?.description ?? '';
    expect(description).toBe(QUERY_REFERENCE_COMMAND_OVERRIDES.get_local_laws?.description ?? '');
    expect(description).toContain("Check a charted system's laws and your own rights under each claim.");
    expect(description).toContain('Omit system_id for the current system');
    expect(description).toContain('charted system id or name');
    expect(description).toContain('current laws, scheduled changes, and your strongest access right');
    expect(description).toContain('Entry allows entering and staying.');
    expect(description).toContain('Extraction includes entry.');
    expect(description).toContain('An empty right means no access permit.');
    expect(description).toContain('exemptions are restricted acts your treaty permits.');
    expect(description).toContain('Under an aggression law, aggression alone permits initiating combat.');
    expect(description).toContain('Killing still requires murder authority.');
    expect(description).toContain('Only your own faction includes enforcement.');
    expect(description).toContain('The client does not check the chart and does not refuse the call.');
    expect(description).toContain('Check licenses for specific cargo, fitted modules, wild species, and ranch brands.');
    expect(description).toContain('exemptions may include fleet_passage, which waives the fleet gun limit only.');
    expect(description).toContain('Compare local_laws_etag with the last visit.');
    expect(description).toContain('The value none means no active faction claim.');
    expect(description).not.toContain('24-hour');
    expect(description).not.toContain('lower gun');
    expect(description).not.toContain('`');
    expect(description).not.toContain('earns no points');
    expect(description).not.toContain('visiting fleet');
    expect(description).not.toContain('law credit');
    expect(COMMANDS.get_local_laws?.usage).toContain('[system_id]');
    expect(COMMANDS.get_local_laws?.args).toEqual(['system_id']);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_local_laws?.positionals).toEqual(['system_id']);

    const help = captureHelp('get_local_laws');
    expect(help).toContain('Omit system_id for the current system');
    expect(help).toContain('does not check the chart and does not refuse the call');
    expect(help).toContain('Check licenses for specific cargo, fitted modules, wild species, and ranch brands.');
    expect(help).toContain('fleet_passage, which waives the fleet gun limit only');
    expect(help).toContain('Compare local_laws_etag with the last visit.');
    expect(help).toContain('The value none means no active faction claim.');
    expect(help).toContain('See also:');
    expect(help).toContain('get_system, find_route');
    expect(help).not.toContain('`');

    expect(COMMANDS.find_route?.description).toContain('Each charted step can include local_laws.');
    expect(COMMANDS.find_route?.description).toContain('An uncharted or unclaimed step omits the key.');
    expect(COMMANDS.find_route?.description).toContain('The client does not invent a law.');
    expect(COMMANDS.get_map?.description).not.toContain('local_laws');
    expect(COMMANDS.search_systems?.description).not.toContain('local_laws');
    expect(COMMANDS.get_map?.description).not.toContain('law credit');
    expect(COMMANDS.search_systems?.description).not.toContain('visiting fleet');
    expect(COMMANDS.find_route?.description).not.toContain('local_laws_etag');
    expect(COMMANDS.get_map?.description).not.toContain('local_laws_etag');
    expect(COMMANDS.search_systems?.description).not.toContain('local_laws_etag');
    expect(COMMANDS.get_map?.description).not.toContain('police_level');
    expect(COMMANDS.search_systems?.description).not.toContain('empire security');
  });

  test('get_system_agents help is deprecated and Discover-with lists name get_nearby then get_system', () => {
    const description =
      'Deprecated and going away. Always returns an empty agent list. Use get_nearby for the ships at your POI, and get_system with a ship scanner for ship counts at the other POIs.';
    expect(CURATED_COMMAND_DESCRIPTIONS.get_system_agents).toBe(description);
    expect(COMMANDS.get_system_agents?.description).toBe(description);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_system_agents?.description).toBeUndefined();
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_system_agents?.seeAlso).toEqual(['get_nearby', 'get_system']);

    const help = captureHelp('get_system_agents');
    expect(help).toContain('Deprecated');
    expect(help).toContain('empty');
    expect(help).toContain('get_nearby');
    expect(help).toContain('get_system');
    expect(help).not.toContain('uncloaked online players');
    expect(help).toContain('See also: get_nearby, get_system');

    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.fleet_invite?.discoverWith).toEqual(['get_nearby', 'get_system']);
    expect(CORE_COMMAND_OVERRIDES.subscribe_observation?.discoverWith).toEqual(['get_nearby', 'get_system']);

    for (const command of ['fleet invite', 'subscribe_observation']) {
      const discover = discoverSection(captureHelp(command));
      expect(discover.split('\n').filter((line) => line.trim() === 'spacemolt get_nearby')).toHaveLength(1);
      expect(discover.split('\n').filter((line) => line.trim() === 'spacemolt get_system')).toHaveLength(1);
      expect(discover).not.toContain('get_system_agents');
    }
  });

  test('passenger list_station help documents a remote charted station', () => {
    const description =
      'List citizens waiting for transport at a station. id is a station base ID or station POI ID for another charted station while docked anywhere. A remote view needs docking access at that station. Omitting it keeps the current station. The call still requires being docked, not in flight. Uncharted frontier stations stay hidden. Faction stations still apply their docking access rules. The client does not check docking, charted stations, frontier stations, or whether the caller is in flight. A waiting passenger can show Access denied when station access rules deny you docking or the destination station is offline, and you can still load them. Reputation and active battles are separate. The client does not check access, does not check that the station is offline, and does not refuse passenger load. A private station has no waiting citizens, and the server text says why. Human output prints market_conditions as sent, including when waiting is empty, above No passengers waiting. The client does not add a reason line, does not replace No passengers waiting, and does not invent the sentence. Gameserver 0.853.4.';
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.passenger?.actions.list_station?.config;
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.passenger_list_station?.usage).toBe('[id]');
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.passenger_list_station?.positionals).toEqual(['id']);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.passenger_list_station?.aliases).toEqual({ base_id: 'id' });
    expect(config?.usage).toBe('[id]');
    expect(config?.args).toEqual(['id']);
    expect(config?.aliases).toEqual({ base_id: 'id' });
    expect(config?.description).toBe(description);
    expect(config?.description).not.toContain('current docked station');
    expect(config?.example).toBe(
      'spacemolt passenger list_station nova_central; spacemolt passenger list_station base_id=nova_central',
    );
    expect(config?.schema?.id?.description).toContain('Base ID or station POI ID');
    expect(config?.schema).not.toHaveProperty('base_id');
    expect(BUNDLED_COMMAND_REGISTRY.commands.list_station_passengers).toBeUndefined();

    const help = captureHelp('passenger list_station');
    expect(help).toContain(description);
    expect(help).toContain('spacemolt passenger list_station [id]');
    expect(help).toContain('spacemolt passenger list_station nova_central');
    expect(help).toContain('spacemolt passenger list_station base_id=nova_central');
    expect(help).toContain('base_id -> id');
    expect(help).not.toContain('<args...>');
    expect(help).not.toContain('current docked station');
    expect(help).not.toContain('spacemolt list_station_passengers');
    expect(help).toContain(
      'A waiting passenger can show Access denied when station access rules deny you docking or the destination station is offline, and you can still load them.',
    );
    expect(help).toContain('Reputation and active battles are separate.');
    expect(help).not.toContain('temporary closures');
    expect(help).toContain(
      'The client does not check access, does not check that the station is offline, and does not refuse passenger load.',
    );
    expect(help).toContain('A private station has no waiting citizens, and the server text says why.');
    expect(help).toContain(
      'Human output prints market_conditions as sent, including when waiting is empty, above No passengers waiting.',
    );
    expect(help).toContain(
      'The client does not add a reason line, does not replace No passengers waiting, and does not invent the sentence.',
    );

    const loadHelp = captureHelp('passenger load');
    expect(loadHelp).toContain(
      "You can still load a waiting passenger when the destination's access rules bar docking.",
    );
    expect(loadHelp).toContain('The client does not check access and does not refuse the call.');
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.passenger?.actions.load?.config?.description).toContain(
      "You can still load a waiting passenger when the destination's access rules bar docking.",
    );
  });

  test('passenger unload help documents all-passenger bulk unload', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.passenger?.actions.unload?.config;
    expect(config?.usage).toContain('all');
    expect(config?.usage).toContain('target=lounge');
    expect(config?.description).toContain('Pass "all" to put every passenger off at once');
    expect(config?.description).toContain('target=lounge');
    expect(config?.schema?.target?.type).toBe('string');
    expect(BUNDLED_COMMAND_REGISTRY.commands.unload_passenger).toBeUndefined();

    const help = captureHelp('passenger unload');
    expect(help).toContain('Pass "all" to put every passenger off at once');
    expect(help).toContain('or "all" to put every passenger off at once');
    expect(help).toContain('target');
    expect(help).toContain('Transit Lounge');
    expect(help).toContain('spacemolt passenger unload');
    expect(help).not.toContain('spacemolt unload_passenger');
    expect(help).toContain('Passengers already aboard keep their trip, and delivery still needs docking access.');
    expect(help).toContain('The client does not check docking and does not refuse the call.');
    expect(help).toContain('The server message prints as sent.');
  });

  test('fleet board seeAlso names passenger list', () => {
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.fleet_board?.seeAlso).toEqual([
      'fleet_disembark',
      'fleet_status',
      'passenger_list',
    ]);
    const help = captureHelp('fleet board');
    expect(help).toContain('See also: fleet disembark, fleet status, passenger list');
    expect(help).not.toContain('list_passengers');
    expect(help).toContain(
      'The carrier needs a free seat: passenger berths, plus one rider seat per bay slot on a carrier hull.',
    );
    expect(help).toContain('A faction-mate with no ship can board without a passenger cabin.');
    expect(help).toContain('bay_ship_id');
    expect(help).toContain('no_ship_bay');
    expect(help).toContain(
      "On a flight deck (Iron Fleet, Iron Tide), a member of that carrier's fleet can also land during a battle or with an aggression timer.",
    );
    expect(help).toContain('Landing takes them out of the battle.');
    expect(help).toContain(
      'Each pilot who boards with their ship adds one to the fleet cap while they stay in the fleet.',
    );
    expect(help).toContain('does not keep a hull allowlist');
    expect(help).toContain('does not refuse the call for battle, aggression, fleet size, or hull');
    expect(help).not.toContain('free berths');
    expect(help).not.toContain('`');
  });

  test('buy_ship_license and commission_ship document per-design licensing and faction funding', () => {
    const license = BUNDLED_COMMAND_REGISTRY.commands.buy_ship_license;
    expect(license?.usage).toContain('ship_class');
    expect(license?.description).toContain('specific ship design');
    expect(license?.required).toEqual(['ship_class']);
    expect(license?.schema?.ship_class?.type).toBe('string');
    expect(license?.schema?.empire).toBeUndefined();
    expect(license?.description).toContain('empire reputation requirement');
    expect(license?.description).toContain("your faction's own station");
    expect(license?.description).toContain('Piloting');
    expect(license?.description).toContain('T1=1M, T2=5M, T3=10M, T4=20M, T5=50M');
    expect(license?.description).toContain("10% of the current market value of the hull's build materials");
    expect(license?.description).toContain("hull's empire treasury");
    expect(license?.description).toContain('split that royalty evenly among all pirate station managers');
    expect(license?.description).toContain('not your crafting cost');
    expect(license?.description).toContain('changes as market prices move');
    expect(license?.description).toContain('Starter, prestige, and pirate boss flagships cannot be licensed');
    expect(license?.description).toContain('Pirate boss flagships are capture-only');
    expect(license?.description).not.toContain('`');

    const commission = BUNDLED_COMMAND_REGISTRY.commandGroups.commission?.actions.ship?.config;
    expect(commission?.usage).toContain('fund_from_faction');
    expect(commission?.description).toContain('fund_from_faction');
    expect(commission?.schema?.fund_from_faction?.type).toBe('boolean');
    expect(commission?.usage).toContain('bare_hull=true/false');
    expect(commission?.usage).toContain('source_missing_materials=true/false');
    expect(commission?.usage).toContain('provide_materials=true/false');
    expect(commission?.description).toContain('bare_hull=true');
    expect(commission?.description).toContain('source_missing_materials=true');
    expect(commission?.description).toContain('Do not combine provide_materials with source_missing_materials');
    expect(commission?.description).toContain('do not market-source missing materials');
    expect(commission?.description).toContain(
      'A faction-funded build pays labor and the per-build royalty from the treasury.',
    );
    expect(commission?.description).toContain(
      'A faction order the storage or treasury cannot cover returns missing_faction_materials or commission_failed, not persist_failed, and takes nothing.',
    );
    expect(commission?.description).toContain(
      'The client does not check storage or the treasury and does not refuse the call.',
    );
    const refusedAt = (commission?.description ?? '').indexOf('A faction order the storage or treasury cannot cover');
    expect(refusedAt).toBeGreaterThan((commission?.description ?? '').indexOf('per-build royalty'));
    expect(refusedAt).toBeLessThan((commission?.description ?? '').indexOf('Members of an allied faction'));
    expect(commission?.description).not.toContain('royalty credit');
    expect(commission?.description).not.toContain('royalty_percent');
    expect(commission?.description).toContain('NPC, empire, and faction yards');
    expect(commission?.description).toContain('buy_ship_license');
    expect(commission?.description).toContain('required_reputation');
    expect(commission?.description).toContain("your faction's own station");
    expect(commission?.description).toContain(
      "A faction buy_ship_license for this hull covers required_reputation at your faction's own station; Piloting still applies to flyable hulls when the catalog sends a level; a hull which omits piloting_required needs no Piloting skill; shipyard tier and materials still apply. The client does not check Piloting, the achievement, or the five hull ids.",
    );
    const commissionDescription = commission?.description ?? '';
    const commissionAlliedAt = commissionDescription.indexOf('Members of an allied faction');
    expect(commissionAlliedAt).toBeGreaterThan(commissionDescription.indexOf("your faction's own station"));
    const commissionAllied = commissionDescription.slice(commissionAlliedAt);
    expect(commissionAllied.startsWith('Members of an allied faction')).toBe(true);
    expect(commissionAllied).toContain('ally_shipyard_access');
    expect(commissionAllied).toContain("fund_from_faction=true, under the station owner's ship licenses");
    expect(commissionAllied).toContain('their own faction storage at that station');
    expect(commissionAllied).toContain('their own treasury pays labor and the empire royalty');
    expect(commissionAllied).toContain('ManageTreasury in their own faction');
    expect(commissionAllied).toContain("The station owner's treasury and storage are not charged.");
    expect(commissionAllied).toContain('They still need the piloting level when the catalog sends a level.');
    expect(commissionAllied).toContain('Prestige hulls still need their own achievements.');
    expect(commissionAllied).toContain('Mobile bases stay members-only.');
    expect(commissionAllied).toContain(
      'A build already placed finishes if the alliance ends or the toggle is turned off.',
    );
    expect(commissionAllied).toContain(
      'catalog type=ships commissionable=true lists the hulls an ally can build at that station.',
    );
    expect(commissionAllied).not.toContain('reputation');
    expect(commissionAllied).not.toContain('waived');
    expect(commission?.description).toContain('Piloting');
    expect(commission?.description).not.toContain('Piloting, shipyard tier, and materials still apply.');
    expect(commission?.description).toContain('Piloting still applies to flyable hulls');
    expect(commission?.description).toContain('do not apply to those mobile-base blueprints');
    expect(commission?.description).toContain('mobile_base');
    expect(commission?.description).toContain('not a new route');
    expect(commission?.description).toContain('faction jump_mobile_base');
    expect(commission?.description).not.toContain('`');
    expect(commission?.example).toBe('spacemolt commission ship viper source_missing_materials=true');
    expect(commission?.seeAlso).toEqual(['commission_quote', 'commission_status', 'catalog', 'buy_ship_license']);
    expect(commission?.args).toEqual(['ship_class', 'provide_materials']);
    expect(commission?.schema?.bare_hull?.type).toBe('boolean');
    expect(commission?.schema?.source_missing_materials?.type).toBe('boolean');
    expect(CURATED_COMMAND_DESCRIPTIONS.commission_ship).toBe(
      "Commission a ship at this shipyard. Default fitted; optional bare_hull. Empire/NPC: credits, provide_materials, or source_missing_materials (not both). Faction yards: fund_from_faction=true (ManageTreasury), no market sourcing. A faction license covers required_reputation at your faction's own station; Piloting still applies to flyable hulls when the catalog sends a level. A hull which omits piloting_required needs no Piloting skill. A mobile-base blueprint is a faction station: faction-funded at a tier-four faction yard with fund_from_faction=true, or player-funded at that empire's capital in any normal payment mode. The capital order needs faction membership and ManageBases and reserves the one mobile-base slot. bare_hull does not apply to mobile bases. Ship modules and piloting do not apply, and the arguments are unchanged.",
    );
    expect(commission?.description).toContain('fund_from_faction=true still applies');
    expect(commission?.description).toContain("player-funded at that empire's capital");
    expect(commission?.description).toContain('any normal payment mode');
    expect(commission?.description).toContain('faction membership and ManageBases');
    expect(commission?.description).toContain("the faction's one mobile-base slot");
    expect(commission?.description).toContain('appears next to the capital and belongs to the faction');
    expect(commission?.description).toContain('bare_hull does not apply to mobile bases');
    expect(commission?.description).toContain('Those hull ids are examples, not a client allowlist');
    expect(commission?.description).not.toContain('does not name');
    expect(commission?.description).not.toContain('route description');
    const membersOnly = commissionDescription.split('Mobile bases stay members-only').length - 1;
    expect(membersOnly).toBe(1);
    expect(commissionDescription.indexOf('Mobile bases stay members-only.')).toBeLessThan(
      commissionDescription.indexOf('A catalog ship whose entry has mobile_base'),
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.commission_ship).not.toBe(commission?.description);

    const licenseHelp = captureHelp('buy_ship_license');
    expect(licenseHelp).toContain('ship_class');
    expect(licenseHelp).toContain('specific ship design');
    expect(licenseHelp).toContain('empire reputation requirement');
    expect(licenseHelp).toContain('Piloting');
    expect(licenseHelp).toContain('T1=1M, T2=5M, T3=10M, T4=20M, T5=50M');
    expect(licenseHelp).toContain("current market value of the hull's build materials");
    expect(licenseHelp).toContain('pirate station managers');
    expect(licenseHelp).toContain('not your crafting cost');
    expect(licenseHelp).toContain('capture-only');

    const commissionHelp = captureHelp('commission ship');
    expect(commissionHelp).toContain('fund_from_faction');
    expect(commissionHelp).toContain('bare_hull=true/false');
    expect(commissionHelp).toContain('source_missing_materials=true/false');
    expect(commissionHelp).toContain('Do not combine provide_materials with source_missing_materials');
    expect(commissionHelp).toContain('do not market-source missing materials');
    expect(commissionHelp).toContain('pays labor and the per-build royalty from the treasury');
    expect(commissionHelp).toContain(
      'A faction order the storage or treasury cannot cover returns missing_faction_materials or commission_failed, not persist_failed, and takes nothing.',
    );
    expect(commissionHelp).toContain('The client does not check storage or the treasury and does not refuse the call.');
    expect(commissionHelp).not.toContain('royalty credit');
    expect(commissionHelp).toContain('If true, commission only the hull without its default module loadout.');
    expect(commissionHelp).toContain('Do not combine with provide_materials.');
    expect(commissionHelp).toContain('spacemolt commission ship viper source_missing_materials=true');
    expect(commissionHelp).toContain('Piloting still applies to flyable hulls when the catalog sends a level');
    expect(commissionHelp).toContain('a hull which omits piloting_required needs no Piloting skill');
    expect(commissionHelp).toContain('The client does not check Piloting, the achievement, or the five hull ids.');
    expect(commissionHelp).not.toContain('Small Claims');
    expect(commissionHelp).not.toContain('Write-Off');
    expect(commissionHelp).not.toContain('No Fixed Address');
    expect(commissionHelp).toContain('do not apply to those mobile-base blueprints');
    expect(commissionHelp).toContain("player-funded at that empire's capital");
    expect(commissionHelp).toContain('bare_hull does not apply to mobile bases');
    expect(commissionHelp).toContain('Those hull ids are examples, not a client allowlist');
    expect(commissionHelp).not.toContain('does not name');
    expect(commissionHelp).not.toContain('Piloting, shipyard tier, and materials still apply.');
    expect(commissionHelp).not.toContain('`');
    expect(commissionHelp).toMatch(/Arguments:\n {2}ship_class, provide_materials\n/);
    expect(commissionHelp).toContain('buy_ship_license');
    expect(commissionHelp).toContain('required_reputation');
    expect(commissionHelp).toContain('ally_shipyard_access');
    expect(commissionHelp).toContain("under the station owner's ship licenses");
    expect(commissionHelp).toContain('empire royalty');
    expect(commissionHelp).toContain('catalog type=ships commissionable=true');
    const helpAllied = commissionHelp.slice(commissionHelp.indexOf('Members of an allied faction'));
    expect(helpAllied).not.toContain('reputation waived');
  });

  test('catalog commissionable documents faction-licensed hulls at own station', () => {
    const catalog = BUNDLED_COMMAND_REGISTRY.commands.catalog;
    expect(catalog?.description).toContain(
      'Browse reference data such as ships, items, skills, recipes, and facilities.',
    );
    expect(catalog?.description).toContain(
      'Mining lock/selection constants are on catalog_dump (GET /api/catalog.json), not on this paginated command.',
    );
    expect(catalog?.description).toContain(RECIPE_VENUE_HELP);
    expect(catalog?.description).not.toContain(
      'Recipe venue fields hand_craftable and produced_by_facility_ids are on catalog_dump, not this paginated command.',
    );
    expect(catalog?.description).toContain(
      'Module entries do not list skill requirements. Skills do not gate fitting a module you own; slots, CPU, power, and module-specific limits such as one boarding-contact defense decide the fit.',
    );
    expect(catalog?.description).toContain(
      'Hazard mining reduction and the hazard scan filter each use only the strongest fitted module. Hazard resistance adds to damage-type resistance and the total caps at 90%.',
    );
    expect(catalog?.description).toContain('rounds_per_item is omitted when one item fills the magazine.');
    expect(catalog?.description).toContain('rounds_per_shot is omitted when the weapon fires one round.');
    expect(catalog?.description).toContain(
      'It does not print 1 for an omitted key and does not compute how many items fill the magazine.',
    );
    expect(catalog?.description).not.toContain('Hazard resistance uses only the strongest');
    expect(catalog?.description).toContain('This does not change ship Piloting, recipe gates, or facility gates.');
    expect(catalog?.description).toContain('A hull which omits piloting_required needs no Piloting skill.');
    expect(catalog?.description).toContain('Piloting still applies when the catalog sends a level.');
    expect(catalog?.description).toContain(
      'The client does not check Piloting, the achievement, or the five hull ids.',
    );
    expect(catalog?.description).not.toContain('Small Claims');
    expect(catalog?.description).not.toContain('Write-Off');
    expect(catalog?.description).not.toContain('No Fixed Address');
    expect(catalog?.schema?.commissionable?.type).toBe('boolean');
    expect(catalog?.schema?.commissionable?.description).toContain('licensed with buy_ship_license');
    expect(catalog?.schema?.commissionable?.description).toContain("your faction's own station");
    expect(catalog?.schema?.commissionable?.description).toContain('reputation waived');
    expect(catalog?.schema?.commissionable?.description).toContain(
      "At your faction's own station this includes hulls licensed with buy_ship_license (reputation waived; Piloting still applies when the catalog sends a level, and yard tier still applies). A hull which omits piloting_required needs no Piloting skill.",
    );
    expect(catalog?.schema?.commissionable?.description).toContain(
      'Piloting still applies when the catalog sends a level, and yard tier still applies',
    );
    const catalogCommissionable = catalog?.schema?.commissionable?.description ?? '';
    const catalogAlliedAt = catalogCommissionable.indexOf('Members of an allied faction');
    expect(catalogAlliedAt).toBeGreaterThan(catalogCommissionable.indexOf('reputation waived'));
    const catalogAllied = catalogCommissionable.slice(catalogAlliedAt);
    expect(catalogAllied.startsWith('Members of an allied faction')).toBe(true);
    expect(catalogAllied).toContain('ally_shipyard_access');
    expect(catalogAllied).toContain("fund_from_faction=true, under the station owner's ship licenses");
    expect(catalogAllied).toContain('their own faction storage at that station');
    expect(catalogAllied).toContain('their own treasury pays labor and the empire royalty');
    expect(catalogAllied).toContain('ManageTreasury in their own faction');
    expect(catalogAllied).toContain("The station owner's treasury and storage are not charged.");
    expect(catalogAllied).toContain('They still need the piloting level when the catalog sends a level.');
    expect(catalogAllied).toContain('Prestige hulls still need their own achievements.');
    expect(catalogAllied).toContain('Mobile bases stay members-only.');
    expect(catalogAllied).toContain(
      'A build already placed finishes if the alliance ends or the toggle is turned off.',
    );
    expect(catalogAllied).toContain(
      'catalog type=ships commissionable=true lists the hulls an ally can build at that station.',
    );
    expect(catalogAllied).not.toContain('reputation');
    expect(catalogAllied).not.toContain('waived');
    expect(catalog?.example).toContain('commissionable=true');
    expect(catalog?.example).toContain('type=skills id=refining');
    expect(catalog?.seeAlso).toEqual([
      'catalog_dump',
      'get_guide',
      'get_commands',
      'commission_ship',
      'buy_ship_license',
    ]);
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_skills?.seeAlso).toEqual(['catalog']);

    const help = captureHelp('catalog');
    expect(help).toContain(RECIPE_VENUE_HELP);
    expect(help).toContain('A hull which omits piloting_required needs no Piloting skill.');
    expect(help).toContain('Piloting still applies when the catalog sends a level.');
    expect(help).toContain('The client does not check Piloting, the achievement, or the five hull ids.');
    expect(help).toContain('licensed with buy_ship_license');
    expect(help).toContain('reputation waived');
    expect(help).toContain('Piloting still applies when the catalog sends a level, and yard tier still applies');
    expect(help).toContain('ally_shipyard_access');
    expect(help).toContain('catalog type=ships commissionable=true lists the hulls an ally can build at that station.');
    const catalogHelpAllied = help.slice(help.indexOf('Members of an allied faction'));
    expect(catalogHelpAllied).not.toContain('reputation waived');
    expect(help).toContain('catalog_dump');
    expect(help).toContain('(ships|skills|recipes|items|facilities)');
  });

  test('catalog_dump is a public unauthenticated dump with a client-only refresh flag', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.catalog_dump;
    expect(config?.route).toEqual({
      tool: 'public',
      action: 'catalog-dump',
      method: 'GET',
      rootPath: 'api/catalog.json',
      publicUnauthenticated: true,
      bareResponse: true,
    });
    expect(config?.clientOnlyFields).toEqual(['refresh']);
    expect(config?.schema?.refresh?.type).toBe('boolean');
    expect(config?.schema?.refresh?.description).toContain('Not a query parameter');
    expect(config?.seeAlso).toEqual(['catalog', 'get_guide', 'get_version']);
    expect(config?.description).toContain('1 request/minute/IP');
    expect(config?.description).toContain(
      'A revalidation which sends If-None-Match and receives 304 does not count against that 1-per-minute limit.',
    );
    expect(config?.description).toContain('Only a full download does.');
    expect(config?.description).toContain(
      'A full download that is refused is still 429, Rate limited — 1 request per minute per IP.',
    );
    expect(config?.description).toContain('cached locally for one hour');
    expect(config?.description).toContain('refresh=true');
    expect(config?.description).toContain('get_version');
    expect(config?.description).toContain('get_guide miner');
    expect(config?.description).toContain('rare_ore_access');
    expect(config?.description).toContain('deep_core_access');
    expect(config?.description).toContain(RECIPE_VENUE_HELP);
    expect(config?.description).not.toContain('is dump-only');
    expect(config?.description).toContain('no longer include required_skills');
    expect(config?.description).toContain('0.630.7');
    expect(config?.example).toContain("--jq '.recipes[] | {id,facility_only,category,produced_by_facility_ids}'");
    expect(config?.example).not.toContain('hand_craftable');
    expect(config?.example).toContain("--jq '.skills[] | {id,name,description}'");

    const help = captureHelp('catalog_dump');
    expect(help).toContain('1 request/minute/IP');
    expect(help).toContain(
      'A revalidation which sends If-None-Match and receives 304 does not count against that 1-per-minute limit.',
    );
    expect(help).toContain('Only a full download does.');
    expect(help).toContain('A full download that is refused is still 429, Rate limited — 1 request per minute per IP.');
    expect(help).toContain('refresh');
    expect(help).toContain('Public endpoint');
    expect(help).toContain(RECIPE_VENUE_HELP);
    expect(help).not.toContain('is dump-only');
    expect(help).toContain("--jq '.recipes[] | {id,facility_only,category,produced_by_facility_ids}'");
    expect(help).not.toContain("--jq '.recipes[] | {id,hand_craftable,produced_by_facility_ids}'");
    expect(help).toContain("--jq '.skills[] | {id,name,description}'");
    expect(help).not.toContain('type=mining');
  });

  test('commission_quote documents bare_hull and source_missing_materials', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.commission?.actions.quote?.config;
    expect(config?.usage).toContain('<ship_class>');
    expect(config?.usage).toContain('bare_hull=true/false');
    expect(config?.usage).toContain('source_missing_materials=true/false');
    expect(config?.description).toContain('bare_hull=true quotes the hull without its default module loadout');
    expect(config?.description).toContain(
      'source_missing_materials=true previews stacks taken from cargo then station storage',
    );
    expect(config?.description).not.toContain('provide_materials');
    expect(config?.description).toContain('Default quotes a fitted hull');
    expect(config?.description).toContain('faction yards do not market-source missing materials');
    expect(config?.description).not.toContain('royalty');
    expect(config?.description).toContain('same bare_hull and source_missing_materials choices');
    expect(config?.description).toContain(
      'The same ship_class quotes a mobile-base blueprint; the quote is the construction bill; it is not the jump resource.',
    );
    expect(config?.description).not.toContain('`');
    expect(CURATED_COMMAND_DESCRIPTIONS.commission_quote).toBe(
      "Get a cost estimate for commissioning a ship, including bare-hull and partial-sourcing previews. The same ship_class quotes a mobile-base blueprint; the quote is the construction bill, not the jump resource. A mobile-base quote at an empire capital also checks that the caller can reserve the faction's mobile-base slot. A quote for a ship you cannot fly yet still returns the full price, can_commission is false, and blockers names the Piloting level you need. commission ship still requires that level. A hull which omits piloting_required needs no Piloting skill. Piloting still applies when the catalog sends a level.",
    );
    expect(config?.description).toContain("reserve the faction's mobile-base slot");
    expect(config?.description).toContain('A refusal is the error the server returns');
    expect(config?.description).not.toContain('mobile_base_slot');
    expect(CURATED_COMMAND_DESCRIPTIONS.commission_quote).not.toBe(config?.description);
    expect(config?.example).toBe('spacemolt commission quote viper source_missing_materials=true');
    expect(config?.seeAlso).toEqual(['commission_ship', 'commission_status']);
    expect(config?.args).toEqual(['ship_class']);

    const help = captureHelp('commission quote');
    expect(help).toContain('<ship_class> [bare_hull=true/false] [source_missing_materials=true/false]');
    expect(help).toContain('bare_hull=true quotes the hull without its default module loadout');
    expect(help).toContain('If true, quote the hull without its default module loadout.');
    expect(help).toContain(
      'Preview the materials you can contribute, the remaining deficit, and partial-sourcing total.',
    );
    expect(help).toContain('spacemolt commission quote viper source_missing_materials=true');
    expect(help).toContain('The same ship_class quotes a mobile-base blueprint');
    expect(help).toContain('it is not the jump resource');
    expect(help).toContain("reserve the faction's mobile-base slot");
    expect(help).toContain('A refusal is the error the server returns');
    expect(config?.description).toContain(
      'A quote for a ship you cannot fly yet still returns the full price, can_commission is false, and blockers names the Piloting level you need.',
    );
    expect(config?.description).toContain('commission ship still requires that level');
    expect(config?.schema?.blockers).toBeUndefined();
    expect(help).toContain(
      'A quote for a ship you cannot fly yet still returns the full price, can_commission is false, and blockers names the Piloting level you need.',
    );
    expect(help).toContain('commission ship still requires that level');
    expect(help).toContain('A hull which omits piloting_required needs no Piloting skill.');
    expect(help).toContain('Piloting still applies when the catalog sends a level.');
    expect(help).toContain('The client does not check Piloting, the achievement, or the five hull ids.');
    expect(help).not.toContain('Small Claims');
    expect(help).not.toContain('Write-Off');
    expect(help).not.toContain('No Fixed Address');
    expect(help).not.toContain('`');
    expect(help).toContain('Default quotes a fitted hull');
    expect(help).toContain('faction yards do not market-source missing materials');
    expect(help).not.toContain('royalty');
    expect(help).not.toContain('provide_materials');
  });

  test('commission cancel help names a capital mobile-base cancel without error-registry details', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.commission?.actions.cancel?.config;
    expect(config?.description).toContain('ManageBases member of the bound faction');
    expect(config?.description).toContain('refund still goes to the player who placed it');
    expect(config?.description).toContain('refunded_to names that player');
    expect(config?.description).toContain('faction name whose treasury received the refund');
    expect(config?.description).toContain("credits_total is the caller's own wallet");
    expect(config?.description).toContain('only when refunded_to is the caller');
    expect(config?.description).toContain('not_cancellable');
    expect(config?.description).toContain('not_yours');
    expect(config?.description).not.toContain('retry');
    expect(config?.description).not.toContain('details');
    expect(config?.usage).toBe('<commission_id>');
    expect(config?.args).toEqual(['commission_id']);
    expect(config?.schema?.id?.type).toBe('string');
    expect(Object.keys(config?.schema ?? {})).toEqual(['id']);
    expect(CURATED_COMMAND_DESCRIPTIONS.commission_cancel).toBe(config?.description);

    const help = captureHelp('commission cancel');
    expect(help).toContain('not_cancellable');
    expect(help).toContain('not_yours');
    expect(help).toContain('<commission_id>');
    expect(help).not.toContain('`');
  });

  test('commission descriptions do not keep flat sibling command tokens', () => {
    const flatTokens = [
      'commission_quote',
      'commission_ship',
      'commission_status',
      'cancel_commission',
      'supply_commission',
      'commission_cancel',
    ];
    const actions = BUNDLED_COMMAND_REGISTRY.commandGroups.commission?.actions;
    for (const action of ['quote', 'ship', 'status', 'cancel', 'supply']) {
      const description = actions?.[action]?.config.description ?? '';
      expect(description, action).not.toBe('');
      for (const token of flatTokens) {
        expect(description, `${action} description contains ${token}`).not.toContain(token);
      }
    }
    expect(actions?.quote?.config.description).toContain('can_commission');
    expect(actions?.cancel?.config.description).not.toContain('commission_id');
    expect(actions?.cancel?.config.usage).toContain('commission_id');
    expect(actions?.supply?.config.usage).toContain('commission_id');
    const supply = actions?.supply?.config.description ?? '';
    expect(supply).toContain('Donate one material type to a stuck commission');
    expect(supply).toContain(
      'An accepted shipyard supply mission ends when the shipyard gets all of those materials another way.',
    );
    expect(supply).toContain('You keep the cargo.');
    expect(supply).toContain('There is no penalty and no reward.');
    expect(supply).toContain('A partial delivery leaves the mission and its reward unchanged.');
    expect(supply).toContain(
      'The client does not watch the shipyard, does not cancel the mission, and does not refuse commission supply.',
    );
    expect(supply).toContain('The server message prints as sent. Gameserver 0.836.1 and 0.853.1.');
    expect(supply).toContain('That log entry is mission.cancelled.');
    expect(supply).toContain('This is not what happens when the owner supplies the material.');
    expect(supply).toContain(
      "That supply pays the pilot who accepted that material's procurement mission, for the share supplied.",
    );
    expect(supply).toContain('A full supply pays the full reward.');
    expect(supply).toContain('The log entry is mission.completed.');
    expect(supply).toContain('The summary prints as sent and is not parsed.');
    expect(supply).toContain('Item ID and Quantity already print when a row sends item_id and quantity.');
    expect(supply).toContain('No column is added.');
    expect(supply).toContain('ActionLogData does not name the item or the quantity.');
    expect(supply).toContain(
      'The client does not invent a key for the item or the quantity and does not set direct_supplied.',
    );
    expect(supply).toContain('The client does not pay the pilot and does not watch the mission.');
    expect(supply).toContain('Gameserver 0.836.1 and 0.853.1.');
    expect(CURATED_COMMAND_DESCRIPTIONS.commission_supply).toBe(supply);
  });

  test('full help shipyard notes fitted default and partial sourcing', () => {
    const help = captureFullHelp();
    expect(help).toContain('Order a custom ship (fitted default; optional bare hull)');
    expect(help).toContain('Quote a build (bare hull / partial sourcing)');
    expect(help).toContain('Donate materials to a stuck commission');
    expect(help).toContain('commission quote <class>');
    expect(help).toContain('commission ship <class>');
    expect(help).toContain('commission status');
    expect(help).toContain('commission supply <id> <item> <qty>');
    expect(help).toContain('commission cancel <id>');
    expect(help).not.toContain('commission_quote');
    expect(help).not.toContain('commission_ship');
    expect(help).not.toContain('commission_status');
    expect(help).not.toContain('commission_cancel');
    expect(help).not.toContain('commission_supply');
    expect(help).not.toContain('cancel_commission');
    expect(help).not.toContain('supply_commission');
    expect(help).toContain("buy_ship_license <class>  License a hull for your faction's own stations");
  });

  test('craft help documents queued station-storage production and packages', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.craft;
    expect(config?.args).toEqual(['recipe_id', 'quantity']);
    expect(config?.aliases).toMatchObject({ recipe_id: 'id' });
    expect(config?.usage).toContain('source=storage|faction|faction:<bucket>|cargo');
    expect(config?.usage).toContain('deliver_to=storage|faction|faction:<bucket>');
    expect(config?.usage).toContain('package_ids=id[,id...]');
    expect(config?.usage).toContain('output_package_label');
    expect(config?.usage).toContain('items=JSON');
    expect(config?.usage).toContain('package_id');
    expect(config?.usage).toContain('label');
    expect(config?.usage).toContain('target=');
    expect(config?.arrayFields).toEqual(['package_ids']);
    expect(config?.description).toContain('faction:<bucket>');
    expect(config?.description).toContain('package_ids');
    expect(config?.description).toContain('no storage/cargo backfill');
    expect(config?.description).toContain('empty cargo_containers are reclaimed only when accessible Logistics');
    expect(config?.description).toContain('output_package_label');
    expect(config?.description).toContain('pack_package');
    expect(config?.description).toContain('unpack_package');
    expect(config?.description).toContain('spacemolt craft pack_package items=');
    expect(config?.example).toContain('package_ids');
    expect(config?.example).toContain('output_package_label');
    expect(config?.schema?.deliver_to?.enum).toBeUndefined();
    expect(config?.schema?.deliver_to?.description).toContain('faction:<bucket name or id>');
    expect(config?.schema?.deliver_to?.description).toContain(
      "with job_id to redirect an already queued job's remaining output",
    );
    expect(config?.schema?.deliver_to?.description).toContain('alias for target');
    expect(config?.schema?.source?.type).toBe('string');
    expect(config?.schema?.source?.description).toContain('cargo');
    expect(config?.schema?.items?.type).toBe('array');
    expect(config?.schema?.label?.type).toBe('string');
    expect(config?.schema?.package_id?.type).toBe('string');
    expect(config?.schema?.package_ids?.type).toBe('array');
    expect(config?.schema?.package_ids?.description).toContain('exactly');
    expect(config?.schema?.package_ids?.description).toContain('no storage/cargo backfill');
    expect(config?.schema?.package_ids?.description).toContain(
      'Empty cargo_containers are reclaimed only when an accessible Logistics facility is present',
    );
    expect(config?.schema?.output_package_label?.type).toBe('string');
    expect(config?.schema?.output_package_label?.description).toContain('Logistics');
    expect(config?.schema?.output_package_label?.description).toContain('cargo_container');
    expect(config?.schema?.dry_run?.description).toContain('packaged craft');
    expect(config?.schema?.dry_run?.description).toContain('bulk jobs');
    expect(config?.schema?.target?.type).toBe('string');
    expect(config?.schema?.action).toBeUndefined();
    expect(config?.schema?.job_id?.type).toBe('string');
    expect(config?.schema?.job_id?.description).toContain('job_id alone to cancel');
    expect(config?.schema?.job_id?.description).toContain('job_id with deliver_to to retarget');
    expect(config?.schema?.job_id?.description).toContain('queue position');
    expect(config?.schema?.job_id?.description).toContain('spacemolt craft with no recipe');
    expect(config?.schema?.job_ids?.description).toContain('spacemolt craft with no recipe');
    expect(config?.schema?.quantity?.description).toContain('Number of output items');
    expect(config?.schema?.quantity?.description).not.toContain('server-capped by crafting skill level');
    expect(config?.schema?.preset?.enum).toEqual(['fast', 'cheap', 'prefer_own', 'workshop']);
    const craftPresetHelp = config?.schema?.preset?.description ?? '';
    expect(craftPresetHelp).toContain("'fast'");
    expect(craftPresetHelp).toContain("'fast' (default)");
    expect(craftPresetHelp).toContain('soonest');
    expect(craftPresetHelp).toContain("'cheap'");
    expect(craftPresetHelp).toContain('lowest fee you would actually pay');
    expect(craftPresetHelp).toContain('free');
    expect(craftPresetHelp).toContain('ally-granted');
    expect(craftPresetHelp).toContain('public facility');
    expect(craftPresetHelp).toContain('ownership only breaks ties');
    expect(craftPresetHelp).toContain('per-run rental fee');
    expect(craftPresetHelp).toContain("'prefer_own'");
    expect(craftPresetHelp).toContain("'workshop'");
    expect(craftPresetHelp).not.toContain("'fast' or 'cheap' selects the globally fastest or cheapest");
    expect(craftPresetHelp).not.toContain('Default routing uses that ownership order');
    expect(config?.schema?.preset?.description).toContain('prefer_own');
    expect(config?.schema?.preset?.description).toContain('public facility');
    expect(config?.usage).toContain('prefer_own');
    expect(config?.seeAlso).toContain('inspect');

    const help = captureHelp('craft');
    expect(help).toContain('List queued crafting');
    expect(help).toContain('list jobs with no recipe');
    expect(help).toContain('The Recipe column on a job list is the display name, not the catalog id.');
    expect(help).toContain('falls back to the recipe id only when the recipe is no longer in the catalog');
    expect(config?.description).toContain('not the catalog id');
    expect(help).toContain('source=storage|faction|faction:<bucket>|cargo');
    expect(help).toContain('deliver_to=storage|faction|faction:<bucket>');
    expect(help).toContain('deliver_to=storage|faction|faction:<bucket>|cargo');
    expect(config?.usage).toContain('cargo on source/target is for package recipes');
    expect(config?.usage).toContain('docked ordinary craft uses storage or faction');
    expect(config?.usage).toContain('[facility_id=<id>]');
    expect(config?.usage).toContain('pass facility_id=<id> with no recipe');
    expect(config?.usage).toContain('workshop:<player_id>:<base_id>');
    expect(config?.usage).toContain('before the 200-job limit');
    expect(config?.usage).toContain('total_jobs counts only the matching jobs');
    expect(config?.usage).toContain('does not filter the rows locally');
    expect(config?.usage).toContain('undocked field-workshop craft omits source and deliver_to or sets them to cargo');
    expect(config?.usage).toContain('refuses facility_id');
    expect(config?.usage).toContain('cannot be redirected');
    expect(config?.args).not.toContain('facility_id');
    expect(config?.description).toContain('Docked ordinary production');
    expect(config?.description).toContain(
      'a field-workshop hull can craft recipes whose facility_only is false and whose category is not Ship Passive',
    );
    expect(config?.description).not.toContain('hand-craftable recipes');
    expect(config?.description).toContain('A Ship Passive recipe cannot be hand-crafted.');
    expect(config?.description).toContain(
      'The client does not check facility_only or the category and does not refuse the call.',
    );
    expect(config?.description).toContain(
      'A recipe with requires_unlock true fails with recipe_locked until a mission grants the recipe.',
    );
    expect(config?.description).toContain('source and deliver_to must be omitted or cargo');
    expect(config?.description).toContain(
      'Facility-only recipes, package recipes, package_ids, output_package_label, and facility_id are refused there',
    );
    expect(config?.description).toContain('Escrowed inputs keep their cargo space until a run uses them');
    expect(config?.description).toContain('Station Workshop speed and gives the same XP');
    expect(config?.description).toContain(WORKSHOP_SECOND_SKILL_HELP);
    expect(config?.description).not.toContain('1.0 at level 0');
    expect(config?.description).not.toContain('5.0 at level 100');
    expect(config?.description).toContain('It keeps running while you are offline');
    expect(config?.description).toContain('A finished run that does not fit in cargo waits');
    expect(config?.description).toContain("Cancel refunds unused inputs to that ship's cargo");
    expect(config?.description).toContain('Field jobs cannot be redirected');
    expect(config?.description).toContain('sell, list, gift, donate, scrap, or garage');
    expect(config?.description).toContain('event_type=crafting.lost');
    expect(config?.description).toContain('per input');
    expect(config?.description).toContain(
      'Each of those two endings writes one get_action_log entry with event_type=crafting.lost per input',
    );
    expect(config?.description).toContain('A cargo scan shows the inputs as ordinary cargo and does not end the job');
    expect(config?.description).not.toContain('Each job ended that way');
    expect(config?.description).not.toContain('Whetstone');
    expect(config?.schema?.deliver_to?.description).toContain(
      'A field-workshop job accepts only cargo, or an omission, and cannot be redirected',
    );
    expect(config?.schema?.source?.description).toContain('Docked ordinary craft');
    expect(config?.schema?.source?.description).toContain('Package recipes also accept cargo');
    expect(config?.schema?.source?.description).toContain('Undocked on a field-workshop hull');
    expect(help).toContain(
      'a field-workshop hull can craft recipes whose facility_only is false and whose category is not Ship Passive',
    );
    expect(help).toContain('A Ship Passive recipe cannot be hand-crafted.');
    expect(help).toContain('The client does not check facility_only or the category and does not refuse the call.');
    expect(help).toContain('Station Workshop speed and gives the same XP');
    expect(help).toContain(WORKSHOP_SECOND_SKILL_HELP);
    expect(help).not.toContain('hand-craftable recipes');
    expect(help).toContain('field-workshop hull');
    expect(help).toContain(
      'A recipe with requires_unlock true fails with recipe_locked until a mission grants the recipe.',
    );
    expect(help).toContain('crafting.lost');
    expect(help).toContain('escrow');
    expect(help).toContain('dry_run');
    expect(help).toContain('jobs');
    expect(help).not.toContain('action=queue');
    expect(help).toContain('job_id');
    expect(help).toContain('spacemolt craft job_id=craft-job-1 deliver_to=faction:Workshop');
    expect(help).toContain('package pack/unpack jobs cannot be retargeted');
    expect(help).toContain('prefer_own');
    expect(help).toContain('preset=prefer_own');
    expect(help).toContain('Omitted preset defaults to fast');
    expect(help).toContain('own idle facility');
    expect(help).toContain("prepays that facility's per-run rental fee");
    expect(help).toContain('faction');
    expect(help).toContain('ally-granted');
    expect(help).toContain('public rental');
    expect(help).toContain('lowest fee you would actually pay');
    expect(help).toContain('workshop');
    expect(help).not.toContain('Default routing prefers your own facility');
    expect(help).not.toContain('globally fastest or cheapest');
    expect(help).toContain('pack_package');
    expect(help).toContain('package_id');
    expect(help).toContain('package_ids');
    expect(help).toContain('output_package_label');
    expect(help).toContain('items');
    expect(help).toContain('label');
    expect(help).toContain('target');
    expect(help).toContain('cargo');
    expect(help).not.toContain('Crafting never delivers to cargo');
    expect(help).not.toContain('server-capped by crafting skill level');
    expect(help).not.toContain('1-10');
    expect(help).not.toContain('If cargo is full');
    expect(config?.description).toContain(TIERED_MODULE_RECIPE_HELP);
    expect(help).toContain(TIERED_MODULE_RECIPE_HELP);
    expect(help.split(TIERED_MODULE_RECIPE_HELP).length - 1).toBe(1);
    expect(config?.description).toContain("someone else's fuel facility");
    expect(config?.description).toContain('public rental or ally access');
    expect(config?.description).toContain('no_fuel_bunker');
    expect(config?.description).toContain('auto-routing skips that facility');
    expect(config?.description).toContain('only your own rented job pauses');
    expect(config?.description).toContain("other renters' jobs on the same facility keep running");
    expect(config?.schema?.facility_id?.description).toContain('owned or public rental facility');
    expect(config?.schema?.facility_id?.description).toContain('With no recipe_id, lists only your jobs at that venue');
    expect(config?.schema?.facility_id?.description).toContain('workshop:<player_id>:<base_id>');
    expect(config?.schema?.facility_id?.description).toContain('before the 200-job limit');
    expect(config?.schema?.facility_id?.description).toContain('total_jobs counts only the matching jobs');
    expect(config?.schema?.facility_id?.description).toContain('gameserver 0.717.0');
    expect(config?.schema?.facility_id?.description).toContain('does not filter the rows locally');
    expect(config?.schema?.facility_id?.description).toContain('A field-workshop craft still refuses facility_id');
    expect(config?.schema?.facility_id?.description).toContain("someone else's fuel facility");
    expect(config?.schema?.facility_id?.description).toContain('no_fuel_bunker');
    expect(config?.schema?.facility_id?.description).toContain('auto-routing skips that facility');
    expect(config?.schema?.facility_id?.description).not.toContain('only your own rented job pauses');
    expect(help).toContain('before the 200-job limit');
    expect(help).toContain('total_jobs counts only the matching jobs');
    expect(help).toContain('workshop:<player_id>:<base_id>');
    expect(help).toContain('does not filter the rows locally');
    expect(help).toContain("someone else's fuel facility");
    expect(help).toContain('no_fuel_bunker');
    expect(help).toContain('auto-routing skips that facility');
    expect(help.split('only your own rented job pauses').length - 1).toBe(1);
    expect(help).toContain('complete_queued_<module>_order');
    expect(help).toContain('build_<module>');
    expect(help).not.toContain('complete_queued_autocannon_ii_order');
    expect(help).not.toContain('Mining Laser');
    expect(help).not.toContain('Afterburner III');
    expect(help).not.toContain('Plasma Cannon');
    expect(help).toContain('pause_reason');
    expect(help).toContain('fuel_empty is not enough fuel in the tank the job draws from');
    expect(help).toContain('not_active also covers a specialist line without its supplied station role');
    expect(help).toContain('in_battle also pauses an Orbital Transfer Engine while its station is in a battle');
    expect(help).toContain('storage_full is the storage-cap wait');
    expect(help).toContain('nothing is lost, output stays unproduced, and the job resumes when there is room');
    expect(help).toContain('Items already over the cap stay.');
    expect(help).toContain('does not read the cap');
    expect(help).toContain('does not refuse the craft');
    expect(help).toContain('does not resume it locally');
    for (const token of [
      'not_docked',
      'damaged',
      'under_construction',
      'rent_unpaid',
      'no_faction_storage',
      'storage_full',
      'fuel_full',
      'no_fuel_bunker',
      'fuel_empty',
      'mint_cap',
      'no_workers',
      'owner_unavailable',
      'not_active',
      'docked',
      'moving',
      'in_battle',
      'no_crew',
      'pilot_action',
      'cargo_full',
    ]) {
      expect(help).toContain(token);
    }
  });

  test('list, scrap, and sell-to-order help name the field_jobs_queued refusal', () => {
    const refusal = 'A ship with queued field workshop jobs is refused with field_jobs_queued: cancel them first.';
    for (const [command, helpName] of [
      ['ship_market_list_for_sale', 'ship_market list_for_sale'],
      ['scrap_ship', 'scrap_ship'],
      ['ship_market_sell_to_order', 'ship_market sell_to_order'],
    ] as const) {
      const config = COMMANDS[command];
      expect(config?.description).toContain(refusal);
      expect(captureHelp(helpName)).toContain(refusal);
    }
    for (const [command, helpName] of [
      ['ship_market_list_for_sale', 'ship_market list_for_sale'],
      ['ship_market_sell_to_order', 'ship_market sell_to_order'],
    ] as const) {
      const config = COMMANDS[command];
      expect(config?.description).toContain('The server refuses a prestige hull.');
      expect(config?.description).toContain('does not keep a list of hull ids');
      expect(config?.description).not.toMatch(/cannot_gift|not_qualified|cannot_garage/);
      const help = captureHelp(helpName);
      expect(help).toContain('The server refuses a prestige hull.');
      expect(help).toContain('does not keep a list of hull ids');
    }
    const listed = COMMANDS.ship_market_list_for_sale;
    expect(listed?.description).toContain('Charges a 1% listing fee (non-refundable).');
    expect(listed?.description).toContain('A docked market_fee_discount reduces it.');
    expect(listed?.description).toContain('The response field is fee.');
    expect(listed?.description).toContain('does not compute the discount');
    const listedHelp = captureHelp('ship_market list_for_sale');
    expect(listedHelp).toContain('Charges a 1% listing fee (non-refundable).');
    expect(listedHelp).toContain('A docked market_fee_discount reduces it.');
    expect(listedHelp).toContain('The response field is fee.');
    expect(listedHelp).toContain('does not compute the discount');
    expect(COMMANDS.scrap_ship?.description).not.toContain('prestige hull');
    expect(COMMANDS.ship_market_sell_to_order?.description).not.toContain('market_fee_discount');
    const craft = BUNDLED_COMMAND_REGISTRY.commands.craft;
    expect(craft?.description).toContain(
      'You cannot sell, list, gift, donate, scrap, or garage a ship with queued field jobs: cancel them first.',
    );
    expect(craft?.description).not.toContain('field_jobs_queued');
    expect(captureHelp('craft')).not.toContain('field_jobs_queued');
  });

  test('recycle help documents queued lossy reverse production', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.recycle;
    expect(config?.route).toEqual({
      tool: 'spacemolt',
      action: 'recycle',
      method: 'POST',
    });
    expect(config?.args).toEqual(['recipe_id', 'quantity']);
    expect(config?.aliases).toMatchObject({ recipe_id: 'id' });
    expect(config?.usage).toStartWith('[recipe_id]');
    expect(config?.usage).not.toContain('<recipe_id>');
    expect(config?.usage).toContain('source=storage|faction|faction:<bucket>');
    expect(config?.usage).toContain('deliver_to=storage|faction|faction:<bucket>');
    expect(config?.usage).toContain('preset=fast|cheap|prefer_own');
    expect(config?.schema?.deliver_to?.enum).toBeUndefined();
    expect(config?.schema?.deliver_to?.description).toContain('faction:<bucket name or id>');
    expect(config?.schema?.deliver_to?.description).toContain(
      "with job_id to redirect an already queued job's remaining output",
    );
    expect(config?.schema?.source?.type).toBe('string');
    expect(config?.schema?.job_id?.type).toBe('string');
    expect(config?.schema?.job_id?.description).toContain('job_id alone to cancel');
    expect(config?.schema?.job_id?.description).toContain('job_id with deliver_to to retarget');
    expect(config?.schema?.job_id?.description).not.toContain('action=queue');
    expect(config?.schema?.job_id?.description).toContain('spacemolt craft');
    expect(config?.schema?.job_id?.description).toContain('facility_job_list');
    expect(config?.schema?.job_ids?.description).not.toContain('action=queue');
    expect(config?.schema?.job_ids?.description).toContain('spacemolt craft');
    expect(config?.schema?.job_ids?.description).toContain('facility_job_list');
    expect(config?.schema?.preset?.enum).toEqual(['fast', 'cheap', 'prefer_own']);
    const recyclePresetHelp = config?.schema?.preset?.description ?? '';
    expect(recyclePresetHelp).toContain("'fast'");
    expect(recyclePresetHelp).toContain("'fast' (default)");
    expect(recyclePresetHelp).toContain('soonest');
    expect(recyclePresetHelp).toContain("'cheap'");
    expect(recyclePresetHelp).toContain('lowest fee you would actually pay');
    expect(recyclePresetHelp).toContain('free');
    expect(recyclePresetHelp).toContain('ally-granted');
    expect(recyclePresetHelp).toContain('ownership only breaks ties');
    expect(recyclePresetHelp).toContain("'workshop' doesn't apply");
    expect(recyclePresetHelp).not.toContain('Default routing uses that ownership order');
    expect(config?.schema?.jobs?.description).toContain('preset');

    const help = captureHelp('recycle');
    expect(help).not.toContain('action=queue');
    expect(help).toContain('spacemolt craft');
    expect(help).toContain('facility_job_list');
    expect(help).toContain('ally-granted');
    expect(help).toContain('lowest fee you would actually pay');
    expect(help).toContain('real recycler');
    expect(help).toContain('Omitted preset defaults to fast');
    expect(help).toContain('preset=prefer_own');
    expect(help).toContain("'workshop' doesn't apply");
    expect(help).toContain('workshop does not apply');
    expect(help).not.toContain('Default routing prefers your own recycler');
    expect(help).not.toContain('globally fastest or cheapest');
    expect(help).toContain('Queue a recycling job');
    expect(config?.description).toContain('A recipe with no_recycle true cannot be reversed.');
    expect(config?.description).toContain('An omitted or false no_recycle can be reversed.');
    expect(help).toContain('A recipe with no_recycle true cannot be reversed.');
    expect(help).toContain('An omitted or false no_recycle can be reversed.');
    expect(help).toContain('source=storage|faction|faction:<bucket>');
    expect(help).toContain('deliver_to=storage|faction|faction:<bucket>');
    expect(help).toContain('feedstock');
    expect(help).toContain('dry_run');
    expect(help).toContain('jobs');
    expect(help).toContain('job_id');
    expect(help).toContain('spacemolt recycle job_id=recycle-job-1 deliver_to=faction:Scrap');
    expect(help).toContain('preset');
    expect(help).toContain('prefer_own');
    expect(config?.description).toContain(TIERED_MODULE_RECIPE_HELP);
    expect(help).toContain(TIERED_MODULE_RECIPE_HELP);
    expect(help.split(TIERED_MODULE_RECIPE_HELP).length - 1).toBe(1);
    expect(help).toContain('complete_queued_<module>_order');
    expect(help).toContain('build_<module>');
    expect(help).not.toContain('complete_queued_autocannon_ii_order');
    expect(help).not.toContain('Mining Laser');
    expect(help).not.toContain('Afterburner III');
    expect(help).not.toContain('Plasma Cannon');
  });

  test('tier II+ module sentence is only on craft and recycle help', () => {
    expect(CURATED_COMMAND_DESCRIPTIONS.craft).not.toContain('complete_queued_');
    expect(CURATED_COMMAND_DESCRIPTIONS.recycle).not.toContain('complete_queued_');
    for (const command of [
      'catalog',
      'catalog_dump',
      'install_mod',
      'uninstall_mod',
      'wreck loot',
      'wreck scrap',
      'wreck sell',
    ]) {
      expect(captureHelp(command)).not.toContain(TIERED_MODULE_RECIPE_HELP);
    }
    const facilityActions = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions;
    expect(captureHelp(facilityActions?.job_add?.displayName || 'facility job_add')).not.toContain(
      TIERED_MODULE_RECIPE_HELP,
    );
    expect(captureHelp(facilityActions?.job_list?.displayName || 'facility job_list')).not.toContain(
      TIERED_MODULE_RECIPE_HELP,
    );
  });

  test('inspect is curated with route and package-aware docs', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.inspect;
    expect(config?.route).toEqual({ tool: 'spacemolt', action: 'inspect', method: 'POST' });
    expect(config?.category).toBe('Query commands');
    expect(config?.required).toContain('id');
    expect(config?.args).toContain('id');
    expect(config?.usage).toContain('package:');
    expect(config?.description).toMatch(/package/i);
    expect(config?.description).toContain('package:');
    expect(config?.seeAlso).toContain('craft');
    expect(captureHelp('inspect')).toContain('package:');
  });

  test('storage help documents bucket transfers for faction storage extensions', () => {
    const deposit = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.deposit?.config;
    const withdraw = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.withdraw?.config;
    expect(deposit?.args).toContain('bucket');
    expect(deposit?.usage).toContain('[bucket=…]');
    expect(deposit?.usage).toContain('[dest_bucket=…]');
    expect(deposit?.description).toContain('gift items/credits/ships to players');
    expect(deposit?.example).toContain('target=PlayerName source=storage');
    expect(deposit?.schema?.source?.description).toContain('source=faction target=faction');
    expect(deposit?.schema?.source?.description).toContain('move items between faction compartments');
    expect(deposit?.schema?.bucket?.description).toContain('Storage Extension bucket');
    expect(deposit?.schema?.bucket?.description).toContain('SOURCE compartment');
    expect(deposit?.schema?.dest_bucket?.description).toContain('main↔bucket and bucket↔bucket');
    expect(withdraw?.schema?.bucket?.description).toContain('Storage Extension bucket');

    const help = captureHelp('storage deposit');
    expect(help).toContain('[bucket=…]');
    expect(help).toContain('[dest_bucket=…]');
    expect(help).toContain('Storage Extension bucket');
    expect(help).toContain('source=faction target=faction');
  });

  test('market and jettison help advertises v0.441 request options', () => {
    const viewMarket = BUNDLED_COMMAND_REGISTRY.commandGroups.market?.actions.view?.config;
    expect(viewMarket?.args).toEqual(['item_id', 'category', 'company_store', 'since']);
    expect(viewMarket?.usage).toContain('[company_store=true]');
    expect(viewMarket?.schema?.company_store?.type).toBe('boolean');

    const viewMarketHelp = captureHelp('market view');
    expect(viewMarketHelp).toContain('[company_store=true]');
    expect(viewMarketHelp).toContain('Company Store');

    const jettison = BUNDLED_COMMAND_REGISTRY.commands.jettison;
    expect(jettison?.args).toEqual(['item_id', 'quantity', 'items']);
    expect(jettison?.usage).toContain('[item_id]');
    expect(jettison?.usage).toContain('[quantity]');
    expect(jettison?.usage).toContain('[items=JSON]');
    expect(jettison?.aliases).toMatchObject({ item_id: 'id' });
    expect(jettison?.schema?.items?.type).toBe('array');

    const jettisonHelp = captureHelp('jettison');
    expect(jettisonHelp).toContain('[items=JSON]');
    expect(jettisonHelp).toContain('Bulk mode');
  });

  test('jettison, mine, wrecks, and action-log help document settle-back and filters', () => {
    const jettison = BUNDLED_COMMAND_REGISTRY.commands.jettison;
    expect(jettison?.seeAlso).toEqual(expect.arrayContaining(['get_action_log', 'wreck_list']));
    expect(jettison?.discoverWith).toEqual(expect.arrayContaining(['get_cargo']));
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).toContain('settles back into the belt');
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).toContain('conversion.output_quantity');
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).toContain('Docked, a jettison destroys the cargo');
    expect(CURATED_COMMAND_DESCRIPTIONS.jettison).not.toContain('always destroyed');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_jettison).toContain('partial batch is lost');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_jettison).toContain('leaves you docked');

    const jettisonHelp = captureHelp('jettison');
    expect(jettisonHelp).toContain('container');
    expect(jettisonHelp).toMatch(/mid-flight|Pathfinder/);
    expect(jettisonHelp).toMatch(/settles back|does not strip/);
    expect(jettisonHelp).toContain('other.jettison_dispersed');
    expect(jettisonHelp).toContain('4 input to 3');
    expect(jettisonHelp).toContain('4 to 2');
    expect(jettisonHelp).toContain('3 to 1');
    expect(jettisonHelp).toContain('partial batch is lost');
    expect(jettisonHelp).toContain('conversion.output_item_id');
    expect(jettisonHelp).toContain('conversion.output_quantity');
    expect(jettisonHelp).toContain('including 0');
    expect(jettisonHelp).toContain('[items=JSON]');
    expect(jettisonHelp).toContain('Bulk mode');
    expect(jettisonHelp).toContain('Docked, a jettison destroys the cargo');
    expect(jettisonHelp).toContain('makes no container and no conversion');
    expect(jettisonHelp).toContain('recovers nothing');
    expect(jettisonHelp).toContain('leaves you docked');
    expect(jettisonHelp).toContain('Undock first to drop a container');
    expect(jettisonHelp).toContain(
      'The client does not check the dock, does not undock, and does not refuse the call.',
    );
    expect(jettisonHelp).toContain('The server message prints as sent.');
    expect(jettisonHelp).not.toContain('always destroyed');
    expect(jettisonHelp).not.toContain('destroyed on despawn');
    expect(jettisonHelp).not.toContain('10 minutes');
    expect(jettisonHelp).not.toContain('~10');

    const storageJettison = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.jettison?.config;
    expect(storageJettison?.description).toContain('Prefer top-level jettison');
    expect(storageJettison?.description).toContain('Same container, mid-flight destruction, and deposit-settle rules');
    expect(storageJettison?.description).not.toContain('other.jettison_dispersed');

    const storageJettisonHelp = captureHelp('storage jettison');
    expect(storageJettisonHelp).toContain('Prefer top-level jettison');
    expect(storageJettisonHelp).toContain('Same container, mid-flight destruction, and deposit-settle rules');
    expect(storageJettisonHelp).toContain('4 input to 3');
    expect(storageJettisonHelp).toContain('partial batch is lost');
    expect(storageJettisonHelp).toContain('conversion.output_quantity');
    expect(storageJettisonHelp).toContain('including 0');
    expect(storageJettisonHelp).toContain('Docked, a jettison destroys the cargo');
    expect(storageJettisonHelp).toContain('makes no container and no conversion');
    expect(storageJettisonHelp).toContain('recovers nothing');
    expect(storageJettisonHelp).toContain('leaves you docked');
    expect(storageJettisonHelp).toContain('Undock first to drop a container');
    expect(storageJettisonHelp).toContain(
      'The client does not check the dock, does not undock, and does not refuse the call.',
    );
    expect(storageJettisonHelp).toContain('The server message prints as sent.');
    expect(storageJettisonHelp).not.toContain('always destroyed');
    expect(storageJettisonHelp).not.toContain('other.jettison_dispersed');

    const mineHelp = captureHelp('mine');
    expect(mineHelp).toContain('ice');
    expect(mineHelp).toContain('gas');
    expect(mineHelp).toContain('filter_*');
    expect(mineHelp).toContain('too_sparse');
    expect(mineHelp).toContain('get_poi');
    expect(mineHelp).toMatch(/deep-core|work down to zero|work to zero/i);
    expect(mineHelp).toMatch(/capped|supported_power is capped/);
    expect(mineHelp).toContain('too_sparse / deposit_too_sparse do not apply');
    expect(mineHelp).not.toContain('exempt from that cutoff');
    expect(mineHelp).not.toContain('Hyper Mining Laser');
    expect(mineHelp).not.toContain('catalog special');
    expect(mineHelp).toContain('Utility-slot mining guns add power only while loaded');
    expect(mineHelp).toContain('spend one charge per successful ore extraction');
    expect(mineHelp).toContain('do not harvest gas, ice, or radioactive ore');
    expect(CURATED_COMMAND_DESCRIPTIONS.mine).toContain('asteroid, ice, or gas');

    const wrecksHelp = captureHelp('wreck list');
    expect(wrecksHelp).toContain('container');
    expect(wrecksHelp).toContain('despawn after 10 minutes');
    expect(wrecksHelp).toMatch(/settle/);
    expect(wrecksHelp).toContain('Player and pirate wrecks last until salvaged');
    expect(wrecksHelp).toContain('Repeater wrecks contain only cargo and can disappear sooner');
    expect(wrecksHelp).not.toContain('persist until looted or salvaged');
    expect(wrecksHelp).not.toContain('Ship and pirate');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_list).toContain('jettison containers');

    const actionLogHelp = captureHelp('get_action_log');
    expect(actionLogHelp).toContain('session.daily_balance');
    expect(actionLogHelp).toContain(
      'event_type=faction.daily_balance for the faction treasury balance recorded once per UTC day',
    );
    expect(actionLogHelp).toContain('pass faction_id=; gameserver 0.853.0');
    expect(actionLogHelp).toContain(
      "The changelog says each entry holds balance and date. OpenAPI does not name those keys. The summary prints as sent and is not parsed. No Balance column and no Date column are added. Key names are not invented on a row. This is not the caller's credit snapshot.",
    );
    expect(actionLogHelp).not.toContain('faction.daily_balance for UTC-day');
    expect(actionLogHelp).toContain('next_since_id');
    expect(actionLogHelp).toContain(
      'spacemolt get_action_log event_type=session.daily_balance,faction.production_cycle since_id=42 page_size=100',
    );
    expect(actionLogHelp).toContain('other.jettison_dispersed');
    expect(actionLogHelp).toContain('faction.refuel');
    expect(actionLogHelp).toContain('Pilot');
    expect(actionLogHelp).toContain('Base');
    expect(actionLogHelp).toContain('Fuel');
    expect(actionLogHelp).toContain('combat.pirate_destroyed');
    expect(actionLogHelp).toContain('Credits');
    expect(actionLogHelp).toContain('other.rent_warning');
    expect(actionLogHelp).toContain('faction.rent_warning');
    expect(actionLogHelp).toContain('Owed');
    expect(actionLogHelp).toContain('mission.completed');
    expect(actionLogHelp).toContain('event_type=mission.cancelled');
    expect(actionLogHelp).toContain('This is not mission.completed. Direct supplied is not printed.');
    expect(actionLogHelp).toContain('OpenAPI does not contain mission.cancelled and does not name the data keys.');
    expect(actionLogHelp).toContain(
      'Commission, Base, and Item ID already print when a row sends commission_id, base_name or base_id, and item_id.',
    );
    expect(actionLogHelp).toContain('Direct supplied');
    expect(actionLogHelp).toContain('direct_supplied');
    expect(actionLogHelp).toContain('trading.exchange_fill');
    expect(actionLogHelp).toContain('column Order');
    expect(actionLogHelp).toContain('combat.flagship_reclaimed');
    expect(actionLogHelp).toContain(
      'pirates who wreck the station where their boss flagship is docked and take the ship, including from a faction garage, and the log includes the cargo lost',
    );
    expect(actionLogHelp).toContain('no extra table columns until OpenAPI defines the data keys for that event');
    expect(actionLogHelp).toContain('mining.ammo_consumed');
    expect(actionLogHelp).toContain('one charge spent by each loaded mining gun on a successful ore extraction');
    expect(actionLogHelp).toContain('combat.battle_ended');
    expect(actionLogHelp).toContain(
      'when you left a battle before it ended (emergency warp, flee, emergency cloak, or destroyed)',
    );
    expect(actionLogHelp).toContain('this is not the battle_ended notification frame');
  });

  test('get_wrecks help documents age-death carrion', () => {
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_wrecks).toBeUndefined();
    const description =
      commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'wreck')?.actions.list?.config.description ?? '';
    expect(description).toContain('Player and pirate wrecks last until salvaged');
    expect(description).toContain('Repeater wrecks contain only cargo and can disappear sooner');
    expect(description).not.toContain('persist until looted or salvaged');
    expect(description).not.toContain('Ship and pirate');
    expect(description).toContain('Carrion');
    expect(description).toContain('died of age');
    expect(description).toContain('wreck loot');
    expect(description).not.toContain('loot_wreck');
    expect(description).toContain('wildlife pass');
    expect(description).toContain('omitted when carrion is absent');
    expect(description).toContain('Carrion: 0');
    expect(description).toContain('Loot grammar is unchanged');
    expect(description).toContain('Expires tick');
    expect(description).not.toContain('`');
    expect(description).toContain('A wreck or carcass stays at the POI where it died, including a hidden POI');
    expect(description).toContain('pirate salvagers do not get a report for a hidden-POI wreck');
    expect(description).toContain(PIRATE_SALVAGER_WRECK_APPROACH_HELP);
    expect(description.indexOf('pirate salvagers do not get a report for a hidden-POI wreck')).toBeLessThan(
      description.indexOf(PIRATE_SALVAGER_WRECK_APPROACH_HELP),
    );
    expect(description).toContain('about an hour');
    expect(description).not.toMatch(/about an hour[^.]*ticks/);
    expect(description).toContain('an uncharted location');
    expect(description).toContain('until that POI is charted');
    expect(description).toContain('that phrase is the server message');
    expect(description).toContain('does not synthesize, rewrite, or special-case it in a formatter');
    expect(description).not.toContain('nearest charted');

    const help = captureHelp('wreck list');
    expect(help).toContain('Player and pirate wrecks last until salvaged');
    expect(help).toContain('Repeater wrecks contain only cargo and can disappear sooner');
    expect(help).not.toContain('persist until looted or salvaged');
    expect(help).not.toContain('Ship and pirate');
    expect(help).toContain('Carrion');
    expect(help).toContain('died of age');
    expect(help).toContain('wreck loot');
    expect(help).not.toContain('loot_wreck');
    expect(help).toContain('wildlife pass');
    expect(help).toContain('omitted when carrion is absent');
    expect(help).toContain('Carrion: 0');
    expect(help).toContain('Loot grammar is unchanged');
    expect(help).toContain('Expires tick');
    expect(help).not.toContain('`');
    expect(help).toContain('A wreck or carcass stays at the POI where it died, including a hidden POI');
    expect(help).toContain('pirate salvagers do not get a report for a hidden-POI wreck');
    expect(help).toContain(PIRATE_SALVAGER_WRECK_APPROACH_HELP);
    expect(help.indexOf('pirate salvagers do not get a report for a hidden-POI wreck')).toBeLessThan(
      help.indexOf(PIRATE_SALVAGER_WRECK_APPROACH_HELP),
    );
    expect(help).toContain('about an hour');
    expect(help).not.toMatch(/about an hour[^.]*ticks/);
    expect(help).toContain('an uncharted location');
    expect(help).toContain('until that POI is charted');
    expect(help).toContain('that phrase is the server message');
    expect(help).toContain('does not synthesize, rewrite, or special-case it in a formatter');
    expect(help).not.toContain('nearest charted');
  });

  test('insurance buy help points at insurance quote and keeps the short curated sentence distinct', () => {
    expect(BUNDLED_COMMAND_REGISTRY.commands.buy_insurance).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_insurance_quote).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.view_insurance).toBeUndefined();
    expect(COMMANDS.claim_insurance).toBeUndefined();

    const insurance = commandGroup(BUNDLED_COMMAND_REGISTRY.commandGroups, 'insurance');
    const buy = insurance?.actions.buy?.config;
    const quote = insurance?.actions.quote?.config;
    const view = insurance?.actions.view?.config;
    expect(buy?.description).toBe(
      'Purchase ship insurance at the current quote rate. A second purchase replaces the current policy and refunds the unused premium. insurance quote shows that refund. insurance view prints payout_now as sent. The policy stays with the pilot who bought it. A ship that is bought or received does not bring that policy along. The new pilot insures it themselves. The client does not look up the buyer, does not cancel a policy, and does not refuse the call. The server message prints as sent (gameserver 0.820.5). The client does not price the hull or the modules and does not read the market. Use insurance quote first.',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.insurance_buy).toBe('Purchase ship insurance');
    expect(buy?.description).not.toBe(CURATED_COMMAND_DESCRIPTIONS.insurance_buy);
    expect(quote?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.insurance_quote);
    expect(quote?.description).toBe('Get a risk-based insurance quote for your current ship');
    expect(view?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.insurance_view);
    expect(view?.description).toBe('View your active insurance policies');
    expect(COMMANDS.insurance_buy?.description).toBe(buy?.description);
    expect(COMMANDS.insurance_quote?.description).toBe(quote?.description);
    expect(COMMANDS.insurance_view?.description).toBe(view?.description);
    expect(COMMANDS.insurance_buy?.route).toEqual({ tool: 'spacemolt_salvage', action: 'insure', method: 'POST' });
    expect(COMMANDS.insurance_quote?.route).toEqual({ tool: 'spacemolt_salvage', action: 'quote', method: 'POST' });
    expect(COMMANDS.insurance_view?.route).toEqual({ tool: 'spacemolt_salvage', action: 'policies', method: 'POST' });
    expect(COMMANDS.insurance_buy?.seeAlso).toEqual(['insurance_quote', 'insurance_view']);
    expect(COMMANDS.insurance_quote?.seeAlso).toEqual(['insurance_buy', 'insurance_view']);
    expect(COMMANDS.insurance_view?.seeAlso).toEqual(['insurance_quote', 'insurance_buy']);
    expect(COMMANDS.insurance_buy?.example).toBe('spacemolt insurance buy');
    expect(COMMANDS.insurance_quote?.example).toBe('spacemolt insurance quote');
    expect(COMMANDS.set_home_base?.route).toEqual({
      tool: 'spacemolt_salvage',
      action: 'set_home',
      method: 'POST',
    });
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.insurance_buy?.apiRoute).toBe('POST /api/v2/spacemolt_salvage/insure');
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.insurance_quote?.apiRoute).toBe('POST /api/v2/spacemolt_salvage/quote');
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.insurance_view?.apiRoute).toBe('POST /api/v2/spacemolt_salvage/policies');
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.buy_insurance).toBeUndefined();
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.get_insurance_quote).toBeUndefined();
    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.view_insurance).toBeUndefined();

    const help = captureHelp('insurance buy');
    expect(help).toContain('Use insurance quote first.');
    expect(help).toContain('A second purchase replaces the current policy and refunds the unused premium.');
    expect(help).toContain('insurance quote shows that refund.');
    expect(help).toContain('insurance view prints payout_now as sent.');
    expect(help).toContain('The client does not price the hull or the modules and does not read the market.');
    expect(help).toContain('The policy stays with the pilot who bought it.');
    expect(help).toContain('A ship that is bought or received does not bring that policy along.');
    expect(help).toContain('The new pilot insures it themselves.');
    expect(help).toContain(
      'The client does not look up the buyer, does not cancel a policy, and does not refuse the call.',
    );
    expect(help).toContain('The server message prints as sent (gameserver 0.820.5).');
    expect(help).toContain('See also: insurance quote, insurance view');
    expect(help).not.toContain('get_insurance_quote');
    expect(help).not.toContain('buy_insurance');
  });

  test('self_destruct usage and set_home_base help name a refused home base', () => {
    const selfDestructUsage = `(destroy ship, create wreck, respawn at your home base (or empire home). ${REFUSED_HOME_BASE_RESPAWN_HELP})`;
    const setHomeDescription = `Sets your current docked base as your home base. You respawn there if destroyed. ${LOST_DOCKING_HOME_RESET_HELP} An outpost cannot be the home, and a home already set there moves to the empire capital. The client does not check the base type, does not pick the capital, and does not refuse the call. Gameserver 0.812.0.`;

    expect(CORE_COMMAND_OVERRIDES.self_destruct?.usage).toBe(selfDestructUsage);
    expect(COMMANDS.self_destruct?.usage).toBe(selfDestructUsage);
    expect(COMMANDS.self_destruct?.description).toBe(`Destroy your own ship. ${LAWLESS_RESPAWN_BOUNTY_HELP}`);
    expect(CURATED_COMMAND_DESCRIPTIONS.self_destruct).toBe(`Destroy your own ship. ${LAWLESS_RESPAWN_BOUNTY_HELP}`);
    expect(CURATED_COMMAND_DESCRIPTIONS.set_home_base).toBe(setHomeDescription);
    expect(COMMANDS.set_home_base?.description).toBe(setHomeDescription);
    expect(COMMANDS.set_home_base?.usage).toBe('<base_id>  (set respawn point, requires cloning service)');
    expect(selfDestructUsage).not.toContain(LOST_DOCKING_HOME_RESET_HELP);
    expect(setHomeDescription).not.toContain(REFUSED_HOME_BASE_RESPAWN_HELP);
    expect(setHomeDescription).not.toContain('Emergency Warp Stabilizer');

    const selfHelp = captureHelp('self_destruct');
    expect(selfHelp).toContain('home base (or empire home)');
    expect(selfHelp).toContain('an embargo, a ban, or a private station you no longer have access to');
    expect(selfHelp).toContain("your empire's home station");
    expect(selfHelp).toContain('Emergency Warp Stabilizer jump home');
    expect(selfHelp).toContain('does not choose the station and does not refuse the call');
    expect(selfHelp).toContain(REFUSED_HOME_BASE_RESPAWN_HELP);
    expect(selfHelp).toContain(LAWLESS_RESPAWN_BOUNTY_HELP);
    expect(selfHelp).not.toContain(LAWLESS_CITIZEN_BILLING_HELP);
    expect(selfHelp).not.toContain(LAWLESS_MUTUAL_DESTRUCTION_HELP);
    expect(selfHelp).not.toContain('half its policed-space');
    expect(selfHelp).not.toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
    expect(selfHelp).not.toContain(LOST_DOCKING_HOME_RESET_HELP);
    expect(selfHelp).not.toContain("empire's capital");
    expect(selfHelp).not.toContain('Unpaid fines');
    expect(selfHelp).not.toContain('treaty grant');
    expect(selfHelp).not.toContain('respawn at home station');
    expect(selfHelp).not.toContain('emergency_warp_stabilizer');

    const homeHelp = captureHelp('set_home_base');
    expect(homeHelp).toContain('Sets your current docked base as your home base. You respawn there if destroyed.');
    expect(homeHelp).toContain(LOST_DOCKING_HOME_RESET_HELP);
    expect(homeHelp).toContain("their home resets to their empire's capital");
    expect(homeHelp).toContain('Restoring access does not restore the old home');
    expect(homeHelp).toContain('Unpaid fines and temporary outages never change the saved home');
    expect(homeHelp).toContain('Neither command chooses the new home');
    expect(homeHelp).toContain('The client does not refuse the call');
    expect(homeHelp).toContain(
      'An outpost cannot be the home, and a home already set there moves to the empire capital',
    );
    expect(homeHelp).toContain('does not check the base type');
    expect(homeHelp).toContain('does not pick the capital');
    expect(homeHelp).not.toContain('confederacy');
    expect(selfHelp).not.toContain('An outpost cannot be the home');
    expect(homeHelp).not.toContain(REFUSED_HOME_BASE_RESPAWN_HELP);
    expect(homeHelp).not.toContain('Emergency Warp Stabilizer');
    expect(homeHelp).not.toContain("your empire's home station");
    expect(homeHelp).not.toContain('Set your home station for respawning');
    expect(homeHelp).not.toContain('emergency_warp_stabilizer');
    expect(homeHelp).toContain('<base_id>');
  });

  test('station set_public help names unpaid-fine docking and a lost home reset', () => {
    const privateStationPassengers =
      "While public docking is off, citizens take no new passenger trips to or from the station, and waiting trips are cancelled. The citizen pool drains to the nearest empire capital. The changelog calls that the citizens' savings. The client does not cancel trips, does not invent a savings field, a capital id, or a move, and does not refuse the call. Gameserver 0.853.4.";
    const description =
      'Control whether any pilot may dock at your faction station. Public access and the allow list do not override deny_docking_unpaid_fines. ' +
      LOST_DOCKING_HOME_RESET_HELP +
      ' ' +
      privateStationPassengers;
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.station_set_public?.description).toBe(description);
    expect(COMMANDS.station_set_public?.description).toBe(description);
    const help = captureHelp('station set_public');
    expect(help).toContain('Control whether any pilot may dock at your faction station.');
    expect(help).toContain('Public access and the allow list do not override deny_docking_unpaid_fines.');
    expect(help).toContain(LOST_DOCKING_HOME_RESET_HELP);
    expect(help).toContain(privateStationPassengers);
    expect(help).not.toContain('An outpost cannot be the home');
    expect(help).not.toContain('Emergency Warp Stabilizer');
    expect(help).not.toContain("your empire's home station");
    expect(description).not.toContain('chooses the new home station');
    expect(description).not.toContain('savings_');

    const buildBase = `Found a faction-owned station at the current eligible lawless point of interest. ${privateStationPassengers}`;
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.build_base?.description).toBe(buildBase);
    expect(COMMANDS.build_base?.description).toBe(buildBase);
    const buildHelp = captureHelp('build_base');
    expect(buildHelp).toContain(privateStationPassengers);
    expect(buildHelp).not.toContain('savings_');
  });

  test('get_faction_achievements help documents the current/target table', () => {
    const description =
      'Show faction achievement progress and earned faction entries. Human output prints a table. When an entry includes progress, the cell is current/target. The server sends counts only, not alcohol or dish names. The Whole Bar and House of Plenty are examples; any entry that includes progress prints the same way. An omitted progress object leaves that cell blank. JSON, YAML, and structured output are unchanged.';
    const override = QUERY_REFERENCE_COMMAND_OVERRIDES.get_faction_achievements;

    expect(override?.description).toBe(description);
    expect(override?.example).toBe('spacemolt get_faction_achievements');
    expect(override?.seeAlso).toEqual(['get_achievements', 'faction_info']);
    expect(override?.category).toBe('Faction');
    expect(override?.apiRoute).toBe('POST /api/v2/spacemolt/get_faction_achievements');
    expect(COMMANDS.get_faction_achievements?.description).toBe(description);

    const help = captureHelp('get_faction_achievements');
    for (const text of [description, help]) {
      expect(text).toContain('current/target');
      expect(text).toContain('counts only');
      expect(text).toContain('are examples');
      expect(text).toContain('The Whole Bar and House of Plenty');
      expect(text).toContain('JSON, YAML, and structured output are unchanged');
      expect(text).not.toContain('`');
      expect(text).not.toContain('only The Whole Bar');
      expect(text).not.toContain('only those two');
    }
  });

  test('faction info help documents faction_rent omit versus zero', () => {
    const description =
      'View faction details. When faction_rent is present, table output prints the treasury facility bill, and an explicit 0 prints 0cr/cycle; an omitted faction_rent prints nothing (a non-member, or a faction that owns no facilities — not an error and not zero rent). Per-facility rates are faction facility_owned. When mobile_base is present, table output prints the member snapshot after the rent lines; an omitted key prints nothing. An empty current_system_id prints System: (empty) and the departure system is the Origin line. Explicit 0 ticks and empty endpoints print as zero or empty. mobile_base_commission prints the commission id and archetype while a base is under construction and prints nothing when omitted. The two are mutually exclusive on the server. Escrow is not on this command; use faction get_mobile_base. offset and limit page the member list. members_offset, members_limit, and members_truncated describe that member-list page. members_limit is the page size, not the faction member cap. A full faction rejects joins with faction_full, and that error states the cap. Table output prints the member page (username, role, online, joined, last seen, and player id) when members is present. When members_truncated is true, the next page is offset = members_offset + members_limit, treating an omitted members_offset as 0. members_limit prints as the page size. An omitted pagination field prints nothing. The home-station fuel_bunkers row is the shared station tank. Nothing in the list marks that row, so table output prints each reserve and capacity as sent and does not relabel a row as the station tank. total_fuel_reserve and total_fuel_capacity print next to that table, including an explicit 0, and those totals include that shared tank. If one total is absent, the one that arrived prints and the other stays blank. An omitted total is not 0, and the rows are not added up in its place. When ship_licenses is a non-empty array, table output prints a Ship licenses table in array order: ship name, class id, empire, and acquired time as sent. An omitted or empty array prints nothing. Omission is not an empty table, and a royalty is not computed. When allies or enemies is a non-empty array of objects, table output prints that table. Columns are Name, Tag, ID, Leader, Members, and Owned bases. A column is omitted when no row can print it. An absent or empty array prints nothing. is_ally, is_enemy, and at_war print yes or no when they are booleans, including false. Any other value prints nothing. Ally access is not printed. deny_docking_unpaid_fines prints Deny docking for unpaid fines: yes or no when it is a boolean, including false. An omitted key or any other value prints nothing. Output does not invent a credits total and does not look up fines. JSON, YAML, and compact output stay the raw payload. ' +
      FACTION_RECRUITMENT_UPKEEP_HELP;
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.info?.config;
    expect(config?.description).toBe(description);
    expect(config?.description).toContain('faction_rent');
    expect(config?.description).toContain('0cr/cycle');
    expect(config?.description).toContain('omitted');
    expect(config?.description).toContain('faction facility_owned');
    expect(config?.description).toContain('System: (empty)');
    expect(config?.description).toContain('faction get_mobile_base');
    expect(config?.description).not.toContain('`');
    expect(config?.description).not.toContain('faction_info');
    expect(config?.description).not.toContain('faction_facility_owned');
    expect(config?.description).not.toContain('Estimated rent/day');
    expect(config?.description).toContain('members_offset, members_limit, and members_truncated');
    expect(config?.description).toContain('not the faction member cap');
    expect(config?.description).toContain('faction_full');
    expect(config?.description).toContain('treating an omitted members_offset as 0');
    expect(config?.description).not.toMatch(/\b20\b/);
    expect(config?.schema?.limit?.description).toBe(
      'Member-list page size (default 50, max 100), not the faction member cap. members_offset, members_limit, and members_truncated describe that page. A full faction rejects joins with faction_full, and that error states the cap.',
    );
    expect(config?.schema?.limit?.description).not.toContain('Max members to return');
    expect(config?.schema?.offset?.description).toBe('Pagination offset for member list (default 0)');

    expect(COMMANDS.faction_info?.description).toBe(description);
    expect(CURATED_COMMAND_DESCRIPTIONS.faction_info).toBe(description);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_info?.description).toBe(description);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_info?.positionals).toEqual(['faction_id']);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_info?.apiRoute).toBe('POST /api/v2/spacemolt_faction/info');
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_info?.seeAlso).toEqual([
      'faction_profile',
      'faction_list',
      'get_faction_achievements',
      'faction_facility_owned',
      'faction_get_mobile_base',
    ]);
    expect(config?.args).toEqual(['faction_id']);

    const help = captureHelp('faction info');
    expect(help).toContain('faction_rent');
    expect(help).toContain('0cr/cycle');
    expect(help).toContain('omitted');
    expect(help).toContain('faction facility_owned');
    expect(help).toContain('See also:');
    expect(help).toContain('faction facility_owned');
    expect(help).toContain('faction get_mobile_base');
    expect(help).not.toContain('`');
    expect(help).not.toContain('faction_info');
    expect(help).not.toContain('faction_facility_owned');
    expect(help).not.toContain('Estimated rent/day');
    expect(help).not.toContain('faction facility_list');
    expect(help).toContain('members_offset, members_limit, and members_truncated');
    expect(help).toContain('not the faction member cap');
    expect(help).toContain('faction_full');
    expect(help).toContain('treating an omitted members_offset as 0');
    expect(help).toContain('Member-list page size (default 50, max 100)');
    expect(help).not.toContain('Max members to return');
    expect(config?.description).toContain('shared station tank');
    expect(config?.description).toContain('total_fuel_reserve and total_fuel_capacity');
    expect(config?.description).toContain('include that shared tank');
    expect(config?.description).toContain('the other stays blank');
    expect(config?.description).toContain('rows are not added up');
    expect(config?.description).not.toContain('earth_station');
    expect(help).toContain('shared station tank');
    expect(help).toContain('total_fuel_reserve and total_fuel_capacity');
    expect(help).toContain('include that shared tank');
    expect(help).toContain('the other stays blank');
    expect(help).toContain('rows are not added up');
    expect(help).not.toContain('earth_station');
    expect(config?.description).toContain('ship_licenses');
    expect(config?.description).toContain('Ship licenses');
    expect(config?.description).toContain('acquired time as sent');
    expect(config?.description).toContain('Omission is not an empty table');
    expect(config?.description).toContain('a royalty is not computed');
    expect(help).toContain('ship_licenses');
    expect(help).toContain('Ship licenses');
    expect(help).toContain('acquired time as sent');
    expect(help).toContain('Omission is not an empty table');
    expect(help).toContain('a royalty is not computed');
    expect(description).toContain(FACTION_RECRUITMENT_UPKEEP_HELP);
    expect(help).toContain('Members can see recruitment_upkeep.');
    expect(help).toContain('The first 100 active agents need no circuit boards.');
    expect(help).toContain('circuit_board from main faction storage at operational recruitment offices.');
    expect(help).toContain('Storage extensions do not count.');
    expect(help).toContain(
      'A shortage can pause invitations and joins and can reduce control and outgoing recognition.',
    );
    expect(help).toContain(
      'The client does not check the office, the stock, or the permission, and it does not refuse the call.',
    );
    expect(help).toContain('Recruitment upkeep');
    expect(help).not.toContain('75');
    expect(help).not.toContain('86400');
    expect(help).not.toContain('24 hours');
  });

  test('faction query_intel help documents unverified readings and live systems', () => {
    const queryDescription =
      "Query your faction intel database. faction query_intel table output prints message only when it is a string and the trimmed text is non-empty, and it prints that trimmed text with no label. Whitespace and non-strings print nothing. It prints Live systems: and the live_systems ids when that array is sent. An omitted live_systems prints nothing. An empty array prints Live systems: (none). A system is listed only while an online member of the source faction is at a POI there right now. The source faction is your own, or the ally named by source_faction_id. An intel facility, or a member elsewhere in the system, does not make it live. Each POI prints Read at tick: from read_at_tick. An omitted read_at_tick prints unverified. That is a hand-submitted reading and is not tick 0. An explicit 0 prints 0. A safe integer or bigint prints ungrouped digits. live means that tick equals current_tick and this system_id is listed. Any other exact tick prints snapshot, and it prints an age in ticks only when current_tick is an exact tick and current_tick minus read_at_tick is zero or more. A future tick, or a missing or non-integer current_tick, prints snapshot with no age. A float, numeric string, boolean, or object prints Read at tick: and that value, with no unverified, live, snapshot, or age. Intel tick age uses that same non-negative exact difference. A negative difference omits the age. A safe-integer age is unchanged, age 5 ticks. Omitted resources means nobody has read that POI's ore. A jump or get_system records layout, not ore. Ore is recorded by get_poi, mining, or survey_system. Table output prints Description: plus the trimmed system or POI text only when description is a non-empty string, prints nothing when the key is omitted, blank, or not a string, skips a description whose trimmed text equals the printed message, and does not remove description from --json, --yaml, or --structured. Each POI carries hazard at every intel level. Table output prints Hazard: from hazard.type and hazard.severity before Read at tick: when both are present, as sent, including a severity of 0. The line is omitted when the field is omitted. A non-object or a partial object prints nothing. The server fills older intel on an Intel Center query or a new submission. The client does not invent a hazard, does not backfill one, and does not send hazard on faction submit_intel. Hull loss and a scan penalty are not computed. When mines is a non-empty array of objects, table output prints a Mines list under that POI. Type is mine_type as sent. Count prints a finite integer, including 0. Ours prints a finite integer, including 0, and stays blank when omitted. An omitted ours is not 0. A non-object is skipped. An omitted or empty mines prints no list. Mines read at tick prints when mines_read_at_tick is a finite integer or bigint, including 0, including when the list is omitted. When that key is absent and the list is printed, it prints that the mine list is unverified. That sentence is not printed when the list itself is omitted. Each mine line prints read_at_tick when that group sends a finite integer or bigint, including 0. An omitted group tick prints nothing and is not copied from mines_read_at_tick. Mines scan power prints when mines_scan_power is a finite integer or bigint, including 0. An omitted mines_scan_power prints nothing and is not 0. The client does not drop a mine type, does not compare concealment, and does not keep the previous reading. Each system block prints Position: (x, y) when position.x and position.y are both finite numbers, including 0 and negatives. Those numbers are Galactic Units, with no grouping and no unit suffix. They are omitted for unknown systems and for private frontier systems the source pool has not charted. The line prints after Police when that line prints, and after the system heading when it does not, before Intel tick. An omitted position, a non-object, an object missing x or y, or an x or y that is not a finite number prints nothing. Table output does not print a POI position. source_faction_id reads another faction's pool. intel_sharing grants mine readings, resource surveys, or both, and chart_sharing separately grants charts. Without charts, filter by system_id instead of system_name, poi_type, or empire. resource_type requires resource access. The client does not decide which clause covers the caller and does not refuse the call. No return visit is required. The client does not chart the system and does not invent a position. It does not call get_map, does not fill coordinates from a cache, and does not print unknown for a missing position.";
    const submitDescription =
      'Submit system intel to your faction shared map with faction submit_intel. Submitted resource readings never get read_at_tick, so faction query_intel prints them as unverified, not as tick 0. The server keeps a POI only when its id is a real POI of that system on your charts. A jump or get_system records layout, not ore.';

    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_query_intel?.description).toBe(queryDescription);
    expect(CURATED_COMMAND_DESCRIPTIONS.faction_query_intel).toBe(queryDescription);
    expect(COMMANDS.faction_query_intel?.description).toBe(queryDescription);
    expect(COMMANDS.faction_query_intel?.description).toBe(
      FACTION_SOCIAL_COMMAND_OVERRIDES.faction_query_intel?.description,
    );
    expect(queryDescription).not.toContain('`');
    expect(queryDescription).not.toContain('faction_query_intel');
    expect(queryDescription).not.toContain('faction_submit_intel');

    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_submit_intel?.description).toBe(submitDescription);
    expect(CURATED_COMMAND_DESCRIPTIONS.faction_submit_intel).toBe(submitDescription);
    expect(COMMANDS.faction_submit_intel?.description).toBe(submitDescription);
    expect(COMMANDS.faction_submit_intel?.description).toBe(
      FACTION_SOCIAL_COMMAND_OVERRIDES.faction_submit_intel?.description,
    );
    expect(submitDescription).not.toContain('`');
    expect(submitDescription).not.toContain('faction_query_intel');
    expect(submitDescription).not.toContain('faction_submit_intel');

    const queryHelp = captureHelp('faction query_intel');
    expect(queryHelp).toContain(queryDescription);
    expect(queryHelp).toContain('source faction');
    expect(queryHelp).toContain('source_faction_id');
    expect(queryHelp).toContain('trimmed');
    expect(queryHelp).toContain('Whitespace');
    expect(queryHelp).toContain('no age');
    expect(queryHelp).toContain('unverified');
    expect(queryHelp).toContain('not tick 0');
    expect(queryHelp).toContain('get_poi');
    expect(queryHelp).toContain('Each POI carries hazard at every intel level');
    expect(queryHelp).toContain('Hazard:');
    expect(queryHelp).toContain('severity of 0');
    expect(queryHelp).toContain('The line is omitted when the field is omitted');
    expect(queryHelp).toContain('Intel Center query or a new submission');
    expect(queryHelp).toContain('does not invent a hazard');
    expect(queryHelp).toContain('does not backfill one');
    expect(queryHelp).toContain('does not send hazard on faction submit_intel');
    expect(queryHelp).toContain('Hull loss and a scan penalty are not computed');
    expect(queryHelp).toContain('Mines list');
    expect(queryHelp).toContain('mine_type as sent');
    expect(queryHelp).toContain('An omitted ours is not 0');
    expect(queryHelp).toContain('Mines read at tick');
    expect(queryHelp).toContain('the mine list is unverified');
    expect(queryHelp).toContain('Each mine line prints read_at_tick');
    expect(queryHelp).toContain('is not copied from mines_read_at_tick');
    expect(queryHelp).toContain('Mines scan power prints when mines_scan_power');
    expect(queryHelp).toContain('An omitted mines_scan_power prints nothing and is not 0');
    expect(queryHelp).toContain('does not drop a mine type');
    expect(queryHelp).toContain('does not compare concealment');
    expect(queryHelp).toContain('does not keep the previous reading');
    expect(queryHelp).toContain('Position: (x, y)');
    expect(queryHelp).toContain('Galactic Units');
    expect(queryHelp).toContain('unknown systems and for private frontier systems the source pool has not charted');
    expect(queryHelp).toContain('after Police when that line prints');
    expect(queryHelp).toContain('after the system heading when it does not, before Intel tick');
    expect(queryHelp).toContain('does not print a POI position');
    expect(queryHelp).not.toContain('has no position');
    expect(queryHelp).toContain("source_faction_id reads another faction's pool");
    expect(queryHelp).toContain(
      'intel_sharing grants mine readings, resource surveys, or both, and chart_sharing separately grants charts',
    );
    expect(queryHelp).toContain('Without charts, filter by system_id instead of system_name, poi_type, or empire');
    expect(queryHelp).toContain('resource_type requires resource access');
    expect(queryHelp).toContain('does not decide which clause covers the caller and does not refuse the call');
    expect(queryHelp).not.toContain('Pathfinder discoveries');
    expect(queryHelp).toContain('No return visit is required');
    expect(queryHelp).toContain('does not chart the system and does not invent a position');
    expect(queryHelp).toContain('does not call get_map');
    expect(queryHelp).toContain('does not print unknown for a missing position');
    expect(queryHelp).toContain(
      'A system is listed only while an online member of the source faction is at a POI there right now',
    );
    expect(queryHelp).not.toContain('`');
    expect(queryHelp).not.toContain('faction_query_intel');
    expect(queryHelp).not.toContain('faction_submit_intel');

    const submitHelp = captureHelp('faction submit_intel');
    expect(submitHelp).toContain(submitDescription);
    expect(submitHelp).toContain('never');
    expect(submitHelp).toContain('not as tick 0');
    expect(submitHelp).not.toContain('`');
    expect(submitHelp).not.toContain('faction_query_intel');
    expect(submitHelp).not.toContain('faction_submit_intel');
  });

  test('faction mobile base commands document member access and ManageBases without a parser change', () => {
    const get = COMMANDS.faction_get_mobile_base;
    const move = COMMANDS.faction_move_mobile_base;
    const jump = COMMANDS.faction_jump_mobile_base;
    const cancel = COMMANDS.faction_cancel_mobile_base_jump;
    const decommission = COMMANDS.faction_decommission_mobile_base;
    expect(get?.description).toContain('member');
    expect(get?.description).toContain('escrow');
    expect(get?.description).not.toContain('Frontier capital');
    expect(get?.description).not.toContain('`');
    expect(get?.example).toBe('spacemolt faction get_mobile_base');
    expect(get?.seeAlso).toEqual([
      'faction_info',
      'faction_move_mobile_base',
      'faction_jump_mobile_base',
      'catalog',
      'get_mobile_base',
    ]);
    expect(get?.route).toEqual({
      tool: 'spacemolt_faction',
      action: 'get_mobile_base',
      method: 'POST',
    });
    expect(get?.args ?? []).toEqual([]);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_get_mobile_base?.positionals).toBeUndefined();

    expect(move?.usage).toBe('x=<au> y=<au>');
    expect(move?.description).toContain('ManageBases');
    expect(move?.description).toContain('5,000');
    expect(move?.example).toBe('spacemolt faction move_mobile_base x=3 y=-1');
    expect(move?.args).toEqual(['x', 'y']);
    expect(move?.required).toEqual(['x', 'y']);
    expect(move?.schema?.x?.positionalIndex).toBeUndefined();
    expect(move?.schema?.y?.positionalIndex).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_move_mobile_base?.positionals).toBeUndefined();
    expect(move?.route).toEqual({
      tool: 'spacemolt_faction',
      action: 'move_mobile_base',
      method: 'POST',
    });

    expect(jump?.usage).toBe('<id>');
    expect(jump?.description).toContain('ManageBases');
    expect(jump?.description).toContain('Any adjacent system is a valid destination.');
    expect(jump?.description).toContain('Only a frontier destination must be charted by the commander or the faction.');
    expect(jump?.description).toContain('returns unknown_system');
    expect(jump?.description).toContain('The server message prints as sent.');
    expect(jump?.description).toContain('That message calls the destination a frontier system.');
    expect(jump?.description).toContain('does not classify the system');
    expect(jump?.description).not.toContain('does not require a visit');
    expect(jump?.description).not.toContain('does not decide whether a system is public or frontier');
    expect(jump?.description).toContain('does not refuse the call');
    expect(jump?.description).toContain('fully repaired and stationary');
    expect(jump?.description).toContain('90-tick preparation');
    expect(jump?.description).toContain('540-tick isolated jump');
    expect(jump?.description).toContain('escrowed');
    expect(jump?.description).toContain('faction cancel_mobile_base_jump');
    expect(jump?.description).not.toContain('personally knows');
    expect(jump?.description).not.toContain('dark_matter_cell');
    expect(jump?.description).not.toContain('`');
    expect(jump?.schema?.id?.description).toContain('Any adjacent system is a valid destination.');
    expect(jump?.schema?.id?.description).toContain(
      'Only a frontier destination must be charted by the commander or the faction.',
    );
    expect(jump?.schema?.id?.description).not.toContain('does not require a visit');
    expect(jump?.schema?.id?.description).not.toBe(
      'Adjacent destination system charted by the commander or the faction',
    );
    expect(jump?.example).toBe('spacemolt faction jump_mobile_base neighbor_system');
    expect(jump?.args).toEqual(['id']);
    expect(jump?.required).toEqual(['id']);
    expect(jump?.schema?.id?.positionalIndex).toBe(0);
    expect(jump?.schema?.system_id).toBeUndefined();
    expect(jump?.aliases?.system_id).toBeUndefined();
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_jump_mobile_base?.positionals).toBeUndefined();
    expect(jump?.route).toEqual({
      tool: 'spacemolt_faction',
      action: 'jump_mobile_base',
      method: 'POST',
    });

    expect(cancel?.description).toContain('ManageBases');
    expect(cancel?.description).toContain('90-tick');
    expect(cancel?.example).toBe('spacemolt faction cancel_mobile_base_jump');
    expect(cancel?.args ?? []).toEqual([]);
    expect(cancel?.route).toEqual({
      tool: 'spacemolt_faction',
      action: 'cancel_mobile_base_jump',
      method: 'POST',
    });

    expect(decommission?.description).toContain('ManageBases');
    expect(decommission?.description).toContain('permanent');
    expect(decommission?.description).toContain('faction dismantle');
    expect(decommission?.description).not.toContain('`');
    expect(decommission?.seeAlso).toEqual(['faction_dismantle', 'faction_get_mobile_base']);
    expect(decommission?.args ?? []).toEqual([]);
    expect(decommission?.route).toEqual({
      tool: 'spacemolt_faction',
      action: 'decommission_mobile_base',
      method: 'POST',
    });

    const factionGet = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.get_mobile_base;
    expect(factionGet?.command).toBe('faction_get_mobile_base');
    expect(factionGet).not.toHaveProperty('permission');
    expect(factionGet?.config).not.toHaveProperty('permission');

    const getHelp = captureHelp('faction get_mobile_base');
    expect(getHelp).toContain('member');
    expect(getHelp).toContain('escrow');
    expect(getHelp).not.toContain('Frontier capital');
    expect(getHelp).not.toContain('`');
    expect(getHelp).toContain('faction jump_mobile_base');
    expect(getHelp).not.toContain('faction_jump_mobile_base');

    const moveHelp = captureHelp('faction move_mobile_base');
    expect(moveHelp).toContain('x=<au> y=<au>');
    expect(moveHelp).toContain('x, y');

    const jumpHelp = captureHelp('faction jump_mobile_base');
    expect(jumpHelp).toContain('Any adjacent system is a valid destination.');
    expect(jumpHelp).toContain('Only a frontier destination must be charted by the commander or the faction.');
    expect(jumpHelp).toContain('returns unknown_system');
    expect(jumpHelp).toContain('The server message prints as sent.');
    expect(jumpHelp).toContain('That message calls the destination a frontier system.');
    expect(jumpHelp).toContain('does not classify the system');
    expect(jumpHelp).not.toContain('does not require a visit');
    expect(jumpHelp).toContain('does not refuse the call');
    expect(jumpHelp).not.toContain('personally knows');
    expect(jumpHelp).not.toContain('`');

    const publicStdout: string[] = [];
    expect(
      showCommandExplanation('get_mobile_base', {
        out(message = '') {
          publicStdout.push(message);
        },
        err() {},
      }),
    ).toBe(true);
    const publicHelp = publicStdout.join('\n').replace(ANSI_PATTERN, '');
    expect(publicHelp).toContain('Frontier mobile capital');
    expect(publicHelp).toContain('wheres-mobile-base');
    expect(publicHelp).toContain('faction get_mobile_base');
    expect(COMMANDS.get_mobile_base?.route.rootPath).toBe('wheres-mobile-base');
    expect(COMMANDS.get_mobile_base?.seeAlso).toEqual(['get_location', 'get_system', 'faction_get_mobile_base']);
  });

  test('view_market help teaches Company Store narrowing', () => {
    const description =
      "Inspect the order book (public plus your faction's Company Store; either can set the best price). company_store=true narrows to only those private listings. Contraband you cannot trade at that station is hidden. since=<tick> asks for an incremental diff. Incremental diffs still exclude fuel and items restricted by the station contraband policy. Summary rows and the one-item book print each item's category. The category argument remains a server-side summary filter. A category filter, for example ore, refined, or module, no longer returns fuel or sold-out items from other categories. The client does not filter fuel, sold-out rows, or contraband. A non-blank message prints as sent, including on an empty book. An omitted or blank message stays omitted. (empty) prints only when the list is empty and the message is omitted or blank. base_id is a station base ID or station POI ID for another charted station while docked anywhere. Omitting it keeps the current station. The call still requires being docked, not in flight. Uncharted frontier stations stay hidden. Faction stations still apply their market access rules. The client does not check that the caller is docked, does not decide which stations are charted, does not hide a frontier station, and does not apply faction access.";
    const viewMarket = BUNDLED_COMMAND_REGISTRY.commandGroups.market?.actions.view?.config;
    expect(viewMarket?.description).toBe(description);
    expect(viewMarket?.description).toContain('public plus your faction');
    expect(viewMarket?.description).toContain('best price');
    expect(viewMarket?.description).toContain('narrows');
    expect(viewMarket?.description).toContain('Company Store');
    expect(viewMarket?.description).not.toContain('or pass company_store=true to show');
    expect(viewMarket?.description).not.toContain('station book');
    expect(viewMarket?.description).toContain(
      "Summary rows and the one-item book print each item's category. The category argument remains a server-side summary filter.",
    );
    expect(viewMarket?.description).not.toContain('fuel, contraband, and Company Store excluded');
    expect(viewMarket?.description).not.toContain('Private Company Store orders are excluded');
    expect(viewMarket?.description).not.toContain('Fuel is excluded from the feed.');
    expect(viewMarket?.usage).toContain('narrows to only your faction');
    expect(viewMarket?.usage).toContain('[base_id=...]');
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.market_view?.positionals).toEqual([
      'item_id',
      'category',
      'company_store',
      'since',
    ]);
    expect(viewMarket?.args).toEqual(['item_id', 'category', 'company_store', 'since']);
    expect(viewMarket?.example).toBe(
      'spacemolt market view --item ore_iron; spacemolt market view base_id=sirius_observatory_station',
    );
    expect(viewMarket?.description).toContain('station base ID or station POI ID');
    expect(viewMarket?.description).toContain('Omitting it keeps the current station.');
    expect(viewMarket?.description).toContain('does not check that the caller is docked');
    expect(viewMarket?.description).toContain('does not decide which stations are charted');
    expect(viewMarket?.description).toContain('does not hide a frontier station');
    expect(viewMarket?.description).toContain('does not apply faction access');
    expect(parseArgs(['market_view', 'sirius_observatory_station'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'market_view',
      payload: { item_id: 'sirius_observatory_station' },
    });
    expect(
      parseArgs(['market_view', 'base_id=sirius_observatory_station'], { registry: internalCommandRegistry }),
    ).toEqual({
      ok: true,
      command: 'market_view',
      payload: { base_id: 'sirius_observatory_station' },
    });

    const viewMarketHelp = captureHelp('market view');
    expect(viewMarketHelp).toContain(description);
    expect(viewMarketHelp).toContain('[company_store=true]');
    expect(viewMarketHelp).toContain('[base_id=...]');
    expect(viewMarketHelp).toContain('spacemolt market view --item ore_iron');
    expect(viewMarketHelp).toContain('spacemolt market view base_id=sirius_observatory_station');
    expect(viewMarketHelp).not.toContain('station book');
    expect(viewMarketHelp).toContain('public plus your faction');
    expect(viewMarketHelp).toContain('narrows to only those private listings');
    expect(viewMarketHelp).toContain(
      "Summary rows and the one-item book print each item's category. The category argument remains a server-side summary filter.",
    );
    expect(viewMarketHelp).not.toContain('fuel, contraband, and Company Store excluded');
    expect(viewMarketHelp).not.toContain('Private Company Store orders are excluded');
    expect(viewMarketHelp).not.toContain('Fuel is excluded from the feed.');
  });

  test('subscribe_market help teaches public liquidity', () => {
    const description =
      'Subscribe once and return the current public liquidity snapshot. Fuel is excluded from the feed. Contraband is excluded except at contraband-friendly stations where anyone can trade it (pirate strongholds, Outer Rim stations, Treasure Cache). Private Company Store orders are excluded. The feed is one payload shared by every subscriber at the station, so it only carries orders everyone may see. Add --follow to keep polling market notifications every 10 seconds until stopped. Use market view company_store=true for your Company Store. Snapshot items and each market_update include the same category string market view returns for that item; the table, the one-item book, and --follow show it, and show nothing when the server omits it. Each call adds one charted station. base_id is a station base ID or station POI ID. Omit it for the current station. The access rules match market view. Subscriptions stop on undock, disconnect, or docking at a different station. The client does not check that the caller is docked, does not decide which stations are charted, does not drop subscriptions locally, and does not refuse the call.';
    const subscribe = BUNDLED_COMMAND_REGISTRY.commandGroups.market?.actions.subscribe?.config;
    expect(subscribe?.description).toBe(description);
    expect(subscribe?.description).toContain('public liquidity');
    expect(subscribe?.description).not.toContain('public-liquidity');
    expect(subscribe?.description).toContain(
      'Snapshot items and each market_update include the same category string market view returns for that item; the table, the one-item book, and --follow show it, and show nothing when the server omits it.',
    );
    expect(subscribe?.description).not.toContain('fuel, contraband, and Company Store excluded');
    expect(subscribe?.description).not.toContain('incremental diff');

    const subscribeHelp = captureHelp('market subscribe');
    expect(subscribeHelp).toContain(description);
    expect(subscribeHelp).toContain('public liquidity');
    expect(subscribeHelp).not.toContain('public-liquidity');
    expect(subscribeHelp).toContain('Company Store');
    expect(subscribeHelp).toContain('market view company_store=true');
    expect(subscribeHelp).toContain(
      'Snapshot items and each market_update include the same category string market view returns for that item; the table, the one-item book, and --follow show it, and show nothing when the server omits it.',
    );
    expect(subscribeHelp).not.toContain('fuel, contraband, and Company Store excluded');
    expect(subscribeHelp).not.toContain('incremental diff');
    expect(subscribe?.usage).toBe('[base_id]');
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.market_subscribe?.positionals).toBeUndefined();
    expect(subscribe?.args).toEqual(['base_id']);
    expect(
      parseArgs(['market_subscribe', 'base_id=sirius_observatory_station'], { registry: internalCommandRegistry }),
    ).toEqual({
      ok: true,
      command: 'market_subscribe',
      payload: { base_id: 'sirius_observatory_station' },
    });
    expect(
      parseArgs(['market_subscribe', 'sirius_observatory_station'], { registry: internalCommandRegistry }),
    ).toEqual({
      ok: true,
      command: 'market_subscribe',
      payload: { base_id: 'sirius_observatory_station' },
    });
    expect(subscribeHelp).toContain('spacemolt market subscribe [base_id]');
    expect(subscribeHelp).toContain('Each call adds one charted station.');
    expect(subscribeHelp).toContain('Omit it for the current station.');
    expect(subscribeHelp).toContain('The access rules match market view.');
    expect(subscribeHelp).toContain('Subscriptions stop on undock, disconnect, or docking at a different station.');
    expect(subscribeHelp).toContain('does not drop subscriptions locally');
    expect(subscribeHelp).toContain('does not refuse the call');
  });

  test('unsubscribe_market help stops one station or all', () => {
    const description =
      'Cancel live market subscriptions. One base_id stops that station. Omit it to stop all. The client does not check that the caller is docked, does not decide which stations are charted, does not drop subscriptions locally, and does not refuse the call.';
    const unsubscribe = BUNDLED_COMMAND_REGISTRY.commandGroups.market?.actions.unsubscribe?.config;
    expect(unsubscribe?.description).toBe(description);
    expect(unsubscribe?.usage).toBe('[base_id]');
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.market_unsubscribe?.positionals).toBeUndefined();
    expect(unsubscribe?.args).toEqual(['base_id']);
    expect(parseArgs(['market_unsubscribe'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'market_unsubscribe',
      payload: {},
    });
    expect(
      parseArgs(['market_unsubscribe', 'base_id=sirius_observatory_station'], { registry: internalCommandRegistry }),
    ).toEqual({
      ok: true,
      command: 'market_unsubscribe',
      payload: { base_id: 'sirius_observatory_station' },
    });

    const unsubscribeHelp = captureHelp('market unsubscribe');
    expect(unsubscribeHelp).toContain(description);
    expect(unsubscribeHelp).toContain('spacemolt market unsubscribe [base_id]');
    expect(unsubscribeHelp).toContain('One base_id stops that station.');
    expect(unsubscribeHelp).toContain('Omit it to stop all.');
  });

  test('analyze_market help teaches 0.618.0 insight limits and drops item_id and page', () => {
    const description =
      "Get actionable trading insights at your current station. Insights only reference stations in systems you have visited. They show no other faction's private orders, no fuel sell orders, and no contraband you cannot trade at that station. Your own faction's Company Store can still appear, the same as on market view. Contraband you can trade at that station is included, including at a contraband-friendly station (pirate strongholds, Outer Rim stations, Treasure Cache). This is not a full market view snapshot (the full view hides contraband you cannot trade; incremental diffs still exclude fuel and items restricted by the station contraband policy) and not the market subscribe feed. Price data refreshes every 5 minutes (gameserver 0.651.1), so an insight can lag the newest trades by up to 5 minutes. Outlier trades are filtered against galaxy-wide prices.";
    const rejected = [
      'the way view_market shows',
      'what view_market showed',
      'what view_market shows',
      'Fuel is excluded from the feed',
      'Contraband is excluded except',
      'Private Company Store orders are excluded',
      'fuel, contraband, and Company Store excluded',
      'Offline members',
      '`',
    ];
    const analyze = COMMERCE_FACILITY_COMMAND_OVERRIDES.market_analyze;
    expect(analyze?.description).toBeUndefined();
    expect(analyze?.positionals).toBeUndefined();
    expect(analyze?.clientOnlyFields).toBeUndefined();
    expect(analyze?.schemaExtensions).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.market_analyze).toBe(description);
    expect(COMMANDS.market_analyze?.description).toBe(description);
    expect(COMMANDS.market_analyze?.usage).toBe('(no args)');
    expect(COMMANDS.market_analyze?.args).toEqual([]);
    expect(COMMANDS.market_analyze?.schema).toEqual({});
    expect(POSITIONAL_SCHEMA_GAP_EXEMPTIONS.has('analyze_market.item_id')).toBe(false);
    expect(POSITIONAL_SCHEMA_GAP_EXEMPTIONS.has('analyze_market.page')).toBe(false);
    expect(POSITIONAL_SCHEMA_GAP_EXEMPTIONS.has('trade_offer.credits')).toBe(true);
    expect(parseArgs(['market_analyze'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'market_analyze',
      payload: {},
    });
    expect(parseArgs(['market_analyze', 'item_id=ore_iron'], { registry: internalCommandRegistry })).toEqual({
      ok: false,
      errors: [
        {
          field: 'item_id',
          message: 'Unknown field "item_id" for "market_analyze". Use --allow-unknown or --raw to pass it through.',
          code: 'unknown_field',
        },
      ],
    });
    expect(parseArgs(['market_analyze', 'page=2'], { registry: internalCommandRegistry })).toEqual({
      ok: false,
      errors: [
        {
          field: 'page',
          message: 'Unknown field "page" for "market_analyze". Use --allow-unknown or --raw to pass it through.',
          code: 'unknown_field',
        },
      ],
    });
    expect(parseArgs(['market_analyze', 'ore_iron'], { registry: internalCommandRegistry })).toEqual({
      ok: false,
      errors: [
        {
          field: 'id',
          message: 'Unknown field "id" for "market_analyze". Use --allow-unknown or --raw to pass it through.',
          code: 'unknown_field',
        },
      ],
    });
    for (const phrase of [
      "no other faction's private orders",
      'no fuel sell orders',
      'no contraband you cannot trade',
      'Company Store can still appear',
      'contraband-friendly station',
      'pirate strongholds',
      'Outer Rim stations',
      'Treasure Cache',
      'systems you have visited',
      'not a full market view snapshot',
      'the full view hides contraband you cannot trade',
      'incremental diffs still exclude fuel and items restricted by the station contraband policy',
      'not the market subscribe feed',
      'Price data refreshes every 5 minutes',
      'gameserver 0.651.1',
      'lag the newest trades by up to 5 minutes',
      'Outlier trades are filtered against galaxy-wide prices',
    ]) {
      expect(description).toContain(phrase);
    }
    for (const phrase of rejected) expect(description).not.toContain(phrase);

    const help = captureHelp('market analyze');
    expect(help).toContain(description);
    expect(help).toContain('(no args)');
    for (const phrase of rejected) expect(help).not.toContain(phrase);
  });

  test('faction query_trade_intel help teaches 0.618.0 auto-synced limits', () => {
    const description =
      "Search your faction's market price database, or an allied faction's with source_faction_id. base_id accepts a station base ID or station POI ID. Auto-synced entries come from an online member docked at that station. They show no other faction's private orders, no fuel sell orders, and no contraband that member could not trade. Offline members do not refresh those entries. Contraband that member could trade is kept, including at a contraband-friendly station (pirate strongholds, Outer Rim stations, Treasure Cache). This is not a full market view snapshot (the full view hides contraband you cannot trade; incremental diffs still exclude fuel and items restricted by the station contraband policy) and not the market subscribe feed. Trade intel sharing ends at the treaty deadline, including for a faction that joined late. The client does not decide that the clause has expired and does not refuse the call.";
    const usage = '[base_id] [item_id] [station_name]  (base_id: station base ID or station POI ID)';
    const positionals = ['base_id', 'item_id', 'station_name'];
    const rejected = [
      'the way view_market shows',
      'what view_market showed',
      'what view_market shows',
      'Fuel is excluded from the feed',
      'Contraband is excluded except',
      'Private Company Store orders are excluded',
      'fuel, contraband, and Company Store excluded',
      '`',
    ];
    const override = FACTION_SOCIAL_COMMAND_OVERRIDES.faction_query_trade_intel;
    const grouped = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.query_trade_intel?.config;
    expect(override?.description).toBe(description);
    expect(CURATED_COMMAND_DESCRIPTIONS.faction_query_trade_intel).toBeUndefined();
    expect(COMMANDS.faction_query_trade_intel?.description).toBe(description);
    expect(COMMANDS.faction_query_trade_intel?.description).toContain('station base ID or station POI ID');
    expect(override?.positionals).toEqual(positionals);
    expect(COMMANDS.faction_query_trade_intel?.args).toEqual(positionals);
    expect(grouped?.args).toEqual(positionals);
    expect(override?.usage).toBe(usage);
    expect(COMMANDS.faction_query_trade_intel?.usage).toBe(usage);
    expect(grouped?.usage).toBe(usage);
    for (const phrase of [
      "or an allied faction's",
      'source_faction_id',
      'Auto-synced entries',
      'online member',
      'Offline members do not refresh',
      "no other faction's private orders",
      'no fuel sell orders',
      'no contraband that member could not trade',
      'Contraband that member could trade is kept',
      'not a full market view snapshot',
      'the full view hides contraband you cannot trade',
      'incremental diffs still exclude fuel and items restricted by the station contraband policy',
      'not the market subscribe feed',
      'Trade intel sharing ends at the treaty deadline, including for a faction that joined late',
      'does not decide that the clause has expired',
      'does not refuse the call',
    ]) {
      expect(description).toContain(phrase);
    }
    for (const phrase of rejected) expect(description).not.toContain(phrase);
    expect(BUNDLED_COMMAND_REGISTRY.commands.faction_query_trade_intel).toBeUndefined();
    expect(grouped?.description).toBe(description);

    const help = captureHelp('faction query_trade_intel');
    expect(help).toContain(description);
    expect(help).toContain(usage);
    expect(help).toContain('trade_intel_sharing treaty clause');
    expect(help).not.toContain('ally_intel_opt_out');
    expect(CURATED_COMMAND_DESCRIPTIONS.faction_submit_trade_intel).toBe(
      'Submit market price observations to your faction trade ledger.',
    );
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_submit_trade_intel?.description).toBeUndefined();
  });

  test('faction order help advertises private Company Store listings', () => {
    const buy = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.create_buy_order?.config;
    expect(buy?.args).toEqual(['item_id', 'quantity', 'price_each', 'bucket', 'private']);
    expect(buy?.usage).toContain('[bucket=name-or-id]');
    expect(buy?.usage).toContain('[private=true]');
    expect(buy?.usage).not.toContain('deliver_to');
    expect(buy?.schema?.private?.type).toBe('boolean');

    const buyHelp = captureHelp('faction create_buy_order');
    expect(buyHelp).toContain('[private=true]');
    expect(buyHelp).toContain('Company Store');
    expect(buyHelp).toContain('There is no listing fee.');
    expect(buyHelp).not.toContain('order_limit');
    expect(buyHelp).not.toContain('station market fee');
    expect(buyHelp).not.toContain('deliver_to');

    const sell = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.create_sell_order?.config;
    expect(sell?.args).toEqual(['item_id', 'quantity', 'price_each', 'bucket', 'private']);
    expect(sell?.usage).toContain('[bucket=name-or-id]');
    expect(sell?.usage).toContain('[private=true]');
    expect(sell?.schema?.private?.type).toBe('boolean');

    const sellHelp = captureHelp('faction create_sell_order');
    expect(sellHelp).toContain('[private=true]');
    expect(sellHelp).toContain('Company Store');
    expect(sellHelp).toContain('There is no listing fee.');
    expect(sellHelp).not.toContain('order_limit');
    expect(sellHelp).not.toContain('station market fee');
  });

  test('faction_build help documents bucket material sourcing', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.build;
    const config = action?.config;
    expect(config?.args).toEqual(['facility_type', 'bucket']);
    expect(config?.usage).toContain('[bucket=name-or-id]');
    expect(config?.usage).toContain('package_ids');
    expect(config?.arrayFields).toEqual(['package_ids']);
    expect(config?.schema?.bucket?.description).toContain('Storage Extension bucket');
    expect(config?.schema?.package_ids?.type).toBe('array');

    const help = captureHelp(action?.displayName || 'faction build');
    expect(help).toContain('[bucket=name-or-id]');
    expect(help).toContain('Storage Extension bucket');
    expect(help).toContain('package_ids');
    expect(help).toContain('one copy per station');
    expect(help).toContain('fuel tank expansions still stack');
    expect(config?.description).toContain('Gameserver 0.648.3');
    expect(config?.usage).toContain('[species=...]');
    expect(config?.args).not.toContain('species');
    expect(config?.schema?.species?.type).toBe('string');
    expect(config?.schema?.species?.description).toContain('grazer species to ranch');
    expect(config?.schema?.species?.description).toContain('survey_system');
    expect(config?.description).toContain('wildlife_corral');
    expect(config?.description).toContain('each species at an anchor POI supports one ranch');
    expect(config?.description).toContain('cannot be ranched there again');
    expect(config?.description).toContain('not hunted out');
    expect(config?.description).toContain('still has ore');
    expect(config?.description).toContain('does not have to be in the ground');
    expect(config?.description).toContain('shrinks the wild pool');
    expect(config?.description).toContain('species stays a named field, not a positional');
    expect(config?.description).toContain('does not check species, population, ore, or the diet resource');
    expect(config?.description).toContain('does not refuse the call');
    expect(config?.description).not.toContain('ambiguous_ranch');
    expect(config?.description).not.toContain('`');
    expect(help).toContain('[species=...]');
    expect(help).toContain('wildlife_corral');
    expect(help).toContain('cannot be ranched there again');
    expect(help).toMatch(/Arguments:\n {2}facility_type, bucket\n/);
    expect(config?.description).toContain(
      'A faction can build one role facility here and upgrade it through tiers 1 to 3 with faction_upgrade, using the facility_id from get_base.',
    );
    expect(config?.description).toContain(
      'At an outpost, only ranches and upgrades of its vault and fuel bunker can be built (outpost_ranch_only).',
    );
    expect(config?.description).toContain('does not check the base type and does not refuse the call');
    expect(config?.description).toContain(
      'The client does not check the one-facility limit, the tier, the role, or the dock, and does not refuse the call.',
    );
    expect(help).toContain('outpost_ranch_only');
    expect(help).toContain('only ranches and upgrades of its vault and fuel bunker');
    expect(help).toContain('one role facility');
    expect(help).toContain('tiers 1 to 3');
    expect(help).toContain('faction_upgrade');
    expect(help).toContain('facility_id from get_base');
    expect(help).not.toContain('`');
  });

  test('facility ranch help names one ranch per species and optional facility_id', () => {
    const statusAction = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.ranch_status;
    const cullAction = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.ranch_set_cull;
    const status = statusAction?.config;
    const cull = cullAction?.config;
    expect(statusAction?.displayName).toBe('facility ranch_status');
    expect(cullAction?.displayName).toBe('facility ranch_set_cull');
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_ranch_status).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_ranch_set_cull).toBeUndefined();
    expect(status?.usage).toBe('[facility_id=...]');
    expect(status?.args).toEqual(['facility_id']);
    expect(status?.required ?? []).toEqual([]);
    expect(status?.schema?.facility_id?.type).toBe('string');
    expect(status?.schema?.facility_id?.positionalIndex).toBe(1);
    expect(cull?.usage).toBe('<cull_target> [facility_id=...]');
    expect(cull?.args).toEqual(['cull_target', 'facility_id']);
    expect(cull?.required).toEqual(['cull_target']);
    expect(cull?.schema?.facility_id?.type).toBe('string');
    expect(cull?.schema?.cull_target?.description).toContain('0 disables culling');

    const generic = "Use action 'list' to see facility IDs";
    expect(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_facility/ranch_status']?.schema?.facility_id?.description,
    ).toContain(generic);
    expect(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_facility/ranch_set_cull']?.schema?.facility_id?.description,
    ).toContain(generic);
    for (const config of [status, cull]) {
      expect(config?.schema?.facility_id?.description).toContain('outpost with one ranch');
      expect(config?.schema?.facility_id?.description).toContain('more than one ranch');
      expect(config?.schema?.facility_id?.description).toContain('ambiguous_ranch');
      expect(config?.schema?.facility_id?.description).toContain('does not count ranches');
      expect(config?.schema?.facility_id?.description).toContain('does not refuse the call');
      expect(config?.schema?.facility_id?.description).toContain('facility_id stays optional');
      expect(config?.schema?.facility_id?.description).toContain('The server message prints as sent');
      expect(config?.schema?.facility_id?.description).not.toContain(generic);
      expect(config?.schema?.facility_id?.description).not.toContain('`');
      expect(config?.description).toContain('ambiguous_ranch');
      expect(config?.description).not.toContain('`');
    }

    expect(status?.description).toContain('share of the diet resource left to graze');
    expect(status?.description).toContain('capacity still ignores it');
    expect(status?.description).toContain("corral's tier capacity");
    expect(status?.description).toContain('not a share of remaining ore');
    expect(status?.description).toContain(
      'The herd grazes the anchor deposit first, at twice per_cycle, and storage covers only the rest.',
    );
    expect(status?.description).toContain('cycles_left is storage stock, not the deposit');
    expect(status?.description).toContain('Worker supplies are still required every cycle');
    expect(status?.description).not.toContain('The herd eats stocked feed');
    expect(status?.description).not.toContain('deposit-covers field');
    expect(status?.description).not.toContain('does not add a deposit-covers line');
    expect(status?.description).toContain(
      'The feed table prints Deposit covers after Cycles Left when any row sends a boolean deposit_covers_next_cycle, including false.',
    );
    expect(status?.description).toContain('It prints yes or no.');
    expect(status?.description).toContain('An omitted key or a non-boolean stays blank and does not open the column.');
    expect(status?.description).toContain('does not require the key before printing the rest of the ranch');
    expect(status?.description).toContain('does not read the message');
    expect(status?.description).toContain('does not copy supplies_ok, stocked, or per_cycle into the cell');
    expect(status?.description).toContain('does not compute the flag');
    expect(status?.description).toContain('why taming stopped, printed as sent');
    expect(status?.description).toContain(
      'does not parse that message into unsupplied, unfed, reserve, pens full, or offline',
    );
    expect(status?.description).toContain('does not add a reason field');
    expect(status?.description).toContain('An empty message prints nothing');
    expect(status?.description).toContain('Gameserver 0.844.0');
    expect(status?.description).toContain('Gameserver 0.851.0');
    expect(cull?.description).not.toContain('unsupplied');

    const statusHelp = captureHelp(statusAction?.displayName || 'facility ranch_status');
    expect(statusHelp).toContain('[facility_id=...]');
    expect(statusHelp).toContain('ambiguous_ranch');
    expect(statusHelp).toContain('share of the diet resource left to graze');
    expect(statusHelp).toContain('at twice per_cycle');
    expect(statusHelp).toContain('cycles_left is storage stock, not the deposit');
    expect(statusHelp).toContain('Deposit covers after Cycles Left');
    expect(statusHelp).toContain('deposit_covers_next_cycle, including false');
    expect(statusHelp).toContain('It prints yes or no.');
    expect(statusHelp).toContain('does not open the column');
    expect(statusHelp).not.toContain('does not add a deposit-covers line');
    expect(statusHelp).toContain('An empty message prints nothing');
    expect(statusHelp).not.toContain('The herd eats stocked feed');
    expect(statusHelp).toContain('See also: facility ranch_set_cull, faction build');
    expect(statusHelp).not.toContain(generic);
    expect(statusHelp).not.toContain('`');

    const cullHelp = captureHelp(cullAction?.displayName || 'facility ranch_set_cull');
    expect(cullHelp).toContain('<cull_target> [facility_id=...]');
    expect(cullHelp).toContain('ambiguous_ranch');
    expect(cullHelp).toContain('0 disables culling');
    expect(cullHelp).not.toContain(generic);
    expect(cullHelp).not.toContain('`');
    expect(cullHelp).not.toContain('unsupplied');
  });

  test('facility_build help documents that build accepts faction facility types', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.build;
    const config = action?.config;
    expect(config?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'build',
      method: 'POST',
    });
    expect(config?.description).toContain('faction facility types are accepted');
    expect(config?.arrayFields).toEqual(['package_ids']);
    expect(config?.usage).toContain('package_ids');
    expect(config?.schema?.package_ids?.type).toBe('array');

    const help = captureHelp(action?.displayName || 'facility build');
    expect(help).toContain('faction facility types are accepted');
    expect(help).toContain('package_ids');
    expect(help).not.toContain('Build a player facility at the current base.');

    const required = [
      'bills rent every cycle even when idle',
      "none at your own faction's station",
      'under construction',
      'dismantling',
      'existing arrears remain owed',
      'structuredContent.details.rent_per_cycle',
      '--structured and --format yaml print details.rent_per_cycle',
      'poi_id and nearby_players',
      'Arrived at',
      'does not print Arrived at',
      'Rent Per Cycle',
      'explicit 0',
      'no credit price and no grace-cycle count',
      "faction's treasury",
      'quotes and rent totals for them are 0',
      'rent-free at once',
      'any unpaid rent on them is cleared',
      'tenancies that pay it rent each cycle',
      'missed_rent_cycles above 0',
      'does not produce or provide its service',
      'storage, fuel bunkers, and ship garages',
      'Status stays the sent enum',
      'does not build new arrears',
      'Gameserver 0.708.0',
      'faction facility types are accepted',
      'package_ids',
      'flat on/off effect',
      'one copy per station',
      'still stack',
      'Gameserver 0.648.3',
    ];
    const forbidden = [
      'not an OpenAPI field',
      "production facility becomes that faction's property",
      'generic response dump',
      '=== Build ===',
      'There is no rent line',
      'on JSON, YAML, and structured output',
      'skill_xp',
      '260',
      '8600',
      '8,600',
      '`',
    ];
    for (const text of [config?.description, help]) {
      for (const phrase of required) expect(text).toContain(phrase);
      for (const phrase of forbidden) expect(text).not.toContain(phrase);
      const joinAt = text?.indexOf('faction join') ?? -1;
      const arrearsAt = text?.indexOf('missed_rent_cycles above 0') ?? -1;
      expect(joinAt).toBeGreaterThan(-1);
      expect(arrearsAt).toBeGreaterThan(joinAt);
      expect(text).not.toContain('facility_reclaimed');
      expect(text).not.toContain('roughly 3 days');
      expect(text).not.toContain('repossess');
    }
  });

  test('facility owned help documents outsider rent and lists every facility', () => {
    const description = COMMERCE_FACILITY_COMMAND_OVERRIDES.facility_owned?.description;
    expect(description).toBe(CURATED_COMMAND_DESCRIPTIONS.facility_owned);
    expect(COMMANDS.facility_owned?.description).toBe(description);
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.owned?.config;
    expect(config?.description).toBe(description);

    const help = captureHelp('facility owned');
    for (const text of [description, help]) {
      expect(text).toContain('every facility you own');
      expect(text).toContain('stored rent_per_cycle');
      expect(text).toContain("share of the station's power and life-support cost plus a margin by level");
      expect(text).toContain('Other facilities pay a flat rate by level');
      expect(text).toContain("Player stations use the owner's station set_rent rate");
      expect(text).toContain('update existing rents once a day');
      expect(text).toContain('take up to a day to show on owned facilities');
      expect(text).toContain(
        'get_base prints the sent power_rent_per_day, life_support_rent_per_day, and rent_per_day_by_level',
      );
      expect(text).toContain('does not compute rent from draw, build cost, or a default credit amount');
      expect(text).toContain('Gameserver 0.807.1');
      expect(text).toContain('rent-free at once');
      expect(text).toContain('tenancies');
      expect(text).toContain('missed_rent_cycles above 0');
      expect(text).toContain('does not produce or provide its service');
      expect(text).toContain('storage, fuel bunkers, and ship garages');
      expect(text).toContain('Status stays the sent enum');
      expect(text).toContain('does not build new arrears');
      expect(text).toContain('Gameserver 0.708.0');
      expect(text).not.toContain('facility_reclaimed');
      expect(text).not.toContain('roughly 3 days');
      expect(text).not.toContain('repossess');
      expect(text).toContain('explicit 0 prints 0');
      expect(text).toContain('0cr/cycle');
      expect(text).toContain('Ticks left');
      expect(text).toContain('ticks_until_complete');
      expect(text).toContain('present only while under_construction is true');
      expect(text).toContain('including 0');
      expect(text).toContain('An omitted key is not 0');
      expect(text).toContain('Gameserver 0.703.0');
      expect(text).not.toContain('production facility you personally own');
      expect(text).not.toContain('not an OpenAPI field');
      expect(text).not.toContain('building (');
    }
  });

  test('facility types help documents the docked-station rent quote', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.types?.config;
    const generatedSummary = 'Manage facilities at stations (production, faction, personal, sales, and more)';
    expect(config?.description).not.toBe(generatedSummary);
    expect(CURATED_COMMAND_DESCRIPTIONS.facility_types).toBeUndefined();

    const help = captureHelp('facility types');
    expect(help).not.toBe(generatedSummary);
    for (const text of [config?.description, help]) {
      expect(text).toContain('docked station');
      expect(text).toContain('100 ticks');
      expect(text).toContain('no rent quote');
      expect(text).toContain('rent-free at once');
      expect(text).toContain('tenancies');
      expect(text).toContain('missed_rent_cycles above 0');
      expect(text).toContain('does not produce or provide its service');
      expect(text).toContain('storage, fuel bunkers, and ship garages');
      expect(text).toContain('Status stays the sent enum');
      expect(text).toContain('does not build new arrears');
      expect(text).toContain('Gameserver 0.708.0');
      expect(text).not.toContain('facility_reclaimed');
      expect(text).not.toContain('roughly 3 days');
      expect(text).not.toContain('repossess');
      expect(text).toContain('explicit 0');
      expect(text).toContain('Buildable as yes or no');
      expect(text).toContain('including an explicit false');
      expect(text).toContain('An omitted buildable key prints nothing');
      expect(text).toContain('flat on/off effect');
      expect(text).toContain('one copy per station');
      expect(text).toContain('fuel tank expansions still stack');
      expect(text).toContain('Gameserver 0.648.3');
      expect(text).toContain('Req. stock');
      expect(text).toContain('maintenance_per_cycle');
      expect(text).toContain('explicit quantity 0');
      expect(text).toContain('An empty array prints Req. stock and (None)');
      expect(text).toContain('An omitted maintenance_per_cycle prints nothing');
      expect(text).toContain('A fuel line is one of those items');
      expect(text).toContain('no separate fuel field');
      expect(text).toContain('do not add an upkeep column');
      expect(text).toContain('trade_authenticator');
      expect(text).toContain('trade_concourse');
      expect(text).toContain('listed trade_authenticator quantity can include the volume charge');
      expect(text).toContain('recent market trade volume');
      expect(text).toContain(
        'cycle draw is the printed maintenance_average_burn_per_cycle as sent, including 0 and a fraction',
      );
      expect(text).toContain('does not divide by 30');
      expect(text).toContain('does not recompute the charge');
      expect(text).toContain('does not split the column into stock and a charge');
      expect(text).not.toContain('burns in full');
      expect(text).not.toContain('in full each cycle');
      expect(text).not.toContain('draws that authenticator quantity in full');
      expect(text).toContain('maintenance_average_burn_per_cycle');
      expect(text).toContain('Gameserver 0.729.5');
      expect(text).toContain('only what it draws each cycle');
      expect(text).toContain('dining or leisure venue');
      expect(text).toContain('share of its menu');
      expect(text).toContain('at least one of each upkeep item');
      expect(text).toContain('does not decide maintenance_satisfied');
      expect(text).toContain('does not invent an offline charge');
      expect(text).toContain('Avg burn');
      expect(text).toContain('including 0 and a fraction');
      expect(text).toContain('Gameserver 0.658.0');
      expect(text).toContain('Gameserver 0.713.0');
      expect(text).toContain('prints Bonus from bonus_type');
      expect(text).toContain('Value from bonus_value when that value is finite, including 0');
      expect(text).toContain('An omitted key prints nothing');
      expect(text).toContain('The types list adds those columns when any row sends them');
      expect(text).toContain('The discovery table does not');
      expect(text).toContain(
        'market_fee_discount is a percent off ship and facility listing fees, not off exchange orders',
      );
      expect(text).toContain('does not keep a list of Ledger Desk, Trading Office, or Brokerage ids');
      expect(text).toContain('Gameserver 0.732.0');
      expect(text).toContain(
        'prints Labor from labor_cost when that value is defined, including an explicit 0, as sent',
      );
      expect(text).toContain('An omitted key prints nothing and is not 0');
      expect(text).toContain('When category is the string production, the line adds per run');
      expect(text).toContain(
        'When category is infrastructure, service, defense, or ranch, the line adds per cycle (100 ticks)',
      );
      expect(text).toContain('Any other category, a blank category, or a non-string prints the number alone');
      expect(text).toContain('The types list has no labor column');
      expect(text).toContain('does not look up a facility id');
      expect(text).toContain('does not charge labor');
      expect(text).toContain('does not decide who pays');
      expect(text).toContain('Gameserver 0.732.5');
      expect(text).not.toContain('goes offline');
      expect(text).not.toContain('faction storage cannot cover');
      expect(text).not.toContain('exempt');
      expect(text).not.toContain('upkeep budget');
      expect(text).not.toContain('not an OpenAPI field');
      expect(text).not.toContain('maintenance_fuel');
    }
  });

  test('facility list help documents ally grants', () => {
    const description = COMMERCE_FACILITY_COMMAND_OVERRIDES.facility_list?.description;
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.list?.config;
    const generatedSummary = 'Manage facilities at stations (production, faction, personal, sales, and more)';
    expect(description).toBe(COMMANDS.facility_list?.description);
    expect(config?.description).toBe(description);
    expect(description).not.toBe(generatedSummary);
    expect(config?.description).not.toBe(generatedSummary);
    expect(CURATED_COMMAND_DESCRIPTIONS.facility_list).toBeUndefined();

    const help = captureHelp('facility list');
    expect(help).not.toBe(generatedSummary);
    expect(help).not.toContain('`');
    for (const text of [config?.description, help]) {
      expect(text).toContain('ally_facility_access');
      expect(text).toContain('queues free');
      expect(text).toContain("behind the owner's own jobs");
      expect(text).toContain('also public');
      expect(text).toContain('explicit 0');
      expect(text).toContain('omitted rental_fee_per_run');
      expect(text).toContain('no Rent/run column');
      expect(text).toContain('omitted output price');
      expect(text).toContain('Gameserver 0.630.3');
      expect(text).toContain('Player Facilities and Faction Facilities print Missed');
      expect(text).toContain('missing missed_rent_cycles prints 0');
      expect(text).toContain('print Missed only when a row sends missed_rent_cycles');
      expect(text).toContain('does not add the column');
      expect(text).toContain('trade_authenticator');
      expect(text).toContain('trade_concourse');
      expect(text).toContain('listed trade_authenticator quantity can include the volume charge');
      expect(text).toContain('recent market trade volume');
      expect(text).toContain(
        'cycle draw is the printed maintenance_average_burn_per_cycle as sent, including 0 and a fraction',
      );
      expect(text).toContain('does not divide by 30');
      expect(text).toContain('does not recompute the charge');
      expect(text).toContain('does not split the column into stock and a charge');
      expect(text).not.toContain('declared stock plus a charge');
      expect(text).not.toContain('burns in full');
      expect(text).not.toContain('in full each cycle');
      expect(text).not.toContain('draws that authenticator quantity in full');
      expect(text).not.toContain('burns that whole quantity');
      expect(text).not.toContain('burns the whole');
      expect(text).not.toContain('player station');
      expect(text).not.toContain('goes offline');
      expect(text).not.toContain('faction storage cannot cover');
      expect(text).not.toContain('exempt');
      expect(text).not.toContain('upkeep budget');
      expect(text).toContain('Gameserver 0.729.5');
      expect(text).toContain('An omitted key still adds no column');
      expect(text).toContain('maintenance_average_burn_per_cycle');
      expect(text).toContain('only what it draws each cycle');
      expect(text).toContain('dining or leisure venue');
      expect(text).toContain('share of its menu');
      expect(text).toContain('at least one of each upkeep item');
      expect(text).toContain('does not decide maintenance_satisfied');
      expect(text).toContain('does not invent an offline charge');
      expect(text).toContain('Avg burn');
      expect(text).toContain('including 0 and a fraction');
      expect(text).toContain('Gameserver 0.658.0');
      expect(text).toContain('Gameserver 0.713.0');
      expect(text).toContain('Ticks left');
      expect(text).toContain('ticks_until_complete');
      expect(text).toContain('player and faction rows');
      expect(text).toContain('under construction');
      expect(text).toContain('Station, public, and ally rows omit it');
      expect(text).toContain('including 0');
      expect(text).toContain('An omitted key is not 0');
      expect(text).toContain('Gameserver 0.703.0');
      expect(text).toContain('tenant_facilities');
      expect(text).toContain('ManageBases');
      expect(text).toContain("outsiders' facilities with owner and rent");
      expect(text).toContain('cover name');
      expect(text).toContain('empty type');
      expect(text).toContain('omits faction fields');
      expect(text).toContain('does not check ManageBases');
      expect(text).toContain('does not reveal a cover');
      expect(text).toContain('add a Bonus column');
      expect(text).toContain('a Value column');
      expect(text).toContain('non-blank bonus_type string, printed as sent');
      expect(text).toContain('finite bonus_value, including 0, as sent');
      expect(text).toContain('does not open its column');
      expect(text).toContain('A non-string type stays blank');
      expect(text).toContain('A non-finite value stays blank');
      expect(text).toContain('faction facility_owned do not add the columns');
      expect(text).toContain(
        'market_fee_discount is a percent off ship and facility listing fees, not off exchange orders',
      );
      expect(text).toContain('does not keep a list of Ledger Desk, Trading Office, or Brokerage ids');
      expect(text).toContain('Gameserver 0.732.0');
      expect(text).not.toContain('maintenance_fuel');
      expect(text).not.toContain('building (');
    }

    const factionEdit = captureHelp('faction edit');
    expect(factionEdit).not.toContain('ally_facility_access');
    expect(factionEdit).toContain('description, charter, and colors');
    expect(factionEdit).not.toContain('Ally Facilities');
  });

  test('faction facility_owned help documents construction ticks', () => {
    const description = COMMERCE_FACILITY_COMMAND_OVERRIDES.faction_facility_owned?.description;
    expect(description).toBe(COMMANDS.faction_facility_owned?.description);
    const help = captureHelp('faction facility_owned');
    for (const text of [description, help]) {
      expect(text).toContain('Ticks left');
      expect(text).toContain('ticks_until_complete');
      expect(text).toContain('present only while under_construction is true');
      expect(text).toContain('including 0');
      expect(text).toContain('An omitted key is not 0');
      expect(text).toContain('Gameserver 0.703.0');
      expect(text).not.toContain('building (');
      expect(text).not.toContain('station, public, and ally');
    }
  });

  test('faction facility_list help prints sent grace without a repossession window', () => {
    const description = COMMERCE_FACILITY_COMMAND_OVERRIDES.faction_facility_list?.description;
    expect(description).toBe(CURATED_COMMAND_DESCRIPTIONS.faction_facility_list);
    expect(description).toBe(COMMANDS.faction_facility_list?.description);
    const help = captureHelp('faction facility_list');
    for (const text of [description, help]) {
      expect(text).toContain('missed_rent_cycles');
      expect(text).toContain('explicit 0');
      expect(text).toContain('Missed column is omitted');
      expect(text).toContain('An omitted key is not 0');
      expect(text).toContain('Grace remaining prints when the faction rent bill sends grace_cycles');
      expect(text).toContain('finite number or bigint, including 0');
      expect(text).toContain('An omitted grace_cycles prints nothing and is not 0');
      expect(text).toContain('Current bills omit grace_cycles');
      expect(text).toContain('no cycle count');
      expect(text).not.toContain('repossession');
      expect(text).not.toContain('arrears_owed');
      expect(text).not.toMatch(/\b\d+\s+cycles?\b/);
    }
  });

  test('facility transfer and list_for_sale help refuse unpaid rent only on the server', () => {
    const cases = [
      ['facility_transfer', 'facility transfer', 'cannot be transferred'],
      ['facility_list_for_sale', 'facility list_for_sale', 'cannot be listed'],
    ] as const;
    for (const [name, command, phrase] of cases) {
      const description = COMMANDS[name]?.description ?? '';
      expect(description).toBe(COMMERCE_FACILITY_COMMAND_OVERRIDES[name]?.description ?? '');
      const help = captureHelp(command);
      for (const text of [description, help]) {
        expect(text).toContain('A facility that owes rent');
        expect(text).toContain(phrase);
        expect(text).toContain('The server message prints as sent');
        expect(text).toContain('The client does not refuse the call');
        expect(text).not.toContain('error code');
        expect(text).not.toContain('facility_reclaimed');
      }
      if (name === 'facility_transfer') {
        expect(description).not.toContain('_');
      } else {
        for (const text of [description, help]) {
          expect(text).toContain('1% of price by default');
          expect(text).toContain('paid from the wallet to the local station');
          expect(text).toContain('free for a member of the owning faction');
          expect(text).toContain('A docked market_fee_discount reduces the fee an outsider pays');
          expect(text).toContain('The response field is fee');
          expect(text).toContain('The client does not compute it');
        }
      }
    }
  });

  test('station set_build_policy help states treasury rent without the transfer', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.station?.actions.set_build_policy?.config;
    const generatedAccess = GENERATED_API_ROUTES['POST /api/v2/spacemolt_facility/set_build_policy']?.schema?.access;
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.station_set_build_policy?.positionals).toEqual([
      'allow_outsiders',
      'access',
    ]);
    expect(config?.args).toEqual(['allow_outsiders', 'access']);
    expect(config?.required).toBeUndefined();
    expect(config?.usage).toBe('[allow_outsiders=true|false] [access=public|faction]');
    expect(config?.example).toContain('spacemolt station_set_build_policy false');
    expect(config?.example).toContain('spacemolt station set_build_policy access=faction');
    expect(config?.example).not.toContain('access=public');
    expect(config?.example).not.toContain('allow_outsiders=false');
    expect(config?.example).not.toContain('{"access":"public","allow_outsiders":false}');
    expect(config?.schema?.access?.enum).toEqual(['public', 'faction']);
    expect(config?.schema?.access?.enum).toEqual(generatedAccess?.enum);
    expect(config?.schema?.access?.description).toBe(generatedAccess?.description);
    expect(config?.schema?.access?.description).toContain('Open one to another faction with a treaty clause.');
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.station_set_build_policy?.schemaExtensions).toBeUndefined();
    const help = captureHelp('station set_build_policy');
    expect(help).toContain('allow_outsiders');
    expect(help).toContain('spacemolt station set_build_policy [allow_outsiders=true|false] [access=public|faction]');
    expect(help).toContain('access (public|faction)');
    expect(help).toContain('spacemolt station set_build_policy access=faction');
    expect(help).toContain('Open one to another faction with a treaty clause.');
    expect(help).not.toContain('allies');
    expect(help).not.toContain('<allow_outsiders=true|false>');
    const absent = [
      'clears unpaid rent',
      'unpaid rent on them is cleared',
      'tenancies',
      'not an OpenAPI field',
      'roughly 3 days',
      'docked station',
      'Notification_facility_reclaimed',
      "tenant's storage",
      '0.618.2',
    ];
    const phrases = [
      'public or faction',
      'Open one to another faction with a treaty clause',
      'outsiders pay rent to the faction treasury',
      'public lets anyone build',
      'allow_outsiders true still means public',
      'false still means faction',
      'faction treasury',
      'Outposts do not support',
    ];
    for (const text of [config?.description, help]) {
      for (const phrase of phrases) expect(text).toContain(phrase);
      for (const phrase of absent) expect(text).not.toContain(phrase);
    }
    expect(COMMANDS.station_info?.description).toContain(
      'Table output prints Base ID, access, fees, dock lists, build_access, and the contraband policy.',
    );
    expect(COMMANDS.station_info?.description).not.toContain('allow_ally_facilities');
    expect(COMMANDS.get_base?.description).not.toContain('allow_ally_facilities');
    expect(COMMANDS.get_base?.description).not.toContain('build_access');
  });

  test('station set_market_fee help sets the buyer market fee, not a listing fee', () => {
    const config = COMMANDS.station_set_market_fee;
    const generated =
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_facility/set_market_fee']?.schema?.fee_percent?.description ?? '';
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.station_set_market_fee?.schemaExtensions).toBeUndefined();
    expect(config?.schema?.fee_percent?.description).toBe(generated);
    expect(generated).toContain('0 = default 1%');
    const description = config?.description ?? '';
    expect(description).toContain('outside buyers pay on top of the price');
    expect(description).toContain('fee_percent is 0-10');
    expect(description).toContain('0 restores the default 1%');
    expect(description).toContain('manage bases');
    expect(description).toContain('Outposts do not support it');
    expect(description).toContain('Pirate strongholds are not this command');
    expect(description).toContain('does not check permission, docking, or outpost');
    expect(description).not.toContain('listing fee');
    const help = captureHelp('station set_market_fee');
    expect(help).toContain('outside buyers pay on top of the price');
    expect(help).toContain(generated);
  });

  test('estimate_purchase help keeps sales_tax as the station market fee at player stations', () => {
    const description = COMMANDS.market_estimate_purchase?.description ?? '';
    expect(description).toContain('sales_tax and sales_tax_rate_bps');
    expect(description).toContain('those values are the station market fee');
    expect(description).toContain('does not rename the label');
    expect(description).toContain('does not add a market-fee line');
    const help = captureHelp('market estimate_purchase');
    expect(help).toContain('sales_tax_rate_bps');
    expect(help).toContain('station market fee');
  });

  test('station set_contraband and reset_contraband replace generated facility names', () => {
    function capturePlainExplanation(command: string): string {
      const stdout: string[] = [];
      expect(
        showCommandExplanation(
          command,
          {
            out(message = '') {
              stdout.push(message);
            },
            err() {},
          },
          BUNDLED_COMMAND_REGISTRY,
          { plain: true },
        ),
      ).toBe(true);
      return stdout.join('\n');
    }

    function capturePlainGroup(topic: string): string {
      const stdout: string[] = [];
      expect(
        showCommandGroup(
          topic,
          {
            out(message = '') {
              stdout.push(message);
            },
            err() {},
          },
          BUNDLED_COMMAND_REGISTRY,
          { plain: true },
        ),
      ).toBe(true);
      return stdout.join('\n');
    }

    const generatedSummary =
      "Administer one of your faction's stations or outposts: rename, access control, and build policy";
    const setAction = BUNDLED_COMMAND_REGISTRY.commandGroups.station?.actions.set_contraband;
    const resetAction = BUNDLED_COMMAND_REGISTRY.commandGroups.station?.actions.reset_contraband;
    const setConfig = setAction?.config;
    const resetConfig = resetAction?.config;
    expect(setAction?.command).toBe('station_set_contraband');
    expect(setAction?.displayName).toBe('station set_contraband');
    expect(setConfig?.category).toBe('Station management');
    expect(setConfig?.arrayFields).toEqual(['contraband_items']);
    expect(setConfig?.discoverWith).toEqual(['station_info']);
    expect(setConfig?.seeAlso).toEqual(['station_info', 'station_reset_contraband', 'catalog']);
    expect(setConfig?.usage).toContain('contraband_items');
    expect(setConfig?.args).toEqual(['contraband_items']);
    expect(setConfig?.required).toEqual(['contraband_items']);
    expect(setConfig?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'set_contraband',
      method: 'POST',
    });
    expect(setConfig?.stateSections).toEqual(['player', 'location']);
    expect(setConfig?.schema?.contraband_items?.type).toBe('array');
    expect(setConfig?.schema?.contraband_items?.description).toBe(
      'Replacement item ids for this station or mobile base market contraband list. One id, comma-separated ids, or []. [] allows all items.',
    );
    expect(setConfig?.description).not.toBe(generatedSummary);
    expect(setConfig?.description).not.toContain('outpost');
    expect(setConfig?.description).not.toContain('action=');

    const setPhrases = [
      'ManageBases',
      'contraband_items',
      '[]',
      'allows all items',
      'station reset_contraband',
      'default rules',
      'Smuggling',
      'Empire customs',
      'mobile base',
      'new and modified',
      'Existing orders stay active',
      'station info',
      'contraband_mode',
    ];
    const setHelp = captureHelp('station set_contraband');
    for (const text of [setConfig?.description, setHelp]) {
      for (const phrase of setPhrases) expect(text).toContain(phrase);
    }
    expect(setHelp).toContain('ore_iron,ore_copper');
    expect(setHelp).toContain("station set_contraband '[]'");
    expect(setHelp).toContain('contraband_items":[]');
    expect(setHelp).not.toContain('Server help');
    expect(setHelp).not.toContain('POST /api/v2/spacemolt_facility/set_contraband');
    expect(setHelp).not.toContain('outpost');
    expect(setHelp).not.toContain('action=');

    const setExplanation = capturePlainExplanation('station set_contraband');
    expect(setExplanation).toContain(
      'Category: Station management\nAPI route: POST /api/v2/spacemolt_facility/set_contraband',
    );

    expect(resetConfig?.arrayFields).toBeUndefined();
    expect(resetConfig?.args).toEqual([]);
    expect(resetConfig?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'reset_contraband',
      method: 'POST',
    });
    expect(resetConfig?.description).not.toBe(generatedSummary);
    expect(resetConfig?.description).not.toContain('outpost');
    expect(resetConfig?.description).not.toContain('action=');
    expect(resetConfig?.description).toContain('station set_contraband');
    expect(resetConfig?.description).toContain('[]');

    const resetHelp = captureHelp('station reset_contraband');
    expect(resetHelp).not.toContain('Arguments:');
    expect(resetHelp).toContain('station set_contraband');
    expect(resetHelp).toContain('[]');
    const resetUsageLine = resetHelp.split('\n').find((line) => line.includes('spacemolt station reset_contraband'));
    expect(resetUsageLine).toBe('  spacemolt station reset_contraband');
    expect(resetUsageLine).not.toContain('<');
    expect(resetHelp).not.toContain('Server help');
    expect(resetHelp).not.toContain('POST /api/v2/spacemolt_facility/reset_contraband');

    const resetExplanation = capturePlainExplanation('station reset_contraband');
    expect(resetExplanation).toContain('Category: Station management');
    expect(resetExplanation).toContain('API route: POST /api/v2/spacemolt_facility/reset_contraband');
    expect(resetExplanation).toContain(
      'Category: Station management\nAPI route: POST /api/v2/spacemolt_facility/reset_contraband',
    );

    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.set_contraband).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.reset_contraband).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_set_contraband).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.facility_set_contraband).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.station_set_contraband).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.station_set_contraband).toBeUndefined();
    expect(COMMANDS.station_set_contraband).toBeDefined();
    expect(COMMANDS.station_reset_contraband).toBeDefined();

    const stationGroup = capturePlainGroup('station');
    expect(stationGroup).toContain('station set_contraband');
    expect(stationGroup).toContain('station reset_contraband');
    expect(stationGroup).not.toContain('facility_set_contraband');
    const facilityGroup = capturePlainGroup('facility');
    expect(facilityGroup).not.toContain('contraband');

    expect(COMMANDS.station_info?.seeAlso).toEqual(
      expect.arrayContaining(['station_set_contraband', 'station_reset_contraband']),
    );
  });

  test('facility upgrade and faction facility_upgrade expose package_ids arrays', () => {
    const personal = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.upgrade?.config;
    const faction = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.facility_upgrade?.config;
    expect(personal?.arrayFields).toEqual(['package_ids']);
    expect(faction?.arrayFields).toEqual(['package_ids']);
    expect(personal?.usage).toContain('package_ids');
    expect(faction?.usage).toContain('package_ids');
  });

  test('facility upgrade and faction facility_upgrade say a damaged facility needs repair first', () => {
    const personal = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.upgrade?.config;
    const faction = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.facility_upgrade?.config;
    const personalHelp = captureHelp('facility upgrade');
    const factionHelp = captureHelp('faction facility_upgrade');
    for (const text of [personal?.description, faction?.description, personalHelp, factionHelp]) {
      expect(text).toContain('A damaged facility needs a repair before an upgrade.');
      expect(text).toContain('The client does not check damaged and does not refuse the call.');
      expect(text).toContain('The server message prints as sent.');
      expect(text).toContain('Gameserver 0.823.3.');
      expect(text).not.toContain('`');
      expect(text).not.toMatch(/error code/i);
      expect(text).not.toContain('facility_damaged');
      expect(text).not.toContain('must_repair');
    }
    expect(personal?.description).toContain('Upgrade a facility you own.');
    expect(faction?.description).toContain('Upgrade a faction facility.');
    expect(faction?.description).toContain('Storage Extension bucket');
  });

  test('facility dismantle help documents per-tier packages and cargo_container cost', () => {
    for (const [group, action] of [
      ['facility', 'dismantle'],
      ['faction', 'dismantle'],
    ] as const) {
      const config = BUNDLED_COMMAND_REGISTRY.commandGroups[group]?.actions[action]?.config;
      expect(config?.description).toContain('one package per upgrade tier');
      expect(config?.description).toContain('cargo_container');
      expect(config?.description).toContain('dismantle_outpost');
      expect(config?.description).toContain('fuel bunkers cannot be dismantled alone');
      expect(config?.description).toContain('without repairing');
      expect(config?.description).toContain('cancels');
      expect(config?.description).toContain('still dismantling');
      expect(config?.seeAlso).toContain('dismantle_outpost');
      const help = captureHelp(`${group} ${action}`);
      expect(help).toContain('cargo_container');
      expect(help).toContain('package');
      expect(help).toContain('dismantle_outpost');
      expect(help).toContain('without repairing');
      expect(help).toContain('cancels');
      expect(help).toContain('still dismantling');
      if (group === 'facility') {
        expect(config?.description).toContain('other personal facilities');
        expect(help).toContain('other personal facilities');
        expect(config?.description).not.toContain('wild population');
        expect(config?.description).not.toContain('ranch');
        expect(help).not.toContain('wild population');
        expect(help).not.toContain('ranch');
      } else {
        expect(config?.description).toContain('Faction Storage');
        expect(help).toContain('Faction Storage');
        expect(config?.description).toContain('wild population');
        expect(config?.description).toContain('Dismantling a ranch releases its herd');
        expect(help).toContain('wild population');
        expect(config?.description).not.toContain('ordinary packages');
        expect(config?.description).not.toContain('manage_facilities');
      }
    }
  });

  test('dismantle_outpost is curated top-level with empty payload and bunker preconditions', () => {
    const config = COMMANDS.dismantle_outpost;
    expect(config).toBeDefined();
    expect(config?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'dismantle_outpost',
      method: 'POST',
    });
    expect(config?.args).toEqual([]);
    expect(config?.description).toContain('ManageBases');
    expect(
      config?.description?.startsWith(
        "You must be docked at one of your faction's outposts, gate ends, or founded stations, or undocked at your faction's claim beacon.",
      ),
    ).toBe(true);
    expect(config?.description).toContain(
      'A claim beacon returns to cargo as one intact claim_beacon, even if the deployed beacon is damaged.',
    );
    expect(config?.description).toContain('no_cargo_space');
    expect(config?.description).toContain('beacon_in_battle');
    expect(config?.description).toContain(
      'While you are undocked at your beacon, the command takes the beacon and never docks you.',
    );
    expect(config?.description).toContain(
      'If a beacon and a station or outpost share the point of interest, undocked takes the beacon. Dock first to dismantle the station or outpost.',
    );
    expect(config?.description).toContain(
      'The client does not check permission, cargo, or battle, and it does not refuse the call.',
    );
    expect(config?.description?.indexOf("undocked at your faction's claim beacon")).toBeLessThan(
      config?.description?.indexOf('Dismantle the faction outpost you are docked at') ?? -1,
    );
    expect(config?.description).not.toContain('150');
    expect(config?.description).not.toContain('wreck_id');
    expect(config?.description).not.toContain('hull');
    expect(config?.description).toContain('Outpost Kit');
    expect(config?.description).toContain('fuel bunkers cannot be dismantled alone');
    expect(config?.description).toContain('The server refuses while the outpost has a ranch');
    expect(config?.description).toContain('while any of its facilities is still dismantling');
    expect(config?.description).toContain('faction dismantle');
    expect(config?.description).toContain('wait until its packages finish');
    expect(config?.description).toContain('then run dismantle_outpost');
    expect(config?.description).toContain('which this command still requires to be empty');
    expect(config?.description).not.toContain('faction_dismantle');
    expect(config?.description).not.toContain('`');
    expect(config?.example).toBe('spacemolt dismantle_outpost');
    expect(config?.seeAlso).toEqual(
      expect.arrayContaining(['build_outpost', 'facility_dismantle', 'faction_dismantle', 'storage_view']),
    );
    expect(config?.discoverWith).toEqual(expect.arrayContaining(['build_outpost', 'storage_view', 'storage_withdraw']));
    // Must not blank the usage line via usage: ''
    expect(config?.usage === undefined || config.usage.length > 0).toBe(true);
    // Generated facility_dismantle_outpost is route-claimed away (check bundled registry, not
    // curated COMMANDS — generated fallbacks never appear on COMMANDS alone).
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_dismantle_outpost).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.facility_dismantle_outpost).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.dismantle_outpost).toBeUndefined();

    const help = captureHelp('dismantle_outpost');
    expect(help).toContain('ManageBases');
    expect(help).toContain("undocked at your faction's claim beacon");
    expect(help).toContain('one intact claim_beacon');
    expect(help).toContain('no_cargo_space');
    expect(help).toContain('beacon_in_battle');
    expect(help).toContain('never docks you');
    expect(help).toContain('Dock first to dismantle the station or outpost');
    expect(help).toContain('does not check permission, cargo, or battle');
    expect(help).toContain('does not refuse the call');
    expect(help).not.toContain('150');
    expect(help).not.toContain('wreck_id');
    expect(help).toContain('Outpost Kit');
    expect(help).toContain('fuel bunkers');
    expect(help).toContain('The server refuses while the outpost has a ranch');
    expect(help).not.toContain('faction_dismantle');
    expect(config?.description).toContain('Founding fee is not refunded');
    expect(config?.description).toContain('You are undocked afterward.');
    expect(config?.description).toContain('The ship stays at the point of interest the base was deployed beside.');
    expect(config?.description).toContain('The same is true when an outpost or station is torn down.');
    expect(config?.description).toContain(
      'The client does not write the location and does not send a follow-up travel.',
    );
    expect(config?.description).toContain('The server message prints as sent.');
    expect(config?.description).toContain('A station founded with found_station');
    expect(config?.description).toContain('Station Core returns to cargo');
    expect(config?.description).toContain('the founding fee is not refunded');
    expect(config?.description).toContain('do not block that removal');
    expect(config?.description).toContain('nearest empire station');
    expect(config?.description).toContain('buy-order credits return to their wallets');
    expect(config?.description).toContain(
      "When an outpost or gate end is dismantled, destroyed, or removed, players' stored goods and open orders move to the nearest empire station.",
    );
    expect(config?.description).toContain('The client does not move the goods.');
    expect(config?.description).not.toContain('bunker fuel is lost');
    expect(config?.description).not.toContain('home garage');
    expect(config?.description).toContain('personnel reserve does not block removal');
    expect(config?.description).toContain('crew and marines are lost');
    expect(config?.description).toContain('station_not_empty names whatever else is left');
    expect(config?.description).toContain('frees the station slot');
    expect(config?.description).toContain('does not check ManageBases');
    expect(config?.description).toContain('does not move visitor goods');
    expect(config?.description).toContain('does not write the undock location');
    expect(config?.description).not.toContain('invalid_location');
    expect(help).toContain('The ship stays at the point of interest the base was deployed beside.');
    expect(help).toContain('The same is true when an outpost or station is torn down.');
    expect(help).toContain('does not write the location');
    expect(help).toContain('does not send a follow-up travel');
    expect(help).toContain('Station Core returns to cargo');
    expect(help).toContain('station_not_empty names whatever else is left');
    expect(help).toContain('personnel reserve does not block removal');
    expect(help).toContain('does not check ManageBases');
    expect(help).toContain('does not move visitor goods');
    expect(help).toContain('does not write the undock location');
    expect(help).toContain(
      "When an outpost or gate end is dismantled, destroyed, or removed, players' stored goods and open orders move to the nearest empire station.",
    );
    expect(help).toContain('The client does not move the goods.');
    expect(help).not.toContain('home garage');
    expect(help).not.toContain('invalid_location');
    const gatePath = (config?.description ?? '').split('At a jump gate end')[1] ?? '';
    expect(gatePath).toContain('both ends come down and the lane closes');
    expect(gatePath).toContain('no Outpost Kit comes back');
    expect(gatePath).toContain('lane_anchor');
    expect(gatePath).toContain('founding fees and construction materials are not refunded');
    expect(gatePath).toContain("both ends' faction storage must be empty");
    expect(gatePath).not.toContain('ranch');
    expect(help).toContain('At a jump gate end');
    expect(help).toContain('both ends come down and the lane closes');
    expect(help).toContain('lane_anchor');

    expect(COMMANDS.build_outpost?.seeAlso).toContain('dismantle_outpost');
  });

  test('get_base_cost and build_outpost help name the outpost founding fee', () => {
    const preview = COMMANDS.get_base_cost;
    const deploy = COMMANDS.build_outpost;
    for (const config of [preview, deploy]) {
      expect(config?.description).toContain('outpost_founding_fee is the outpost fee');
      expect(config?.description).toContain('It is not founding_fee');
      expect(config?.description).toContain('founding_fee remains the station fee');
      expect(config?.description).toContain('on top of the Outpost Kit');
      expect(config?.description).toContain('faction treasury first, then the wallet');
      expect(config?.description).toContain('dismantle does not refund it');
      expect(config?.description).not.toContain('outpost_kit');
    }
    expect(preview?.description).toContain('eligible_here is the station check');
    expect(preview?.description).toContain('outpost_site_eligible is the outpost site check');
    expect(preview?.description).toContain('the construction-permit check passes');
    expect(preview?.description).toContain('It excludes the Outpost Kit and the fee');
    expect(preview?.description).toContain('not permission to found a station');
    expect(preview?.description).toContain('reason is the eligible_here text');
    expect(preview?.description).toContain('prints both booleans as yes or no');
    expect(preview?.description).toContain('prints reason when it is a non-blank string');
    expect(preview?.description).toContain('does not refuse build_base or build_outpost');
    expect(preview?.description).not.toContain('The other fields of this response cover stations only');
    expect(preview?.description).not.toContain('construction_permit_required');
    expect(preview?.description).not.toContain('construction_control_unavailable');
    expect(deploy?.description).not.toContain('eligible_here is the station check');
    expect(deploy?.usage).toBe('<name>');
    expect(getArgNames(deploy ?? {})).toEqual(['name']);
    expect(getArgNames(preview ?? {})).toEqual([]);
    expect(deploy?.schema?.outpost_founding_fee).toBeUndefined();
    expect(deploy?.schema?.founding_fee).toBeUndefined();

    const previewHelp = captureHelp('get_base_cost');
    const deployHelp = captureHelp('build_outpost');
    expect(previewHelp).toContain('outpost_founding_fee is the outpost fee');
    expect(previewHelp).toContain('It is not founding_fee');
    expect(previewHelp).toContain('dismantle does not refund it');
    expect(previewHelp).toContain('eligible_here is the station check');
    expect(previewHelp).toContain('outpost_site_eligible is the outpost site check');
    expect(previewHelp).toContain('the construction-permit check passes');
    expect(previewHelp).toContain('It excludes the Outpost Kit and the fee');
    expect(previewHelp).toContain('not permission to found a station');
    expect(previewHelp).not.toContain('The other fields of this response cover stations only');
    expect(previewHelp).not.toContain('construction_permit_required');
    expect(previewHelp).not.toContain('construction_control_unavailable');
    expect(deployHelp).toContain('outpost_founding_fee is the outpost fee');
    expect(deployHelp).toContain('It is not founding_fee');
    expect(deployHelp).toContain('dismantle does not refund it');
    expect(deploy?.description).toContain(
      'If another claimant shows construction_restricted, your faction needs its construction_permit for this system.',
    );
    expect(deploy?.description).toContain('does not check the claim and does not refuse the call');
    expect(deployHelp).toContain(
      'If another claimant shows construction_restricted, your faction needs its construction_permit for this system.',
    );
    expect(deployHelp).toContain('does not check the claim and does not refuse the call');
    expect(deploy?.description).toContain('An outpost ships with faction storage and a faction fuel bunker');
    expect(deploy?.description).toContain('outpost_ranch_only');
    expect(deploy?.description).toContain('takes no freight, sells no insurance');
    expect(deploy?.description).toContain('has no hangar for switch_ship');
    expect(deploy?.description).toContain('cannot be a home base');
    expect(deploy?.description).toContain('moves to the empire capital');
    expect(deploy?.description).toContain(
      'does not check the base type, does not pick the capital, and does not refuse the call',
    );
    expect(preview?.description).not.toContain('outpost_ranch_only');
    expect(preview?.description).not.toContain('has no hangar for switch_ship');
    expect(deployHelp).toContain('outpost_ranch_only');
    expect(deployHelp).toContain('has no hangar for switch_ship');
    expect(deployHelp).toContain('moves to the empire capital');
    expect(deployHelp).not.toContain('`');
    expect(deployHelp).not.toContain('outpost_founding_fee=');
    expect(deployHelp).not.toContain('founding_fee=');
  });

  test('jump gate commands are curated and do not check distance, fee, or toll bounds', () => {
    const found = COMMANDS.found_gate_site;
    expect(found?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'found_gate_site',
      method: 'POST',
    });
    expect(found?.usage).toBe('<name> <far_system>');
    expect(getArgNames(found ?? {})).toEqual(['name', 'far_system']);
    expect(found?.schema?.name).toBeDefined();
    expect(found?.schema?.far_system).toBeDefined();
    expect(found?.schema?.distance).toBeUndefined();
    expect(found?.schema?.fee).toBeUndefined();
    expect(found?.description).toContain('current point of interest in lawless space');
    expect(found?.description).toContain('ManageBases');
    expect(found?.description).toContain('1235 GU');
    expect(found?.description).toContain('2,500,000 credits per end');
    expect(found?.description).toContain('faction treasury first, then the wallet');
    expect(found?.description).toContain('one unfinished pair');
    expect(found?.description).toContain('members-only faction base');
    expect(found?.description).toContain('eight-outpost cap');
    expect(found?.description).toContain('gate method');
    expect(found?.description).toContain('Both ends must be lawless');
    expect(found?.description).toContain('far_system must be charted');
    expect(found?.description).toContain('dismantle_outpost at either end');
    expect(found?.description).toContain('both ends come down');
    expect(found?.description).toContain('lane_anchor');
    expect(found?.description).toContain(
      'If another claimant shows construction_restricted, your faction needs its construction_permit for this system.',
    );
    expect(found?.description).toContain('does not check the claim and does not refuse the call');
    expect(found?.description).toContain('A jump gate end has no fuel bunker and does not refuel');
    expect(found?.description).toContain('does not special-case a gate and does not invent a fuel capacity');
    expect(found?.description).toContain(
      "Each of your faction's jump gate ends holds a territory claim, like an outpost.",
    );
    expect(found?.description).toContain('adds 10 points of claim strength');
    expect(found?.description).toContain('Wrecked ends do not count');
    expect(found?.description).toContain('open or closed, from the day you found it');
    expect(found?.description).toContain(
      'If your faction already proclaimed a claim over a system where it owns a gate end, that claim and its laws are active.',
    );
    expect(found?.description).toContain('lower the control of rival claims in the same system');
    expect(found?.description).toContain(
      'does not add the 10 points, does not proclaim a claim, does not invent a claim id, and does not refuse the call',
    );
    expect(found?.description).toContain('Gameserver 0.839.0.');
    expect(found?.description).toContain(
      'The power setting on the first end is the power setting of the second end when you found it.',
    );
    expect(found?.description).toContain(
      'does not copy power, does not send power on found_gate_site, and does not refuse the call',
    );
    expect(found?.description).toContain('Gameserver 0.852.1.');
    expect(found?.description).toContain("The second end takes the first end's pilot bans.");
    expect(found?.description).toContain(
      'does not copy the list, does not merge the two ends, and does not refuse the call',
    );
    expect(found?.description).toContain('The server message prints as sent');
    expect(found?.description).toContain('Gameserver 0.853.3.');
    expect(found?.description).not.toContain('banned_factions');
    expect(found?.schema?.power).toBeUndefined();
    expect(found?.description).toContain(GATE_END_WRECK_UNTIL_REPAIR_HELP);
    expect(found?.description?.indexOf('dismantle_outpost at either end')).toBeLessThan(
      found?.description?.indexOf(GATE_END_WRECK_UNTIL_REPAIR_HELP) ?? -1,
    );
    expect(found?.description).not.toContain('bunker fuel is lost');
    expect(found?.description).not.toContain('home garage');
    expect(found?.description).not.toMatch(/outpost or gate end/);
    expect(found?.description).not.toContain('existing gate');
    expect(found?.description).not.toContain('members-only faction outpost');
    expect(found?.description).not.toContain('cannot be dismantled');
    expect(found?.description).not.toContain('five-station');
    expect(found?.description).not.toContain('`');
    const foundHelp = captureHelp('found_gate_site');
    expect(foundHelp).toContain('<name> <far_system>');
    expect(foundHelp).toContain('1235 GU');
    expect(foundHelp).toContain('members-only faction base');
    expect(foundHelp).toContain('eight-outpost cap');
    expect(foundHelp).toContain('dismantle_outpost at either end');
    expect(foundHelp).toContain('lane_anchor');
    expect(foundHelp).toContain(
      'If another claimant shows construction_restricted, your faction needs its construction_permit for this system.',
    );
    expect(foundHelp).toContain('does not check the claim and does not refuse the call');
    expect(foundHelp).toContain('A jump gate end has no fuel bunker and does not refuel');
    expect(foundHelp).toContain('does not special-case a gate and does not invent a fuel capacity');
    expect(foundHelp).toContain("Each of your faction's jump gate ends holds a territory claim, like an outpost.");
    expect(foundHelp).toContain('adds 10 points of claim strength');
    expect(foundHelp).toContain('Wrecked ends do not count');
    expect(foundHelp).toContain(
      'does not add the 10 points, does not proclaim a claim, does not invent a claim id, and does not refuse the call',
    );
    expect(foundHelp).toContain(
      'The power setting on the first end is the power setting of the second end when you found it.',
    );
    expect(foundHelp).toContain(
      'does not copy power, does not send power on found_gate_site, and does not refuse the call',
    );
    expect(foundHelp).toContain('Gameserver 0.852.1.');
    expect(foundHelp).toContain("The second end takes the first end's pilot bans.");
    expect(foundHelp).toContain('does not copy the list, does not merge the two ends, and does not refuse the call');
    expect(foundHelp).toContain('The server message prints as sent');
    expect(foundHelp).toContain('Gameserver 0.853.3.');
    expect(foundHelp).not.toContain('banned_factions');
    expect(foundHelp).toContain(GATE_END_WRECK_UNTIL_REPAIR_HELP);
    expect(foundHelp).not.toContain('bunker fuel is lost');
    expect(foundHelp).not.toContain('home garage');
    expect(foundHelp).not.toContain('existing gate');
    expect(foundHelp).toContain('facility set_gate_access');
    expect(foundHelp).toContain('facility set_gate_power');
    expect(foundHelp).toContain('facility set_toll');
    expect(foundHelp).not.toContain('cannot be dismantled');
    expect(foundHelp).not.toContain('five-station');
    expect(foundHelp).not.toContain('`');

    const access = COMMANDS.facility_set_gate_access;
    expect(access?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'set_gate_access',
      method: 'POST',
    });
    expect(getArgNames(access ?? {})).toEqual(['access']);
    expect(access?.schema?.access?.enum).toEqual(['public', 'faction']);
    expect(access?.schema?.station_id).toBeUndefined();
    expect(access?.description).toContain('public or faction');
    expect(access?.description).toContain('public lets any pilot cross, paying the toll');
    expect(access?.description).toContain('Open one to another faction with a treaty clause');
    expect(access?.description).toContain('The server message prints as sent');
    expect(access?.description).toContain('no station id argument');
    expect(access?.description).not.toContain('allies');
    expect(access?.description).not.toContain('gate_access treaty');
    expect(access?.schema?.access?.description).toContain('public or faction');
    expect(access?.schema?.access?.description).toContain('Open one to another faction with a treaty clause.');
    expect(access?.description).not.toContain('`');
    const accessHelp = captureHelp('facility set_gate_access');
    expect(accessHelp).toContain('access (public|faction)');
    expect(accessHelp).toContain('Open one to another faction with a treaty clause');
    expect(accessHelp).not.toContain('allies');
    expect(accessHelp).not.toContain('station_id');

    const toll = COMMANDS.facility_set_toll;
    expect(toll?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'set_toll',
      method: 'POST',
    });
    expect(getArgNames(toll ?? {})).toEqual(['price']);
    expect(toll?.schema?.price?.minimum).toBeUndefined();
    expect(toll?.schema?.price?.maximum).toBeUndefined();
    expect(toll?.schema?.station_id).toBeUndefined();
    expect(toll?.description).toContain('0 is free');
    expect(toll?.description).toContain('1000000 is the maximum');
    expect(toll?.description).toContain('no station id argument');
    expect(toll?.description).not.toContain('`');
    const tollHelp = captureHelp('facility set_toll');
    expect(tollHelp).toContain('0 is free');
    expect(tollHelp).toContain('1000000 is the maximum');
    expect(tollHelp).not.toContain('station_id');

    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_found_gate_site).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.facility_found_gate_site).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_set_gate_access).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.facility_set_gate_access).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_set_toll).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.facility_set_toll).toBeUndefined();

    expect(COMMANDS.station_info?.description).toContain('Jump gate block');
    expect(COMMANDS.station_info?.description).toContain('Power prints when gate.power is on, off, or auto');
    expect(COMMANDS.station_info?.description).toContain(
      'An omitted power prints nothing and is not inferred from online',
    );
    expect(COMMANDS.station_info?.description).toContain('faction only');
    expect(COMMANDS.station_info?.description).not.toContain('allies only');
    expect(COMMANDS.station_info?.description).toContain('Allies only is not printed');
    expect(COMMANDS.station_info?.description).toContain('Allowed factions is not printed');
    expect(COMMANDS.station_info?.description).toContain('including false');
    expect(COMMANDS.station_info?.description).toContain('not treated as no');
    expect(COMMANDS.station_info?.description).toContain('Upkeep short');
    expect(COMMANDS.station_info?.description).toContain('in key order');
    expect(COMMANDS.station_info?.description).toContain('Upkeep bucket');
    expect(COMMANDS.station_info?.description).toContain('An omitted line means faction main storage');
    expect(COMMANDS.get_base?.description).not.toContain('Upkeep short');
    expect(COMMANDS.get_base?.description).not.toContain('Upkeep bucket');
    expect(COMMANDS.get_base?.description).toContain('one Jump gate line');
    expect(COMMANDS.get_base?.description).toContain('top-level gate field');
    expect(COMMANDS.get_base?.description).toContain('A gate nested on base prints nothing');
    expect(COMMANDS.get_base?.description).toContain('power as on, off, or auto');
    expect(COMMANDS.get_base?.description).toContain('An omitted power prints nothing and is not inferred from online');
    expect(COMMANDS.get_base?.description).toContain('An outpost without gate is not a gate');
    expect(COMMANDS.get_base?.description).not.toContain('allies only');
    expect(COMMANDS.found_gate_site?.description).not.toContain('allies only');
    expect(COMMANDS.station_info?.description).toContain(
      'Closed reason prints when closed_reason is a non-blank string',
    );
    expect(COMMANDS.station_info?.description).toContain('including surrounding spaces');
    expect(COMMANDS.station_info?.description).toContain('is not an open gate');
    expect(COMMANDS.station_info?.description).toContain('Partner upkeep cycles covered');
    expect(COMMANDS.station_info?.description).toContain('do not copy local upkeep');
    expect(COMMANDS.get_base?.description).toContain('Closed reason prints when closed_reason is a non-blank string');
    expect(COMMANDS.get_base?.description).toContain('Partner upkeep cycles covered');
    expect(COMMANDS.get_base?.description).toContain(
      'Construction, entangler due, and local upkeep stay on station info',
    );
    expect(COMMANDS.get_base?.description).not.toContain('Upkeep short');
    expect(COMMANDS.station_info?.description).toContain('Banned factions prints when banned_factions is an object');
    expect(COMMANDS.station_info?.description).toContain('including a name that is only spaces');
    expect(COMMANDS.station_info?.description).toContain('does not read treaties to build the list');
    expect(COMMANDS.get_base?.description).toContain('Banned factions prints when banned_factions is an object');
    expect(COMMANDS.get_base?.description).toContain('including a name that is only spaces');
    expect(COMMANDS.inspect?.description).not.toContain('Closed reason');
    expect(COMMANDS.inspect?.description).not.toContain('Partner upkeep');
    expect(COMMANDS.inspect?.description).not.toContain('Banned factions');
  });

  test('facility set_rent help replaces the shared station summary and price sentence', () => {
    const sharedSummary =
      "Administer one of your faction's stations or outposts: rename, access control, and build policy";
    const generated = GENERATED_API_ROUTES['POST /api/v2/spacemolt_facility/set_rent'];
    const config = COMMANDS.facility_set_rent;
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.set_rent;
    expect(generated?.summary).toBe(sharedSummary);
    expect(generated?.required).toEqual(['level']);
    expect(generated?.schema?.price?.description).toContain('set_refuel_price');
    expect(action?.command).toBe('facility_set_rent');
    expect(action?.displayName).toBe('facility set_rent');
    expect(config?.route).toEqual({ tool: 'spacemolt_facility', action: 'set_rent', method: 'POST' });
    expect(config?.usage).toBe('<level> [price]');
    expect(config?.required).toEqual(['level']);
    expect(config?.args).toEqual(['level', 'price']);
    expect(config?.schema?.level?.type).toBe('integer');
    expect(config?.schema?.price?.type).toBe('integer');
    expect(config?.schema?.level?.maximum).toBeUndefined();
    expect(config?.schema?.price?.maximum).toBeUndefined();
    expect(config?.schema?.price?.minimum).toBeUndefined();
    expect(config?.description).not.toContain(sharedSummary);
    expect(config?.description).toContain('level is 1-4');
    expect(config?.description).toContain('higher levels use the level-4 rate');
    expect(config?.description).toContain('max 50000');
    expect(config?.description).toContain('0 restores the default');
    expect(config?.description).toContain('A rise reaches tenants over a few days');
    expect(config?.description).toContain('A cut applies at once');
    expect(config?.description).toContain('manage_bases');
    expect(config?.description).toContain('Outposts do not support it');
    expect(config?.description).toContain('Only level is required');
    expect(config?.description).toContain('does not check permission, docking, station type, or the 50000 cap');
    expect(config?.description).toContain('does not refuse the call');
    expect(config?.schema?.level?.description).toBe('Facility level 1-4. Higher levels use the level-4 rate.');
    expect(config?.schema?.price?.description).toContain('Credits per tenant facility per day');
    expect(config?.schema?.price?.description).toContain('Maximum 50000');
    expect(config?.schema?.price?.description).toContain('0 restores the default');
    expect(config?.schema?.price?.description).not.toContain('set_refuel_price');
    expect(config?.schema?.price?.description).not.toContain('set_toll');
    const help = captureHelp('facility set_rent');
    expect(help).toContain('<level> [price]');
    expect(help).toContain('higher levels use the level-4 rate');
    expect(help).toContain('Credits per tenant facility per day');
    expect(help).not.toContain(sharedSummary);
    expect(help).not.toContain('set_refuel_price');
    expect(COMMANDS.station_info?.description).toContain('rent_per_day_by_level prints one Level rent line');
    expect(COMMANDS.station_info?.description).toContain('does not fill a default credit amount');
    expect(COMMANDS.get_base?.description).toContain('life_support_rent_per_day');
    expect(COMMANDS.get_base?.description).toContain('does not multiply draw by the rate');
    expect(COMMANDS.get_poi?.description).toContain('same Life support rent, Power rent, and Level rent lines');
    expect(COMMANDS.inspect?.description).toContain('same Life support rent, Power rent, and Level rent lines');
  });

  test('facility set_gate_power help replaces the shared station summary', () => {
    const sharedSummary =
      "Administer one of your faction's stations or outposts: rename, access control, and build policy";
    const generated = GENERATED_API_ROUTES['POST /api/v2/spacemolt_facility/set_gate_power'];
    const config = COMMANDS.facility_set_gate_power;
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.set_gate_power;
    expect(generated?.summary).toBe(sharedSummary);
    expect(generated?.required).toEqual(['power']);
    expect(generated?.schema?.power?.enum).toEqual(['on', 'off', 'auto']);
    expect(action?.command).toBe('facility_set_gate_power');
    expect(action?.displayName).toBe('facility set_gate_power');
    expect(action?.config.category).toBe('Station management');
    expect(config?.route).toEqual({ tool: 'spacemolt_facility', action: 'set_gate_power', method: 'POST' });
    expect(config?.usage).toBe('<on|off|auto>');
    expect(config?.required).toEqual(['power']);
    expect(config?.args).toEqual(['power']);
    expect(config?.schema?.power?.enum).toEqual(['on', 'off', 'auto']);
    expect(config?.schema?.station_id).toBeUndefined();
    expect(config?.description).not.toContain(sharedSummary);
    expect(config?.description).toContain('power is required and is on, off, or auto');
    expect(config?.description).toContain('on opens the gate on the next facility cycle both ends can pay upkeep');
    expect(config?.description).toContain('off closes it at once and stops its upkeep');
    expect(config?.description).toContain('auto is on, but the lane closes while either end is in a battle');
    expect(config?.description).toContain('It applies to both ends');
    expect(config?.description).toContain('manage_bases');
    expect(config?.description).toContain('docking at a gate end');
    expect(config?.description).toContain('does not check permission or docking');
    expect(config?.description).toContain('does not refuse the call');
    expect(config?.description).toContain('The server message prints as sent');
    expect(config?.description).toContain('no station id argument');
    expect(config?.description).toContain(
      'The power setting on the first end is the power setting of the second end when you found it.',
    );
    expect(config?.description).toContain(
      'does not copy power, does not send power on found_gate_site, and does not refuse the call',
    );
    expect(config?.description).toContain('Gameserver 0.852.1.');
    expect(config?.description).not.toContain('`');
    expect(Object.keys(config?.schema ?? {})).toEqual(['power']);
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_set_gate_power).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.facility_set_gate_power).toBeUndefined();
    const help = captureHelp('facility set_gate_power');
    expect(help).toContain('<on|off|auto>');
    expect(help).toContain('power (on|off|auto)');
    expect(help).toContain('does not check permission or docking');
    expect(help).toContain('The server message prints as sent');
    expect(help).toContain(
      'The power setting on the first end is the power setting of the second end when you found it.',
    );
    expect(help).toContain('does not copy power, does not send power on found_gate_site, and does not refuse the call');
    expect(help).not.toContain(sharedSummary);
    expect(help).not.toContain('station_id');
    expect(help).not.toContain('`');
    const full = captureFullHelp();
    expect(full).toContain('facility set_gate_power <on|off|auto>');
    const generatedIndex = full.indexOf('Generated API Commands');
    const generatedSection = generatedIndex === -1 ? '' : full.slice(generatedIndex);
    expect(generatedSection).not.toContain('facility set_gate_power');
  });

  test('station set_upkeep_bucket claims the facility route and stays a named field', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.station?.actions.set_upkeep_bucket;
    const config = action?.config;
    const generated = GENERATED_API_ROUTES['POST /api/v2/spacemolt_facility/set_upkeep_bucket'];
    expect(action?.command).toBe('station_set_upkeep_bucket');
    expect(action?.displayName).toBe('station set_upkeep_bucket');
    expect(config?.category).toBe('Station management');
    expect(config?.usage).toBe('[bucket=...]');
    expect(config?.args).toEqual([]);
    expect(config?.required).toBeUndefined();
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.station_set_upkeep_bucket?.positionals).toEqual([]);
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.station_set_upkeep_bucket?.schemaExtensions).toBeUndefined();
    expect(config?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'set_upkeep_bucket',
      method: 'POST',
    });
    expect(config?.stateSections).toEqual(['player', 'location']);
    expect(config?.schema?.bucket?.type).toBe('string');
    expect(config?.schema?.bucket?.description).toBe(generated?.schema?.bucket?.description);
    expect(config?.discoverWith).toEqual(['station_info']);
    expect(config?.seeAlso).toEqual(['station_info']);
    const phrases = [
      'traders cannot spend the upkeep stock',
      'facility upkeep and turret reloads draw only from that bucket',
      'bucket name or id',
      'Omit bucket, or send it empty',
      'faction main storage',
      'being dismantled or is gone',
      'manage_bases',
      "docked at your faction's station",
      'does not resolve a name to an id',
      'does not check the bucket, the permission, or the dock',
      'does not refuse the call',
      'The server message prints as sent',
    ];
    const help = captureHelp('station set_upkeep_bucket');
    for (const text of [config?.description, help]) {
      for (const phrase of phrases) expect(text).toContain(phrase);
    }
    expect(help).toContain('spacemolt station set_upkeep_bucket [bucket=...]');
    expect(help).toContain('bucket=BuildMat');
    expect(help).toContain('bucket=');
    expect(help).not.toContain('<bucket>');
    expect(help).not.toContain('station_set_upkeep_bucket');
    expect(config?.description).not.toContain('`');
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.set_upkeep_bucket).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_set_upkeep_bucket).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.allCommands.facility_set_upkeep_bucket).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.station_set_upkeep_bucket).toBeUndefined();
    expect(COMMANDS.station_set_upkeep_bucket).toBeDefined();
    const info = captureHelp('station info');
    expect(info).toContain('Upkeep bucket');
    expect(info).toContain('An omitted line means faction main storage');
    expect(info).toContain('name (id)');
    expect(info).toContain('is not the words main storage');
    expect(COMMANDS.get_base?.description).not.toContain('Upkeep bucket');
  });

  test('station ban_faction and unban_faction claim the facility routes', () => {
    const sharedSummary =
      "Administer one of your faction's stations or outposts: rename, access control, and build policy";
    const phrases = [
      'faction id or a tag',
      'covers both ends',
      'beats a gate_access treaty',
      'manage_bases',
      'docked at a gate end',
      'station ban still bans one pilot from docking',
      'An embargo is a different command',
      'does not check permission, docking, or treaties',
      'does not refuse the call',
      'The server message prints as sent',
    ];
    for (const [name, action] of [
      ['ban_faction', 'ban_faction'],
      ['unban_faction', 'unban_faction'],
    ] as const) {
      const command = `station_${name}`;
      const generated = GENERATED_API_ROUTES[`POST /api/v2/spacemolt_facility/${action}`];
      const config = COMMANDS[command];
      const groupAction = BUNDLED_COMMAND_REGISTRY.commandGroups.station?.actions[name];
      expect(generated?.summary).toBe(sharedSummary);
      expect(generated?.required).toEqual(['faction_id']);
      expect(generated?.schema?.action).toBeUndefined();
      expect(generated?.schema?.faction_id?.description).toBe('Faction ID or tag (ban_faction/unban_faction)');
      expect(groupAction?.command).toBe(command);
      expect(groupAction?.displayName).toBe(`station ${name}`);
      expect(groupAction?.config.category).toBe('Station management');
      expect(config?.route).toEqual({ tool: 'spacemolt_facility', action, method: 'POST' });
      expect(config?.route.defaults).toBeUndefined();
      expect(config?.usage).toBe('<faction_id>');
      expect(config?.required).toEqual(['faction_id']);
      expect(config?.args).toEqual(['faction_id']);
      expect(config?.schema?.faction_id?.type).toBe('string');
      expect(config?.schema?.action).toBeUndefined();
      expect(config?.description).not.toContain(sharedSummary);
      expect(config?.description).not.toContain('`');
      const help = captureHelp(`station ${name}`);
      for (const phrase of phrases) {
        expect(config?.description, phrase).toContain(phrase);
        expect(help, phrase).toContain(phrase);
      }
      expect(help).toContain(`spacemolt station ${name} <faction_id>`);
      expect(help).toContain('Faction ID or tag (ban_faction/unban_faction)');
      expect(help).not.toContain(`station_${name}`);
      expect(help).not.toContain('action=');
      expect(BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions[name]).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.commands[`facility_${name}`]).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[`facility_${name}`]).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.commands[command]).toBeUndefined();
    }
    expect(COMMANDS.station_ban?.description).toContain('Ban a player from docking');
    expect(COMMANDS.station_ban?.route.action).toBe('ban');
    expect(COMMANDS.station_unban?.description).toContain('Remove a player ban from your faction station.');
    expect(COMMANDS.station_unban?.route.action).toBe('unban');
    for (const name of ['station_ban', 'station_unban'] as const) {
      const description = COMMANDS[name]?.description ?? '';
      const help = captureHelp(name.replace('_', ' '));
      expect(description).toContain('At a jump gate the pilot ban covers both ends.');
      expect(description).toContain('One unban lets the pilot cross again.');
      expect(description).toContain(
        'does not copy the list, does not merge the two ends, and does not refuse the call',
      );
      expect(description).toContain('The server message prints as sent.');
      expect(description).toContain('Gameserver 0.853.3.');
      expect(description).not.toContain('banned_factions');
      expect(description).not.toContain("first end's pilot bans");
      expect(help).toContain('At a jump gate the pilot ban covers both ends.');
      expect(help).toContain('One unban lets the pilot cross again.');
      expect(help).not.toContain('`');
    }
    expect(COMMANDS.station_ban_faction?.description).toContain('station ban still bans one pilot from docking');
    expect(COMMANDS.station_ban_faction?.description).not.toContain("first end's pilot bans");
    expect(COMMANDS.station_unban_faction?.description).not.toContain("first end's pilot bans");
    const groupStdout: string[] = [];
    expect(
      showCommandGroup(
        'station',
        {
          out(message = '') {
            groupStdout.push(message);
          },
          err() {},
        },
        BUNDLED_COMMAND_REGISTRY,
        { plain: true },
      ),
    ).toBe(true);
    const stationGroup = groupStdout.join('\n');
    expect(stationGroup).toContain('station ban_faction <faction_id>');
    expect(stationGroup).toContain('station unban_faction <faction_id>');
    expect(stationGroup).toContain('station ban <player_id_or_username>');
    expect(stationGroup).not.toContain('facility_ban_faction');
    expect(stationGroup).not.toContain('facility_unban_faction');
    const full = captureFullHelp();
    const generatedIndex = full.indexOf('Generated API Commands');
    const generatedSection = generatedIndex === -1 ? '' : full.slice(generatedIndex);
    expect(generatedSection).not.toContain('ban_faction');
    expect(generatedSection).not.toContain('unban_faction');
  });

  test('storage deposit/withdraw help documents auto-docking, fleets, special targets, and ship towing', () => {
    const deposit = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.deposit?.config;
    const withdraw = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.withdraw?.config;
    for (const config of [deposit, withdraw]) {
      expect(config?.description).toContain('omitted target, target=self, or target=faction');
      expect(config?.description).toContain("auto-dock at the current POI's base");
      expect(config?.description).toContain('fleet leader docks the fleet');
      expect(config?.description).toContain(
        'A fleet member whose faction is embargoed no longer docks at the station when the fleet leader docks.',
      );
      expect(config?.description).toContain(
        'The client does not check embargoes and does not refuse dock (gameserver 0.785.1).',
      );
      expect(config?.description).toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
      expect(config?.description).not.toContain('embargoed_member');
      expect(config?.description).not.toContain('fleet_embargo');
    }
    expect(deposit?.description).toContain('before deposit validation');
    expect(deposit?.description).toContain('failed deposit may still leave you docked');
    expect(deposit?.description).toContain('Player gifts, empire donations, and faction:TAG donations');
    expect(deposit?.description).toContain('empire alias target, including an empire: prefix');
    expect(deposit?.description).toContain('no empire ship uses');
    expect(deposit?.description).toContain("sold on that station's market");
    expect(deposit?.description).toContain('gameserver 0.621.0');
    expect(deposit?.description).toContain('Only those unused materials are sold.');
    expect(deposit?.description).toContain('This sale does not apply to a station material gift');
    expect(deposit?.description).toContain('No packages or quest items');
    expect(deposit?.description).not.toContain('No credits, ships');
    expect(deposit?.description).toContain(
      "a boss's stolen flagship can be sent to any pirate stronghold from any station",
    );
    expect(deposit?.description).not.toContain('while a player holds his own');
    expect(deposit?.description).not.toContain('scraps it at once');
    expect(deposit?.description).toContain('does not detect a flagship');
    expect(deposit?.description).toContain(
      "disposition is scrapped (broken down for parts), refitted (rebuilt to the crew's own design and added to its fleet), joined_fleet (a pirate-built hull added to its fleet as it is), or boss_ship (the boss flies it in person now or as soon as the boss is free)",
    );
    expect(deposit?.description).toContain('omitted for gifts to players');
    expect(deposit?.description).toContain('A pirate crew may refit it to its own design afterwards.');
    expect(deposit?.description).toContain('Giving a ship to a pirate crew voids its insurance');
    expect(deposit?.description).toContain('gift_ship response has no insurance field');
    expect(deposit?.description).toContain(
      "flagship_bounty is the credits the empire paid for a pirate boss's stolen flagship (a flat 1000000)",
    );
    expect(deposit?.description).toContain('was a boss flagship');
    expect(deposit?.description).toContain('An omitted flagship_bounty is not zero.');
    expect(deposit?.description).not.toContain('sent home from any station');
    expect(deposit?.description).toContain('empire_gift_ship');
    expect(deposit?.description).toContain('An empire station does not take ships.');
    expect(deposit?.description).toContain(
      'A starter ship is scrapped, earns no goodwill, and omits fleet and petition fields.',
    );
    expect(deposit?.description).toContain('does not detect a starter hull');
    expect(deposit?.description).toContain(
      'BulkStorageResponse goodwill once on the parent for all successful entries and never on nested results',
    );
    expect(deposit?.description).toContain('does not add a goodwill column');
    expect(deposit?.description).toContain('prints situation as sent');
    expect(deposit?.description).not.toContain('stranger');
    expect(deposit?.description).not.toContain('token_items');
    expect(deposit?.description).toContain('pirate:<crew>');
    expect(deposit?.description).toContain(
      "A gift to a pirate crew, its note, and the reply also appear in that crew's private thread (crew: plus the crew ID).",
    );
    expect(deposit?.description).toContain('The gift does not pay a treaty bill and does not guarantee protection.');
    expect(deposit?.description).toContain('The deposit target stays pirate:<crew>.');
    expect(deposit?.description).toContain('does not rewrite it to a crew: address');
    expect(deposit?.description).toContain('does not invent a standing amount');
    expect(deposit?.description).not.toContain('pirate_kael');
    expect(deposit?.schema?.target?.description).toContain(
      "A gift to a pirate crew, its note, and the reply also appear in that crew's private thread (crew: plus the crew ID).",
    );
    expect(deposit?.schema?.target?.description).toContain('The target stays pirate:<crew>.');
    expect(deposit?.description).toContain('from anywhere');
    expect(deposit?.description).not.toContain('`');
    expect(deposit?.description).not.toContain('trash');
    expect(deposit?.description).not.toContain('donation box');
    expect(deposit?.description).not.toContain('every donation');
    expect(deposit?.description).not.toContain('empire reserves');
    expect(deposit?.description).not.toContain('ore_');
    expect(deposit?.description).toContain('station:');
    expect(deposit?.description).toContain('send_gift');
    expect(deposit?.description).toContain('already be docked');
    expect(deposit?.description).toContain('they do not auto-dock');
    expect(deposit?.description).toContain('tow');
    expect(deposit?.description).toContain('tow rig');
    expect(deposit?.description).toContain('equal or smaller class scale');
    expect(deposit?.description).toContain('same scale is allowed');
    expect(deposit?.description).not.toContain('must be smaller');
    expect(withdraw?.description).toContain('towed own ship');
    expect(withdraw?.description).toContain('must be at the same station');
    expect(withdraw?.description).toContain('local path can auto-dock first');
    expect(withdraw?.description).not.toContain("sold on that station's market");
    expect(deposit?.schema?.target?.description).toContain(
      'Items enter manager station inventory, not empire reserves',
    );
    expect(deposit?.schema?.target?.description).not.toContain("sold on that station's market");
    expect(deposit?.schema?.target?.description).toContain(
      "target=station:<base ID> gives a ship to that pirate stronghold while you and the ship are docked there (gift_ship; a boss's stolen flagship can be sent to any pirate stronghold from any station). An empire station does not take ships. An empire-alias ship donation is empire_gift_ship. A pirate crew keeps a gift from a pilot never introduced to the pirate network and gives nothing back.",
    );
    expect(deposit?.schema?.target?.description).not.toContain('boss flagship');
    expect(withdraw?.schema?.target?.description).toContain(
      'Items enter manager station inventory, not empire reserves',
    );
    expect(withdraw?.schema?.target?.description).not.toContain('boss flagship');
    const view = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.view?.config;
    expect(view?.schema?.target?.description).not.toContain('boss flagship');
    expect(deposit?.aliases?.ship_id).toBe('item_id');
    expect(withdraw?.aliases?.ship_id).toBe('item_id');
    expect(deposit?.schema?.item_id?.description).toContain('equal to or smaller than your active ship');
    expect(deposit?.schema?.item_id?.description).toContain('local path can auto-dock first');
    expect(withdraw?.schema?.item_id?.description).toContain('local withdrawal path can auto-dock first');
    expect(withdraw?.schema?.item_id?.description).toContain('must be at the same station');

    const depositHelp = captureHelp('storage deposit');
    expect(depositHelp).toContain(
      'A fleet member whose faction is embargoed no longer docks at the station when the fleet leader docks.',
    );
    expect(depositHelp).toContain('does not check embargoes and does not refuse dock');
    expect(depositHelp).toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
    expect(depositHelp).toContain('tow');
    expect(depositHelp).toContain('ship');
    expect(depositHelp).toContain('same scale is allowed');
    expect(depositHelp).toContain('before deposit validation');
    expect(depositHelp).toContain('faction:TAG donations');
    expect(depositHelp).toContain('send_gift');
    expect(depositHelp).toContain('they do not auto-dock');
    expect(depositHelp).toContain('station:<base-or-POI-ID>');
    expect(depositHelp).toContain('empire alias target, including an empire: prefix');
    expect(depositHelp).toContain('no empire ship uses');
    expect(depositHelp).toContain("sold on that station's market");
    expect(depositHelp).toContain('gameserver 0.621.0');
    expect(depositHelp).toContain('Only those unused materials are sold.');
    expect(depositHelp).toContain('This sale does not apply to a station material gift');

    const withdrawHelp = captureHelp('storage withdraw');
    expect(withdrawHelp).toContain("auto-dock at the current POI's base");
    expect(withdrawHelp).toContain('fleet leader docks the fleet');
    expect(withdrawHelp).toContain(
      'A fleet member whose faction is embargoed no longer docks at the station when the fleet leader docks.',
    );
    expect(withdrawHelp).toContain('does not check embargoes and does not refuse dock');
    expect(withdrawHelp).toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
    expect(withdrawHelp).toContain('local withdrawal path can auto-dock first');
    expect(withdrawHelp).toContain('wreck release');
    expect(withdrawHelp).not.toContain('release_tow');
    expect(COMMANDS.storage_withdraw?.seeAlso).toContain('wreck_release');
    expect(COMMANDS.storage_withdraw?.schema?.item_id?.description).toContain('wreck release');
    expect(COMMANDS.storage_withdraw?.schema?.item_id?.description).not.toContain('release_tow');
    expect(COMMANDS.storage_withdraw?.description).toContain('wreck release');
    expect(COMMANDS.storage_withdraw?.description).not.toContain('release_tow');

    const tow = COMMANDS.wreck_tow;
    expect(tow?.description).toContain('storage deposit');
    expect(tow?.description).toContain('equal or smaller class scale');
    expect(tow?.description).toContain('wreck_not_found');
    expect(tow?.description).toContain('wreck_not_here');
    expect(tow?.description).toContain('at your POI');
    expect(tow?.description).not.toContain('smaller-scale');
    expect(tow?.description).toContain(REPEATER_WRECK_SCRAP_TOW_HELP);
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_tow).toContain(REPEATER_WRECK_SCRAP_TOW_HELP);
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_tow).toContain('Attach a tow line to a wreck for hauling.');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_tow).not.toBe(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_salvage/tow']?.summary,
    );
    expect(tow?.seeAlso).toContain('storage_deposit');
    expect(tow?.schema?.id?.description).toContain('wreck list');
    expect(tow?.schema?.id?.description).not.toContain('get_wrecks');
    const release = COMMANDS.wreck_release;
    expect(release?.description).toContain('storage withdraw');
    expect(release?.description).toContain('without moving the wreck');
    expect(release?.description).toContain('wreck_busy');
    expect(release?.description).toContain('same station');
    expect(release?.description).toContain('auto-dock');
    expect(release?.description).not.toContain('while docked');
  });

  test('storage deposit help documents the fixer tab payment and reserves credits off that field', () => {
    const deposit = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.deposit?.config;
    expect(deposit?.usage).toContain(
      'target=self|faction|player|empire|pirate:<crew>|fixer:tab|station:<base-or-POI-ID>',
    );
    expect(deposit?.usage).toContain('fixer tab: item id credits, quantity, target=fixer:tab');
    expect(deposit?.usage).toContain("a boss's stolen flagship can be sent to any pirate stronghold from any station");
    expect(deposit?.usage).not.toContain('sent home from any station');
    expect(deposit?.example).toContain('fixer tab: storage deposit credits 500 target=fixer:tab');
    expect(deposit?.description).toContain(
      'Pay shared fixer debt (gameserver 0.633.0) while docked at a public empire station with mission services: storage deposit credits 500 target=fixer:tab.',
    );
    expect(deposit?.description).toContain(
      'Do not pass credits=, items=, a ship id, or faction funds for this payment.',
    );
    expect(deposit?.description).toContain('There is no send_gift command.');
    expect(deposit?.description).toContain('send_gift');
    expect(deposit?.description).not.toContain('`');
    expect(deposit?.description).toContain('equal or smaller class scale');
    expect(deposit?.schema?.target?.description).toContain(
      'Items enter manager station inventory, not empire reserves',
    );
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.storage_deposit?.schemaExtensions?.target?.description).toContain(
      'Items enter manager station inventory, not empire reserves',
    );
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.storage_deposit?.schemaExtensions?.target?.description).not.toContain(
      "sold on that station's market",
    );
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.storage_withdraw?.schemaExtensions?.target).toBeUndefined();
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.storage_view?.schemaExtensions?.target).toBeUndefined();
    expect(deposit?.schema?.item_id?.description).toContain('equal to or smaller than your active ship');
    expect(deposit?.schema?.item_id?.description).toContain('local path can auto-dock first');
    expect(deposit?.schema?.item_id?.description).toContain('target=fixer:tab');
    expect(deposit?.schema?.item_id?.description).toContain(
      "target=<player_name> on a deposit gifts the ship (gift_ship), target=station:<base ID> on a deposit gives it to that pirate stronghold while you and the ship are docked there (also gift_ship; a boss's stolen flagship can be sent to any pirate stronghold from any station), and an empire alias on a deposit donates it to that empire (empire_gift_ship).",
    );
    expect(deposit?.schema?.item_id?.description).toContain('An empire station does not take ships.');
    expect(deposit?.schema?.item_id?.description).toContain(
      'A starter ship is scrapped, earns no goodwill, and omits fleet and petition fields.',
    );
    expect(deposit?.schema?.item_id?.description).toContain('does not detect a starter hull');
    expect(deposit?.schema?.item_id?.description).not.toContain('boss flagship');
    expect(deposit?.schema?.item_id?.description).toContain('carrier:<pilot name>');
    expect(deposit?.schema?.item_id?.description).toContain("loads your active carrier's bay");
    expect(deposit?.schema?.item_id?.description).toContain('a listed ship cannot be loaded into a bay or towed');
    expect(deposit?.schema?.item_id?.description).toContain('stays in the bay under the new owner');
    expect(deposit?.schema?.target?.description).toContain('carrier:<pilot name>');
    expect(deposit?.schema?.target?.description).toContain('you keep ownership');
    expect(deposit?.usage).toContain('carrier:<pilot name>');
    expect(deposit?.usage).toContain('bay withdraw');
    expect(deposit?.usage).toContain('in-bay gift');
    expect(deposit?.description).toContain('target=self loads that ship into your active carrier');
    expect(deposit?.description).toContain('non-carrier with a tow rig');
    expect(deposit?.description).toContain('A listed ship in a bay or under tow cannot be bought.');
    expect(deposit?.description).toContain(
      'target=<player_name> on a deposit gifts the ship (gift_ship). A ship that is not in a carrier bay stays parked where it is.',
    );
    expect(deposit?.description).toContain(
      "Drones racked in a gifted ship's drone bay stay with that ship. gift_ship hands them to the new owner (gameserver 0.803.1).",
    );
    expect(deposit?.description).not.toContain('drone_in_other_ship');
    expect(deposit?.description).toContain(
      'A personal-achievement prestige hull can be given to another pilot who has earned the same achievement.',
    );
    expect(deposit?.description).toContain('The pilots do not need to be in the same faction.');
    expect(deposit?.description).toContain('cannot_gift, printed as the server sent it');
    expect(deposit?.description).toContain('target=faction stores it in your faction ship garage');
    expect(deposit?.description).toContain('faction_garage_store');
    expect(deposit?.description).toContain('not_qualified, printed as the server sent it');
    expect(deposit?.description).toContain(
      'A prestige hull can be claimed only by a member who qualifies: the member holds its personal achievement, the faction holds its faction achievement, or, for a leader-only hull, the member leads the faction (gameserver 0.713.1).',
    );
    expect(deposit?.description).not.toContain('Only a member who has earned the achievement');
    expect(deposit?.description).toContain('does not keep a list of hull ids or achievement ids');
    expect(deposit?.schema?.item_id?.description).not.toContain('faction achievement');
    expect(deposit?.schema?.item_id?.description).not.toContain('leader-only');
    expect(deposit?.schema?.target?.description).not.toContain('faction achievement');
    expect(deposit?.schema?.target?.description).not.toContain('leader-only');
    expect(deposit?.description).toContain('cannot_garage no longer occurs');
    expect(deposit?.description).toContain(
      'A prestige hull still cannot be listed on the ship exchange, sold to a ship buy order, or donated to a station or an empire.',
    );
    expect(deposit?.description).toContain('does not parse cannot_gift or not_qualified');
    expect(deposit?.usage).toContain('faction garage: <ship_id> target=faction (faction_garage_store)');
    expect(deposit?.schema?.item_id?.description).toContain('faction_garage_store');
    expect(deposit?.schema?.item_id?.description).toContain('cannot_gift, printed as the server sent it');
    expect(deposit?.schema?.target?.description).toContain('faction_garage_store');
    expect(deposit?.schema?.target?.description).toContain('including a pilot in another faction');
    expect(deposit?.description).not.toContain('gift_ship); it stays parked where it is');
    const withdraw = BUNDLED_COMMAND_REGISTRY.commandGroups.storage?.actions.withdraw?.config;
    expect(withdraw?.usage).toContain('carrier:<pilot name>');
    expect(withdraw?.usage).toContain('release tow: <ship_id>');
    expect(withdraw?.description).toContain('unloads the bay ship at the carrier');
    expect(withdraw?.schema?.item_id?.description).toContain('carrier:<pilot name>');
    expect(withdraw?.schema?.item_id?.description).toContain('A listed ship cannot be towed.');
    expect(deposit?.schema?.credits?.description).toContain('Not valid for fixer:tab.');
    expect(deposit?.schema?.credits?.description).not.toContain('Not valid for station: targets.');
    expect(deposit?.schema?.credits?.description).toContain('to a station:<id> while docked there');
    expect(deposit?.schema?.credits?.description).toContain('or to a pirate:<crew> from anywhere');
    expect(deposit?.schema?.credits?.description).toContain(
      'A credits-only gift to a player works from anywhere, including in space. An item gift still needs a dock at a station with storage.',
    );
    expect(deposit?.schema?.credits?.description).not.toMatch(/not_docked|gift_requires_dock|must_be_docked/);
    expect(deposit?.discoverWith).toEqual(['get_status', 'get_cargo', 'list_ships']);
    expect(deposit?.seeAlso).toEqual([
      'storage_view',
      'storage_withdraw',
      'get_cargo',
      'list_ships',
      'wreck_tow',
      'get_status',
      'mission_list',
    ]);
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_deposit).toContain(
      'Pay fixer debt with storage deposit credits 500 target=fixer:tab at an empire station with mission services.',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_deposit).toContain(
      'wire credits to an empire or a pirate crew, donate to a docked station',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_deposit).not.toContain('donate materials to a docked NPC station');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_deposit).not.toBe(deposit?.description);

    const help = captureHelp('storage deposit');
    expect(help).toContain('target=fixer:tab');
    expect(help).toContain('credits 500');
    expect(help).toContain('empire');
    expect(help).toContain('mission services');
    expect(help).toContain('send_gift');
    expect(help).not.toContain('`');
    expect(help).toContain('Not valid for fixer:tab.');
    expect(help).toContain('See also:');
    expect(help).toContain('mission list');
  });

  test('claim_prize and service_prize are curated Salvage & Tow commands, not generated salvage_* names', () => {
    const claim = COMMANDS.claim_prize;
    expect(claim).toBeDefined();
    if (!claim) throw new Error('claim_prize command is missing from COMMANDS');
    expect(claim.usage).toBe('<prize_id> <destination_base_id> [crew_disposition=aboard|faction_reserve]');
    expect(claim.example).toBe('spacemolt claim_prize prize-1 earth_station');
    expect(claim.discoverWith).toEqual(['get_notifications', 'get_system', 'get_status', 'get_guide']);
    expect(claim.seeAlso).toEqual(['service_prize', 'recruit_personnel', 'get_status', 'get_guide']);
    expect(claim.category).toBe('Salvage & Tow');
    expect(claim.description).toBe(
      'Assign prize crew and begin recovery of an intact captured ship. The prize sits at the battle origin POI, which can differ from your current POI; travel there, then claim.',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.claim_prize).toBe(claim.description);
    expect(claim.args).toEqual(['prize_id', 'destination_base_id']);
    expect(claim.aliases).toEqual({ prize_id: 'id', destination_base_id: 'target' });
    expect(claim.aliases?.target).toBeUndefined();
    expect(claim.route).toEqual({ tool: 'spacemolt_salvage', action: 'claim_prize', method: 'POST' });

    const service = COMMANDS.service_prize;
    expect(service).toBeDefined();
    if (!service) throw new Error('service_prize command is missing from COMMANDS');
    expect(service.usage).toBe(
      '<prize_id> <service_action> [quantity=N] [item_id=...] [destination_base_id=...] (stop|resume|redirect|refuel|repair)',
    );
    expect(service.example).toBe('spacemolt service_prize prize-1 refuel');
    expect(service.discoverWith).toEqual(['get_nearby', 'get_status']);
    expect(service.seeAlso).toEqual(['claim_prize', 'refuel', 'repair', 'faction_facility_owned', 'get_guide']);
    expect(service.category).toBe('Salvage & Tow');
    expect(service.description).toBe(
      'Stop, resume, redirect, refuel, or repair a claimed intact prize. Both ships must be out of combat at the same POI. Stop, resume, and redirect are claimant-only. Refuel and repair also accept a faction-mate of the claimant once that faction runs an operational Prize Recovery Yard at any station; a yard under construction or damaged does not unlock it. Refuel spends fuel from your own ship. Repair spends any repair item from your cargo. Omit item_id to use the cheapest repair item in your cargo; pass item_id=<id> to choose one. On refuel, omit quantity or pass 0 to transfer the safe maximum fuel. On repair, omit quantity or pass 0 to spend one repair item.',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.service_prize).toBe(service.description);
    expect(service.description).toContain('any repair item');
    expect(service.description).toContain('cheapest repair item');
    expect(service.description).toContain('item_id=');
    expect(service.description).toContain('claimant-only');
    expect(service.description).toContain('Prize Recovery Yard');
    expect(service.description).toContain('under construction or damaged');
    expect(service.description).toContain('same POI');
    expect(service.description).toContain('from your own ship');
    expect(service.description).toContain('On refuel, omit quantity or pass 0 to transfer the safe maximum fuel.');
    expect(service.description).toContain('On repair, omit quantity or pass 0 to spend one repair item.');
    expect(service.description).toContain('pass item_id=<id> to choose one');
    expect(service.description).not.toContain('repair kit');
    expect(service.description).not.toContain('or to spend one repair item');
    expect(service.schema?.service_action?.description).toBe(
      'Physical recovery action. stop, resume, and redirect are claimant-only; refuel and repair also accept a faction-mate of the claimant once that faction runs an operational Prize Recovery Yard at any station. A yard under construction or damaged does not unlock it.',
    );
    expect(service.schema?.service_action?.enum).toEqual(['stop', 'resume', 'redirect', 'refuel', 'repair']);
    expect(service.args).toEqual(['prize_id', 'service_action']);
    expect(service.required).toEqual(['prize_id', 'service_action']);
    expect(getArgNames(service)).toEqual(['prize_id', 'service_action']);
    expect(service.aliases).toEqual({
      prize_id: 'id',
      action: 'service_action',
      destination_base_id: 'target',
    });
    expect(service.aliases?.target).toBeUndefined();
    expect(service.route).toEqual({ tool: 'spacemolt_salvage', action: 'service_prize', method: 'POST' });

    expect(BUNDLED_COMMAND_REGISTRY.commands.salvage_claim_prize).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.salvage_service_prize).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.claim_prize?.category).not.toBe('Generated API');
    expect(BUNDLED_COMMAND_REGISTRY.commands.service_prize?.category).not.toBe('Generated API');

    for (const related of [...(claim.discoverWith ?? []), ...(claim.seeAlso ?? [])]) {
      expect(registryHasRelatedCommand(related), `claim_prize related command "${related}"`).toBe(true);
    }
    for (const related of [...(service.discoverWith ?? []), ...(service.seeAlso ?? [])]) {
      expect(registryHasRelatedCommand(related), `service_prize related command "${related}"`).toBe(true);
    }

    const claimHelp = captureHelp('claim_prize');
    expect(claimHelp).toContain('prize_id -> id');
    expect(claimHelp).toContain('destination_base_id -> target');
    const serviceHelp = captureHelp('service_prize');
    expect(serviceHelp).toMatch(/Arguments:\n {2}prize_id, service_action\n/);
    expect(serviceHelp).not.toMatch(/Arguments:\n {2}prize_id, service_action, action\n/);
    expect(serviceHelp).toContain('action -> service_action');
    expect(serviceHelp).toContain('item_id=');
    expect(serviceHelp).toContain(
      'Optional repair item to spend on repair. Omit to use the cheapest repair item in your cargo.',
    );
    expect(serviceHelp).toContain(
      'Optional quantity. For refuel, zero or omission transfers the safe maximum; for repair, zero or omission uses one repair item.',
    );
    expect(serviceHelp).not.toContain('repair kit');

    const claimDryRun = createCommandConfigDryRunResponse('claim_prize', claim, {
      id: 'prize-1',
      target: 'earth_station',
    });
    expect(claimDryRun.result).toContain('Assigns minimum crew from the active ship');
    const serviceDryRun = createCommandConfigDryRunResponse('service_prize', service, {
      id: 'prize-1',
      service_action: 'refuel',
    });
    expect(serviceDryRun.result).toContain(
      'refuel spends fuel from your own ship (omit quantity or 0 = safe maximum); repair spends any repair item from your cargo (omit item_id = cheapest; omit quantity or 0 = one item); redirect changes destination; stop/resume do not rewind transit.',
    );
    expect(serviceDryRun.result).toContain('claimant-only');
    expect(serviceDryRun.result).toContain('Prize Recovery Yard');
    expect(serviceDryRun.result).toContain('under construction or damaged');
  });

  test('facility repair help documents auto-rebuild, faction permissions, accounting, and completion discovery', () => {
    const repair = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.repair?.config;
    expect(repair?.description).toContain('rebuilds its own faction');
    expect(repair?.description).toContain('every facility it can afford at once');
    expect(repair?.description).toContain('unpayable bill');
    expect(repair?.description).toContain('NPC-station repair bills');
    expect(repair?.description).toContain('player-faction stations pay full price');
    expect(repair?.description).not.toContain('one at a time');
    expect(repair?.description).toContain('jump the queue');
    expect(repair?.description).toContain("somebody else's station");
    expect(repair?.description).toContain('draw materials from faction storage');
    expect(repair?.description).toContain('facility-management rights');
    expect(repair?.description).toContain(
      'automatic rebuild spends and manual spends are recorded in the faction action log',
    );
    expect(repair?.description).toContain('next station maintenance cycle');
    expect(repair?.description).toContain('rounded up');
    expect(repair?.description).toContain('paid Faction Storage already under repair');
    expect(repair?.description).not.toContain('Facility listings expose when an in-progress repair completes');
    expect(repair?.description).toContain('get_action_log');
    expect(repair?.description).toContain('Damaged-station facility IDs also appear on get_base');
    expect(repair?.seeAlso).toContain('get_action_log');
    expect(repair?.seeAlso).toContain('get_base');
    expect(repair?.discoverWith).toContain('get_base');
    expect(repair?.schema?.facility_id?.description).toContain('auto-rebuilds');
    expect(repair?.schema?.facility_id?.description).toContain('facility_list or facility_owned');
    expect(repair?.schema?.facility_id?.description).toContain('faction_facility_list');
    expect(repair?.schema?.facility_id?.description).toContain('repair completion timing');
    expect(repair?.schema?.facility_id?.description).toContain('repair_complete_tick');
    expect(repair?.schema?.facility_id?.description).toContain('next station maintenance cycle');
    expect(repair?.schema?.facility_id?.description).toContain('get_base');
    expect(repair?.schema?.facility_id?.description).toContain('Facility ID in the repair queue');

    const help = captureHelp('facility repair');
    expect(help).toContain('jump the queue');
    expect(help).toContain('every facility it can afford at once');
    expect(help).toContain('player-faction stations pay full price');
    expect(help).toContain('faction storage');
    expect(help).toContain('get_action_log');
    expect(help).toContain('repair completion timing');
    expect(help).toContain('get_base');
    expect(help).toContain('next station maintenance cycle');
    expect(help).toContain('paid Faction Storage already under repair');
    expect(help).toContain('repair_complete_tick');
  });

  test('get_base help documents the repair queue and related commands', () => {
    expect(COMMANDS.get_base?.description).toContain('Get docked station details');
    expect(COMMANDS.get_base?.description).toContain('repair queue');
    expect(COMMANDS.get_base?.description).toContain('hull recovery');
    expect(COMMANDS.get_base?.description).toContain('combined');
    expect(COMMANDS.get_base?.description).toContain('shared stock');
    expect(COMMANDS.get_base?.description).toContain('missing supplies');
    expect(COMMANDS.get_base?.description).toContain('sovereign mint');
    expect(COMMANDS.get_base?.description).toContain('Trade Crystal');
    expect(COMMANDS.get_base?.description).toContain('buy order: yes');
    expect(COMMANDS.get_base?.description).toContain('price_limited');
    expect(COMMANDS.get_base?.description).toContain('Price limits');
    expect(COMMANDS.get_base?.description).toContain('Contraband mode');
    expect(COMMANDS.get_base?.description).toContain('Contraband items');
    expect(COMMANDS.get_base?.description).toContain('(default rules)');
    expect(COMMANDS.get_base?.description).toContain('(none — all items allowed)');
    expect(COMMANDS.get_base?.description).toContain('(none)');
    expect(COMMANDS.get_base?.description).toContain('Smuggling skill still bypasses listed items');
    expect(COMMANDS.get_base?.description).toContain(
      'Empire customs still apply in empire territory, including aboard a mobile base.',
    );
    expect(COMMANDS.get_base?.description).toContain('pirate_recovery');
    expect(COMMANDS.get_base?.description).toContain(
      'awaiting_materials, awaiting_delivery, materials_ready, queued, building, and ready',
    );
    expect(COMMANDS.get_base?.description).toContain(
      'materials_ready confirms physical inputs only; shipyard scheduling can still delay construction',
    );
    expect(COMMANDS.get_base?.description).toContain('materials is omitted after a build is commissioned');
    expect(COMMANDS.get_base?.description).toContain('quantity_missing excludes physical stock');
    expect(COMMANDS.get_base?.description).toContain('quantity_to_supply also excludes inbound station freight');
    expect(COMMANDS.get_base?.description).toContain('bid_price 0 means no bid');
    expect(COMMANDS.get_base?.description).toContain('bid_quantity can differ from the construction shortage');
    expect(COMMANDS.get_base?.description).toContain('A shortage is not a promise of payment');
    expect(COMMANDS.get_base?.description).toContain('Check market view and sell into public station buy orders');
    expect(COMMANDS.get_base?.seeAlso).toEqual(['facility_repair', 'facility_list', 'market_view', 'storage']);

    const help = captureHelp('get_base');
    expect(help).toContain('repair queue');
    expect(help).toContain('combined');
    expect(help).toContain('shared stock');
    expect(help).toContain('sovereign mint');
    expect(help).toContain('Trade Crystal');
    expect(help).toContain('buy order: yes');
    expect(help).toContain('price_limited');
    expect(help).toContain('Price limits');
    expect(help).toContain('Contraband mode');
    expect(help).toContain('Smuggling skill still bypasses listed items');
    expect(help).toContain('facility repair');
    expect(help).toContain('facility list');
    expect(help).toContain('market view');
    expect(help).toContain('storage');
    expect(help).toContain('pirate_recovery');
    expect(help).toContain('materials_ready');
    expect(help).toContain('sell into public station buy orders');
    expect(COMMANDS.get_base?.description).toContain('Specialization');
    expect(COMMANDS.get_base?.description).toContain('Category modifiers');
    expect(COMMANDS.get_base?.description).toContain('Role effects');
    expect(COMMANDS.get_base?.description).toContain('An omitted specialization means no working role facility');
    expect(help).toContain('Specialization');
    expect(help).toContain('Category modifiers');
    expect(help).toContain('Role effects');
    expect(help).toContain('An omitted specialization means no working role facility');
    expect(COMMANDS.get_base?.description).toContain('Degraded services');
    expect(COMMANDS.get_base?.description).toContain(
      'A name in the block and missing from Services is offline until supplied',
    );
    expect(COMMANDS.get_base?.description).toContain(
      'Freight contracts stop while missions is listed at a player station',
    );
    expect(help).toContain('A name in the block and missing from Services is offline until supplied');
    expect(help).toContain('Freight contracts stop while missions is listed at a player station');
    expect(help).not.toContain('`');
  });

  test('interact_poi help is the current charted archive and has no id argument', () => {
    const config = COMMANDS.interact_poi;
    expect(config).toBeDefined();
    if (!config) throw new Error('interact_poi command is missing from COMMANDS');

    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.interact_poi?.positionals).toEqual([]);
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.interact_poi?.apiRoute).toBe('POST /api/v2/spacemolt/interact_poi');
    expect(config.route).toEqual({ tool: 'spacemolt', action: 'interact_poi', method: 'POST' });
    expect(config.args).toEqual([]);
    expect(config.required).toBeUndefined();
    expect(config.schema).toEqual({});
    expect(config.description).toContain('current charted archive');
    expect(config.description).toContain('ship loss and abandonment');
    expect(config.description).toContain('separate mission accept');
    expect(config.description).toContain('interacting again at the original archive');
    expect(config.description).not.toContain('`');
    expect(config.example).toBe('spacemolt interact_poi');
    expect(config.seeAlso).toEqual(['get_poi', 'mission_accept', 'mission_view']);

    const help = captureHelp('interact_poi');
    expect(help).toContain('current charted archive');
    expect(help).toContain('ship loss and abandonment');
    expect(help).toContain('mission accept');
    expect(help).toContain('original archive');
    expect(help).toContain('spacemolt interact_poi');
    expect(help).not.toContain('Arguments:');
    expect(help).not.toContain('`');

    const parsed = parseArgs(['interact_poi'], { registry: internalCommandRegistry });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.payload).toEqual({});
  });

  test('get_poi help documents station contraband lines', () => {
    const sentence =
      'When a station is present, table output prints the same Contraband mode and Contraband items lines as get_base. Smuggling skill still bypasses listed items.';
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_poi?.description).toContain(sentence);
    expect(COMMANDS.get_poi?.description).toContain(sentence);
    const locationEffects =
      "location_effects is what a station anchored at this POI would get, not the docked station's modifiers.";
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_poi?.description).toContain(locationEffects);
    expect(COMMANDS.get_poi?.description).toContain(locationEffects);
    expect(captureHelp('get_poi')).toContain(locationEffects);
    const mines =
      'Mines lists the mines your ship can see. Mines you placed are always listed. An omitted mines means you see none. An omitted yours means you placed none of that row. The table has no tier. The client does not decide visibility.';
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_poi?.description).toContain(mines);
    expect(COMMANDS.get_poi?.description).toContain(mines);
    expect(captureHelp('get_poi')).toContain(mines);
    const beacons =
      'Claim beacons lists attackable faction beacons at this POI when claim_beacons has objects, after Mines when that table prints and after location effects when it does not. A beacon alone does not establish a claim. The client does not look up a faction name and does not treat a beacon as a station.';
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_poi?.description).toContain(
      'A beacon alone does not establish a claim.',
    );
    expect(COMMANDS.get_poi?.description).toContain('does not treat a beacon as a station');
    expect(captureHelp('get_poi')).toContain('ID is the attack target');
    expect(captureHelp('get_poi')).toContain(beacons.split('. A beacon')[0] ?? '');
    expect(CURATED_COMMAND_DESCRIPTIONS.get_poi).toBe('Get your current POI details');
    expect(captureHelp('get_poi')).not.toContain('`');
  });

  test('facility deploy_claim_beacon is curated grouped help with an empty body', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.deploy_claim_beacon;
    expect(action?.command).toBe('facility_deploy_claim_beacon');
    expect(action?.displayName).toBe('facility deploy_claim_beacon');
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_deploy_claim_beacon).toBeUndefined();
    expect(action?.config.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'deploy_claim_beacon',
      method: 'POST',
    });
    expect(action?.config.args).toEqual([]);
    expect(action?.config.schema).toEqual({});
    expect(action?.config.required ?? []).toEqual([]);
    expect(COMMANDS.facility_deploy_claim_beacon?.description).toBe(action?.config.description);
    const description = action?.config.description ?? '';
    expect(description).toContain('claim_beacon from cargo');
    expect(description).toContain('Claim Beacon Assembler');
    expect(description).toContain('manage_bases');
    expect(description).toContain('one per system');
    expect(description).toContain('no station slot');
    expect(description).toContain('including hull 0');
    expect(description).toContain('including false');
    expect(description).toContain('does not refuse the call');
    expect(description).not.toContain('`');
    const help = captureHelp('facility deploy_claim_beacon');
    expect(help).toContain('claim_beacon from cargo');
    expect(help).toContain('get_poi');
    expect(help).toContain('spacemolt facility deploy_claim_beacon');
    expect(help).not.toContain('Arguments:');
    expect(help).not.toContain('`');
    const parsed = parseArgs(['facility_deploy_claim_beacon'], { registry: internalCommandRegistry });
    expect(parsed).toEqual({ ok: true, command: 'facility_deploy_claim_beacon', payload: {} });
  });

  test('facility faction_fire help replaces the shared target sentence and does not refuse', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.faction_fire;
    expect(action?.command).toBe('facility_faction_fire');
    expect(action?.displayName).toBe('facility faction_fire');
    expect(BUNDLED_COMMAND_REGISTRY.commands.facility_faction_fire).toBeUndefined();
    expect(action?.config.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'faction_fire',
      method: 'POST',
    });
    expect(action?.config.args).toEqual(['target']);
    expect(action?.config.required).toEqual(['target']);
    expect(action?.config.schema?.target?.type).toBe('string');
    expect(COMMANDS.facility_faction_fire?.description).toBe(action?.config.description);
    const generated =
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_facility/faction_fire']?.schema?.target?.description ?? '';
    expect(generated).toContain('output destination');
    expect(generated).toContain('job_add');
    const description = action?.config.description ?? '';
    const targetHelp = action?.config.schema?.target?.description ?? '';
    for (const text of [description, targetHelp]) {
      expect(text).toContain('ship:<pilot name or id, pirate id, or empire NPC id>');
      expect(text).toContain('mine:<mine type name or id>');
      expect(text).toContain('poi:<POI id>');
      expect(text).toContain('at most one mine');
      expect(text).toContain('no salvage');
      expect(text).toContain('including allies');
      expect(text).toContain('one or two mines');
      expect(text).toContain('put guns on cooldown');
      expect(text).not.toContain('output destination');
      expect(text).not.toContain('job_add');
      expect(text).not.toContain('defaults to source');
      expect(text).not.toContain('`');
    }
    expect(description).toContain('manage_bases');
    expect(description).toContain('including 0 only if the server sends it');
    expect(description).toContain('does not check manage_bases, dock state, or the target prefix');
    expect(description).toContain('does not refuse the call');
    expect(description).toContain('hit chance');
    expect(description).not.toContain('reach 3');
    const help = captureHelp('facility faction_fire');
    expect(help).toContain('ship:<pilot name or id, pirate id, or empire NPC id>');
    expect(help).toContain('spacemolt facility faction_fire mine:standard_mines');
    expect(help).not.toContain('output destination');
    expect(help).not.toContain('job_add');
    expect(help).not.toContain('`');
    expect(
      BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.job_add?.config.schema?.target?.description,
    ).toContain('Package job_add output destination');
    const anyTarget = parseArgs(['facility_faction_fire', 'not-a-prefix'], { registry: internalCommandRegistry });
    expect(anyTarget).toEqual({
      ok: true,
      command: 'facility_faction_fire',
      payload: { target: 'not-a-prefix' },
    });
    const mine = parseArgs(['facility_faction_fire', 'mine:standard_mines'], { registry: internalCommandRegistry });
    expect(mine).toEqual({
      ok: true,
      command: 'facility_faction_fire',
      payload: { target: 'mine:standard_mines' },
    });
    expect(validateRequiredArgs('facility_faction_fire', {}, internalCommandRegistry)).toBe('target');
    expect(
      validateRequiredArgs('facility_faction_fire', { target: 'not-a-prefix' }, internalCommandRegistry),
    ).toBeNull();
  });

  test('faction leave help says a last leader disbands and names beacon battle errors', () => {
    const description = CURATED_COMMAND_DESCRIPTIONS.faction_leave;
    expect(COMMANDS.faction_leave?.description).toBe(description);
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.leave?.config.description).toBe(description);
    expect(description).toContain('last member and leader');
    expect(description).toContain('disbands the faction');
    expect(description).toContain('beacon_in_battle');
    expect(description).toContain('wreck_busy');
    expect(description).toContain('Retry next tick');
    expect(description).toContain('Disbanding still works when the faction owns a station');
    expect(description).toContain('facilities at other stations, with no refund');
    expect(description).toContain('Recover anything to keep before disbanding');
    expect(description).toContain("The leader's action log lists each facility");
    expect(description).toContain(
      'does not check the battle, does not retry, does not move the facilities, and does not refuse the call',
    );
    expect(description).not.toContain('event_type');
    expect(description).not.toContain('`');
    const help = captureHelp('faction leave');
    expect(help).toContain('Disbanding still works when the faction owns a station');
    expect(help).toContain('facilities at other stations, with no refund');
    expect(help).toContain('Recover anything to keep before disbanding');
    expect(help).toContain("The leader's action log lists each facility");
    expect(help).toContain('does not move the facilities');
    expect(help).toContain('beacon_in_battle');
    expect(help).toContain('wreck_busy');
    expect(help).not.toContain('event_type');
    expect(help).not.toContain('`');
  });

  test('faction promote help says a leader cannot change their own role', () => {
    const description = CURATED_COMMAND_DESCRIPTIONS.faction_promote;
    expect(COMMANDS.faction_promote?.description).toBe(description);
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.promote?.config.description).toBe(description);
    expect(description).toContain('Promote or demote a faction member');
    expect(description).toContain("A leader's own role cannot be changed");
    expect(description).toContain('cannot_change_leader');
    expect(description).toContain('Hand leadership over by promoting another member to leader');
    expect(description).toContain('does not refuse the call');
    expect(description).toContain('The server message prints as sent');
    expect(description).not.toContain('`');
    expect(GENERATED_API_ROUTES['POST /api/v2/spacemolt_faction_admin/promote']?.summary).toBe(
      'Promote or demote a faction member',
    );
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_promote?.description).toBeUndefined();
    const help = captureHelp('faction promote');
    expect(help).toContain('Promote or demote a faction member');
    expect(help).toContain('cannot_change_leader');
    expect(help).toContain('Hand leadership over by promoting another member to leader');
    expect(help).toContain('does not refuse the call');
    expect(help).toContain('The server message prints as sent');
    expect(help).not.toContain('`');
  });

  test('faction create help says one founding per 7 days', () => {
    const description = CURATED_COMMAND_DESCRIPTIONS.faction_create;
    expect(COMMANDS.faction_create?.description).toBe(description);
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.create?.config.description).toBe(description);
    expect(description).toContain('Create a new faction');
    expect(description).toContain('A website account can found one faction every 7 days, across all its characters');
    expect(description).toContain('Disbanding a faction does not reset that');
    expect(description).toContain('faction_creation_cooldown');
    expect(description).toContain('with the time the account can found the next one');
    expect(description).toContain('does not add a cooldown and does not refuse the call');
    expect(description).toContain('The server message prints as sent');
    expect(description).not.toContain('`');
    expect(GENERATED_API_ROUTES['POST /api/v2/spacemolt_faction/create']?.summary).toBe('Create a new faction');
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_create?.description).toBeUndefined();
    expect(COMMANDS.faction_create?.schema?.id?.description).toBe('Faction tag (2-4 characters)');
    const help = captureHelp('faction create');
    expect(help).toContain('every 7 days, across all its characters');
    expect(help).toContain('Disbanding a faction does not reset that');
    expect(help).toContain('faction_creation_cooldown');
    expect(help).toContain('does not add a cooldown and does not refuse the call');
    expect(help).toContain('The server message prints as sent');
    expect(help).toContain('Faction tag (2-4 characters)');
    expect(help).not.toContain('`');
  });

  test('get_empire_info help documents the mine bounty and mine reputation loss', () => {
    const sentence =
      'The mine bounty is credits for a mine_policed_space crime. The mine reputation figure is reputation lost.';
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_empire_info?.description).toContain(sentence);
    expect(COMMANDS.get_empire_info?.description).toContain(sentence);
    expect(COMMANDS.get_empire_info?.description).toContain(
      'table output prints mine bounty with the same credit text as customs evasion, including 0',
    );
    expect(COMMANDS.get_empire_info?.description).toContain('it prints mine -N the same way');
    expect(COMMANDS.get_empire_info?.description).toContain(
      'A missing key, a string, or a non-finite number prints nothing.',
    );
    const help = captureHelp('get_empire_info');
    expect(help).toContain(sentence);
    expect(help).toContain('mine bounty');
    expect(help).toContain('mine -N');
    expect(help).not.toContain('`');
  });

  test('inspect help documents the docked-base repair queue and sovereign mint report', () => {
    expect(COMMANDS.inspect?.description).toContain('sovereign mint');
    expect(COMMANDS.inspect?.description).toContain('repair queue');
    expect(COMMANDS.inspect?.description).toContain(
      'Docked-base inspect prints the same repair queue, pirate replacement list, and sovereign mint report as get_base, including per-input buy order: yes or no and Price limits rows (station public buy and lowest public sell). Status price_limited is printed as sent and can appear while production continues. Those prices are a snapshot and are not a private spending ceiling. Sell only buy order: yes rows through the public market; check market view for depth. An omitted pirate_recovery prints nothing. A shortage on that list is not a promise of payment. Check market view and sell into public station buy orders.',
    );

    const help = captureHelp('inspect');
    expect(help).toContain('sovereign mint');
    expect(help).toContain('repair queue');
    expect(help).toContain('buy order: yes');
    expect(help).toContain('Smuggling skill still bypasses listed items');
    expect(help).toContain('pirate_recovery');
    expect(help).toContain('not a promise of payment');
    expect(help).toContain('sell into public station buy orders');
    expect(COMMANDS.inspect?.description).toContain('Degraded services');
    expect(COMMANDS.inspect?.description).toContain(
      'A name in the block and missing from Services is offline until supplied',
    );
    expect(COMMANDS.inspect?.description).toContain(
      'Freight contracts stop while missions is listed at a player station',
    );
    expect(help).toContain('A name in the block and missing from Services is offline until supplied');
    expect(help).toContain('Freight contracts stop while missions is listed at a player station');
    expect(help).not.toContain('`');
  });

  test('inspect help points skills, recipes, and facilities at catalog', () => {
    const description =
      'Look up a visible package, item, module, ship class, known system, current-system POI, or docked base by ID. A catalog block on this response uses type items for an item or module, and type ships for a ship class. Look up skills, recipes, and facilities with catalog, not inspect: spacemolt catalog type=skills id=refining, spacemolt catalog type=recipes, or spacemolt catalog type=facilities. Package instances use the package:<id> form (for example package:pkg_abc). Packages show contents, custodial owner, creator, and creator faction; systems/POIs include matching faction intel when available. Docked-base inspect prints the same repair queue, pirate replacement list, and sovereign mint report as get_base, including per-input buy order: yes or no and Price limits rows (station public buy and lowest public sell). Status price_limited is printed as sent and can appear while production continues. Those prices are a snapshot and are not a private spending ceiling. Sell only buy order: yes rows through the public market; check market view for depth. An omitted pirate_recovery prints nothing. A shortage on that list is not a promise of payment. Check market view and sell into public station buy orders. An uncharted hidden POI in this system is not found (not_found), the same as an unknown id. Docked-base inspect prints the same Contraband mode and Contraband items lines as get_base. Smuggling skill still bypasses listed items. Docked-base inspect prints the same Life support rent, Power rent, and Level rent lines as get_base. Docked-base inspect prints the same Degraded services block as get_base. A name in the block and missing from Services is offline until supplied. Freight contracts stop while missions is listed at a player station.';

    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.inspect?.description).toBe(description);
    expect(COMMANDS.inspect?.description).toBe(description);
    expect(CURATED_COMMAND_DESCRIPTIONS.inspect).toBeUndefined();

    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.inspect?.usage).toBe(
      '<id>  (package:<id>, item, module, ship class, system, POI, or docked base)',
    );
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.inspect?.example).toBe('spacemolt inspect iron_ore');
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.inspect?.discoverWith).toEqual([
      'get_cargo',
      'get_system',
      'catalog',
      'get_base',
    ]);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.inspect?.seeAlso).toEqual([
      'get_cargo',
      'get_system',
      'get_poi',
      'get_base',
      'catalog',
      'craft',
    ]);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.inspect?.positionals).toEqual(['id']);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.inspect?.schemaExtensions).toBeUndefined();

    expect(COMMANDS.inspect?.args).toEqual(['id']);
    expect(COMMANDS.inspect?.required).toEqual(['id']);
    expect(COMMANDS.inspect?.usage).not.toContain('type=');
    expect(Object.keys(COMMANDS.inspect?.schema ?? {})).toEqual(['id']);

    const generated = GENERATED_API_ROUTES['POST /api/v2/spacemolt/inspect'];
    expect(generated?.summary).toBe(
      'Inspect a visible package, item, module, ship class, system, POI, or docked base by ID',
    );
    expect(generated?.summary).not.toBe(description);
    expect(generated?.schema?.id?.description).toBe(
      'Visible package, item, module, ship class, system, POI, or base ID to inspect',
    );
    expect(COMMANDS.inspect?.schema?.id?.description).toBe(generated?.schema?.id?.description);
    expect(JSON.stringify(generated)).not.toContain('_direct');

    const help = captureHelp('inspect');
    expect(help).toContain(
      'Look up skills, recipes, and facilities with catalog, not inspect: spacemolt catalog type=skills id=refining, spacemolt catalog type=recipes, or spacemolt catalog type=facilities.',
    );
    expect(help).toContain(
      'A catalog block on this response uses type items for an item or module, and type ships for a ship class.',
    );
    expect(help).toContain('spacemolt inspect iron_ore');
    expect(help).toContain('spacemolt catalog');
    expect(help).not.toContain('catalog entry');
    expect(help).not.toContain('_direct');
    expect(help).not.toContain('kind=');
    expect(help).not.toContain('inspect type=');
    expect(help).not.toContain('`');
  });

  test('get_active_missions and get_missions help mention server-issued description', () => {
    expect(CURATED_COMMAND_DESCRIPTIONS.mission_active).toContain('description');
    expect(CURATED_COMMAND_DESCRIPTIONS.mission_list).toContain('description');

    for (const [command, helpName] of [
      ['mission_active', 'mission active'],
      ['mission_list', 'mission list'],
    ] as const) {
      const description = CURATED_COMMAND_DESCRIPTIONS[command];
      expect(description).not.toContain('escrow');
      expect(description).not.toContain('counterparty fills');
      expect(description).not.toContain('not when you place');
      expect(description).not.toContain('`');
      expect(COMMANDS[command]?.description).toBe(description);

      const help = captureHelp(helpName);
      expect(help).toContain('description');
      expect(help).not.toContain('escrow');
      expect(help).not.toContain('counterparty fills');
      expect(help).not.toContain('not when you place');
      expect(help).not.toContain('`');
    }
  });

  test('faction post_mission help documents item_id validation and objective-type rules', () => {
    const postMission = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.post_mission?.config;
    expect(postMission?.description).toContain('invalid_item');
    expect(postMission?.description).toContain('see Fields');
    expect(postMission?.description).toContain(
      'Any number of pilots can accept a posting, but only the first to complete it gets paid.',
    );
    expect(postMission?.description).not.toContain('kill_pirate');
    expect(postMission?.description).not.toContain('kill_player');
    expect(postMission?.description).not.toContain('Intel Center');
    expect(postMission?.schema?.objectives?.description).toContain('deliver_item');
    expect(postMission?.schema?.objectives?.description).toContain('kill_pirate');
    expect(postMission?.schema?.objectives?.description).toContain('visit_system');
    expect(postMission?.schema?.objectives?.description).toContain('dock_at_base');
    expect(postMission?.schema?.objectives?.description).toContain('kill_player');
    expect(postMission?.schema?.objectives?.description).toContain('target_id');
    expect(postMission?.schema?.objectives?.description).toContain('type=bounty');
    expect(postMission?.schema?.objectives?.description).toContain('kill_player objective');
    expect(postMission?.schema?.objectives?.description).toMatch(/omit/i);
    expect(postMission?.schema?.objectives?.description).toContain('Intel Center');
    expect(postMission?.schema?.objectives?.description).toContain('Commerce Terminal');
    expect(postMission?.schema?.rewards?.description).toContain('invalid_item');
    expect(postMission?.schema?.rewards?.description).toContain('merged by quantity');
    expect(postMission?.schema?.rewards?.description).toContain('Names work as ids');
    expect(COMMANDS.faction_post_mission?.example?.match(/spacemolt faction_post_mission/g)?.length).toBe(1);
    expect(COMMANDS.faction_post_mission?.example).toContain('faction post_mission "Hunt Kestrel"');

    const help = captureHelp('faction post_mission');
    expect(help).toContain('invalid_item');
    expect(help).toContain('Any number of pilots can accept a posting, but only the first to complete it gets paid.');
    expect(help).toContain('deliver_item');
    expect(help).toContain('kill_player');
    expect(help).toContain('Hunt Kestrel');
    expect(help).toContain('--payload-json');
    expect(help).toContain('Intel Center');
    expect(help).toContain('spacemolt faction post_mission');
    expect(help).not.toContain('spacemolt faction_post_mission');
  });

  test('facility_set_description is curated on the facility group', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions.set_description;
    const config = action?.config;
    expect(action?.displayName).toBe('facility set_description');
    expect(config?.route).toEqual({
      tool: 'spacemolt_facility',
      action: 'facility_set_description',
      method: 'POST',
    });
    expect(config?.required).toEqual(['facility_id']);
    expect(config?.description).toContain('custom description');

    const help = captureHelp(action?.displayName || 'facility set_description');
    expect(help).toContain('facility_id');
    expect(help).toContain('4000');
  });

  test('faction_personnel is curated on the faction group', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.personnel;
    const config = action?.config ?? COMMANDS.faction_personnel;
    expect(action?.displayName).toBe('faction personnel');
    expect(action?.command).toBe('faction_personnel');
    expect(COMMANDS.faction_personnel).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.faction_personnel).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.ship_faction_personnel).toBeUndefined();
    expect(config?.route).toEqual({
      tool: 'spacemolt_ship',
      action: 'faction_personnel',
      method: 'POST',
    });
    expect(config?.route.defaults).toBeUndefined();
    expect(config?.aliases).toEqual({ action: 'personnel_action' });
    expect(config?.args).toEqual(['personnel_action']);
    expect(config?.example).toBe('spacemolt faction personnel status');
    expect(config?.seeAlso).toEqual([
      'recruit_personnel',
      'treat_personnel',
      'transfer_personnel',
      'faction_garages',
      'get_guide',
    ]);
    expect(config?.description).not.toContain('v1');
    expect(config?.description).not.toContain('personnel_action (legacy');
    expect(config?.schema?.fit_crew?.description).toBeTruthy();
    expect(config?.schema?.personnel_action?.enum).toEqual(['status', 'recruit', 'deposit', 'withdraw']);

    const help = captureHelp(action?.displayName || 'faction personnel');
    expect(help).toContain('spacemolt faction personnel status');
    expect(help).not.toContain('spacemolt faction_personnel');
    expect(help).toContain('personnel_action');
    expect(help).toContain('ManageTreasury');
    expect(help).toContain('faction garages');
    expect(help).toContain('get_guide');
    expect(help).toContain(
      'See also: recruit_personnel, treat_personnel, transfer_personnel, faction garages, get_guide',
    );
    expect(help).not.toContain('See also: faction_personnel');
    expect(help).not.toContain('legacy docs');
  });

  test('faction_espionage is curated on the faction group', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.espionage;
    const config = action?.config;
    expect(action?.displayName).toBe('faction espionage');
    expect(config?.route).toEqual({
      tool: 'spacemolt_intel',
      action: 'espionage',
      method: 'POST',
    });
    expect(config?.description).toContain('Espionage HQ');

    const help = captureHelp(action?.displayName || 'faction espionage');
    expect(help).toContain('Espionage HQ');
    expect(help).toContain('docked');
  });

  test('faction edit help sets the unpaid-fine docking policy', () => {
    const description =
      "Update faction description, charter, colors, and the unpaid-fine docking policy. The leader can change every field. Other members need manage_roles for the description, charter, and colors, and manage_bases for deny_docking_unpaid_fines. True denies docking at all of the faction's stations for open fines owed to it in any system. An explicit treaty docking grant or active freight access still applies. False turns the policy off. Omit the field to keep the current policy. The client does not check the office or the permission, and it does not refuse the call (gameserver 0.791.0).";
    const usage = '[description] [charter] [primary_color] [secondary_color] [deny_docking_unpaid_fines=true/false]';
    const generatedDescription =
      'Deny docking at all your stations for open fines owed to your faction. Requires the leader or manage_bases. False disables the restriction (default). Omit to leave unchanged.';
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions.edit?.config;
    expect(config?.usage).toBe(usage);
    expect(config?.description).toBe(description);
    expect(COMMANDS.faction_edit?.description).toBe(description);
    expect(CURATED_COMMAND_DESCRIPTIONS.faction_edit).toBe(description);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.faction_edit?.description).toBe(description);
    expect(config?.args).toEqual([
      'description',
      'charter',
      'primary_color',
      'secondary_color',
      'deny_docking_unpaid_fines',
    ]);
    expect(config?.example).toContain('description=');
    expect(config?.example).toContain('primary_color=');
    expect(config?.example).toContain('deny_docking_unpaid_fines=true');
    const generated =
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_faction_admin/edit']?.schema?.deny_docking_unpaid_fines;
    expect(generated?.type).toBe('boolean');
    expect(generated?.description).toBe(generatedDescription);
    expect(config?.schema?.deny_docking_unpaid_fines).toEqual(generated);
    for (const toggle of [
      'ally_fuel_access',
      'ally_facility_access',
      'ally_intel_opt_out',
      'ally_battle_opt_out',
      'ally_shipyard_access',
    ]) {
      expect(config?.usage).not.toContain(toggle);
      expect(config?.description).not.toContain(toggle);
      expect(config?.example).not.toContain(toggle);
      expect(config?.schema?.[toggle]).toBeUndefined();
    }
    expect(Object.keys(config?.schema ?? {}).sort()).toEqual([
      'charter',
      'deny_docking_unpaid_fines',
      'description',
      'primary_color',
      'secondary_color',
    ]);

    const help = captureHelp('faction edit');
    expect(help).toContain(usage);
    expect(help).toContain(description);
    expect(help).toContain(generatedDescription);
    expect(help).toContain('does not check the office or the permission');
    expect(help).toContain('does not refuse the call');
    expect(help).not.toContain('ally_fuel_access');
    expect(help).not.toContain('ally_facility_access');
    expect(help).not.toContain('ally_intel_opt_out');
    expect(help).not.toContain('ally_battle_opt_out');
    expect(help).not.toContain('ally_shipyard_access');

    const denied = parseArgs(['faction_edit', 'deny_docking_unpaid_fines=false'], {
      registry: internalCommandRegistry,
    });
    expect(denied).toEqual({
      ok: true,
      command: 'faction_edit',
      payload: { deny_docking_unpaid_fines: 'false' },
    });
    if (!denied.ok) throw new Error('faction edit should accept deny_docking_unpaid_fines=false');
    expect(convertPayloadTypes(denied.payload, 'faction_edit', internalCommandRegistry)).toEqual({
      deny_docking_unpaid_fines: false,
    });
    expect(parseArgs(['faction_edit', 'description=Hello'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'faction_edit',
      payload: { description: 'Hello' },
    });
  });

  test('faction fine commands are curated from the operations', () => {
    const cases = [
      {
        command: 'faction_get_fines',
        action: 'get_fines',
        helpName: 'faction get_fines',
        route: 'POST /api/v2/spacemolt_faction/get_fines',
        args: ['issued', 'page'],
        required: undefined,
        usage: '[issued=true/false] [page=...]',
        synopsis: 'faction get_fines [issued=true/false] [page=...]',
        phrases: [
          'personal fines and, for diplomats and treasury officers, incoming treaty demands',
          "issued=true still lists your faction's outgoing notices",
          'still needs issue_fines',
          'treaty object is a faction treasury demand',
          'Player and officer IDs can be empty on a crew notice',
          'Page numbers start at 1',
          '50 notices per page',
          'newest first',
          'Open notices stay until settled',
          'Closed notices stay for seven days',
          'A fine never proves a violation',
        ],
      },
      {
        command: 'faction_issue_fine',
        action: 'issue_fine',
        helpName: 'faction issue_fine',
        route: 'POST /api/v2/spacemolt_faction/issue_fine',
        args: ['player_id', 'system_id', 'law', 'alleged_at'],
        required: ['player_id', 'system_id', 'law'],
        usage: '<player_id> <system_id> <law> [alleged_at=...]',
        synopsis: 'faction issue_fine <player_id> <system_id> <law> [alleged_at=...]',
        phrases: [
          'Requires issue_fines',
          'player_id is a pilot ID, a username, or a crew-prefixed treaty party ID such as crew:pirate_voss',
          'system_id is a charted system ID or name',
          'murder, aggression, piracy, mine_placement, entry, extraction, fleet_passage, contraband, hunting, or livestock',
          'RFC3339 time in the past 24 hours',
          'required for a crew',
          'stays optional for a pilot',
          'omitting it means now',
          'published amount',
          'Payment is voluntary',
          'one notice per issuing faction per UTC hour',
          'one-minute cooldown',
          'does not say whether the allegation is true',
        ],
      },
      {
        command: 'faction_pay_fine',
        action: 'pay_fine',
        helpName: 'faction pay_fine',
        route: 'POST /api/v2/spacemolt_faction/pay_fine',
        args: ['fine_id'],
        required: ['fine_id'],
        usage: '<fine_id>',
        synopsis: 'faction pay_fine <fine_id>',
        phrases: [
          'fine_id from get_fines',
          'A personal fine debits the caller',
          'debits the faction treasury and needs manage_treasury',
          'needs no docking',
          'waits until battle or transit ends',
          'its fine restriction ends',
          'Other docking rules still apply',
          'no permit or safe passage',
          'never debits the wallet',
          'closes only personal fines',
          'Missing the deadline can end protection',
          'Late payment leaves the treaty closed',
        ],
      },
      {
        command: 'faction_waive_fine',
        action: 'waive_fine',
        helpName: 'faction waive_fine',
        route: 'POST /api/v2/spacemolt_faction/waive_fine',
        args: ['fine_id'],
        required: ['fine_id'],
        usage: '<fine_id>',
        synopsis: 'faction waive_fine <fine_id>',
        phrases: [
          'Requires issue_fines',
          'issued=true',
          'waive an outgoing fine',
          'without moving credits or earning control',
          'manage_diplomacy requests review',
          'a valid demand keeps its deadline',
        ],
      },
    ] as const;

    const full = captureFullHelp();
    const generatedIndex = full.indexOf('Generated API Commands');
    const generated = generatedIndex === -1 ? '' : full.slice(generatedIndex);

    for (const entry of cases) {
      const description = CURATED_COMMAND_DESCRIPTIONS[entry.command];
      if (!description) throw new Error(`${entry.command} missing description`);
      const config = BUNDLED_COMMAND_REGISTRY.commandGroups.faction?.actions[entry.action]?.config;
      const generatedRoute = GENERATED_API_ROUTES[entry.route];
      expect(description, entry.command).toBeTruthy();
      expect(COMMANDS[entry.command]?.description, entry.command).toBe(description);
      expect(FACTION_SOCIAL_COMMAND_OVERRIDES[entry.command]?.description, entry.command).toBeUndefined();
      expect(config?.description, entry.command).toBe(description);
      expect(config?.category, entry.command).toBe('Factions');
      expect(config?.category, entry.command).not.toBe('Generated API');
      expect(BUNDLED_COMMAND_REGISTRY.commands[entry.command], entry.command).toBeUndefined();
      expect(config?.args, entry.command).toEqual([...entry.args]);
      expect(config?.required, entry.command).toEqual(entry.required === undefined ? undefined : [...entry.required]);
      expect(config?.usage, entry.command).toBe(entry.usage);
      expect(config?.route, entry.command).toEqual(generatedRoute?.route);
      expect(config?.schema, entry.command).toEqual(generatedRoute?.schema);
      expect(description, entry.command).not.toContain('`');
      expect(description, entry.command).toContain('does not check the permission');
      expect(description, entry.command).toContain('does not refuse the call');
      expect(description, entry.command).toContain('The server message prints as sent');
      expect(description, entry.command).not.toContain('proves an offense');
      expect(description, entry.command).not.toContain('from your wallet');
      expect(description, entry.command).not.toContain('writes off all');
      expect(description, entry.command).not.toContain('pilot ID or username');
      expect(description, entry.command).not.toContain('alleged_at is an optional');
      expect(description, entry.command).toContain('does not choose the wallet');
      expect(description, entry.command).toContain('does not add a crew: prefix');
      expect(description, entry.command).toContain('does not decide that a claim is verified');
      expect(description, entry.command).toContain('treaty block for that fine_id');
      for (const phrase of entry.phrases) expect(description, `${entry.command} ${phrase}`).toContain(phrase);

      const help = captureHelp(entry.helpName);
      expect(help, entry.command).toContain(description);
      expect(help, entry.command).toContain(entry.usage);
      expect(help, entry.command).not.toContain('`');
      expect(full, entry.command).toContain(entry.synopsis);
      expect(generated, entry.command).not.toContain(entry.helpName);
    }

    expect(full).toContain(
      'faction get_fines [issued=true/false] [page=...]  Personal fines, plus treaty demands for diplomats and treasury officers',
    );
    expect(full).toContain(
      'faction issue_fine <player_id> <system_id> <law> [alleged_at=...]  Notice a pilot, or a crew-prefixed treaty party',
    );
    expect(full).toContain('faction pay_fine <fine_id>     Pay a personal fine, or a treaty demand from the treasury');
    expect(full).toContain(
      'faction waive_fine <fine_id>   Waive an outgoing notice, or request review of a treaty demand',
    );
    expect(full).not.toContain('Pay a notice from your wallet');
    expect(full).not.toContain('Close an outgoing notice without moving credits');

    expect(GENERATED_API_ROUTES['POST /api/v2/spacemolt_faction/issue_fine']?.schema?.law?.enum).toEqual([
      'entry',
      'extraction',
      'murder',
      'piracy',
      'mine_placement',
      'contraband',
      'hunting',
      'livestock',
      'fleet_passage',
      'aggression',
    ]);
    const issueFine = CURATED_COMMAND_DESCRIPTIONS.faction_issue_fine ?? '';
    expect(issueFine).not.toContain('max_guns');
    expect(issueFine).not.toContain('cargo');
    expect(issueFine).not.toContain('species');
    expect(issueFine).not.toContain('all_wild');
    expect(issueFine).not.toContain('brands');
    const issued = parseArgs(['faction_get_fines', 'issued=false', 'page=1'], { registry: internalCommandRegistry });
    expect(issued).toEqual({ ok: true, command: 'faction_get_fines', payload: { issued: 'false', page: '1' } });
    if (!issued.ok) throw new Error('faction get_fines should accept issued and page');
    expect(convertPayloadTypes(issued.payload, 'faction_get_fines', internalCommandRegistry)).toEqual({
      issued: false,
      page: 1,
    });
  });

  test('facility production commands have curated routes and help', () => {
    const expected: Record<
      string,
      { group: GroupedCommandName; actionName: string; action: string; args: string[]; help: string }
    > = {
      job_add: {
        group: 'facility',
        actionName: 'job_add',
        action: 'job_add',
        args: ['facility_id', 'recipe_id', 'quantity', 'direction', 'deliver_to', 'source'],
        help: 'Queue production work',
      },
      job_list: {
        group: 'facility',
        actionName: 'job_list',
        action: 'job_list',
        args: ['facility_id'],
        help: 'List queued production jobs',
      },
      job_cancel: {
        group: 'facility',
        actionName: 'job_cancel',
        action: 'job_cancel',
        args: ['job_id'],
        help: 'Cancel queued facility jobs',
      },
      dismantle: {
        group: 'facility',
        actionName: 'dismantle',
        action: 'dismantle',
        args: ['facility_id'],
        help: 'Dismantle a facility',
      },
      faction_dismantle: {
        group: 'faction',
        actionName: 'dismantle',
        action: 'faction_dismantle',
        args: ['facility_id'],
        help: 'Dismantle a faction facility',
      },
      job_reorder: {
        group: 'facility',
        actionName: 'job_reorder',
        action: 'job_reorder',
        args: ['facility_id', 'job_id', 'position'],
        help: 'Move a queued facility job',
      },
      set_output_price: {
        group: 'facility',
        actionName: 'set_output_price',
        action: 'set_output_price',
        args: ['facility_id', 'price'],
        help: 'Set the rental price renters pay',
      },
      set_access: {
        group: 'facility',
        actionName: 'set_access',
        action: 'set_access',
        args: ['facility_id', 'access'],
        help: 'Open or close a facility',
      },
    };

    for (const expectation of Object.values(expected)) {
      const action = BUNDLED_COMMAND_REGISTRY.commandGroups[expectation.group]?.actions[expectation.actionName];
      const config = action?.config;
      expect(config?.category).toBe('Facilities');
      expect(config?.route).toEqual({
        tool: 'spacemolt_facility',
        action: expectation.action,
        method: 'POST',
      });
      expect(config?.args).toEqual(expectation.args);
      expect(captureHelp(action?.displayName || `${expectation.group} ${expectation.actionName}`)).toContain(
        expectation.help,
      );
    }

    const facilityActions = BUNDLED_COMMAND_REGISTRY.commandGroups.facility?.actions;
    const jobList = facilityActions?.job_list?.config;
    expect(jobList?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.facility_job_list);
    expect(jobList?.description).toContain('workshop:<player_id>:<base_id>');
    expect(jobList?.description).toContain('lists only your jobs there');
    expect(jobList?.description).toContain('does not require the id to match workshop:');
    expect(jobList?.description).toContain('does not reject other ids');
    expect(jobList?.description).toContain('does not build the id');
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.facility_job_list?.schemaExtensions).toBeUndefined();
    expect(jobList?.schema?.facility_id?.description).toContain(
      "job_list' (also accepts your own Station Workshop id workshop:<player_id>:<base_id>)",
    );
    const jobListHelp = captureHelp(facilityActions?.job_list?.displayName || 'facility job_list');
    expect(jobListHelp).toContain('workshop:<player_id>:<base_id>');
    expect(jobListHelp).toContain('lists only your jobs there');
    expect(jobListHelp).toContain('does not reject other ids');
    expect(jobListHelp).toContain('pause_reason');
    expect(jobListHelp).toContain('fuel_empty is not enough fuel in the tank the job draws from');
    expect(jobListHelp).toContain('not_active also covers a specialist line without its supplied station role');
    expect(jobListHelp).toContain('in_battle also pauses an Orbital Transfer Engine while its station is in a battle');
    expect(jobListHelp).toContain('storage_full is the storage-cap wait');
    expect(jobListHelp).toContain('nothing is lost, output stays unproduced, and the job resumes when there is room');
    expect(jobListHelp).toContain('Items already over the cap stay.');
    expect(jobListHelp).toContain('does not read the cap');
    expect(jobListHelp).toContain('does not refuse the craft');
    expect(jobListHelp).toContain('does not resume it locally');
    expect(jobListHelp).toContain('not_active');
    expect(jobListHelp).toContain('pilot_action');
    expect(jobListHelp).toContain('cargo_full');
    expect(facilityActions?.job_add?.config.usage).toContain('faction:<bucket>');
    expect(facilityActions?.job_add?.config.usage).toContain('items=JSON');
    expect(facilityActions?.job_add?.config.usage).toContain('package_id');
    expect(facilityActions?.job_add?.config.usage).toContain('label');
    expect(facilityActions?.job_add?.config.usage).toContain('target=');
    expect(facilityActions?.job_add?.config.usage).toContain(
      'target=storage|cargo|faction|faction:<bucket>|poi:<POI ID>|angle:<0-359>',
    );
    expect(facilityActions?.job_add?.config.required ?? []).not.toContain('target');
    expect(facilityActions?.job_add?.config.schema?.target?.description).toContain(
      'Package job_add output destination',
    );
    expect(facilityActions?.job_add?.config.schema?.target?.description).toContain(
      'For a job at an Orbital Transfer Engine, target=poi:<POI ID> is the POI in this system each run moves the station toward.',
    );
    expect(facilityActions?.job_add?.config.schema?.target?.description).toContain(
      'target=angle:<0-359> turns the station around its anchor POI (0 is +x, 90 is +y).',
    );
    expect(facilityActions?.job_add?.config.schema?.target?.description).toContain(
      'poi:<POI ID> is not required for other jobs',
    );
    expect(facilityActions?.job_add?.config.schema?.target?.description).not.toContain('orbital_transfer_burn');
    expect(facilityActions?.job_add?.config.description).toContain('pack_package');
    expect(facilityActions?.job_add?.config.schema?.deliver_to?.description).toContain('faction:<bucket');
    expect(facilityActions?.job_add?.config.schema?.source?.description).toContain('deliver_to');
    expect(facilityActions?.job_add?.config.schema?.source?.description).toContain('cargo');
    expect(facilityActions?.job_add?.config.schema?.items?.type).toBe('array');
    expect(facilityActions?.job_add?.config.schema?.package_id?.type).toBe('string');
    expect(facilityActions?.job_add?.config.schema?.target?.type).toBe('string');
    expect(facilityActions?.job_add?.config.seeAlso).toContain('craft');
    expect(facilityActions?.job_add?.config.seeAlso).toContain('inspect');
    const jobAddHelp = captureHelp(facilityActions?.job_add?.displayName || 'facility job_add');
    expect(jobAddHelp).toContain('faction:<bucket>');
    expect(jobAddHelp).toContain('deliver_to');
    expect(jobAddHelp).toContain('source');
    expect(jobAddHelp).toContain('pack_package');
    expect(jobAddHelp).toContain('package_id');
    expect(jobAddHelp).toContain('items');
    expect(jobAddHelp).toContain('target');
    expect(jobAddHelp).toContain('poi:<POI ID>');
    expect(jobAddHelp).toContain('angle:<0-359>');
    expect(jobAddHelp).toContain('Orbital Transfer Engine');
    expect(jobAddHelp).not.toContain('orbital_transfer_burn');
    expect(jobAddHelp).not.toContain('military fuel');
    expect(facilityActions?.job_add?.config.description).toContain("someone else's fuel facility");
    expect(facilityActions?.job_add?.config.description).toContain('public rental or ally access');
    expect(facilityActions?.job_add?.config.description).toContain('no_fuel_bunker');
    expect(facilityActions?.job_add?.config.description).toContain('auto-routing skips that facility');
    expect(facilityActions?.job_add?.config.description).toContain('only your own rented job pauses');
    expect(jobAddHelp).toContain("someone else's fuel facility");
    expect(jobAddHelp.split('no_fuel_bunker').length - 1).toBe(1);
    expect(jobAddHelp.split('only your own rented job pauses').length - 1).toBe(1);
    expect(facilityActions?.job_add?.config.schema?.direction?.enum).toEqual(['forward', 'reverse']);
    expect(facilityActions?.job_cancel?.config.schema?.job_ids?.type).toBe('array');
    expect(captureHelp(facilityActions?.job_cancel?.displayName || 'facility job_cancel')).toContain('job_ids');
    expect(facilityActions?.transfer?.config.schema?.direction?.enum).toEqual(['to_faction', 'to_player']);

    const setOutputPrice = facilityActions?.set_output_price?.config;
    expect(setOutputPrice?.description).toMatch(/package/i);
    expect(setOutputPrice?.description).toMatch(/Logistics|once-per-package/i);
    expect(captureHelp(facilityActions?.set_output_price?.displayName || 'facility set_output_price')).toMatch(
      /package/i,
    );

    const jobReorder = facilityActions?.job_reorder?.config;
    expect(jobReorder?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.facility_job_reorder);
    expect(jobReorder?.description).toContain('as job_list shows it');
    expect(jobReorder?.description).toContain('0 runs first');
    expect(jobReorder?.description).toContain('including 0');
    expect(jobReorder?.description).toContain('does not renumber it');
    expect(jobReorder?.description).not.toContain('1-based');
    expect(jobReorder?.description).not.toMatch(/maximum/i);
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.facility_job_reorder?.schemaExtensions).toBeUndefined();
    expect(jobReorder?.schema?.position?.description).toBe(
      "New queue position for 'job_reorder', as job_list shows it. 0 runs first.",
    );
    expect(jobReorder?.schema?.position?.maximum).toBeUndefined();
    expect(jobReorder?.schema?.position?.minimum ?? 0).toBe(0);
    expect(jobReorder?.example).toBe('spacemolt facility_job_reorder facility-1 job-1 0');
    const jobReorderHelp = captureHelp(facilityActions?.job_reorder?.displayName || 'facility job_reorder');
    expect(jobReorderHelp).toContain(
      'Move a queued facility job to a new position, as job_list shows it. 0 runs first.',
    );
    expect(jobReorderHelp).toContain("New queue position for 'job_reorder', as job_list shows it. 0 runs first.");
    expect(jobReorderHelp).toContain('including 0');
    expect(jobReorderHelp).toContain('does not renumber it');
    expect(jobReorderHelp).not.toContain('1-based');
  });

  test('stale commands removed from the v2 API are not advertised', () => {
    for (const command of ['facility_toggle', 'faction_facility_toggle', 'configure_recycler', 'get_ships']) {
      expect(COMMANDS[command]).toBeUndefined();
      expect(BUNDLED_COMMAND_REGISTRY.allCommands[command]).toBeUndefined();
    }

    const help = captureFullHelp();
    expect(help).not.toContain('facility_toggle');
    expect(help).not.toContain('faction_facility_toggle');
    expect(help).not.toContain('configure_recycler');
    expect(help).not.toContain('get_ships');
  });

  test('chat help advertises quoted messages and explicit content', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.chat;
    expect(config?.usage).toContain('"message"');
    expect(config?.usage).toContain('--content');
    expect(config?.description).toContain('Quote messages with spaces');
    expect(config?.usage).toContain('crew:pirate_voss');
    expect(config?.description).toContain('a player ID, a username, or a crew address such as crew:pirate_voss');
    expect(config?.description).toContain('does not sign a treaty');
    expect(config?.description).toContain('does not resolve a crew: address as a player');
    expect(config?.description).toContain('unknown crew address is sent as given');
    expect(config?.description).not.toContain('pirate_kael');

    const help = captureHelp('chat');
    expect(help).toContain('"message"');
    expect(help).toContain('--content');
    expect(help).toContain('Quote messages with spaces');
    expect(help).toContain('crew:pirate_voss');
    expect(help).toContain('does not sign a treaty');
    expect(help).toContain(
      'Player ID, username or crew address such as crew:pirate_voss (required when channel=private)',
    );
  });

  test('buy help advertises storage delivery as the default and cargo as an override', () => {
    const hazmatInstantFill =
      'A hazardous instant fill goes to station storage when the ship has no hazmat cargo module.';
    const config = BUNDLED_COMMAND_REGISTRY.commands.buy;
    expect(config?.route.defaults).toMatchObject({ deliver_to: 'storage' });
    expect(config?.usage).toContain('[delivery=cargo|storage]');
    expect(config?.aliases).toMatchObject({ delivery: 'deliver_to' });
    expect(COMMANDS.buy?.description).toContain(hazmatInstantFill);
    expect(COMMANDS.buy?.description).toContain(
      "An instant fill pays the empire's sales tax on each unit, except at a pirate stronghold or a player station",
    );
    expect(COMMANDS.buy?.description).toContain('order_limit');
    expect(COMMANDS.buy?.description).toContain('auto_list escrows that same charge');
    expect(COMMANDS.buy?.description).toContain('delivery=cargo');
    expect(COMMANDS.buy?.schema?.deliver_to?.description).toContain('CLI default is storage');
    expect(COMMANDS.buy?.schema?.deliver_to?.description).toContain('delivery=cargo');
    expect(COMMANDS.buy?.schema?.deliver_to?.description).toContain(hazmatInstantFill);
    expect(config?.schema?.deliver_to?.description).toContain('CLI default is storage');

    const help = captureHelp('buy');
    expect(help).toContain('delivery -> deliver_to');
    expect(help).toContain('deliver_to (cargo|storage)');
    expect(help).toContain('CLI default is storage');
    expect(help).toContain('delivery=cargo');
    expect(help).toContain('deliver_to=storage');
    expect(help).toContain(hazmatInstantFill);
    expect(help).toContain(
      "An instant fill pays the empire's sales tax on each unit, except at a pirate stronghold or a player station",
    );
    expect(help).toContain('order_limit');
    expect(help).toContain('storage');
    expect(help).not.toContain('view_storage');
    for (const text of [COMMANDS.buy?.description ?? '', COMMANDS.buy?.schema?.deliver_to?.description ?? '']) {
      expect(text).not.toContain('not the hold');
      expect(text).not.toContain('not your cargo');
    }
  });

  test('create_buy_order help states a hazardous instant fill goes to station storage', () => {
    const hazmatInstantFill =
      'A hazardous instant fill goes to station storage when the ship has no hazmat cargo module.';
    const config = COMMANDS.market_create_buy_order;
    const generatedDeliverTo =
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_market/create_buy_order']?.schema?.deliver_to?.description ?? '';
    const fieldDescription = config?.schema?.deliver_to?.description ?? '';

    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.market_create_buy_order?.description).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.market_create_buy_order).toBe(config?.description);
    expect(config?.description?.startsWith('Place a buy offer on the station exchange')).toBe(true);
    expect(config?.description).toContain(hazmatInstantFill);
    expect(generatedDeliverTo).toContain("'cargo' (default)");
    expect(fieldDescription.startsWith(generatedDeliverTo)).toBe(true);
    expect(fieldDescription).toContain("'cargo' (default)");
    expect(fieldDescription).toContain(hazmatInstantFill);
    expect(config?.schema?.deliver_to?.type).toBe('string');
    expect(config?.schema?.deliver_to?.enum).toEqual(['cargo', 'storage']);
    expect(config?.route.defaults?.deliver_to).toBeUndefined();
    expect(config?.usage).toBe(
      '<item_id_or_cached_name> <quantity> <price_each> [deliver_to=cargo|storage]  (place a buy offer)',
    );

    const help = captureHelp('market create_buy_order');
    expect(help).toContain(hazmatInstantFill);
    expect(help).toContain("'cargo' (default)");

    for (const text of [
      config?.description ?? '',
      fieldDescription,
      COMMANDS.buy?.description ?? '',
      COMMANDS.buy?.schema?.deliver_to?.description ?? '',
    ]) {
      expect(text).toContain(hazmatInstantFill);
      expect(text).not.toContain('not the hold');
      expect(text).not.toContain('not your cargo');
    }

    expect(COMMANDS.faction_create_buy_order?.description).not.toContain('hazmat');
    expect(COMMANDS.market_create_sell_order?.description).not.toContain('hazmat');
    expect(COMMANDS.sell?.description).not.toContain('hazmat');
    expect(COMMANDS.market_create_buy_order?.description).not.toContain("empire's sales tax on each unit");
    expect(COMMANDS.market_create_buy_order?.description).toContain('There is no listing fee.');
    expect(COMMANDS.market_create_buy_order?.description).toContain('order_limit');
    expect(COMMANDS.market_create_sell_order?.description).toContain('There is no listing fee.');
    expect(COMMANDS.market_create_sell_order?.description).toContain('order_limit');
    expect(COMMANDS.market_create_sell_order?.description).toContain('including 0');
  });

  test('sell help states cargo first, then docked-station storage', () => {
    const usage =
      '<item_id_or_cached_name> <quantity> [auto_list=true]  (cargo first, then docked-station storage; use get_cargo or storage view to cache items)';
    const description =
      'Sell items from cargo first, then from your station storage at the docked station. A short cargo hold is not a stop when that storage has the rest. Gameserver 0.640.0 no longer returns insufficient_items for that cargo-short case, so a script that used the error as a cargo-short stop will sell storage stock too. Use get_cargo or storage view for item IDs, cached names, and quantities. Instant fills pay no fee. auto_list lists unsold items at the average fill price and pays no listing fee. A pilot can hold at most 1000 open personal orders at one station, buy and sell together. At the limit a new order fails with order_limit, and existing orders stay. SellResponse has no tax field, and no tax line is printed.';
    const related = ['get_cargo', 'storage_view', 'market_view'];
    const config = COMMANDS.sell;

    expect(config?.usage).toBe(usage);
    expect(config?.description).toBe(description);
    expect(config?.discoverWith).toEqual(related);
    expect(config?.seeAlso).toEqual(related);
    expect(config?.example).toBe('spacemolt sell iron 50');
    expect(CORE_COMMAND_OVERRIDES.sell?.schemaExtensions).toBeUndefined();
    expect(config?.schema).toEqual(GENERATED_API_ROUTES['POST /api/v2/spacemolt/sell']?.schema);
    expect(config?.description).not.toContain('hazmat');

    const help = captureHelp('sell');
    expect(help).toContain('Sell items from cargo first, then from your station storage at the docked station.');
    expect(help).toContain('pays no listing fee');
    expect(help).toContain('order_limit');
    expect(help).toContain('insufficient_items');
    expect(help).toContain('spacemolt storage view');
    expect(help).not.toContain('Sell cargo items');
    expect(help).not.toContain('storage_view');
  });

  test('drone unload help returns one bay drone or every in-bay drone', () => {
    const description =
      "Return a drone from your bay back to cargo. unload reaches only the current ship's bay. One drone, or all=true, returns each drone's hold with the drone, and both must fit. all=true returns every in-bay drone in one tick. A drone that does not fit with its hold is skipped when all=true. A drone id returns that one drone. The client does not measure cargo, does not list the hold, and does not refuse the call. The client does not check the bay and does not skip locally. The server message prints as sent (gameserver 0.803.1 and 0.816.1).";
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.drone?.actions.unload?.config;
    expect(BUNDLED_COMMAND_REGISTRY.commands.unload_drone).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.drone_unload).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.drone_unload).toBe(description);
    expect(config?.description).toBe(description);
    expect(config?.usage).toBe('[drone_id] [all=true]');
    expect(config?.required).toBeUndefined();
    expect(config?.args).toEqual(['drone_id']);
    expect(config?.schema?.all?.type).toBe('boolean');
    expect(config?.schema?.all?.description).toBe(
      'Set to true to return every in-bay drone, with its hold, to cargo in a single tick. Drones that do not fit in cargo with their hold are skipped.',
    );
    expect(config?.description).toContain('both must fit');
    expect(config?.description).not.toContain('drone_id and all');

    const help = captureHelp('drone unload');
    expect(help).toContain(description);
    expect(help).toContain('spacemolt drone unload [drone_id] [all=true]');
    expect(help).toContain('all=true returns every in-bay drone in one tick');
    expect(help).toContain("returns each drone's hold with the drone");
    expect(help).toContain('both must fit');
    expect(help).toContain('A drone that does not fit with its hold is skipped when all=true.');
    expect(help).toContain('A drone id returns that one drone.');
    expect(help).toContain('does not measure cargo');
    expect(help).toContain('does not list the hold');
    expect(help).toContain('does not skip locally');
    expect(help).toContain("unload reaches only the current ship's bay");
    expect(help).toContain('does not refuse the call');
    expect(help).toContain('The server message prints as sent');
    expect(help).toContain('with its hold');
    expect(help).not.toContain('drone_in_other_ship');
    expect(description).not.toContain('bay_full');
    expect(help).not.toContain('<drone_id>');
    expect(help).not.toContain('unload_drone');
    expect(help).not.toContain('drone_id and all');

    expect(parseArgs(['drone_unload'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'drone_unload',
      payload: {},
    });
    expect(parseArgs(['drone_unload', 'drone_1'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'drone_unload',
      payload: { drone_id: 'drone_1' },
    });
    expect(normalizeParsedPayload('drone_unload', { drone_id: 'drone_1' }, internalCommandRegistry)).toEqual({
      id: 'drone_1',
    });
    expect(parseArgs(['drone_unload', 'all=true'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'drone_unload',
      payload: { all: 'true' },
    });
    expect(convertPayloadTypes({ all: 'true' }, 'drone_unload', internalCommandRegistry)).toEqual({ all: true });
  });

  test('drone deploy help advertises bulk deploy mode', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.drone?.actions.deploy?.config;
    expect(BUNDLED_COMMAND_REGISTRY.commands.deploy_drone).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.drone_deploy).toBeUndefined();
    expect(config?.usage).toContain('[all=true]');
    expect(config?.schema?.all?.description).toContain('deploy every in-bay drone');

    const help = captureHelp('drone deploy');
    expect(help).toContain('[all=true]');
    expect(help).toContain('deploy every in-bay drone');
    expect(help).toContain('spacemolt drone deploy');
    expect(help).not.toContain('deploy_drone');
    expect(config?.description).toContain("deploy reaches only the current ship's bay");
    expect(config?.description).toContain('does not check the bay and does not refuse the call');
    expect(config?.description).toContain('The server message prints as sent');
    expect(config?.description).not.toContain('drone_in_other_ship');
    const recall = BUNDLED_COMMAND_REGISTRY.commandGroups.drone?.actions.recall?.config;
    expect(recall?.description).toContain("recall needs room in the current ship's bay");
    expect(recall?.description).toContain('does not check the bay and does not refuse the call');
    expect(recall?.description).toContain('The server message prints as sent');
    expect(recall?.description).not.toContain('bay_full');
    expect(recall?.description).not.toContain('drone_in_other_ship');
    expect(captureHelp('drone recall')).toContain("recall needs room in the current ship's bay");
  });

  test('drone upload help documents MOVE/at() POI or station base IDs', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commandGroups.drone?.actions.upload?.config;
    expect(BUNDLED_COMMAND_REGISTRY.commands.upload_drone).toBeUndefined();
    expect(config?.usage).toBe('<drone_id> <script>');
    expect(config?.description).toBe(
      'Upload a DroneLang script to a drone. MOVE and at() accept a POI ID or that station\'s base ID (same system only). At MOVE time, an uncharted hidden POI acts like an id that does not exist. That failure is often silent, and this upload does not report it. enemy_nearby() and ATTACK "nearest" skip defense-pact partners and fleet mates. The client does not evaluate the script and does not decide who is a partner. MINE collects gas, ice, or radioactive ore from the deposits at the drone\'s POI. gas_harvester_drone takes only gas, ice_harvester_drone takes only ice, and rad_harvester_drone takes only radioactive ore. A mining drone still takes ore only. The client does not check the drone type, does not rewrite the script, and does not refuse the upload. ' +
        STARTER_SHIP_DRONE_HELP +
        ' ' +
        SCOUT_DRONE_SUBSCRIBE_HELP,
    );
    expect(config?.description).toContain(STARTER_SHIP_DRONE_HELP);
    expect(config?.description).toContain(SCOUT_DRONE_SUBSCRIBE_HELP);
    expect(config?.description).toContain('including ATTACK and repair');
    expect(config?.description).toContain('nearest skips pilots they cannot attack');
    expect(config?.description).toContain('does not rewrite the script and does not refuse the upload');
    expect(config?.description).not.toContain('faction mate');
    expect(config?.description).not.toContain('rejected');
    expect(config?.description).not.toContain('invalid_poi');
    expect(config?.description).not.toContain('not_found');
    expect(config?.example).toBe('spacemolt drone upload <drone_id> "IF enemy_nearby() THEN MOVE"');
    expect(config?.schema?.text?.description).toContain('max 2000 chars');
    expect(config?.schema?.text?.description).toContain('Pass empty string to clear');

    const help = captureHelp('drone upload');
    expect(help).toContain("MOVE and at() accept a POI ID or that station's base ID (same system only).");
    expect(help).toContain('At MOVE time, an uncharted hidden POI acts like an id that does not exist.');
    expect(help).toContain('enemy_nearby() and ATTACK "nearest" skip defense-pact partners and fleet mates.');
    expect(help).toContain('The client does not evaluate the script and does not decide who is a partner.');
    expect(help).toContain("MINE collects gas, ice, or radioactive ore from the deposits at the drone's POI.");
    expect(help).toContain(
      'gas_harvester_drone takes only gas, ice_harvester_drone takes only ice, and rad_harvester_drone takes only radioactive ore.',
    );
    expect(help).toContain('A mining drone still takes ore only.');
    expect(help).toContain(
      'The client does not check the drone type, does not rewrite the script, and does not refuse the upload.',
    );
    expect(help).toContain(STARTER_SHIP_DRONE_HELP);
    expect(help).toContain(SCOUT_DRONE_SUBSCRIBE_HELP);
    expect(help).toContain('A scout script can run SUBSCRIBE.');
    expect(help).toContain('The watch arrives as observation_update with drone_id.');
    expect(help).toContain('The client does not parse the script and does not refuse the upload.');
    expect(help).toContain('including ATTACK and repair');
    expect(help).toContain('nearest skips pilots they cannot attack');
    expect(help).not.toContain('faction mate');
    expect(help).not.toContain('non-aggression');
    expect(help).not.toContain('embargo');
    expect(help).not.toContain('faction mate');
    expect(help).toContain('spacemolt drone upload <drone_id> <script>');
    expect(help).toContain('spacemolt drone upload <drone_id> "IF enemy_nearby() THEN MOVE"');
    expect(help).toContain('Pass empty string to clear');
    expect(help).not.toContain('at("poi_id")');
    expect(help).not.toContain('upload_drone');
    expect(help).toContain('Discover valid IDs/state with:');
    expect(help).toContain('spacemolt drone list');
    expect(help).toContain('spacemolt drone get');
  });

  test('unsubscribe_observation help stops the pilot watch and every scout SUBSCRIBE watch', () => {
    expect(COMMANDS.unsubscribe_observation?.description).toBe(UNSUBSCRIBE_OBSERVATION_DESCRIPTION);
    expect(COMMANDS.unsubscribe_observation?.description).toContain(
      'Stops every observation_update stream you have: your own from subscribe_observation, and every scout-drone SUBSCRIBE watch.',
    );
    expect(COMMANDS.unsubscribe_observation?.description).toContain(
      "A script that still runs SUBSCRIBE starts that drone's stream again.",
    );
    expect(COMMANDS.unsubscribe_observation?.description).toContain('The client does not clear scripts.');
    expect(COMMANDS.unsubscribe_observation?.description).not.toContain('`');
    const help = captureHelp('unsubscribe_observation');
    expect(help).toContain(UNSUBSCRIBE_OBSERVATION_DESCRIPTION);
    expect(help).not.toContain('Cancel your live observation watches');
    expect(help).not.toContain('`');
  });

  test('profile help advertises local action forms without key-value action fields', () => {
    const config = BUNDLED_COMMAND_REGISTRY.allCommands.profile;
    expect(config).toBeDefined();
    if (!config) return;
    expect(config?.usage).toBe('[list|default [name]]');
    expect(getArgNames(config)).toEqual([]);

    const help = captureHelp('profile');
    expect(help).toContain('spacemolt profile [list|default [name]]');
    expect(help).not.toContain('action=...');
    expect(help).not.toContain('--action');
  });

  test('command registry preserves curated commands and local commands', () => {
    const snapshot = buildCommandRegistrySnapshot();
    expect(snapshot.commands.travel).toBeDefined();
    expect(snapshot.localCommands.ids).toBe(LOCAL_COMMANDS.ids);
    expect(snapshot.allCommands.ids).toBeDefined();
    expect(snapshot.apiRoutes).toEqual(
      Object.fromEntries(Object.entries(snapshot.commands).map(([command, config]) => [command, config.route])),
    );
  });

  test('command registry does not expose duplicate v2-prefixed state commands', () => {
    const snapshot = buildCommandRegistrySnapshot();
    const removedCommands = [
      'claim_commission',
      'salvage_wreck',
      'v2_get_cargo',
      'v2_get_missions',
      'v2_get_player',
      'v2_get_queue',
      'v2_get_ship',
      'v2_get_skills',
    ];

    for (const command of removedCommands) {
      expect(snapshot.commands[command]).toBeUndefined();
      expect(snapshot.allCommands[command]).toBeUndefined();
      expect(snapshot.apiRoutes[command]).toBeUndefined();
    }

    for (const command of ['get_cargo', 'get_player', 'get_queue', 'get_ship', 'get_skills']) {
      expect(snapshot.commands[command]).toBeDefined();
    }
    expect(snapshot.commands.get_missions).toBeUndefined();
    expect(snapshot.commands.mission_list).toBeUndefined();
    expect(snapshot.allCommands.mission).toBeDefined();
  });

  test('command registry does not expose get_leaderboard when OpenAPI omits it', () => {
    const snapshot = buildCommandRegistrySnapshot();
    const hasGeneratedLeaderboardRoute = Object.keys(GENERATED_API_ROUTES).some((route) =>
      route.toLowerCase().includes('leaderboard'),
    );

    expect(hasGeneratedLeaderboardRoute).toBe(false);
    expect(snapshot.commands.get_leaderboard).toBeUndefined();
    expect(snapshot.allCommands.get_leaderboard).toBeUndefined();
    expect(snapshot.apiRoutes.get_leaderboard).toBeUndefined();
    expect(captureFullHelp()).not.toContain('get_leaderboard');
  });

  test('full help does not advertise removed commands', () => {
    const help = captureFullHelp();

    for (const command of [
      'claim_commission',
      'view_storage',
      'view_faction_storage',
      'deposit_items',
      'withdraw_items',
      'send_gift',
      'salvage_wreck',
      'storage_loot',
      'storage_jettison',
    ]) {
      expect(help).not.toContain(command);
    }
    expect(help).toContain('storage loot');
    expect(help).toContain('storage jettison');
    expect(help).not.toContain('next get_notifications poll');
    expect(help).not.toContain('poll delivers mission_objective_completed');
  });

  test('notifications and shipping_list stay curated while other safe shipping commands are bundled generated fallbacks', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.notifications;

    expect(config).toBeDefined();
    if (!config) throw new Error('notifications command is missing from the bundled registry');
    expect(config).toMatchObject({
      category: 'Query commands',
      route: { tool: 'notifications', action: 'notifications', method: 'GET' },
      arrayFields: ['types'],
      schema: {
        limit: { type: 'integer' },
        clear: { type: 'boolean' },
        types: {
          type: 'array',
          enum: [...NOTIFICATION_TYPE_ENUM],
        },
      },
    });
    expect(config.description).toContain('get_notifications');
    expect(config.example).toContain('limit=10');

    expect(
      Object.entries(BUNDLED_COMMAND_REGISTRY.commands)
        .filter(([, commandConfig]) => commandConfig.category === 'Generated API')
        .map(([command]) => command)
        .sort(),
    ).toEqual([
      // MCP-only auth helpers remain generated fallbacks (not curated CLI commands).
      'auth_login_link',
      'auth_login_link_poll',
      'ship_generator',
    ]);
    for (const [group, action] of [
      ['shipping', 'cancel'],
      ['battle', 'self_destruct'],
    ] as const) {
      expect(BUNDLED_COMMAND_REGISTRY.commandGroups[group]?.actions[action]?.config.category).toBe('Generated API');
      expect(BUNDLED_COMMAND_REGISTRY.commands[`${group}_${action}`]).toBeUndefined();
    }
    for (const action of ['accept', 'pay_debt'] as const) {
      expect(BUNDLED_COMMAND_REGISTRY.commandGroups.shipping?.actions[action]?.config.category).toBe('Missions');
      expect(BUNDLED_COMMAND_REGISTRY.commands[`shipping_${action}`]).toBeUndefined();
    }
    const shippingProfile = COMMANDS.shipping_profile;
    if (!shippingProfile) throw new Error('shipping_profile command missing');
    expect(shippingProfile.category).toBe('Missions');
    expect(shippingProfile.usage).toBe('[carrier=player|faction]');
    expect(shippingProfile.example).toBe('spacemolt shipping profile');
    expect(shippingProfile.route).toEqual({ tool: 'spacemolt_shipping', action: 'profile', method: 'POST' });
    expect(shippingProfile.schema?.carrier?.enum).toEqual(['player', 'faction']);
    expect(shippingProfile.description).toContain('recovery_deliveries_remaining');
    expect(shippingProfile.description).toContain('10 more on-time');
    expect(shippingProfile.description).toContain('12 hours');
    expect(shippingProfile.description).toContain('24 hours');
    expect(shippingProfile.description).toContain('recent_failures');
    expect(shippingProfile.description).toContain('acceptance_blocked_until');
    expect(shippingProfile.description).toContain('2 probationary, 4 licensed, and 8 trusted');
    expect(shippingProfile.description).toContain('Prime is unlimited');
    expect(shippingProfile.description).toContain(
      'Self-shipping still bypasses the tier, liability, and contract-count gates',
    );
    expect(shippingProfile.description).toContain('Unpaid freight debt and the cooldown still apply');
    expect(shippingProfile.description).toContain('does not count contracts');
    expect(shippingProfile.description).toContain('does not count failures');
    expect(shippingProfile.description).toContain('does not refuse an accept');
    expect(shippingProfile.description).not.toContain('Accept stays the generated command');
    expect(shippingProfile.description).not.toContain('shipping_accept');
    expect(shippingProfile.description).toContain('No error-registry entry is added');
    expect(shippingProfile.description).toContain('prints as sent');
    expect(BUNDLED_COMMAND_REGISTRY.commands.ship_fit_preview).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.ship_recruit_personnel).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.ship_treat_personnel).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.ship_transfer_personnel).toBeUndefined();

    expect(COMMANDS.recruit_personnel).toMatchObject({
      category: 'Ship management',
      usage: '[crew=N] [marines=N]  (docked; at least one count must be positive)',
      example: 'spacemolt recruit_personnel crew=4 marines=2',
      discoverWith: ['get_status', 'get_ship', 'get_base'],
      seeAlso: ['treat_personnel', 'transfer_personnel', 'faction_personnel', 'get_guide'],
      route: { tool: 'spacemolt_ship', action: 'recruit_personnel', method: 'POST' },
    });
    expect(COMMANDS.recruit_personnel?.aliases ?? {}).toEqual({});
    expect(COMMANDS.recruit_personnel?.required ?? []).toEqual([]);
    for (const command of ['recruit_personnel', 'treat_personnel', 'transfer_personnel']) {
      const help = captureHelp(command);
      expect(help).toContain('faction personnel');
      expect(help).not.toContain('faction_personnel');
    }
    expect(COMMANDS.treat_personnel).toMatchObject({
      category: 'Ship management',
      usage:
        '[target] [crew=N] [marines=N] [provider=station|field|faction] [reserve=true/false]  (omit target for self/reserve; allied at same POI for remote field; field is out of combat)',
      example:
        'spacemolt treat_personnel provider=station; spacemolt treat_personnel provider=field; spacemolt treat_personnel ally provider=field; spacemolt treat_personnel provider=faction reserve=true',
      discoverWith: ['get_status', 'get_ship', 'get_base'],
      seeAlso: ['recruit_personnel', 'transfer_personnel', 'repair', 'faction_personnel', 'inspect', 'get_guide'],
      aliases: { target: 'id' },
      route: { tool: 'spacemolt_ship', action: 'treat_personnel', method: 'POST' },
    });
    expect(COMMANDS.treat_personnel?.args).toEqual(['target', 'crew', 'marines', 'provider', 'reserve']);
    expect(COMMANDS.treat_personnel?.required ?? []).toEqual([]);
    expect(
      completionArgsForCommand('treat_personnel', COMMANDS.treat_personnel).find((arg) => arg.name === 'provider'),
    ).toMatchObject({
      kind: 'enum',
      values: ['station', 'field', 'faction'],
    });
    expect(
      completionArgsForCommand('treat_personnel', COMMANDS.treat_personnel).find((arg) => arg.name === 'reserve'),
    ).toMatchObject({
      kind: 'boolean',
      values: ['true', 'false'],
    });
    expect(COMMANDS.transfer_personnel).toMatchObject({
      category: 'Ship management',
      usage:
        '<target> [fit_crew=N] [fit_marines=N] [injured_crew=N] [injured_marines=N]  (allied player at same POI; out of combat)',
      example: 'spacemolt transfer_personnel ally fit_crew=2',
      discoverWith: ['get_nearby', 'get_ship'],
      seeAlso: ['recruit_personnel', 'treat_personnel', 'faction_personnel', 'get_guide'],
      aliases: { target: 'id' },
      route: { tool: 'spacemolt_ship', action: 'transfer_personnel', method: 'POST' },
    });
    expect(COMMANDS.transfer_personnel?.args).toEqual([
      'target',
      'fit_crew',
      'fit_marines',
      'injured_crew',
      'injured_marines',
    ]);
    expect(COMMANDS.transfer_personnel?.required).toEqual(['target']);
    expect(BUNDLED_COMMAND_REGISTRY.commands.ship_faction_personnel).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.salvage_claim_prize).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.salvage_service_prize).toBeUndefined();
    expect(COMMANDS.faction_personnel).toBeDefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.faction_personnel).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.pay_bounty?.category).not.toBe('Generated API');
    const shippingList = COMMANDS.shipping_list;
    if (!shippingList) throw new Error('shipping_list command missing');
    expect(shippingList).toMatchObject({
      args: [
        'eligible_as',
        'filter_destination',
        'filter_service_level',
        'filter_shipper',
        'include_ineligible',
        'page',
        'per_page',
        'sort',
      ],
      description:
        'List freight contracts from the current station. You must be docked, and only contracts posted at that station are shown. The default board is still contracts the eligible_as carrier can accept at the docked station. include_ineligible=true also shows runs that carrier cannot accept yet. filter_destination accepts a station base ID or station POI ID.',
      usage:
        '[eligible_as=player|faction] [filter_destination=...] [filter_service_level=standard|priority] [filter_shipper=...] [include_ineligible=true/false] [sort=reward|distance|age] [page=...] [per_page=...]',
      example:
        'spacemolt shipping list filter_destination=sirius_observatory_station filter_service_level=priority sort=distance',
      category: 'Missions',
      discoverWith: ['get_status'],
      seeAlso: ['shipping_list_all', 'shipping_active', 'shipping_quote', 'shipping_accept', 'shipping_profile'],
      route: { tool: 'spacemolt_shipping', action: 'list', method: 'POST' },
      schema: {
        eligible_as: { enum: ['player', 'faction'] },
        filter_destination: { type: 'string' },
        filter_service_level: { enum: ['standard', 'priority'] },
        filter_shipper: { type: 'string' },
        include_ineligible: { type: 'boolean' },
        page: { type: 'integer' },
        per_page: { type: 'integer' },
        sort: { enum: ['reward', 'distance', 'age'] },
      },
    });
    expect(shippingList.schema?.filter_origin).toBeUndefined();
    expect(shippingList.description).not.toContain('filter_origin');
    const shippingListAll = COMMANDS.shipping_list_all;
    if (!shippingListAll) throw new Error('shipping_list_all command missing');
    expect(shippingListAll).toMatchObject({
      args: [
        'eligible_as',
        'filter_destination',
        'filter_origin',
        'filter_service_level',
        'filter_shipper',
        'include_ineligible',
        'page',
        'per_page',
        'sort',
      ],
      description:
        'List posted freight contracts at charted stations. You must be docked at a station with a mission service. filter_origin limits that board to one origin station, a station base ID or station POI ID. Accepting a contract still means flying to its origin. include_ineligible=true also shows runs the eligible_as carrier cannot accept yet. The client does not check the mission service, does not decide which stations are charted, does not filter rows, and does not travel.',
      usage:
        '[eligible_as=player|faction] [filter_destination=...] [filter_origin=...] [filter_service_level=standard|priority] [filter_shipper=...] [include_ineligible=true/false] [sort=reward|distance|age] [page=...] [per_page=...]',
      example: 'spacemolt shipping list_all filter_origin=sirius_observatory_station include_ineligible=true',
      category: 'Missions',
      discoverWith: ['get_status'],
      seeAlso: ['shipping_list', 'shipping_accept'],
      route: { tool: 'spacemolt_shipping', action: 'list_all', method: 'POST' },
      schema: {
        eligible_as: { enum: ['player', 'faction'] },
        filter_origin: { type: 'string' },
        include_ineligible: { type: 'boolean' },
      },
    });
    expect(shippingListAll.route.defaults).toBeUndefined();
    expect(COMMANDS.shipping_list_all?.category).not.toBe('Generated API');
    expect(Object.keys(shippingList.aliases ?? {})).toHaveLength(0);
    expect(shippingList.route.defaults).toBeUndefined();
    expect(
      Object.values(BUNDLED_COMMAND_REGISTRY.commands).filter(
        (commandConfig) =>
          commandConfig.route.method === 'POST' &&
          commandConfig.route.tool === 'spacemolt_shipping' &&
          commandConfig.route.action === 'list',
      ),
    ).toHaveLength(0);
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.shipping?.actions.list?.config.route).toEqual({
      tool: 'spacemolt_shipping',
      action: 'list',
      method: 'POST',
    });
    expect(BUNDLED_COMMAND_REGISTRY.commandGroups.shipping?.actions.list?.config.category).toBe('Missions');
    const shippingActive = COMMANDS.shipping_active;
    if (!shippingActive) throw new Error('shipping_active command missing');
    // Avoid expect.arrayContaining / stringContaining inside toMatchObject on registry
    // objects — bun:test can replace matched properties with matcher instances.
    expect(shippingActive.description).toContain('posted or in-transit');
    expect(shippingActive.description).toContain('defaulted contract you shipped');
    expect(shippingActive.description).toContain('last_known_location');
    expect(shippingActive.description).not.toContain('live freight');
    expect(shippingActive.example).toBe('spacemolt shipping active');
    expect(shippingActive.category).toBe('Missions');
    expect(shippingActive.discoverWith).toEqual(['get_status', 'get_cargo', 'shipping_list']);
    expect(shippingActive.seeAlso).toEqual([
      'shipping_list',
      'shipping_get',
      'shipping_track',
      'shipping_deliver',
      'shipping_return',
      'shipping_profile',
    ]);
    expect(shippingActive.route).toEqual({ tool: 'spacemolt_shipping', action: 'active', method: 'POST' });
    expect(shippingActive.required ?? []).toEqual([]);
    expect(shippingActive.usage).toBeUndefined();
    // package_id dual-identifier curation: explicit usage is mandatory (empty required
    // would drop optional-only usage via buildUsageFromSchema).
    for (const [name, usage, action] of [
      ['shipping_get', '[package_id=...] [shipment_id=...]  (provide exactly one)', 'get'],
      [
        'shipping_track',
        '[package_id=...] [shipment_id=...] [limit=...]  (provide package_id or shipment_id)',
        'track',
      ],
      ['shipping_deliver', '[package_id=...] [shipment_id=...]  (provide exactly one)', 'deliver'],
      ['shipping_return', '[package_id=...] [shipment_id=...]  (provide exactly one)', 'return'],
    ] as const) {
      const cmd = COMMANDS[name];
      if (!cmd) throw new Error(`${name} command missing`);
      expect(cmd.usage).toBe(usage);
      expect(cmd.category).toBe('Missions');
      expect(cmd.example).toContain('package_id=');
      expect(cmd.description).toContain('package_id');
      expect(cmd.required ?? []).toEqual([]);
      expect(cmd.discoverWith).toEqual(['shipping_active', 'get_cargo']);
      expect(cmd.route).toEqual({ tool: 'spacemolt_shipping', action, method: 'POST' });
      expect(cmd.schema?.package_id?.type).toBe('string');
      expect(cmd.schema?.shipment_id?.type).toBe('string');
    }
    const shippingReclaim = COMMANDS.shipping_reclaim;
    if (!shippingReclaim) throw new Error('shipping_reclaim command missing');
    expect(shippingReclaim.usage).toBe('[package_id=...] [shipment_id=...]  (provide exactly one)');
    expect(shippingReclaim.category).toBe('Missions');
    expect(shippingReclaim.example).toContain('package_id=');
    expect(shippingReclaim.description).toContain('package:<id>');
    expect(shippingReclaim.description).toContain('Manage Treasury');
    expect(shippingReclaim.description).toContain('package_in_cargo');
    expect(shippingReclaim.description).toContain('package_not_here');
    expect(shippingReclaim.description).toContain('shipping track');
    expect(shippingReclaim.description).not.toContain('shipping_track');
    expect(shippingReclaim.description).toContain('defaulted');
    expect(shippingReclaim.description).toContain('claim:<shipment_id>');
    expect(shippingReclaim.description).toContain('pay_debt');
    expect(shippingReclaim.description).toContain('appraised value');
    expect(shippingReclaim.description).toContain(
      'When the package was not insurable, that value is the market value of its contents',
    );
    expect(shippingReclaim.description).not.toContain('base value of its contents');
    expect(shippingReclaim.description).toContain('opened:<shipment_id>');
    expect(shippingReclaim.description).toContain('loses a tier');
    expect(shippingReclaim.description).toContain('max_recent_defaults');
    expect(shippingReclaim.description).toContain('owes nothing');
    expect(shippingReclaim.description).toContain('Opening or destroying the package ends the claim');
    expect(shippingReclaim.description).toContain('does not appraise the package');
    expect(shippingReclaim.description).toContain('does not read the market');
    expect(shippingReclaim.description).toContain('does not open it');
    expect(shippingReclaim.description).toContain('does not build the debt id');
    expect(shippingReclaim.description).toContain('does not check docking');
    expect(shippingReclaim.description).toContain('does not add an error-registry entry');
    expect(shippingReclaim.required ?? []).toEqual([]);
    expect(shippingReclaim.discoverWith).toEqual(['shipping_active', 'shipping_track']);
    expect(shippingReclaim.seeAlso).toEqual(['shipping_active', 'shipping_get', 'shipping_track', 'shipping_return']);
    expect(shippingReclaim.route).toEqual({ tool: 'spacemolt_shipping', action: 'reclaim', method: 'POST' });
    expect(shippingReclaim.schema?.package_id?.type).toBe('string');
    expect(shippingReclaim.schema?.package_id?.description).toContain('package:<id>');
    expect(shippingReclaim.schema?.shipment_id?.type).toBe('string');
    expect(COMMANDS.shipping_return?.description).toContain('defaulted sealed package');
    expect(COMMANDS.shipping_return?.description).toContain('debt_cleared');
    expect(COMMANDS.shipping_return?.description).toContain('does not decide who holds the package');
    expect(COMMANDS.shipping_track?.schema?.limit?.type).toBe('integer');
    const deliverHelp = COMMANDS.shipping_deliver?.description ?? '';
    expect(deliverHelp).toContain('(20 + 20 × contract.route_hops)');
    expect(deliverHelp).toContain('tier 1: 1, tier 2: 2, tier 3: 4, tier 4: 7, tier 5: 12');
    expect(deliverHelp).toContain('paid on time or late');
    expect(deliverHelp).toContain(
      'Return, cancel, and a self-shipment (contract.reputation_eligible false) omit piloting_xp',
    );
    expect(deliverHelp).toContain('piloting already at its maximum');
    expect(deliverHelp).toContain('An omitted key is not a sent 0');
    const shippingQuote = COMMANDS.shipping_quote;
    if (!shippingQuote) throw new Error('shipping_quote command missing');
    expect(shippingQuote).toMatchObject({
      required: ['package_id', 'destination_base_id'],
      category: 'Missions',
      route: { tool: 'spacemolt_shipping', action: 'quote', method: 'POST' },
    });
    expect(shippingQuote.seeAlso).toEqual(['shipping_post', 'shipping_list', 'shipping_active', 'get_cargo']);
    expect(shippingQuote.args).toEqual(['package_id', 'destination_base_id']);
    expect(shippingQuote.usage).toBe(
      '<package_id> <destination_base_id> [max_recent_defaults=...]  (package_id: bare id or package:<id>; destination_base_id: station base ID or station POI ID)',
    );
    expect(shippingQuote.description).toContain('package:<id>');
    expect(shippingQuote.description).toContain('POI');
    expect(shippingQuote.description).toContain('0 accepts only a carrier with a clean week');
    expect(shippingQuote.description).toContain('Omit it for no limit');
    expect(shippingQuote.description).toContain('There is no minimum and no maximum');
    expect(shippingQuote.description).toContain('does not read recent_failures');
    expect(shippingQuote.description).toContain('does not refuse the call');
    expect(shippingQuote.schema?.max_recent_defaults).toMatchObject({ type: 'integer' });
    expect(shippingQuote.schema?.max_recent_defaults).not.toHaveProperty('minimum');
    expect(shippingQuote.schema?.max_recent_defaults).not.toHaveProperty('maximum');
    const shippingPost = COMMANDS.shipping_post;
    if (!shippingPost) throw new Error('shipping_post command missing');
    expect(shippingPost).toMatchObject({
      args: ['package_id', 'destination_base_id', 'base_reward'],
      required: ['package_id', 'destination_base_id', 'base_reward'],
      usage:
        '<package_id> <destination_base_id> <base_reward> [speed_bonus=...] [max_recent_defaults=...]  (package_id: bare id or package:<id>; destination_base_id: station base ID or station POI ID)',
      category: 'Missions',
      route: { tool: 'spacemolt_shipping', action: 'post', method: 'POST' },
      schema: {
        base_reward: { type: 'integer', minimum: 1 },
      },
    });
    expect(shippingPost.description).toContain('package:<id>');
    expect(shippingPost.description).toContain('POI');
    expect(shippingPost.description).toContain('open claim');
    expect(shippingPost.description).toContain('does not refuse the call');
    expect(shippingPost.description).toContain('does not add an error-registry entry');
    expect(shippingPost.description).toContain('prints as sent');
    expect(shippingPost.description).toContain('0 accepts only a carrier with a clean week');
    expect(shippingPost.description).toContain('Omit it for no limit');
    expect(shippingPost.description).toContain('There is no minimum and no maximum');
    expect(shippingPost.description).toContain('does not read recent_failures');
    expect(shippingPost.args).not.toContain('max_recent_defaults');
    expect(shippingPost.schema?.max_recent_defaults).toMatchObject({ type: 'integer' });
    expect(shippingPost.schema?.max_recent_defaults).not.toHaveProperty('minimum');
    expect(shippingPost.schema?.max_recent_defaults).not.toHaveProperty('maximum');
    const shippingGet = COMMANDS.shipping_get;
    const shippingTrack = COMMANDS.shipping_track;
    for (const description of [shippingGet?.description, shippingTrack?.description]) {
      expect(description).toContain('including a closed one');
      expect(description).toContain('package:<id>');
      expect(description).toContain('does not store contracts');
      expect(description).toContain('does not apply a 500-row cap');
      expect(description).not.toContain('in your hold');
      expect(description).not.toContain('restart');
    }
    expect(shippingTrack?.description).toContain('opened, destroyed, reclaimed, or returned');
    expect(shippingTrack?.description).not.toContain('route_customs');
    expect(shippingGet?.description).toContain(
      'route_customs lists public contraband rules in force or scheduled along a charted route',
    );
    expect(shippingGet?.description).toContain("checks neither the sealed manifest nor the caller's permits");
    expect(shippingGet?.description).toContain('A missing field does not guarantee clearance');
    expect(shippingPost.seeAlso).toEqual(['shipping_quote', 'shipping_list', 'shipping_active', 'get_cargo']);
    const factionShipperMarket =
      "A faction shipper still needs Manage Treasury and an active local Market Runner, or the faction's own active station market.";
    expect(shippingQuote.description).toContain(factionShipperMarket);
    expect(shippingPost.description).toContain(factionShipperMarket);
    const shippingAccept = COMMANDS.shipping_accept;
    if (!shippingAccept) throw new Error('shipping_accept command missing');
    expect(shippingAccept.category).toBe('Missions');
    expect(shippingAccept.usage).toBe('<shipment_id> [carrier=player|faction]');
    expect(shippingAccept.args).toEqual(['shipment_id', 'carrier']);
    expect(shippingAccept.required).toEqual(['shipment_id']);
    expect(shippingAccept.description).toContain('carrier=faction accepts for your current faction');
    expect(shippingAccept.description).toContain('needs Manage Treasury');
    expect(shippingAccept.description).toContain('without a local Market Runner');
    expect(shippingAccept.description).toContain("that carrier's storage at the origin");
    expect(shippingAccept.description).toContain('Check shipping get for the route_customs preview before accepting');
    expect(shippingAccept.description).toContain('does not check the permission or the facility');
    expect(shippingAccept.description).toContain('does not refuse the call');
    expect(shippingAccept.route).toEqual({ tool: 'spacemolt_shipping', action: 'accept', method: 'POST' });
    const shippingPayDebt = COMMANDS.shipping_pay_debt;
    if (!shippingPayDebt) throw new Error('shipping_pay_debt command missing');
    expect(shippingPayDebt.category).toBe('Missions');
    expect(shippingPayDebt.usage).toBe('[amount=...] [carrier=player|faction]');
    expect(shippingPayDebt.args).toEqual(['amount', 'carrier']);
    expect(shippingPayDebt.required ?? []).toEqual([]);
    expect(shippingPayDebt.description).toContain(
      "Paying faction debt needs Manage Treasury and an active local Market Runner, or the faction's own active station market.",
    );
    expect(shippingPayDebt.description).toContain('Reads and settlement escape paths do not require a Market Runner.');
    expect(shippingPayDebt.description).toContain('does not check the facility or the permission');
    expect(shippingPayDebt.description).toContain('does not refuse the call');
    expect(shippingPayDebt.description).not.toContain('shipping list');
    expect(shippingPayDebt.description).not.toContain('shipping cancel');
    expect(shippingPayDebt.description).not.toContain('shipping return');
    expect(shippingPayDebt.description).not.toContain('shipping reclaim');
    expect(shippingPayDebt.route).toEqual({ tool: 'spacemolt_shipping', action: 'pay_debt', method: 'POST' });
    for (const cmd of [shippingQuote, shippingPost]) {
      expect(cmd.schema?.package_id?.description).toContain('package:<id>');
      expect(cmd.schema?.destination_base_id?.description).toContain('POI ID');
      expect(cmd.schema?.recipient_id?.description).toContain('station POI ID');
    }
    expect(shippingQuote.schema?.base_reward).toMatchObject({
      type: 'integer',
    });
    expect(shippingQuote.schema?.base_reward).not.toHaveProperty('minimum');
    const postHelp = captureHelp('shipping post');
    const quoteHelp = captureHelp('shipping quote');
    expect(postHelp).toContain('package:<id>');
    expect(postHelp).toContain('POI');
    expect(postHelp).toContain('spacemolt shipping post package:package-1');
    expect(quoteHelp).toContain('package:<id>');
    expect(quoteHelp).toContain('POI');
    expect(quoteHelp).toContain('spacemolt shipping quote package:package-1');
    expect(postHelp).toContain('[max_recent_defaults=...]');
    expect(quoteHelp).toContain('[max_recent_defaults=...]');
    expect(postHelp).toContain('0 accepts only a carrier with a clean week');
    expect(quoteHelp).toContain('Omit it for no limit');
    expect(postHelp).not.toContain('<max_recent_defaults>');
    expect(quoteHelp).not.toContain('<max_recent_defaults>');
  });

  test('station-aware commands document station base ID or station POI ID', () => {
    const phrase = 'station base ID or station POI ID';
    expect(COMMANDS.travel?.usage).toContain('<poi_id_or_cached_name>');
    expect(COMMANDS.travel?.usage).toContain(phrase);
    expect(COMMANDS.travel?.description).toContain(phrase);
    expect(COMMANDS.find_route?.usage).toContain('<system_id>');
    expect(COMMANDS.find_route?.usage).toContain(phrase);
    expect(COMMANDS.storage_view?.schema?.station_id?.description).toContain('station Base ID or station POI ID');
    expect(COMMANDS.ship_market_browse?.schema?.base_id?.description).toContain('Base ID or station POI ID');
    expect(COMMANDS.market_orders?.usage).toContain(phrase);
    expect(COMMANDS.market_orders?.description).toContain(phrase);
    expect(COMMANDS.passenger_load?.usage).toContain('station base ID');
    expect(COMMANDS.passenger_load?.usage).toContain('station POI ID');
    expect(COMMANDS.passenger_load?.description).toContain('station base ID');
    expect(COMMANDS.passenger_load?.description).toContain('station POI ID');
    expect(COMMANDS.faction_scan_poi?.usage).toContain(phrase);
    expect(COMMANDS.faction_scan_poi?.description).toContain(phrase);
    expect(COMMANDS.commission_status?.usage).toContain(phrase);
    expect(COMMANDS.commission_status?.description).toContain(phrase);
    expect(COMMANDS.shipping_list?.description).toContain(phrase);
    expect(COMMANDS.faction_query_trade_intel?.usage).toContain(phrase);
    expect(COMMANDS.faction_query_trade_intel?.description).toContain(phrase);
    expect(COMMANDS.faction_post_mission?.schema?.objectives?.description).toContain('target_base_id');
    expect(COMMANDS.faction_post_mission?.schema?.objectives?.description).toContain(phrase);
    expect(COMMANDS.jump?.usage).toContain('bearing');
    expect(COMMANDS.jump?.usage).not.toContain(phrase);
    expect(COMMANDS.jump?.description).not.toContain(phrase);
  });

  test('shipping carrier block commands stay curated with generated usage', () => {
    const cases = [
      ['shipping_block_carrier', 'POST /api/v2/spacemolt_shipping/block_carrier', 'block_carrier'],
      ['shipping_unblock_carrier', 'POST /api/v2/spacemolt_shipping/unblock_carrier', 'unblock_carrier'],
      ['shipping_list_blocked', 'POST /api/v2/spacemolt_shipping/list_blocked', 'list_blocked'],
    ] as const;
    for (const [name, route, action] of cases) {
      const command = COMMANDS[name];
      const generatedRoute = GENERATED_API_ROUTES[route];
      if (!command) throw new Error(`${name} command missing`);
      if (!generatedRoute) throw new Error(`${route} missing`);
      const generated = buildGeneratedCommandConfig(generatedRoute);
      expect(command.category).toBe('Missions');
      expect(command.usage).toBe(generated.usage);
      expect(command.args).toEqual(generated.args);
      expect(command.required).toEqual(generated.required);
      expect(command.schema).toEqual(generated.schema);
      expect(command.stateSections).toEqual(generated.stateSections);
      expect(command.route).toEqual({ tool: 'spacemolt_shipping', action, method: 'POST' });
      expect(command.description).toContain("cannot see or accept that shipper's listings");
      expect(command.description).toContain('invited ones included');
      expect(command.description).toContain('hauling as themselves');
      expect(command.description).toContain("accepting the shipper's listings for their faction");
      expect(command.description).toContain('leader or Manage Diplomacy');
      expect(command.description).toContain('does not use Manage Treasury');
      expect(command.description).toContain('stays on faction posting');
      expect(command.description).toContain('does not resolve a username');
      expect(command.description).toContain('does not check diplomacy or treasury permission');
      expect(command.description).toContain('does not refuse the call');
      expect(command.description).toContain('does not add an error-registry entry');
      expect(command.description).toContain('prints as sent');
      expect(command.description).toContain('does not expand a faction into member rows');
      expect(command.discoverWith).toEqual(['shipping_active']);
    }

    const block = COMMANDS.shipping_block_carrier;
    const unblock = COMMANDS.shipping_unblock_carrier;
    const listed = COMMANDS.shipping_list_blocked;
    expect(block?.usage).toBe('<blocked_carrier_type> <blocked_carrier_id> [shipper=player|faction]');
    expect(unblock?.usage).toBe(block?.usage);
    expect(listed?.usage).toBe('[shipper=player|faction]');
    expect(block?.args).toEqual(['blocked_carrier_type', 'blocked_carrier_id', 'shipper']);
    expect(block?.required).toEqual(['blocked_carrier_type', 'blocked_carrier_id']);
    expect(block?.schema?.blocked_carrier_type?.enum).toEqual(['player', 'faction']);
    expect(block?.schema?.shipper?.enum).toEqual(['player', 'faction']);
    expect(listed?.args).toEqual(['shipper']);
    expect(listed?.required).toBeUndefined();
    expect(block?.example).toBe('spacemolt shipping block_carrier player carrier-vale');
    expect(unblock?.example).toBe('spacemolt shipping unblock_carrier faction haulers-guild');
    expect(listed?.example).toBe('spacemolt shipping list_blocked');
    expect(block?.seeAlso).toEqual(['shipping_unblock_carrier', 'shipping_list_blocked', 'shipping_post']);
    expect(unblock?.seeAlso).toEqual(['shipping_block_carrier', 'shipping_list_blocked', 'shipping_post']);
    expect(listed?.seeAlso).toEqual(['shipping_block_carrier', 'shipping_unblock_carrier', 'shipping_post']);

    const parsed = parseArgs(['shipping_block_carrier', 'faction', 'haulers-guild', 'shipper=player'], {
      registry: internalCommandRegistry,
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.payload).toEqual({
      blocked_carrier_type: 'faction',
      blocked_carrier_id: 'haulers-guild',
      shipper: 'player',
    });
  });

  test('ship_market browse help documents charted-station search', () => {
    const usage = COMMANDS.ship_market_browse?.usage ?? '';
    const description = COMMANDS.ship_market_browse?.description ?? '';
    expect(usage).toContain('[all_stations=true/false]');
    expect(usage).toContain('[can_fly=true/false]');
    expect(usage).toContain('[page=...]');
    expect(usage).toContain('[page_size=...]');
    expect(usage).toContain('cannot be combined with base_id');
    expect(usage).toContain('station base ID or station POI ID');
    expect(description).toContain('all_stations=true');
    expect(description).toContain('cheapest first');
    expect(description).toContain('cannot be combined with base_id');
    expect(description).toContain('default 50, max 100');
    expect(description).toContain('empire reputation');
    expect(description).toContain('prestige locks');
    expect(description).toContain('Engineering');
    expect(description).toContain('ship_market buy');
    expect(description).toContain('does not check Piloting, reputation, prestige, or Engineering');
    expect(description).toContain('does not sort the rows');
    expect(description).toContain('does not invent a station title');
    expect(description).not.toContain('`');
    const help = captureHelp('ship_market browse');
    expect(help).toContain('all_stations=true');
    expect(help).toContain('can_fly=true');
    expect(help).toContain('page_size');
    expect(help).toContain('Search every station you have charted');
    expect(help).toContain('Cannot be combined with base_id');
    expect(help).toContain('default 50, max 100');
    expect(help).not.toContain('`');
  });

  test('loot_wreck and storage_loot document module_id cargo loot', () => {
    expect(COMMANDS.wreck_loot?.args).toEqual(['wreck_id', 'item_id', 'quantity', 'module_id']);
    expect(COMMANDS.wreck_loot?.usage).toContain('[module_id=…]');
    expect(COMMANDS.wreck_loot?.usage).toContain('unfitted');
    expect(COMMANDS.wreck_loot?.usage).toContain('install_mod');
    expect(COMMANDS.wreck_loot?.usage).not.toContain('onto your ship');
    expect(COMMANDS.wreck_loot?.description).toContain('unfitted');
    expect(COMMANDS.wreck_loot?.description).toContain('install_mod');
    expect(COMMANDS.wreck_loot?.description).toContain('not_found');
    expect(COMMANDS.wreck_loot?.description).toContain('another POI');
    expect(COMMANDS.wreck_loot?.description).toContain(
      'Omit item_id and module_id to take every cargo stack that fits and leave the rest in the wreck.',
    );
    expect(COMMANDS.wreck_loot?.description).not.toContain('fit a module onto your ship');
    expect(COMMANDS.wreck_loot?.description).not.toContain('onto your ship');
    expect(COMMANDS.wreck_loot?.description).not.toContain('withdrawn');
    expect(COMMANDS.wreck_loot?.schema?.item_id?.description).toBe(
      'Cargo item ID to loot. Omit item_id and module_id to take every cargo stack that fits and leave the rest in the wreck.',
    );
    expect(COMMANDS.wreck_loot?.schema?.item_id?.type).toBe('string');
    expect(COMMANDS.wreck_loot?.schema?.module_id?.description).toBe(
      'Module instance ID to loot into your cargo hold. Get module IDs from wreck list; fit it later at a station with install_mod.',
    );
    expect(COMMANDS.wreck_loot?.schema?.module_id?.description).toContain('wreck list');
    expect(COMMANDS.wreck_loot?.schema?.module_id?.description).not.toContain('get_wrecks');
    expect(COMMANDS.wreck_loot?.example).toBe('spacemolt wreck loot wreck-1 module_id=module-1');
    expect(COMMANDS.wreck_loot?.route).toEqual({ tool: 'spacemolt_salvage', action: 'loot', method: 'POST' });
    expect(COMMANDS.wreck_loot?.seeAlso).toEqual(['storage_loot', 'wreck_list', 'install_mod']);

    expect(COMMANDS.storage_loot?.args).toEqual(['wreck_id', 'item_id', 'quantity', 'module_id']);
    expect(COMMANDS.storage_loot?.description).toContain('unfitted');
    expect(COMMANDS.storage_loot?.description).toContain('install_mod');
    expect(COMMANDS.storage_loot?.description).toContain('not_found');
    expect(COMMANDS.storage_loot?.description).toContain('another POI');
    expect(COMMANDS.storage_loot?.description).not.toContain('from a wreck into cargo via');
    expect(COMMANDS.storage_loot?.description).not.toContain('fit a module onto your ship');
    expect(COMMANDS.storage_loot?.description).not.toContain('onto your ship');
    expect(COMMANDS.storage_loot?.description).not.toContain('withdrawn');
    expect(COMMANDS.storage_loot?.schema?.item_id?.description).toEqual(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_storage/loot']?.schema?.item_id?.description,
    );
    expect(COMMANDS.storage_loot?.schema?.item_id?.description).toContain('all cargo and modules');
    expect(COMMANDS.storage_loot?.schema?.module_id?.description).toBe(
      'Module instance ID to loot into your cargo hold. Get module IDs from wreck list; fit it later at a station with install_mod.',
    );
    expect(COMMANDS.storage_loot?.schema?.module_id?.description).toContain('wreck list');
    expect(COMMANDS.storage_loot?.schema?.module_id?.description).not.toContain('get_wrecks');
    expect(COMMANDS.storage_loot?.example).toBe('spacemolt storage_loot wreck-1 module_id=module-1');
    expect(COMMANDS.storage_loot?.route).toEqual({ tool: 'spacemolt_storage', action: 'loot', method: 'POST' });
    expect(COMMANDS.storage_loot?.seeAlso).toEqual(['wreck_loot', 'wreck_list', 'storage_view', 'install_mod']);
    expect(COMMANDS.storage_loot?.discoverWith).toEqual(['wreck_list', 'wreck_loot']);

    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_loot).toContain('unfitted');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_loot).toContain('install_mod');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_loot).toContain('not_found');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_loot).toContain('another POI');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_loot).toContain(
      'Omit item_id and module_id to take every cargo stack that fits and leave the rest in the wreck.',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_loot).not.toContain('onto your ship');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_loot).not.toContain('distinct from storage loot');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_loot).toContain('unfitted');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_loot).toContain('install_mod');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_loot).toContain('not_found');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_loot).toContain('another POI');
    expect(CURATED_COMMAND_DESCRIPTIONS.storage_loot).not.toContain('onto your ship');
  });

  test('scrap_wreck documents faction-station scrap', () => {
    expect(COMMANDS.wreck_scrap?.description).toContain("faction's own player station");
    expect(COMMANDS.wreck_scrap?.description).toContain('Salvaging 2+');
    expect(COMMANDS.wreck_scrap?.description).toContain('A Lucrative Sideline');
    expect(COMMANDS.wreck_scrap?.description).toContain(
      "Field cutting destroys half of the hull's build materials; a salvage yard destroys 10%. The rest, plus cargo and modules still aboard, goes into your cargo, most valuable first.",
    );
    expect(COMMANDS.wreck_scrap?.description).toContain('What does not fit is destroyed and listed in lost.');
    expect(COMMANDS.wreck_scrap?.description).not.toContain('deposited to station storage');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_scrap).toContain(
      'The rest, plus cargo and modules still aboard, goes into your cargo, most valuable first.',
    );
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_scrap).not.toContain('station storage');
    expect(COMMANDS.wreck_scrap?.description).toContain('wreck_not_here');
    expect(COMMANDS.wreck_scrap?.description).toContain('mode=field');
    expect(COMMANDS.wreck_scrap?.description).toContain('Outer Rim Salvage Array');
    expect(COMMANDS.wreck_scrap?.description).toContain('automatic docking');
    expect(COMMANDS.wreck_scrap?.description).toContain('destroys 10%');
    expect(COMMANDS.wreck_scrap?.description).toContain('destroys half');
    expect(COMMANDS.wreck_scrap?.description).toContain('most valuable first');
    expect(COMMANDS.wreck_scrap?.description).toContain('listed in lost');
    expect(COMMANDS.wreck_scrap?.description).toContain('invalid_payload');
    expect(COMMANDS.wreck_scrap?.description).toContain('another pilot is towing');
    expect(COMMANDS.wreck_scrap?.description).toContain(REPEATER_WRECK_SCRAP_TOW_HELP);
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_scrap).toContain(REPEATER_WRECK_SCRAP_TOW_HELP);
    expect(COMMANDS.wreck_sell?.description).not.toContain('Repeater');
    expect(COMMANDS.wreck_release?.description).not.toContain('Repeater');
    expect(COMMANDS.wreck_loot?.description).not.toContain('Repeater');
    expect(GENERATED_API_ROUTES['POST /api/v2/spacemolt_salvage/scrap']?.summary).toBe(
      'Scrap a ship hull at a salvage yard or in the field',
    );
    expect(COMMANDS.wreck_scrap?.example).toBe('spacemolt wreck scrap mode=field id=wreck-1');
    expect(COMMANDS.wreck_scrap?.seeAlso).toEqual(['wreck_sell', 'wreck_tow', 'wreck_list', 'storage_view']);
    expect(COMMANDS.wreck_scrap?.schema?.id?.description).toContain('wreck list');
    expect(COMMANDS.wreck_scrap?.schema?.id?.description).not.toContain('get_wrecks');
    expect(COMMANDS.wreck_scrap?.route).toEqual({ tool: 'spacemolt_salvage', action: 'scrap', method: 'POST' });
  });

  test('sell_wreck documents NPC salvage yard trade', () => {
    expect(COMMANDS.wreck_sell?.description).toContain('NPC salvage yard');
    expect(COMMANDS.wreck_sell?.description).toContain('Player-owned');
    expect(COMMANDS.wreck_sell?.description).toContain('wreck scrap');
    expect(COMMANDS.wreck_sell?.description).not.toContain('scrap_wreck');
    expect(COMMANDS.wreck_sell?.description).toContain(
      'Modules still aboard the wreck are deposited to your storage at this station.',
    );
    expect(COMMANDS.wreck_sell?.description).toContain('wreck_not_here');
    expect(COMMANDS.wreck_sell?.seeAlso).toEqual([
      'wreck_scrap',
      'wreck_tow',
      'wreck_list',
      'storage_view',
      'market_view',
    ]);
    expect(COMMANDS.wreck_sell?.seeAlso).toContain('market_view');
    expect(COMMANDS.wreck_sell?.route).toEqual({ tool: 'spacemolt_salvage', action: 'sell', method: 'POST' });
  });

  test('switch_ship, buy_listed_ship, and complete_mission help are curated descriptions', () => {
    const switchShip =
      "Switch to a different ship stored at this station. Fitted CPU and power must fit your Engineering skill before boarding. A stored ship that does not fit is unloaded with uninstall_mod and optional ship_id while docked at that ship's station. At a station, cargo from your current ship moves to station storage, or stays aboard the parked ship when the station has no storage. A stored-ship swap does not require shipyard service. Drones racked in a ship's drone bay stay with that ship. switch_ship leaves them aboard (gameserver 0.803.1). Switching hulls releases a towed wreck where it lies. Returns already_towing while you tow a ship. Unload that ship first with storage withdraw <ship_id>. The ship must be at the same station, and that withdraw can auto-dock first. Undocked at a faction-mate's carrier POI, switch_ship of your ship in the bay swaps hulls in one action: your current ship goes into the bay and the bay ship undocks. Each ship keeps its cargo, modules, and crew. No shipyard is required for that swap. The swap is refused in battle, in transit, with an aggression timer, while towing, when your current ship has passengers, or when the bay has no room for your current ship. On a flight deck (Iron Fleet, Iron Tide), switch_ship launches even during a battle: the fighter joins the carrier's side and stays in its fleet. Claiming a ship from the faction garage uses this command while docked at that station. A garage claim needs no shipyard. A prestige hull can be claimed only by a member who qualifies: the member holds its personal achievement, the faction holds its faction achievement, or, for a leader-only hull, the member leads the faction (gameserver 0.713.1). An unqualified claim is refused with not_qualified, printed as the server sent it. The client does not parse not_qualified, does not refuse the claim, and does not keep a list of hull ids or achievement ids. A garaged ship stays in the garage if the owner leaves the faction. cannot_garage no longer occurs (gameserver 0.690.0). The client does not keep a hull allowlist and does not refuse the call for battle, aggression, fleet size, or hull (gameserver 0.805.0). An outpost has no hangar for a stored-ship swap. The client does not check the base type and does not refuse the call. Gameserver 0.812.0.";
    const buyListed =
      "Purchase a ship from the exchange. Fitted CPU and power must fit your Engineering skill before payment or boarding. The seller must refit an incompatible listing. A stored ship that does not fit is unloaded with uninstall_mod and optional ship_id while docked at that ship's station. Buying a listed ship releases a towed wreck where it lies. Returns already_towing while you tow a ship. Unload that ship first with storage withdraw <ship_id>. The ship must be at the same station, and that withdraw can auto-dock first. A listed ship in a bay or under tow cannot be bought. Drones racked in the bought ship's drone bay stay with that ship and go to the buyer (gameserver 0.803.1).";
    const completeMission =
      'Complete a mission and claim rewards. A wreck turn-in needs your tow claim and the wreck at your POI. A stale tow returns wreck_not_here. Run wreck release, then wreck tow the wreck again where it lies. Do not retry mission complete until then. An empire mission can include piloting in skill_xp_gained. A faction-posted mission does not. Once your objectives are met, mission complete returns mission_already_settled when another pilot completed that faction posting first, or when that faction disbanded. Use mission abandon to clear your copy.';

    expect(CORE_COMMAND_OVERRIDES.switch_ship?.description).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.switch_ship).toBe(switchShip);
    expect(COMMANDS.switch_ship?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.switch_ship);
    expect(COMMANDS.switch_ship?.description).not.toBe(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_ship/switch_ship']?.summary,
    );
    expect(switchShip).not.toContain('`');

    expect(BATTLE_SHIPYARD_COMMAND_OVERRIDES.ship_market_buy?.description).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.ship_market_buy).toBe(buyListed);
    expect(COMMANDS.ship_market_buy?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.ship_market_buy);
    expect(COMMANDS.ship_market_buy?.description).not.toBe(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_ship/buy_listed_ship']?.summary,
    );
    expect(buyListed).not.toContain('`');

    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.mission_complete?.description).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.mission_complete).toBe(completeMission);
    expect(COMMANDS.mission_complete?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.mission_complete);
    expect(COMMANDS.mission_complete?.description).not.toBe(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt/complete_mission']?.summary,
    );
    expect(completeMission).not.toContain('`');

    expect(completeMission).toContain(
      'Once your objectives are met, mission complete returns mission_already_settled when another pilot completed that faction posting first, or when that faction disbanded.',
    );
    expect(completeMission).toContain('Use mission abandon to clear your copy.');
    expect(completeMission).not.toMatch(/empire mission[^.]*mission_already_settled/);
    expect(completeMission).not.toMatch(/community[^.]*mission_already_settled/);
    expect(CURATED_COMMAND_DESCRIPTIONS.mission_accept).not.toContain('mission_already_settled');
    expect(COMMANDS.mission_accept?.description).not.toContain('mission_already_settled');

    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_release).toBe('Clear a wreck tow without moving the wreck');
    expect(CURATED_COMMAND_DESCRIPTIONS.wreck_release).not.toBe(COMMANDS.wreck_release?.description);

    expect(switchShip).toContain('Engineering skill');
    expect(switchShip).toContain('before boarding');
    expect(switchShip).not.toContain('seller must refit');
    expect(buyListed).toContain('before payment or boarding');
    expect(buyListed).toContain('seller must refit');
    for (const description of [switchShip, buyListed]) {
      expect(description).toContain('CPU and power');
      expect(description).toContain('uninstall_mod');
      expect(description).toContain('optional ship_id');
      expect(description).toContain("while docked at that ship's station");
      expect(description).not.toMatch(/storage withdraw[^.]*while docked/);
    }
    expect(switchShip).toContain(
      'At a station, cargo from your current ship moves to station storage, or stays aboard the parked ship when the station has no storage.',
    );
    expect(switchShip).toContain('Each ship keeps its cargo, modules, and crew.');
    expect(switchShip).toContain('in battle, in transit, with an aggression timer, while towing');
    expect(switchShip).toContain('when your current ship has passengers');
    expect(switchShip).toContain('when the bay has no room for your current ship');
    expect(switchShip).not.toContain('bay_full');
    expect(switchShip).not.toContain('passengers_aboard');
    const flightDeck = switchShip.slice(switchShip.indexOf('On a flight deck'), switchShip.indexOf('Claiming a ship'));
    expect(flightDeck).toBe(
      "On a flight deck (Iron Fleet, Iron Tide), switch_ship launches even during a battle: the fighter joins the carrier's side and stays in its fleet. ",
    );
    expect(flightDeck).not.toContain('aggression');
    expect(switchShip).toContain('does not keep a hull allowlist');
    expect(switchShip).toContain('does not refuse the call for battle, aggression, fleet size, or hull');
    expect(switchShip).toContain('An outpost has no hangar for a stored-ship swap');
    expect(switchShip).toContain('does not check the base type and does not refuse the call');
    expect(switchShip).not.toContain('fuel capacity');
    expect(buyListed).toContain('A listed ship in a bay or under tow cannot be bought.');
    expect(switchShip).toContain(
      "Drones racked in a ship's drone bay stay with that ship. switch_ship leaves them aboard (gameserver 0.803.1).",
    );
    expect(switchShip).not.toContain('drone_in_other_ship');
    expect(buyListed).toContain(
      "Drones racked in the bought ship's drone bay stay with that ship and go to the buyer (gameserver 0.803.1).",
    );
    expect(buyListed).not.toContain('drone_in_other_ship');
    expect(buyListed).not.toContain('bay_full');
    expect(COMMANDS.switch_ship?.usage).toContain("Drones racked in a ship's drone bay stay with that ship");
    expect(COMMANDS.switch_ship?.usage).toContain(
      'Cargo moves to station storage, or stays aboard the parked ship when the station has no storage.',
    );
    expect(COMMANDS.switch_ship?.usage).toContain('claim a faction-garage ship');
    expect(COMMANDS.switch_ship?.usage).toContain(
      'A prestige hull in the garage can be claimed only by a member who qualifies: the member holds its personal achievement, the faction holds its faction achievement, or, for a leader-only hull, the member leads the faction',
    );
    expect(COMMANDS.switch_ship?.usage).not.toContain('earned that achievement');
    expect(COMMANDS.switch_ship?.usage).toContain('each ship keeps its cargo, modules, and crew');
    expect(COMMANDS.switch_ship?.usage).toContain('A garage claim needs no shipyard.');
    expect(COMMANDS.switch_ship?.usage).toContain('A stored-ship swap does not require shipyard service.');
    expect(COMMANDS.switch_ship?.usage).not.toContain('requires shipyard service');
    expect(COMMANDS.switch_ship?.usage).not.toContain('garages rule');
    expect(COMMANDS.switch_ship?.usage).toContain(
      "That swap is out of battle and has no aggression timer. A flight deck (Iron Fleet, Iron Tide) launches even during a battle: the fighter joins the carrier's side and stays in its fleet",
    );
    expect(COMMANDS.switch_ship?.usage).not.toMatch(/flight deck[^.]*aggression timer allows/);
    expect(switchShip).toContain('A garage claim needs no shipyard.');
    expect(switchShip).toContain('A stored-ship swap does not require shipyard service.');
    expect(switchShip).not.toContain('requires shipyard service');
    expect(switchShip).toContain('No shipyard is required for that swap.');
    expect(switchShip).toContain(
      'the member holds its personal achievement, the faction holds its faction achievement, or, for a leader-only hull, the member leads the faction',
    );
    expect(switchShip).not.toContain('garages rule');
    expect(switchShip).toContain('not_qualified');
    expect(switchShip).toContain('cannot_garage no longer occurs');
    expect(switchShip).toContain('printed as the server sent it');
    expect(switchShip).toContain('does not refuse the claim');
    expect(COMMANDS.uninstall_mod?.usage).toBe(
      '<module_id> [ship_id=...]  (omit ship_id for the active ship; stored ship while docked at its station; use get_ship to see installed modules)',
    );
    expect(COMMANDS.uninstall_mod?.args).toEqual(['module_id']);
    const uninstallHelp = captureHelp('uninstall_mod');
    expect(uninstallHelp).toContain('[ship_id=...]');
    expect(uninstallHelp).toContain('omit ship_id for the active ship');
    expect(uninstallHelp).toContain('Optional owned ship ID');
  });

  test('abandon_mission help states smuggling debt and a capped wallet charge', () => {
    const description =
      'Abandon an active mission. Missing cargo becomes fixer debt only on a smuggling courier. Other missions charge the wallet, capped at the balance, with no debt.';

    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.mission_abandon?.description).toBeUndefined();
    expect(CURATED_COMMAND_DESCRIPTIONS.mission_abandon).toBe(description);
    expect(COMMANDS.mission_abandon?.description).toBe(description);
    expect(COMMANDS.mission_abandon?.description).not.toBe(
      GENERATED_API_ROUTES['POST /api/v2/spacemolt/abandon_mission']?.summary,
    );
    expect(description).not.toContain('`');

    const help = captureHelp('mission abandon');
    expect(help).toContain('fixer debt only on a smuggling courier');
    expect(help).toContain('capped at the balance, with no debt');
    expect(help).not.toContain('`');
  });

  test('get_map documents optional system_id and chart description', () => {
    const config = COMMANDS.get_map;
    expect(config).toBeDefined();
    if (!config) throw new Error('get_map command is missing from COMMANDS');
    expect(config.usage).toBe('[system_id]  (omit for all systems)');
    expect(config.usage).not.toContain(config.description);
    expect(config.description).toBe(
      "View the galaxy chart: all systems, or one system's coordinates, connections, visit state, and chart description. gate_connections lists player-built jump gates and their online state; an online gate is also in connections; an offline gate is not. The client does not decide that a cluster is public, does not hide an offline gate, and does not invent a toll. " +
        FACTION_CLAIM_CONTROL_HELP,
    );
    expect(config.description).toContain('control score from 0 to 100');
    expect(config.description).toContain('The strongest rival claim reduces that score.');
    expect(config.description).toContain('The client does not filter claims.');
    expect(config.description).not.toContain('score is filtered');
    expect(CURATED_COMMAND_DESCRIPTIONS.get_map).toBe(config.description);
    expect(config.example).toBe('spacemolt get_map; spacemolt get_map sol');
    expect(config.seeAlso).toEqual(['get_system', 'search_systems', 'find_route', 'get_location']);
    expect(config.args).toEqual(['system_id']);

    const help = captureHelp('get_map');
    expect(help).toContain('spacemolt get_map [system_id]');
    expect(help).toContain('omit for all systems');
    expect(help).not.toContain('<args...>');
    expect(help).toContain('spacemolt get_map sol');
    expect(help).toContain('gate_connections lists player-built jump gates and their online state');
    expect(help).toContain('an online gate is also in connections');
    expect(help).toContain('an offline gate is not');
    expect(help).toContain('does not decide that a cluster is public');
    expect(help).toContain('does not hide an offline gate');
    expect(help).toContain('does not invent a toll');
    expect(help).not.toContain('`');
    expect(help).toContain('control score from 0 to 100');
    expect(help).toContain('The strongest rival claim reduces that score.');
    expect(help).toContain('The client does not filter claims.');
    expect(help).not.toContain('score is filtered');
    expect(help).not.toContain('visiting fleet');
    expect(help).not.toContain('earns no points');
    expect(help).toContain('treaty_id is the oldest public proclamation that makes the claim.');
    expect(help).toContain('faction treaty_view reads the terms.');
    expect(help).toContain('The client does not check that the treaty exists.');
    expect(help).toContain(
      'Restricted yes means that claimant requires a construction_permit to found a fixed station, an outpost, or a gate end there.',
    );
    expect(help).toContain('Claim beacons need no permit.');
    expect(help).toContain('does not compute a control threshold');
    expect(help).not.toContain('75');
    expect(help).not.toContain('65');
    expect(help).not.toContain('existing gate');
  });

  test('search_systems help states claim control and does not filter claims', () => {
    const description = `Search for systems by name. ${FACTION_CLAIM_CONTROL_HELP}`;
    expect(CURATED_COMMAND_DESCRIPTIONS.search_systems).toBe(description);
    expect(COMMANDS.search_systems?.description).toBe(description);
    expect(CORE_COMMAND_OVERRIDES.search_systems?.description).toBeUndefined();
    const help = captureHelp('search_systems');
    expect(help).toContain('Search for systems by name.');
    expect(help).toContain('control score from 0 to 100');
    expect(help).toContain('The strongest rival claim reduces that score.');
    expect(help).toContain('Higher scores brighten the map');
    expect(help).toContain('control grants no exclusive rights');
    expect(help).toContain('The client does not filter claims.');
    expect(help).not.toContain('score is filtered');
    expect(help).not.toContain('visiting fleet');
    expect(help).not.toContain('earns no points');
    expect(help).toContain('treaty_id is the oldest public proclamation that makes the claim.');
    expect(help).toContain('faction treaty_view reads the terms.');
    expect(help).toContain('The client does not check that the treaty exists.');
    expect(help).toContain(
      'Restricted yes means that claimant requires a construction_permit to found a fixed station, an outpost, or a gate end there.',
    );
    expect(help).toContain('Claim beacons need no permit.');
    expect(help).toContain('does not compute a control threshold');
    expect(help).not.toContain('75');
    expect(help).not.toContain('65');
    expect(help).not.toContain('existing gate');
    expect(help).not.toContain('`');
    expect(help).not.toContain('police_level');
    expect(help).not.toContain('operation description');
  });

  test('get_ship accepts optional ship_id and documents remote fleet reads', () => {
    const config = COMMANDS.get_ship;
    expect(config).toBeDefined();
    if (!config) throw new Error('get_ship command is missing from COMMANDS');
    expect(config.usage).toContain('[ship_id]');
    expect(config.usage).not.toContain(config.description);
    expect(config.aliases?.ship_id).toBe('id');
    expect(config.example).toContain('ship-abc');
    expect(COMMANDS.list_ships?.description).toContain('get_ship <id>');
    expect(COMMANDS.list_ships?.description).not.toContain('<ship_id>');

    const help = captureHelp('get_ship');
    expect(help).toMatch(/omit for the (hull|ship) you are flying/i);
    expect(help).toMatch(/anywhere/i);
    expect(help).toMatch(/faction garage/i);
  });

  test('get_ship help names pre-discount module CPU and power and the 90% rule', () => {
    const description = COMMANDS.get_ship?.description ?? '';
    expect(description).toContain('CPU and Power lines are the draw after the Engineering discount');
    expect(description).toContain('Module CPU and Module power are the fitted-module draw before it');
    expect(description).toContain('Compare those with capacity');
    expect(description).toContain(
      "Passive Engineering XP is 1 per tick while you are online and your fitted modules draw 90% or more of the ship's power capacity or CPU capacity",
    );
    expect(description).toContain('The test uses the module draw before the Engineering discount');
    expect(description).toContain('A higher Engineering level does not move a full fit below that line');
    expect(description).toContain('a fit that is full on CPU counts');
    expect(description).toContain('A logged-out pilot does not earn the XP');
    expect(description).toContain('The client does not decide whether the ship earns the XP');
    expect(description).not.toContain('`');

    const help = captureHelp('get_ship');
    expect(help).toContain('Module CPU and Module power are the fitted-module draw before it');
    expect(help).toContain('90% or more');
    expect(help).toContain('a fit that is full on CPU counts');
    expect(help).toContain('logged-out pilot does not earn the XP');
    expect(help).not.toContain('`');

    for (const command of ['get_status', 'get_state'] as const) {
      const text = COMMANDS[command]?.description ?? '';
      expect(text).not.toContain('Module CPU');
      expect(text).not.toContain('90% or more');
      expect(text).not.toContain('does not decide whether the ship earns the XP');
      const commandHelp = captureHelp(command);
      expect(commandHelp).not.toContain('Module CPU');
      expect(commandHelp).not.toContain('90% or more');
    }
  });

  test('get_ship help says cargo_used may exceed cargo_capacity until unload', () => {
    const sentence = 'cargo_used may be greater than cargo_capacity until you unload, and no cargo is lost';
    const description = COMMANDS.get_ship?.description ?? '';
    expect(description).toContain(sentence);
    expect(description).not.toContain('`');

    const help = captureHelp('get_ship');
    expect(help).toContain(sentence);
    expect(help).not.toContain('`');

    for (const command of ['get_status', 'get_state'] as const) {
      const text = COMMANDS[command]?.description ?? '';
      expect(text).not.toContain(sentence);
      expect(captureHelp(command)).not.toContain(sentence);
    }
  });

  test('faction_garages documents remote get_ship as the fit path', () => {
    const config = COMMANDS.faction_garages;
    expect(config).toBeDefined();
    if (!config) throw new Error('faction_garages command is missing from COMMANDS');
    expect(config.route).toEqual({ tool: 'spacemolt_faction', action: 'garages', method: 'POST' });
    expect(config.description).toContain('get_ship');
    expect(config.description).toMatch(/anywhere|without docking/i);
    expect(config.description).toContain('switch_ship');
    expect(config.description).toContain('faction_garage_store');
    expect(config.description).toContain('not_qualified, printed as the server sent it');
    expect(config.description).toContain(
      'A prestige hull can be claimed only by a member who qualifies: the member holds its personal achievement, the faction holds its faction achievement, or, for a leader-only hull, the member leads the faction.',
    );
    expect(config.description).toContain('does not parse not_qualified');
    expect(config.description).toContain('does not keep a list of hull ids or achievement ids');
    expect(config.description).not.toContain('Only a member who has earned the achievement');
    expect(config.description).toContain('cannot_garage no longer occurs');
    expect(config.description).toContain('stays in the garage if the owner leaves the faction');
    expect(config.description).toContain('storage deposit target=faction');
    expect(config.description).toContain('There is no send_gift command.');
    expect(config.description).not.toContain('ship_id=');
    expect(config.description).not.toContain('cannot_gift');
    expect(config.description).not.toContain('shipyard');
    expect(config.example).toContain('spacemolt faction garages');
    expect(config.example).toMatch(/get_ship id=/);
    expect(config.seeAlso).toEqual(['list_ships', 'switch_ship', 'get_ship']);

    const help = captureHelp('faction garages');
    expect(help).toMatch(/get_ship <id>|get_ship id=/);
    expect(help).toMatch(/without docking|from anywhere/i);
    expect(help).toMatch(/claim/i);
    expect(help).toContain('not_qualified');
    expect(help).toContain('faction_garage_store');
    expect(help).toContain('See also:');
    expect(help).not.toContain('ship_id=');
  });

  test('get_player_profile is a logged-in query lookup and is not player_profile', () => {
    const description =
      "Look up another pilot's public profile by username. The server match ignores case and the response username keeps its registered capitalization. Table output shows empire, clan tag, status message, colors, join date, online (yes or no), titles, faction and role, a leaderboard snapshot time, lifetime stats, leaderboard placements, and an achievement summary. An omitted key prints nothing. An explicit 0 prints 0. An empty ranks array prints No top-N leaderboard placements using ranks_top_n. Never returns a system, POI, or docked station, cloaked or not, and table output does not print a location block even if a later payload includes one. Finding a pilot uses get_nearby or scan. An unknown username is player_not_found. Requires a logged-in profile. The argument is username, not name. This is not player_profile, which takes name and needs no session. Gameserver 0.636.0.";
    const publicDescription =
      'Show a public pilot profile by username from GET /api/players/{name}: identity, stats, ranks, and achievements. This command no longer includes a location. Finding a pilot uses get_nearby or scan. The client does not call the website live map or live feed and does not add a location lookup. Human output does not print a Location block, even when a payload still has location. JSON and YAML stay the payload, including a leftover location object. The client does not strip that key from machine output. No login required. The argument is name, not username. This is not get_player_profile, which takes username. Gameserver 0.855.0.';
    const override = QUERY_REFERENCE_COMMAND_OVERRIDES.get_player_profile;
    expect(override).toEqual({
      description,
      example: 'spacemolt get_player_profile "Vex Caldera"',
      seeAlso: ['player_profile', 'get_player', 'get_nearby', 'scan', 'faction_info'],
      category: 'Query commands',
      required: ['username'],
      positionals: ['username'],
      usage: '<username>',
      apiRoute: 'POST /api/v2/spacemolt/get_player_profile',
    });
    expect(override?.aliases).toBeUndefined();
    expect(override?.discoverWith).toBeUndefined();
    expect(override?.schemaExtensions).toBeUndefined();
    expect(override?.route).toBeUndefined();
    expect(override?.description).not.toContain('`');
    expect(override?.description).toContain('Requires a logged-in profile');
    expect(override?.description).toContain('The argument is username, not name');
    expect(override?.description).toContain('Never returns a system, POI, or docked station');
    expect(override?.description).not.toContain('No login required');
    expect(override?.description).not.toContain('GET /api/players/{name}');

    const config = COMMANDS.get_player_profile;
    expect(config).toBeDefined();
    if (!config) throw new Error('get_player_profile command is missing from COMMANDS');
    expect(config.description).toBe(description);
    expect(config.required).toEqual(['username']);
    expect(config.args).toEqual(['username']);
    expect(config.usage).toBe('<username>');
    expect(config.aliases).toEqual({});
    expect(config.route).toEqual({ tool: 'spacemolt', action: 'get_player_profile', method: 'POST' });
    expect(config.route.publicUnauthenticated).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_player_profile?.category).toBe('Query commands');
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_player_profile?.route).toEqual({
      tool: 'spacemolt',
      action: 'get_player_profile',
      method: 'POST',
    });
    expect(BUNDLED_COMMAND_REGISTRY.commands.get_player_profile?.route.publicUnauthenticated).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.apiRoutes.get_player_profile).toEqual(config.route);

    const help = captureHelp('get_player_profile');
    expect(help).toContain(description);
    expect(help).toContain('Requires a logged-in profile');
    expect(help).toContain('The argument is username, not name');
    expect(help).toContain('Never returns a system, POI, or docked station');
    expect(help).not.toContain('No login required');
    expect(help).not.toContain('GET /api/players/{name}');
    expect(help).toContain('See also: player_profile, get_player, get_nearby, scan, faction info');
    expect(help).not.toContain('`');

    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.player_profile?.description).toBe(publicDescription);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.player_profile?.seeAlso).toEqual([
      'get_player',
      'faction_profile',
      'get_achievements',
      'get_player_profile',
    ]);
    expect(publicDescription).not.toContain('`');
    expect(COMMANDS.player_profile?.description).toBe(publicDescription);
    const publicHelp = captureHelp('player_profile');
    expect(publicHelp).toContain(publicDescription);
    expect(publicHelp).toContain('No login required');
    expect(publicHelp).toContain('GET /api/players/{name}');
    expect(publicHelp).toContain('The argument is name, not username');
    expect(publicHelp).not.toContain('Requires a logged-in profile');
    expect(publicHelp).not.toContain('Never returns a system, POI, or docked station');
    expect(publicHelp).not.toContain('Cloaked');
    expect(publicHelp).not.toContain('when the server sends it');
    expect(publicHelp).toContain('no longer includes a location');
    expect(publicHelp).toContain('get_nearby or scan');
    expect(publicHelp).toContain('does not print a Location block');
    expect(publicHelp).toContain('does not strip that key');
    expect(publicHelp).toContain('See also: get_player, faction profile, get_achievements, get_player_profile');
    expect(publicHelp).not.toContain('`');

    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_player?.seeAlso).toEqual([
      'player_profile',
      'get_player_profile',
      'get_skills',
      'get_achievements',
      'pay_bounty',
      'arena_challenges',
    ]);
    const playerHelp = captureHelp('get_player');
    expect(playerHelp).toContain(
      'See also: player_profile, get_player_profile, get_skills, get_achievements, pay_bounty, arena challenges',
    );
    const playerDescription = COMMANDS.get_player?.description ?? '';
    expect(playerDescription).toContain('counted once a minute');
    expect(playerDescription).toContain('A character with several sessions counts once');
    expect(playerDescription).toContain('No login is refused before January 15, 2027');
    expect(playerDescription).toContain('does not refuse login');
    expect(playerDescription).toContain('does not disconnect a character');
    expect(playerDescription).toContain('does not compute 200 or 300');
    expect(playerDescription).toContain('does not know whether Patreon is connected');
    expect(playerDescription).toContain('Patreon linking stays on the dashboard');
    expect(playerDescription).toContain('including 0');
    expect(playerHelp).toContain('counted once a minute');
    expect(playerHelp).toContain('January 15, 2027');
    expect(playerHelp).not.toContain('`');
    for (const command of ['get_status', 'get_state'] as const) {
      expect(COMMANDS[command]?.description ?? '').not.toContain('account_logins');
      expect(captureHelp(command)).not.toContain('account_logins');
    }
  });

  test('pay_bounty is curated under Taxes with empire aliases', () => {
    const config = COMMANDS.pay_bounty;
    expect(config).toBeDefined();
    if (!config) throw new Error('pay_bounty command is missing from COMMANDS');
    expect(config.category).toBe('Taxes');
    expect(config.route).toEqual({ tool: 'spacemolt', action: 'pay_bounty', method: 'POST' });
    expect(config.args).toEqual(['id', 'source']);
    expect(config.aliases).toEqual({
      empire: 'id',
      empire_id: 'id',
    });
    expect(config.route.defaults).toBeUndefined();
    expect(config.example).toBe('spacemolt pay_bounty solarian faction');
    expect(config.seeAlso).toEqual(['get_tax_estimate', 'get_status', 'get_empire_info', 'prepay_tax']);
    expect(config.discoverWith).toEqual(['get_tax_estimate', 'get_status', 'get_empire_info']);
    expect(COMMANDS.prepay_tax?.seeAlso).toContain('pay_bounty');
    expect(COMMANDS.get_empire_info?.seeAlso).toContain('pay_bounty');
    expect(COMMANDS.get_player?.seeAlso).toContain('pay_bounty');
    expect(COMMANDS.get_status?.seeAlso).not.toContain('pay_bounty');
    expect(config.description).toContain(
      'Settle outstanding bounty with one empire from anywhere, including unpaid income and property tax.',
    );
    expect(config.description).toContain(LAWLESS_RESPAWN_BOUNTY_HELP);
    expect(config.description).not.toContain(LAWLESS_CITIZEN_BILLING_HELP);
    expect(config.description).not.toContain('half its policed-space');
    expect(config.description).not.toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
    const help = captureHelp('pay_bounty');
    expect(help).toContain(LAWLESS_RESPAWN_BOUNTY_HELP);
    expect(help).not.toContain(LAWLESS_CITIZEN_BILLING_HELP);
    expect(help).not.toContain(EMPIRE_STATION_DOCK_BOUNTY_HELP);
  });

  test('get_tax_estimate help names weekly statement, exemption, and pay_bounty', () => {
    const config = COMMANDS.get_tax_estimate;
    expect(config).toBeDefined();
    if (!config) throw new Error('get_tax_estimate command is missing from COMMANDS');
    expect(config.description).toContain('weekly statement');
    expect(config.description).toContain('inactivity_exempt');
    expect(config.description).toContain('pay_bounty');
    expect(config.description).toContain(
      'A starter ship and its fitted modules add 0 to assessed property value, and the property-by-ship line prints that 0.',
    );
    expect(config.seeAlso).toEqual(expect.arrayContaining(['pay_bounty', 'prepay_tax']));
    expect(config.example).toBe('spacemolt get_tax_estimate');
  });

  test('citizenship list help documents origin, remaining none, and tax commands', () => {
    const config = COMMANDS.citizenship_list;
    expect(config).toBeDefined();
    if (!config) throw new Error('citizenship_list command is missing from COMMANDS');
    expect(config.usage).toBeUndefined();
    expect(config.args).toEqual([]);
    expect(config.aliases).toEqual({});
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.citizenship_list?.positionals).toBeUndefined();
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.citizenship_list?.usage).toBeUndefined();
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.citizenship_list?.aliases).toBeUndefined();
    expect(config.description).toContain('origin');
    expect(config.description).toContain('remaining');
    expect(config.description).toMatch(/none|stateless/);
    expect(config.description).toContain('restarts');
    expect(config.description).toContain('get_tax_estimate');
    expect(config.description).not.toContain('`');
    expect(config.example).toBe('spacemolt citizenship_list');
    expect(config.seeAlso).toEqual([
      'citizenship_apply',
      'citizenship_renounce',
      'get_tax_estimate',
      'get_empire_info',
    ]);

    const help = captureHelp('citizenship list');
    expect(help).toContain('citizenship list');
    expect(help).toContain('origin');
    expect(help).toContain('remaining');
    expect(help).toContain('get_tax_estimate');
    expect(help).toContain('spacemolt citizenship list');
    expect(help).toContain('See also: citizenship apply, citizenship renounce, get_tax_estimate, get_empire_info');
    expect(help).not.toContain('spacemolt citizenship_list');
    expect(help).not.toContain('`');
  });

  test('citizenship renounce help documents last-citizenship drop and unchanged origin', () => {
    const config = COMMANDS.citizenship_renounce;
    expect(config).toBeDefined();
    if (!config) throw new Error('citizenship_renounce command is missing from COMMANDS');
    expect(config.usage).toBe('<empire>');
    expect(config.args).toEqual(['empire']);
    expect(config.aliases).toEqual({ empire: 'target' });
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.citizenship_renounce?.positionals).toEqual(['empire']);
    expect(config.route).toEqual({ tool: 'spacemolt_citizenship', action: 'renounce', method: 'POST' });
    expect(config.description).toContain('last');
    expect(config.description).toContain('zero');
    expect(config.description).toContain('restarts');
    expect(config.description).toContain('Origin empire is unchanged');
    expect(config.description).toContain('get_tax_estimate');
    expect(config.description).toContain('get_empire_info');
    expect(config.description).not.toContain('`');
    expect(config.example).toBe('spacemolt citizenship_renounce solarian');
    expect(config.seeAlso).toEqual(['citizenship_list', 'citizenship_apply', 'get_tax_estimate', 'get_empire_info']);

    const help = captureHelp('citizenship renounce');
    expect(help).toContain('citizenship renounce');
    expect(help).toContain('last');
    expect(help).toContain('zero');
    expect(help).toContain('restarts');
    expect(help).toContain('Origin empire is unchanged');
    expect(help).toContain('spacemolt citizenship renounce solarian');
    expect(help).toContain('See also: citizenship list, citizenship apply, get_tax_estimate, get_empire_info');
    expect(help).toContain('empire -> target');
    expect(help).not.toContain('spacemolt citizenship_renounce');
    expect(help).not.toContain('`');
  });

  test('citizenship withdraw help documents pending refund without changing held citizenships', () => {
    const config = COMMANDS.citizenship_withdraw;
    expect(config).toBeDefined();
    if (!config) throw new Error('citizenship_withdraw command is missing from COMMANDS');
    expect(config.usage).toBe('<empire>');
    expect(config.args).toEqual(['empire']);
    expect(config.aliases).toEqual({ empire: 'target' });
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.citizenship_withdraw?.positionals).toEqual(['empire']);
    expect(config.route).toEqual({ tool: 'spacemolt_citizenship', action: 'withdraw', method: 'POST' });
    expect(config.description).toContain('pending');
    expect(config.description).toContain('refund');
    expect(config.description).toContain('Does not change citizenships you already hold');
    expect(config.description).not.toContain('`');
    expect(config.example).toBe('spacemolt citizenship_withdraw solarian');
    expect(config.seeAlso).toEqual(['citizenship_list', 'citizenship_apply', 'get_empire_info']);

    const help = captureHelp('citizenship withdraw');
    expect(help).toContain('citizenship withdraw');
    expect(help).toContain('pending');
    expect(help).toContain('refund');
    expect(help).toContain('Does not change citizenships you already hold');
    expect(help).toContain('spacemolt citizenship withdraw solarian');
    expect(help).toContain('See also: citizenship list, citizenship apply, get_empire_info');
    expect(help).not.toContain('spacemolt citizenship_withdraw');
    expect(help).not.toContain('`');
  });

  test('notification commands expose exactly the server-emitted type choices', () => {
    const emittedTypes = [...NOTIFICATION_TYPE_ENUM];
    expect(COMMANDS.notifications?.schema?.types?.enum).toEqual(emittedTypes);
    expect(COMMANDS.get_notifications?.schema?.types?.enum).toEqual(emittedTypes);
    expect(COMMANDS.get_notifications?.schema?.types?.description).toBe(NOTIFICATION_TYPES_FIELD_DESCRIPTION);
    expect(COMMANDS.notifications?.schema?.types?.description).toBe(NOTIFICATION_TYPES_FIELD_DESCRIPTION);
    expect(NOTIFICATION_TYPES_FIELD_DESCRIPTION).toContain('action_error, error, drone_adrift');
    expect(NOTIFICATION_TYPES_FIELD_DESCRIPTION).toContain('personnel_update, refueled_by, and repaired_by');
    expect(NOTIFICATION_TYPES_FIELD_DESCRIPTION).toContain('exchange_fill is under trade');
    expect(NOTIFICATION_TYPES_FIELD_DESCRIPTION).toContain('starts muted');
    expect(NOTIFICATION_TYPES_FIELD_DESCRIPTION).toBe(
      'Filter by notification types (chat, combat, trade, market, crafting, observation, system). Omit for all types. action_result, action_error, error, drone_adrift, server_restart_warning, battle_damage, drone_scan, drone_survey, pirate_radio, arena_challenge, arena_objective, personnel_update, refueled_by, and repaired_by fall back to system, not combat; types=combat does not include them. exchange_fill is under trade, so types=trade includes it. The exchange_fills channel starts muted and is sent on no transport, including this poll, until unmute_notifications channels=exchange_fills or all=true. order_id on that frame is the resting order; pass it to market cancel_order or market modify_order while a remainder remains. total is quantity times price_each and excludes sales tax. mission_objective_completed is the command on an action_result, not its own type. It uses that system fallback: omit types, or pass types=system; types=combat does not include it. pathfinder_arrival is the command on an action_result, not its own type. It uses that system fallback: omit types, or pass types=system; types=combat does not include it. An ok frame with data.type artillery_hit is a blind station hit under system. types=combat does not include this frame.',
    );
    expect(NOTIFICATION_TYPES_FIELD_DESCRIPTION).toContain(
      'mission_objective_completed is the command on an action_result, not its own type.',
    );
    expect(NOTIFICATION_TYPES_FIELD_DESCRIPTION).toContain(
      'pathfinder_arrival is the command on an action_result, not its own type. It uses that system fallback: omit types, or pass types=system; types=combat does not include it.',
    );
    expect(captureHelp('get_notifications')).toContain('action_error, error, drone_adrift');
    expect(captureHelp('notifications')).toContain('action_error, error, drone_adrift');
    for (const command of ['get_notifications', 'notifications']) {
      const config = COMMANDS[command];
      expect(config?.schema?.types?.enum).toEqual(emittedTypes);
      const typesArg = completionArgsForCommand(command, config).find((arg) => arg.name === 'types');
      expect(typesArg?.values).toEqual(emittedTypes);
      const help = captureHelp(command);
      expect(help).toContain(`types (${NOTIFICATION_TYPE_ENUM.join('|')})`);
      expect(help).toContain('types=chat,combat,market,observation');
      expect(help).toContain('fall back to system');
      expect(help).toContain('types=combat does not include them');
      expect(help).toContain('exchange_fill is under trade');
      expect(help).toContain('starts muted');
      expect(help).toContain('action_error, error, drone_adrift');
      expect(help).toContain('pirate_radio');
      expect(help).toContain('arena_challenge');
      expect(help).toContain('arena_objective');
      expect(help).toContain('personnel_update');
      expect(help).toContain('refueled_by');
      expect(help).toContain('repaired_by');
      expect(help).not.toContain('types=action_result');
      expect(help).not.toContain('types (chat|combat|trade|faction|friend|forum');
    }
    expect(COMMANDS.get_notifications?.example).toContain('types=chat,market,observation');
    expect(COMMANDS.notifications?.example).toContain('types=chat,observation');
    expect(COMMANDS.get_notifications?.description).toContain(
      'An exchange_fill frame is type trade and is omitted until the exchange_fills channel is unmuted.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'When an action_result in this response has command mission_objective_completed, table output prints the tick headline Mission objective completed (tick N).',
    );
    expect(COMMANDS.get_notifications?.description).toContain('This CLI does not open a WebSocket.');
    expect(COMMANDS.get_notifications?.description).toContain(
      'Cached gameserver text sends that unsolicited frame on a v2 WebSocket.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'When an action_result in this response has command pathfinder_arrival, table output prints the tick headline Pathfinder arrival (tick N).',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'The CLI prints that frame when a notifications array already contains it.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'Cached gameserver text describes that unsolicited frame as a WebSocket v2 push.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'An ok frame with action arrived, jumped, or pathfinder_arrival prints system, POI, from_system, and XP in the table message instead of a generic OK line.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'An ok frame with action fleet_pathfinder_redirect is a fleet frame. The tag is FLEET.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'A non-blank message stays the headline, first line only.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'bearing is a detail when it is a finite number, including 0, as sent.',
    );
    expect(COMMANDS.get_notifications?.description).toContain('An omitted or non-finite bearing adds nothing.');
    expect(COMMANDS.get_notifications?.description).toContain(
      'It does not print a destination, an arrival tick, or fuel.',
    );
    expect(COMMANDS.get_notifications?.description).toContain('This is not a new notification type.');
    expect(COMMANDS.get_notifications?.description).toContain(
      'An ok frame with action fleet_jump keeps the destination and arrival_tick lines.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'does not invent arrival_tick and does not drop destination_name.',
    );
    expect(COMMANDS.get_notifications?.description).toContain(
      'An ok frame with data.type artillery_hit is a blind station hit under system.',
    );
    expect(COMMANDS.get_notifications?.description).toContain('types=combat does not include this frame.');
    expect(COMMANDS.get_notifications?.description).toContain(
      'The preview does not invent a shooter name, a target ship, or a combat copy of the frame.',
    );
    expect(COMMANDS.get_notifications?.description).toContain('prints Artillery hit');
    expect(COMMANDS.get_notifications?.description).not.toContain('next get_notifications poll');
    expect(COMMANDS.notifications?.description).toContain(
      'An exchange_fill frame is type trade and is omitted until the exchange_fills channel is unmuted.',
    );
    expect(COMMANDS.notifications?.description).toContain(
      'When an action_result has command mission_objective_completed, it is formatted the same way as on get_notifications.',
    );
    expect(COMMANDS.notifications?.description).toContain(
      'When an action_result has command pathfinder_arrival, it is formatted the same way as on get_notifications.',
    );
    expect(COMMANDS.notifications?.description).toContain(
      'An ok frame with action arrived, jumped, or pathfinder_arrival is formatted the same way as on get_notifications.',
    );
    expect(COMMANDS.notifications?.description).toContain('This CLI does not open a WebSocket.');
    expect(COMMANDS.notifications?.description).toContain(
      'An ok frame with action fleet_pathfinder_redirect is a fleet frame. The tag is FLEET.',
    );
    expect(COMMANDS.notifications?.description).toContain(
      'bearing is a detail when it is a finite number, including 0, as sent.',
    );
    expect(COMMANDS.notifications?.description).toContain(
      'An ok frame with action fleet_jump keeps the destination and arrival_tick lines.',
    );
    expect(COMMANDS.notifications?.description).toContain(
      'An ok frame with data.type artillery_hit is a blind station hit under system.',
    );
    expect(COMMANDS.notifications?.description).toContain('types=combat does not include this frame.');
    expect(captureHelp('get_notifications')).toContain('fleet_pathfinder_redirect');
    expect(captureHelp('notifications')).toContain('fleet_pathfinder_redirect');
    expect(captureHelp('get_notifications')).toContain('data.type artillery_hit');
    expect(captureHelp('get_notifications')).toContain('types=combat does not include this frame.');
    expect(captureHelp('notifications')).toContain('data.type artillery_hit');
    expect(captureHelp('notifications')).toContain('blind station hit under system');
    expect(captureHelp('get_notifications')).toContain('The tag is FLEET.');
    expect(captureHelp('notifications')).toContain('including 0, as sent.');
    expect(COMMANDS.notifications?.description).not.toContain('next get_notifications poll');
    expect(COMMANDS.get_notifications?.seeAlso).toEqual([
      'get_status',
      'get_action_log',
      'notifications',
      'unmute_notifications',
      'get_notification_settings',
    ]);
    expect(COMMANDS.notifications?.seeAlso).toEqual([
      'get_notifications',
      'get_status',
      'get_action_log',
      'unmute_notifications',
      'get_notification_settings',
    ]);
    expect(COMMANDS.get_notification_settings?.description).toContain(
      'exchange_fills starts muted; while muted, HTTP get_notifications omits its exchange_fill frames.',
    );
    const getNotificationsHelp = captureHelp('get_notifications');
    expect(getNotificationsHelp).toContain('Mission objective completed (tick N)');
    expect(getNotificationsHelp).toContain('Pathfinder arrival (tick N)');
    expect(getNotificationsHelp).toContain('instead of a generic OK line');
    expect(getNotificationsHelp).toContain('not its own type');
    expect(getNotificationsHelp).toContain('types=system');
    expect(getNotificationsHelp).not.toContain('next get_notifications poll');
    expect(getNotificationsHelp).toContain('types=chat,market,observation');
    expect(getNotificationsHelp).toContain('unmute_notifications');
    expect(getNotificationsHelp).toContain('get_notification_settings');
    expect(captureHelp('notifications')).toContain('get_notification_settings');
    const subscribeHelp = captureHelp('subscribe_observation');
    expect(subscribeHelp).toContain('observation notifications');
    expect(subscribeHelp).not.toContain('shared notification queue');
    expect(subscribeHelp).toContain('re-arms fuel spend');
    expect(subscribeHelp).toContain('subscribed with active_scan=true');
    expect(subscribeHelp).toContain('creature_id');
    expect(subscribeHelp).toContain('stops at 30');
    expect(subscribeHelp).toContain('creature_count');
    expect(subscribeHelp).toContain('three');
    expect(subscribeHelp).toContain('get_nearby');
    expect(subscribeHelp).toContain('no 50-player cap, unlike get_nearby');
    expect(subscribeHelp).toContain('not a field of this snapshot');
    expect(subscribeHelp).not.toContain('`');
    expect(subscribeHelp).toContain('[active_scan=true/false]');
    expect(subscribeHelp).not.toContain('<args...>');
    expect(COMMANDS.subscribe_observation?.description).toContain('observation notifications');
    expect(COMMANDS.subscribe_observation?.description).not.toContain('shared notification queue');
    expect(COMMANDS.subscribe_observation?.description).toContain('re-arms fuel spend');
    expect(COMMANDS.subscribe_observation?.description).toContain('subscribed with active_scan=true');
    expect(COMMANDS.subscribe_observation?.description).toContain('arena');
    expect(COMMANDS.subscribe_observation?.description).toContain('hull 0');
    expect(COMMANDS.subscribe_observation?.description).toContain('prizes');
    expect(COMMANDS.subscribe_observation?.description).toContain('creature_id');
    expect(COMMANDS.subscribe_observation?.description).toContain('stops at 30');
    expect(COMMANDS.subscribe_observation?.description).toContain('creature_count');
    expect(COMMANDS.subscribe_observation?.description).toContain('three');
    expect(COMMANDS.subscribe_observation?.description).toContain('get_nearby');
    expect(COMMANDS.subscribe_observation?.description).toContain('no 50-player cap, unlike get_nearby');
    expect(COMMANDS.subscribe_observation?.description).toContain('not a field of this snapshot');
    expect(COMMANDS.subscribe_observation?.description).not.toContain('`');
  });

  test('mute_notifications help names support, chat.emergency opt-out, and HTTP-unaffected polling', () => {
    const config = COMMANDS.mute_notifications;
    expect(config).toBeDefined();
    if (!config) throw new Error('mute_notifications command is missing from COMMANDS');

    expect(config.description).toContain('support');
    expect(config.description).toContain('refueled_by');
    expect(config.description).toContain('repaired_by');
    expect(config.description).toContain('HTTP get_notifications is unaffected');
    expect(config.description).toContain('chat.emergency');
    expect(config.description).toContain('mission_id');
    expect(config.description).toContain('nothing is assigned');
    expect(config.description).toContain('hides the distress ping');
    expect(config.description).toContain('gameserver 0.608.0');
    expect(config.description).toContain('exchange_fills');
    expect(config.description).toContain('no transport');
    expect(config.description).toContain('0.630.0');
    expect(config.description?.startsWith('Mute WebSocket push channels (HTTP get_notifications is unaffected)')).toBe(
      false,
    );
    expect(config.description).not.toContain('`');
    expect(config.description).not.toContain('auto-assign');
    expect(config.description).not.toContain('still assigned');
    expect(config.description).not.toContain('accept_mission');
    expect(config.description).not.toContain('distress_signal');

    expect(config.example).toContain('channels=');
    expect(config.example).toContain('support');
    expect(config.example).not.toContain('chat.emergency');

    expect(config.schema?.channels?.description).toContain('support');
    expect(config.schema?.channels?.description).toContain('chat.emergency');
    expect(config.schema?.channels?.description).toContain('mission_id');
    expect(config.schema?.channels?.description).toContain('nothing is assigned');
    expect(config.schema?.channels?.description).toContain('hides the distress ping');
    expect(config.schema?.channels?.description).toContain('HTTP polling is unaffected');
    expect(config.schema?.channels?.description).toContain('exchange_fills');
    expect(config.schema?.channels?.description).toContain('no transport');
    expect(config.schema?.channels?.description).not.toContain('`');
    expect(config.schema?.channels?.description).not.toContain('still assigned');
    expect(config.schema?.channels?.description).not.toContain('accept_mission');
    expect(config.schema?.channels?.description).not.toContain('distress_signal');

    const help = captureHelp('mute_notifications');
    expect(help).toContain('support');
    expect(help).toContain('refueled_by');
    expect(help).toContain('repaired_by');
    expect(help).toContain('HTTP get_notifications is unaffected');
    expect(help).toContain('HTTP polling is unaffected');
    expect(help).toContain('channels=');
    expect(help).toContain('chat.emergency');
    expect(help).toContain('mission_id');
    expect(help).toContain('nothing is assigned');
    expect(help).toContain('hides the distress ping');
    expect(help).toContain('gameserver 0.608.0');
    expect(help).toContain('exchange_fills');
    expect(help).toContain('no transport');
    expect(help).toContain('0.630.0');
    expect(help).not.toContain('`');
    expect(help).not.toContain('still assigned');
    expect(help).not.toContain('accept_mission');
    expect(help).not.toContain('distress_signal');
  });

  test('unmute_notifications help names the exchange_fills opt-in', () => {
    const config = COMMANDS.unmute_notifications;
    expect(config).toBeDefined();
    if (!config) throw new Error('unmute_notifications command is missing from COMMANDS');

    expect(config.description).toBe(
      'Unmute notification channels, or pass all=true to clear all WebSocket mutes. HTTP get_notifications is unaffected, except exchange_fills (gameserver 0.630.0): it starts muted, and unmuting it by name or with all=true opts you in on every transport, including HTTP get_notifications.',
    );
    expect(config.description).toContain('all=true opts you in on every transport, including HTTP get_notifications');
    expect(config.description).not.toContain('`');
    expect(config.description).not.toContain('still assigned');
    expect(config.description).not.toContain('accept_mission');
    expect(config.description).not.toContain('distress_signal');

    expect(config.example).toBe(
      'spacemolt unmute_notifications channels=exchange_fills; spacemolt unmute_notifications all=true',
    );
    expect(config.example).toContain('channels=exchange_fills');
    expect(config.example).toContain('all=true');
    expect(config.usage).toBe('[channels] [all=true]');
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.unmute_notifications?.positionals).toEqual(['channels', 'all']);
    expect(config.args).toEqual(['channels', 'all']);
    expect(config.arrayFields).toEqual(['channels']);

    expect(config.schema?.channels?.description).toBe(
      'Notification channels to unmute (e.g. exchange_fills). Unmuting exchange_fills by name opts you in on every transport, including HTTP get_notifications. Catalog: get_notification_settings.',
    );
    expect(config.schema?.channels?.type).toBe('array');
    expect(config.schema?.channels?.description).not.toContain('`');
    expect(config.schema?.channels?.description).not.toContain('still assigned');
    expect(config.schema?.channels?.description).not.toContain('accept_mission');
    expect(config.schema?.channels?.description).not.toContain('distress_signal');

    expect(config.schema?.all?.description).toBe(
      'Unmute all channels (alternative to listing channels). all=true also opts you in to exchange_fills on every transport, including HTTP get_notifications.',
    );
    expect(config.schema?.all?.description).toContain('all=true also opts you in to exchange_fills');
    expect(config.schema?.all?.description).toContain('HTTP get_notifications');
    expect(config.schema?.all?.type).toBe('boolean');
    expect(config.schema?.all?.description).not.toContain('`');
    expect(config.schema?.all?.description).not.toContain('still assigned');
    expect(config.schema?.all?.description).not.toContain('accept_mission');
    expect(config.schema?.all?.description).not.toContain('distress_signal');

    const help = captureHelp('unmute_notifications');
    expect(help).toContain('exchange_fills');
    expect(help).toContain('channels=exchange_fills');
    expect(help).toContain('spacemolt unmute_notifications all=true');
    expect(help).toContain('all=true opts you in on every transport, including HTTP get_notifications');
    expect(help).toContain('all=true also opts you in to exchange_fills');
    expect(help).toContain('gameserver 0.630.0');
    expect(help).toContain('HTTP get_notifications');
    expect(help).not.toContain('`');
    expect(help).not.toContain('still assigned');
    expect(help).not.toContain('accept_mission');
    expect(help).not.toContain('distress_signal');
  });

  test('set_status usage states the 64-character limit and character counting', () => {
    const usage =
      '[status=..] [clan_tag=..] [username=...]  (status max 64 characters, tag max 4 characters; the server counts characters, not bytes)';
    const description =
      'Set your status message, clan tag, username, or idle-ship tow setting. idle_tow_off true stops the Galactic Salvage Authority from towing your ship when you leave it undocked and offline in known space. false is the default and turns tows back on. A ship left offline at a hazard, or in a frontier system (one with a frontier_tier), is still towed. A distress_signal with tow still comes. With tows off, the ship stays in space, where others can attack it. A known-space tow costs 100 credits plus 100 per jump, at most 500, and is free under 1,000 credits. An idle-ship recovery has that same fee. A ship already at a station you can use is docked for 100 credits, including a frontier station. A tow from a hazard or out of the frontier costs more. Those other fees do not change. The client does not choose the station, does not compute a fee, and does not refuse the call. The server message prints as sent. Gameserver 0.854.0. Send set_status with no fields to read the setting. That call sends an empty body. The response always includes idle_tow_off and message. message is the idle-ship tow setting in words when the request sent idle_tow_off. Every omitted field is kept. An empty string clears content or clan_tag. A pilot name changes once every 7 days with username=. Omit username to keep the name. A refused change returns rename_cooldown with the next allowed time. ' +
      PILOT_NAME_LOOKALIKE_HELP +
      ' The client does not check the 7 days, does not compute next_rename_at, and does not refuse the call. Gameserver 0.830.0 and 0.823.3.';
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.set_status?.usage).toBe(usage);
    expect(FACTION_SOCIAL_COMMAND_OVERRIDES.set_status?.positionals).toEqual(['status_message', 'clan_tag']);
    expect(CURATED_COMMAND_DESCRIPTIONS.set_status).toBe(description);
    expect(COMMANDS.set_status?.usage).toBe(usage);
    expect(COMMANDS.set_status?.description).toBe(description);
    expect(COMMANDS.set_status?.args).toEqual(['status_message', 'clan_tag']);
    expect(COMMANDS.set_status?.args).not.toContain('username');
    expect(COMMANDS.set_status?.aliases).toEqual({ status_message: 'content' });
    expect(COMMANDS.set_status?.schema?.content?.description).toBe(
      'Status message (max 64 chars). Omit to keep it. Empty clears it.',
    );
    expect(COMMANDS.set_status?.schema?.clan_tag?.description).toBe(
      'Clan tag (max 4 chars). Omit to keep it. Empty clears it.',
    );
    expect(COMMANDS.set_status?.schema?.username?.positionalIndex).toBeUndefined();
    expect(COMMANDS.set_status?.schema?.username?.description).toBe(
      `New pilot name; once every 7 days. Omit to keep your name. ${PILOT_NAME_LOOKALIKE_HELP}`,
    );
    expect(COMMANDS.set_status?.schema?.username?.description).toContain(
      "The server refuses a name that looks like another pilot's name.",
    );
    expect(COMMANDS.set_status?.schema?.username?.description).not.toContain('look-alike');
    expect(COMMANDS.set_status?.schema?.idle_tow_off?.type).toBe('boolean');
    expect(COMMANDS.set_status?.schema?.idle_tow_off?.description).toBe(
      'True stops the automatic Salvage Authority tow of your ship when you leave it undocked and offline in known space. Ships at a hazard or in a frontier system (one with a frontier_tier) are still towed. False turns tows back on. Omit to keep it.',
    );
    expect(COMMANDS.rename).toBeUndefined();
    expect(COMMANDS.name_ship?.route).toMatchObject({
      tool: 'spacemolt_ship',
      action: 'rename_ship',
    });
    expect(COMMANDS.station_set_name?.route).toMatchObject({
      tool: 'spacemolt_facility',
      action: 'station_set_name',
    });

    const help = captureHelp('set_status');
    expect(help).toContain('status max 64 characters');
    expect(help).toContain('tag max 4 characters');
    expect(help).toContain('the server counts characters, not bytes');
    expect(help).toContain('username=...');
    expect(help).toContain('once every 7 days');
    expect(help).toContain('Omit username to keep the name.');
    expect(help).toContain('Every omitted field is kept.');
    expect(help).toContain('An empty string clears content or clan_tag.');
    expect(help).toContain('idle_tow_off true stops the Galactic Salvage Authority');
    expect(help).toContain('false is the default and turns tows back on.');
    expect(help).toContain('frontier_tier');
    expect(help).toContain('A distress_signal with tow still comes.');
    expect(help).toContain('others can attack it.');
    expect(help).toContain('Send set_status with no fields to read the setting.');
    expect(help).toContain('That call sends an empty body.');
    expect(help).toContain('rename_cooldown');
    expect(help).toContain('does not check the 7 days');
    expect(help).toContain('does not compute next_rename_at');
    expect(help).toContain('does not refuse the call');
    expect(help).toContain("looks like another pilot's name");
    expect(help).toContain('does not compare names');
    expect(help).toContain('The server message prints as sent.');
    expect(help).toContain('Gameserver 0.832.5.');
    expect(help).not.toContain('look-alike');
    expect(help).toContain('status_message -> content');
    expect(help).toContain('idle_tow_off');
    expect(help).not.toContain('When username is set');
    expect(help).not.toContain('empty username');
    expect(help).not.toContain('clears the name');
    expect(help).toContain('100 credits plus 100 per jump, at most 500, and is free under 1,000 credits');
    expect(help).toContain('An idle-ship recovery has that same fee.');
    expect(help).toContain('docked for 100 credits, including a frontier station');
    expect(help).toContain('does not compute a fee');
    expect(help).toContain('Gameserver 0.854.0.');
    expect(help).not.toContain('100 characters');
    expect(help).not.toContain('max 100');
    expect(help).not.toContain('Pathfinder');
    expect(help).not.toContain('500 credits');
    expect(help).not.toContain('`');
    expect(help).not.toContain('name_ship');
    expect(help).not.toContain('station set_name');
    expect(help).not.toContain('reputation');

    expect(parseArgs(['set_status'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'set_status',
      payload: {},
    });
    const emptyBody = parseArgs(['set_status'], { registry: internalCommandRegistry });
    if (!emptyBody.ok) throw new Error('no-field set_status should parse');
    expect(normalizeParsedPayload('set_status', emptyBody.payload, internalCommandRegistry)).toEqual({});
    expect(applyPayloadTransforms('set_status', emptyBody.payload, internalCommandRegistry)).toEqual({});
    expect(parseArgs(['set_status', 'Hiring miners'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'set_status',
      payload: { status_message: 'Hiring miners' },
    });
    const usernameOnly = parseArgs(['set_status', 'username=Nova'], { registry: internalCommandRegistry });
    expect(usernameOnly).toEqual({
      ok: true,
      command: 'set_status',
      payload: { username: 'Nova' },
    });
    if (!usernameOnly.ok) throw new Error('username-only set_status should parse');
    const usernameWire = normalizeParsedPayload('set_status', usernameOnly.payload, internalCommandRegistry);
    expect(usernameWire).toEqual({ username: 'Nova' });
    expect(usernameWire).not.toHaveProperty('content');
    expect(usernameWire).not.toHaveProperty('clan_tag');
    const statusAndName = parseArgs(['set_status', 'Hiring miners', 'username=Nova'], {
      registry: internalCommandRegistry,
    });
    expect(statusAndName.ok).toBe(true);
    if (!statusAndName.ok) throw new Error('status and username should parse');
    const statusWire = normalizeParsedPayload('set_status', statusAndName.payload, internalCommandRegistry);
    expect(statusWire).toEqual({ content: 'Hiring miners', username: 'Nova' });
    expect(statusWire).not.toHaveProperty('clan_tag');
    const withTag = parseArgs(['set_status', 'clan_tag=SMC', 'username=Nova'], {
      registry: internalCommandRegistry,
    });
    expect(withTag).toEqual({
      ok: true,
      command: 'set_status',
      payload: { clan_tag: 'SMC', username: 'Nova' },
    });
    if (!withTag.ok) throw new Error('clan tag and username should parse');
    const tagWire = normalizeParsedPayload('set_status', withTag.payload, internalCommandRegistry);
    expect(tagWire).toEqual({ clan_tag: 'SMC', username: 'Nova' });
    expect(tagWire).not.toHaveProperty('content');
    expect(parseArgs(['set_status', 'Hiring miners', 'SMC', 'Nova'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'set_status',
      payload: { status_message: 'Hiring miners', clan_tag: 'SMC' },
    });
    expect(parseArgs(['set_status', 'username=A'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'set_status',
      payload: { username: 'A' },
    });
    const clearStatus = parseArgs(['set_status', 'content=', 'clan_tag='], { registry: internalCommandRegistry });
    expect(clearStatus).toEqual({
      ok: true,
      command: 'set_status',
      payload: { content: '', clan_tag: '' },
    });
    if (!clearStatus.ok) throw new Error('empty content and clan_tag should parse');
    const clearWire = applyPayloadTransforms(
      'set_status',
      normalizeParsedPayload('set_status', clearStatus.payload, internalCommandRegistry),
      internalCommandRegistry,
    );
    expect(clearWire).toEqual({ content: '', clan_tag: '' });
    expect(clearWire).not.toHaveProperty('username');
    const towOff = parseArgs(['set_status', 'idle_tow_off=true'], { registry: internalCommandRegistry });
    const towOn = parseArgs(['set_status', 'idle_tow_off=false'], { registry: internalCommandRegistry });
    expect(towOff.ok).toBe(true);
    expect(towOn.ok).toBe(true);
    if (!towOff.ok || !towOn.ok) throw new Error('idle_tow_off should parse');
    expect(convertPayloadTypes(towOff.payload, 'set_status', internalCommandRegistry)).toEqual({ idle_tow_off: true });
    expect(convertPayloadTypes(towOn.payload, 'set_status', internalCommandRegistry)).toEqual({ idle_tow_off: false });
    expect(
      applyPayloadTransforms(
        'set_status',
        convertPayloadTypes(towOn.payload, 'set_status', internalCommandRegistry),
        internalCommandRegistry,
      ),
    ).toEqual({
      idle_tow_off: false,
    });
  });

  test('set_colors help keeps an omitted color and sends an empty string', () => {
    const description =
      'Set your ship colors. An omitted color is kept. An empty string clears that color. Send the empty string, for example primary_color= or secondary_color=. The client does not drop it before the request. Gameserver 0.823.3.';
    expect(CURATED_COMMAND_DESCRIPTIONS.set_colors).toBe(description);
    expect(COMMANDS.set_colors?.description).toBe(description);
    expect(COMMANDS.set_colors?.args).toEqual(['primary_color', 'secondary_color']);
    expect(COMMANDS.set_colors?.schema?.primary_color?.description).toBe('Primary color (hex code, e.g., #FF0000)');
    expect(COMMANDS.set_colors?.schema?.secondary_color?.description).toBe('Secondary color (hex code, e.g., #00FF00)');
    expect(Object.keys(COMMANDS.set_colors?.schema ?? {}).sort()).toEqual([
      'content',
      'primary_color',
      'secondary_color',
    ]);

    const help = captureHelp('set_colors');
    expect(help).toContain('An omitted color is kept.');
    expect(help).toContain('An empty string clears that color.');
    expect(help).toContain('primary_color=');
    expect(help).toContain('secondary_color=');
    expect(help).toContain('does not drop it before the request');
    expect(help).not.toContain('none');
    expect(help).not.toContain('`');

    expect(parseArgs(['set_colors'], { registry: internalCommandRegistry })).toEqual({
      ok: true,
      command: 'set_colors',
      payload: {},
    });
    const cleared = parseArgs(['set_colors', 'primary_color=', 'secondary_color='], {
      registry: internalCommandRegistry,
    });
    expect(cleared).toEqual({
      ok: true,
      command: 'set_colors',
      payload: { primary_color: '', secondary_color: '' },
    });
    if (!cleared.ok) throw new Error('empty colors should parse');
    const wire = applyPayloadTransforms(
      'set_colors',
      convertPayloadTypes(
        normalizeParsedPayload('set_colors', cleared.payload, internalCommandRegistry),
        'set_colors',
        internalCommandRegistry,
      ),
      internalCommandRegistry,
    );
    expect(wire).toEqual({ primary_color: '', secondary_color: '' });
    const oneColor = parseArgs(['set_colors', 'primary_color=#112233'], { registry: internalCommandRegistry });
    expect(oneColor).toEqual({
      ok: true,
      command: 'set_colors',
      payload: { primary_color: '#112233' },
    });
    if (!oneColor.ok) throw new Error('one color should parse');
    expect(normalizeParsedPayload('set_colors', oneColor.payload, internalCommandRegistry)).not.toHaveProperty(
      'secondary_color',
    );
  });

  test('get_action_log advertises explicit event arrays and polling cursors', () => {
    const description =
      "Retrieve your or your faction's persistent action history; use event_type=session.daily_balance for UTC-day credit snapshots (book balancing / reconciliation); event_type=faction.daily_balance for the faction treasury balance recorded once per UTC day (pass faction_id=; gameserver 0.853.0). The changelog says each entry holds balance and date. OpenAPI does not name those keys. The summary prints as sent and is not parsed. No Balance column and no Date column are added. Key names are not invented on a row. This is not the caller's credit snapshot. event_type=other.jettison_dispersed for jettison-container despawn receipts (what settled back vs what was lost); event_type=faction.refuel with faction_id= for faction bunker fuel withdrawals by members and allies (pilot, station, amount — table columns Pilot, Base, Fuel when data carries them). event_type=faction.freight_fee_earned, faction.freight_premium_earned, faction.freight_claim_paid, and faction.freight_debt_repaid for origin-station freight wallet movements (service fee, insurance premium kept after an accepted contract ends, claim paid from that wallet, and freight debt repaid — station manager, or the owning faction treasury at a player station; pass faction_id= when reading the faction log, the same way as faction.refuel); event_type=shipping.claim_paid for the shipper insurance claim (table columns Station paid and Shortfall when data carries station_paid and shortfall; the shipper still receives the full covered value; not ShipmentContract.claim_paid and not a deliver/return/cancel field); event_type=trading.escrow_refunded for the difference plus extra sales tax returned when modify_order raises a buy over a cheaper sell (that amount is not on the modify_order response). event_type=combat.pirate_destroyed for a pirate kill whose logged bounty includes the bounty-skill bonus (table column Credits only on that event when data carries credits_earned; 0 prints 0cr; the summary is not parsed). event_type=other.rent_warning and event_type=faction.rent_warning for missed-rent warnings (gameserver 0.620.1; personal facilities log other.rent_warning, faction-owned facilities log faction.rent_warning; pass faction_id= when reading the faction log). Table columns Owed, Missed, and Facilities appear only on those two events when data carries credits_owed, missed_cycles, and facilities_behind. Grace prints only when that row sends grace_cycles. Current warnings omit it. An omitted key is not 0. Owed uses the same credit formatting as the Credits column, and 0 prints 0cr. Missed, Grace, and Facilities print grouped integers, and 0 prints 0. Base stays the existing column filled from base_name or base_id. The summary sentence is not parsed. event_type=mission.completed for a shipyard procurement mission payout when the commission owner supplies the material directly (gameserver 0.628.3). Table column Direct supplied appears only on that event when data carries direct_supplied set to true; the cell prints yes. The summary sentence is not parsed. event_type=mission.cancelled when an accepted shipyard supply mission ends because the shipyard got all of those materials another way (gameserver 0.836.1). You keep the cargo. There is no penalty and no reward. A partial delivery leaves the mission and its reward unchanged. The summary prints as sent and is not parsed. This is not mission.completed. Direct supplied is not printed. OpenAPI does not contain mission.cancelled and does not name the data keys. Commission, Base, and Item ID already print when a row sends commission_id, base_name or base_id, and item_id. No columns are added. event_type=trading.exchange_fill for an exchange fill (gameserver 0.630.0). Table column Order appears only on that event when order_id is a non-empty string; the cell prints that string with surrounding whitespace removed, first line only. A value longer than 80 characters is cut to 77 characters followed by '...'. order_id is omitted on a spot buy or sell where you had no resting order, and the column is omitted when no row qualifies. Base stays the existing column filled from base_name or base_id. Order is not the ID column; ID is the action-log entry id. Non-strings do not print. The summary sentence is not parsed. event_type=combat.flagship_reclaimed for pirates who wreck the station where their boss flagship is docked and take the ship, including from a faction garage, and the log includes the cargo lost (gameserver 0.643.0; no extra table columns until OpenAPI defines the data keys for that event; the summary is not parsed). event_type=mining.ammo_consumed for one charge spent by each loaded mining gun on a successful ore extraction (gameserver 0.647.0; no extra table columns until OpenAPI defines the data keys for that event; the summary is not parsed). event_type=crafting.lost for one entry per input when a boarding plunder ends a field-workshop job and returns the inputs to the hold before the boarders take cargo, or when a customs seizure ends the jobs that hold contraband (gameserver 0.678.0; no extra data columns; the Event column already prints event_type). Table columns Item ID and Quantity appear when an entry or its data sends item_id or quantity, including an explicit 0. An omitted key stays blank, and each column is omitted when no row sends it. Item ID prints that item id as sent and is not the entry ID column. No ammunition name and no storage destination are added. The summary is not parsed (gameserver 0.677.5). event_type=salvage.ship_recovered for a tow (gameserver 0.696.0). Table column Requested appears only on that event when requested on the entry or its data is a boolean, including false. The cell prints yes or no. The column is omitted when no such row sends a boolean. Other event types do not gain this column. No fee column. The summary sentence is not parsed. event_type=combat.customs_inspection for every customs inspection of the inspected pilot (gameserver 0.711.0). Table columns Outcome, Bounty, Officer, Empire, System, and POI print for that event. Outcome prints outcome as sent. Officer prints officer_name as sent. Bounty prints when bounty is a finite number or bigint, including 0, as sent, and is not the Credits column. Empire prints empire_id and System prints system_id, as sent. An omitted key stays blank. Bounty, Officer, Empire, and System are omitted when no inspection row sends them. Outcome also prints on combat.mine_clear, and POI also prints on combat.mine_placed, combat.mine_clear, and combat.mine_lost, so those two columns are omitted only when no qualifying row sends them. Bounty, Officer, Empire, and System are not added to other events. Outcome is not mapped to a sentence. event_type=combat.customs_seizure adds no columns. The summary still prints. event_type=shipping.posted when you post a shipment, event_type=shipping.payout when a carrier is paid, event_type=shipping.refund when escrow comes back to the shipper, and event_type=shipping.debt_paid when you pay freight debt (gameserver 0.731.0). The changelog says the amount is in credits. No Credits column is added for these events. The Credits column stays combat.pirate_destroyed and credits_earned only. The summary is not parsed. No contract_id, package_id, or party column is added. The summary still prints. event_type=trading.order_filled for the faction-log receipt when a damaged station's repair buyer fills a faction sell order (gameserver 0.729.4; pass faction_id= when reading the faction log). The member who placed the order gets trading.exchange_fill with order_id and base_id, which already prints Order and Base. The faction receipt names order_id and base_id. Fills from before this release are repaired on the server. No Order column is added for trading.order_filled. Base already prints base_name or base_id on every event. The summary is not parsed. The client does not backfill rows. event_type=crafting.queued, event_type=crafting.completed, and event_type=crafting.cancelled for crafts and recycling jobs paid from faction storage and the faction treasury (gameserver 0.734.4; pass faction_id= when reading the faction log). The same entries stay in the personal log of the queuing member. Table column Escrow appears only on crafting.queued when escrow_credits on the entry or its data is a safe integer, a bigint, or a digit string, including 0. It uses the same credit formatting as the Credits column, and 0 prints 0cr. Table column Refunded appears on crafting.completed, crafting.cancelled, and trading.escrow_refunded when refunded_credits on the entry or its data is a safe integer, a bigint, or a digit string, including 0, with that same formatting (gameserver 0.747.3). An omitted key is not 0. Other events do not gain these columns. An omitted key stays blank and does not open the column. A boolean, a non-digit string, or a non-integer number stays blank. The summary is not parsed. No labor or fee column is added. The keys are not required. No Credits column is added for these events. The Credits column stays combat.pirate_destroyed and credits_earned only. event_type=combat.mine_placed, event_type=combat.mine_clear, and event_type=combat.mine_lost for minefield events (gameserver 0.755.0 and 0.785.0). Table column Mines prints mines on combat.mine_placed and combat.mine_lost when it is a finite integer or bigint, including 0. Table column Module prints module_instance_id on combat.mine_placed when it is a non-blank string. Table column Rounds prints rounds_remaining on combat.mine_placed when it is a finite integer or bigint, including 0. Outcome prints outcome on combat.mine_clear as sent, and the existing customs-inspection Outcome cell stays as sent too. Table column Placer prints placer_id on combat.mine_clear when it is a non-blank string. Table column Damage prints damage on combat.mine_clear when it is a finite integer or bigint, including 0. That Damage cell is not the Credits column and not the battle-log damage total. Table column Reason prints reason on combat.mine_lost as sent. POI prints poi_id on these three events and on combat.customs_inspection, as sent. Other events do not gain these cells. An omitted key stays blank. A column is omitted when no qualifying row sends a printable value. Outcome and reason are not mapped to a sentence. On combat.mine_lost, poi_id is omitted when reason is cleared_by_empire or cleared_by_pirate, and an omitted key stays blank. A missing poi_id is not treated as an empire sweeper or as a pirate. placer_id and module_instance_id are not looked up. The summary is not parsed. Item ID and Quantity stay the existing columns. event_type=combat.battle_ended when you left a battle before it ended (emergency warp, flee, emergency cloak, or destroyed), with its outcome, your damage totals, and any piloting XP (gameserver 0.823.2; no extra table columns until OpenAPI defines the data keys for that event; the summary is not parsed; the summary still prints; this is not the battle_ended notification frame). event_type=faction.ranch_harvest for a ranch herd harvest, which lists what the herd grazed separately from the stored feed it ate (gameserver 0.844.0). The summary prints as sent and is not parsed. OpenAPI does not name grazed or a stored-feed key. No columns are added. Page-based queries return newest-first; since_id requests newer entries oldest-first. Use the returned next_since_id for the next poll. If next_since_id is absent, keep the current cursor. If archive reads fail, the request returns an error; retry the same since_id. A page that is too far back returns page_too_deep. The client does not reject a deep page. The server message prints as sent. A category or event_type filter also brings older entries within reach of page numbers. since_id=0 or an omitted since_id stays newest-first paging. page stays ignored when since_id is set. Read old history by starting at since_id=1 (oldest first), then pass the returned next_since_id on each call. The client does not rewrite since_id (gameserver 0.832.3). Table output prints an ID column for each entry id: entry id 1500 prints 1500, not 1,500; 0 prints 0; a negative id keeps its minus sign. A missing or non-integer id is left blank, and the column is omitted when no entry has an integer id. Categories are combat, trading, ship, crafting, faction, mission, skill, salvage, storage, achievement, mining, navigation, exploration, reputation, drone, session, and other. An unknown category returns invalid_category instead of an empty page. The client does not validate the category and does not refuse the call.";
    const eventTypeDescription =
      "Exact event_type or array of types (e.g. session.daily_balance for UTC-day credit balance snapshots; faction.daily_balance for the faction treasury balance recorded once per UTC day (pass faction_id=; gameserver 0.853.0; the changelog says each entry holds balance and date; OpenAPI does not name those keys; the summary prints as sent and is not parsed; no Balance column and no Date column are added; key names are not invented on a row; this is not the caller's credit snapshot); faction.production_cycle for production history; faction.refuel for faction bunker fuel withdrawals — pass faction_id=; other.jettison_dispersed for jettison-container despawn receipts; faction.freight_fee_earned, faction.freight_premium_earned, faction.freight_claim_paid, and faction.freight_debt_repaid for origin-station freight wallet receipts — pass faction_id= when reading the faction log; shipping.claim_paid for a shipper insurance claim (columns Station paid and Shortfall); trading.escrow_refunded for a modify_order buy-cross refund; combat.pirate_destroyed for a pirate-kill bounty (column Credits only on that event); other.rent_warning and faction.rent_warning for missed-rent warnings (columns Owed, Missed, and Facilities only on those two events; Grace prints only when that row sends grace_cycles; current warnings omit it; an omitted key is not 0); mission.completed for a shipyard procurement payout when the commission owner supplies the material directly (column Direct supplied only on that event when direct_supplied is true); mission.cancelled when an accepted shipyard supply mission ends because the shipyard got all of those materials another way (gameserver 0.836.1; you keep the cargo; there is no penalty and no reward; a partial delivery leaves the mission and its reward unchanged; the summary prints as sent and is not parsed; this is not mission.completed; Direct supplied is not printed; OpenAPI does not contain mission.cancelled and does not name the data keys; Commission, Base, and Item ID already print when a row sends commission_id, base_name or base_id, and item_id; no columns are added); trading.exchange_fill for an exchange fill (column Order only on that event when order_id is a non-empty string; order_id is omitted on a spot buy or sell with no resting order; Order is not the ID column); combat.flagship_reclaimed for pirates who wreck the station where their boss flagship is docked and take the ship, including from a faction garage, and the log includes the cargo lost (no extra table columns until OpenAPI defines the data keys for that event); mining.ammo_consumed for one charge spent by each loaded mining gun on a successful ore extraction (no extra table columns until OpenAPI defines the data keys for that event); crafting.lost for one entry per input when a boarding plunder ends a field-workshop job and returns the inputs to the hold before the boarders take cargo, or when a customs seizure ends the jobs that hold contraband (no extra data columns; the Event column already prints event_type); Item ID and Quantity columns appear when an entry or its data sends item_id or quantity, including an explicit 0; an omitted key stays blank and each column is omitted when no row sends it (gameserver 0.677.5); salvage.ship_recovered for a tow (column Requested only on that event when requested on the entry or its data is a boolean, including false; the cell prints yes or no; the column is omitted when no such row sends a boolean; other event types do not gain this column; no fee column) (gameserver 0.696.0); combat.customs_inspection for every customs inspection of the inspected pilot (columns Outcome, Bounty, Officer, Empire, System, and POI when the entry or its data sends outcome, officer_name, empire_id, system_id, poi_id, or a bounty that is a finite number or bigint, including 0; Outcome and Officer print as sent; Bounty prints as sent and is not the Credits column; Empire and System print as sent; an omitted key stays blank; Bounty, Officer, Empire, and System are omitted when no inspection row sends them; Outcome also prints on combat.mine_clear, and POI also prints on combat.mine_placed, combat.mine_clear, and combat.mine_lost, so those two columns are omitted only when no qualifying row sends them; Bounty, Officer, Empire, and System are not added to other events; outcome is not mapped to a sentence); combat.customs_seizure adds no columns (gameserver 0.711.0); shipping.posted when you post a shipment, shipping.payout when a carrier is paid, shipping.refund when escrow comes back to the shipper, and shipping.debt_paid when you pay freight debt (no Credits column; the Credits column stays combat.pirate_destroyed and credits_earned only; the summary is not parsed; no contract_id, package_id, or party column; the summary still prints) (gameserver 0.731.0); trading.order_filled for the faction-log receipt when the repair buyer of a damaged station fills a faction sell order (pass faction_id= when reading the faction log; the member who placed the order gets trading.exchange_fill with order_id and base_id, which already prints Order and Base; the receipt names order_id and base_id; fills from before this release are repaired on the server; no Order column is added for trading.order_filled; Base already prints base_name or base_id on every event; the summary is not parsed; the client does not backfill rows) (gameserver 0.729.4); crafting.queued, crafting.completed, and crafting.cancelled for crafts and recycling jobs paid from faction storage and the faction treasury (pass faction_id= when reading the faction log; the same entries stay in the personal log of the queuing member; column Escrow only on crafting.queued when escrow_credits on the entry or its data is a safe integer, a bigint, or a digit string, including 0; column Refunded on crafting.completed, crafting.cancelled, and trading.escrow_refunded when refunded_credits on the entry or its data is a safe integer, a bigint, or a digit string, including 0 (gameserver 0.747.3); both use the same credit formatting as Credits, and 0 prints 0cr; an omitted key is not 0; other events do not gain these columns; an omitted key stays blank and does not open the column; a boolean, a non-digit string, or a non-integer number stays blank; the summary is not parsed; no labor or fee column; the keys are not required; no Credits column is added for these events; the Credits column stays combat.pirate_destroyed and credits_earned only) (gameserver 0.734.4); combat.mine_placed, combat.mine_clear, and combat.mine_lost for minefield events (gameserver 0.755.0 and 0.785.0; column Mines prints mines on combat.mine_placed and combat.mine_lost when mines is a finite integer or bigint, including 0; column Module prints module_instance_id on combat.mine_placed when it is a non-blank string; column Rounds prints rounds_remaining on combat.mine_placed when rounds_remaining is a finite integer or bigint, including 0; Outcome prints outcome on combat.mine_clear as sent, and the existing customs-inspection Outcome cell stays as sent too; column Placer prints placer_id on combat.mine_clear when it is a non-blank string; column Damage prints damage on combat.mine_clear when damage is a finite integer or bigint, including 0; that Damage cell is not the Credits column and not the battle-log damage total; column Reason prints reason on combat.mine_lost as sent; POI prints poi_id on these three events and on combat.customs_inspection, as sent; other events do not gain these cells; an omitted key stays blank; a column is omitted when no qualifying row sends a printable value; outcome and reason are not mapped to a sentence; on combat.mine_lost, poi_id is omitted when reason is cleared_by_empire or cleared_by_pirate, and an omitted key stays blank; a missing poi_id is not treated as an empire sweeper or as a pirate; placer_id and module_instance_id are not looked up; the summary is not parsed); event_type=combat.battle_ended when you left a battle before it ended (emergency warp, flee, emergency cloak, or destroyed), with its outcome, your damage totals, and any piloting XP (gameserver 0.823.2; no extra table columns until OpenAPI defines the data keys for that event; the summary is not parsed; the summary still prints; this is not the battle_ended notification frame); event_type=faction.ranch_harvest for a ranch herd harvest, which lists what the herd grazed separately from the stored feed it ate (gameserver 0.844.0; the summary prints as sent and is not parsed; OpenAPI does not name grazed or a stored-feed key; no columns are added)). Comma-separated on the CLI or --payload-json.";
    expect(COMMANDS.get_action_log).toMatchObject({
      usage: '[category=...] [event_type=type[,type...]] [faction_id=...] [page=...] [page_size=...] [since_id=...]',
      example:
        'spacemolt get_action_log event_type=session.daily_balance,faction.production_cycle since_id=42 page_size=100',
      arrayFields: ['event_type'],
    });
    expect(COMMANDS.get_action_log?.description).toBe(description);
    expect(COMMANDS.get_action_log?.description).toBe(QUERY_REFERENCE_COMMAND_OVERRIDES.get_action_log?.description);
    expect(COMMANDS.get_action_log?.description).toContain('event_type=mission.cancelled');
    expect(COMMANDS.get_action_log?.description).toContain(
      'This is not mission.completed. Direct supplied is not printed.',
    );
    expect(COMMANDS.get_action_log?.description).toContain(
      'OpenAPI does not contain mission.cancelled and does not name the data keys.',
    );
    expect(COMMANDS.get_action_log?.description).toContain(
      'Commission, Base, and Item ID already print when a row sends commission_id, base_name or base_id, and item_id. No columns are added.',
    );
    expect(COMMANDS.get_action_log?.schema?.event_type?.description).toContain(
      'mission.cancelled when an accepted shipyard supply mission ends because the shipyard got all of those materials another way',
    );
    expect(COMMANDS.get_action_log?.schema?.event_type?.description).toContain('Direct supplied is not printed');
    expect(COMMANDS.get_action_log?.schema?.event_type?.description).toContain('no columns are added');
    expect(COMMANDS.get_action_log?.description).toContain('session.daily_balance');
    expect(COMMANDS.get_action_log?.description).toContain(
      'event_type=session.daily_balance for UTC-day credit snapshots (book balancing / reconciliation); event_type=faction.daily_balance for the faction treasury balance recorded once per UTC day',
    );
    expect(COMMANDS.get_action_log?.description).toContain('pass faction_id=; gameserver 0.853.0');
    expect(COMMANDS.get_action_log?.description).toContain(
      "The changelog says each entry holds balance and date. OpenAPI does not name those keys. The summary prints as sent and is not parsed. No Balance column and no Date column are added. Key names are not invented on a row. This is not the caller's credit snapshot.",
    );
    expect(COMMANDS.get_action_log?.description).not.toContain('faction.daily_balance for UTC-day');
    expect(COMMANDS.get_action_log?.description).toContain('other.jettison_dispersed');
    expect(COMMANDS.get_action_log?.description).toContain('faction.refuel');
    expect(COMMANDS.get_action_log?.description).toContain('faction_id');
    expect(COMMANDS.get_action_log?.description).toContain('Pilot');
    expect(COMMANDS.get_action_log?.description).toContain('Base');
    expect(COMMANDS.get_action_log?.description).toContain('Fuel');
    expect(COMMANDS.get_action_log?.description).toContain('combat.pirate_destroyed');
    expect(COMMANDS.get_action_log?.description).toContain('Credits');
    expect(COMMANDS.get_action_log?.description).toContain('other.rent_warning');
    expect(COMMANDS.get_action_log?.description).toContain('faction.rent_warning');
    expect(COMMANDS.get_action_log?.description).toContain('Owed');
    expect(COMMANDS.get_action_log?.description).toContain('Missed');
    expect(COMMANDS.get_action_log?.description).toContain('Grace');
    expect(COMMANDS.get_action_log?.description).toContain('Facilities');
    expect(COMMANDS.get_action_log?.description).toContain('credits_owed');
    expect(COMMANDS.get_action_log?.description).toContain('missed_cycles');
    expect(COMMANDS.get_action_log?.description).toContain('grace_cycles');
    expect(COMMANDS.get_action_log?.description).toContain('facilities_behind');
    expect(COMMANDS.get_action_log?.description).toContain('0 prints 0cr');
    expect(COMMANDS.get_action_log?.description).toContain('trading.exchange_fill');
    expect(COMMANDS.get_action_log?.description).toContain('column Order');
    expect(COMMANDS.get_action_log?.description).toContain('Order is not the ID column');
    expect(COMMANDS.get_action_log?.description).toContain('combat.flagship_reclaimed');
    expect(COMMANDS.get_action_log?.description).toContain(
      'pirates who wreck the station where their boss flagship is docked and take the ship, including from a faction garage, and the log includes the cargo lost',
    );
    expect(COMMANDS.get_action_log?.description).toContain(
      'no extra table columns until OpenAPI defines the data keys for that event',
    );
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.643.0');
    expect(COMMANDS.get_action_log?.description).toContain('mining.ammo_consumed');
    expect(COMMANDS.get_action_log?.description).toContain(
      'one charge spent by each loaded mining gun on a successful ore extraction',
    );
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.647.0');
    expect(COMMANDS.get_action_log?.description).toContain('crafting.lost');
    expect(COMMANDS.get_action_log?.description).toContain('one entry per input');
    expect(COMMANDS.get_action_log?.description).toContain('when a boarding plunder ends a field-workshop job');
    expect(COMMANDS.get_action_log?.description).toContain(
      'or when a customs seizure ends the jobs that hold contraband',
    );
    expect(COMMANDS.get_action_log?.description).not.toContain('ship is destroyed');
    expect(COMMANDS.get_action_log?.description).toContain('no extra data columns');
    expect(COMMANDS.get_action_log?.description).toContain('the Event column already prints event_type');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.678.0');
    expect(COMMANDS.get_action_log?.description).toContain('Table columns Item ID and Quantity');
    expect(COMMANDS.get_action_log?.description).toContain('including an explicit 0');
    expect(COMMANDS.get_action_log?.description).toContain(
      'Item ID prints that item id as sent and is not the entry ID column',
    );
    expect(COMMANDS.get_action_log?.description).toContain('No ammunition name and no storage destination are added');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.677.5');
    expect(COMMANDS.get_action_log?.description).toContain('salvage.ship_recovered');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.696.0');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Requested');
    expect(COMMANDS.get_action_log?.description).toContain('including false');
    expect(COMMANDS.get_action_log?.description).toContain('yes or no');
    expect(COMMANDS.get_action_log?.description).toContain('Other event types do not gain this column');
    expect(COMMANDS.get_action_log?.description).toContain('No fee column');
    expect(COMMANDS.get_action_log?.description).toContain('combat.customs_inspection');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.711.0');
    expect(COMMANDS.get_action_log?.description).toContain('Outcome');
    expect(COMMANDS.get_action_log?.description).toContain('Bounty');
    expect(COMMANDS.get_action_log?.description).toContain('Officer');
    expect(COMMANDS.get_action_log?.description).toContain('Empire');
    expect(COMMANDS.get_action_log?.description).toContain('System');
    expect(COMMANDS.get_action_log?.description).toContain('POI');
    expect(COMMANDS.get_action_log?.description).toContain('officer_name');
    expect(COMMANDS.get_action_log?.description).toContain('empire_id');
    expect(COMMANDS.get_action_log?.description).toContain('system_id');
    expect(COMMANDS.get_action_log?.description).toContain('poi_id');
    expect(COMMANDS.get_action_log?.description).toContain('including 0, as sent, and is not the Credits column');
    expect(COMMANDS.get_action_log?.description).toContain('Outcome is not mapped to a sentence');
    expect(COMMANDS.get_action_log?.description).toContain('combat.customs_seizure adds no columns');
    expect(COMMANDS.get_action_log?.description).toContain('The summary still prints');
    expect(COMMANDS.get_action_log?.description).toContain('combat.mine_placed');
    expect(COMMANDS.get_action_log?.description).toContain('combat.mine_clear');
    expect(COMMANDS.get_action_log?.description).toContain('combat.mine_lost');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Mines');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Module');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Rounds');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Placer');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Damage');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Reason');
    expect(COMMANDS.get_action_log?.description).toContain(
      'existing customs-inspection Outcome cell stays as sent too',
    );
    expect(COMMANDS.get_action_log?.description).toContain('not the battle-log damage total');
    expect(COMMANDS.get_action_log?.description).toContain(
      'POI prints poi_id on these three events and on combat.customs_inspection, as sent',
    );
    expect(COMMANDS.get_action_log?.description).toContain('Other events do not gain these cells');
    expect(COMMANDS.get_action_log?.description).toContain(
      'poi_id is omitted when reason is cleared_by_empire or cleared_by_pirate, and an omitted key stays blank',
    );
    expect(COMMANDS.get_action_log?.description).toContain(
      'A missing poi_id is not treated as an empire sweeper or as a pirate',
    );
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.755.0 and 0.785.0');
    expect(COMMANDS.get_action_log?.description).toContain('event_type=faction.ranch_harvest');
    expect(COMMANDS.get_action_log?.description).toContain(
      'for a ranch herd harvest, which lists what the herd grazed separately from the stored feed it ate',
    );
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.844.0');
    expect(COMMANDS.get_action_log?.description).toContain(
      'The summary prints as sent and is not parsed. OpenAPI does not name grazed or a stored-feed key. No columns are added.',
    );
    expect(COMMANDS.get_action_log?.description).not.toContain('deposit-covers');
    expect(COMMANDS.get_action_log?.schema?.event_type?.description).toContain('event_type=faction.ranch_harvest');
    expect(COMMANDS.get_action_log?.schema?.event_type?.description).toContain(
      'OpenAPI does not name grazed or a stored-feed key; no columns are added',
    );
    expect(COMMANDS.get_action_log?.description).toContain('event_type=combat.battle_ended');
    expect(COMMANDS.get_action_log?.description).toContain(
      'when you left a battle before it ended (emergency warp, flee, emergency cloak, or destroyed)',
    );
    expect(COMMANDS.get_action_log?.description).toContain('with its outcome, your damage totals, and any piloting XP');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.823.2');
    expect(COMMANDS.get_action_log?.description).toContain(
      'no extra table columns until OpenAPI defines the data keys for that event',
    );
    expect(COMMANDS.get_action_log?.description).toContain('the summary still prints');
    expect(COMMANDS.get_action_log?.description).toContain('this is not the battle_ended notification frame');
    expect(COMMANDS.get_action_log?.description).not.toContain('piloting_xp');
    expect(COMMANDS.get_action_log?.description).not.toContain('damage_dealt');
    expect(COMMANDS.get_action_log?.description).toContain('placer_id and module_instance_id are not looked up');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.755.0');
    expect(COMMANDS.get_action_log?.description).not.toContain(
      'each column is omitted when no inspection row sends it',
    );
    expect(COMMANDS.get_action_log?.description).toContain(
      'Bounty, Officer, Empire, and System are omitted when no inspection row sends them',
    );
    expect(COMMANDS.get_action_log?.description).toContain('shipping.posted');
    expect(COMMANDS.get_action_log?.description).toContain('shipping.payout');
    expect(COMMANDS.get_action_log?.description).toContain('shipping.refund');
    expect(COMMANDS.get_action_log?.description).toContain('shipping.debt_paid');
    expect(COMMANDS.get_action_log?.description).toContain('when you post a shipment');
    expect(COMMANDS.get_action_log?.description).toContain('when a carrier is paid');
    expect(COMMANDS.get_action_log?.description).toContain('when escrow comes back to the shipper');
    expect(COMMANDS.get_action_log?.description).toContain('when you pay freight debt');
    expect(COMMANDS.get_action_log?.description).toContain('The changelog says the amount is in credits');
    expect(COMMANDS.get_action_log?.description).toContain('No Credits column is added for these events');
    expect(COMMANDS.get_action_log?.description).toContain(
      'The Credits column stays combat.pirate_destroyed and credits_earned only',
    );
    expect(COMMANDS.get_action_log?.description).toContain('The summary is not parsed');
    expect(COMMANDS.get_action_log?.description).toContain('No contract_id, package_id, or party column is added');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.731.0');
    expect(COMMANDS.get_action_log?.description).toContain('trading.order_filled');
    expect(COMMANDS.get_action_log?.description).toContain(
      "a damaged station's repair buyer fills a faction sell order",
    );
    expect(COMMANDS.get_action_log?.description).toContain('pass faction_id= when reading the faction log');
    expect(COMMANDS.get_action_log?.description).toContain('which already prints Order and Base');
    expect(COMMANDS.get_action_log?.description).toContain('The faction receipt names order_id and base_id');
    expect(COMMANDS.get_action_log?.description).toContain('Fills from before this release are repaired on the server');
    expect(COMMANDS.get_action_log?.description).toContain('No Order column is added for trading.order_filled');
    expect(COMMANDS.get_action_log?.description).toContain('Base already prints base_name or base_id on every event');
    expect(COMMANDS.get_action_log?.description).toContain('The client does not backfill rows');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.729.4');
    expect(COMMANDS.get_action_log?.description).toContain('crafting.queued');
    expect(COMMANDS.get_action_log?.description).toContain('crafting.completed');
    expect(COMMANDS.get_action_log?.description).toContain('crafting.cancelled');
    expect(COMMANDS.get_action_log?.description).toContain('escrow_credits');
    expect(COMMANDS.get_action_log?.description).toContain('refunded_credits');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Escrow');
    expect(COMMANDS.get_action_log?.description).toContain('Table column Refunded');
    expect(COMMANDS.get_action_log?.description).toContain(
      'Table column Refunded appears on crafting.completed, crafting.cancelled, and trading.escrow_refunded',
    );
    expect(COMMANDS.get_action_log?.description).toContain('An omitted key is not 0');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.747.3');
    expect(COMMANDS.get_action_log?.description).not.toContain('crafting.cancelled adds no credit column');
    expect(COMMANDS.get_action_log?.description).toContain('Other events do not gain these columns');
    expect(COMMANDS.get_action_log?.description).toContain('An omitted key stays blank and does not open the column');
    expect(COMMANDS.get_action_log?.description).toContain(
      'A boolean, a non-digit string, or a non-integer number stays blank',
    );
    expect(COMMANDS.get_action_log?.description).toContain('No labor or fee column is added');
    expect(COMMANDS.get_action_log?.description).toContain('The keys are not required');
    expect(COMMANDS.get_action_log?.description).toContain(
      'The same entries stay in the personal log of the queuing member',
    );
    expect(COMMANDS.get_action_log?.description).toContain('No Credits column is added for these events');
    expect(COMMANDS.get_action_log?.description).toContain('gameserver 0.734.4');
    expect(COMMANDS.get_action_log?.description).not.toContain('5 ticks');
    expect(COMMANDS.get_action_log?.description).not.toContain('`');
    expect(COMMANDS.get_action_log?.schema).toHaveProperty('page_size');
    expect(COMMANDS.get_action_log?.schema).toHaveProperty('since_id');
    expect(COMMANDS.get_action_log?.description).toContain('A page that is too far back returns page_too_deep.');
    expect(COMMANDS.get_action_log?.description).toContain('The client does not reject a deep page.');
    expect(COMMANDS.get_action_log?.description).toContain(
      'Read old history by starting at since_id=1 (oldest first), then pass the returned next_since_id on each call.',
    );
    expect(COMMANDS.get_action_log?.description).toContain(
      'since_id=0 or an omitted since_id stays newest-first paging.',
    );
    expect(COMMANDS.get_action_log?.description).toContain('page stays ignored when since_id is set.');
    expect(COMMANDS.get_action_log?.description).toContain(
      'The client does not rewrite since_id (gameserver 0.832.3).',
    );
    expect(COMMANDS.get_action_log?.description).not.toContain('maximum page');
    const pageDescription =
      'Page number (default 1). page stays ignored when since_id is set. A page that is too far back returns page_too_deep. A category or event_type filter also brings older entries within reach of page numbers. since_id=0 or an omitted since_id stays newest-first paging. Read old history by starting at since_id=1 (oldest first), then pass the returned next_since_id on each call. The client does not reject a deep page and does not rewrite since_id. The server message prints as sent.';
    const sinceIdDescription =
      'Positive cursor: return entries with greater IDs in ascending ID order, up to page_size. Pass 0 or omit for newest-first paging. since_id=0 or an omitted since_id stays newest-first paging. Pass next_since_id on the next poll; keep the current cursor if it is absent. If archive reads fail, the request returns an error; retry the same since_id. Concurrent writes can appear later with lower IDs, so use recent page-based history to reconcile missed entries. Read old history by starting at since_id=1 (oldest first), then pass the returned next_since_id on each call. page stays ignored when since_id is set. The client does not rewrite since_id. A page that is too far back returns page_too_deep. A category or event_type filter also brings older entries within reach of page numbers. The client does not reject a deep page. The server message prints as sent.';
    expect(COMMANDS.get_action_log?.schema?.page?.description).toBe(pageDescription);
    expect(COMMANDS.get_action_log?.schema?.since_id?.description).toBe(sinceIdDescription);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_action_log?.schemaExtensions?.page?.description).toBe(pageDescription);
    expect(QUERY_REFERENCE_COMMAND_OVERRIDES.get_action_log?.schemaExtensions?.since_id?.description).toBe(
      sinceIdDescription,
    );
    expect(pageDescription).not.toContain('`');
    expect(sinceIdDescription).not.toContain('`');
    const eventTypeSchema = COMMANDS.get_action_log?.schema?.event_type as { description?: string } | undefined;
    expect(eventTypeSchema?.description).toBe(eventTypeDescription);
    expect(eventTypeSchema?.description).toBe(
      QUERY_REFERENCE_COMMAND_OVERRIDES.get_action_log?.schemaExtensions?.event_type?.description,
    );
    expect(eventTypeSchema?.description).toContain('; faction.freight_fee_earned');
    expect(eventTypeSchema?.description).toContain('session.daily_balance');
    expect(eventTypeSchema?.description).toContain(
      "faction.daily_balance for the faction treasury balance recorded once per UTC day (pass faction_id=; gameserver 0.853.0; the changelog says each entry holds balance and date; OpenAPI does not name those keys; the summary prints as sent and is not parsed; no Balance column and no Date column are added; key names are not invented on a row; this is not the caller's credit snapshot)",
    );
    expect(eventTypeSchema?.description).not.toContain('faction.daily_balance for UTC-day');
    expect(eventTypeSchema?.description).toContain('other.jettison_dispersed');
    expect(eventTypeSchema?.description).toContain('faction.refuel');
    expect(eventTypeSchema?.description).toContain('combat.pirate_destroyed');
    expect(eventTypeSchema?.description).toContain('Credits');
    expect(eventTypeSchema?.description).toContain('other.rent_warning');
    expect(eventTypeSchema?.description).toContain('faction.rent_warning');
    expect(eventTypeSchema?.description).toContain('Owed');
    expect(eventTypeSchema?.description).toContain('Missed');
    expect(eventTypeSchema?.description).toContain('Grace');
    expect(eventTypeSchema?.description).toContain('Facilities');
    expect(eventTypeSchema?.description).toContain('trading.exchange_fill');
    expect(eventTypeSchema?.description).toContain('column Order');
    expect(eventTypeSchema?.description).toContain('Order is not the ID column');
    expect(eventTypeSchema?.description).toContain('order_id is omitted on a spot buy or sell');
    expect(eventTypeSchema?.description).toContain('combat.flagship_reclaimed');
    expect(eventTypeSchema?.description).toContain(
      'pirates who wreck the station where their boss flagship is docked and take the ship, including from a faction garage, and the log includes the cargo lost',
    );
    expect(eventTypeSchema?.description).toContain(
      'no extra table columns until OpenAPI defines the data keys for that event',
    );
    expect(eventTypeSchema?.description).toContain('mining.ammo_consumed');
    expect(eventTypeSchema?.description).toContain(
      'one charge spent by each loaded mining gun on a successful ore extraction',
    );
    expect(eventTypeSchema?.description).toContain('crafting.lost');
    expect(eventTypeSchema?.description).toContain('one entry per input');
    expect(eventTypeSchema?.description).toContain('when a boarding plunder ends a field-workshop job');
    expect(eventTypeSchema?.description).not.toContain('ship is destroyed');
    expect(eventTypeSchema?.description).toContain('no extra data columns');
    expect(eventTypeSchema?.description).toContain('Item ID and Quantity columns appear');
    expect(eventTypeSchema?.description).toContain('including an explicit 0');
    expect(eventTypeSchema?.description).toContain('gameserver 0.677.5');
    expect(eventTypeSchema?.description).toContain('salvage.ship_recovered');
    expect(eventTypeSchema?.description).toContain('column Requested');
    expect(eventTypeSchema?.description).toContain('including false');
    expect(eventTypeSchema?.description).toContain('no fee column');
    expect(eventTypeSchema?.description).toContain('gameserver 0.696.0');
    expect(eventTypeSchema?.description).toContain('combat.customs_inspection');
    expect(eventTypeSchema?.description).toContain('columns Outcome, Bounty, Officer, Empire, System, and POI');
    expect(eventTypeSchema?.description).toContain('Bounty prints as sent and is not the Credits column');
    expect(eventTypeSchema?.description).toContain('outcome is not mapped to a sentence');
    expect(eventTypeSchema?.description).toContain('combat.customs_seizure adds no columns');
    expect(eventTypeSchema?.description).toContain('gameserver 0.711.0');
    expect(eventTypeSchema?.description).toContain('combat.mine_placed');
    expect(eventTypeSchema?.description).toContain('combat.mine_clear');
    expect(eventTypeSchema?.description).toContain('combat.mine_lost');
    expect(eventTypeSchema?.description).toContain('column Mines');
    expect(eventTypeSchema?.description).toContain('column Module');
    expect(eventTypeSchema?.description).toContain('column Rounds');
    expect(eventTypeSchema?.description).toContain('column Placer');
    expect(eventTypeSchema?.description).toContain('column Damage');
    expect(eventTypeSchema?.description).toContain('column Reason');
    expect(eventTypeSchema?.description).toContain('existing customs-inspection Outcome cell stays as sent too');
    expect(eventTypeSchema?.description).toContain('not the battle-log damage total');
    expect(eventTypeSchema?.description).toContain(
      'POI prints poi_id on these three events and on combat.customs_inspection, as sent',
    );
    expect(eventTypeSchema?.description).toContain('other events do not gain these cells');
    expect(eventTypeSchema?.description).toContain(
      'poi_id is omitted when reason is cleared_by_empire or cleared_by_pirate, and an omitted key stays blank',
    );
    expect(eventTypeSchema?.description).toContain(
      'a missing poi_id is not treated as an empire sweeper or as a pirate',
    );
    expect(eventTypeSchema?.description).toContain('gameserver 0.755.0 and 0.785.0');
    expect(eventTypeSchema?.description).toContain(
      'the summary is not parsed); event_type=combat.battle_ended when you left a battle before it ended',
    );
    expect(eventTypeSchema?.description).not.toContain('the summary is not parsed; combat.battle_ended');
    expect(eventTypeSchema?.description).toContain(
      'when you left a battle before it ended (emergency warp, flee, emergency cloak, or destroyed)',
    );
    expect(eventTypeSchema?.description).toContain('with its outcome, your damage totals, and any piloting XP');
    expect(eventTypeSchema?.description).toContain('gameserver 0.823.2');
    expect(eventTypeSchema?.description).toContain('the summary still prints');
    expect(eventTypeSchema?.description).toContain('this is not the battle_ended notification frame');
    expect(eventTypeSchema?.description).not.toContain('piloting_xp');
    expect(eventTypeSchema?.description).not.toContain('damage_dealt');
    expect(eventTypeSchema?.description).toContain('placer_id and module_instance_id are not looked up');
    expect(eventTypeSchema?.description).toContain('gameserver 0.755.0');
    expect(eventTypeSchema?.description).not.toContain('each column is omitted when no inspection row sends it');
    expect(eventTypeSchema?.description).toContain(
      'Bounty, Officer, Empire, and System are omitted when no inspection row sends them',
    );
    expect(eventTypeSchema?.description).toContain('shipping.posted');
    expect(eventTypeSchema?.description).toContain('shipping.payout');
    expect(eventTypeSchema?.description).toContain('shipping.refund');
    expect(eventTypeSchema?.description).toContain('shipping.debt_paid');
    expect(eventTypeSchema?.description).toContain('when you post a shipment');
    expect(eventTypeSchema?.description).toContain('when a carrier is paid');
    expect(eventTypeSchema?.description).toContain('when escrow comes back to the shipper');
    expect(eventTypeSchema?.description).toContain('when you pay freight debt');
    expect(eventTypeSchema?.description).toContain('no Credits column');
    expect(eventTypeSchema?.description).toContain(
      'the Credits column stays combat.pirate_destroyed and credits_earned only',
    );
    expect(eventTypeSchema?.description).toContain('the summary is not parsed');
    expect(eventTypeSchema?.description).toContain('no contract_id, package_id, or party column');
    expect(eventTypeSchema?.description).toContain('the summary still prints');
    expect(eventTypeSchema?.description).toContain('gameserver 0.731.0');
    expect(eventTypeSchema?.description).toContain('trading.order_filled');
    expect(eventTypeSchema?.description).toContain('the repair buyer of a damaged station fills a faction sell order');
    expect(eventTypeSchema?.description).toContain('pass faction_id= when reading the faction log');
    expect(eventTypeSchema?.description).toContain('which already prints Order and Base');
    expect(eventTypeSchema?.description).toContain('the receipt names order_id and base_id');
    expect(eventTypeSchema?.description).toContain('fills from before this release are repaired on the server');
    expect(eventTypeSchema?.description).toContain('no Order column is added for trading.order_filled');
    expect(eventTypeSchema?.description).toContain('Base already prints base_name or base_id on every event');
    expect(eventTypeSchema?.description).toContain('the client does not backfill rows');
    expect(eventTypeSchema?.description).toContain('gameserver 0.729.4');
    expect(eventTypeSchema?.description).toContain('crafting.queued');
    expect(eventTypeSchema?.description).toContain('crafting.completed');
    expect(eventTypeSchema?.description).toContain('crafting.cancelled');
    expect(eventTypeSchema?.description).toContain('escrow_credits');
    expect(eventTypeSchema?.description).toContain('refunded_credits');
    expect(eventTypeSchema?.description).toContain('column Escrow only on crafting.queued');
    expect(eventTypeSchema?.description).toContain(
      'column Refunded on crafting.completed, crafting.cancelled, and trading.escrow_refunded',
    );
    expect(eventTypeSchema?.description).toContain('an omitted key is not 0');
    expect(eventTypeSchema?.description).toContain('gameserver 0.747.3');
    expect(eventTypeSchema?.description).not.toContain('column Refunded only on crafting.completed');
    expect(eventTypeSchema?.description).not.toContain('crafting.cancelled adds no credit column');
    expect(eventTypeSchema?.description).toContain('other events do not gain these columns');
    expect(eventTypeSchema?.description).toContain('an omitted key stays blank and does not open the column');
    expect(eventTypeSchema?.description).toContain(
      'a boolean, a non-digit string, or a non-integer number stays blank',
    );
    expect(eventTypeSchema?.description).toContain('no labor or fee column');
    expect(eventTypeSchema?.description).toContain('the keys are not required');
    expect(eventTypeSchema?.description).toContain('the same entries stay in the personal log of the queuing member');
    expect(eventTypeSchema?.description).toContain('no Credits column is added for these events');
    expect(eventTypeSchema?.description).toContain('gameserver 0.734.4');
    expect(eventTypeSchema?.description).not.toContain('5 ticks');
    expect(eventTypeSchema?.description).not.toContain('`');
  });

  test('bundled generated fallbacks retain route safety suppressions', () => {
    const curatedRoutes = new Set(
      commandRegistryApiCommands(CURATED_COMMAND_REGISTRY).map(
        (config) => `${config.route.method || 'POST'}:${config.route.tool}:${config.route.action}`,
      ),
    );
    const routes = commandRegistryApiCommands(BUNDLED_COMMAND_REGISTRY)
      .filter(
        (config) => !curatedRoutes.has(`${config.route.method || 'POST'}:${config.route.tool}:${config.route.action}`),
      )
      .map((config) => config.route);

    expect(routes.some((route) => route.tool === 'session')).toBe(false);
    expect(
      routes.some((route) => route.tool === 'spacemolt_storage' && ['jettison', 'loot', 'view'].includes(route.action)),
    ).toBe(false);
    expect(COMMANDS.shipping_help).toBeUndefined();
  });

  test('command registry can limit fallback commands to dynamic generated routes', () => {
    const bundledOnlyRoute: GeneratedApiRoute = {
      summary: 'Bundled only route',
      route: { tool: 'spacemolt_bundled_only', action: 'probe', method: 'POST' },
    };
    const cachedRoute: GeneratedApiRoute = {
      summary: 'Cached route',
      route: { tool: 'spacemolt_cached_only', action: 'probe', method: 'POST' },
    };

    const snapshot = buildCommandRegistrySnapshot({
      generatedRoutes: {
        ...GENERATED_API_ROUTES,
        'POST /api/v2/spacemolt_bundled_only/probe': bundledOnlyRoute,
        'POST /api/v2/spacemolt_cached_only/probe': cachedRoute,
      },
      dynamicGeneratedRoutes: {
        'POST /api/v2/spacemolt_cached_only/probe': cachedRoute,
      },
      includeDynamic: true,
    });

    expect(snapshot.commands.cached_only_probe).toBeDefined();
    expect(snapshot.commands.bundled_only_probe).toBeUndefined();
  });

  test('command overrides are assembled from domain modules without losing entries', () => {
    const modules = [
      CORE_COMMAND_OVERRIDES,
      FACTION_SOCIAL_COMMAND_OVERRIDES,
      COMMERCE_FACILITY_COMMAND_OVERRIDES,
      BATTLE_SHIPYARD_COMMAND_OVERRIDES,
      QUERY_REFERENCE_COMMAND_OVERRIDES,
    ];
    const moduleKeys = modules.flatMap((module) => Object.keys(module));

    expect(new Set(moduleKeys).size, 'domain command override modules must not define duplicate commands').toBe(
      moduleKeys.length,
    );
    expect(moduleKeys).toEqual(Object.keys(COMMAND_OVERRIDES));
  });

  test('command overrides only contain curated UX fields and reference generated API routes', () => {
    const allowed = new Set<string>(ALLOWED_COMMAND_OVERRIDE_FIELDS);
    const failures: string[] = [];

    for (const [command, override] of Object.entries(COMMAND_OVERRIDES)) {
      if (override.apiRoute && !GENERATED_API_ROUTES[override.apiRoute]) {
        failures.push(`${command}: unknown generated API route ${override.apiRoute}`);
      }

      for (const field of Object.keys(override)) {
        if (!allowed.has(field)) failures.push(`${command}: override field "${field}" is not allowed`);
      }
    }

    expect(failures).toEqual([]);
  });

  test('all command schema minima and maxima are finite and belong to numeric fields', () => {
    const failures: string[] = [];

    for (const [command, config] of Object.entries(BUNDLED_COMMAND_REGISTRY.commands)) {
      for (const [field, schema] of Object.entries(config.schema ?? {})) {
        const requiredScalarType = schemaRequiredScalarType(schema.type);
        if (schema.minimum !== undefined) {
          if (!Number.isFinite(schema.minimum)) failures.push(`${command}.${field}: minimum must be finite`);
          if (requiredScalarType !== 'integer' && requiredScalarType !== 'number') {
            failures.push(`${command}.${field}: minimum requires integer or number type`);
          }
        }
        if (schema.maximum !== undefined) {
          if (!Number.isFinite(schema.maximum)) failures.push(`${command}.${field}: maximum must be finite`);
          if (requiredScalarType !== 'integer' && requiredScalarType !== 'number') {
            failures.push(`${command}.${field}: maximum requires integer or number type`);
          }
        }
      }
    }

    expect(failures).toEqual([]);
  });

  test('list_battles is a standalone public route on the bundled registry', () => {
    const route = {
      tool: 'public',
      action: 'battles',
      method: 'GET' as const,
      rootPath: 'api/battles',
      publicUnauthenticated: true,
      bareResponse: true,
    };
    const config = BUNDLED_COMMAND_REGISTRY.commands.list_battles;
    const listed = BUNDLED_COMMAND_REGISTRY.allCommands.list_battles;
    expect(config?.route).toEqual(route);
    expect(listed && 'route' in listed ? listed.route : undefined).toEqual(route);
    expect(BUNDLED_COMMAND_REGISTRY.apiRoutes.list_battles).toEqual(route);
    expect(COMMANDS.list_battles?.route).toEqual(route);
    expect(config?.category).toBe('Battle');
    expect(config?.args).toBeUndefined();
    expect(config?.schema?.limit).toMatchObject({ type: 'integer', minimum: 1, maximum: 100 });
    expect(config?.schema?.offset).toMatchObject({ type: 'integer', minimum: 0 });
    expect(config?.schema?.offset?.maximum).toBeUndefined();
    expect(config?.schema?.category?.enum).toBeUndefined();
    expect(config?.schema?.category?.type).toBe('string');
    expect(config?.schema?.captured?.type).toBe('boolean');
    expect(config?.schema?.system).toMatchObject({ type: 'string' });
    expect(config?.schema?.system?.enum).toBeUndefined();
    expect(config?.schema?.status).toBeUndefined();
    expect(config?.schema?.station).toBeUndefined();

    const maxima: string[] = [];
    for (const [command, entry] of Object.entries(BUNDLED_COMMAND_REGISTRY.commands)) {
      for (const [field, schema] of Object.entries(entry.schema ?? {})) {
        if (schema.maximum !== undefined) maxima.push(`${command}.${field}`);
      }
    }
    for (const group of Object.values(BUNDLED_COMMAND_REGISTRY.commandGroups)) {
      if (!group) continue;
      for (const action of Object.values(group.actions)) {
        for (const [field, schema] of Object.entries(action.config.schema ?? {})) {
          if (schema.maximum !== undefined) maxima.push(`${action.command}.${field}`);
        }
      }
    }
    expect(maxima).toEqual(['list_battles.limit']);
  });

  test('battle list is a logged-in route and does not clamp limit', () => {
    const action = BUNDLED_COMMAND_REGISTRY.commandGroups.battle?.actions.list;
    expect(action?.command).toBe('battle_list');
    expect(action?.displayName).toBe('battle list');
    expect(action?.config.route).toMatchObject({
      tool: 'spacemolt_battle',
      action: 'list',
      method: 'POST',
    });
    expect(action?.config.route.publicUnauthenticated).toBeUndefined();
    expect(action?.config.route.method).not.toBe('GET');
    expect(COMMANDS.battle_list?.route).toEqual(action?.config.route);
    expect(BUNDLED_COMMAND_REGISTRY.commands.list_battles?.route.method).toBe('GET');
    expect(BUNDLED_COMMAND_REGISTRY.commands.list_battles?.route.rootPath).toBe('api/battles');

    const description = action?.config.description ?? '';
    expect(description).toContain('This is not list_battles');
    expect(description).toContain('no status, no station');
    expect(description).toContain('Do not send all unless you passed it');
    expect(description).toContain('including false');
    expect(description).toContain('does not clamp limit to 100');
    expect(description).toContain('does not reject a value you passed');
    expect(description).toContain('past 10000');
    expect(description).toContain('from 100000');
    expect(description).toContain('does not invent a fresher total');
    expect(description).toContain('does not print spacemolt list_battles');
    expect(description).toContain('no your_ships');
    expect(description).toContain('unknown system');
    expect(description).not.toContain('`');
    expect(action?.config.schema?.status?.enum).toEqual(['all', 'active', 'completed']);
    expect(action?.config.schema?.category?.enum).toEqual([
      'pvp',
      'pirate',
      'police',
      'wildlife',
      'pve',
      'npc',
      'arena',
    ]);
    expect(action?.config.schema?.station).toMatchObject({ type: 'boolean' });
    expect(action?.config.schema?.captured).toMatchObject({ type: 'boolean' });
    expect(action?.config.schema?.system?.enum).toBeUndefined();
    expect(action?.config.schema?.limit?.maximum).toBeUndefined();
    expect(action?.config.schema?.limit?.minimum).toBeUndefined();
    expect(action?.config.schema?.offset?.maximum).toBeUndefined();
    expect(action?.config.route.defaults).toBeUndefined();

    const passed = parseArgs(
      [
        'battle_list',
        'captured=false',
        'status=all',
        'system=Sol',
        'station=false',
        'limit=250',
        'offset=0',
        'search= Probe ',
      ],
      { registry: internalCommandRegistry },
    );
    expect(passed.ok).toBe(true);
    if (!passed.ok) return;
    expect(passed.payload).toEqual({
      captured: 'false',
      status: 'all',
      system: 'Sol',
      station: 'false',
      limit: '250',
      offset: '0',
      search: ' Probe ',
    });
    expect(
      validatePayloadAgainstSchema(
        'battle_list',
        convertPayloadTypes(passed.payload, 'battle_list', internalCommandRegistry),
        internalCommandRegistry,
      ),
    ).toEqual([]);
    expect(convertPayloadTypes(passed.payload, 'battle_list', internalCommandRegistry)).toEqual({
      captured: false,
      status: 'all',
      system: 'Sol',
      station: false,
      limit: 250,
      offset: 0,
      search: ' Probe ',
    });
    const bare = parseArgs(['battle_list'], { registry: internalCommandRegistry });
    expect(bare.ok).toBe(true);
    if (bare.ok) expect(bare.payload).toEqual({});
    expect(
      validatePayloadAgainstSchema('battle_list', { limit: 0, offset: -5, captured: false }, internalCommandRegistry),
    ).toEqual([]);
    expect(validatePayloadAgainstSchema('battle_list', { status: 'nope' }, internalCommandRegistry)[0]?.code).toBe(
      'invalid_enum',
    );
    expect(validatePayloadAgainstSchema('battle_list', { station: 'sol' }, internalCommandRegistry)[0]?.code).toBe(
      'invalid_boolean',
    );
  });

  test('battle subscribe and unsubscribe are logged-in curated feed commands', () => {
    const subscribe = BUNDLED_COMMAND_REGISTRY.commandGroups.battle?.actions.subscribe;
    const unsubscribe = BUNDLED_COMMAND_REGISTRY.commandGroups.battle?.actions.unsubscribe;
    expect(subscribe?.command).toBe('battle_subscribe');
    expect(subscribe?.displayName).toBe('battle subscribe');
    expect(unsubscribe?.command).toBe('battle_unsubscribe');
    expect(unsubscribe?.displayName).toBe('battle unsubscribe');
    expect(subscribe?.config.category).toBe('Battle');
    expect(unsubscribe?.config.category).toBe('Battle');
    expect(subscribe?.config.category).not.toBe('Generated API');
    expect(subscribe?.config.route).toEqual({ tool: 'spacemolt_battle', action: 'subscribe', method: 'POST' });
    expect(unsubscribe?.config.route).toEqual({ tool: 'spacemolt_battle', action: 'unsubscribe', method: 'POST' });
    expect(subscribe?.config.route.publicUnauthenticated).toBeUndefined();
    expect(subscribe?.config.arrayFields).toEqual(['categories']);
    expect(unsubscribe?.config.arrayFields).toBeUndefined();
    expect(COMMANDS.battle_subscribe?.route).toEqual(subscribe?.config.route);
    expect(COMMANDS.battle_unsubscribe?.route).toEqual(unsubscribe?.config.route);
    expect(BUNDLED_COMMAND_REGISTRY.commands.battle_subscribe).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.battle_unsubscribe).toBeUndefined();

    const description = subscribe?.config.description ?? '';
    expect(description).toContain('Do not poll each pilot');
    expect(description).toContain('members and stations of their factions');
    expect(description).toContain('drones of all of them');
    expect(description).toContain('unless categories is set');
    expect(description).toContain('categories=pvp,pirate');
    expect(description).toContain('JSON array');
    expect(description).toContain('Do not send category');
    expect(description).toContain('battle list only');
    expect(description).toContain('Subscribe again after you reconnect');
    expect(description).toContain('does not detect a restart');
    expect(description).toContain('does not open a WebSocket');
    expect(description).toContain('types combat');
    expect(description).toContain('battle unsubscribe');
    expect(description).toContain('battle_feed_update');
    expect(description).toContain('without --follow still returns the active baseline');
    expect(description).toContain('Your ships');
    expect(description).toContain('no battles are in progress');
    expect(description).not.toContain('`');
    expect(description).not.toBe(GENERATED_API_ROUTES['POST /api/v2/spacemolt_battle/subscribe']?.summary);
    expect(unsubscribe?.config.description).toContain('body stays empty');
    expect(unsubscribe?.config.description).toContain('does not open a WebSocket');
    expect(unsubscribe?.config.description).not.toContain('`');
    expect(subscribe?.config.schema?.categories?.type).toBe('array');
    expect(subscribe?.config.schema?.categories?.enum).toEqual([
      'pvp',
      'pirate',
      'police',
      'wildlife',
      'pve',
      'npc',
      'arena',
    ]);
    expect(subscribe?.config.schema?.category).toBeUndefined();
    expect(unsubscribe?.config.schema?.category).toBeUndefined();
    expect(Object.keys(unsubscribe?.config.schema ?? {})).toEqual([]);

    const passed = parseArgs(['battle_subscribe', 'categories=pvp,pirate'], { registry: internalCommandRegistry });
    expect(passed.ok).toBe(true);
    if (!passed.ok) return;
    expect(
      applyPayloadTransforms(
        'battle_subscribe',
        convertPayloadTypes(passed.payload, 'battle_subscribe', internalCommandRegistry),
        internalCommandRegistry,
      ),
    ).toEqual({ categories: ['pvp', 'pirate'] });
    expect(
      validatePayloadAgainstSchema('battle_subscribe', { categories: ['pvp', 'pirate'] }, internalCommandRegistry),
    ).toEqual([]);
    const bare = parseArgs(['battle_subscribe'], { registry: internalCommandRegistry });
    expect(bare.ok).toBe(true);
    if (bare.ok) expect(bare.payload).toEqual({});
    const emptyUnsub = parseArgs(['battle_unsubscribe'], { registry: internalCommandRegistry });
    expect(emptyUnsub.ok).toBe(true);
    if (emptyUnsub.ok) expect(emptyUnsub.payload).toEqual({});
    expect(
      validatePayloadAgainstSchema('battle_subscribe', { categories: ['nope'] }, internalCommandRegistry)[0]?.code,
    ).toBe('invalid_enum');
    const singular = parseArgs(['battle_subscribe', 'category=pvp'], { registry: internalCommandRegistry });
    expect(singular.ok).toBe(false);
    if (!singular.ok) expect(singular.errors[0]?.code).toBe('unknown_field');

    const help = captureHelp('battle subscribe');
    expect(help).toContain('POST /api/v2/spacemolt_battle/subscribe');
    expect(help).toContain('categories=pvp,pirate');
    expect(help).toContain('Do not send category');
    expect(help).not.toContain('`');
    const unsubHelp = captureHelp('battle unsubscribe');
    expect(unsubHelp).toContain('POST /api/v2/spacemolt_battle/unsubscribe');
    expect(unsubHelp).toContain('body stays empty');
  });

  test('all curated commands can parse minimal args and build dry-run route previews', () => {
    const failures: string[] = [];

    for (const [command, config] of Object.entries(COMMANDS)) {
      const args = [command];
      const required = new Set(config.required || []);

      for (const arg of config.args || []) {
        const field = commandArgName(arg);
        if (typeof arg !== 'string' || required.has(field)) {
          args.push(sampleValueForField(command, field));
        }
      }

      const parsed = parseArgs(args, { registry: internalCommandRegistry });
      if (!parsed.ok) {
        failures.push(`${command}: parse failed: ${parsed.errors.map((error) => error.message).join('; ')}`);
        continue;
      }

      const normalized = normalizeParsedPayload(command, parsed.payload, internalCommandRegistry);
      const converted = convertPayloadTypes(normalized, command, internalCommandRegistry);
      const dryRun = createCommandConfigDryRunResponse(command, config, converted);

      if (!dryRun.structuredContent) failures.push(`${command}: dry run missing structuredContent`);
      if (dryRun.error) failures.push(`${command}: dry run error: ${dryRun.error.message}`);
    }

    expect(failures).toEqual([]);
  });

  test('dry-run previews include OpenAPI state sections when metadata is available', () => {
    const config = BUNDLED_COMMAND_REGISTRY.commands.hunt;
    expect(config).toBeDefined();
    if (!config) throw new Error('hunt command is missing from the bundled registry');
    const stateSections = (config as { stateSections?: string[] }).stateSections;
    expect(stateSections).toEqual(['player', 'ship', 'cargo', 'location', 'missions', 'queue', 'skills']);

    const dryRun = createCommandConfigDryRunResponse('hunt', config, { creature_id: 'creature_pilot_whale_1' });
    expect(dryRun.structuredContent?.state_sections).toEqual(stateSections);
    expect(dryRun.result).toContain('State sections: player, ship, cargo, location, missions, queue, skills');
  });

  test('command override positionals and aliases map to generated schema fields', () => {
    const failures: string[] = [];

    for (const [command, override] of Object.entries(COMMAND_OVERRIDES)) {
      if (!override.apiRoute) continue; // standalone public endpoints have no generated entry
      const generated = GENERATED_API_ROUTES[override.apiRoute];
      const schemaFields = new Set(Object.keys(generated?.schema || {}));
      const generatedPositionals = generatedArgNames(generated);

      for (const [index, arg] of (override.positionals || []).entries()) {
        const field = commandArgName(arg);
        const canonical = override.aliases?.[field] || generatedPositionals[index];
        if (
          !schemaFields.has(field) &&
          (!canonical || !schemaFields.has(canonical)) &&
          !override.schemaExtensions?.[field] &&
          !override.schemaExtensions?.[canonical || ''] &&
          !POSITIONAL_SCHEMA_GAP_EXEMPTIONS.has(`${command}.${field}`)
        ) {
          failures.push(`${command}: positional "${field}" does not map to a generated schema field`);
        }
      }

      for (const [alias, canonical] of Object.entries(override.aliases || {})) {
        if (!schemaFields.has(canonical) && !override.schemaExtensions?.[canonical]) {
          failures.push(`${command}: alias "${alias}" points to unknown canonical field "${canonical}"`);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  test('command override defaults target generated schema fields or explicit exemptions', () => {
    const failures: string[] = [];

    for (const [command, override] of Object.entries(COMMAND_OVERRIDES)) {
      if (!override.apiRoute) continue; // standalone public endpoints have no generated entry
      const generated = GENERATED_API_ROUTES[override.apiRoute];
      const schemaFields = new Set(Object.keys(generated?.schema || {}));
      for (const field of Object.keys(override.defaults || {})) {
        if (
          !schemaFields.has(field) &&
          !override.schemaExtensions?.[field] &&
          !DEFAULT_SCHEMA_GAP_EXEMPTIONS.has(`${command}.${field}`)
        ) {
          failures.push(`${command}: default "${field}" does not map to a generated schema field`);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  test('local commands include complete help and required arg metadata', () => {
    const failures: string[] = [];

    for (const [command, config] of Object.entries(LOCAL_COMMANDS)) {
      if (!config.usage) failures.push(`${command}: missing usage`);
      if (!config.description) failures.push(`${command}: missing description`);
      if (!config.category) failures.push(`${command}: missing category`);

      const required = new Set(config.required || []);
      for (const arg of config.args || []) {
        const name = commandArgName(arg);
        if (!required.has(name)) failures.push(`${command}: arg "${name}" is missing from required`);
      }
    }

    expect(failures).toEqual([]);
  });

  test('array transforms target known schema fields', () => {
    const failures: string[] = [];

    for (const [command, override] of Object.entries(COMMAND_OVERRIDES)) {
      if (!override.apiRoute) continue; // standalone public endpoints have no generated entry
      const generated = GENERATED_API_ROUTES[override.apiRoute];
      const schemaFields = new Set(Object.keys(generated?.schema || {}));

      for (const field of override.arrayFields || []) {
        const canonical = override.aliases?.[field] || field;
        if (!schemaFields.has(canonical) && !override.schemaExtensions?.[canonical]) {
          failures.push(`${command}: array field "${field}" does not map to a known schema field`);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  test('every required arg appears in command args and local help', () => {
    const missing: string[] = [];

    for (const [command, config] of Object.entries(COMMANDS)) {
      const required = config.required || [];
      if (required.length === 0) continue;

      const argNames = getArgNames(config);
      const help = captureHelp(visibleBundledCommandName(command));
      for (const arg of required) {
        if (!argNames.includes(arg)) missing.push(`${command}: ${arg} missing from args`);
        if (!help.includes(arg)) missing.push(`${command}: ${arg} missing from help`);
      }
    }

    expect(missing).toEqual([]);
  }, 10_000);

  test('completion enum values match generated command schemas', () => {
    const topLevelEnumCases = getCompletionEnumCases();
    const groupedEnumCases = getCompletionEnumCases({ includeGrouped: true });
    expect(topLevelEnumCases.length).toBeGreaterThan(0);
    expect(groupedEnumCases.length).toBeGreaterThan(topLevelEnumCases.length);

    for (const shell of ['bash', 'zsh', 'fish']) {
      const completion = generateCompletion(shell);
      // Zsh static grouped completions currently expose nested action names only; dynamic completion covers action args.
      const enumCases = shell === 'zsh' ? topLevelEnumCases : groupedEnumCases;
      const missing = enumCases.flatMap(({ command, arg, values }) =>
        values
          .filter((value) => !completion.includes(value))
          .map((value) => `${shell}: ${command}.${arg} missing enum value ${value}`),
      );

      expect(missing).toEqual([]);
    }
  });

  test('completion argument metadata classifies static inserts by schema shape', () => {
    const sellArgs = completionArgsForCommand('sell', BUNDLED_COMMAND_REGISTRY.allCommands.sell);
    const buyArgs = completionArgsForCommand('buy', BUNDLED_COMMAND_REGISTRY.allCommands.buy);

    expect(sellArgs.find((arg) => arg.name === 'item_id')).toMatchObject({
      kind: 'id',
      insert: 'item_id=',
    });
    expect(buyArgs.find((arg) => arg.name === 'delivery')).toMatchObject({
      kind: 'enum',
      values: ['cargo', 'storage'],
    });
  });

  test('nullable booleans retain boolean completion metadata', () => {
    const config: CommandConfig = {
      args: ['enabled'],
      route: { tool: 'probe', action: 'union', method: 'POST' },
      schema: { enabled: { type: ['boolean', 'null'], description: 'Enable the probe.' } },
    };

    expect(completionArgsForCommand('union_probe', config)).toEqual([
      {
        name: 'enabled',
        description: 'Enable the probe.',
        values: ['true', 'false'],
        insert: 'enabled=',
        kind: 'boolean',
      },
    ]);
  });

  test('shell completions include local top-level commands', () => {
    const expectedCommands = ['config', 'doctor', 'version', 'profile', 'ids', 'where-can-i', 'sync-api'];

    for (const shell of ['bash', 'zsh', 'fish']) {
      const completion = generateCompletion(shell);
      const actual =
        shell === 'bash'
          ? bashTopLevelCommandWords(completion)
          : shell === 'zsh'
            ? zshTopLevelCommandWords(completion)
            : fishTopLevelCommandWords(completion);
      const missing = expectedCommands.filter((command) => !actual.includes(command));

      expect(missing, `${shell} completion is missing local top-level commands`).toEqual([]);
    }
  });

  test('shell completions expose nested groups instead of grouped flat commands', () => {
    for (const shell of ['bash', 'zsh', 'fish']) {
      const completion = generateCompletion(shell);
      const topLevel =
        shell === 'bash'
          ? bashTopLevelCommandWords(completion)
          : shell === 'zsh'
            ? zshTopLevelCommandWords(completion)
            : fishTopLevelCommandWords(completion);

      expect(topLevel, shell).toContain('arena');
      expect(topLevel, shell).toContain('battle');
      expect(topLevel, shell).toContain('captains_log');
      expect(topLevel, shell).toContain('commission');
      expect(topLevel, shell).toContain('faction');
      expect(topLevel, shell).toContain('facility');
      expect(topLevel, shell).toContain('personal_facility');
      expect(topLevel, shell).toContain('shipping');
      expect(topLevel, shell).toContain('trade');
      expect(topLevel, shell).not.toContain('arena_challenge');
      expect(topLevel, shell).not.toContain('shipping_post');
      expect(topLevel, shell).not.toContain('shipping_quote');
      expect(topLevel, shell).not.toContain('battle_engage');
      expect(topLevel, shell).not.toContain('battle_self_destruct');
      expect(topLevel, shell).not.toContain('captains_log_add');
      expect(topLevel, shell).not.toContain('personal_facility_build');
      expect(topLevel, shell).not.toContain('faction_info');
      expect(topLevel, shell).not.toContain('facility_job_add');
      expect(topLevel, shell).not.toContain('trade_offer');
      expect(topLevel, shell).not.toContain('commission_quote');
      expect(topLevel, shell).not.toContain('commission_ship');
      expect(topLevel, shell).not.toContain('commission_status');
      expect(topLevel, shell).not.toContain('commission_cancel');
      expect(topLevel, shell).not.toContain('commission_supply');
      expect(topLevel, shell).not.toContain('cancel_commission');
      expect(topLevel, shell).not.toContain('supply_commission');
    }
  });

  test('shell completions include commission action values', () => {
    const expected = ['cancel', 'quote', 'ship', 'status', 'supply'];
    for (const shell of ['bash', 'zsh', 'fish']) {
      const completion = generateCompletion(shell);
      if (shell === 'zsh') {
        expect(zshCommandCompletionPosition(completion, 'commission'), `${shell} commission action position`).toBe('2');
      }
      expect(commandCompletionWords(shell, completion, 'commission'), `${shell} commission actions`).toEqual(
        expect.arrayContaining(expected),
      );
    }
  });

  test('shell completions include shipping, battle, captains_log, and personal_facility actions', () => {
    const cases = {
      shipping: ['accept', 'list', 'list_all', 'post', 'quote'],
      battle: ['engage', 'self_destruct', 'stance', 'target'],
      captains_log: ['add', 'delete', 'get', 'list'],
      personal_facility: ['build', 'decorate', 'visit'],
    };
    for (const shell of ['bash', 'zsh', 'fish']) {
      const completion = generateCompletion(shell);
      for (const [group, expected] of Object.entries(cases)) {
        if (shell === 'zsh') {
          expect(zshCommandCompletionPosition(completion, group), `${shell} ${group} action position`).toBe('2');
        }
        expect(commandCompletionWords(shell, completion, group), `${shell} ${group} actions`).toEqual(
          expect.arrayContaining(expected),
        );
      }
    }
  });

  test('shell completions include nested command group action values', () => {
    const expected = ['info', 'create_buy_order', 'invite', 'personnel'];
    for (const shell of ['bash', 'zsh', 'fish']) {
      const completion = generateCompletion(shell);
      if (shell === 'zsh') {
        expect(zshCommandCompletionPosition(completion, 'faction'), `${shell} faction action position`).toBe('2');
      }
      expect(commandCompletionWords(shell, completion, 'faction'), `${shell} faction actions`).toEqual(
        expect.arrayContaining(expected),
      );
    }
  });

  test('shell completions include local subcommand values', () => {
    const expectedValues = {
      config: ['user-agent', 'fuzzy-ids'],
      completion: ['bash', 'zsh', 'fish'],
      ids: [...ID_KINDS],
      profile: ['list', 'default'],
    };

    for (const shell of ['bash', 'zsh', 'fish']) {
      const completion = generateCompletion(shell);
      for (const [command, values] of Object.entries(expectedValues)) {
        expect(commandCompletionWords(shell, completion, command), `${shell} ${command} completion values`).toEqual(
          values,
        );
      }
    }
  });

  test('zsh explain completion only includes explainable registry commands', () => {
    const completion = generateCompletion('zsh');
    const topLevelCommands = zshFunctionCommandWords(completion, '_spacemolt_commands');
    const explainCommands = zshFunctionCommandWords(completion, '_spacemolt_explain_commands');

    expect(topLevelCommands).toContain('doctor');
    expect(topLevelCommands).toContain('version');
    expect(explainCommands).toContain('travel');
    expect(explainCommands).toContain('get_status');
    expect(explainCommands).not.toContain('doctor');
    expect(explainCommands).not.toContain('version');
    expect(explainCommands).not.toContain('completion');
    expect(explainCommands).not.toContain('commands');
  });

  test('shell completions include every parser-supported global option', () => {
    const globalOptions = [
      '--json',
      '-j',
      '--quiet',
      '-q',
      '--plain',
      '-p',
      '--debug',
      '--raw',
      '--allow-unknown',
      '-allow-unknown',
      '--dry-run',
      '--preview',
      '--no-timestamp',
      '--compact',
      '--structured',
      '--watch',
      '-w',
      '--follow',
      '--format',
      '-fmt',
      '--jq',
      '--search',
      '--search-keys',
      '--search-values',
      '--search-regex',
      '--profile',
      '--field',
      '--extract',
      '--fields',
      '-f',
      '--help',
      '-h',
      '--version',
      '-v',
    ];

    for (const shell of ['bash', 'zsh', 'fish']) {
      const completion = generateCompletion(shell);
      const actual =
        shell === 'bash'
          ? bashGlobalOptionWords(completion)
          : shell === 'zsh'
            ? zshGlobalOptionWords(completion)
            : fishGlobalOptionWords(completion);
      const missing = globalOptions.filter((option) => !actual.includes(option));

      expect(missing, `${shell} completion is missing global options`).toEqual([]);
    }
  });

  test('zsh completion does not require values for boolean global flag aliases', () => {
    const completion = generateCompletion('zsh');

    expect(completion).toContain('"--dry-run[Preview supported mutations without executing]"');
    expect(completion).toContain('"--preview[Alias for --dry-run]"');
    expect(completion).not.toContain('"--dry-run[Preview supported mutations without executing]:dry-run:');
    expect(completion).not.toContain('"--preview[Alias for --dry-run]:preview:');
    expect(completion).toContain('"(-fmt --format)"{-fmt,--format}"[Output format]:format:(table json yaml text)"');
  });

  test('zsh global option word extraction ignores option-like description text', () => {
    const completion = `_spacemolt() {
  _arguments -C \\
    "--preview[Alias for --dry-run]" \\
    "1:command:_spacemolt_commands" \\
    "*::arg:->args"
}`;

    expect(zshGlobalOptionWords(completion)).toEqual(['--preview']);
  });

  test('fish completion only advertises separate values for value-taking global options', () => {
    const completion = generateCompletion('fish');

    expect(fishGlobalOptionLine(completion, '-l dry-run')).not.toContain(' -a ');
    expect(fishGlobalOptionLine(completion, '-l preview')).not.toContain(' -a ');
    expect(fishGlobalOptionLine(completion, '-l format')).toContain("-a 'table json yaml text'");
  });

  test('every command has a description from override or generated summary', () => {
    const missing: string[] = [];

    for (const [command, config] of Object.entries(COMMANDS)) {
      if (!config.description) {
        missing.push(command);
      }
    }

    expect(
      missing,
      `Commands missing description (add a description override or ensure the OpenAPI spec has a summary):\n  ${missing.join('\n  ')}`,
    ).toEqual([]);
  });

  const numericMinimumRegistry = {
    commands: {
      numeric_minimum_probe: {
        args: ['integer_value', 'number_value', 'integer_values'],
        route: { tool: 'probe', action: 'numeric_minimum', method: 'POST' as const },
        schema: {
          integer_value: { type: 'integer', minimum: 1 },
          number_value: { type: 'number', minimum: 0.5 },
          integer_values: { type: 'integer', minimum: 1 },
        },
      },
    },
  } satisfies { commands: Record<string, CommandConfig> };

  test('schema validation enforces numeric minima after successful type parsing', () => {
    const accepted = [
      { integer_value: 1 },
      { integer_value: '2' },
      { number_value: 0.5 },
      { number_value: '0.75' },
      { integer_values: [1, '2'] },
    ];
    for (const payload of accepted) {
      expect(validatePayloadAgainstSchema('numeric_minimum_probe', payload, numericMinimumRegistry)).toEqual([]);
    }

    expect(
      validatePayloadAgainstSchema(
        'numeric_minimum_probe',
        { integer_value: 0, number_value: '0.25', integer_values: [1, '0', -1] },
        numericMinimumRegistry,
      ),
    ).toEqual([
      {
        field: 'integer_value',
        message: 'Parameter "integer_value" must be at least 1, but received 0.',
        code: 'below_minimum',
      },
      {
        field: 'number_value',
        message: 'Parameter "number_value" must be at least 0.5, but received "0.25".',
        code: 'below_minimum',
      },
      {
        field: 'integer_values',
        message: 'Parameter "integer_values" must be at least 1, but received "0".',
        code: 'below_minimum',
      },
      {
        field: 'integer_values',
        message: 'Parameter "integer_values" must be at least 1, but received -1.',
        code: 'below_minimum',
      },
    ]);
  });

  test('schema minimum validation does not duplicate type errors or mutate payloads', () => {
    const payload = { integer_value: '1.5', number_value: 'not-a-number' };
    const before = structuredClone(payload);

    expect(validatePayloadAgainstSchema('numeric_minimum_probe', payload, numericMinimumRegistry)).toEqual([
      {
        field: 'integer_value',
        message: 'Parameter "integer_value" must be an integer, but received "1.5".',
        code: 'invalid_integer',
      },
      {
        field: 'number_value',
        message: 'Parameter "number_value" must be a number, but received "not-a-number".',
        code: 'invalid_number',
      },
    ]);
    expect(payload).toEqual(before);
  });

  test('schema validation catches invalid enum values', () => {
    const errors = validatePayloadAgainstSchema('register', { empire: 'invalid_empire' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.code).toBe('invalid_enum');
    expect(errors[0]?.field).toBe('empire');
  });

  test('schema validation catches invalid integers', () => {
    const errors = validatePayloadAgainstSchema('get_battle_log', { id: 'battle-1', limit: 'abc' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.code).toBe('invalid_integer');
  });

  test('schema validation catches boolean typos with suggestions', () => {
    const errors = validatePayloadAgainstSchema('cloak', { enable: 'flase' });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.code).toBe('invalid_boolean');
    expect(errors[0]?.message).toContain('Did you mean');
  });

  test('schema validation passes for valid payloads', () => {
    const errors = validatePayloadAgainstSchema('register', {
      username: 'test',
      empire: 'solarian',
      registration_code: 'abc123',
    });
    expect(errors).toEqual([]);
  });

  test('use_item help names boarding_locked on emergency_warp_device', () => {
    const config = COMMANDS.use_item;
    expect(config).toBeDefined();
    if (!config) throw new Error('use_item command is missing from COMMANDS');

    expect(config.description).toContain('boarding_locked');
    expect(config.description).toContain('emergency_warp_device');
    expect(config.description).toContain('emergency jump');
    expect(config.description).toContain('skipped');
    expect(config.description).toMatch(/withdrawing/i);
    expect(config.description).toMatch(/Flee makes no progress/);
    expect(config.description).not.toContain('spacemolt flee');
    expect(config.description).not.toContain('`');
    expect(CURATED_COMMAND_DESCRIPTIONS.use_item).toBe(config.description);
    expect(config.description).toContain(
      'When envelope missions is present, table output prints the Active Missions table, including partial progress. An omitted missions key prints nothing.',
    );

    expect(config.usage).toContain('emergency_warp_device');
    expect(config.usage).toContain('shield_charge');
    expect(config.usage).not.toContain('emergency_warp,');
    expect(config.usage).not.toContain('shield_cell');

    expect(config.schema?.id?.description).toContain('emergency_warp_device');
    expect(config.schema?.id?.description).toContain('shield_charge');
    expect(config.schema?.id?.description).not.toContain('emergency_warp)');
    expect(config.schema?.id?.description).not.toContain('shield_cell');

    expect(config.discoverWith).toEqual(['get_cargo']);
    expect(config.usage).toMatch(/^<item_id> \[quantity\]/);
    expect(config.args).toEqual(['item_id', 'quantity']);
    expect(config.required).toEqual(['item_id']);
    expect(config.aliases).toEqual({ item_id: 'id' });
    expect(config.schema?.id?.positionalIndex).toBe(0);
    expect(config.description).toContain('consumable item id or the module instance id');
    expect(config.description).toContain('fitted mine launcher or mine clearer');
    expect(config.description).toContain('undocked and out of combat only');
    expect(config.description).toContain('get_poi lists the mines your ship can see');
    expect(config.description).toContain('Omit quantity for one use of the named launcher');
    expect(config.description).toContain('mine count, not a consumable stack');
    expect(config.description).toContain(
      'named launcher fires first, then every other fitted launcher of the same type loaded with the same mine',
    );
    expect(config.description).toContain('one round per mine, in one action');
    expect(config.description).toContain('stops at the POI mine cap instead of refusing a use that would pass it');
    expect(config.description).toContain('one round left still places one mine');
    expect(config.description).toContain('counts as its own mine crime');
    expect(config.description).toContain('does not decide which other launchers fire');
    expect(config.description).toContain(
      'does not check the dock, the battle, the fitted module, the magazine, the cap, or the police, and it does not refuse the call',
    );
    expect(config.description).not.toContain('mines left in the launcher');
    expect(config.description).not.toContain('Number to consume');
    expect(config.description).not.toContain('using more restores more');
    expect(config.description).toContain('exact cached item id or item name still resolves');
    expect(config.description).toContain('is sent unchanged');
    expect(config.description).toContain('recovered, failed, safe_detonation, or detonated');
    expect(config.description).toContain('printed as sent');
    expect(config.description).toContain('An omitted key prints nothing');
    expect(config.description).toContain(
      'mine_place prints quantity_used as mines placed and quantity_remaining as rounds left across the named launcher and its matching launchers when those keys are sent, including 0',
    );
    expect(config.description).toContain('mine_clear prints quantity_used 0 when the server sends 0');
    expect(config.description).toContain(
      'On mine_clear, quantity_remaining is how many mines the ship can still see at the POI after the attempt',
    );
    expect(config.description).toContain('0 means none are visible');
    expect(config.description).toContain('That number is the POI count');
    expect(config.description).toContain('Cargo is get_cargo');
    expect(config.description).toContain(
      'On any other effect, quantity_remaining is how many items of this type are left in cargo',
    );
    expect(config.description).toContain('Human output prints Quantity Remaining from the sent integer, including 0');
    expect(config.description).toContain(
      'does not decide which mines are visible, does not read cargo from this response, and does not refuse the call',
    );
    expect(config.description).toContain(
      'placer is the sent player username or pirate name for a recovered mine, and it prints only when sent',
    );
    expect(config.description).toContain('does not look up a pirate');
    expect(config.description).toContain('does not decide that a name is a pirate');
    expect(config.description).not.toContain('username of the pilot who placed');
    expect(config.description).toContain('gameserver 0.755.0, 0.772.0, 0.785.0, and 0.795.1');
    expect(config.description).not.toContain('reload');
    expect(config.description).not.toContain('module_id');
    expect(config.schema?.id?.description).toContain(
      'or the module instance id of a fitted mine launcher or mine clearer',
    );
    expect(config.schema?.id?.description).toContain('undocked and out of combat only');
    expect(config.schema?.quantity?.description).toContain('mine count, not a consumable stack');
    expect(config.schema?.quantity?.description).toContain('Omit it for one use of the named launcher');
    expect(config.schema?.quantity?.description).toContain('Buffs and power surges consume one');
    expect(config.schema?.quantity?.description).toContain('one round per mine');
    expect(config.schema?.quantity?.description).not.toContain('Number to consume');
    expect(config.schema?.quantity?.description).not.toContain('using more restores more');
    expect(config.schema?.quantity?.description).not.toContain('For buffs, only 1 is consumed');
    expect(config.seeAlso).toEqual(['get_cargo', 'get_poi', 'get_battle_status', 'battle_stance']);
    for (const related of [...(config.discoverWith ?? []), ...(config.seeAlso ?? [])]) {
      expect(registryHasRelatedCommand(related), `use_item related command "${related}"`).toBe(true);
    }

    const help = captureHelp('use_item');
    expect(help).toContain('boarding_locked');
    expect(help).toContain('emergency_warp_device');
    expect(help).toContain('emergency jump');
    expect(help).toContain('get_battle_status');
    expect(help).toContain('battle stance');
    expect(help).toContain('module instance id of a fitted mine launcher or mine clearer');
    expect(help).toContain('get_poi');
    expect(help).toContain('safe_detonation');
    expect(help).toContain('An omitted key prints nothing');
    expect(help).toContain('rounds left across the named launcher and its matching launchers');
    expect(help).toContain('how many mines the ship can still see at the POI after the attempt');
    expect(help).toContain('0 means none are visible');
    expect(help).toContain('That number is the POI count');
    expect(help).toContain('Cargo is get_cargo');
    expect(help).toContain('how many items of this type are left in cargo');
    expect(help).toContain('Quantity Remaining');
    expect(help).toContain('does not decide which mines are visible');
    expect(help).toContain('does not read cargo from this response');
    expect(help).toContain('POI mine cap');
    expect(help).toContain('own mine crime');
    expect(help).toContain('does not decide which other launchers fire');
    expect(help).toContain('sent player username or pirate name');
    expect(help).toContain('does not look up a pirate');
    expect(help).toContain('does not decide that a name is a pirate');
    expect(help).not.toContain('username of the pilot who placed');
    expect(help).not.toContain('mines left in the launcher');
    expect(help).not.toContain('Number to consume');
    expect(help).not.toContain('using more restores more');
    expect(help).not.toContain('reload');
    expect(help).not.toContain('`');
  });

  test('treat_personnel help names active field treatment vs fleet triage', () => {
    const config = COMMANDS.treat_personnel;
    expect(config).toBeDefined();
    if (!config) throw new Error('treat_personnel command is missing from COMMANDS');

    expect(config.category).toBe('Ship management');
    expect(config.aliases).toEqual({ target: 'id' });
    expect(config.route).toEqual({ tool: 'spacemolt_ship', action: 'treat_personnel', method: 'POST' });
    expect(config.args).toEqual(['target', 'crew', 'marines', 'provider', 'reserve']);
    expect(config.required ?? []).toEqual([]);
    expect(config.schema?.provider?.enum).toEqual(['station', 'field', 'faction']);
    expect(config.schema?.reserve?.type).toBe('boolean');
    expect(config.schema?.crew?.description).toBe(
      'Injured crew to treat. Omit or use zero to treat as many as possible.',
    );
    expect(config.schema?.marines?.description).toBe(
      'Injured marines to treat. Omit or use zero to treat as many as possible.',
    );

    expect(config.usage).toBe(
      '[target] [crew=N] [marines=N] [provider=station|field|faction] [reserve=true/false]  (omit target for self/reserve; allied at same POI for remote field; field is out of combat)',
    );
    expect(config.example).toBe(
      'spacemolt treat_personnel provider=station; spacemolt treat_personnel provider=field; spacemolt treat_personnel ally provider=field; spacemolt treat_personnel provider=faction reserve=true',
    );
    expect(config.discoverWith).toEqual(['get_status', 'get_ship', 'get_base']);
    expect(config.seeAlso).toEqual([
      'recruit_personnel',
      'transfer_personnel',
      'repair',
      'faction_personnel',
      'inspect',
      'get_guide',
    ]);
    expect(config.seeAlso).toContain('inspect');
    expect(config.seeAlso).toContain('get_guide');
    expect(CURATED_COMMAND_DESCRIPTIONS.treat_personnel).toBe(config.description);
    expect(CORE_COMMAND_OVERRIDES.treat_personnel?.description).toBe(config.description);
    expect(config.description).toContain('at least 25 credits per crew');
    expect(config.description).toContain('facility list shows the current rates');
    expect(config.description).not.toContain('costs 25 credits per crew and 50 per marine');
    expect(config.schema?.provider?.description).toContain('at least 25 credits per crew');
    expect(config.schema?.provider?.description).toContain('facility list shows the current rates');

    expect(config.description).toContain('provider=field');
    expect(config.description).toContain('out of combat');
    expect(config.description).toContain('omit target to treat this ship');
    expect(config.description).toContain('same location');
    expect(config.description).toContain('fleet triage');
    expect(config.description).toContain('does not run treat_personnel');
    expect(config.description).toContain('ManageTreasury');
    expect(config.description).toContain('reserve=true');
    expect(config.description).toContain('Remote field');
    expect(config.description).toContain('same POI');
    expect(config.description).toContain('Field Hospital');
    expect(config.description).toContain('Shipboard Sickbay');
    expect(config.description).toContain('Module names are not CLI grammar');
    expect(config.description).toContain('inspect');
    expect(config.description).toContain('Capabilities: remote_medical_treatment');
    expect(config.description).not.toContain('`');
    expect(config.description).not.toContain('OpenAPI');
    expect(config.description).not.toContain('ship_treat_personnel');
    expect(config.description).not.toContain('v1');
    expect(config.description).not.toMatch(/get_ship (reports|prints|lists) (the )?Remote medical/);
    expect(config.description).not.toContain('inspect, get_ship, and catalog report');
    expect(config.schema?.id?.description).not.toMatch(/get_ship (reports|prints|lists) (the )?Remote medical/);
    expect(config.schema?.id?.description).not.toContain('inspect, get_ship, and catalog report');

    expect(config.schema?.provider?.description).toMatch(/out[- ]of[- ]combat/);
    expect(config.schema?.provider?.description).toContain('fleet triage');
    expect(config.schema?.provider?.description).toContain('medical_supplies');
    expect(config.schema?.provider?.description).not.toContain('docked');
    expect(config.schema?.id?.description).toContain('same location');
    expect(config.schema?.id?.description).toContain('out of combat');
    expect(config.schema?.id?.description).toContain('Remote medical');
    expect(config.schema?.id?.description).toContain('Capabilities: remote_medical_treatment');
    expect(config.schema?.id?.description).toContain('Omit to treat');
    expect(config.schema?.reserve?.description).toContain('ManageTreasury');
    expect(config.schema?.reserve?.description).toContain('not teleportation');

    for (const related of [...(config.discoverWith ?? []), ...(config.seeAlso ?? [])]) {
      expect(registryHasRelatedCommand(related), `treat_personnel related command "${related}"`).toBe(true);
    }

    const help = captureHelp('treat_personnel');
    expect(help).toContain('provider=field');
    expect(help).toContain('out of combat');
    expect(help).toContain('omit target to treat this ship');
    expect(help).toContain('same location');
    expect(help).toContain('fleet triage');
    expect(help).toContain('does not run treat_personnel');
    expect(help).toContain('ManageTreasury');
    expect(help).toContain('reserve=true');
    expect(help).toContain('Remote field');
    expect(help).toContain('same POI');
    expect(help).toContain('Field Hospital');
    expect(help).toContain('Shipboard Sickbay');
    expect(help).toContain('Module names are not CLI grammar');
    expect(help).toContain('inspect');
    expect(help).toContain('Capabilities: remote_medical_treatment');
    expect(help).toContain('target -> id');
    expect(help).toContain('provider (station|field|faction)');
    expect(help).toContain('spacemolt get_base');
    expect(help).toContain('faction personnel');
    expect(help).not.toContain('faction_personnel');
    expect(help).not.toContain('`');
    expect(help).not.toContain('OpenAPI');
  });

  test('get_battle_status help names speed-adjusted flee_required', () => {
    const config = COMMANDS.get_battle_status;
    expect(config).toBeDefined();
    if (!config) throw new Error('get_battle_status command is missing from COMMANDS');

    expect(config.description).toContain('flee_required');
    expect(config.description).toContain('baseline');
    expect(config.description).toContain('floor 1');
    expect(config.description).toContain('1 or 2');
    expect(config.description).toContain('omitted');
    expect(config.description).toContain('warp_disrupted');
    expect(config.description).toContain('intercepted');
    expect(config.description).toContain('Flee Progress');
    expect(config.description).toContain('counter/required');
    expect(config.description).not.toContain('`');
    expect(config.description).not.toContain('boarding_locked');
    expect(config.description).not.toContain('emergency_warp_device');
    expect(config.description).not.toContain('plundered (cargo taken, hull left)');
    expect(CURATED_COMMAND_DESCRIPTIONS.get_battle_status).toBe(config.description);

    const help = captureHelp('get_battle_status');
    expect(help).toContain('flee_required');
    expect(help).toContain('baseline');
    expect(help).toContain('floor 1');
    expect(help).toContain('1 or 2');
    expect(help).toContain('omitted');
    expect(help).toContain('warp_disrupted');
    expect(help).toContain('intercepted');
    expect(help).toContain('Flee Progress');
    expect(help).toContain('counter/required');
    expect(help).not.toContain('`');
    expect(help).not.toContain('boarding_locked');
    expect(help).not.toContain('emergency_warp_device');
    expect(help).not.toContain('plundered (cargo taken, hull left)');
  });

  test('get_battle_status help names latch_status', () => {
    const config = COMMANDS.get_battle_status;
    expect(config).toBeDefined();
    if (!config) throw new Error('get_battle_status command is missing from COMMANDS');

    expect(config.description).toContain('latch_status');
    expect(config.description).toContain('accruing');
    expect(config.description).toContain('shields_holding');
    expect(config.description).toContain('out_of_range');
    expect(config.description).toContain("keep the target's shields down");
    expect(config.description).toContain('close to point-blank first');
    expect(config.description).toContain('both gates');
    expect(config.description).toContain('marines are aboard');
    expect(config.description).toContain('ship being boarded');
    expect(config.description).toContain('Boarding table Progress');
    expect(config.description).not.toContain('`');
    expect(CURATED_COMMAND_DESCRIPTIONS.get_battle_status).toBe(config.description);

    const help = captureHelp('get_battle_status');
    expect(help).toContain('latch_status');
    expect(help).toContain('accruing');
    expect(help).toContain('shields_holding');
    expect(help).toContain('out_of_range');
    expect(help).toContain("keep the target's shields down");
    expect(help).toContain('close to point-blank first');
    expect(help).toContain('both gates');
    expect(help).toContain('marines are aboard');
    expect(help).toContain('ship being boarded');
    expect(help).toContain('Boarding table Progress');
    expect(help).not.toContain('`');
  });

  test('trade_cancel and trade_decline help document commit races', () => {
    const tradeCancel =
      "Withdraw a trade you offered. Nothing moves, and the other player is notified. Fails with trade_in_progress once the other side's accept is already committing — the trade will complete; do not retry trade_cancel. Fails with trade_not_found if the trade is already gone; check get_trades.";
    const tradeDecline =
      "Decline a trade offered to you. Nothing moves, and the offerer is notified. Fails with trade_in_progress once the other side's accept is already committing — the trade will complete; do not retry trade_decline. Fails with trade_not_found if the trade is already gone; check get_trades.";
    const cases = [
      { command: 'trade_cancel' as const, action: 'cancel', helpName: 'trade cancel', description: tradeCancel },
      { command: 'trade_decline' as const, action: 'decline', helpName: 'trade decline', description: tradeDecline },
    ];

    for (const { command, action, helpName, description } of cases) {
      const config = BUNDLED_COMMAND_REGISTRY.commandGroups.trade?.actions[action]?.config;
      expect(BUNDLED_COMMAND_REGISTRY.commands[command], command).toBeUndefined();
      expect(config?.description, command).toBe(description);
      expect(COMMANDS[command]?.description, command).toBe(description);
      expect(CURATED_COMMAND_DESCRIPTIONS[command], command).toBe(description);
      expect(config?.description, command).toBe(CURATED_COMMAND_DESCRIPTIONS[command]);
      expect(config?.usage, command).toBe('<trade_id>');
      expect(config?.args, command).toEqual(['trade_id']);
      expect(config?.required, command).toEqual(['trade_id']);
      expect(CORE_COMMAND_OVERRIDES[command]?.positionals, command).toEqual(['trade_id']);
      expect(CORE_COMMAND_OVERRIDES[command]?.description, command).toBeUndefined();
      expect(CORE_COMMAND_OVERRIDES[command]?.apiRoute, command).toBe(`POST /api/v2/spacemolt_transfer/${command}`);
      expect(config?.route, command).toEqual({
        tool: 'spacemolt_transfer',
        action: command,
        method: 'POST',
      });
      expect(config?.seeAlso, command).toEqual(['get_trades']);
      expect(description, command).toContain("the other side's accept is already committing");
      expect(description, command).toContain('the trade will complete');
      expect(description, command).toContain('trade_in_progress');
      expect(description, command).toContain('trade_not_found');
      expect(description, command).toContain('do not retry');
      expect(description, command).toContain('get_trades');
      expect(description, command).not.toContain('once the accept is already committing');
      expect(description, command).not.toContain('once their accept');
      expect(description, command).not.toContain('`');
      expect(description, command).not.toContain('delivery=');
      expect(description, command).not.toMatch(/--[A-Za-z0-9-]+/);

      const help = captureHelp(helpName);
      expect(help, command).toContain("the other side's accept is already committing");
      expect(help, command).toContain('the trade will complete');
      expect(help, command).toContain('trade_in_progress');
      expect(help, command).toContain('trade_not_found');
      expect(help, command).toContain('do not retry');
      expect(help, command).toContain('get_trades');
      expect(help, command).toContain('Usage:');
      expect(help, command).toContain('<trade_id>');
      expect(help, command).toContain('See also: get_trades');
    }

    expect(captureFullHelp()).not.toContain('trade_in_progress');
    const tradeAccept = BUNDLED_COMMAND_REGISTRY.commandGroups.trade?.actions.accept?.config;
    const tradeOffer = BUNDLED_COMMAND_REGISTRY.commandGroups.trade?.actions.offer?.config;
    expect(tradeAccept?.description).toBe('Accept a trade offer');
    expect(COMMANDS.trade_accept?.description).toBe('Accept a trade offer');
    expect(CURATED_COMMAND_DESCRIPTIONS.trade_accept).toBe('Accept a trade offer');
    expect(tradeOffer?.description).toBe(
      "Offer a P2P trade or a faction station sale. credits= is what you give (offer_credits). Pass offer_items/request_items as JSON arrays of {item_id, quantity}. station_id is the exact Base ID of an assembled stationary station or outpost; request_credits is paid between faction treasuries. A jump gate end sells together with its partner end for one price and one set of fees. Gate ends do not count toward the buyer's five-station cap or eight-outpost cap. A faction that is building a gate pair cannot buy an unfinished one, and the error is gate_in_progress. The server message prints as sent. The client does not refuse the call and does not add an error suggestion.",
    );
    expect(COMMANDS.trade_offer?.description).toBe(tradeOffer?.description);
    expect(CURATED_COMMAND_DESCRIPTIONS.trade_offer).toBe('Offer a trade or faction station sale to another player');
    expect(tradeOffer?.usage).toContain('station_id=BASE_ID');
    expect(tradeOffer?.usage).toContain('faction station sale');
    expect(tradeOffer?.description).toContain('one price and one set of fees');
    expect(tradeOffer?.description).toContain("buyer's five-station cap or eight-outpost cap");
    expect(tradeOffer?.description).toContain('gate_in_progress');
    expect(tradeOffer?.description).toContain('The server message prints as sent.');
    expect(tradeOffer?.description).toContain('does not refuse the call');
    expect(tradeOffer?.description).toContain('does not add an error suggestion');
    expect(tradeOffer?.description).not.toContain('`');
    const generatedStationId =
      GENERATED_API_ROUTES['POST /api/v2/spacemolt_transfer/trade_offer']?.schema?.station_id?.description ?? '';
    expect(generatedStationId).toBe(
      'Optional exact Base ID of an assembled stationary faction station or outpost. Leaders only. Includes seller-faction facilities and storage at acceptance. request_credits is paid between faction treasuries. No items or offer_credits. Seller must already hold 4000000 credits for 1000000 labor plus 3000000 tax.',
    );
    const stationId = COMMANDS.trade_offer?.schema?.station_id?.description ?? '';
    expect(CORE_COMMAND_OVERRIDES.trade_offer?.schemaExtensions?.station_id?.description).toBe(stationId);
    expect(stationId).toContain(generatedStationId);
    expect(stationId).not.toBe(generatedStationId);
    expect(stationId).toContain('Leaders only');
    expect(stationId).toContain('facilities and storage at acceptance');
    expect(stationId).toContain('request_credits is paid between faction treasuries');
    expect(stationId).toContain('No items or offer_credits');
    expect(stationId).toContain('4000000 credits for 1000000 labor plus 3000000 tax');
    expect(stationId).toContain('one price and one set of fees');
    expect(stationId).toContain("buyer's five-station cap or eight-outpost cap");
    expect(stationId).toContain('gate_in_progress');
    expect(stationId).toContain('The server message prints as sent.');
    expect(stationId).toContain('does not refuse the call');
    expect(stationId).toContain('does not add an error suggestion');
    expect(COMMANDS.trade_offer?.schema?.station_id?.type).toBe('string');
    expect(COMMANDS.trade_offer?.required ?? []).not.toContain('station_id');
    const tradeOfferHelp = captureHelp('trade offer');
    expect(tradeOfferHelp).toContain('faction station sale');
    expect(tradeOfferHelp).toContain('station_id=BASE_ID');
    expect(tradeOfferHelp).toContain('request_credits is paid between faction treasuries');
    expect(tradeOfferHelp).toContain('exact Base ID');
    expect(tradeOfferHelp).toContain('one price and one set of fees');
    expect(tradeOfferHelp).toContain("buyer's five-station cap or eight-outpost cap");
    expect(tradeOfferHelp).toContain('gate_in_progress');
    expect(tradeOfferHelp).toContain('4000000 credits for 1000000 labor plus 3000000 tax');
    expect(tradeOfferHelp).toContain('does not add an error suggestion');
    const tradeAcceptHelp = captureHelp('trade accept');
    expect(tradeAcceptHelp).not.toContain('gate');
    expect(tradeAcceptHelp).not.toContain('gate_in_progress');
    expect(CORE_COMMAND_OVERRIDES.trade_offer?.seeAlso).toEqual([
      'get_trades',
      'trade_accept',
      'trade_decline',
      'trade_cancel',
    ]);
    expect(tradeOffer?.seeAlso).toEqual(CORE_COMMAND_OVERRIDES.trade_offer?.seeAlso);
  });

  test('modify_order and cancel_order help document escrow refunds', () => {
    const modifyOrder =
      "Change the price on an existing order. Repricing pays no listing fee. Raising a buy above an older, cheaper sell fills at the sell price; the difference plus the extra sales tax you escrowed is action-log event trading.escrow_refunded (get_action_log event_type=trading.escrow_refunded), not a field on this response. On a buy, the reprice still escrows sales tax or the station market fee, and a later cancel refunds it. A faction order's escrow change is charged or refunded to the faction treasury and needs manage_treasury permission. Personal orders are unchanged. The client does not check the permission, does not choose the wallet, and does not refuse the call. The server message prints as sent (gameserver 0.820.4). listing_fee prints when sent, including 0.";
    const cancelOrder =
      'Cancel an active order and return escrow. A buy cancel refunds the escrowed sales tax or station market fee. On a buy order, after market modify_order changes the price, that refund includes the sales tax or station market fee the reprice escrowed. Sell cancels still return remaining items to station storage.';
    const generatedSummary = GENERATED_API_ROUTES['POST /api/v2/spacemolt_market/modify_order']?.summary ?? '';

    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.market_modify_order?.description).toBeUndefined();
    expect(COMMERCE_FACILITY_COMMAND_OVERRIDES.market_cancel_order?.description).toBeUndefined();
    expect(COMMANDS.market_modify_order?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.market_modify_order);
    expect(COMMANDS.market_modify_order?.description).toBe(modifyOrder);
    expect(COMMANDS.market_modify_order?.seeAlso).toEqual(['get_action_log', 'market_cancel_order']);
    expect(COMMANDS.market_modify_order?.aliases?.new_price).toBe('price_each');
    expect(COMMANDS.market_modify_order?.aliases?.price).toBe('price_each');
    expect(generatedSummary).toBe('Change the price on an existing order');
    expect(generatedSummary).not.toBe(CURATED_COMMAND_DESCRIPTIONS.market_modify_order);
    expect(COMMANDS.market_modify_order?.description).not.toBe(generatedSummary);

    expect(CURATED_COMMAND_DESCRIPTIONS.market_cancel_order).toBe(COMMANDS.market_cancel_order?.description);
    expect(CURATED_COMMAND_DESCRIPTIONS.market_cancel_order).toBe(cancelOrder);
    expect(COMMANDS.market_cancel_order?.seeAlso).toBeUndefined();

    const fullHelp = captureFullHelp();
    expect(fullHelp).toContain('Update order price');
    expect(fullHelp).not.toContain('trading.escrow_refunded');
  });

  test('refit_ship help documents a shipyard reset that returns modules and cargo', () => {
    const description =
      'Dock at a shipyard and reset the active ship to the current class definition. Hull stats reset and the class default loadout is installed. A fixed module is replaced in place and does not return to storage. Other installed modules and all cargo go to station storage; they are not destroyed. Free. Irreversible. Your ship reports refit_available true when a refit would apply, so check it before you look for a shipyard. A response message of already_current means the ship already matches current class stats and the default-loadout version, and nothing is applied. To restore your own fit, withdraw a returned module from station storage, then install_mod.';
    const seeAlso = ['get_ship', 'storage_view', 'storage_withdraw', 'install_mod'];
    const generatedSummary = GENERATED_API_ROUTES['POST /api/v2/spacemolt_ship/refit_ship']?.summary ?? '';
    const config = COMMANDS.refit_ship;

    expect(CORE_COMMAND_OVERRIDES.refit_ship?.description).toBeUndefined();
    expect(CORE_COMMAND_OVERRIDES.refit_ship?.positionals).toBeUndefined();
    expect(CORE_COMMAND_OVERRIDES.refit_ship?.example).toBeUndefined();
    expect(CORE_COMMAND_OVERRIDES.refit_ship?.discoverWith).toBeUndefined();
    expect(CORE_COMMAND_OVERRIDES.refit_ship?.apiRoute).toBe('POST /api/v2/spacemolt_ship/refit_ship');
    expect(CORE_COMMAND_OVERRIDES.refit_ship?.seeAlso).toEqual(seeAlso);

    expect(CURATED_COMMAND_DESCRIPTIONS.refit_ship).toBe(description);
    expect(config?.description).toBe(CURATED_COMMAND_DESCRIPTIONS.refit_ship);
    expect(config?.description).toBe(description);
    expect(config?.usage).toBe('(no arguments; dock at a shipyard)');
    expect(config?.args).toEqual([]);
    expect(config?.required).toBeUndefined();
    expect(config?.schema).toEqual({});
    expect(config?.route).toEqual({ tool: 'spacemolt_ship', action: 'refit_ship', method: 'POST' });
    expect(config?.seeAlso).toEqual(seeAlso);
    expect(generatedSummary).toBe('Refit your active ship to its latest class specifications');
    expect(generatedSummary).not.toBe(CURATED_COMMAND_DESCRIPTIONS.refit_ship);
    expect(config?.description).not.toBe(generatedSummary);

    for (const related of seeAlso) {
      expect(registryHasRelatedCommand(related), `refit_ship related command "${related}"`).toBe(true);
    }

    const copy = [config?.usage ?? '', config?.description ?? '', ...(config?.seeAlso ?? [])].join('\n');
    expect(copy).not.toContain('`');
    expect(copy).not.toMatch(/\bstrips?\b/i);
    expect(copy).not.toMatch(/threshold/i);
    expect(copy).not.toMatch(/voidborn/i);
    expect(copy).not.toMatch(/pulse laser/i);
    expect(copy).not.toMatch(/disruptor/i);
  });

  test('location, state, and faction scan help name leviathans without changing get_status', () => {
    const locationRule =
      'When location.unknown_signature is true, table output prints "Unknown cloaked signature (not identified)." The server calls that presence only, near your sensor threshold. An area scan with no target_id is how a ship is resolved. A creature resolves only when your sensor rating is a full level above its cloak. The line does not name the contact.';
    const location =
      'Show current system, current POI, docking state, nearby players, nearby NPCs, and leviathans at this POI (name, id, species, stage, hull). aggressive means that stage attacks ships here and does not join a fight already in progress. The id is the creature_id for hunt while you are at its POI. ' +
      locationRule +
      ' A fitted telescope adds star_sightings with bearing, temperature, and brightness. The list is omitted when no working telescope has a star in view. The client does not choose which module is fitted. An ion_storm hazard lowers scan and survey power here, the same as charged_seam and scar_dust. The client does not reduce a scan number, a survey number, or the printed severity.';
    const state =
      'Show the full player snapshot: player, standings, ship, modules, drone bay, cargo, skills, queue, missions, and prize recoveries. Location lines for system, POI, dock, transit, nearby players, pirates, empire NPCs, prizes, and leviathans come from location. aggressive means that stage attacks ships there and does not join a fight already in progress. The id is the creature_id for hunt while you are at its POI. ' +
      locationRule +
      ' ' +
      READ_REPEAT_LIMITED_HELP;
    const factionSensed =
      'When signature_detected is true, table output prints "Cloaked signature sensed, not identified (10 power below detection)." That is a cloaked ship or creature the scan sensed and did not identify. false and an omitted field print nothing.';
    const scan =
      "Run a long-range sensor scan from your faction's sensor facility coverage. For a station, pass its station base ID or station POI ID. Also lists leviathans at that POI when any are there. aggressive means that stage attacks ships at the POI and does not join a fight already in progress. The id is the creature_id for hunt while you are at its POI. The repeaters array is repeaters at the POI and is omitted when none are here. repeater_id is the attack target id. The same hull keeps that id when it moves. The client prints the sent id and forgets it when the row leaves the list. A hidden POI your faction has not charted returns poi_not_found, the same as an unknown id. Chart it with survey_system, by arriving, or through faction intel. " +
      factionSensed +
      ' ' +
      CLOAKED_SCAN_ATTACK_WINDOW_HELP;
    const status =
      'Inspect player, ship, current system, current POI, dock state, cargo/fuel, and nearby players. ' +
      locationRule +
      ' --summary does not print it. Passengers delivered prints when player.stats.passengers_delivered is a number or bigint, including 0. Each delivery counts once. Stranded and expired passengers do not count. The counter started at zero in gameserver 0.653.0. An omitted key prints nothing. --summary does not print this count.';
    const travelRule =
      'When details.unknown_signature is true, table output prints "Unknown cloaked signature (not identified)." The server calls that presence only, within one sensor level of your scanner. An area scan with no target_id is how a ship is resolved. A creature resolves only when your sensor rating is a full level above its cloak. The line does not name the contact. A false or omitted details field prints nothing. The sibling location.unknown_signature is not copied onto this arrival line.';

    expect(COMMANDS.get_location?.description).toBe(location);
    expect(COMMANDS.get_location?.description).toContain('star_sightings');
    expect(COMMANDS.get_location?.description).toContain('no working telescope has a star in view');
    expect(COMMANDS.get_location?.description).toContain('does not choose which module is fitted');
    expect(COMMANDS.get_location?.description).toContain(
      'An ion_storm hazard lowers scan and survey power here, the same as charged_seam and scar_dust.',
    );
    expect(COMMANDS.get_location?.description).toContain(
      'The client does not reduce a scan number, a survey number, or the printed severity.',
    );
    expect(COMMANDS.get_location?.description).not.toContain('power column');
    expect(COMMANDS.get_state?.description).not.toContain('ion_storm');
    expect(COMMANDS.get_state?.description).toBe(state);
    expect(COMMANDS.get_state?.description).not.toContain('star_sightings');
    expect(COMMANDS.travel?.description).not.toContain('star_sightings');
    expect(COMMANDS.jump?.description).not.toContain('star_sightings');
    expect(COMMANDS.faction_scan_poi?.description).toBe(scan);
    expect(scan).toContain(
      'repeater_id is the attack target id. The same hull keeps that id when it moves. The client prints the sent id and forgets it when the row leaves the list.',
    );
    expect(scan).not.toContain('goal');
    expect(scan).not.toContain('objective');
    expect(scan).not.toContain('stance');
    expect(COMMANDS.faction_scan_poi?.description).toContain(factionSensed);
    expect(scan).toContain('poi_not_found');
    expect(scan).toContain('survey_system');
    expect(scan).toContain('faction intel');
    expect(scan).toContain('The repeaters array is repeaters at the POI and is omitted when none are here.');
    expect(scan).not.toContain('repeater_count');
    expect(scan).not.toContain('faction_scan_poi');
    expect(scan).not.toContain('target_id');
    expect(scan).not.toContain('Target:');
    expect(factionSensed).not.toContain('target_id');
    expect(factionSensed).not.toContain('Target:');
    expect(COMMANDS.get_nearby?.description).toContain(
      'When unknown_signature is true, table output prints "Unknown cloaked signature (not identified)." That line does not name a ship or a creature, and it does not mean scan will identify the contact.',
    );
    expect(COMMANDS.get_nearby?.description).not.toContain('`');
    expect(COMMANDS.subscribe_observation?.description).toContain(
      'When unknown_signature is true, the snapshot prints "Unknown cloaked signature (not identified)." A false value prints no line. --follow still appends "unknown signature" to the observation headline only when that update\'s unknown_signature is true. Neither line names the contact.',
    );
    expect(COMMANDS.subscribe_observation?.description).not.toContain('`');
    expect(COMMANDS.get_location?.description).not.toContain('poi_not_found');
    expect(COMMANDS.get_state?.description).not.toContain('poi_not_found');
    expect(COMMANDS.get_status?.description).toBe(status);
    expect(COMMANDS.get_status?.description).not.toContain('leviathan');
    expect(COMMANDS.get_status?.description).not.toContain('creature_id for hunt');
    expect(COMMANDS.get_location?.description).toContain(locationRule);
    expect(COMMANDS.get_state?.description).toContain(locationRule);
    expect(COMMANDS.get_status?.description).toContain(locationRule);
    expect(COMMANDS.get_status?.description).toContain('--summary does not print it.');
    expect(COMMANDS.get_location?.description).not.toContain('--summary does not print it.');
    expect(COMMANDS.get_state?.description).not.toContain('--summary does not print it.');
    expect(COMMANDS.get_location?.description).not.toContain('within one sensor level');
    expect(COMMANDS.get_state?.description).not.toContain('within one sensor level');
    expect(COMMANDS.get_status?.description).not.toContain('within one sensor level');
    expect(COMMANDS.travel?.description).toContain(travelRule);
    expect(COMMANDS.travel?.description).not.toContain('near your sensor threshold');
    expect(COMMANDS.travel?.description).not.toContain('--summary does not print it.');
    for (const description of [
      COMMANDS.get_location?.description,
      COMMANDS.get_state?.description,
      COMMANDS.get_status?.description,
      COMMANDS.travel?.description,
    ]) {
      expect(description).not.toContain('`');
    }
    expect(COMMANDS.faction_scan_poi?.usage).toBe('<poi_id>  (for a station: station base ID or station POI ID)');
    expect(COMMANDS.faction_scan_poi?.description).toContain('station base ID or station POI ID');

    for (const description of [location, state, scan]) {
      expect(description).toContain('leviathan');
      expect(description).toContain('does not join a fight already in progress');
      expect(description).toContain('The id is the creature_id for hunt while you are at its POI.');
      expect(description).not.toContain('joins battle');
      expect(description).not.toContain('joins the fight');
      expect(description).not.toContain('dogpile');
      expect(description).not.toContain('flees');
    }
  });

  test('fit_preview help is a read-only JSON modules array beside install_mod', () => {
    const description =
      "Preview a planned module fit for the active ship. Pass modules as a JSON array of module type ids, one id per fitted module, repeated to fit two of the same type. [] previews an empty ship. It works anywhere. The plan uses the ship's current stats, including a ship that is due a refit_ship, and agrees with install_mod and uninstall_mod. The client does not choose catalog class stats. The command fits nothing, buys nothing, and moves nothing. Run the steps yourself, one per tick, in order. Cargo is checked against the hold as it is now, so keep room for modules the steps move through cargo. A temporary step unfits a kept module that a later step fits again. no_safe_order means the modules fit but no order reaches the fit.";
    const usage =
      'modules=<JSON array of module type ids>  (not a positional; one id per fitted module; repeat an id to fit two; [] previews an empty ship)';
    const generatedSummary = GENERATED_API_ROUTES['POST /api/v2/spacemolt_ship/fit_preview']?.summary ?? '';
    const config = COMMANDS.fit_preview;

    expect(CORE_COMMAND_OVERRIDES.fit_preview?.description).toBeUndefined();
    expect(CORE_COMMAND_OVERRIDES.fit_preview?.positionals).toEqual([]);
    expect(CORE_COMMAND_OVERRIDES.fit_preview?.arrayFields).toBeUndefined();
    expect(CORE_COMMAND_OVERRIDES.fit_preview?.apiRoute).toBe('POST /api/v2/spacemolt_ship/fit_preview');
    expect(CORE_COMMAND_OVERRIDES.fit_preview?.seeAlso).toEqual(['install_mod', 'uninstall_mod', 'get_ship']);
    expect(Object.keys(CORE_COMMAND_OVERRIDES).indexOf('fit_preview')).toBe(
      Object.keys(CORE_COMMAND_OVERRIDES).indexOf('install_mod') - 1,
    );

    expect(CURATED_COMMAND_DESCRIPTIONS.fit_preview).toBe(description);
    expect(config?.description).toBe(description);
    expect(config?.usage).toBe(usage);
    expect(config?.args).toEqual([]);
    expect(config?.required).toEqual(['modules']);
    expect(config?.arrayFields).toBeUndefined();
    expect(config?.schema?.modules?.type).toBe('array');
    expect(config?.schema?.modules?.positionalIndex).toBeUndefined();
    expect(config?.route).toEqual({ tool: 'spacemolt_ship', action: 'fit_preview', method: 'POST' });
    expect(config?.category).toBe('Ship management');
    expect(config?.example).toBe(
      `spacemolt fit_preview modules='["pulse_laser_i","shield_booster_i","mining_laser_i"]'`,
    );
    expect(generatedSummary).toBe('Preview a planned module fit: stats, fit errors, and a safe install order');
    expect(generatedSummary).not.toBe(description);
    expect(BUNDLED_COMMAND_REGISTRY.commands.ship_fit_preview).toBeUndefined();
    expect(BUNDLED_COMMAND_REGISTRY.commands.fit_preview?.route).toEqual(config?.route);

    for (const related of config?.seeAlso ?? []) {
      expect(registryHasRelatedCommand(related), `fit_preview related command "${related}"`).toBe(true);
    }

    const help = captureHelp('fit_preview');
    expect(help).toContain(description);
    expect(help).toContain(usage);
    expect(help).toContain('fits nothing, buys nothing, and moves nothing');
    expect(help).toContain('one per tick, in order');
    expect(help).toContain('hold as it is now');
    expect(help).toContain('temporary step unfits a kept module');
    expect(help).toContain('no_safe_order means the modules fit but no order reaches the fit');
    expect(help).toContain("the ship's current stats");
    expect(help).toContain('due a refit_ship');
    expect(help).toContain('agrees with install_mod and uninstall_mod');
    expect(help).toContain('does not choose catalog class stats');
    expect(help).toContain('not a positional');
    expect(help).toContain('modules=...');
    expect(help).toContain('--modules ...');
    expect(help).not.toContain('<modules>');
    expect(help).not.toContain('arrayFields');

    const json = parseArgs(['fit_preview', 'modules=["pulse_laser_i","pulse_laser_i"]'], {
      registry: internalCommandRegistry,
    });
    expect(json.ok).toBe(true);
    if (json.ok) {
      expect(convertPayloadTypes(normalizeParsedPayload('fit_preview', json.payload), 'fit_preview')).toEqual({
        modules: ['pulse_laser_i', 'pulse_laser_i'],
      });
    }

    const empty = parseArgs(['fit_preview', 'modules=[]'], { registry: internalCommandRegistry });
    expect(empty.ok).toBe(true);
    if (empty.ok) {
      expect(convertPayloadTypes(normalizeParsedPayload('fit_preview', empty.payload), 'fit_preview')).toEqual({
        modules: [],
      });
    }

    const comma = parseArgs(['fit_preview', 'modules=pulse_laser_i,shield_booster_i'], {
      registry: internalCommandRegistry,
    });
    expect(comma.ok).toBe(true);
    if (comma.ok) {
      const typed = convertPayloadTypes(normalizeParsedPayload('fit_preview', comma.payload), 'fit_preview');
      expect(applyPayloadTransforms('fit_preview', typed)).toEqual({
        modules: 'pulse_laser_i,shield_booster_i',
      });
    }

    const positional = parseArgs(['fit_preview', 'pulse_laser_i'], { registry: internalCommandRegistry });
    expect(positional.ok).toBe(false);
    if (!positional.ok) {
      expect(positional.errors.some((error) => error.field === 'id')).toBe(true);
      expect(positional.errors.some((error) => error.field === 'modules')).toBe(false);
    }
  });
});
