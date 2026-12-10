import { Schema } from 'prosemirror-model';
import { addListNodes } from 'prosemirror-schema-list';

const HEADING_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

type BaseNodeName = 'doc' | 'paragraph' | 'heading' | 'text' | 'reference';
type ListNodeName = 'bullet_list' | 'ordered_list' | 'list_item';
type MarkName = 'bold' | 'italic';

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
          tag: 'span[data-reference]',
          getAttrs: dom => ({ name: dom.getAttribute('data-reference') ?? '' }),
        },
      ],
      toDOM: node => ['span', { 'data-reference': node.attrs['name'] }, node.attrs['name']],
    },
  },
  marks: {
    bold: {
      parseDOM: [{ tag: 'strong' }, { tag: 'b' }],
      toDOM: () => ['strong', 0],
    },
    italic: {
      parseDOM: [{ tag: 'em' }, { tag: 'i' }],
      toDOM: () => ['em', 0],
    },
  },
});

export const noteSchema = new Schema<BaseNodeName | ListNodeName, MarkName>({
  nodes: addListNodes(baseSchema.spec.nodes, 'paragraph (bullet_list | ordered_list)*', 'block'),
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
