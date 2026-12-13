import { createId } from './createId';

describe('createId', () => {
  afterEach(() => vi.restoreAllMocks());

  it('never makes an id of digits alone, so records keyed by id keep their order', () => {
    vi.spyOn(crypto, 'randomUUID')
      .mockReturnValueOnce('12345678-0000-4000-8000-000000000000')
      .mockReturnValueOnce('1234567a-0000-4000-8000-000000000000');
    const id = createId();
    expect(Object.keys({ first: 1, [id]: 2 })).toEqual(['first', id]);
  });
});
