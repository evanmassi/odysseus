import { produce } from 'immer';

import { calculateBoard } from '../formulas/boardCalculation';
import { collectBoardNames } from '../formulas/boardNames';
import { nameUsage, usageSummary } from '../formulas/nameUsage';
import { linkReferences } from '../formulas/referenceLinks';
import everyCardSample from '../protocolFile/fixtures/everyCard.json';
import { readProtocolFile } from '../protocolFile/protocolFile';

const protocol = readProtocolFile(JSON.stringify(everyCardSample));
const boardOf = (shown: typeof protocol) => calculateBoard(collectBoardNames(shown));

describe('a value quoted in a note', () => {
  it('counts the note as a use', () => {
    const usage = nameUsage(protocol, boardOf(protocol), ['value-well']).get('value-well');
    expect(usage?.noteCount).toBe(1);
    expect(usageSummary(usage ?? { steps: [], calculationCount: 0, noteCount: 0 })).toContain(
      '1 note'
    );
  });

  it('follows the value when it is renamed', () => {
    const renamed = produce(protocol, draft => {
      const value = draft.values.items.find(item => item.id === 'value-well');
      if (value && 'name' in value) value.name = 'Well volume';
    });
    const linked = produce(renamed, draft => linkReferences(draft, boardOf(renamed)));
    const quotes = linked.notes[0].body.flatMap(part =>
      part.runs.flatMap(run => (run.kind === 'reference' ? [run] : []))
    );
    expect(quotes).toEqual([{ kind: 'reference', name: 'Well volume', id: 'value-well' }]);
  });
});
