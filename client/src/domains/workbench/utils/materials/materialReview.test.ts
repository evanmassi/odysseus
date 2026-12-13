import { blankProtocol } from '../protocolFile/blankProtocol';

import { materialFromGuess } from './materialItems';
import { EMPTY_LAB_MEMORY } from './materialMemory';
import {
  commitReviewRows,
  hasMultipleLines,
  pastedLines,
  pastedReviewRows,
  reviewActionLabel,
  reviewRow,
  type MaterialReviewRow,
} from './materialReview';

import type { MaterialKnowledge } from './materialGuesser';
import type { ReferenceMatch } from './referenceLists';
import type { MaterialItem, MaterialsCard, Protocol } from '@odysseus/shared-schemas';

const nothingRemembered: MaterialKnowledge = { knownTypes: new Map(), fluors: [] };

const material = (name: string): MaterialItem =>
  materialFromGuess(
    { group: 'chem', type: 'Chemical', name, values: {}, why: '', source: 'list' },
    EMPTY_LAB_MEMORY
  );

function setup(items: MaterialItem[]): { protocol: Protocol; card: MaterialsCard } {
  const protocol = blankProtocol();
  const card = protocol.cards.find(
    (candidate): candidate is MaterialsCard => candidate.type === 'materials'
  );
  if (!card) throw new Error('blank protocol has no materials block');
  protocol.materials.items = items;
  return { protocol, card };
}

describe('pastedReviewRows', () => {
  it('guesses each pasted line and notes which ones are already listed', () => {
    const existing = material('DMSO');
    const rows = pastedReviewRows(
      pastedLines('DMSO\nHeLa\n\n- 96-well plate'),
      [existing],
      [],
      nothingRemembered,
      EMPTY_LAB_MEMORY
    );
    expect(rows.map(row => row.item.name)).toEqual(['DMSO', 'HeLa', '96-well plate']);
    expect(rows.map(row => row.alreadyListedId)).toEqual([existing.id, undefined, undefined]);
    expect(rows[1].item.type).toBe('Cell line');
  });

  it('flags a repeat within the paste, and adding merges it into the earlier row', () => {
    const lines = pastedLines('PBS\nDPBS\nPBS');
    const rows = pastedReviewRows(lines, [], [], nothingRemembered, EMPTY_LAB_MEMORY);
    expect(rows.map(row => row.alreadyListedId)).toEqual([undefined, undefined, lines[0].id]);
    const { protocol } = setup([]);
    commitReviewRows(protocol, rows);
    expect(protocol.materials.items.map(item => item.name)).toEqual(['PBS', 'DPBS']);
  });

  it('keeps same-named products apart when their source, catalog, RRID or clone differ', () => {
    const lines = pastedLines(
      [
        'Anti-human CD3 (clone CD3-12)\tAbcam\tab255972',
        'Anti-human CD3 (clone OKT3)\tMiltenyi\t130-093-387 (RRID:AB_1036144)',
        'Anti-human CD3',
      ].join('\n')
    );
    const rows = pastedReviewRows(lines, [], [], nothingRemembered, EMPTY_LAB_MEMORY);
    expect(rows.map(row => row.item.name)).toEqual(['hCD3', 'hCD3', 'hCD3']);
    expect(rows.map(row => row.alreadyListedId)).toEqual([undefined, undefined, lines[0].id]);
    const { protocol } = setup([]);
    commitReviewRows(protocol, rows);
    expect(protocol.materials.items.map(item => item.values['rrid'] ?? '')).toEqual([
      '',
      'AB_1036144',
    ]);
  });

  it('keeps a type you chose for a line, and each row keeps its line’s id', () => {
    const [line] = pastedLines('mystery thing\nDMSO');
    const chosen = { ...line, chosenKind: { group: 'media', type: 'Buffer' } };
    const [row] = pastedReviewRows([chosen], [], [], nothingRemembered, EMPTY_LAB_MEMORY);
    expect(row).toMatchObject({
      item: { id: line.id, group: 'media', type: 'Buffer' },
      why: 'set by you',
      isCorrected: true,
    });
  });

  it('reads a line as the type you chose before filling it, keeping its conjugate and clone', () => {
    const filedAsOther: MaterialKnowledge = {
      ...nothingRemembered,
      knownTypes: new Map([['cd4bv421', { group: 'unsorted', type: 'Other' }]]),
    };
    const [line] = pastedLines('Name\tClone\nCD4 BV421\tRPA-T4');
    const chosen = { ...line, chosenKind: { group: 'ab', type: 'Antibody' } };
    const [row] = pastedReviewRows([chosen], [], [], filedAsOther, EMPTY_LAB_MEMORY);
    expect(row.item.values).toMatchObject({ conjugate: 'BV421', clone: 'RPA-T4' });
    expect(row.why).toBe('set by you');
  });

  it('fills a pasted cell line from the big lists once their matches arrive', () => {
    const hela: ReferenceMatch = {
      id: 'CVCL_0030',
      name: 'HeLa',
      facts: { species: 'Homo sapiens', tissue: 'Uterus|cervix' },
      key: 'hela',
      list: 'cellosaurus',
    };
    const known = { ...nothingRemembered, referenceMatches: new Map([['hela', [hela]]]) };
    const [row] = pastedReviewRows(pastedLines('HeLa\nDMSO'), [], [], known, EMPTY_LAB_MEMORY);
    expect(row.item.values).toMatchObject({
      rrid: 'CVCL_0030',
      'tissue-of-origin': 'Uterus; cervix',
    });
  });

  it('only treats text with more than one line as a list', () => {
    expect(hasMultipleLines('HeLa\n')).toBe(false);
    expect(hasMultipleLines('HeLa\nDMSO')).toBe(true);
  });
});

describe('reviewActionLabel', () => {
  const row = (isAlreadyListed: boolean, isKeptBoth = false): MaterialReviewRow => ({
    item: material('x'),
    why: '',
    alreadyListedId: isAlreadyListed ? 'dupe' : undefined,
    isSetAside: false,
    isKeptBoth,
    isCorrected: false,
  });

  it('counts additions and merges', () => {
    expect(reviewActionLabel([row(false)])).toBe('Add 1 material');
    expect(reviewActionLabel([row(false), row(true), row(true, true)])).toBe(
      'Add 2 materials, merge 1'
    );
    expect(reviewActionLabel([row(true)])).toBe('Merge 1');
  });
});

describe('commitReviewRows', () => {
  it('merges into the material already listed, adds the rest and unfolds their group', () => {
    const existing = material('DMSO');
    const { protocol, card } = setup([existing]);
    card.foldedGroups = ['chem'];
    const typed = material('dmso');
    typed.values['source'] = 'Sigma';
    const fresh = material('Ethanol');
    const ids = commitReviewRows(protocol, [
      reviewRow(protocol.materials.items, protocol.keptBoth, typed, ''),
      reviewRow(protocol.materials.items, protocol.keptBoth, fresh, ''),
    ]);
    expect(ids).toEqual([existing.id, fresh.id]);
    expect(protocol.materials.items.map(item => item.name)).toEqual(['DMSO', 'Ethanol']);
    expect(protocol.materials.items[0].values['source']).toBe('Sigma');
    expect(card.foldedGroups).toEqual([]);
  });

  it('brings back a material set aside, with only its empty fields filled from the paste', () => {
    const setAside = { ...material('DMSO'), isSetAside: true };
    setAside.values['purity'] = '99.5%';
    const { protocol, card } = setup([setAside]);
    card.foldedGroups = ['chem'];
    const rows = pastedReviewRows(
      pastedLines('Name\tCatalog\nDMSO\tD2650\nDMSO\tD2650'),
      protocol.materials.items,
      protocol.keptBoth,
      nothingRemembered,
      EMPTY_LAB_MEMORY
    );
    expect(rows.map(row => [row.alreadyListedId, row.isSetAside])).toEqual([
      [setAside.id, true],
      [setAside.id, false],
    ]);
    expect(reviewActionLabel(rows)).toBe('Restore 1, merge 1');
    expect(commitReviewRows(protocol, rows)).toEqual([setAside.id]);
    expect(protocol.materials.items).toMatchObject([
      { id: setAside.id, isSetAside: false, values: { purity: '99.5%', catalog: 'D2650' } },
    ]);
    expect(card.foldedGroups).toEqual([]);
  });

  it('merges into the listed one when the same name is also set aside', () => {
    const setAside = { ...material('DMSO'), isSetAside: true };
    const listed = material('DMSO');
    const row = reviewRow([setAside, listed], [], material('DMSO'), '');
    expect([row.alreadyListedId, row.isSetAside]).toEqual([listed.id, false]);
    const kept = reviewRow([setAside, listed], ['dmso'], material('DMSO'), '');
    expect([kept.alreadyListedId, kept.isSetAside]).toEqual([setAside.id, true]);
  });

  it('keeps both on request and remembers the name so it is not flagged again', () => {
    const { protocol } = setup([material('DMSO')]);
    const typed = material('DMSO');
    commitReviewRows(protocol, [
      { ...reviewRow(protocol.materials.items, protocol.keptBoth, typed, ''), isKeptBoth: true },
    ]);
    expect(protocol.materials.items).toHaveLength(2);
    expect(protocol.keptBoth).toEqual(['dmso']);
    expect(
      reviewRow(protocol.materials.items, protocol.keptBoth, material('DMSO'), '').alreadyListedId
    ).toBeUndefined();
  });

  it('adds a row whose already listed match was removed in the meantime', () => {
    const existing = material('DMSO');
    const { protocol } = setup([existing]);
    const row = reviewRow(protocol.materials.items, protocol.keptBoth, material('DMSO'), '');
    protocol.materials.items = [];
    commitReviewRows(protocol, [row]);
    expect(protocol.materials.items).toHaveLength(1);
  });
});
