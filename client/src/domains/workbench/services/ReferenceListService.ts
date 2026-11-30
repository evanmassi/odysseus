import cellosaurusFile from '../assets/reference-lists/cellosaurus.tsv.gz?url';
import chebiFile from '../assets/reference-lists/chebi.tsv.gz?url';
import hgncFile from '../assets/reference-lists/hgnc.tsv.gz?url';
import mgiFile from '../assets/reference-lists/mgi.tsv.gz?url';

import type { ReferenceList, ReferenceMatch } from '../utils/materials/referenceLists';

const LIST_FILES: Record<ReferenceList, string> = {
  cellosaurus: new URL(cellosaurusFile, location.href).href,
  chebi: new URL(chebiFile, location.href).href,
  hgnc: new URL(hgncFile, location.href).href,
  mgi: new URL(mgiFile, location.href).href,
};

const waiting = new Map<number, (matches: ReferenceMatch[]) => void>();
let worker: Worker | undefined;
let lastRequest = 0;

function listWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./referenceLists.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<{ id: number; matches: ReferenceMatch[] }>) => {
    waiting.get(data.id)?.(data.matches);
    waiting.delete(data.id);
  };
  worker.postMessage({ type: 'load', files: LIST_FILES });
  void navigator.storage?.persist?.();
  return worker;
}

export class ReferenceListService {
  static lookup(keys: readonly string[]): Promise<ReferenceMatch[]> {
    return new Promise(resolve => {
      lastRequest += 1;
      waiting.set(lastRequest, resolve);
      listWorker().postMessage({ type: 'lookup', id: lastRequest, keys });
    });
  }
}
