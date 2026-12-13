import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { Pencil, X } from 'lucide-react';

import { Button, Tooltip, type SelectOption } from '@shared/ui';

import { useFocusLeave } from '../../../../hooks/useFocusLeave';
import { AMOUNT_FIELD, CONJUGATE_FIELD } from '../../../../utils/materials/materialCatalog';
import { WorkbenchMaterialSelector } from '../../board/WorkbenchMaterialSelector';
import { TREE_BRANCH_INDENT, WorkbenchTreeRail } from '../../board/WorkbenchTreeRail';
import { WorkbenchConjugateField } from '../../fluors/WorkbenchConjugateField';

import {
  FLOW_CYTOMETRY_CELL,
  FLOW_CYTOMETRY_PICK_FIELD,
  FLUOR_SQUARE,
  HOVER_ROW,
  LIT_ROW,
  SUB_LIT_ROW,
  SUB_LIT_ROW_EDGE,
} from './flowCytometryTableStyles';
import { WorkbenchFlowCytometryAmountField } from './WorkbenchFlowCytometryAmountField';
import { WorkbenchFlowCytometryStainingSelector } from './WorkbenchFlowCytometryStainingSelector';
import { WorkbenchFlowCytometryTextCell } from './WorkbenchFlowCytometryTextCell';

import type { FlowCytometryActions } from './useFlowCytometryActions';
import type { PanelMarker } from '../../../../utils/flowCytometry/flowCytometryPanel';
import type { MarkerAmount } from '../../../../utils/flowCytometry/markerAmount';

interface WorkbenchFlowCytometryMarkerRowProps {
  marker: PanelMarker;
  color: string | undefined;
  tone?: string;
  lead?: ReactNode;
  subLead?: ReactNode;
  detectorCell: ReactNode;
  conflictWording: string;
  stainings: readonly string[];
  amounts: readonly StainAmount[];
  secondaryAmounts: readonly StainAmount[];
  secondaryOptions: SelectOption[];
  goneFromMaterials: (materialId: string) => string;
  actions: FlowCytometryActions;
}

export interface StainAmount {
  text?: string;
  problem?: string;
}

const SECONDARY_RAIL_LEFT = 12;
const DETECTOR_CELL_COUNT = 2;
const NAME_COLUMN_COUNT = 4;

const focusInside = (wrapper: HTMLElement | null) =>
  wrapper?.querySelector<HTMLElement>('input, [tabindex="0"]')?.focus();

function AmountCell({
  amount,
  name,
  onChange,
}: {
  amount: MarkerAmount | undefined;
  name: string;
  onChange: (value: string) => void;
}) {
  return (
    <td className={`${FLOW_CYTOMETRY_CELL} text-right font-mono`}>
      {amount ? (
        <WorkbenchFlowCytometryAmountField amount={amount} name={name} onChange={onChange} />
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </td>
  );
}

function AmountCells({ amounts }: { amounts: readonly StainAmount[] }) {
  return (
    <>
      {amounts.map((amount, at) => (
        <td key={at} className={`${FLOW_CYTOMETRY_CELL} text-right`}>
          {amount.text ?? (
            <Tooltip content={amount.problem ?? 'Set a dil.'}>
              <span className="text-muted-foreground">—</span>
            </Tooltip>
          )}
        </td>
      ))}
    </>
  );
}

export function WorkbenchFlowCytometryMarkerRow({
  marker,
  color,
  tone,
  lead,
  subLead,
  detectorCell,
  conflictWording,
  stainings,
  amounts,
  secondaryAmounts,
  secondaryOptions,
  goneFromMaterials,
  actions,
}: WorkbenchFlowCytometryMarkerRowProps) {
  const { row, material, secondary, misplacement } = marker;
  const bestDetectorId = misplacement?.detectorId;
  const [secondaryChange, setSecondaryChange] = useState<'open' | 'finished'>();
  const closeSecondaryChange = () => setSecondaryChange(undefined);
  const leave = useFocusLeave(closeSecondaryChange);
  const changeSecondaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (secondaryChange === 'finished') changeSecondaryRef.current?.focus();
  }, [secondaryChange]);
  const name = [material?.name.trim()].find(Boolean) ?? 'this marker';
  const writeMaterial = (key: string) => (value: string) =>
    material && actions.writeMaterial(material.id, key, value);
  const secondaryMaterial = secondary?.material;
  const secondaryName =
    secondaryMaterial?.name.trim() ??
    (row.secondary ? goneFromMaterials(row.secondary.materialId) : '');

  const secondarySelector = (isChange: boolean) => (
    <WorkbenchMaterialSelector
      label="Secondary"
      newLabel="New secondary…"
      example="SA-PE"
      options={secondaryOptions}
      onPick={materialId => {
        setSecondaryChange('finished');
        actions.setSecondary(row.id, materialId);
      }}
      onCreate={(text, known) => {
        closeSecondaryChange();
        actions.createSecondary(row.id, text, known);
      }}
      onTypingLeft={isChange ? closeSecondaryChange : undefined}
      clear={
        isChange
          ? {
              label: 'No secondary',
              onClear: () => {
                closeSecondaryChange();
                actions.setSecondary(row.id, undefined);
              },
            }
          : undefined
      }
    />
  );

  const mainRow = (
    <tr
      data-focus-item
      className={tone ? `group ${LIT_ROW}` : HOVER_ROW}
      style={tone ? ({ '--row-tone': tone } as CSSProperties) : undefined}
    >
      {lead}
      {detectorCell}
      <td className={FLOW_CYTOMETRY_CELL}>
        <span className="flex items-center gap-2">
          <span
            aria-hidden
            className={FLUOR_SQUARE}
            style={{ backgroundColor: color ?? 'hsl(var(--muted-foreground))' }}
          />
          {material && marker.isFluorEditable ? (
            <span className="inline-edit">
              <WorkbenchConjugateField
                value={marker.fluor}
                label={`Fluor of ${name}`}
                placeholder="Fluor"
                includesOtherConjugates={false}
                inputClassName={`${FLOW_CYTOMETRY_PICK_FIELD} w-28`}
                onChange={writeMaterial(CONJUGATE_FIELD)}
              />
            </span>
          ) : (
            <span>{marker.fluor}</span>
          )}
          {material && !secondary && (
            <span
              className={
                marker.fluorColor
                  ? 'opacity-0 focus-within:opacity-100 group-hover:opacity-100'
                  : ''
              }
            >
              {secondarySelector(false)}
            </span>
          )}
        </span>
        {misplacement && (
          <span className="flex items-center gap-2 text-label-xs text-warning-text">
            {bestDetectorId ? (
              <>
                <Tooltip content={misplacement.text}>
                  <span>Works best on {bestDetectorId}</span>
                </Tooltip>
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label={`Move ${name} to ${bestDetectorId}`}
                  onClick={() => actions.changeRow(row.id, { detectorId: bestDetectorId })}
                >
                  Move
                </Button>
              </>
            ) : (
              <span>{misplacement.text}</span>
            )}
          </span>
        )}
        {marker.sharesDetectorWith.length > 0 && (
          <span className="block text-label-xs text-danger-text">
            {conflictWording} {marker.sharesDetectorWith.join(', ')}
          </span>
        )}
      </td>
      <td className={`${FLOW_CYTOMETRY_CELL} font-semibold`}>
        {material ? (
          <WorkbenchFlowCytometryTextCell
            value={marker.markerName}
            label={`Marker of ${name}`}
            placeholder={material.name}
            className="font-semibold"
            onChange={writeMaterial(marker.markerKey)}
          />
        ) : (
          <span className="font-normal italic text-muted-foreground">
            {goneFromMaterials(row.materialId)}
          </span>
        )}
      </td>
      <td className={FLOW_CYTOMETRY_CELL}>
        {material && (
          <WorkbenchFlowCytometryTextCell
            value={marker.clone}
            label={`Clone of ${name}`}
            placeholder="—"
            onChange={writeMaterial('clone')}
          />
        )}
      </td>
      <td className={FLOW_CYTOMETRY_CELL}>
        {material && (
          <WorkbenchFlowCytometryTextCell
            value={marker.isotype}
            label={`Isotype of ${name}`}
            placeholder="—"
            onChange={writeMaterial('isotype')}
          />
        )}
      </td>
      <td className={FLOW_CYTOMETRY_CELL}>
        <WorkbenchFlowCytometryStainingSelector
          value={row.staining}
          stainings={stainings}
          label={`Staining of ${name}`}
          onPick={staining => actions.changeRow(row.id, { staining })}
        />
      </td>
      <AmountCell amount={marker.amount} name={name} onChange={writeMaterial(AMOUNT_FIELD)} />
      <AmountCells amounts={amounts} />
      <td className={`${FLOW_CYTOMETRY_CELL} w-px px-2`}>
        <Tooltip content="Remove from the panel">
          <button
            type="button"
            aria-label={`Remove ${name} from the panel`}
            className="text-muted-foreground opacity-0 hover:text-danger-text focus-visible:opacity-100 group-hover:opacity-100"
            onClick={() => actions.removeMarker(row.id)}
          >
            <X aria-hidden className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
      </td>
    </tr>
  );

  if (!secondary) return mainRow;
  return (
    <Fragment>
      {mainRow}
      <tr
        className={tone ? SUB_LIT_ROW : HOVER_ROW}
        style={tone ? ({ '--row-tone': tone } as CSSProperties) : undefined}
      >
        {subLead}
        {Array.from({ length: DETECTOR_CELL_COUNT }, (_, at) => (
          <td
            key={at}
            className={`${FLOW_CYTOMETRY_CELL} ${tone && at === 0 ? SUB_LIT_ROW_EDGE : ''}`}
          />
        ))}
        <td
          data-focus-item
          colSpan={NAME_COLUMN_COUNT}
          className={`${FLOW_CYTOMETRY_CELL} relative`}
          onKeyDown={event => {
            const isLeaving = event.key === 'Escape' && !event.defaultPrevented;
            if (isLeaving && secondaryChange === 'open') setSecondaryChange('finished');
          }}
        >
          <WorkbenchTreeRail place="end" color={color} left={SECONDARY_RAIL_LEFT} />
          <span
            className="flex items-center gap-1.5"
            style={{ paddingLeft: SECONDARY_RAIL_LEFT + TREE_BRANCH_INDENT }}
          >
            {secondaryChange === 'open' ? (
              <span ref={focusInside} onFocus={leave.onFocus} onBlur={leave.onBlur}>
                {secondarySelector(true)}
              </span>
            ) : (
              <>
                <span className={secondaryMaterial ? '' : 'italic text-muted-foreground'}>
                  {secondaryName}
                </span>
                <Tooltip content="Change the secondary">
                  <button
                    ref={changeSecondaryRef}
                    type="button"
                    aria-label={`Change the secondary of ${name}`}
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => setSecondaryChange('open')}
                  >
                    <Pencil aria-hidden className="h-3 w-3" />
                  </button>
                </Tooltip>
              </>
            )}
          </span>
        </td>
        <td className={FLOW_CYTOMETRY_CELL}>
          <WorkbenchFlowCytometryStainingSelector
            value={secondary.staining}
            stainings={stainings}
            label={`Staining of ${secondaryName}`}
            onPick={staining => actions.setSecondaryStaining(row.id, staining)}
          />
        </td>
        <AmountCell
          amount={secondary.amount}
          name={secondaryName}
          onChange={value =>
            secondaryMaterial && actions.writeMaterial(secondaryMaterial.id, AMOUNT_FIELD, value)
          }
        />
        <AmountCells amounts={secondaryAmounts} />
        <td className={FLOW_CYTOMETRY_CELL} />
      </tr>
    </Fragment>
  );
}
