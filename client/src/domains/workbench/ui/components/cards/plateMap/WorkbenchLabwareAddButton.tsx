import {
  labwareLabelInGroup,
  labwareOf,
  type LabwareType,
} from '../../../../utils/plateMap/labwareCatalog';

import { WorkbenchLabwareShape } from './WorkbenchLabwareShape';

import type { PartRole } from '../../../../utils/plateMap/labwareShapes';

interface WorkbenchLabwareAddButtonProps {
  type: LabwareType;
  onAdd: () => void;
}

const PICTURE_PART_CLASSES: Readonly<Record<PartRole, string>> = {
  cap: 'fill-primary/30 stroke-primary [stroke-width:1.2]',
  body: 'fill-none stroke-primary [stroke-width:1.4]',
  rim: 'fill-none stroke-primary/50 [stroke-dasharray:3_3] [stroke-width:1]',
};

const PLATE_PICTURE = { width: 60, height: 40, inset: 4 };
const MOST_COLUMNS_OUTLINED = 12;
const OUTLINED_WELL_SHARE = 0.72;
const DOTTED_WELL_SHARE = 0.5;

function wellGrid(rows: number, cols: number) {
  const { width, height, inset } = PLATE_PICTURE;
  const fit = Math.min((width - inset * 2) / cols, (height - inset * 2) / rows);
  if (cols <= MOST_COLUMNS_OUTLINED) {
    const well = fit * OUTLINED_WELL_SHARE;
    const margin = (fit - well) / 2;
    return {
      isDotted: false,
      cell: fit,
      well,
      left: (width - fit * cols) / 2 + margin,
      top: (height - fit * rows) / 2 + margin,
    };
  }
  const cell = Math.floor(fit);
  return {
    isDotted: true,
    cell,
    well: cell * DOTTED_WELL_SHARE,
    left: Math.round((width - cell * cols) / 2),
    top: Math.round((height - cell * rows) / 2),
  };
}

function PlatePicture({ rows, cols }: { rows: number; cols: number }) {
  const { width, height } = PLATE_PICTURE;
  const { isDotted, cell, well, left, top } = wellGrid(rows, cols);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden>
      <rect
        x={0.5}
        y={0.5}
        width={width - 1}
        height={height - 1}
        className="fill-none stroke-primary [stroke-width:1.2]"
      />
      {Array.from({ length: rows * cols }, (_, index) => (
        <rect
          key={index}
          x={left + (index % cols) * cell}
          y={top + Math.floor(index / cols) * cell}
          width={well}
          height={well}
          shapeRendering={isDotted ? 'crispEdges' : undefined}
          className={isDotted ? 'fill-primary/80' : 'fill-none stroke-primary [stroke-width:0.8]'}
        />
      ))}
    </svg>
  );
}

export function WorkbenchLabwareAddButton({ type, onAdd }: WorkbenchLabwareAddButtonProps) {
  const labware = labwareOf(type);
  return (
    <button
      type="button"
      aria-label={labware.label}
      className="flex w-20 flex-col items-center gap-1.5 border border-line-soft px-1 pb-1.5 pt-2 text-caption text-foreground transition-colors hover:border-primary/60 hover:bg-primary/5"
      onClick={onAdd}
    >
      <span className="flex h-12 items-center justify-center">
        {'rows' in labware ? (
          <PlatePicture rows={labware.rows} cols={labware.cols} />
        ) : (
          <WorkbenchLabwareShape
            shape={labware.shape}
            className="h-11 w-auto"
            lookOf={part => ({ className: PICTURE_PART_CLASSES[part.role] })}
          />
        )}
      </span>
      {labwareLabelInGroup(type)}
    </button>
  );
}
