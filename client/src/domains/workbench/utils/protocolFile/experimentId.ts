import type { Protocol } from '@odysseus/shared-schemas';

const idPart = (text: string) =>
  text
    .trim()
    .replace(/[\\/:*?"<>|_.]+/g, '-')
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');

export function experimentId(
  protocol: Pick<Protocol, 'title' | 'descriptor' | 'runNumber' | 'runOn'>
): string {
  const run = idPart(protocol.runNumber).replace(/^R/i, '');
  return [
    protocol.runOn.from.replace(/-/g, ''),
    idPart(protocol.title) || 'Untitled',
    idPart(protocol.descriptor),
    run && `R${run}`,
  ]
    .filter(Boolean)
    .join('_');
}
