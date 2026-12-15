import { useState } from 'react';

import { withGreekLetters, type ProtocolControl } from '@odysseus/shared-schemas';

import { Button, Input } from '@shared/ui';

import { upperLead } from '../../../../utils/values/valueNames';
import { META_LABEL } from '../../board/metaLabelClass';
import { WorkbenchNameSuggestionList } from '../../board/WorkbenchNameSuggestionList';

import { useRecoloring } from './useRecoloring';
import { WorkbenchColorSwatchList } from './WorkbenchColorSwatchList';

import type { LabwareWords } from '../../../../utils/plateMap/labwareCatalog';
import type { ControlSuggestion } from '../../../../utils/plateMap/plateControls';

interface WorkbenchWellControlFieldProps {
  words: LabwareWords;
  count: number;
  control: ProtocolControl | undefined;
  isMixed: boolean;
  suggestionsFor: (typed: string) => ControlSuggestion[];
  onNameChange: (name: string) => void;
  onNameLeave: (name: string) => void;
  onClear: () => void;
  onRecolor: (color: string) => void;
}

const HINT_INDENT = 'pl-[76px]';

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
  onNameChange,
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
      className={`flex flex-col gap-1.5 border px-2.5 py-2 ${
        control ? 'border-success-border/60 bg-success-light/10' : 'border-line-soft'
      }`}
      onKeyDown={recoloring.closeOnEscape}
    >
      <div className="flex items-center gap-3">
        <span className={`w-16 flex-none ${META_LABEL} ${control ? 'text-success-text' : ''}`}>
          Control
        </span>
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
              onNameChange(text);
            }}
            onBlur={event => {
              setTypedText(undefined);
              setIsTyping(false);
              const typed = event.currentTarget.value;
              const converted = withGreekLetters(typed);
              if (converted !== typed) onNameChange(converted);
              if (converted.trim()) onNameLeave(converted);
            }}
          />
        </span>
        {control && (
          <button
            type="button"
            aria-label="Change the control's color"
            aria-expanded={isRecoloring}
            className="h-4 w-4 flex-none border border-foreground/30"
            style={{ backgroundColor: control.color }}
            onClick={event => recoloring.toggle(control.id, event)}
          />
        )}
        {control && (
          <Button variant="ghost" size="sm" aria-label="Clear the control" onClick={onClear}>
            Clear
          </Button>
        )}
      </div>
      {isRecoloring && (
        <WorkbenchColorSwatchList
          current={control.color}
          onPick={color => {
            onRecolor(color);
            recoloring.close();
          }}
        />
      )}
      <p className={`${HINT_INDENT} text-caption text-muted-foreground`}>
        {controlHint(words, count, name, isMixed)}
      </p>
      {suggestions.length > 0 && (
        <span className={HINT_INDENT}>
          <WorkbenchNameSuggestionList
            suggestions={suggestions}
            onPick={text => {
              setTypedText(undefined);
              onNameChange(text);
            }}
          />
        </span>
      )}
    </div>
  );
}
