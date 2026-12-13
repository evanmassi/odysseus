import { Schema, type DOMOutputSpec, type Node } from 'prosemirror-model';
import { addListNodes } from 'prosemirror-schema-list';

import {
  readReferenceBody,
  REFERENCE_ATTRIBUTE,
  REFERENCE_ELEMENT,
  referenceBody,
  type NameReference,
} from '../formulas/nameReferences';

const HEADING_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const BOLD_WEIGHT = /^(bold(er)?|[5-9]\d{2,})$/;

type BaseNodeName = 'doc' | 'paragraph' | 'heading' | 'text' | 'reference';
type ListNodeName = 'bullet_list' | 'ordered_list' | 'list_item';
type MarkName = 'bold' | 'italic';

export function quotedReference({ attrs }: Node): NameReference {
  const { name, id } = attrs as { name: string; id: string };
  return id ? { name, id } : { name };
}

export const quoteElement = (quote: Node, text: string): DOMOutputSpec => [
  'span',
  { [REFERENCE_ATTRIBUTE]: referenceBody(quotedReference(quote)), contenteditable: 'false' },
  text,
];

const baseSchema = new Schema<BaseNodeName, MarkName>({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      group: 'block',
      content: 'inline*',
      parseDOM: [{ tag: 'p' }],
      toDOM: () => ['p', 0],
    },
    heading: {
      group: 'block',
      content: 'inline*',
      defining: true,
      parseDOM: HEADING_TAGS.map(tag => ({ tag })),
      toDOM: () => ['h3', 0],
    },
    text: { group: 'inline' },
    reference: {
      group: 'inline',
      inline: true,
      atom: true,
      attrs: { name: {}, id: { default: '' } },
      parseDOM: [
        {
          tag: `span${REFERENCE_ELEMENT}`,
          getAttrs: dom => {
            const { name, id = '' } = readReferenceBody(
              dom.getAttribute(REFERENCE_ATTRIBUTE) ?? ''
            );
            return name ? { name, id } : false;
          },
        },
      ],
      toDOM: quote => quoteElement(quote, quote.attrs['name']),
    },
  },
  marks: {
    bold: {
      parseDOM: [
        { tag: 'strong' },
        // PITFALL: Google Docs wraps a whole paste in <b style="font-weight:normal">; its real bold is a font-weight.
        { tag: 'b', getAttrs: dom => dom.style.fontWeight !== 'normal' && null },
        { style: 'font-weight=400', clearMark: mark => mark.type.name === 'bold' },
        { style: 'font-weight', getAttrs: value => BOLD_WEIGHT.test(value) && null },
      ],
      toDOM: () => ['strong', 0],
    },
    italic: {
      parseDOM: [
        { tag: 'em' },
        { tag: 'i' },
        { style: 'font-style=italic' },
        { style: 'font-style=normal', clearMark: mark => mark.type.name === 'italic' },
      ],
      toDOM: () => ['em', 0],
    },
  },
});

const listNodes = addListNodes(
  baseSchema.spec.nodes,
  'paragraph (bullet_list | ordered_list)*',
  'block'
);

export const noteSchema = new Schema<BaseNodeName | ListNodeName, MarkName>({
  nodes: listNodes.update('ordered_list', {
    ...listNodes.get('ordered_list'),
    parseDOM: [{ tag: 'ol' }],
  }),
  marks: baseSchema.spec.marks,
});

export const NOTE_NODES = {
  paragraph: noteSchema.nodes.paragraph,
  heading: noteSchema.nodes.heading,
  reference: noteSchema.nodes.reference,
  bulletList: noteSchema.nodes.bullet_list,
  numberedList: noteSchema.nodes.ordered_list,
  listItem: noteSchema.nodes.list_item,
};

export const NOTE_MARKS = {
  bold: noteSchema.marks.bold,
  italic: noteSchema.marks.italic,
};

export const NOTE_LISTS = { bullet: NOTE_NODES.bulletList, numbered: NOTE_NODES.numberedList };

export const isNoteList = (node: Node): boolean =>
  node.type === NOTE_LISTS.bullet || node.type === NOTE_LISTS.numbered;
