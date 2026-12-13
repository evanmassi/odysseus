import { useMemo, useState } from 'react';

import { MonitorX } from 'lucide-react';

import { useAuthStore } from '@domains/authentication';
import { Button } from '@shared/ui';
import { ConfirmDialog } from '@shared/ui/components/overlays/ConfirmDialog';

import { ProtocolFileService } from '../../../services/ProtocolFileService';
import { RecoveryCopyService } from '../../../services/RecoveryCopyService';
import { WorkbenchAccountService } from '../../../services/WorkbenchAccountService';
import { workbenchFileText } from '../../../utils/protocolFile/workbenchFile';

const LINK = 'text-primary hover:underline';

function saveProtocols(userId: string): void {
  const copies = RecoveryCopyService.copies(userId);
  for (const copy of copies.filter(({ isDirty }, index) => isDirty || index === 0)) {
    ProtocolFileService.download(
      copy.downloadName,
      workbenchFileText(JSON.parse(copy.fileText) as object)
    );
  }
}

async function saveLabMemoryOf(userId: string): Promise<void> {
  const [{ useWorkbenchAccountStore }, { saveLabMemory }] = await Promise.all([
    import('../../../stores/workbenchAccountStore'),
    import('../../../hooks/useLabMemoryFileActions'),
  ]);
  await useWorkbenchAccountStore.getState().openAccount(userId);
  saveLabMemory();
}

export function WorkbenchClearComputerButton() {
  const userId = useAuthStore(state => state.user?.id);
  const logout = useAuthStore(state => state.logout);
  const [isAsking, setIsAsking] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const saved = useMemo(
    () => ({
      hasProtocol: !!userId && RecoveryCopyService.copies(userId).length > 0,
      hasLabMemory: !!userId && WorkbenchAccountService.hasLabMemory(userId),
    }),
    [userId]
  );

  if (!userId || !(saved.hasProtocol || saved.hasLabMemory)) return null;

  const clearAndLogOut = async () => {
    setIsClearing(true);
    try {
      await WorkbenchAccountService.clear(userId);
    } finally {
      await logout();
    }
  };

  return (
    <>
      <Button
        variant="danger"
        size="sm"
        onClick={() => setIsAsking(true)}
        leftIcon={<MonitorX size={14} />}
      >
        Clear this computer
      </Button>
      <ConfirmDialog
        isOpen={isAsking}
        variant="danger"
        title="Clear this computer?"
        message={
          <>
            Your open protocol and your lab memory are permanently removed from this browser. Other
            people&apos;s aren&apos;t touched.
            <span className="mt-4 flex items-center gap-4">
              Save first:
              {saved.hasProtocol && (
                <button type="button" className={LINK} onClick={() => saveProtocols(userId)}>
                  Protocol
                </button>
              )}
              {saved.hasLabMemory && (
                <button type="button" className={LINK} onClick={() => void saveLabMemoryOf(userId)}>
                  Lab memory
                </button>
              )}
            </span>
          </>
        }
        confirmText="Remove and log out"
        isLoading={isClearing}
        onConfirm={() => void clearAndLogOut()}
        onCancel={() => setIsAsking(false)}
      />
    </>
  );
}
