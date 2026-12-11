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

interface WaitingLookup {
  resolve: (matches: ReferenceMatch[]) => void;
  reject: (error: Error) => void;
}

const waiting = new Map<number, WaitingLookup>();
let worker: Worker | undefined;
let lastRequest = 0;

function stopListWorker(): void {
  worker?.terminate();
  worker = undefined;
  for (const { reject } of waiting.values()) reject(new Error('The list worker broke'));
  waiting.clear();
}

function listWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./referenceLists.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<{ id: number; matches?: ReferenceMatch[] }>) => {
    const lookup = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.matches) lookup?.resolve(data.matches);
    else lookup?.reject(new Error('The reference lists are not on this computer yet'));
  };
  worker.onerror = stopListWorker;
  worker.onmessageerror = stopListWorker;
  worker.postMessage({ type: 'load', files: LIST_FILES });
  void navigator.storage?.persist?.();
  return worker;
}

export class ReferenceListService {
  static lookup(keys: readonly string[]): Promise<ReferenceMatch[]> {
    return new Promise((resolve, reject) => {
      lastRequest += 1;
      waiting.set(lastRequest, { resolve, reject });
      listWorker().postMessage({ type: 'lookup', id: lastRequest, keys });
    });
  }
}
