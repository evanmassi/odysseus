import { bodySpanOf } from './labwareShapes';

describe('the body of a tube or flask', () => {
  it('spans from its leftmost to its rightmost edge, neck included', () => {
    expect(bodySpanOf('flask25')).toEqual([6, 54]);
    expect(bodySpanOf('micro')).toEqual([8, 38]);
    expect(bodySpanOf('facs')).toEqual([6, 24]);
    expect(bodySpanOf('dish')).toEqual([3, 97]);
  });
});
