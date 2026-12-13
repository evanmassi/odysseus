import { Fragment } from 'react';

import { Timer } from 'lucide-react';

import { FLOW_DIAGRAM_DONE_CLASSES, FLOW_DIAGRAM_PLACE_CLASSES } from './flowDiagramKindStyles';
import { openOnEnter } from './openOnEnter';

import type { FlowDiagramArrow } from '../../../../utils/flowDiagram/flowDiagramLayout';
import type { FlowDiagramWait } from '../../../../utils/flowDiagram/flowDiagramModel';

interface WorkbenchFlowDiagramWaitLabelProps {
  arrow: FlowDiagramArrow;
  placeId: string | undefined;
  isDone: (stepId: string) => boolean;
  onSelect: (stepId: string) => void;
  onOpen: (stepId: string) => void;
}

interface ArrowShape {
  clipPath: string;
  body: string;
}

const ARROW_SHAPES: Readonly<Record<FlowDiagramArrow['direction'], ArrowShape>> = {
  right: {
    clipPath: 'polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%)',
    body: 'py-1.5 pl-2 pr-6',
  },
  down: {
    clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 9px), 50% 100%, 0 calc(100% - 9px))',
    body: 'pb-[17px] pl-2 pr-3 pt-[5px]',
  },
};

const WRAPPING_ROW = 'flex flex-wrap items-center gap-x-1.5 gap-y-1';
const BORDER_FILL = 'color-mix(in srgb, hsl(var(--color-warning-text)) 60%, transparent)';
const BODY_FILL = 'color-mix(in srgb, hsl(var(--color-warning-text)) 8%, hsl(var(--card)))';

function WaitParts({ wait }: { wait: FlowDiagramWait }) {
  return (
    <>
      <span className="flex h-5 min-w-[22px] items-center justify-center bg-warning-text/25 px-1 font-mono text-data-sm font-bold text-foreground">
        {wait.number}
      </span>
      <Timer aria-hidden className="h-3.5 w-3.5 text-warning-text" />
      {wait.verb && (
        <span className="text-label-xs font-bold uppercase tracking-meta text-warning-text">
          {wait.verb}
        </span>
      )}
      {wait.conditions.length > 0 && (
        <span className="whitespace-normal text-left text-label-xs text-muted-foreground">
          {wait.conditions.map((condition, index) => (
            <Fragment key={condition}>
              {index > 0 && ' · '}
              <span className="whitespace-nowrap">{condition}</span>
            </Fragment>
          ))}
        </span>
      )}
      <span className="font-mono text-data-sm font-semibold text-warning-text">
        {wait.time.label}
      </span>
    </>
  );
}

export function WorkbenchFlowDiagramWaitLabel({
  arrow,
  placeId,
  isDone,
  onSelect,
  onOpen,
}: WorkbenchFlowDiagramWaitLabelProps) {
  const shape = ARROW_SHAPES[arrow.direction];
  return (
    <div
      className={`pointer-events-none absolute w-max -translate-y-1/2 whitespace-nowrap ${
        arrow.labelAnchor === 'middle' ? '-translate-x-1/2' : ''
      }`}
      style={{ left: arrow.labelX, top: arrow.labelY, maxWidth: arrow.labelWidth }}
    >
      <span data-measure-id={arrow.labelId} className={`relative ${WRAPPING_ROW} ${shape.body}`}>
        <span
          aria-hidden
          className="absolute inset-0"
          style={{ clipPath: shape.clipPath, backgroundColor: BORDER_FILL }}
        />
        <span
          aria-hidden
          className="absolute inset-[1px] left-[3px]"
          style={{ clipPath: shape.clipPath, backgroundColor: BODY_FILL }}
        />
        {arrow.waits.map((wait, index) => {
          const isPlace = !wait.hasOwnBox && placeId === wait.stepId;
          const isPast = !wait.hasOwnBox && isDone(wait.stepId);
          return (
            <span key={wait.stepId} className="relative flex items-start gap-1.5">
              {index > 0 && (
                <span className="text-label-xs leading-5 text-muted-foreground">+</span>
              )}
              <button
                type="button"
                data-flow-diagram-step={wait.hasOwnBox ? undefined : wait.stepId}
                aria-current={isPlace ? 'step' : undefined}
                onClick={() => onSelect(wait.stepId)}
                onDoubleClick={() => onOpen(wait.stepId)}
                onKeyDown={openOnEnter(() => onOpen(wait.stepId))}
                className={`pointer-events-auto relative px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${WRAPPING_ROW} ${
                  isPlace ? FLOW_DIAGRAM_PLACE_CLASSES : ''
                } ${isPast ? FLOW_DIAGRAM_DONE_CLASSES : ''}`}
              >
                <WaitParts wait={wait} />
              </button>
            </span>
          );
        })}
      </span>
    </div>
  );
}
