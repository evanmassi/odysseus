import { blankProtocol } from '../protocolFile/blankProtocol';

import { keepFluorInFile, saveFluorInFile } from './fileFluors';

describe('keepDyeInFile', () => {
  it('adds a fluor once, however it is spelled', () => {
    const draft = blankProtocol();
    keepFluorInFile(draft, { name: ' Qx 512 ', lasers: [488], peak: 512 });
    keepFluorInFile(draft, { name: 'qx-512', lasers: [640], peak: 700 });
    expect(draft.fluors).toEqual([{ name: 'Qx 512', lasers: [488], peak: 512 }]);
  });
});

describe('saveFluorInFile', () => {
  it('takes the new lasers and peak when a name is added again', () => {
    const draft = blankProtocol();
    saveFluorInFile(draft, { name: 'Qx 512', lasers: [488], peak: 512 });
    saveFluorInFile(draft, { name: 'qx-512', lasers: [640], peak: 700 });
    expect(draft.fluors).toEqual([{ name: 'qx-512', lasers: [640], peak: 700 }]);
  });

  it('leaves one fluor when it is renamed to another of your own', () => {
    const draft = blankProtocol();
    draft.fluors.push(
      { name: 'Qx 512', lasers: [488], peak: 512 },
      { name: 'Qx 700', lasers: [640], peak: 700 }
    );
    saveFluorInFile(draft, { name: 'Qx 700', lasers: [561], peak: 705 }, 'Qx 512');
    expect(draft.fluors).toEqual([{ name: 'Qx 700', lasers: [561], peak: 705 }]);
  });
});
