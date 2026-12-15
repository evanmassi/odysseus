import { plateMapWith } from './fixtures/plateMaps';
import { sheetOf, plateMapTabs } from './plateMapTabs';
import { copyWells, keysInRect, movedPoint, pasteTargets, pasteWells } from './wellSelection';

const plateMap = plateMapWith({
  plates: [{ id: 'p', labware: '6', name: '' }],
  samples: { 'p:A1': { drug: { valueId: 'x' } }, 'p:A2': { drug: { valueId: 'y' } } },
  stain: { 'p:A1': 'full' },
});
const sheet = sheetOf(plateMap, plateMapTabs(plateMap)[0]);

describe('well selection', () => {
  it('picks every well in the rectangle between two corners, either way round', () => {
    expect(keysInRect(sheet, { row: 1, col: 2 }, { row: 0, col: 1 })).toEqual([
      'p:A2',
      'p:A3',
      'p:B2',
      'p:B3',
    ]);
  });

  it('keeps the cursor on the plate', () => {
    expect(movedPoint(sheet, { row: 1, col: 2 }, 1, 1, false)).toEqual({ row: 1, col: 2 });
    expect(movedPoint(sheet, { row: 0, col: 0 }, 0, -1, false)).toEqual({ row: 0, col: 0 });
  });

  it('pastes copied wells and their stains in the same layout from the top-left of the new selection', () => {
    const copied = copyWells(plateMap, [], sheet, new Set(['p:A1', 'p:A2']));
    const targets = pasteTargets(sheet, copied.wells, new Set(['p:B2']));
    expect(targets).toEqual([
      { key: 'p:B2', lines: { drug: { valueId: 'x' } }, stainId: 'full' },
      { key: 'p:B3', lines: { drug: { valueId: 'y' } }, stainId: undefined },
    ]);
  });

  it("pastes a well's control with it, and takes it off a well pasted over with none", () => {
    const card = plateMapWith({ ...plateMap, control: { 'p:A2': 'vehicle', 'p:B2': 'vehicle' } });
    const vehicle = { id: 'vehicle', name: 'Vehicle', color: '#62b8b0' };
    const copied = copyWells(card, [vehicle], sheet, new Set(['p:A1', 'p:A2']));
    pasteWells(
      card,
      { series: {}, controls: [vehicle] },
      copied,
      pasteTargets(sheet, copied.wells, new Set(['p:B2']))
    );
    expect(card.control).toEqual({ 'p:A2': 'vehicle', 'p:B3': 'vehicle' });
  });

  it('brings back a copied control dropped before pasting, or joins one named the same', () => {
    const vehicle = { id: 'vehicle', name: 'Vehicle', color: '#62b8b0' };
    const pasteInto = (controls: Array<typeof vehicle>) => {
      const card = plateMapWith({ ...plateMap, control: { 'p:A2': 'vehicle' } });
      const copied = copyWells(card, [vehicle], sheet, new Set(['p:A2']));
      card.control = {};
      const protocol = { series: {}, controls };
      pasteWells(card, protocol, copied, pasteTargets(sheet, copied.wells, new Set(['p:B2'])));
      return { card, protocol };
    };
    const restored = pasteInto([]);
    expect(restored.protocol.controls).toEqual([vehicle]);
    expect(restored.card.control).toEqual({ 'p:B2': 'vehicle' });
    const remade = { id: 'remade', name: 'vehicle', color: '#d6aa64' };
    const joined = pasteInto([remade]);
    expect(joined.protocol.controls).toEqual([remade]);
    expect(joined.card.control).toEqual({ 'p:B2': 'remade' });
  });

  it('drops copied wells that would land off the plate', () => {
    const { wells } = copyWells(plateMap, [], sheet, new Set(['p:A1', 'p:A2']));
    expect(pasteTargets(sheet, wells, new Set(['p:B3'])).map(({ key }) => key)).toEqual(['p:B3']);
  });
});
