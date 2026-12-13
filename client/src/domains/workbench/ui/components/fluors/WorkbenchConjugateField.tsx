import { useMemo, useState } from 'react';

import { Autocomplete, type AutocompleteOption } from '@shared/ui';

import { useFluorCatalog } from '../../../hooks/useFluorCatalog';
import { useFluorAddStore } from '../../../stores/fluorAddStore';
import { useMaterialMemoryStore } from '../../../stores/materialMemoryStore';
import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { keepFluorInFile } from '../../../utils/fluors/fileFluors';
import {
  conjugatePicks,
  fluorEditPicks,
  resolveFluor,
  type FluorPick,
} from '../../../utils/fluors/fluorPicks';

interface WorkbenchConjugateFieldProps {
  value: string;
  label: string;
  includesOtherConjugates: boolean;
  inputClassName: string;
  placeholder?: string;
  onChange: (value: string) => void;
}

const PICK_ALL = 0;

function pickLabel({ name, isNew, toEdit }: FluorPick): string {
  if (toEdit) return `Edit "${name}"…`;
  return isNew ? `Add "${name}" as a new fluor…` : name;
}

export function WorkbenchConjugateField({
  value,
  label,
  includesOtherConjugates,
  inputClassName,
  placeholder,
  onChange,
}: WorkbenchConjugateFieldProps) {
  const catalog = useFluorCatalog();
  const memoryFluors = useMaterialMemoryStore(state => state.memory.fluors);
  const remembered = useMemo(() => Object.values(memoryFluors), [memoryFluors]);
  const updateProtocol = useWorkbenchStore(state => state.updateProtocol);
  const [typed, setTyped] = useState<string>();

  const picks = useMemo(() => {
    const edits = fluorEditPicks(catalog, value);
    const listed = conjugatePicks(catalog, remembered, typed ?? '', { includesOtherConjugates });
    return typed === undefined ? [...edits, ...listed] : [...listed, ...edits];
  }, [catalog, remembered, value, typed, includesOtherConjugates]);
  const options = useMemo<AutocompleteOption[]>(
    () =>
      picks.map(pick => ({
        value: pick.name,
        label: pickLabel(pick),
        secondary: pick.peak === undefined ? undefined : `${pick.peak} nm`,
        group: pick.group,
      })),
    [picks]
  );

  const settle = (text: string) => {
    setTyped(undefined);
    const { name, toKeep } = resolveFluor(catalog, remembered, text);
    if (toKeep) updateProtocol(draft => keepFluorInFile(draft, toKeep));
    if (name !== text) onChange(name);
  };

  return (
    <Autocomplete
      value={value}
      options={options}
      minChars={PICK_ALL}
      aria-label={label}
      placeholder={placeholder}
      inputClassName={inputClassName}
      onChange={text => {
        setTyped(text);
        onChange(text);
      }}
      onSelect={option => {
        const pick = picks[options.indexOf(option)];
        const { askToAdd, askToEdit } = useFluorAddStore.getState();
        settle(option.value);
        if (pick.toEdit) askToEdit(pick.toEdit, onChange);
        else if (pick.isNew) askToAdd(pick.name, onChange);
      }}
      onBlur={() => settle(value)}
    />
  );
}
