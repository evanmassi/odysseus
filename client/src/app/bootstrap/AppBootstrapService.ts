import { firstTimeSetupQueryOptions, useAuthStore, sessionManager } from '@domains/authentication';
import { useSearchStore } from '@domains/search';
import { useTubeStore } from '@domains/tubes';
import { WorkbenchAccountService } from '@domains/workbench';
import {
  initializeNetworkMonitor,
  cleanupNetworkMonitor,
  isOffline,
  resetNetworkState,
} from '@infra/connection';
import { logger } from '@infra/logger';
import { initializeSocket, cleanupSocket } from '@infra/socket';

import { validateCacheVersion } from '../cache/cacheVersionValidation';
import { queryClient } from '../cache/queryClient';
import { queryKeys } from '../cache/queryKeys';

import { clearChunkReloadFlag } from './chunkErrorRecovery';

import type { AppBootstrapState, BootstrapStep } from './types';

const LOADING_SCREEN_RENDER_DELAY_MS = 500;

const OFFLINE_ERROR_FRAGMENTS = ['xhr poll error', 'timeout', 'network'];

const signedInUser = ({ isAuthenticated, user }: ReturnType<typeof useAuthStore.getState>) =>
  isAuthenticated ? user?.id : undefined;

class AppBootstrapService {
  private state: AppBootstrapState = {
    isLoading: true,
    currentStep: 'initialization',
    error: null,
  };

  private listeners: Array<(state: AppBootstrapState) => void> = [];
  private isInitialized = false;
  private inFlight: Promise<void> | null = null;
  private authUnsubscribe: (() => void) | null = null;

  constructor() {
    this.authUnsubscribe = this.setupAuthSubscription();
  }

  subscribe(listener: (state: AppBootstrapState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  getState(): AppBootstrapState {
    return { ...this.state };
  }

  private notify() {
    this.listeners.forEach(listener => listener(this.getState()));
  }

  private updateStep(step: BootstrapStep, error?: string) {
    this.state.currentStep = step;
    if (error) {
      this.state.error = error;
      this.state.currentStep = 'error';
    }
    this.notify();
  }

  private setOfflineError() {
    this.state.currentStep = 'error';
    this.state.error = 'OFFLINE_DURING_INIT';
    this.state.isLoading = false;
    this.isInitialized = false;
    this.notify();
  }

  private setupAuthSubscription(): () => void {
    let signedInUserId = signedInUser(useAuthStore.getState());
    const unsubscribe = useAuthStore.subscribe(state => {
      const previousUserId = signedInUserId;
      signedInUserId = signedInUser(state);
      if (!previousUserId || previousUserId === signedInUserId) return;

      void WorkbenchAccountService.leave(previousUserId);
      useTubeStore.getState().resetStore();
      useSearchStore.getState().clearSearch();
      queryClient.removeQueries({ queryKey: queryKeys.users.all });
      if (!signedInUserId) cleanupSocket();
    });

    // PITFALL: tabs share one set of tokens, and storage events only reach the other tabs; without this they keep showing a logged-out account.
    const followLogoutInAnotherTab = () => {
      if (signedInUserId && !sessionManager.getTokens()) sessionManager.clearSession();
    };
    window.addEventListener('storage', followLogoutInAnotherTab);

    return () => {
      unsubscribe();
      window.removeEventListener('storage', followLogoutInAnotherTab);
    };
  }

  async bootstrap(): Promise<void> {
    if (this.isInitialized) {
      logger.warn('Bootstrap already initialized, skipping duplicate');
      return;
    }

    // PITFALL: StrictMode runs the calling effect twice; the second caller joins the run already in flight.
    this.inFlight ??= this.runBootstrap().finally(() => {
      this.inFlight = null;
    });

    return this.inFlight;
  }

  private async runBootstrap(): Promise<void> {
    try {
      this.state.isLoading = true;
      this.state.error = null;
      this.notify();

      this.updateStep('initialization');
      await new Promise(resolve => setTimeout(resolve, LOADING_SCREEN_RENDER_DELAY_MS));

      this.updateStep('auth-check');
      await queryClient.prefetchQuery(firstTimeSetupQueryOptions);

      this.updateStep('session-restore');
      try {
        const authStore = useAuthStore.getState();
        authStore.initializeFromStorage();
      } catch (error) {
        logger.error('Bootstrap session restoration failed', { error });
      }

      this.updateStep('cache-validation');
      try {
        const tokens = sessionManager.getTokens();
        const accessToken = tokens?.accessToken ?? null;
        const labId = useAuthStore.getState().user?.labId;
        const result = await validateCacheVersion(accessToken, labId);

        if (!result.isValid) {
          logger.info('Cache invalidated due to version mismatch', {
            serverVersion: result.serverVersion,
            cachedVersion: result.cachedVersion,
          });
        }
      } catch (error) {
        logger.warn('Cache validation failed, continuing with existing cache', { error });
      }

      this.updateStep('socket-connection');

      if (!navigator.onLine) {
        logger.warn('Browser reports offline state during bootstrap');
        this.setOfflineError();
        return;
      }

      try {
        // PITFALL: the socket reports its connection state to the network monitor, so the monitor has to be ready first.
        const networkMonitor = initializeNetworkMonitor(queryClient);
        await networkMonitor.waitForInitialization();

        if (isOffline()) {
          logger.warn('Network monitor detected offline state during bootstrap');
          this.setOfflineError();
          return;
        }

        await initializeSocket(queryClient);
      } catch (socketError) {
        const errorMessage =
          socketError instanceof Error ? socketError.message : String(socketError);
        const isOfflineError =
          OFFLINE_ERROR_FRAGMENTS.some(fragment => errorMessage.includes(fragment)) ||
          !navigator.onLine;

        if (isOfflineError) {
          logger.warn('Offline-related error during bootstrap', { socketError });
          this.setOfflineError();
          return;
        }

        logger.error('Bootstrap real-time systems initialization failed', { socketError });
        this.updateStep('socket-connection', 'Failed to initialize real-time systems');
        throw socketError;
      }

      this.updateStep('data-loading');

      this.updateStep('complete');
      this.state.isLoading = false;
      this.isInitialized = true;

      clearChunkReloadFlag();

      this.notify();
    } catch (error) {
      if (!this.state.error) {
        this.state.error = error instanceof Error ? error.message : 'Bootstrap failed';
      }
      this.state.currentStep = 'error';
      this.state.isLoading = false;
      this.isInitialized = false;
      this.notify();
    }
  }

  public cleanup(): void {
    cleanupSocket();
    cleanupNetworkMonitor();
    this.authUnsubscribe?.();
    this.authUnsubscribe = null;
    this.isInitialized = false;
  }

  retry(): void {
    resetNetworkState();
    cleanupNetworkMonitor();

    this.isInitialized = false;
    void this.bootstrap();
  }
}

export const appBootstrapService = new AppBootstrapService();
