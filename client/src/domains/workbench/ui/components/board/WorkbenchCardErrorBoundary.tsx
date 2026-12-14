import { useEffect, type ReactNode } from 'react';

import { RefreshCw, TriangleAlert } from 'lucide-react';

import { Button, ErrorBoundary, PanelEmptyState } from '@shared/ui';

import { useWorkbenchStore } from '../../../stores/workbenchStore';

interface FallbackProps {
  retry: () => void;
}

function useRetryOnEdit(retry: () => void) {
  useEffect(
    () =>
      useWorkbenchStore.subscribe((state, previous) => {
        if (state.protocol !== previous.protocol) retry();
      }),
    [retry]
  );
}

function CardErrorFallback({ retry }: FallbackProps) {
  useRetryOnEdit(retry);
  return (
    <div role="alert">
      <PanelEmptyState
        icon={TriangleAlert}
        message="This card couldn't load"
        description="The rest of the board still works"
        actions={
          <Button
            variant="ghost-primary"
            size="sm"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => window.location.reload()}
          >
            Reload
          </Button>
        }
      />
    </div>
  );
}

function HiddenFallback({ retry }: FallbackProps) {
  useRetryOnEdit(retry);
  return null;
}

interface WorkbenchCardErrorBoundaryProps {
  part: 'header' | 'body';
  children: ReactNode;
}

export function WorkbenchCardErrorBoundary({ part, children }: WorkbenchCardErrorBoundaryProps) {
  return (
    <ErrorBoundary
      name={`Workbench card ${part}`}
      fallback={part === 'body' ? CardErrorFallback : HiddenFallback}
    >
      {children}
    </ErrorBoundary>
  );
}
