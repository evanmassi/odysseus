import { useEffect } from 'react';

import { useAuthStore } from '@domains/authentication';

import { useWorkbenchAccountStore } from '../stores/workbenchAccountStore';

export function useWorkbenchAccount(): boolean {
  const userId = useAuthStore(state => state.user?.id);

  useEffect(() => {
    if (userId) void useWorkbenchAccountStore.getState().openAccount(userId);
  }, [userId]);

  return useWorkbenchAccountStore(
    state => state.userId === userId && state.recoverySlot !== undefined
  );
}
