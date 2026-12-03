import { useState } from 'react';

import { ChevronDown, ChevronRight, Info, TriangleAlert } from 'lucide-react';

import { useFluorCatalog } from '../../../../hooks/useFluorCatalog';
import { fluorEmissionColor } from '../../../../utils/fluors/fluorCatalog';
import { FLUOR_SQUARE } from '../flowCytometry/flowCytometryTableStyles';

import { MATERIAL_WARNING_TEXT } from './materialTableStyles';

import type { ConjugateConflict } from '../../../../utils/materials/conjugateConflicts';

interface WorkbenchMaterialConjugateConflictPanelProps {
  conflicts: readonly ConjugateConflict[];
}

const CONFLICT_CELL = 'py-1 pr-5 align-top';
const ICON = 'h-3.5 w-3.5 flex-none';

export function WorkbenchMaterialConjugateConflictPanel({
  conflicts,
}: WorkbenchMaterialConjugateConflictPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const catalog = useFluorCatalog();
  if (!conflicts.length) return null;
  const hasPanels = conflicts.some(conflict => conflict.panel);
  const hasConflictsWithoutPanel = conflicts.some(conflict => !conflict.panel);
  return (
    <div className="mb-2.5 ml-5 text-body-sm">
      <button
        type="button"
        aria-expanded={isOpen}
        className={`flex select-none items-center gap-1.5 text-left ${MATERIAL_WARNING_TEXT} transition-colors hover:text-warning-text-hover`}
        onClick={() => setIsOpen(open => !open)}
      >
        {isOpen ? (
          <ChevronDown aria-hidden className={ICON} />
        ) : (
          <ChevronRight aria-hidden className={ICON} />
        )}
        <TriangleAlert aria-hidden className={ICON} />
        {conflicts.length === 1 ? '1 color is' : `${conflicts.length} colors are`} on more than one
        material
      </button>
      {isOpen && (
        <div className="mt-1.5 pl-5">
          {hasConflictsWithoutPanel && (
            <p className="mb-1.5 flex items-center gap-1.5 text-info-text">
              <Info aria-hidden className={ICON} />
              Stained in separate tubes? Give each tube its own panel and these clear.
            </p>
          )}
          <table>
            <tbody>
              {conflicts.map(({ color, panel, items }) => (
                <tr key={`${panel}|${color}`}>
                  <td className={`${CONFLICT_CELL} whitespace-nowrap text-foreground`}>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden
                        className={FLUOR_SQUARE}
                        style={{
                          backgroundColor:
                            fluorEmissionColor(catalog, color) ?? 'hsl(var(--muted-foreground))',
                        }}
                      />
                      {color}
                    </span>
                  </td>
                  <td
                    className={`${CONFLICT_CELL} font-mono text-data-sm ${MATERIAL_WARNING_TEXT}`}
                  >
                    {items.length}
                  </td>
                  {hasPanels && (
                    <td className={`${CONFLICT_CELL} whitespace-nowrap text-foreground`}>
                      {panel}
                    </td>
                  )}
                  <td className={`${CONFLICT_CELL} text-muted-foreground`}>
                    {items.map(item => item.name).join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
