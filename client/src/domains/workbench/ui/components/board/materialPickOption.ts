import { displayNameOf } from '../../../utils/materials/materialLookup';

import type { MaterialItem } from '@odysseus/shared-schemas';
import type { SelectOption } from '@shared/ui';

export function materialPickOption(item: MaterialItem): SelectOption {
  const shown = displayNameOf(item);
  const fullName = item.name.trim();
  return {
    value: item.id,
    label: shown,
    ...(shown !== fullName && { description: fullName }),
  };
}
