import { useState } from 'react';

import { withGreekLetters, type ProtocolControl } from '@odysseus/shared-schemas';

import { Button, Input } from '@shared/ui';

import { upperLead } from '../../../../utils/values/valueNames';
import { META_LABEL } from '../../board/metaLabelClass';
import { WorkbenchNameSuggestionList } from '../../board/WorkbenchNameSuggestionList';

import { useRecoloring } from './useRecoloring';
import { WorkbenchColorSwatchButton } from './WorkbenchColorSwatchButton';
import { WorkbenchColorSwatchList } from './WorkbenchColorSwatchList';

import type { LabwareWords } from '../../../../utils/plateMap/labwareCatalog';
import type { ControlSuggestion } from '../../../../utils/plateMap/plateControls';

interface WorkbenchWellControlFieldProps {
  words: LabwareWords;
  count: number;
  control: ProtocolControl | undefined;
  isMixed: boolean;
  suggestionsFor: (typed: string) => ControlSuggestion[];
  onNameType: (name: string) => void;
  onNameLeave: (name: string) => void;
  onClear: () => void;
  onRecolor: (color: string) => void;
}

function controlHint(
  { noun, plural }: LabwareWords,
  count: number,
  name: string,
  isMixed: boolean
): string {
  const these = count === 1 ? `this ${noun}` : `these ${count} ${plural}`;
  if (isMixed) return `These ${plural} have different Control names. Typing gives them all one.`;
  if (!name) return `Not a control. Name it to make ${these} one.`;
  const are = count === 1 ? 'is' : 'are';
  const they = count === 1 ? 'it is' : 'they are';
  return `${upperLead(these)} ${are} a control: “${name}”. Clear it and ${they} not.`;
}

export function WorkbenchWellControlField({
  words,
  count,
  control,
  isMixed,
  suggestionsFor,
  onNameType,
  onNameLeave,
  onClear,
  onRecolor,
}: WorkbenchWellControlFieldProps) {
  const recoloring = useRecoloring();
  const [typedText, setTypedText] = useState<string>();
  const [isTyping, setIsTyping] = useState(false);
  const name = control?.name ?? '';
  const shownText = typedText ?? name;
  const isRecoloring = !!control && recoloring.recoloringId === control.id;
  const suggestions = isTyping ? suggestionsFor(shownText) : [];

  return (
    <div
      role="presentation"
      className={`grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 border px-2.5 py-2 ${
        control ? 'border-success-border/60 bg-success-light/10' : 'border-line-soft'
      }`}
      onKeyDown={recoloring.closeOnEscape}
    >
      <span className={`${META_LABEL} ${control ? 'text-success-text' : ''}`}>Control</span>
      <div className="flex items-center gap-3">
        <span className="min-w-[9rem] flex-1">
          <Input
            size="sm"
            fullWidth
            value={shownText}
            placeholder={isMixed ? 'Mixed' : 'Not a control'}
            aria-label="Control name"
            spellCheck={false}
            autoComplete="off"
            onFocus={() => setIsTyping(true)}
            onValueChange={text => {
              setTypedText(text);
              onNameType(text);
            }}
            onBlur={event => {
              setTypedText(undefined);
              setIsTyping(false);
              onNameLeave(withGreekLetters(event.currentTarget.value));
            }}
          />
        </span>
        {control && (
          <WorkbenchColorSwatchButton
            label="Change the control's color"
            color={control.color}
            isOpen={isRecoloring}
            onToggle={event => recoloring.toggle(control.id, event)}
          />
        )}
        {control && (
          <Button variant="ghost" size="sm" aria-label="Clear the control" onClick={onClear}>
            Clear
          </Button>
        )}
      </div>
      {isRecoloring && (
        <div className="col-span-2">
          <WorkbenchColorSwatchList
            current={control.color}
            onPick={recoloring.closeOnPick(onRecolor)}
          />
        </div>
      )}
      <p className="col-start-2 text-caption text-muted-foreground">
        {controlHint(words, count, name, isMixed)}
      </p>
      {suggestions.length > 0 && (
        <span className="col-start-2">
          <WorkbenchNameSuggestionList
            suggestions={suggestions}
            onPick={text => {
              setTypedText(undefined);
              onNameLeave(text);
            }}
          />
        </span>
      )}
    </div>
  );
}
