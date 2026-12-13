import { Fragment } from 'react';

import { splitGoneNames, type MarkedText } from '../../../../utils/flowDiagram/goneNames';
import { blankParts, splitProse } from '../../../../utils/steps/stepTemplate';
import { amountKindClass, proseClass } from '../procedure/stepProseClasses';
import { WorkbenchStepReference } from '../procedure/WorkbenchStepReference';

import {
  FLOW_DIAGRAM_DONE_CLASSES,
  FLOW_DIAGRAM_PLACE_CLASSES,
  flowDiagramKindColor,
  flowDiagramPictureColor,
} from './flowDiagramKindStyles';
import { openOnEnter } from './openOnEnter';
import { WorkbenchFlowDiagramPicture } from './WorkbenchFlowDiagramPicture';

import type { PlacedStep } from '../../../../utils/flowDiagram/flowDiagramLayout';
import type { FlowDiagramSubStep } from '../../../../utils/flowDiagram/flowDiagramModel';

interface WorkbenchFlowDiagramStepBoxProps {
  placed: PlacedStep;
  isPlace: boolean;
  isDone: boolean;
  onSelect: (stepId: string) => void;
  onOpen: (stepId: string) => void;
}

const FLOW_DIAGRAM_QUANTITY = 'font-medium text-foreground';

function StepProse({ text }: { text: string }) {
  return (
    <>
      {blankParts(text).map((part, partIndex) =>
        part.kind === 'blank' ? (
          <span
            key={partIndex}
            className="border-b border-dashed border-warning-text/75 text-warning-text"
          >
            {part.label}
          </span>
        ) : (
          splitProse(part.text, false).map((piece, pieceIndex) => (
            <span
              key={`${partIndex}-${pieceIndex}`}
              className={proseClass(piece, FLOW_DIAGRAM_QUANTITY)}
            >
              {piece.text}
            </span>
          ))
        )
      )}
    </>
  );
}

function StepText(marked: MarkedText) {
  return (
    <>
      {splitGoneNames(marked).map((part, index) =>
        typeof part === 'string' ? (
          <StepProse key={index} text={part} />
        ) : (
          <WorkbenchStepReference key={index} display={part} />
        )
      )}
    </>
  );
}

function SubStepLine({ sub, isNested }: { sub: FlowDiagramSubStep; isNested: boolean }) {
  return (
    <span className="flex flex-col gap-1">
      <span className="flex gap-2 text-label-xs leading-snug">
        <span
          className={`flex-none font-mono font-bold text-muted-foreground ${isNested ? 'w-6' : 'w-3'}`}
        >
          {sub.number}
        </span>
        <span className="min-w-0 text-foreground/90">
          {sub.verb && (
            <span
              className="mr-1 text-label-2xs font-bold uppercase tracking-meta"
              style={{ color: flowDiagramKindColor(sub.kind) }}
            >
              {sub.verb}
            </span>
          )}
          <StepText text={sub.text} goneNames={sub.goneNames} />
        </span>
      </span>
      {sub.subSteps.length > 0 && (
        <span className="ml-[5px] flex flex-col gap-1 border-l border-foreground/20 pl-3">
          {sub.subSteps.map(child => (
            <SubStepLine key={child.id} sub={child} isNested />
          ))}
        </span>
      )}
    </span>
  );
}

function SubStepLines({ subSteps }: { subSteps: FlowDiagramSubStep[] }) {
  return (
    <span className="mt-0.5 flex flex-col gap-1 border-t border-foreground/10 pt-1.5">
      {subSteps.map(sub => (
        <SubStepLine key={sub.id} sub={sub} isNested={false} />
      ))}
    </span>
  );
}

export function WorkbenchFlowDiagramStepBox({
  placed,
  isPlace,
  isDone,
  onSelect,
  onOpen,
}: WorkbenchFlowDiagramStepBoxProps) {
  const { step, duringOf } = placed;
  const tone = flowDiagramPictureColor(step.kind);

  return (
    <button
      type="button"
      data-flow-diagram-step={step.id}
      aria-current={isPlace ? 'step' : undefined}
      onClick={() => onSelect(step.id)}
      onDoubleClick={() => onOpen(step.id)}
      onKeyDown={openOnEnter(() => onOpen(step.id))}
      className={`absolute flex flex-col border border-l-[3px] ${
        step.kind === 'wait' ? 'border-warning-text/30' : 'border-primary/30'
      } bg-card py-1.5 pl-[30px] pr-2 text-left transition-[border-color,opacity] hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        duringOf ? 'border-dashed bg-card/60' : ''
      } ${isPlace ? FLOW_DIAGRAM_PLACE_CLASSES : ''} ${isDone ? FLOW_DIAGRAM_DONE_CLASSES : ''}`}
      style={{
        left: placed.x,
        top: placed.y,
        width: placed.width,
        height: placed.height,
        borderLeftColor: tone,
        borderLeftStyle: 'solid',
      }}
    >
      <span className="absolute left-0 top-0 flex h-5 min-w-[22px] items-center justify-center bg-foreground/10 px-1 font-mono text-data-sm font-bold text-foreground">
        {step.number}
      </span>
      <span data-measure-id={step.id} className="flex flex-col gap-1">
        {step.actions.map((action, index) => {
          const actionColor = flowDiagramKindColor(action.look.kind);
          const hasHeading = !!action.verb || (index === 0 && !!duringOf);
          return (
            <span key={index} className="flex items-start gap-x-2.5">
              <WorkbenchFlowDiagramPicture
                picture={action.look.picture}
                color={flowDiagramPictureColor(action.look.kind)}
              />
              <span className="min-w-0 flex-1">
                {hasHeading && (
                  <span className="flex h-[18px] items-center gap-1.5 whitespace-nowrap">
                    {index === 0 && duringOf && (
                      <span className="type-name text-label-2xs font-semibold text-muted-foreground">
                        During {duringOf}
                      </span>
                    )}
                    {action.verb && (
                      <span
                        className="truncate text-label-xs font-bold uppercase tracking-meta"
                        style={{ color: actionColor }}
                      >
                        {action.verb}
                      </span>
                    )}
                  </span>
                )}
                {action.settings.length > 0 && (
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-data-sm font-semibold">
                    {action.settings.map((setting, settingIndex) => (
                      <Fragment key={setting.label}>
                        {settingIndex > 0 && <span className="text-muted-foreground">·</span>}
                        <span className={amountKindClass(setting.kind, 'text-foreground')}>
                          {setting.label}
                        </span>
                      </Fragment>
                    ))}
                  </span>
                )}
                {action.text && (
                  <span className="mt-0.5 block text-body-sm leading-snug text-foreground/90">
                    <StepText text={action.text} goneNames={step.goneNames} />
                  </span>
                )}
              </span>
            </span>
          );
        })}
        {step.subSteps.length > 0 && <SubStepLines subSteps={step.subSteps} />}
      </span>
    </button>
  );
}
