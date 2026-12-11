import { fireEvent } from '@testing-library/react';
import { AllSelection, EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

import { noteBodyOf, noteDocOf } from './noteDocument';

import type { NotePart } from '@odysseus/shared-schemas';

const quoted: NotePart[] = [
  {
    kind: 'paragraph',
    runs: [
      { kind: 'text', text: 'Add ' },
      { kind: 'reference', name: 'Per well', id: 'v1' },
    ],
  },
];

let view: EditorView;

const openNote = (body: NotePart[]) => {
  view = new EditorView(document.body.appendChild(document.createElement('div')), {
    state: EditorState.create({ doc: noteDocOf(body) }),
  });
};

const copyAll = () => view.serializeForClipboard(new AllSelection(view.state.doc).content());

const pasteOverAll = (html: string) => {
  view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
  const clipboardData = { getData: (type: string) => (type === 'text/html' ? html : '') };
  fireEvent.paste(view.dom, { clipboardData });
  return noteBodyOf(view.state.doc);
};

afterEach(() => view.destroy());

describe('copying and pasting in a note', () => {
  it('keeps the link of a quote copied and pasted back', () => {
    openNote(quoted);
    expect(pasteOverAll(copyAll().dom.innerHTML)).toEqual(quoted);
  });

  it('copies a quote as its name in plain text', () => {
    openNote(quoted);
    expect(copyAll().text).toBe('Add Per well');
  });

  it('pastes from Google Docs keeping only the bold and italic that were there', () => {
    openNote([]);
    const span = (style: string, words: string) =>
      `<span style="font-size:11pt;${style}white-space:pre-wrap;">${words}</span>`;
    const pasted = [
      '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr">',
      span('font-weight:400;font-style:normal;', 'Spin '),
      span('font-weight:700;font-style:normal;', '5 min'),
      span('font-weight:400;font-style:normal;', ' at '),
      span('font-weight:400;font-style:italic;', '4 °C'),
      '</p></b>',
    ].join('');
    expect(pasteOverAll(pasted)).toEqual([
      {
        kind: 'paragraph',
        runs: [
          { kind: 'text', text: 'Spin ' },
          { kind: 'text', text: '5 min', isBold: true },
          { kind: 'text', text: ' at ' },
          { kind: 'text', text: '4 °C', isItalic: true },
        ],
      },
    ]);
  });

  it('pastes a numbered list from its first number, as it will be saved', () => {
    openNote([]);
    pasteOverAll('<ol start="4"><li><p>Spin</p></li><li><p>Wash</p></li></ol>');
    expect(view.dom.querySelector('ol')).not.toHaveAttribute('start');
  });

  it('pastes a quote without a name as the text it shows', () => {
    openNote([]);
    expect(pasteOverAll('<p>Add <span data-reference="">10 µL</span></p>')).toEqual([
      { kind: 'paragraph', runs: [{ kind: 'text', text: 'Add 10 µL' }] },
    ]);
  });
});
