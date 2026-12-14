import { wellKeyUnder } from './wellKeyUnder';

function replicateBlock() {
  const block = document.createElement('div');
  block.dataset['wellKey'] = 'p:A1';
  for (const [index, key] of ['p:A1', 'p:A2', 'p:A3'].entries()) {
    const part = document.createElement('i');
    part.dataset['wellKey'] = key;
    part.getBoundingClientRect = () => new DOMRect(index * 50, 0, 46, 40);
    block.append(part);
  }
  return block;
}

describe('the well under the pointer', () => {
  it('is the replicate pressed inside a block shown as one', () => {
    const block = replicateBlock();
    const at = { target: block.children[1], currentTarget: block, clientX: 60, clientY: 10 };
    expect(wellKeyUnder(at)).toBe('p:A2');
  });

  it('is the nearest replicate when the press lands between them or on the block’s edge', () => {
    const block = replicateBlock();
    const onBlock = { target: block, currentTarget: block };
    expect(wellKeyUnder({ ...onBlock, clientX: 99, clientY: 10 })).toBe('p:A3');
    expect(wellKeyUnder({ ...onBlock, clientX: 120, clientY: 43 })).toBe('p:A3');
  });

  it('is the well itself when it holds no replicates', () => {
    const well = document.createElement('div');
    well.dataset['wellKey'] = 'p:B2';
    expect(wellKeyUnder({ target: well, currentTarget: well, clientX: 0, clientY: 0 })).toBe(
      'p:B2'
    );
  });
});
