import { ProtocolFileService } from './ProtocolFileService';
import { RecoveryCopyService } from './RecoveryCopyService';

interface AccountStores {
  leaveAccount: (userId: string) => Promise<void>;
  discardAccount: (userId: string) => void;
}

let stores: AccountStores | undefined;

const clearedChannel = new BroadcastChannel('odysseus-workbench-cleared');
clearedChannel.onmessage = ({ data }: MessageEvent<string>) => removeSavedData(data);

export const labMemoryKey = (userId: string) => `odysseus-workbench-lab-memory:${userId}`;

function removeSavedData(userId: string): void {
  stores?.discardAccount(userId);
  RecoveryCopyService.removeAll(userId);
  localStorage.removeItem(labMemoryKey(userId));
}

export class WorkbenchAccountService {
  // PITFALL: the stores arrive with the Workbench page; until then nothing is in memory, and loading them just to log out would pull in the whole page.
  static connectStores(loaded: AccountStores): void {
    stores = loaded;
  }

  static async leave(userId: string): Promise<void> {
    await stores?.leaveAccount(userId);
  }

  static hasLabMemory(userId: string): boolean {
    try {
      const { state } = JSON.parse(localStorage.getItem(labMemoryKey(userId)) ?? '') as {
        state: { memory: Record<string, object> };
      };
      return Object.values(state.memory).some(remembered => Object.keys(remembered).length > 0);
    } catch {
      return false;
    }
  }

  static async clear(userId: string): Promise<void> {
    removeSavedData(userId);
    clearedChannel.postMessage(userId);
    await ProtocolFileService.forgetFiles(userId);
  }
}
