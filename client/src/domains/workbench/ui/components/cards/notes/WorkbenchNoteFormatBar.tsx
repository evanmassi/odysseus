import { Fragment, type ReactNode } from 'react';

import { Bold, Heading, Italic, List, ListOrdered, type LucideIcon } from 'lucide-react';

import { Tooltip } from '@shared/ui';

import { formatCommand, isFormatOn, type NoteFormat } from '../../../../utils/notes/noteFormatting';

import type { EditorState } from 'prosemirror-state';

interface WorkbenchNoteFormatBarProps {
  state: EditorState;
  onFormat: (format: NoteFormat) => void;
  trailing: ReactNode;
}

const FORMAT_GROUPS: ReadonlyArray<ReadonlyArray<[NoteFormat, LucideIcon, string]>> = [
  [
    ['bold', Bold, 'Bold (Ctrl+B)'],
    ['italic', Italic, 'Italic (Ctrl+I)'],
  ],
  [
    ['heading', Heading, 'Heading'],
    ['bullet', List, 'Bulleted list'],
    ['numbered', ListOrdered, 'Numbered list'],
  ],
];

export function WorkbenchNoteFormatBar({ state, onFormat, trailing }: WorkbenchNoteFormatBarProps) {
  return (
    <div className="flex items-center gap-0.5 border-b border-line-soft px-2 py-1">
      {FORMAT_GROUPS.map((group, groupIndex) => (
        <Fragment key={group[0][0]}>
          {groupIndex > 0 && <span aria-hidden className="mx-1.5 h-4 w-px bg-line-mid" />}
          {group.map(([format, Icon, label]) => {
            const isOn = isFormatOn(state, format);
            const canApply = formatCommand(format)(state);
            return (
              <Tooltip key={format} content={label}>
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={isOn}
                  disabled={!canApply}
                  className={`flex h-7 w-7 items-center justify-center border disabled:opacity-40 ${
                    isOn
                      ? 'border-primary/50 bg-primary/15 text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => onFormat(format)}
                >
                  <Icon aria-hidden className="h-4 w-4" />
                </button>
              </Tooltip>
            );
          })}
        </Fragment>
      ))}
      <span className="ml-auto">{trailing}</span>
    </div>
  );
}
