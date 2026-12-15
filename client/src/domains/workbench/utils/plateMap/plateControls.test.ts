import { indicatorColorOf, type Protocol } from '@odysseus/shared-schemas';

import { plateMapWith } from './fixtures/plateMaps';
import { controlAt, controlSuggestions, renameControl, setWellsControl } from './plateControls';
import { forgetUnusedControls } from './plateEditEffects';

const drugPlate = () =>
  plateMapWith({
    id: 'map',
    plates: [{ id: 'p', labware: '96', name: '' }],
    lines: [
      {
        id: 'drug',
        name: 'Drug',
        role: 'fill',
        values: [{ id: 'a', text: 'Drug A', color: '#92bf86' }],
      },
    ],
    samples: { 'p:A1': { drug: { valueId: 'a' } }, 'p:A2': { drug: { valueId: 'a' } } },
  });

const protocolWith = (...plateMaps: Array<ReturnType<typeof plateMapWith>>) =>
  ({ controls: [], plateMaps }) as Pick<Protocol, 'controls' | 'plateMaps'>;

const name = (protocol: Pick<Protocol, 'controls' | 'plateMaps'>, key: string) =>
  controlAt(protocol.controls, protocol.plateMaps[0], key)?.name;

describe('naming wells a control', () => {
  it('makes one control for them, colored unlike any line or other control', () => {
    const protocol = protocolWith(drugPlate());
    const [plate] = protocol.plateMaps;
    setWellsControl(protocol, plate, ['p:B1'], 'Unstimulated');
    setWellsControl(protocol, plate, ['p:B2', 'p:B3'], 'Vehicle');
    expect([name(protocol, 'p:B1'), name(protocol, 'p:B2'), name(protocol, 'p:B3')]).toEqual([
      'Unstimulated',
      'Vehicle',
      'Vehicle',
    ]);
    const lineColor = indicatorColorOf(plate, plate.lines[0].values[0]);
    const colors = protocol.controls.map(control => control.color);
    expect(new Set([lineColor, ...colors]).size).toBe(3);
  });

  it('skips a color that looks like one a line already shows', () => {
    const plate = drugPlate();
    plate.lines[0].values.push({ id: 'b', text: 'Drug B', color: '#5cc8bd' });
    plate.samples['p:A3'] = { drug: { valueId: 'b' } };
    const protocol = protocolWith(plate);
    setWellsControl(protocol, plate, ['p:B1'], 'Unstimulated');
    expect(protocol.controls[0].color).toBe('#d6aa64');
  });

  it('renames the control while it is typed, keeping its color', () => {
    const protocol = protocolWith(drugPlate());
    const [plate] = protocol.plateMaps;
    for (const typed of ['U', 'Un', 'Unstim']) setWellsControl(protocol, plate, ['p:B1'], typed);
    expect(protocol.controls).toHaveLength(1);
    expect(protocol.controls[0].name).toBe('Unstim');
  });

  it('joins the control that already has the name, and the emptied one is forgotten', () => {
    const protocol = protocolWith(drugPlate());
    const [plate] = protocol.plateMaps;
    setWellsControl(protocol, plate, ['p:B1'], 'Vehicle');
    setWellsControl(protocol, plate, ['p:C1'], 'Vehic');
    setWellsControl(protocol, plate, ['p:C1'], 'vehicle');
    forgetUnusedControls(protocol as Protocol);
    expect(protocol.controls.map(control => control.name)).toEqual(['Vehicle']);
    expect(plate.control['p:C1']).toBe(plate.control['p:B1']);
  });

  it('gives wells sharing a control with others a control of their own when renamed', () => {
    const protocol = protocolWith(drugPlate());
    const [plate] = protocol.plateMaps;
    setWellsControl(protocol, plate, ['p:B1', 'p:B2'], 'Vehicle');
    setWellsControl(protocol, plate, ['p:B2'], 'Vehicle high');
    expect([name(protocol, 'p:B1'), name(protocol, 'p:B2')]).toEqual(['Vehicle', 'Vehicle high']);
  });

  it('stops being a control once its name is emptied', () => {
    const protocol = protocolWith(drugPlate());
    const [plate] = protocol.plateMaps;
    setWellsControl(protocol, plate, ['p:B1', 'p:B2'], 'Vehicle');
    setWellsControl(protocol, plate, ['p:B1', 'p:B2'], '');
    forgetUnusedControls(protocol as Protocol);
    expect(plate.control).toEqual({});
    expect(protocol.controls).toEqual([]);
  });
});

describe('renaming a control', () => {
  it('renames it on every plate, and joins one that already has the new name', () => {
    const protocol = protocolWith(drugPlate(), { ...drugPlate(), id: 'other' });
    const [plate, other] = protocol.plateMaps;
    setWellsControl(protocol, plate, ['p:B1'], 'Unstim');
    setWellsControl(protocol, other, ['p:B1'], 'Unstim');
    setWellsControl(protocol, other, ['p:C1'], 'No stim');
    renameControl(protocol, protocol.controls[0].id, 'Unstimulated');
    expect(protocol.controls[0].name).toBe('Unstimulated');
    renameControl(protocol, protocol.controls[1].id, 'unstimulated');
    expect(other.control['p:C1']).toBe(plate.control['p:B1']);
  });
});

describe('control names offered', () => {
  it('says where each comes from and leaves out the one typed', () => {
    const protocol = protocolWith(drugPlate(), { ...drugPlate(), id: 'other' });
    const [plate, other] = protocol.plateMaps;
    setWellsControl(protocol, plate, ['p:B1'], 'Vehicle');
    setWellsControl(protocol, other, ['p:B1'], 'Unstimulated');
    const memory = { controlNames: { nodrug: 'No drug', vehicle: 'vehicle' } };
    const shown = { keys: new Set(['p:B1']), hint: 'on this plate' };
    const offered = (typed: string) =>
      controlSuggestions(
        { ...protocol, plateMaps: [plate, { ...other, control: {} }] },
        memory,
        shown,
        typed
      );
    expect(offered('').map(({ text, hint }) => `${text} · ${hint}`)).toEqual([
      'Vehicle · on this plate',
      'Unstimulated · in this protocol',
      'No drug · used before',
    ]);
    expect(offered('vehicle')).toEqual([]);
    expect(offered('no').map(({ text }) => text)).toEqual(['No drug']);
  });
});
