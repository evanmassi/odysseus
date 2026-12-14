import { normalizeMaterialKey } from '@odysseus/shared-schemas';

import { nameKey } from '../formulas/boardCalculation';

import {
  findInstance,
  instancesIn,
  materialInstanceName,
  namedInstancesOf,
  type KnownInstanceMatch,
} from './materialInstances';
import {
  findMaterial,
  findNamed,
  listedMaterials,
  nameWithoutNotes,
  shortNameOf,
} from './materialLookup';

import type { MaterialItem, MaterialLink, PlateMap, Protocol } from '@odysseus/shared-schemas';

interface LinkTarget {
  material: MaterialItem;
  instance: KnownInstanceMatch['instance'] | undefined;
}

const escaped = (name: string) => name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const NAME_CHARACTER = String.raw`[\p{L}\p{M}\p{N}]`;
const NOT_NAME_CHARACTER = String.raw`[^\p{L}\p{M}\p{N}]`;

// PITFALL: only a hyphen after a name joins it to the next word (Serum-free); one before it still separates, so CD8-APC names APC.
export const mentionPattern = (name: string): RegExp =>
  new RegExp(
    `(^|${NOT_NAME_CHARACTER})(${escaped(name)})(?!${NAME_CHARACTER}|-${NAME_CHARACTER})`,
    'iu'
  );

export const linkTargetName = ({ material, instance }: LinkTarget): string =>
  (instance ?? material).name.trim();

interface MentionSpan {
  start: number;
  end: number;
}

export function mentionsFinder(
  protocol: Pick<Protocol, 'materials'>
): (text: string) => MaterialLink[] {
  const named = [
    ...listedMaterials(protocol).map(material => {
      const shortName = shortNameOf(material);
      return {
        link: {
          materialId: material.id,
          name: material.name.trim(),
          ...(shortName && { shortName }),
        },
        names: [material.name, nameWithoutNotes(material.name), shortName],
      };
    }),
    ...instancesIn(protocol).map(({ material, instance }) => ({
      link: { materialId: material.id, instanceId: instance.id, name: instance.name.trim() },
      names: [instance.name],
    })),
  ].map(({ link, names }) => ({
    link,
    patterns: names
      .filter(name => name.trim())
      .map(mentionPattern)
      .map(pattern => new RegExp(pattern, `${pattern.flags}g`)),
  }));
  return text => {
    const found = named.flatMap(({ link, patterns }) => {
      const spans = patterns.flatMap(pattern =>
        [...text.matchAll(pattern)].map(match => ({
          start: (match.index ?? 0) + match[1].length,
          end: (match.index ?? 0) + match[0].length,
        }))
      );
      return spans.length ? [{ link, spans }] : [];
    });
    const isInsideLonger = (span: MentionSpan) =>
      found.some(({ spans }) =>
        spans.some(
          other =>
            other.start <= span.start &&
            span.end <= other.end &&
            other.end - other.start > span.end - span.start
        )
      );
    return found.filter(({ spans }) => !spans.every(isInsideLonger)).map(({ link }) => link);
  };
}

export function linkedTo(
  protocol: Pick<Protocol, 'materials'>,
  link: MaterialLink
): LinkTarget | undefined {
  const material = listedMaterials(protocol).find(item => item.id === link.materialId);
  if (!material || !link.instanceId) return material && { material, instance: undefined };
  const instance = namedInstancesOf(material).find(row => row.id === link.instanceId);
  return instance && { material, instance };
}

export function namedTarget(
  protocol: Pick<Protocol, 'materials'>,
  holder: { links?: readonly MaterialLink[] } | undefined,
  text: string
): LinkTarget | undefined {
  const targets = (holder?.links ?? []).flatMap(link => linkedTo(protocol, link) ?? []);
  const materials = targets.filter(target => !target.instance).map(target => target.material);
  const material = findMaterial(materials, text);
  if (material) return { material, instance: undefined };
  const instances = targets.flatMap(({ material: owner, instance }) =>
    instance ? [{ material: owner, instance }] : []
  );
  return findInstance(instances, text) ?? findNamed(instances, text, materialInstanceName);
}

export function ownerNamed(protocol: Pick<Protocol, 'materials'>, text: string): string {
  const material = findMaterial(listedMaterials(protocol), text);
  const match = material ? undefined : findInstance(instancesIn(protocol), text);
  return material?.id ?? match?.instance.id ?? `name:${nameKey(text)}`;
}

export function plateMaterialOf(
  plateMap: PlateMap,
  plateMaps: readonly PlateMap[],
  materials: readonly MaterialItem[]
): MaterialItem | undefined {
  const title = normalizeMaterialKey(plateMap.title);
  const plates = materials.filter(
    material => material.type === 'Plate' && normalizeMaterialKey(material.name)
  );
  const named = plates
    .filter(material => title.includes(normalizeMaterialKey(material.name)))
    .sort((a, b) => normalizeMaterialKey(b.name).length - normalizeMaterialKey(a.name).length)[0];
  if (named) return named;
  return plateMaps.length === 1 && plates.length === 1 ? plates[0] : undefined;
}

export function linkOwner(
  protocol: Pick<Protocol, 'materials'>,
  holder: { links?: readonly MaterialLink[] } | undefined,
  text: string
): string {
  const target = namedTarget(protocol, holder, text);
  return target ? (target.instance ?? target.material).id : ownerNamed(protocol, text);
}

export function linkOwners(
  protocol: Pick<Protocol, 'materials'>,
  holder: { links?: readonly MaterialLink[] } | undefined,
  text: string
): string[] {
  const target = namedTarget(protocol, holder, text);
  return target?.instance
    ? [target.instance.id, target.material.id]
    : [linkOwner(protocol, holder, text)];
}
