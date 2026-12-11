import { ProtocolFileService } from './ProtocolFileService';

const copyOf = (fileText: string) => ({ fileText, fileName: 'plate.json', isDirty: true });

describe('the recovery copy', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('leaves no older copy to restore when the browser storage is full', () => {
    ProtocolFileService.saveRecoveryCopy(copyOf('older'));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    ProtocolFileService.saveRecoveryCopy(copyOf('newer'));
    expect(ProtocolFileService.loadRecoveryCopy()).toBeUndefined();
  });
});
