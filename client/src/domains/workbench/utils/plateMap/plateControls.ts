import {
  indicatorColorOf,
  normalizeMaterialKey,
  type LabMemory,
  type PlateMap,
  type Protocol,
  type ProtocolControl,
} from '@odysseus/shared-schemas';

import { createId } from '../ids/createId';

type ControlProtocol = Pick<Protocol, 'controls' | 'plateMaps'>;

const CONTROL_COLORS = [
  '#92bf86',
  '#62b8b0',
  '#d6aa64',
  '#7f8794',
  '#d98880',
  '#c9b458',
  '#5f9ea0',
  '#b0b7c3',
] as const;

const SUGGESTION_LIMIT = 6;
const LOOK_ALIKE_DISTANCE = 48;

const channelsOf = (color: string) =>
  [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16));

function looksAlike(a: string, b: string): boolean {
  const other = channelsOf(b);
  return (
    Math.hypot(...channelsOf(a).map((channel, at) => channel - other[at])) < LOOK_ALIKE_DISTANCE
  );
}

export const controlAt = (
  controls: readonly ProtocolControl[],
  card: Pick<PlateMap, 'control'>,
  key: string
): ProtocolControl | undefined => controls.find(control => control.id === card.control[key]);

const isSameName = (a: string, b: string) => normalizeMaterialKey(a) === normalizeMaterialKey(b);

function freeControlColor(protocol: ControlProtocol): string {
  const used = new Set([
    ...protocol.controls.map(control => control.color),
    ...protocol.plateMaps.flatMap(plateMap =>
      plateMap.lines.flatMap(line => line.values.map(value => indicatorColorOf(plateMap, value)))
    ),
  ]);
  return (
    CONTROL_COLORS.find(color => ![...used].some(other => looksAlike(color, other))) ??
    CONTROL_COLORS.find(color => !used.has(color)) ??
    CONTROL_COLORS[0]
  );
}

const isHeldOnlyBy = (
  protocol: ControlProtocol,
  controlId: string,
  card: PlateMap,
  keys: readonly string[]
) =>
  protocol.plateMaps.every(plateMap =>
    Object.entries(plateMap.control).every(
      ([key, id]) => id !== controlId || (plateMap === card && keys.includes(key))
    )
  );

function ownControlOf(
  protocol: ControlProtocol,
  card: PlateMap,
  keys: readonly string[]
): ProtocolControl | undefined {
  const held = new Set(keys.map(key => card.control[key]));
  const [heldId] = held;
  const own =
    held.size === 1 ? protocol.controls.find(control => control.id === heldId) : undefined;
  return own && isHeldOnlyBy(protocol, own.id, card, keys) ? own : undefined;
}

export function setWellsControl(
  protocol: ControlProtocol,
  card: PlateMap,
  keys: readonly string[],
  name: string
): void {
  const trimmed = name.trim();
  if (!trimmed) {
    for (const key of keys) delete card.control[key];
    return;
  }
  const own = ownControlOf(protocol, card, keys);
  const named = protocol.controls.find(
    control => control !== own && isSameName(control.name, trimmed)
  );
  if (own && !named) {
    own.name = trimmed;
    return;
  }
  let control = named;
  if (!control) {
    control = { id: createId(), name: trimmed, color: freeControlColor(protocol) };
    protocol.controls.push(control);
  }
  for (const key of keys) card.control[key] = control.id;
}

export function typeWellsControl(
  protocol: ControlProtocol,
  card: PlateMap,
  keys: readonly string[],
  name: string
): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  const own = ownControlOf(protocol, card, keys);
  if (own) own.name = trimmed;
  else setWellsControl(protocol, card, keys, trimmed);
}

export function renameControl(protocol: ControlProtocol, controlId: string, name: string): void {
  const control = protocol.controls.find(candidate => candidate.id === controlId);
  const trimmed = name.trim();
  if (!control || !trimmed) return;
  const named = protocol.controls.find(
    candidate => candidate !== control && isSameName(candidate.name, trimmed)
  );
  if (!named) {
    control.name = trimmed;
    return;
  }
  for (const plateMap of protocol.plateMaps) {
    for (const [key, id] of Object.entries(plateMap.control)) {
      if (id === controlId) plateMap.control[key] = named.id;
    }
  }
}

export function recolorControl(protocol: ControlProtocol, controlId: string, color: string): void {
  const control = protocol.controls.find(candidate => candidate.id === controlId);
  if (control) control.color = color;
}

export interface ControlSuggestion {
  key: string;
  text: string;
  hint: string;
}

export function controlSuggestions(
  protocol: ControlProtocol,
  memory: Pick<LabMemory, 'controlNames'>,
  shown: { card: PlateMap; keys: ReadonlySet<string>; hint: string },
  typed: string
): ControlSuggestion[] {
  const isOnShownWells = (control: ProtocolControl) =>
    Object.entries(shown.card.control).some(
      ([key, id]) => id === control.id && shown.keys.has(key)
    );
  const inProtocol = [...protocol.controls].sort(
    (a, b) => Number(isOnShownWells(b)) - Number(isOnShownWells(a))
  );
  const offered = [
    ...inProtocol.map(control => ({
      text: control.name,
      hint: isOnShownWells(control) ? shown.hint : 'in this protocol',
    })),
    ...Object.values(memory.controlNames)
      .filter(name => !protocol.controls.some(control => isSameName(control.name, name)))
      .map(name => ({ text: name, hint: 'used before' })),
  ];
  const typedKey = normalizeMaterialKey(typed);
  return offered
    .filter(({ text }) => normalizeMaterialKey(text).includes(typedKey) && !isSameName(text, typed))
    .slice(0, SUGGESTION_LIMIT)
    .map(offer => ({ ...offer, key: normalizeMaterialKey(offer.text) }));
}
