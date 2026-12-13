import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import {
  nameKey,
  quantityOfName,
  type BoardName,
  type SolvedBoard,
} from '../formulas/boardCalculation';
import { calculationAnswerText } from '../formulas/nameDisplay';
import { displayValue, autoFormat } from '../formulas/quantities';
import { goneFromMaterials, listedMaterials } from '../materials/materialLookup';
import { stainedSampleCounts } from '../plateMap/stainSide';
import { perLabwareKind, WELLS, type SampleNoun } from '../terms/termList';
import { withPerLabwareKind } from '../terms/termLookup';
import { lowerLead } from '../values/valueNames';

import { panelMixes, type Mix } from './flowCytometryMixes';
import {
  mixBufferId,
  mixBufferPullId,
  mixMakeId,
  mixPullId,
  stainAmountId,
  stainingVolume,
  stainSampleNouns,
} from './flowCytometryNames';
import { markerAmount, reagentUnit, type MarkerAmount } from './markerAmount';

import type { FlowCytometryPanel, MaterialItem, Protocol, Stain } from '@odysseus/shared-schemas';

type SampleCounts = ReadonlyMap<string, ReadonlyMap<SampleNoun, number>>;

export interface MarkerLook {
  label: string;
  color: string | undefined;
}

export type SheetAnswer = { text: string } | { problem: string };

export interface MixSheetItem {
  id: string;
  label: string;
  color: string | undefined;
  material: MaterialItem | undefined;
  amount: MarkerAmount | undefined;
  amountText: string;
  perWell: SheetAnswer;
  toPull: SheetAnswer;
}

export type MixSheetBuffer =
  | { kind: 'add'; perWell: SheetAnswer; toPull: SheetAnswer }
  | { kind: 'over'; by: string };

export interface MixSheetMix {
  kind: 'mix';
  key: string;
  step: string;
  name: string;
  stainIds: string[];
  alsoFor: string[];
  bufferId: string | undefined;
  wells: string;
  perWell: string;
  make: SheetAnswer;
  items: MixSheetItem[];
  buffer: MixSheetBuffer;
}

export interface MixSheetShared {
  kind: 'shared';
  key: string;
  step: string;
  sharedWith: string;
}

export interface MixSheetStain {
  stain: Stain;
  mixes: Array<MixSheetMix | MixSheetShared>;
}

interface MixSheetInput {
  protocol: Pick<Protocol, 'materials' | 'plateMaps'>;
  panel: FlowCytometryPanel;
  board: SolvedBoard;
  materials: ReadonlyMap<string, MaterialItem>;
  samples: SampleCounts;
  looks: ReadonlyMap<string, MarkerLook>;
}

const pluralOf = (noun: SampleNoun) => lowerLead(perLabwareKind(WELLS, noun).word);

function answerOf(board: SolvedBoard, id: string): SheetAnswer {
  const result = board.results.get(id);
  if (result?.status === 'ok')
    return { text: calculationAnswerText(result, board.ids.get(id)?.name ?? '') };
  return { problem: result?.status === 'error' ? result.message : 'Not worked out yet' };
}

function volumeText(board: SolvedBoard, entry: BoardName | undefined): string {
  const quantity = entry && quantityOfName(board, entry);
  if (!quantity) return '';
  return entry.kind === 'calculation'
    ? calculationAnswerText(board.results.get(entry.id), entry.name)
    : withPerLabwareKind(autoFormat(quantity), entry.name);
}

function nameClashOf(board: SolvedBoard, panelId: string, mix: Mix): SheetAnswer | undefined {
  const id = mixMakeId(panelId, mix.key);
  const owner = board.names.get(nameKey(`${mix.name} to make`));
  return !board.results.has(id) && owner && owner.id !== id
    ? { problem: `Another mix is also named ${mix.name}; rename a stain to tell them apart` }
    : undefined;
}

const joined = (answers: readonly SheetAnswer[]): SheetAnswer =>
  answers.find((answer): answer is { problem: string } => 'problem' in answer) ?? {
    text: answers.map(answer => ('text' in answer ? answer.text : '')).join(' · '),
  };

const mixBufferOf = (
  panel: FlowCytometryPanel,
  mix: Pick<Mix, 'stains'>,
  staining: string
): string | undefined => mix.stains[0]?.buffers?.[normalizeMaterialKey(staining)] ?? panel.buffer;

export function mixSheet({
  protocol,
  panel,
  board,
  materials,
  samples,
  looks,
}: MixSheetInput): MixSheetStain[] {
  const { stainings } = panelMixes(panel);
  const sheetOf = (staining: string, mixes: readonly Mix[], mix: Mix): MixSheetMix => {
    const nouns = stainSampleNouns(
      mixes.flatMap(each => each.stains),
      samples
    );
    const count = (noun: SampleNoun) =>
      mix.stains.reduce((sum, stain) => sum + (samples.get(stain.id)?.get(noun) ?? 0), 0);
    const clash = nameClashOf(board, panel.id, mix);
    const mixAnswerOf = (id: string) => clash ?? answerOf(board, id);
    const volumes = nouns.map(noun =>
      volumeText(board, stainingVolume(protocol, board.kinds, staining, nouns, noun))
    );
    const itemOf = (item: Mix['rows'][number] | Mix['plus'][number]): MixSheetItem => {
      const material = materials.get(item.materialId);
      const look = looks.get(item.id);
      return {
        id: item.id,
        label:
          [look?.label, material?.name.trim()].find(Boolean) ??
          goneFromMaterials(protocol.materials.items, item.materialId),
        color: look?.color,
        material,
        amount: undefined,
        amountText: '',
        perWell: joined(nouns.map(noun => answerOf(board, stainAmountId(item, noun)))),
        toPull: mixAnswerOf(mixPullId(panel.id, mix.key, item.id)),
      };
    };
    const items = [
      ...mix.rows.map(row => {
        const item = itemOf(row);
        return { ...item, amount: item.material && markerAmount(item.material) };
      }),
      ...mix.plus.map(plus => {
        const item = itemOf(plus);
        const own = plus.amount?.trim();
        const amountText = own
          ? displayValue(own, reagentUnit(plus, item.material))
          : ((item.material && markerAmount(item.material)?.text) ?? '');
        return { ...item, amountText };
      }),
    ];
    const bufferResults = nouns.map(noun =>
      board.results.get(mixBufferId(panel.id, mix.key, noun))
    );
    const over = bufferResults.find(
      result => result?.status === 'ok' && result.quantity.magnitude < 0
    );
    return {
      kind: 'mix',
      key: mix.key,
      step: staining,
      name: mix.name,
      stainIds: mix.stains.map(stain => stain.id),
      alsoFor: [],
      bufferId: mixBufferOf(panel, mix, staining),
      wells: nouns.map(noun => `${count(noun)} ${pluralOf(noun)}`).join(' · '),
      perWell: volumes.every(Boolean) ? volumes.join(' · ') : '',
      make: mixAnswerOf(mixMakeId(panel.id, mix.key)),
      items,
      buffer:
        over?.status === 'ok'
          ? {
              kind: 'over',
              by: autoFormat({ ...over.quantity, magnitude: -over.quantity.magnitude }),
            }
          : {
              kind: 'add',
              perWell: joined(nouns.map(noun => mixAnswerOf(mixBufferId(panel.id, mix.key, noun)))),
              toPull: mixAnswerOf(mixBufferPullId(panel.id, mix.key)),
            },
    };
  };
  return panel.stains.flatMap(stain => {
    const mixes = stainings.flatMap(({ staining, mixes: stainingMixes }) =>
      stainingMixes
        .filter(mix => mix.name && mix.stains.includes(stain))
        .map((mix): MixSheetMix | MixSheetShared => {
          const [first] = mix.stains;
          if (first !== stain) {
            return {
              kind: 'shared',
              key: mix.key,
              step: staining,
              sharedWith: first.name.trim() || 'another stain',
            };
          }
          return {
            ...sheetOf(staining, stainingMixes, mix),
            alsoFor: mix.stains.slice(1).map(other => other.name.trim()),
          };
        })
    );
    return mixes.length ? [{ stain, mixes }] : [];
  });
}

export interface StainingMixLine {
  panelId: string;
  key: string;
  name: string;
  bufferName: string;
  wells: string;
  make: SheetAnswer;
}

export function stainingMixLines(
  protocol: Pick<Protocol, 'materials' | 'plateMaps' | 'flowCytometryPanels'>,
  board: SolvedBoard
): StainingMixLine[] {
  const materials = new Map(listedMaterials(protocol).map(item => [item.id, item]));
  const everyMaterial = new Map(protocol.materials.items.map(item => [item.id, item]));
  const bufferNameOf = (bufferId: string | undefined) => {
    if (!bufferId) return '';
    const buffer = everyMaterial.get(bufferId);
    if (!buffer) return 'Removed from Materials';
    const name = buffer.name.trim();
    return materials.has(bufferId)
      ? name
      : `${name}, ${goneFromMaterials(protocol.materials.items, bufferId)}`;
  };
  const samples = stainedSampleCounts(protocol.plateMaps);
  return protocol.flowCytometryPanels.flatMap(panel =>
    mixSheet({ protocol, panel, board, materials, samples, looks: new Map() }).flatMap(entry =>
      entry.mixes.flatMap(mix =>
        mix.kind === 'mix'
          ? [
              {
                panelId: panel.id,
                key: mix.key,
                name: mix.name,
                bufferName: bufferNameOf(mix.bufferId),
                wells: mix.wells,
                make: mix.make,
              },
            ]
          : []
      )
    )
  );
}
