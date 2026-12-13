import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import {
  kindIndex,
  nameKey,
  type BoardName,
  type KindIndex,
  type WorkedOutGroup,
} from '../formulas/boardCalculation';
import { listedMaterials, materialsById } from '../materials/materialLookup';
import { ownerNamed } from '../materials/plateLinks';
import { stainedSampleCounts } from '../plateMap/stainSide';
import {
  EXTRA,
  MIX,
  MIX_VOLUME_PER_WELL,
  perLabwareKind,
  SAMPLE_NOUNS,
  VOLUME_PER_WELL,
  type SampleNoun,
  SAMPLE_PLURALS,
} from '../terms/termList';
import { findTerm, findTermOn } from '../terms/termLookup';
import { GENERAL, joinValueName, lowerLead } from '../values/valueNames';

import { panelMixes, STAINING_MIXES_TITLE, type Mix } from './flowCytometryMixes';
import {
  distinctNames,
  nameLengths,
  nameSaidOnce,
  type NameLengths,
} from './flowCytometryNameParts';
import { dosedRows, type DosedRow } from './flowCytometryPanel';
import {
  isUnitWithoutAmount,
  markerDose,
  NEEDS_AN_AMOUNT,
  reagentUnit,
  type MarkerDose,
} from './markerAmount';

import type { FlowCytometryPanel, MaterialItem, Protocol, Stain } from '@odysseus/shared-schemas';

type SampleCounts = ReadonlyMap<string, ReadonlyMap<SampleNoun, number>>;

const BUFFER_TO_ADD = 'buffer to add';

const nounEnd = (noun: SampleNoun) => (noun === 'well' ? '' : `:${noun}`);

export const stainAmountId = (item: DosedRow | { id: string }, noun: SampleNoun): string =>
  'stainedWith' in item
    ? `amount:${item.materialId}:${normalizeMaterialKey(item.staining)}${nounEnd(noun)}`
    : `${item.id}:amount${nounEnd(noun)}`;

const mixWellsId = (panelId: string, mixKey: string, noun: SampleNoun): string =>
  `${panelId}:${mixKey}:wells${nounEnd(noun)}`;

const plusAmountId = (plusId: string): string => `${plusId}:own-amount`;

const mixItemId = (panelId: string, mixKey: string): string => `${panelId}:${mixKey}:mix`;

export const mixMakeId = (panelId: string, mixKey: string): string => `${panelId}:${mixKey}:make`;

export const mixPullId = (panelId: string, mixKey: string, itemId: string): string =>
  `${panelId}:${mixKey}:pull:${itemId}`;

export const mixBufferId = (panelId: string, mixKey: string, noun: SampleNoun): string =>
  `${panelId}:${mixKey}:buffer${nounEnd(noun)}`;

export const mixBufferPullId = (panelId: string, mixKey: string): string =>
  `${panelId}:${mixKey}:buffer:pull`;

export function stainSampleNouns(stains: readonly Stain[], samples: SampleCounts): SampleNoun[] {
  const found = SAMPLE_NOUNS.filter(noun => stains.some(stain => samples.get(stain.id)?.has(noun)));
  return found.length ? found : ['well'];
}

export const stainedCount = (
  stains: readonly Stain[],
  samples: SampleCounts,
  noun: SampleNoun
): number => stains.reduce((sum, stain) => sum + (samples.get(stain.id)?.get(noun) ?? 0), 0);

export function stainingVolume(
  protocol: Pick<Protocol, 'materials'>,
  kinds: KindIndex,
  staining: string,
  nouns: readonly SampleNoun[],
  noun: SampleNoun
): BoardName | undefined {
  const find = nouns.length > 1 ? findTermOn : findTerm;
  return find(kinds, MIX_VOLUME_PER_WELL, [ownerNamed(protocol, staining), GENERAL], noun);
}

function pullNameLengths(mix: Mix, materialName: string): NameLengths {
  const full = `${mix.name} ${materialName} to pull`;
  const saidOnce = nameSaidOnce([...mix.parts, materialName]);
  const isRepeat = saidOnce !== `${nameSaidOnce(mix.parts)} ${materialName}`;
  return { short: isRepeat ? `${saidOnce} to pull` : full, full };
}

function panelNames(
  protocol: Protocol,
  panel: FlowCytometryPanel,
  materials: ReadonlyMap<string, MaterialItem>,
  samples: SampleCounts,
  taken: Set<string>,
  ownNames: ReadonlyMap<string, BoardName>,
  kinds: KindIndex,
  ownerNames: ReadonlyMap<string, NameLengths>
): BoardName[] {
  const origin = { type: 'flowCytometryPanel', shows: panel.id } as const;
  const claim = (name: string) => {
    const isFree = !taken.has(nameKey(name));
    taken.add(nameKey(name));
    return isFree;
  };
  const { stainings } = panelMixes(panel);
  const nounsByStaining = new Map(
    stainings.map(({ staining, mixes }) => [
      nameKey(staining),
      stainSampleNouns(
        mixes.flatMap(mix => mix.stains),
        samples
      ),
    ])
  );
  const nounsFor = (staining: string): SampleNoun[] =>
    nounsByStaining.get(nameKey(staining)) ?? ['well'];
  const volumeFor = (staining: string, noun: SampleNoun) =>
    stainingVolume(protocol, kinds, staining, nounsFor(staining), noun)?.name.trim();
  const missingVolume = (noun: SampleNoun) =>
    `Needs a ${perLabwareKind(MIX_VOLUME_PER_WELL, noun).word}`;
  const nameOwnedBy = (itemId: string, nameFor: (owner: string) => string) => {
    const { short, full } = ownerNames.get(itemId) ?? { short: '', full: '' };
    const name = nameFor(short);
    return ownNames.has(nameKey(name)) ? nameFor(full) : name;
  };
  const perWellName = (itemId: string, noun: SampleNoun) =>
    nameOwnedBy(itemId, owner => joinValueName(owner, perLabwareKind(VOLUME_PER_WELL, noun).word));
  const plusUses = panel.stains.flatMap(stain => stain.plus);
  const plusAmounts: BoardName[] = [];
  const ownAmounts = new Map<string, { name: string; unit: string }>();
  for (const plus of plusUses) {
    const material = materials.get(plus.materialId);
    if (!material || !plus.amount?.trim()) continue;
    const name = nameOwnedBy(plus.id, owner => `${owner} amount`);
    if (!claim(name)) continue;
    const unit = reagentUnit(plus, material);
    plusAmounts.push({
      kind: 'value',
      id: plusAmountId(plus.id),
      name,
      value: plus.amount,
      unit,
      origin,
    });
    ownAmounts.set(plus.id, { name, unit });
  }
  const ingredients = [...dosedRows(panel), ...plusUses];
  const doses = new Map(
    ingredients.flatMap(item => {
      const material = materials.get(item.materialId);
      const staining = item.staining.trim();
      if (!material) return [];
      const needsAmount = !('stainedWith' in item) && isUnitWithoutAmount(item, material);
      const byNoun = new Map<SampleNoun, MarkerDose>(
        nounsFor(staining).map(noun => [
          noun,
          needsAmount
            ? NEEDS_AN_AMOUNT
            : markerDose(
                material,
                ownNames,
                staining ? volumeFor(staining, noun) : undefined,
                ownAmounts.get(item.id)
              ),
        ])
      );
      return [[item.id, byNoun] as const];
    })
  );
  const doseOf = (itemId: string, noun: SampleNoun) => doses.get(itemId)?.get(noun);

  const mixes = stainings.flatMap(({ staining, mixes: stainingMixes }) => {
    const nouns = nounsFor(staining);
    const extra = findTerm(kinds, EXTRA, [ownerNamed(protocol, staining), GENERAL])?.name.trim();
    const withExtra = (sum: string) => (extra ? `(${sum}) × (1 + ${extra})` : sum);
    const volumeMissing = nouns
      .map(noun => (volumeFor(staining, noun) ? undefined : missingVolume(noun)))
      .find(Boolean);
    return stainingMixes.flatMap(mix => {
      const group: WorkedOutGroup = {
        key: `cocktail:${panel.id}:${mix.key}`,
        subject: mix.name,
        title: MIX,
        settings: origin,
      };
      const entries: BoardName[] = [];
      const isMixNamed = claim(mix.name);
      const wellsOf = new Map<SampleNoun, string>();
      for (const noun of nouns) {
        const wellsName = `${mix.name} ${SAMPLE_PLURALS[noun]}`;
        const count = stainedCount(mix.stains, samples, noun);
        if (!claim(wellsName)) {
          wellsOf.set(noun, String(count));
          continue;
        }
        wellsOf.set(noun, wellsName);
        entries.push({
          kind: 'count',
          id: mixWellsId(panel.id, mix.key, noun),
          name: wellsName,
          count,
          workedOut: group,
          origin,
        });
      }
      const items = [...mix.rows, ...mix.plus].filter(item => doses.has(item.id));
      const itemProblem = (item: { id: string; materialId: string }) => {
        for (const noun of nouns) {
          const dose = doseOf(item.id, noun);
          if (dose?.problem) {
            return `${materials.get(item.materialId)?.name.trim()} ${lowerLead(dose.problem)}`;
          }
          if (!dose?.perWell) return volumeMissing ?? missingVolume(noun);
        }
        return undefined;
      };
      const scaled = (perWellOf: (noun: SampleNoun) => string) =>
        withExtra(nouns.map(noun => `(${perWellOf(noun)}) × ${wellsOf.get(noun)}`).join(' + '));
      const add = (id: string, name: string, formula: string, problem: string | undefined) => {
        if (!claim(name)) return false;
        entries.push({
          kind: 'calculation',
          id,
          name,
          formula: problem ? '' : formula,
          unit: '',
          isVolume: true,
          workedOut: group,
          origin,
          ...(problem && { problem }),
        });
        return true;
      };
      const makeName = `${mix.name} to make`;
      const isMakeNamed = add(
        mixMakeId(panel.id, mix.key),
        makeName,
        scaled(noun => volumeFor(staining, noun) ?? ''),
        volumeMissing
      );
      if (isMixNamed) {
        entries.push({
          kind: 'item',
          id: mixItemId(panel.id, mix.key),
          name: mix.name,
          groupTitle: STAINING_MIXES_TITLE,
          hint: isMakeNamed ? makeName : '',
          label: 'Made in Flow cytometry',
          origin,
        });
      }
      const pullNames = items.map(item =>
        pullNameLengths(mix, materials.get(item.materialId)?.name.trim() ?? '')
      );
      const shownPullNames = distinctNames(pullNames);
      const reagentNameKeys = new Set(
        [
          ...shownPullNames,
          ...items.flatMap(item => nouns.map(noun => perWellName(item.id, noun))),
        ].map(nameKey)
      );
      const bufferLines = (toPull: string, lead: string) => ({
        toPull: `${mix.name} ${toPull}`,
        perWell: nouns.map(
          noun => `${mix.name} ${lead} ${lowerLead(perLabwareKind(VOLUME_PER_WELL, noun).word)}`
        ),
      });
      const plainBuffer = bufferLines('buffer to pull', 'buffer');
      const isBufferAReagent = [plainBuffer.toPull, ...plainBuffer.perWell].some(name =>
        reagentNameKeys.has(nameKey(name))
      );
      const bufferNames = isBufferAReagent
        ? bufferLines(BUFFER_TO_ADD, BUFFER_TO_ADD)
        : plainBuffer;
      shownPullNames.forEach((name, at) => {
        const item = items[at];
        add(
          mixPullId(panel.id, mix.key, item.id),
          isMakeNamed && taken.has(nameKey(name)) ? pullNames[at].full : name,
          scaled(noun => doseOf(item.id, noun)?.perWell ?? ''),
          itemProblem(item)
        );
      });
      const bufferProblem = volumeMissing ?? items.map(itemProblem).find(Boolean);
      const bufferPerWell = (noun: SampleNoun) => {
        const volume = volumeFor(staining, noun) ?? '';
        const taken = items.map(item => `(${doseOf(item.id, noun)?.perWell ?? ''})`);
        return taken.length ? `${volume} − (${taken.join(' + ')})` : volume;
      };
      nouns.forEach((noun, at) =>
        add(
          mixBufferId(panel.id, mix.key, noun),
          bufferNames.perWell[at],
          bufferPerWell(noun),
          bufferProblem
        )
      );
      add(
        mixBufferPullId(panel.id, mix.key),
        bufferNames.toPull,
        scaled(bufferPerWell),
        bufferProblem
      );
      return entries;
    });
  });
  const perWell = ingredients.flatMap(row => {
    const material = materials.get(row.materialId);
    const byNoun = doses.get(row.id);
    if (!material || !byNoun) return [];
    const materialName = material.name.trim();
    const staining = row.staining.trim();
    return [...byNoun].flatMap(([noun, dose]): BoardName[] => {
      const { word } = perLabwareKind(VOLUME_PER_WELL, noun);
      const name = perWellName(row.id, noun);
      if (!claim(name)) return [];
      const problem = !staining
        ? 'Needs a staining step'
        : (dose.problem ?? (dose.perWell ? undefined : missingVolume(noun)));
      return [
        {
          kind: 'calculation',
          id: stainAmountId(row, noun),
          name,
          formula: problem ? '' : (dose.perWell ?? ''),
          unit: '',
          isVolume: true,
          kindOf: { term: VOLUME_PER_WELL.key, noun, owner: material.id },
          workedOut: {
            key: `amount:${row.id}${nounEnd(noun)}`,
            subject: materialName,
            title: word,
            settings: origin,
          },
          origin,
          ...(problem && { problem }),
        },
      ];
    });
  });
  return [...plusAmounts, ...mixes, ...perWell];
}

function ownerNamesByUse(
  protocol: Protocol,
  materials: ReadonlyMap<string, MaterialItem>
): Map<string, NameLengths> {
  const stepsByMaterial = new Map<string, Set<string>>();
  for (const row of protocol.flowCytometryPanels.flatMap(dosedRows)) {
    const steps = stepsByMaterial.get(row.materialId) ?? new Set<string>();
    steps.add(normalizeMaterialKey(row.staining));
    stepsByMaterial.set(row.materialId, steps);
  }
  const isDosedAtSeveralSteps = (materialId: string) =>
    (stepsByMaterial.get(materialId)?.size ?? 0) > 1;
  const uses = protocol.flowCytometryPanels.flatMap(panel => [
    ...dosedRows(panel).map(row => ({
      ...row,
      lead: isDosedAtSeveralSteps(row.materialId) ? [row.staining] : [],
    })),
    ...panel.stains.flatMap(stain =>
      stain.plus.map(plus => ({ ...plus, lead: [stain.name, plus.staining] }))
    ),
  ]);
  const owners = uses.flatMap(({ id, materialId, lead }) => {
    const material = materials.get(materialId);
    return material ? [{ id, ...nameLengths([...lead, material.name]) }] : [];
  });
  const names = distinctNames(owners);
  return new Map(owners.map(({ id, full }, at) => [id, { short: names[at], full }]));
}

export function flowCytometryCalculationNames(
  protocol: Protocol,
  taken: readonly BoardName[]
): BoardName[] {
  const materials = materialsById(listedMaterials(protocol));
  const samples = stainedSampleCounts(protocol.plateMaps);
  const takenKeys = new Set(taken.map(entry => nameKey(entry.name)));
  const ownNames = new Map(taken.map(entry => [nameKey(entry.name), entry]));
  const ownerNames = ownerNamesByUse(protocol, materials);
  return protocol.flowCytometryPanels.flatMap(panel =>
    panelNames(
      protocol,
      panel,
      materials,
      samples,
      takenKeys,
      ownNames,
      kindIndex(taken, false),
      ownerNames
    )
  );
}
