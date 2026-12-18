import { render } from '@testing-library/react';

import { SHAPE_PARTS } from '../../../../utils/plateMap/labwareShapes';

import { WorkbenchDilutionStripPreview } from './WorkbenchDilutionStripPreview';

import type { DilutionPrep } from '../../../../utils/dilutions/dilutionPrep';

const bodyOf = (shape: 'conical15' | 'conical50') => {
  const body = SHAPE_PARTS[shape].find(part => part.role === 'body');
  if (!body || !('path' in body)) throw new Error(`no body for ${shape}`);
  return body.path;
};

const oneTube = (
  microliters: number,
  volume: string
): Extract<DilutionPrep, { kind: 'ready' }> => ({
  kind: 'ready',
  isCellsPerWell: false,
  roundTo: { own: '', inherited: '5' },
  shared: {} as Extract<DilutionPrep, { kind: 'ready' }>['shared'],
  summary: '',
  strength: '4×',
  finalLabel: 'Final conc.',
  workingLabel: 'Working conc. (4×)',
  points: [
    {
      point: 1,
      wells: 24,
      volume,
      microliters,
      level: 1,
      drugs: [{ final: '1 µg/mL', workingConc: '4 µg/mL' }],
    },
  ],
  platePoints: undefined,
  isUneven: false,
  transferText: '',
  drugs: [
    {
      key: 'cpi',
      subject: 'CPI',
      color: '#6fa8e8',
      stock: { kind: 'undiluted' },
      stockText: '1 µL',
      stockShown: 'undiluted',
    },
  ],
  notes: [],
  warnings: [],
});

const drawn = (microliters: number, volume: string) => {
  const { container } = render(
    <WorkbenchDilutionStripPreview prep={oneTube(microliters, volume)} svgId="strip" />
  );
  const bodies = [...container.querySelectorAll(':not(clipPath) > g > path')].map(path =>
    path.getAttribute('d')
  );
  return {
    hasConical15: bodies.includes(bodyOf('conical15')),
    hasConical50: bodies.includes(bodyOf('conical50')),
    hasMicrotube: !!container.querySelector('rect[mask="url(#strip-tube-outline)"]'),
  };
};

describe('the tube a volume is drawn in', () => {
  it('fits the tube to the volume: 1.5 mL, then 15 mL, then 50 mL', () => {
    expect(drawn(495, '495 µL')).toEqual({
      hasConical15: false,
      hasConical50: false,
      hasMicrotube: true,
    });
    expect(drawn(13200, '13.2 mL')).toEqual({
      hasConical15: true,
      hasConical50: false,
      hasMicrotube: false,
    });
    expect(drawn(30000, '30 mL')).toEqual({
      hasConical15: false,
      hasConical50: true,
      hasMicrotube: false,
    });
  });
});
