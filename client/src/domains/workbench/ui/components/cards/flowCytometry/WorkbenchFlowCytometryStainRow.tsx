import { Fragment, type CSSProperties } from 'react';

import { X } from 'lucide-react';

import { Tooltip, type SelectOption } from '@shared/ui';

import { useShowTarget } from '../../../../hooks/useShowTarget';
import { dilutionFactor } from '../../../../utils/flowCytometry/flowCytometryPanel';
import { markerAmount, reagentUnit } from '../../../../utils/flowCytometry/markerAmount';
import { RATIO_NOTATION } from '../../../../utils/formulas/quantities';
import { REAGENT_UNITS } from '../../../../utils/materials/materialCatalog';
import { WorkbenchAmountField } from '../../board/WorkbenchAmountField';
import { WorkbenchMaterialSelector } from '../../board/WorkbenchMaterialSelector';
import { TREE_BRANCH_INDENT, WorkbenchTreeRail } from '../../board/WorkbenchTreeRail';

import {
  FLOW_CYTOMETRY_CELL,
  FLUOR_SQUARE,
  HOVER_ROW,
  stepColor,
} from './flowCytometryTableStyles';
import { WorkbenchFlowCytometryStainingSelector } from './WorkbenchFlowCytometryStainingSelector';
import { WorkbenchFlowCytometryTextCell } from './WorkbenchFlowCytometryTextCell';

import type { FlowCytometryActions } from './useFlowCytometryActions';
import type {
  MarkerColumn,
  StainBranch,
} from '../../../../utils/flowCytometry/flowCytometryStains';
import type { StainedPlace } from '../../../../utils/plateMap/stainSide';
import type { MaterialItem, Stain } from '@odysseus/shared-schemas';

interface WorkbenchFlowCytometryStainRowProps {
  stain: Stain;
  branches: readonly StainBranch[];
  columns: readonly MarkerColumn[];
  places: readonly StainedPlace[];
  materials: ReadonlyMap<string, MaterialItem>;
  goneFromMaterials: (materialId: string) => string;
  materialOptions: SelectOption[];
  stainings: readonly string[];
  actions: FlowCytometryActions;
}

const REMOVE_BUTTON = 'text-muted-foreground hover:text-danger-text';
const BRANCH_RAIL_LEFT = 14;
const UNIT_OPTIONS: SelectOption[] = REAGENT_UNITS.map(unit => ({
  value: unit,
  label: unit === 'µL' ? 'µL per test' : unit,
}));
const STEP_LABEL =
  'block text-label-xs font-semibold uppercase tracking-wide text-[color:var(--step)]';

export function WorkbenchFlowCytometryStainRow({
  stain,
  branches,
  columns,
  places,
  materials,
  goneFromMaterials,
  materialOptions,
  stainings,
  actions,
}: WorkbenchFlowCytometryStainRowProps) {
  const showTarget = useShowTarget();
  const stainName = stain.name.trim() || 'this stain';
  const isTree = branches.length > 1;
  const inBranches = new Set(branches.flatMap(branch => [...branch.rowIds]));

  const tick = (column: MarkerColumn, isOffered: boolean) => {
    const rowId = column.marker.row.id;
    const isIn = stain.markerIds.includes(rowId);
    return (
      <td
        key={rowId}
        className="bg-[color-mix(in_srgb,var(--laser)_4%,transparent)] p-0 text-center"
        style={{ '--laser': column.laserColor } as CSSProperties}
      >
        {isOffered ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={isIn}
            aria-label={`${column.label} in ${stainName}`}
            className="grid h-7 w-full place-items-center hover:bg-foreground/[0.06]"
            onClick={() => actions.toggleStainMarker(stain.id, rowId)}
          >
            <span
              aria-hidden
              className={`${FLUOR_SQUARE} h-3 w-3 ${
                isIn ? '' : 'outline outline-1 -outline-offset-1 outline-muted-foreground/40'
              }`}
              style={isIn ? { backgroundColor: column.color } : undefined}
            />
          </button>
        ) : (
          <span aria-hidden className="text-muted-foreground/30">
            ·
          </span>
        )}
      </td>
    );
  };

  const reagents = (plus: Stain['plus'], ownStaining: string | undefined) => {
    const usedHere = new Set(plus.map(entry => entry.materialId));
    return (
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {plus.map(entry => {
          const material = materials.get(entry.materialId);
          const name = material?.name.trim() ?? goneFromMaterials(entry.materialId);
          const unit = reagentUnit(entry, material);
          const fallback = material && markerAmount(material);
          return (
            <span key={entry.id} data-focus-item className="inline-flex items-center gap-1.5">
              <span>{name}</span>
              <WorkbenchFlowCytometryStainingSelector
                value={entry.staining}
                stainings={stainings}
                label={`Staining of ${name} in ${stainName}`}
                onPick={staining => actions.setPlusStaining(stain.id, entry.id, staining)}
              />
              <WorkbenchAmountField
                size="inline"
                value={entry.amount ?? ''}
                unit={unit}
                unitOptions={UNIT_OPTIONS}
                placeholder={fallback?.unit === unit ? fallback.value : undefined}
                label={`Amount of ${name} in ${stainName}`}
                onValueChange={value =>
                  actions.setPlusAmount(
                    stain.id,
                    entry.id,
                    unit === RATIO_NOTATION ? dilutionFactor(value) : value
                  )
                }
                onUnitChange={next => actions.setPlusUnit(stain.id, entry.id, next)}
              />
              <Tooltip content="Remove from this stain">
                <button
                  type="button"
                  aria-label={`Remove ${name} from ${stainName}`}
                  className={REMOVE_BUTTON}
                  onClick={() => actions.removePlus(stain.id, entry.id)}
                >
                  <X aria-hidden className="h-3 w-3" />
                </button>
              </Tooltip>
            </span>
          );
        })}
        <WorkbenchMaterialSelector
          label="+ Add"
          newLabel="New material…"
          example="Fc block"
          options={materialOptions.filter(option => !usedHere.has(String(option.value)))}
          onPick={materialId => actions.addPlus(stain.id, materialId, ownStaining)}
          onCreate={(text, known) => actions.createPlus(stain.id, text, ownStaining, known)}
        />
      </span>
    );
  };

  return (
    <Fragment>
      <tr data-focus-item className={HOVER_ROW}>
        <td className={FLOW_CYTOMETRY_CELL}>
          <WorkbenchFlowCytometryTextCell
            value={stain.name}
            label="Stain name"
            placeholder="Stain name"
            className="font-semibold"
            onChange={name => actions.renameStain(stain.id, name)}
          />
        </td>
        {columns.map(column => tick(column, !isTree || !inBranches.has(column.marker.row.id)))}
        <td className={FLOW_CYTOMETRY_CELL}>
          {!isTree && reagents(stain.plus, branches[0]?.step)}
        </td>
        <td className={`${FLOW_CYTOMETRY_CELL} text-right`}>
          {places.length ? (
            <span className="inline-flex flex-wrap justify-end gap-x-2">
              {places.map(place => (
                <button
                  key={`${place.plateMapId}:${place.name}`}
                  type="button"
                  className="whitespace-nowrap hover:text-primary"
                  onClick={() => showTarget({ type: 'plateMap', shows: place.plateMapId })}
                >
                  {place.name} · {place.count}
                </button>
              ))}
            </span>
          ) : (
            <span className="text-warning-text">not placed</span>
          )}
        </td>
        <td className={`${FLOW_CYTOMETRY_CELL} w-px px-2`}>
          <Tooltip content="Remove this stain">
            <button
              type="button"
              aria-label={`Remove ${stainName}`}
              className={`${REMOVE_BUTTON} opacity-0 focus-visible:opacity-100 group-hover:opacity-100`}
              onClick={() => actions.removeStain(stain.id)}
            >
              <X aria-hidden className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </td>
      </tr>
      {isTree &&
        branches.map((branch, at) => (
          <tr
            key={branch.step}
            className={HOVER_ROW}
            style={{ '--step': stepColor(branch.step) } as CSSProperties}
          >
            <td className={`${FLOW_CYTOMETRY_CELL} relative`}>
              <WorkbenchTreeRail
                place={at === branches.length - 1 ? 'end' : 'middle'}
                color={stepColor(branch.step)}
                left={BRANCH_RAIL_LEFT}
              />
              <span
                className={STEP_LABEL}
                style={{ paddingLeft: BRANCH_RAIL_LEFT + TREE_BRANCH_INDENT }}
              >
                {branch.step}
              </span>
            </td>
            {columns.map(column => tick(column, branch.rowIds.has(column.marker.row.id)))}
            <td className={FLOW_CYTOMETRY_CELL}>{reagents(branch.plus, branch.step)}</td>
            <td className={FLOW_CYTOMETRY_CELL} />
            <td className={FLOW_CYTOMETRY_CELL} />
          </tr>
        ))}
    </Fragment>
  );
}
