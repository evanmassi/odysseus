import { useCallback, useMemo, useRef, useState } from 'react';

import { ListOrdered, Plus } from 'lucide-react';

import { Button, PanelEmptyState } from '@shared/ui';

import { useStepEditingStore } from '../../../../stores/stepEditingStore';
import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { createId } from '../../../../utils/ids/createId';
import { stepNumbers } from '../../../../utils/steps/stepNumbering';
import {
  NEW_SECTION_TITLE,
  insertSection,
  insertStepBelow,
  insertSubStep,
  levelShifts,
  moveStepWithSubSteps,
} from '../../../../utils/steps/stepOrder';
import { groupStepsBySection, precedingMainSteps } from '../../../../utils/steps/stepOutline';
import { ADD_ICON } from '../../board/addIconClass';

import { stepRowDragStyle } from './stepRowDragStyle';
import { useStepDrag, type StepDrop } from './useStepDrag';
import { useUpdateStepPage } from './useUpdateStepPage';
import { WorkbenchStepPasteModal } from './WorkbenchStepPasteModal';
import { WorkbenchStepRow } from './WorkbenchStepRow';
import { WorkbenchStepSectionRow } from './WorkbenchStepSectionRow';

import type { ProtocolCard, ProtocolStep } from '@odysseus/shared-schemas';

interface WorkbenchProcedurePanelProps {
  card: Extract<ProtocolCard, { type: 'procedure' }>;
}

const NO_STEPS: ProtocolStep[] = [];

export function WorkbenchProcedurePanel({ card }: WorkbenchProcedurePanelProps) {
  const steps = useWorkbenchStore(
    state => state.protocol.pages.find(page => page.id === card.page)?.steps ?? NO_STEPS
  );
  const updatePage = useUpdateStepPage(card.page);
  const editingStepId = useStepEditingStore(state => state.editingStepId);
  const setEditingStepId = useStepEditingStore(state => state.editStep);
  const [freshSectionId, setFreshSectionId] = useState<string>();
  const [isPasting, setIsPasting] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const numbers = useMemo(() => stepNumbers(steps), [steps]);
  const preceding = useMemo(() => precedingMainSteps(steps, numbers), [steps, numbers]);
  const groups = useMemo(() => groupStepsBySection(steps), [steps]);

  const dropStep = useCallback(
    (id: string, drop: StepDrop) =>
      updatePage(page => {
        page.steps = moveStepWithSubSteps(page.steps, id, drop.id, drop.isAfter);
      }),
    [updatePage]
  );
  const { draggingId, drop, startDrag } = useStepDrag(containerRef, dropStep);
  const clearFreshSection = useCallback(() => setFreshSectionId(undefined), []);
  const endEdit = useCallback(() => setEditingStepId(undefined), [setEditingStepId]);
  const addStepWith = useCallback(
    (insert: typeof insertSubStep) => (stepId: string) => {
      const id = createId();
      updatePage(page => {
        page.steps = insert(page.steps, stepId, id);
      });
      setEditingStepId(id);
    },
    [setEditingStepId, updatePage]
  );
  const addSubStep = useMemo(() => addStepWith(insertSubStep), [addStepWith]);
  const addStepBelow = useMemo(() => addStepWith(insertStepBelow), [addStepWith]);
  const addSectionAt = useCallback(
    (stepId: string, isBelow: boolean) => {
      const id = createId();
      updatePage(page => {
        page.steps = insertSection(page.steps, stepId, id, isBelow);
      });
      setEditingStepId(undefined);
      setFreshSectionId(id);
    },
    [setEditingStepId, updatePage]
  );
  const editingShifts = editingStepId ? levelShifts(steps, editingStepId) : undefined;

  const addStep = () => {
    const id = createId();
    updatePage(page => {
      page.steps.push({ id, kind: 'step', level: 1, text: '', isMeanwhile: false });
    });
    setEditingStepId(id);
  };

  const addSection = () => {
    const id = createId();
    updatePage(page => {
      page.steps.push({ id, kind: 'section', text: NEW_SECTION_TITLE });
    });
    setEditingStepId(undefined);
    setFreshSectionId(id);
  };

  const addButtons = (
    <>
      <Button
        variant="ghost"
        size="xs"
        leftIcon={<Plus aria-hidden className={ADD_ICON} />}
        onMouseDown={event => event.preventDefault()}
        onClick={addStep}
      >
        Add step
      </Button>
      <Button
        variant="ghost"
        size="xs"
        leftIcon={<Plus aria-hidden className={ADD_ICON} />}
        onClick={addSection}
      >
        Add section
      </Button>
      <Button variant="ghost" size="xs" onClick={() => setIsPasting(true)}>
        Paste protocol
      </Button>
    </>
  );

  return (
    <div ref={containerRef} className="px-4 pb-4 pt-5">
      {!steps.length && (
        <PanelEmptyState icon={ListOrdered} message="Add the first step" actions={addButtons} />
      )}
      {groups.map(({ section, steps: groupSteps, stepCount }) => (
        <section key={section?.id ?? 'loose'} className="mb-4">
          {section && (
            <WorkbenchStepSectionRow
              section={section}
              pageId={card.page}
              numeral={(numbers.get(section.id) ?? '').replace('.', '')}
              stepCount={stepCount}
              shouldFocus={freshSectionId === section.id}
              dragStyle={stepRowDragStyle(section.id, draggingId, drop)}
              onFocused={clearFreshSection}
              onGrab={startDrag}
              onAddStepBelow={addStepBelow}
            />
          )}
          {/* PITFALL: ml-8 puts the step numbers under the section title; change it with the section row's spacing. */}
          <div className={section ? 'ml-8' : ''}>
            {groupSteps.map(step => (
              <WorkbenchStepRow
                key={step.id}
                step={step}
                pageId={card.page}
                number={numbers.get(step.id) ?? ''}
                duringStep={step.level > 1 ? undefined : preceding.get(step.id)}
                isEditing={editingStepId === step.id}
                dragStyle={stepRowDragStyle(step.id, draggingId, drop)}
                onStartEdit={setEditingStepId}
                onEndEdit={endEdit}
                canMoveIn={step.id === editingStepId && !!editingShifts?.canMoveIn}
                canMoveOut={step.id === editingStepId && !!editingShifts?.canMoveOut}
                onGrab={startDrag}
                onAddSubStep={addSubStep}
                onAddStepBelow={addStepBelow}
                isFirstOnPage={steps[0]?.id === step.id}
                onAddSection={addSectionAt}
              />
            ))}
          </div>
        </section>
      ))}
      {steps.length > 0 && <div className="mt-3 flex justify-end gap-2">{addButtons}</div>}
      <WorkbenchStepPasteModal
        isOpen={isPasting}
        onClose={() => setIsPasting(false)}
        onAdd={parsed =>
          updatePage(page => {
            page.steps.push(...parsed.map(item => ({ ...item, id: createId() })));
          })
        }
      />
    </div>
  );
}
