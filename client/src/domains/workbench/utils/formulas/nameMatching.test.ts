import { matchesWordStarts, matchesWordStartsInOrder } from './nameMatching';

describe('matchesWordStarts', () => {
  it('matches when every typed word starts a word in the text, in any order', () => {
    expect(matchesWordStarts('Drug X stock to take', 'sto dru')).toBe(true);
    expect(matchesWordStarts('Anti-CD3 volume per well', 'cd3 vol')).toBe(true);
    expect(matchesWordStarts('Wash volume', 'ash')).toBe(false);
  });

  it('matches everything when nothing is typed', () => {
    expect(matchesWordStarts('Spin time', '  ')).toBe(true);
  });
});

describe('matchesWordStartsInOrder', () => {
  it('matches when each typed word starts its own word in the text, first to last', () => {
    expect(matchesWordStartsInOrder('anti-CD3 conc.', 'anti-CD con')).toBe(true);
    expect(matchesWordStartsInOrder('Total volume', 'total-to')).toBe(false);
    expect(matchesWordStartsInOrder('Total volume', 'vol tot')).toBe(false);
  });

  it('reads a hyphen with a space beside it as a minus', () => {
    expect(matchesWordStartsInOrder('Total to take', 'total - to')).toBe(false);
  });
});
