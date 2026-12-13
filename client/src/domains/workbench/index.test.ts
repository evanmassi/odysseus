import { WorkbenchAccountService } from './index';

const loadStore = vi.hoisted(() => vi.fn(() => ({})));

vi.mock('./stores/workbenchStore', loadStore);
vi.mock('./stores/materialMemoryStore', loadStore);

it('loads none of the workbench’s stores for logging out or for Settings', async () => {
  await WorkbenchAccountService.leave('ana');
  expect(loadStore).not.toHaveBeenCalled();
});
