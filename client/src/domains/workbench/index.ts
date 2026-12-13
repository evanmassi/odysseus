import { lazy } from 'react';

// PITFALL: logging out and Settings load this file; a direct export of anything that reaches the stores would bring the whole workbench along.
export const WorkbenchPage = lazy(() =>
  import('./ui/components/shell/WorkbenchPage').then(m => ({ default: m.WorkbenchPage }))
);

export { WorkbenchAccountService } from './services/WorkbenchAccountService';
export { WorkbenchClearComputerButton } from './ui/components/shell/WorkbenchClearComputerButton';
