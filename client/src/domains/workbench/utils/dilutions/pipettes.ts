import { shortNumber } from '../formulas/quantities';

interface Pipette {
  min: number;
  max: number;
  step: number;
}

export type PipetteUse = 'stock' | 'series';

const EPSILON = 1e-9;

const PIPETTES: Readonly<Record<PipetteUse, readonly Pipette[]>> = {
  stock: [
    { min: 0.1, max: 2, step: 0.002 },
    { min: 0.5, max: 10, step: 0.02 },
    { min: 2, max: 20, step: 0.02 },
    { min: 10, max: 100, step: 0.2 },
    { min: 20, max: 200, step: 0.2 },
    { min: 100, max: 1000, step: 2 },
  ],
  series: [
    { min: 0.5, max: 10, step: 0.02 },
    { min: 2, max: 20, step: 0.02 },
    { min: 5, max: 50, step: 0.05 },
    { min: 10, max: 100, step: 0.2 },
    { min: 20, max: 200, step: 0.2 },
    { min: 20, max: 300, step: 0.5 },
    { min: 100, max: 1200, step: 2 },
  ],
};

export const pipetteFor = (use: PipetteUse, volume: number): Pipette | undefined =>
  PIPETTES[use].find(pipette => volume >= pipette.min - EPSILON && volume <= pipette.max + EPSILON);

const dialDigits = ({ step }: Pipette) => (step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0);

export const dialNumber = (pipette: Pipette | undefined, volume: number) =>
  pipette ? String(Number(volume.toFixed(dialDigits(pipette)))) : shortNumber(volume);
