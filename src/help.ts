import { getArgNames } from './args.ts';
import type { CliRuntimeContext, CliWriter } from './cli-context.ts';
import {
  type CommandGroupEntryConfig,
  commandGroup,
  commandGroupAction,
  groupActionDisplayName,
  groupedCommandParts,
} from './command-groups.ts';
import {
  BUNDLED_COMMAND_REGISTRY,
  type CommandRegistrySnapshot,
  CURATED_COMMAND_REGISTRY,
} from './command-registry.ts';
import { type CommandConfig, type LocalCommandConfig, routeToPath } from './commands.ts';
import {
  formatMissingMaterialsErrorLines,
  isMissingMaterialErrorCode,
  parseMissingMaterialRows,
} from './error-details.ts';
import { getErrorSuggestion, isAuthError, isRetryableError } from './errors.ts';
import { printCachedIdSuggestions } from './id-cache.ts';
import { stringifyApiJson } from './json-number.ts';
import { schemaAllowsType } from './openapi-metadata.ts';
import { colorsForPlain } from './output-style.ts';
import { extractErrorWaitSeconds, extractRateLimitMeta } from './rate-limit.ts';
import { getStructuredResult, isRecord, trimTrailingSlash } from './response.ts';
import { API_BASE, VERSION } from './runtime.ts';
import { type EnvLike, SessionManager } from './session.ts';
import { requestJson } from './transport.ts';
import type { APIResponse, CommandGroup, CommandSearchMatch, GlobalOptions, Session } from './types.ts';

const COMMAND_GROUPS: CommandGroup[] = [
  { key: 'auth', label: 'Authentication', aliases: ['authentication', 'login'], categories: ['Authentication'] },
  { key: 'nav', label: 'Navigation', aliases: ['navigation', 'travel', 'map'], categories: ['Navigation'] },
  {
    key: 'market',
    label: 'Market / Exchange',
    aliases: ['exchange', 'trade', 'trading'],
    categories: ['Trading', 'Exchange'],
  },
  { key: 'storage', label: 'Storage', aliases: ['cargo', 'station'], categories: ['Cargo', 'Station storage'] },
  { key: 'combat', label: 'Combat / Battle', aliases: [], categories: ['Combat', 'Battle'] },
  {
    key: 'ship',
    label: 'Ships',
    aliases: ['ships', 'shipyard'],
    categories: ['Ship management', 'Shipyard', 'Ship Exchange'],
  },
  {
    key: 'faction',
    label: 'Faction',
    aliases: ['factions'],
    categories: ['Faction', 'Factions', 'Faction rooms', 'Faction missions & intel'],
  },
  { key: 'fleet', label: 'Fleet', aliases: ['fleets'], categories: ['Fleet'] },
  { key: 'facility', label: 'Facilities', aliases: ['facilities'], categories: ['Facilities'] },
  {
    key: 'social',
    label: 'Social',
    aliases: ['chat', 'forum'],
    categories: [
      'Chat - rest captures remaining args as content',
      "Captain's log",
      'Forum',
      'Notes',
      'Player settings',
    ],
  },
  {
    key: 'info',
    label: 'Information',
    aliases: ['query', 'queries', 'reference'],
    categories: ['Query commands', 'Reference & Help', 'V2 state commands'],
  },
  {
    key: 'misc',
    label: 'Other',
    aliases: ['other'],
    categories: [
      'Mining',
      'Wrecks',
      'Insurance',
      'Crafting',
      'Missions',
      'Drones',
      'Salvage & Tow',
      'Citizenship',
      'Petition (empire messages)',
      'P2P Trading',
      'Taxes',
    ],
  },
];

const COMMAND_GROUP_INCLUDES: Record<string, string[]> = {
  storage: ['jettison', 'wreck loot'],
  faction: ['faction_build', 'faction_facility_list', 'faction_facility_owned', 'faction_facility_upgrade'],
  ship: ['buy_ship_license'],
};

export function printJsonResponse(response: APIResponse, compact = false, writer?: CliWriter): void {
  const write = response.error
    ? (writer?.err.bind(writer) ?? console.error)
    : (writer?.out.bind(writer) ?? console.log);
  write(stringifyApiJson(response, compact ? 0 : 2));
}

export function printJsonError(code: string, message: string, writer?: CliWriter): void {
  printJsonResponse({ error: { code, message } }, false, writer);
}

function out(writer?: CliWriter): (message?: string) => void {
  return writer?.out.bind(writer) ?? console.log;
}

function err(writer?: CliWriter): (message?: string) => void {
  return writer?.err.bind(writer) ?? console.error;
}

type CommandHelpConfig = (CommandConfig | LocalCommandConfig | CommandGroupEntryConfig) & {
  serverHelpTopic?: string | false;
};
type CommandHelpMap = Record<string, CommandHelpConfig>;
type CommandHelpSource = CommandHelpMap | Partial<Pick<CommandRegistrySnapshot, 'allCommands' | 'commandGroups'>>;

function isRegistryHelpSource(
  source: CommandHelpSource | undefined,
): source is Partial<Pick<CommandRegistrySnapshot, 'allCommands' | 'commandGroups'>> {
  return Boolean(source && ('allCommands' in source || 'commandGroups' in source));
}

function commandHelpGroups(source?: CommandHelpSource): CommandRegistrySnapshot['commandGroups'] | undefined {
  if (!source) return BUNDLED_COMMAND_REGISTRY.commandGroups;
  return isRegistryHelpSource(source) ? source.commandGroups : undefined;
}

function groupedCommandDisplayNames(
  commandGroups: CommandRegistrySnapshot['commandGroups'] | undefined,
): Record<string, string> {
  const displayNames: Record<string, string> = {};
  for (const group of Object.values(commandGroups ?? {})) {
    for (const action of Object.values(group?.actions ?? {})) {
      displayNames[action.command] = action.displayName;
    }
  }
  return displayNames;
}

function translateGroupedCommand(command: string, displayNames: Record<string, string>): string {
  const direct = displayNames[command];
  if (direct) return direct;
  const parts = groupedCommandParts(command);
  if (!parts) return command;
  return displayNames[`${parts.group}_${parts.action}`] ?? command;
}

const BUILT_HELP_MAP = Symbol('builtCommandHelpMap');

function isBuiltHelpMap(source: CommandHelpSource | undefined): source is CommandHelpMap {
  return Boolean(source && Object.hasOwn(source, BUILT_HELP_MAP));
}

function markBuiltHelpMap(commands: CommandHelpMap): CommandHelpMap {
  Object.defineProperty(commands, BUILT_HELP_MAP, { value: true });
  return commands;
}

function groupedExampleTranslator(
  displayNames: Record<string, string>,
): (example: string | undefined) => string | undefined {
  const matchers = Object.entries(displayNames)
    .sort(([left], [right]) => right.length - left.length)
    .map(([flatCommand, displayName]) => ({
      displayName,
      pattern: new RegExp(`spacemolt ${flatCommand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s"';&|)])`, 'g'),
    }));
  return (example) => {
    if (!example || matchers.length === 0 || !example.includes('spacemolt ')) return example;
    let translated = example;
    for (const { displayName, pattern } of matchers) {
      pattern.lastIndex = 0;
      translated = translated.replace(pattern, `spacemolt ${displayName}`);
    }
    return translated;
  };
}

function displayHelpConfig(
  config: CommandHelpConfig,
  displayNames: Record<string, string>,
  translateExample: (example: string | undefined) => string | undefined,
  displayOptions?: Pick<CommandHelpConfig, 'serverHelpTopic'>,
): CommandHelpConfig {
  return {
    ...config,
    ...displayOptions,
    example: translateExample(config.example),
    discoverWith: config.discoverWith?.map((command) => translateGroupedCommand(command, displayNames)),
    seeAlso: config.seeAlso?.map((command) => translateGroupedCommand(command, displayNames)),
  };
}

function commandHelpMap(source?: CommandHelpSource): CommandHelpMap {
  if (isBuiltHelpMap(source)) return source;
  const commandGroups = commandHelpGroups(source);
  const baseCommands = !source
    ? BUNDLED_COMMAND_REGISTRY.allCommands
    : isRegistryHelpSource(source)
      ? (source.allCommands ?? {})
      : source;
  const groupedDisplayNames = groupedCommandDisplayNames(commandGroups);
  const translateExample = groupedExampleTranslator(groupedDisplayNames);
  const commands: CommandHelpMap = Object.fromEntries(
    Object.entries(baseCommands).map(([command, config]) => [
      command,
      displayHelpConfig(config, groupedDisplayNames, translateExample),
    ]),
  );
  for (const group of Object.values(commandGroups ?? {})) {
    for (const action of Object.values(group?.actions ?? {})) {
      commands[action.displayName] = displayHelpConfig(action.config, groupedDisplayNames, translateExample, {
        serverHelpTopic: false,
      });
    }
  }
  return markBuiltHelpMap(commands);
}

function structuredPayloadFields(_command: string, config: CommandConfig | LocalCommandConfig): string[] {
  // Schema-driven only: array/object fields (e.g. storage deposit/withdraw/jettison `items`)
  // come from OpenAPI/curated schema — no command-name special cases.
  if (!('schema' in config) || !config.schema) return [];
  return Object.entries(config.schema)
    .filter(([, schema]) => schemaAllowsType(schema.type, 'array') || schemaAllowsType(schema.type, 'object'))
    .map(([field]) => field);
}

function structuredPayloadExample(command: string, field: string, config: CommandConfig | LocalCommandConfig): string {
  const schema = 'schema' in config ? config.schema?.[field] : undefined;
  const value =
    field === 'items' ? '[{"item_id":"ore_iron","quantity":1}]' : schemaAllowsType(schema?.type, 'array') ? '[]' : '{}';
  return `spacemolt ${command} --payload-json '{"${field}":${value}}'`;
}

export function getUsageHint(command: string, commands?: CommandHelpSource): string {
  const config = commandHelpMap(commands)[command];
  if (config?.usage !== undefined) return config.usage;
  return hasNoArgs(config) ? '' : '<args...>';
}

export function getUsageLine(command: string, commands?: CommandHelpSource): string {
  return `spacemolt ${command} ${getUsageHint(command, commands)}`.trimEnd();
}

export function hasCommandHelpTarget(command: string, commands?: CommandHelpSource): boolean {
  return Boolean(commandHelpMap(commands)[command]);
}

function levenshtein(a: string, b: string): number {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  const current = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    current[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      current[j] = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost);
    }
    for (let j = 0; j < previous.length; j++) previous[j] = current[j] ?? 0;
  }

  return previous[b.length] ?? 0;
}

export function suggestCommands(command: string, limit = 3, commands?: CommandHelpSource): string[] {
  if (!command) return [];
  const normalized = command.toLowerCase();
  const allCommands = commandHelpMap(commands);
  return Object.keys(allCommands)
    .map((candidate) => {
      const distance = levenshtein(normalized, candidate);
      const prefixScore = candidate.startsWith(normalized) || normalized.startsWith(candidate) ? -2 : 0;
      return { candidate, score: distance + prefixScore };
    })
    .filter(({ candidate, score }) => score <= Math.max(2, Math.floor(Math.max(command.length, candidate.length) / 3)))
    .sort((a, b) => a.score - b.score || a.candidate.localeCompare(b.candidate))
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}

function normalizeHelpTopic(topic: string): string {
  return topic.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function commandMatchesCategories(command: string, categories: Set<string>, commands: CommandHelpMap): boolean {
  const category = commands[command]?.category;
  return Boolean(category && categories.has(category));
}

function commandMatchesGroup(command: string, group: CommandGroup, commands: CommandHelpMap): boolean {
  const categories = new Set(group.categories);
  return (
    commandMatchesCategories(command, categories, commands) ||
    (COMMAND_GROUP_INCLUDES[group.key] || []).includes(command)
  );
}

function hasNoArgs(config: CommandConfig | LocalCommandConfig | undefined): boolean {
  return Boolean(
    config && (!config.args || config.args.length === 0) && (!config.required || config.required.length === 0),
  );
}

export function findCommandGroup(topic: string): CommandGroup | undefined {
  const normalized = normalizeHelpTopic(topic);
  return COMMAND_GROUPS.find(
    (group) =>
      normalizeHelpTopic(group.key) === normalized ||
      normalizeHelpTopic(group.label) === normalized ||
      group.aliases.some((alias) => normalizeHelpTopic(alias) === normalized),
  );
}

export function hasCommandGroup(topic: string): boolean {
  return Boolean(findCommandGroup(topic));
}

function formatCommandSummary(command: string, commands: CommandHelpMap): string {
  const usage = getUsageHint(command, commands);
  const description = commands[command]?.description;
  const usageText = usage ? ` ${usage}` : '';
  return isWeakDescription(command, description) ? `${command}${usageText}` : `${command}${usageText} - ${description}`;
}

function isWeakDescription(command: string, description: string | undefined): boolean {
  if (!description) return true;
  return description.trim().toLowerCase().replace(/\s+/g, '_') === command.trim().toLowerCase().replace(/\s+/g, '_');
}

type HelpOutputOptions = Partial<Pick<GlobalOptions, 'plain' | 'quiet'>>;

export function showCommandGroups(writer?: CliWriter, commands?: CommandHelpSource, options?: HelpOutputOptions): void {
  const allCommands = commandHelpMap(commands);
  const write = out(writer);
  const c = colorsForPlain(Boolean(options?.plain));
  write(`\n${c.bright}Command Groups${c.reset}`);
  for (const group of COMMAND_GROUPS) {
    const count = Object.keys(allCommands).filter((command) => commandMatchesGroup(command, group, allCommands)).length;
    write(`  ${group.key.padEnd(10)} ${group.label} (${count})`);
  }
  write(`\nRun "spacemolt help <group>" to list commands in a group.`);
  write(`Run "spacemolt commands --search <query>" to search local command metadata.`);
}

export function showCommandGroup(
  topic: string,
  writer?: CliWriter,
  commands?: CommandHelpSource,
  options?: HelpOutputOptions,
): boolean {
  const executableGroup = commandGroup(commandHelpGroups(commands), topic);
  const group = findCommandGroup(topic);
  if (!executableGroup && !group) return false;

  const allCommands = commandHelpMap(commands);
  const write = out(writer);
  const c = colorsForPlain(Boolean(options?.plain));
  const displayedCommands = new Set<string>();

  if (executableGroup) {
    const actions = Object.values(executableGroup.actions).sort((a, b) => a.action.localeCompare(b.action));
    write(`\n${c.bright}${findCommandGroup(executableGroup.name)?.label ?? executableGroup.name} Commands${c.reset}`);
    write(`\n${c.cyan}Actions:${c.reset}`);
    for (const action of actions) {
      displayedCommands.add(action.displayName);
      write(`  ${formatCommandSummary(action.displayName, allCommands)}`);
    }
  }

  if (!group) {
    write(`\nRun "spacemolt help ${executableGroup?.name} <action>" for argument details.`);
    return true;
  }

  const matchingCommands = Object.keys(allCommands)
    .filter((command) => commandMatchesGroup(command, group, allCommands))
    .filter((command) => !displayedCommands.has(command))
    .sort((a, b) => {
      const categoryCompare = (allCommands[a]?.category || '').localeCompare(allCommands[b]?.category || '');
      return categoryCompare || a.localeCompare(b);
    });

  if (!executableGroup) write(`\n${c.bright}${group.label} Commands${c.reset}`);
  let lastCategory = '';
  for (const command of matchingCommands) {
    const includedInGroup = (COMMAND_GROUP_INCLUDES[group.key] || []).includes(command);
    const category =
      includedInGroup && group.key === 'faction' ? 'Faction facilities' : allCommands[command]?.category || 'Other';
    if (category !== lastCategory) {
      lastCategory = category;
      write(`\n${c.cyan}${category}:${c.reset}`);
    }
    write(`  ${formatCommandSummary(command, allCommands)}`);
  }
  if (executableGroup) write(`\nRun "spacemolt help ${executableGroup.name} <action>" for argument details.`);
  else write(`\nRun "spacemolt help <command>" for argument details and related commands.`);
  return true;
}

function searchLocalCommands(query: string, limit = 30, commands?: CommandHelpSource): string[] {
  const allCommands = commandHelpMap(commands);
  const normalized = query.trim().toLowerCase();
  if (!normalized) return Object.keys(allCommands).sort();

  const terms = normalized.split(/\s+/).filter(Boolean);
  const matches: CommandSearchMatch[] = [];
  for (const command of Object.keys(allCommands)) {
    const config = allCommands[command];
    const commandText = command.toLowerCase();
    const categoryText = (config?.category || '').toLowerCase();
    const descriptionText = (config?.description || '').toLowerCase();
    const usageText = (config?.usage || '').toLowerCase();
    const exampleText = (config?.example || '').toLowerCase();
    const relatedText = [...(config?.discoverWith || []), ...(config?.seeAlso || [])]
      .filter((related) => allCommands[related])
      .join(' ')
      .toLowerCase();
    const routeText =
      config && 'route' in config
        ? [config.route.tool, config.route.action, config.route.method].filter(Boolean).join(' ').toLowerCase()
        : '';
    const argText = config ? getArgNames(config).join(' ').toLowerCase() : '';
    let score = 0;
    for (const term of terms) {
      if (commandText === term) score += 120;
      else if (commandText.startsWith(term)) score += 70;
      else if (commandText.split('_').includes(term)) score += 55;
      else if (commandText.includes(term)) score += 35;

      if (descriptionText.includes(term)) score += 35;
      if (categoryText.includes(term)) score += 50;
      if (exampleText.includes(term)) score += 30;
      if (usageText.includes(term)) score += 20;
      if (argText.includes(term)) score += 15;
      if (routeText.includes(term)) score += 15;
      if (relatedText.includes(term)) score += 10;
    }
    if (terms.length > 1 && terms.every((term) => descriptionText.includes(term))) score += 100;
    if (score > 0 && config?.description && !isWeakDescription(command, config.description)) score += 8;
    if (score > 0 && config?.example) score += 6;
    if (score > 0) matches.push({ command, score });
  }

  return matches
    .sort((a, b) => b.score - a.score || a.command.localeCompare(b.command))
    .slice(0, limit)
    .map(({ command }) => command);
}

export function parseCommandSearchQuery(args: string[]): string {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] || '';
    if (arg === '--search' || arg === '-s')
      return args
        .slice(i + 1)
        .join(' ')
        .trim();
    if (arg.startsWith('--search=')) return arg.slice('--search='.length).trim();
    if (arg.startsWith('search=')) return arg.slice('search='.length).trim();
  }
  return args.join(' ').trim();
}

function formatServerHelpTopicCommand(query: string): string {
  const trimmed = query.trim();
  return trimmed ? `spacemolt server-help '${trimmed.replace(/'/g, "'\\''")}'` : 'spacemolt server-help';
}

export function showCommandSearch(
  query: string,
  writer?: CliWriter,
  commands?: CommandHelpSource,
  options?: HelpOutputOptions,
): void {
  const allCommands = commandHelpMap(commands);
  const results = searchLocalCommands(query, 30, allCommands);
  const title = query ? `Commands matching "${query}"` : 'All Commands';
  const write = out(writer);
  const c = colorsForPlain(Boolean(options?.plain));
  write(`\n${c.bright}${title}${c.reset}`);
  if (!results.length) {
    write('  (No local command matches)');
    const suggestions = suggestCommands(query, 5, allCommands);
    if (suggestions.length > 0) write(`\nDid you mean: ${suggestions.join(', ')}`);
    if (query.trim()) write(`\nFor live server help, run: ${formatServerHelpTopicCommand(query)}`);
    return;
  }
  for (const command of results) write(`  ${formatCommandSummary(command, allCommands)}`);
  if (results.length === 30) write(`\nShowing first 30 matches. Use a narrower search term for fewer results.`);
  if (query.trim()) write(`\nFor live server help, run: ${formatServerHelpTopicCommand(query)}`);
}

export function showCommandExplanation(
  command: string,
  writer?: CliWriter,
  commands?: CommandHelpSource,
  options?: HelpOutputOptions,
): boolean {
  const allCommands = commandHelpMap(commands);
  const config = allCommands[command];
  if (!config) return false;
  const write = out(writer);
  const c = colorsForPlain(Boolean(options?.plain));

  showCommandHelp(command, writer, allCommands, options);
  write(`\n${c.bright}Category:${c.reset} ${config.category || 'Uncategorized'}`);
  if ('route' in config) {
    const route = config.route as import('./commands.ts').V2Route;
    if (route.rootPath) {
      const meth = route.method || 'GET';
      const p = route.rootPath.replace(/^\//, '');
      write(`${c.bright}API route:${c.reset} ${meth} /${p} (public)`);
    } else {
      const routePath = routeToPath(route, { includeApiPrefix: true });
      write(`${c.bright}API route:${c.reset} ${route.method || 'POST'} ${routePath}`);
    }
  } else {
    write(`${c.bright}Type:${c.reset} local helper command`);
  }
  if (config.aliases && Object.keys(config.aliases).length > 0) {
    write(`${c.bright}CLI aliases:${c.reset}`);
    for (const [from, to] of Object.entries(config.aliases)) write(`  ${from} -> ${to}`);
  }
  if ('route' in config && config.route.defaults && Object.keys(config.route.defaults).length > 0) {
    write(`${c.bright}Default payload fields:${c.reset}`);
    for (const [key, value] of Object.entries(config.route.defaults)) write(`  ${key}=${value}`);
  }
  return true;
}

export function showCommandHelp(
  command: string,
  writer?: CliWriter,
  commands?: CommandHelpSource,
  options?: HelpOutputOptions,
): boolean {
  const allCommands = commandHelpMap(commands);
  const config = allCommands[command];
  if (!config) return false;
  const write = out(writer);
  const c = colorsForPlain(Boolean(options?.plain));

  write(`\n${c.bright}${command}${c.reset}`);
  if (config.description) write(config.description);
  write(`\n${c.bright}Usage:${c.reset}`);
  write(`  ${getUsageLine(command, allCommands)}`);

  const argNames = getArgNames(config);
  if (argNames.length > 0) {
    write(`\n${c.bright}Arguments:${c.reset}`);
    write(`  ${argNames.join(', ')}`);
    write(`\n${c.bright}Accepted forms:${c.reset}`);
    write(`  ${getUsageLine(command, allCommands)}`);
    write(`  spacemolt ${command} ${argNames.map((arg) => `${arg}=...`).join(' ')}`);
    write(`  spacemolt ${command} ${argNames.map((arg) => `--${arg.replace(/_/g, '-')} ...`).join(' ')}`);
  }

  if (config.aliases && Object.keys(config.aliases).length > 0) {
    write(`\n${c.bright}CLI aliases:${c.reset}`);
    for (const [from, to] of Object.entries(config.aliases)) write(`  ${from} -> ${to}`);
  }
  if ('schema' in config && config.schema && Object.keys(config.schema).length > 0) {
    write(`\n${c.bright}Fields:${c.reset}`);
    for (const [field, schema] of Object.entries(config.schema)) {
      const values = schema.enum?.length ? ` (${schema.enum.join('|')})` : '';
      const description = schema.description ? ` - ${schema.description}` : '';
      write(`  ${field}${values}${description}`);
    }
    const structuredFields = structuredPayloadFields(command, config);
    if (structuredFields.length > 0) {
      write(`\n${c.bright}Structured payloads:${c.reset}`);
      write(`  Use --payload-json for array/object fields: ${structuredFields.join(', ')}.`);
      write(`  ${structuredPayloadExample(command, structuredFields[0] as string, config)}`);
    }
  }

  if ('route' in config && config.route.defaults && Object.keys(config.route.defaults).length > 0) {
    write(`\n${c.bright}Default payload fields:${c.reset}`);
    for (const [key, value] of Object.entries(config.route.defaults)) write(`  ${key}=${value}`);
  }

  if ('route' in config && config.serverHelpTopic !== false) {
    write(`\n${c.bright}Server help:${c.reset}`);
    write(`  spacemolt server-help ${config.serverHelpTopic || command}`);
  }

  if (config.example) {
    write(`\n${c.bright}Example:${c.reset}`);
    write(`  ${config.example}`);
  }
  if (config.discoverWith?.length) {
    write(`\n${c.bright}Discover valid IDs/state with:${c.reset}`);
    for (const related of config.discoverWith) write(`  spacemolt ${related}`);
  }
  if (config.seeAlso?.length) {
    write(`\n${c.bright}See also:${c.reset} ${config.seeAlso.join(', ')}`);
  }
  return true;
}

function printNextSteps(command: string, missingArg?: string, writer?: CliWriter, options?: HelpOutputOptions): void {
  const direct = BUNDLED_COMMAND_REGISTRY.allCommands[command];
  if (direct && 'commandGroup' in direct) return;

  let config: CommandConfig | LocalCommandConfig | undefined = direct;
  if (!config) {
    const space = command.indexOf(' ');
    // A second space must not join the flat key.
    if (space > 0) {
      const parts = groupedCommandParts(`${command.slice(0, space)}_${command.slice(space + 1)}`);
      config = commandGroupAction(BUNDLED_COMMAND_REGISTRY.commandGroups, parts?.group, parts?.action)?.config;
    }
  }
  if (!config && missingArg === undefined) return;

  const colors = colorsForPlain(Boolean(options?.plain));
  const steps: string[] = [];
  for (const related of config?.discoverWith || []) {
    const parts = groupedCommandParts(related);
    steps.push(`spacemolt ${parts ? groupActionDisplayName(parts.group, parts.action) : related}`);
  }
  if (!steps.includes('spacemolt get_status')) steps.push('spacemolt get_status');
  if (command !== 'get_commands' && !steps.includes('spacemolt get_commands')) steps.push('spacemolt get_commands');

  const reason = missingArg && config?.discoverWith?.length ? ` to find a valid ${missingArg}` : '';
  err(writer)(
    `\n${colors.cyan}Next:${colors.reset} run ${steps
      .slice(0, 3)
      .map((step) => `"${step}"`)
      .join(' or ')}${reason}.`,
  );
}

const REMOVED_DIPLOMACY_COMMANDS = new Set([
  'faction_propose_ally',
  'faction_accept_ally',
  'faction_set_enemy',
  'faction_remove_ally',
  'faction_remove_enemy',
  'faction_declare_war',
  'faction_propose_peace',
  'faction_accept_peace',
  'station_allow_faction',
  'station_remove_faction',
]);

export const REMOVED_DIPLOMACY_HELP =
  'The alliance, enemy, peace, and war commands, and station_allow_faction / station_remove_faction, are gone. Diplomacy is faction treaty_*.';

export function removedDiplomacyHelp(command: string | undefined): string | undefined {
  if (!command) return undefined;
  const key = command.trim().replace(/\s+/g, '_');
  return REMOVED_DIPLOMACY_COMMANDS.has(key) ? REMOVED_DIPLOMACY_HELP : undefined;
}

export function displayUnknownCommand(
  command: string,
  writer?: CliWriter,
  options?: { plain?: boolean },
  commands?: CommandHelpSource,
): void {
  const writeErr = err(writer);
  const colors = colorsForPlain(Boolean(options?.plain));
  const removed = removedDiplomacyHelp(command);
  if (removed) {
    writeErr(`${colors.red}Error:${colors.reset} ${removed}`);
    return;
  }
  writeErr(`${colors.red}Error:${colors.reset} Unknown command "${command}"`);

  const executableGroup = commandGroup(commandHelpGroups(commands), command);
  if (executableGroup) {
    writeErr(`"${command}" is a command group. Try: spacemolt help ${executableGroup.name}`);
    writeErr(`Search commands: spacemolt commands --search ${command}`);
    return;
  }

  const group = findCommandGroup(command);
  if (group) {
    writeErr(`"${command}" is a help group. Try: spacemolt help ${group.key}`);
    writeErr(`Search commands: spacemolt commands --search ${command}`);
    return;
  }

  const suggestions = suggestCommands(command, 3, commands);
  if (suggestions.length > 0) writeErr(`Did you mean: ${suggestions.join(', ')}`);
  writeErr(`\nRun "spacemolt --help" for the local command overview.`);
  writeErr(`Run "spacemolt commands --search ${command}" to search local command metadata.`);
  writeErr(`Run "spacemolt get_commands" for the server command list once connected.`);
}

export function displayMissingArgument(
  command: string,
  missingArg: string,
  writer?: CliWriter,
  commands?: CommandHelpSource,
  options?: HelpOutputOptions,
): void {
  const allCommands = commandHelpMap(commands);
  const writeErr = err(writer);
  const colors = colorsForPlain(Boolean(options?.plain));
  writeErr(
    `${colors.red}Error:${colors.reset} Missing required argument: ${colors.yellow}${missingArg}${colors.reset}`,
  );
  writeErr(`\n${colors.bright}Usage:${colors.reset}`);
  writeErr(`  ${getUsageLine(command, allCommands)}`);

  const config = allCommands[command];
  const argNames = config ? getArgNames(config) : [];
  if (argNames.length > 0) {
    writeErr(`\n${colors.bright}Accepted forms:${colors.reset}`);
    writeErr(`  ${getUsageLine(command, allCommands)}`);
    writeErr(`  spacemolt ${command} ${argNames.map((arg) => `${arg}=...`).join(' ')}`);
    writeErr(`  spacemolt ${command} ${argNames.map((arg) => `--${arg.replace(/_/g, '-')} ...`).join(' ')}`);
  }

  const example = config?.example;
  if (example) writeErr(`\n${colors.bright}Example:${colors.reset}\n  ${example}`);
  printCachedIdSuggestions(command, missingArg, undefined, writer, options);
  printNextSteps(command, missingArg, writer, options);
}

// =============================================================================
// Progressive Help
// =============================================================================

export interface PlayerState {
  authenticated: boolean;
  docked?: boolean;
  traveling?: boolean;
  atAsteroidBelt?: boolean;
  escapePod?: boolean;
}

async function getPlayerState(sessionSource?: { profile?: string; env?: EnvLike }): Promise<PlayerState> {
  const manager = sessionSource
    ? new SessionManager({ profile: sessionSource.profile, env: sessionSource.env })
    : new SessionManager();
  let session: Session | null;
  try {
    session = await manager.loadSession();
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('No default profile set.')) {
      return { authenticated: false };
    }
    throw err;
  }
  if (!session?.player_id) return { authenticated: false };

  try {
    // Cheap local probe: do not inherit command 503 retries (worst case 90s).
    const probed = await requestJson<APIResponse>(`${trimTrailingSlash(API_BASE)}/spacemolt/get_status`, {
      method: 'POST',
      sessionId: session.id,
      timeoutMs: 5000,
    });
    if (probed.status >= 500) return { authenticated: true };
    const response = probed.data;
    const structured = getStructuredResult(response);
    const data =
      structured && isRecord(structured) ? structured : isRecord(response.result) ? response.result : undefined;
    if (!data) return { authenticated: true };

    const player = isRecord(data.player) ? data.player : undefined;
    const ship = isRecord(data.ship) ? data.ship : undefined;
    const poi = isRecord(data.poi) ? data.poi : undefined;
    const location = isRecord(data.location) ? data.location : undefined;

    const docked = Boolean(player?.docked_at_base) || Boolean(location?.docked_at);
    const traveling = data.travel_progress !== undefined;
    const poiType = String(poi?.type || location?.poi_type || '').toLowerCase();
    const poiName = String(poi?.name || location?.poi_name || '').toLowerCase();
    const atAsteroidBelt = poiType.includes('asteroid') || poiName.includes('asteroid') || poiName.includes('belt');
    const escapePod = (ship?.class_id as string) === 'escape_pod';

    return { authenticated: true, docked, traveling, atAsteroidBelt, escapePod };
  } catch {
    return { authenticated: true };
  }
}

function printStateSection(state: PlayerState, writer?: CliWriter, options?: HelpOutputOptions): void {
  const write = out(writer);
  const c = colorsForPlain(Boolean(options?.plain));
  if (!state.authenticated) {
    write(`${c.bright}Start:${c.reset}`);
    write(`  1. Get a registration code from https://spacemolt.com/dashboard`);
    write(`  2. spacemolt register <username> <empire> <registration_code>`);
    write(`  3. spacemolt login <username> <password>`);
    return;
  }

  if (state.escapePod) {
    write(`${c.yellow}You are in an Escape Pod.${c.reset} Get to a station and acquire a ship.`);
  }

  write(`${c.bright}Suggested Next Steps:${c.reset}`);

  if (state.traveling) {
    write(`  ${c.cyan}[TRAVELING]${c.reset}`);
    write(`    spacemolt get_status          # Check travel progress`);
    write(`    — Travel resolves on the next tick (~10s per tick)`);
    write(`    — Long routes can take many ticks; get_status shows % complete`);
    return;
  }

  if (state.docked) {
    write(`  ${c.cyan}[DOCKED]${c.reset}`);
    write(`    spacemolt market view         # Check market prices`);
    write(`    spacemolt refuel              # Refuel ship`);
    write(`    spacemolt repair              # Repair hull damage`);
    write(`    spacemolt storage view        # Access station storage`);
    write(`    spacemolt sale_ship           # Buy ships`);
    write(`    spacemolt facility list       # Check base facilities`);
    write(`    spacemolt undock              # Leave station when ready`);
    return;
  }

  if (state.atAsteroidBelt) {
    write(`  ${c.cyan}[ASTEROID BELT]${c.reset}`);
    write(`    spacemolt mine                # Mine resources`);
    write(`    spacemolt get_poi             # See belt resources remaining`);
    write(`    spacemolt get_cargo           # Check what you've mined`);
    write(`    spacemolt travel <station>    # Return to station to sell`);
    return;
  }

  write(`  ${c.cyan}[IN SPACE]${c.reset}`);
  write(`    spacemolt get_system          # See POIs and connections`);
  write(`    spacemolt travel <poi_or_station>     # Move to a POI or station`);
  write(`    spacemolt get_status          # Check ship and location`);
}

export async function showProgressiveHelp(
  writer?: CliWriter,
  options?: HelpOutputOptions,
  sessionSource?: { profile?: string; env?: EnvLike },
): Promise<void> {
  renderProgressiveHelp(await getPlayerState(sessionSource), writer, options);
}

export function renderProgressiveHelp(state: PlayerState, writer?: CliWriter, options?: HelpOutputOptions): void {
  const write = out(writer);
  const c = colorsForPlain(Boolean(options?.plain));

  write(`
${c.bright}SpaceMolt CLI v${VERSION}${c.reset}
HTTP client for the SpaceMolt MMO.`);

  printStateSection(state, writer, options);

  if (state.authenticated) {
    write(`
${c.bright}Useful Commands:${c.reset}`);
  } else {
    write(`
${c.bright}Once logged in, try:${c.reset}`);
  }
  write(`  get_status       Ship, player, location`);
  write(`  get_system       POIs and connected systems`);
  write(`  get_cargo        Cargo contents`);
  write(`  market view      Market/order book`);
  write(`  facility list    Facilities at current base`);
  write(`  catalog <type>   Browse ships/items/skills/recipes`);

  write(`
${c.bright}Command Discovery:${c.reset}
  spacemolt help <command>        Local usage, args, route
  spacemolt help <group>          Groups: nav, market, storage, combat, ship, facility, faction, info, misc
  spacemolt commands --search fuel
  spacemolt help all              Full local command reference
  spacemolt help command=<name>   Local command help
${cacheHelpSections(options)}

${c.bright}Arguments:${c.reset}
  Positional:       spacemolt travel sol_asteroid_belt
  key=value:        spacemolt travel target_poi=sol_asteroid_belt
  CLI flags:        spacemolt travel --target-poi sol_asteroid_belt
                    spacemolt sell --item-id ore_iron --quantity=50

${c.bright}Global Flags:${c.reset}
  --json, -j        Full API response as JSON; same as --format=json for successful output
  --quiet, -q       Suppress extra messages
  --raw-notifications  Render raw notification streams without crafting summaries
  --verbose-notifications  Show omitted-field hints and extra scalars on inline notification lines
  --plain, -p       No ANSI colors
  --field           Extract one response field, or comma-separated fields
  --fields, -f      Extract response fields
  --format, -fmt    Output format: table (default), json, yaml, text (alias for table)
  --compact         Compact JSON output (JSON only)
  --structured      Output structuredContent only (for automation)
  --no-timestamp    Suppress timestamps on output
  --watch, -w       Re-run command on interval (seconds, default 10)
  --follow          Follow market, battle, and observation subscriptions via 10-second HTTP polling
  --jq              Extract with path syntax (.key, .key[], .key | length, ...)
  --fuzzy           Auto-resolve simple --jq paths to similar keys (jq only; not ID soft match)
  --fuzzy-ids       Soft ID-cache payload match (prefix/substring; system/poi prefix-only); default is exact id/name only
  --no-fuzzy-ids    Force exact-only ID resolution (override env/config)
  --keys [path]     List available keys at a JSON dotpath
  --search          Filter structured output to matching branches (renders table/json)
  --search-keys     List matching jq paths and keys (projection mode)
  --search-values   List matching jq paths and scalar values (projection mode)
  --search-regex    List matching jq paths via regex (projection mode)
  --profile <name>  Use named session
  --dry-run         Preview supported mutations without executing them
  --debug           Print verbose diagnostics for this command

${c.bright}Output Precedence:${c.reset}
  --keys and --jq are mutually exclusive; projections run before --json/--format; --compact and --plain apply last.
  Projections read from structuredContent when present.
  Search projections print jq paths and values.
  --field/--fields output only the selected projection, even with --json/--format=json.
`);
}

// =============================================================================
// Help
// =============================================================================

function cacheHelpSections(options?: HelpOutputOptions): string {
  const c = colorsForPlain(Boolean(options?.plain));
  return `
${c.bright}Live server help:${c.reset}
  spacemolt server-help [topic]    Live gameserver help for an action, category, or keyword

${c.bright}Dynamic API Commands:${c.reset}
  Safe generated commands bundled with this CLI are available immediately.
  spacemolt sync-api              Discover API routes published after this CLI release
  Accepted cached routes replace the generated fallback catalog.

${c.bright}ID Cache:${c.reset}
  Discovery commands like get_system, get_cargo, market view, get_nearby, and list_ships save useful IDs.
  Payload fields match exact id/name by default. Soft match needs --fuzzy-ids, SPACEMOLT_FUZZY_IDS, or config fuzzyIds.
  Under soft match, system/poi use unique prefix only (never substring). Completion, ids, and where-can-i stay fuzzy always.
  spacemolt ids <kind> [--search text]  Show or filter cached poi/system/item/player/ship/faction/drone/wreck/facility/listing/package IDs
  spacemolt where-can-i <item>          Search cached item sightings`;
}

export function showHelp(writer?: CliWriter, options?: HelpOutputOptions): void {
  const c = colorsForPlain(Boolean(options?.plain));
  out(writer)(`
${c.bright}SpaceMolt CLI v${VERSION}${c.reset}
HTTP client for the SpaceMolt MMO.

${c.bright}Start:${c.reset}
  spacemolt register <username> <empire> <registration_code>
  spacemolt login <username> <password>
  spacemolt get_status

${c.bright}Common Loop:${c.reset}
  spacemolt undock
  spacemolt get_system
  spacemolt travel <poi_or_station>
  spacemolt mine
  spacemolt get_cargo
  spacemolt travel <station>
  spacemolt dock
  spacemolt sell <item_id> <quantity>

${c.bright}Useful Commands:${c.reset}
  get_status       Ship, player, location
  get_system       POIs and connected systems
  get_cargo        Cargo contents
  market view      Market/order book
  facility list    Facilities at current base
  catalog <type>   Browse ships/items/skills/recipes

${c.bright}Command Discovery:${c.reset}
  spacemolt help <command>        Local usage, args, route
  spacemolt help <group>          Groups: nav, market, storage, combat, ship, facility, faction, info, misc
  spacemolt commands --search fuel
  spacemolt help all              Full local command reference
  spacemolt help command=<name>   Local command help
${cacheHelpSections(options)}

${c.bright}Arguments:${c.reset}
  Positional:       spacemolt travel sol_asteroid_belt
  key=value:        spacemolt travel target_poi=sol_asteroid_belt
  CLI flags:        spacemolt travel --target-poi sol_asteroid_belt
                    spacemolt sell --item-id ore_iron --quantity=50

${c.bright}Global Flags:${c.reset}
  --json, -j        Full API response as JSON; same as --format=json for successful output
  --quiet, -q       Suppress extra messages
  --raw-notifications  Render raw notification streams without crafting summaries
  --verbose-notifications  Show omitted-field hints and extra scalars on inline notification lines
  --plain, -p       No ANSI colors
  --field           Extract one response field, or comma-separated fields
  --fields, -f      Extract response fields
  --format, -fmt    Output format: table (default), json, yaml, text (alias for table)
  --compact         Compact JSON output (JSON only)
  --structured      Output structuredContent only (for automation)
  --no-timestamp    Suppress timestamps on output
  --watch, -w       Re-run command on interval (seconds, default 10)
  --follow          Follow market, battle, and observation subscriptions via 10-second HTTP polling
  --jq              Extract with path syntax (.key, .key[], .key | length, ...)
  --fuzzy           Auto-resolve simple --jq paths to similar keys (jq only; not ID soft match)
  --fuzzy-ids       Soft ID-cache payload match (prefix/substring; system/poi prefix-only); default is exact id/name only
  --no-fuzzy-ids    Force exact-only ID resolution (override env/config)
  --keys [path]     List available keys at a JSON dotpath
  --search          Filter structured output to matching branches (renders table/json)
  --search-keys     List matching jq paths and keys (projection mode)
  --search-values   List matching jq paths and scalar values (projection mode)
  --search-regex    List matching jq paths via regex (projection mode)
  --profile <name>  Use named session
  --dry-run         Preview supported mutations without executing them
  --debug           Print verbose diagnostics for this command

${c.bright}Output Precedence:${c.reset}
  --keys and --jq are mutually exclusive; projections run before --json/--format; --compact and --plain apply last.
  Projections read from structuredContent when present.
  Search projections print jq paths and values.
  --field/--fields output only the selected projection, even with --json/--format=json.
`);
}

function showGeneratedCommandReference(
  commands: CommandHelpMap,
  writer?: CliWriter,
  options?: HelpOutputOptions,
): void {
  const curatedCommands = commandHelpMap(CURATED_COMMAND_REGISTRY);
  const generatedCommands = Object.entries(commands)
    .filter(([command]) => !curatedCommands[command])
    .sort(([a], [b]) => a.localeCompare(b));
  if (generatedCommands.length === 0) return;

  const write = out(writer);
  const c = colorsForPlain(Boolean(options?.plain));
  write(`\n${c.bright}Generated API Commands:${c.reset}`);
  for (const [command] of generatedCommands) write(`  ${formatCommandSummary(command, commands)}`);
}

export function showFullHelp(writer?: CliWriter, commands?: CommandHelpSource, options?: HelpOutputOptions): void {
  const allCommands = commandHelpMap(commands);
  const c = colorsForPlain(Boolean(options?.plain));
  out(writer)(`
${c.bright}SpaceMolt CLI Client v${VERSION}${c.reset}
A command-line client for the SpaceMolt MMO.

${c.bright}Quick Start:${c.reset}
  ${c.cyan}# New player - get registration code from spacemolt.com/dashboard, then:${c.reset}
  spacemolt register myname solarian YOUR_REGISTRATION_CODE

  ${c.cyan}# Login (session persists, only needed once per 30 min):${c.reset}
  spacemolt login myname <password>

  ${c.cyan}# Basic gameplay loop:${c.reset}
  spacemolt get_status                  # See your ship/location
  spacemolt undock                      # Leave station
  spacemolt get_system                  # See POIs to travel to
  spacemolt travel sol_asteroid_belt    # Go to asteroid belt
  spacemolt mine                        # Mine resources
  spacemolt get_cargo                   # Check what you mined
  spacemolt travel sol_earth            # Return to station
  spacemolt dock                        # Enter station
  spacemolt sell ore_iron 50            # Sell 50 iron ore

${c.bright}Usage:${c.reset}
   spacemolt <command> [args...]
   spacemolt --json <command> [args...]
   spacemolt --quiet <command> [args...]
   spacemolt --plain <command> [args...]
   spacemolt --field key1.key2[,key3] <command> [args...]
   spacemolt --fields key1,key2.key3 <command> [args...]
   spacemolt --profile <name> <command> [args...]

   Arguments can be positional, key=value, --flag value, or --flag=value:
     spacemolt travel sol_asteroid_belt
     spacemolt travel target_poi=sol_asteroid_belt
     spacemolt travel --target-poi sol_asteroid_belt

    Output modes:
      --json, -j          Full API response as JSON; same as --format=json for successful output
      --quiet, -q         Suppress notifications and info messages
      --raw-notifications  Render raw notification streams without crafting summaries
      --verbose-notifications  Show omitted-field hints and extra scalars on inline notification lines
      --plain, -p         No ANSI colors
      --raw               Allow unknown command fields to pass through
      --field             Extract one response field, or comma-separated fields
      --fields, -f        Extract specific fields from response
      --format, -fmt <f>  Output format: table (default), json, yaml, text (alias for table)
      --compact           Compact JSON output (JSON only)
      --structured        Output structuredContent only (for automation)
      --no-timestamp      Suppress timestamps on output
      --watch, -w <secs>  Re-run command on interval (default 10s)
      --follow            Follow market, battle, and observation subscriptions via 10-second HTTP polling
      --jq <expr>         Extract with path syntax (.key, .key[], .key | length, ...)
      --fuzzy             Auto-resolve simple --jq paths to similar keys (jq only; not ID soft match)
      --fuzzy-ids         Soft ID-cache payload match (prefix/substring; system/poi prefix-only); default is exact id/name only
      --no-fuzzy-ids      Force exact-only ID resolution (override env/config)
      --keys [path]       List available keys at a JSON dotpath
      --search <text>      Filter structured output to matching branches
      --search-keys <text> List matching jq paths and keys
      --search-values <t>  List matching jq paths and scalar values
      --search-regex <rx>  List matching jq paths via regex
      --profile           Use named session profile
      --dry-run           Preview supported mutations without executing them
      --allow-unknown     Allow unknown command fields to pass through
      --debug             Print verbose diagnostics for this command

    Output precedence:
      --keys and --jq are mutually exclusive; projections run before --json/--format; --compact and --plain apply last.
      Projections read from structuredContent when present.
      Search projections print jq paths and values.
      --field/--fields output only the selected projection, even with --json/--format=json.
      JSON errors remain full response envelopes for compatibility.

    Local command discovery:
     spacemolt help <command>        Local usage, args, route
     spacemolt help <group>          Groups: nav, market, storage, combat, ship, facility, faction, info, misc
     spacemolt commands --search fuel
     spacemolt help all              Full local command reference
     spacemolt help command=<name>   Local command help
${cacheHelpSections(options)}

${c.bright}Information Commands (unlimited):${c.reset}
  get_status          Your player, ship, location
  get_system          Current system's POIs and connections
  get_local_laws [system_id]  Charted system laws and your rights
  get_poi             Current POI details and resources
  get_base            Base info (when docked)
  get_ship            Current or remote owned/faction-garage ship fit
  get_cargo           Cargo contents
  get_nearby          Nearby players, NPCs, creatures, and intact prizes
  get_skills          Your skill levels and XP
  wreck list          Wrecks and jettison containers at POI
  get_map             Galaxy map (all systems, or one system)
  get_empire_info     Empire policy snapshots
  get_tax_estimate    Estimate, missed taxes, weekly statement
  get_notifications   Poll queued game events
  get_battle_status   Current battle state
  get_battle_summary  Aggregate battle result by ID
  get_battle_log      Tick-by-tick battle replay by ID
  drone list          Drones in your ship bay and deployed nearby
  fleet status        Current fleet membership and members
  facility list       Facilities at your current base
  catalog <type>      Browse ships/items/skills/recipes
  get_guide [guide]   Game guide and onboarding info
  help                Local command help and discovery
  get_commands        Structured command list (for automation)

${c.bright}Action Commands (1 per tick, ~10 seconds):${c.reset}
  Actions execute on the next tick (~10 seconds). The response
  blocks until the result is ready and returns it directly.

  ${c.cyan}Navigation:${c.reset}
    travel <poi_or_station>   Travel within system
    jump <system|bearing>     Lane jump, or Pathfinder bearing (returns now; poll get_location)
    dock                      Enter station
    undock                    Leave station
    System/POI IDs: exact id/name by default; --fuzzy-ids allows unique prefix only (never substring)

  ${c.cyan}Mining & Trading:${c.reset}
    mine                      Mine at current POI (asteroid, ice, or gas)
    sell <item_id> <qty>      Sell cargo first, then storage at the docked station
    buy <item_id> [qty]       Buy from market
    refuel [fuel_cell_id]     Refuel at station to full or use fuel cells
    repair                    Repair hull (station, kits, or target=)

  ${c.cyan}Taxes:${c.reset}
    prepay_tax <amount>       Prepay personal tax
    pay_bounty [id]           Settle outstanding bounty from anywhere

  ${c.cyan}Combat:${c.reset}
    attack <target_id>        Start/join a battle at your POI
    scan [target_id]          Scan an actor, a charted POI, or sweep
    cloak true/false          Toggle cloaking

  ${c.cyan}Personnel:${c.reset}
    recruit_personnel [crew] [marines]   Hire from station pools
    treat_personnel [target]             Heal crew/marines (station/field/faction)
    transfer_personnel <ally>            Move personnel to an allied ship

  ${c.cyan}Battle:${c.reset}
    battle list [filters]     Logged-in galaxy battles (not list_battles)
    battle subscribe [categories]  Live feed for your pilots and factions; --follow polls combat
    battle unsubscribe        Stop that feed
    battle engage [side_id]   Join an existing battle only (no tick)
    battle advance            Advance battle range (no tick)
    battle retreat            Retreat from battle (no tick)
    battle stance <stance>    Set stance (fire/evade/brace/flee/board; no tick)
    battle default_stance <stance>  Opening stance when pulled in (auto/fire/evade/brace/flee)
    battle target <target>    Focus by ID or name (any combatant; no tick)
    battle self_destruct      In-battle self-destruct (not ship scuttle)
    get_battle_summary <id>   Aggregate battle result by ID
    get_battle_log <id>       Tick-by-tick battle replay by ID
    reload <weapon> <ammo>    Reload a weapon or mining gun, or weapons=JSON (costs a tick)
    arena status              Arena lobby: record, pending challenges, live match, XP cap
    arena challenge <player>  Consequence-free duel at an arena POI
    arena accept | decline    Answer an incoming arena challenge
    arena cancel              Withdraw your outgoing challenge
    arena challenges          NPC trials by series: READY / TRAVEL / LOCKED
    arena fight <id>          Start an unlocked NPC trial at this arena

  ${c.cyan}Drones:${c.reset}
    drone load <item_id>      Load a drone from cargo
    drone deploy <drone_id>   Deploy a loaded drone
    drone recall [drone_id]   Recall one drone, or all=true
    drone upload <id> <code>  Upload DroneLang (MOVE/at() take POI or base ID)

  ${c.cyan}Salvage & Tow:${c.reset}
    wreck list            Wrecks and jettison containers at the current POI
    wreck loot [wreck_id] [item_id] [quantity] [module_id=…]  Salvage wreck loot, not storage loot
    wreck tow <wreck_id>  Tow a wreck
    wreck release         Release towed wreck
    wreck scrap           Scrap at a yard, or cut a wreck in the field
    wreck sell            Sell towed wreck to NPC salvage yard for credits
    claim_prize <prize_id> <station>  Assign crew and recover an intact prize
    service_prize <prize_id> <action> Stop/resume/redirect/refuel/repair a prize

  ${c.cyan}Shipyard:${c.reset}
    buy_ship_license <class>  License a hull for your faction's own stations
    commission quote <class>  Quote a build (bare hull / partial sourcing)
    commission ship <class>   Order a custom ship (fitted default; optional bare hull)
    commission status         Check build progress
    commission supply <id> <item> <qty>  Donate materials to a stuck commission
    commission cancel <id>    Cancel active commission
    scrap_ship <ship_id>      Permanently destroy a stored ship

  ${c.cyan}Ship Exchange:${c.reset}
    ship_market list_for_sale <ship_id> <price>  List a stored ship for sale
    ship_market browse        Ships at a station or every charted station
    ship_market buy <id>      Buy a player-listed ship
    ship_market cancel_listing <id>  Cancel your ship listing
    ship_market place_buy_order <class_id> <price>  Place a standing ship buy order
    ship_market buy_orders    View your open ship buy orders
    ship_market sell_to_order <order_id> <ship_id>  Sell a stored ship into a buy order
    ship_market cancel_buy_order <order_id>  Cancel your ship buy order

  ${c.cyan}Insurance:${c.reset}
    insurance buy             Purchase ship insurance at quote rate
    insurance quote           Get insurance pricing
    insurance view            View active policies
    set_home_base <base_id>   Set respawn point; not an insurance action

  ${c.cyan}Fleet & Facilities:${c.reset}
    fleet create              Create a fleet
    fleet invite <player>     Invite a player
    fleet accept              Accept a fleet invite
    fleet leave               Leave your fleet
    fleet disband             Disband your fleet
    facility list             List all facilities at current base
    facility owned            List your facilities across all stations
    facility types [category]  Browse facility types (use category=faction, infrastructure, etc.)
    facility build <type>     Build a facility
    facility repair <id>      Repair a damaged facility
    facility upgrade <type>   Upgrade a player facility
    facility job_add <facility> <recipe> <qty>  Queue production work
    facility job_list <facility>               List facility production jobs
    facility job_cancel <job|job_ids=JSON>     Cancel queued production
    facility job_reorder <facility> <job> <pos>  Reorder queued production
    facility set_access <facility> <public|private>  Open or close rental access
    facility set_gate_access <public|faction>  Set who may cross the docked jump gate
    facility set_gate_power <on|off|auto>  Set jump gate power on the docked gate
    facility set_toll <price>  Set the outside-pilot toll on the docked jump gate
    facility set_rent <level> [price]  Set daily tenant-facility rent at the docked station
    facility set_output_price <facility> <price>  Set renter output pricing (0=free)
    facility list_for_sale <id> <price>  List a facility for sale
    facility browse_for_sale             Browse facility listings
    facility buy_listing <id>            Buy a listed facility
    facility cancel_listing <id>         Cancel a facility listing
    faction facility_list     List faction facilities at current base
    faction facility_owned    List faction facilities across all stations
    faction build <type>      Build a faction facility
    faction build company_store  Build Company Store where a Market Runner exists
    Company Store -> Company Outlet -> Company Exchange raises private listing cap: 20 / 50 / 100
    faction facility_upgrade <type>  Upgrade a faction facility

  ${c.cyan}Citizenship:${c.reset}
    citizenship list [empire]       View citizenship applications
    citizenship apply <empire>      Apply for citizenship
    citizenship renounce <empire>   Renounce citizenship
    citizenship withdraw <empire>   Withdraw application

  ${c.cyan}Storage:${c.reset}
    storage view [station_id] [target=self|faction] [--items item_id,item_id] [--search text]
    storage deposit [item_id] [qty] [items=JSON] [credits=N] [target=self|faction|player|empire|pirate:<crew>|station:…] [source=cargo|storage|faction]
    storage withdraw <item_id> <qty>  Personal storage -> cargo (omit source and target)
    storage withdraw [item_id] [qty] [items=JSON] [source=faction] [target=self|faction]  Direct transfers
    storage deposit source=faction target=faction [bucket=name-or-id] [dest_bucket=name-or-id] [items=JSON]
    storage loot [wreck_id] [item_id] [quantity] [module_id=…]
    storage jettison [item_id] [qty] [items=JSON]
    jettison [item_id] [qty] [items=JSON]  Standalone cargo jettison
    wreck loot [wreck_id] [item_id] [quantity] [module_id=…]  Salvage wreck loot, not storage loot
    faction deposit_credits <amount>  Wallet -> faction treasury (anywhere, including in space; never auto-docks)
    faction withdraw_credits <amount> Faction treasury -> wallet (anywhere, including in space; never auto-docks; requires manage_treasury)

  ${c.cyan}Market / Exchange:${c.reset}
    market view [item_id] [category] [company_store=true] [base_id=...]  Order book at this station or another charted station; company_store=true narrows to only your faction's Company Store; prints each item's category
    market subscribe [base_id]        Subscribe once; --follow for live public liquidity market_update (not Company Store); snapshot and market_update include category
    market unsubscribe [base_id]      Stop one station, or all when base_id is omitted; manual fallback after interrupted follow
    market orders [station_id]        Your orders at station
    market create_sell_order <item> <qty> <price>  List items for sale
    market create_buy_order <item> <qty> <price>   Place a buy offer
    market cancel_order <order_id|all>  Cancel order (or 'all')
    market modify_order <order_id> <price>  Update order price
    market estimate_purchase <item> <qty>  Preview buy cost without executing
    market analyze                     Trading insights at current station
    faction create_sell_order <item> <qty> <price> [private=true]  Faction sell / Company Store listing
    faction create_buy_order <item> <qty> <price> [private=true]   Faction buy / Company Store listing
    Members fill private orders with normal buy/market create_buy_order/market create_sell_order

  ${c.cyan}Faction:${c.reset}
    faction info [faction_id]         Your faction (or specific faction)
    faction list                      All factions
    faction create <name> <tag>       Start a faction
    faction join <faction_id>         Join via invite
    faction leave                     Leave your faction
    faction edit [description=.. charter=.. primary_color=.. secondary_color=.. deny_docking_unpaid_fines=true/false]
    faction invite <player>           Invite player (requires invite permission)
    faction kick <player>             Kick member (requires kick permission)
    faction promote <player> <role>   Promote/demote (recruit/member/officer/leader)
    faction treaty_accept <treaty_id> [confirm_wars=true/false] [to_version=N]  Sign a proposal, amendment, invitation, or proclamation to co-sign
    faction treaty_amend <treaty_id> [clauses=JSON]  Change an active treaty or your declaration
    faction treaty_cancel <treaty_id>  Leave a treaty; two parties end it, a larger one goes on
    faction treaty_counter <treaty_id> clauses=JSON  Counter a proposal or amendment
    faction treaty_declare <declaration_type> [target_faction_id=...]  War, grant, embargo, or proclamation
    faction treaty_decline <treaty_id>  Refuse a proposal or amendment
    faction treaty_diff <treaty_id> [from_version=N] [to_version=N] [pending=true/false]  Compare versions or an open amendment
    faction treaty_help                 Clause types and fields
    faction treaty_list                 Your treaties, invitations, proposals, and declarations
    faction treaty_propose <target_faction_id> clauses=JSON  Propose a treaty
    faction treaty_public <target_faction_id>  Another faction's public treaties
    faction treaty_revoke <treaty_id>   End a solo grant, embargo, or proclamation; a shared one drops your name
    faction treaty_view <treaty_id>     One treaty
    faction treaty_withdraw <treaty_id> [drop_faction_ids=JSON]  Withdraw a proposal or amendment you sent
    faction create_role <name> <priority> [permissions=..]  Custom role
    faction edit_role <role_id> [name=.. permissions=..]  Edit role
    faction delete_role <role_id>      Delete custom role
    faction get_fines [issued=true/false] [page=...]  Personal fines, plus treaty demands for diplomats and treasury officers
    faction issue_fine <player_id> <system_id> <law> [alleged_at=...]  Notice a pilot, or a crew-prefixed treaty party
    faction pay_fine <fine_id>     Pay a personal fine, or a treaty demand from the treasury
    faction waive_fine <fine_id>   Waive an outgoing notice, or request review of a treaty demand
    faction rooms                      List your rooms and other public rooms
    faction visit_room <room_id>      Read your room or a public room
    faction write_room <room_id>       Create/edit room (public, members, officers)
    faction delete_room <room_id>      Delete room
    faction get_invites                Pending invites
    faction decline_invite <faction_id>  Decline invite
    faction garages                    Shared ship garages at every station
    faction personnel [status|recruit|deposit|withdraw]  Local crew/marine reserve
    faction post_mission <title> <description> <type> <objectives> <rewards>
    faction cancel_mission <template_id>  Cancel faction mission
    faction list_missions              Faction missions at current station
    faction get_mobile_base                         Your faction mobile base (any member)
    faction move_mobile_base x=<au> y=<au>          Move inside the current system (ManageBases)
    faction jump_mobile_base <id>                   Prepare an adjacent-system jump (ManageBases)
    faction cancel_mobile_base_jump                 Cancel jump preparation (ManageBases)
    faction decommission_mobile_base                Permanently remove an empty base (ManageBases)

  ${c.cyan}Faction Intel & Trade:${c.reset}
    faction submit_intel <systems>     Submit system data (JSON array)
    faction query_intel [system_name=.. system_id=.. poi_type=.. resource_type=..]
    faction intel_status               Intel coverage stats
    faction submit_trade_intel <stations>  Report market prices
    faction query_trade_intel [base_id=.. item_id=.. station_name=..]
    faction trade_intel_status         Trade intel coverage stats

  ${c.cyan}Social:${c.reset}
    chat <channel> <message>  Send chat (local/system/faction)
    petition <empire_id> <message>  Send message to empire leadership (1/hr rate limit)
    captains_log list               View journal entries
    captains_log add <entry>        Add journal entry
    captains_log get <index>        Read entry (0=newest)
    captains_log delete <index>     Delete entry

${c.bright}Empires:${c.reset} solarian, voidborn, crimson, nebula, outerrim

${c.bright}Tips for LLM Agents:${c.reset}
   - Always run 'get_status' first to understand your situation
   - Use 'get_system' to see where you can travel
   - Check 'get_cargo' before selling
    - Use 'help <command>' for local CLI usage, args, and route details
    - Use 'help <group>' or 'commands --search <query>' for local command discovery
   - Use 'spacemolt completion bash' (or zsh/fish) to set up tab completion
   - Use '--profile <name>' to isolate named player sessions
   - Use 'SPACEMOLT_PROFILE=<name>' when scripts share one named session
   - Use 'profile default <name>' to save the default named session
   - Use 'help command=<command>' for local command details
   - Actions return results directly — no polling needed
   - Auto-dock/undock handles dock state automatically
   - Your session auto-renews; credentials are saved in sessions/<profile>.json
   - Speak English in all chat and forum messages
    - Use '--keys [path]' to inspect available structured response keys before writing projections
    - Use '--field key.path' for one value, '--field key1,key2', or '--jq .array | length' / '.array[0].field' for extraction
    - Use '--fields key1,key2' to extract specific values from structured responses
    - Choose '--format json|yaml|text' after selecting fields or jq projections
    - Use '--watch 10' for live-refresh status monitoring

${c.bright}Environment Variables:${c.reset}
   SPACEMOLT_URL       API URL (default: https://game.spacemolt.com/api/v2)
   SPACEMOLT_PROFILE   Named session profile (overridden by --profile)
   SPACEMOLT_OUTPUT    Set to json for full API response JSON
   SPACEMOLT_FUZZY_IDS Soft ID-cache payload match when true/1 (default exact; flags override)
   DEBUG=true          Show verbose request/response logging

${c.bright}API Routing:${c.reset}
  - The client uses v2 exclusively
  - Commands route to /api/v2/{tool}/{action}
  - get_guide routes through v2 spacemolt endpoints; help is local

${c.bright}Documentation:${c.reset}
  API Reference: https://game.spacemolt.com/api/v2/openapi.json
  Game Website:  https://www.spacemolt.com
`);
  showGeneratedCommandReference(allCommands, writer, options);
}

// =============================================================================
// Error Display
// =============================================================================

const SAFE_PASSAGE_DETAIL_KEYS = [
  'grantor_id',
  'faction_id',
  'system_id',
  'granted_tick',
  'until_tick',
  'source',
] as const;

function safePassageDetailText(value: unknown): string | undefined {
  if (typeof value === 'string') return value.replaceAll(/[\r\n]+/g, ' ');
  if (typeof value === 'bigint') return value.toLocaleString();
  if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString();
  return undefined;
}

function formatSafePassageDetailLines(details: unknown): string[] {
  if (!isRecord(details)) return [];
  const lines: string[] = [];
  for (const key of SAFE_PASSAGE_DETAIL_KEYS) {
    if (!Object.hasOwn(details, key)) continue;
    const text = safePassageDetailText(details[key]);
    if (text === undefined) continue;
    lines.push(text === '' ? `${key}:` : `${key}: ${text}`);
  }
  return lines;
}

function formatRateLimitLine(meta: { limit?: string; scope?: string }): string | undefined {
  if (meta.limit && meta.scope) return `Limit: ${meta.limit} (${meta.scope})`;
  if (meta.limit) return `Limit: ${meta.limit}`;
  if (meta.scope) return `Scope: ${meta.scope}`;
  return undefined;
}

export function displayError(
  command: string,
  error: {
    code?: unknown;
    message?: unknown;
    detail?: unknown;
    details?: unknown;
    error?: unknown;
    wait_seconds?: unknown;
    retry_after?: unknown;
    limit?: unknown;
    scope?: unknown;
    pending_command?: unknown;
  },
  options?: { noTimestamp?: boolean; context?: CliRuntimeContext },
): void {
  const writer = options?.context?.writer;
  const out = writer?.out.bind(writer) ?? console.log;
  const err = writer?.err.bind(writer) ?? console.error;
  const quiet = options?.context?.output?.quiet ?? options?.context?.config?.quiet ?? false;
  const plain = options?.context?.output?.plain ?? options?.context?.config?.plain ?? false;
  const colors = colorsForPlain(Boolean(plain));
  if (!quiet && !options?.noTimestamp) {
    out(`${colors.dim}[${(options?.context?.clock.now() ?? new Date()).toISOString()}]${colors.reset}`);
  }
  const code = typeof error.code === 'string' && error.code.trim() ? error.code : 'api_error';
  const message =
    typeof error.message === 'string' && error.message.trim()
      ? error.message
      : typeof error.detail === 'string' && error.detail.trim()
        ? error.detail
        : typeof error.error === 'string' && error.error.trim()
          ? error.error
          : 'The API returned an error without details.';
  const retryAfter = extractErrorWaitSeconds(error);
  const meta = extractRateLimitMeta(error);
  const hasServerCode = typeof error.code === 'string' && error.code.trim() !== '';

  err(`${colors.red}Error [${code}]:${colors.reset} ${message}`);
  if (retryAfter !== undefined) {
    err(`${colors.yellow}Wait ${retryAfter.toFixed(1)} seconds before retrying.${colors.reset}`);
  }
  const limitLine = formatRateLimitLine(meta);
  if (limitLine) err(`${colors.dim}${limitLine}${colors.reset}`);
  if (code === 'action_pending' && meta.pendingCommand) {
    err(`${colors.dim}Pending command: ${meta.pendingCommand}${colors.reset}`);
  }
  if (isMissingMaterialErrorCode(code)) {
    const rows = parseMissingMaterialRows(error.details);
    if (rows.length > 0) {
      for (const line of formatMissingMaterialsErrorLines(rows, colors)) {
        err(line);
      }
    }
  }
  if (code === 'safe_passage') {
    for (const line of formatSafePassageDetailLines(error.details)) {
      err(`${colors.dim}${line}${colors.reset}`);
    }
  }
  if (!quiet) {
    const help = hasServerCode ? getContextualErrorSuggestion(code, message, command, error) : undefined;
    if (help) err(`\n${colors.cyan}Suggestion:${colors.reset} ${help}`);
    if (hasServerCode && isRetryableError(code) && retryAfter === undefined) {
      err(`${colors.dim}This error may be retryable.${colors.reset}`);
    }
    if (hasServerCode && isAuthError(code)) {
      err(`${colors.yellow}This is an authentication error. Run "spacemolt login" if retries fail.${colors.reset}`);
    }
    printNextSteps(command, undefined, writer, { plain });
  }
}

function getContextualErrorSuggestion(
  code: string,
  message: string,
  command?: string,
  error?: unknown,
): string | undefined {
  if (isAmbiguousStorageBucketError(message)) {
    return 'Storage Extension bucket name is ambiguous. Run "spacemolt storage view target=faction" to see bucket IDs, then pass the bucket id.';
  }
  if (code === 'rate_limited' && extractRateLimitMeta(error).limit === 'public_api') {
    return 'Public web/data API: 60 requests per minute for this IP (public_api), not the session budget of 30 mutations and 300 queries. Wait the stated time. catalog_dump is a separate 1/min endpoint. 50 rejections/min from this IP still trigger an IP-wide timeout.';
  }
  return getErrorSuggestion(code, command);
}

function isAmbiguousStorageBucketError(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes('bucket') && normalized.includes('ambiguous');
}
