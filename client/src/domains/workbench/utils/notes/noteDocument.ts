import { NOTE_MARKS, NOTE_NODES, noteSchema } from './noteSchema';

import type { NotePart, NoteRun } from '@odysseus/shared-schemas';
import type { Mark, Node, NodeType } from 'prosemirror-model';
import type { EditorState } from 'prosemirror-state';

type ListKind = Extract<NotePart['kind'], 'bullet' | 'numbered'>;

const LIST_TYPES: Readonly<Record<ListKind, NodeType>> = {
  bullet: NOTE_NODES.bulletList,
  numbered: NOTE_NODES.numberedList,
};

const isListKind = (kind: NotePart['kind']): kind is ListKind =>
  kind === 'bullet' || kind === 'numbered';

function runNode(run: NoteRun): Node {
  if (run.kind === 'reference') {
    return NOTE_NODES.reference.create({ name: run.name, id: run.id ?? '' });
  }
  const marks: Mark[] = [];
  if (run.isBold) marks.push(NOTE_MARKS.bold.create());
  if (run.isItalic) marks.push(NOTE_MARKS.italic.create());
  return noteSchema.text(run.text, marks);
}

interface ItemBuild {
  content: Node[];
  lists: ListBuild[];
}

interface ListBuild {
  kind: ListKind;
  items: ItemBuild[];
}

const isListBuild = (block: Node | ListBuild): block is ListBuild => 'items' in block;

const listNode = (list: ListBuild): Node =>
  LIST_TYPES[list.kind].create(
    null,
    list.items.map(item =>
      NOTE_NODES.listItem.create(null, [
        NOTE_NODES.paragraph.create(null, item.content),
        ...item.lists.map(listNode),
      ])
    )
  );

export function noteDocOf(body: readonly NotePart[]): Node {
  const blocks: Array<Node | ListBuild> = [];
  let open: ListBuild[] = [];
  for (const part of body) {
    const content = part.runs.map(runNode);
    if (!isListKind(part.kind)) {
      open = [];
      const type = part.kind === 'heading' ? NOTE_NODES.heading : NOTE_NODES.paragraph;
      blocks.push(type.create(null, content));
      continue;
    }
    const level = Math.min(part.level ?? 1, open.length + 1);
    open = open.slice(0, level);
    if (open[level - 1]?.kind !== part.kind) {
      const list: ListBuild = { kind: part.kind, items: [] };
      const parentItem = level > 1 ? open[level - 2]?.items.at(-1) : undefined;
      if (parentItem) parentItem.lists.push(list);
      else blocks.push(list);
      open[level - 1] = list;
    }
    open[level - 1]?.items.push({ content, lists: [] });
  }
  const nodes = blocks.map(block => (isListBuild(block) ? listNode(block) : block));
  return noteSchema.topNodeType.create(null, nodes.length ? nodes : NOTE_NODES.paragraph.create());
}

function runsOf(block: Node): NoteRun[] {
  const runs: NoteRun[] = [];
  block.forEach(child => {
    if (child.type === NOTE_NODES.reference) {
      const { name, id } = child.attrs as { name: string; id: string };
      runs.push({ kind: 'reference', name, ...(id && { id }) });
    } else if (child.text) {
      runs.push({
        kind: 'text',
        text: child.text,
        ...(NOTE_MARKS.bold.isInSet(child.marks) && { isBold: true }),
        ...(NOTE_MARKS.italic.isInSet(child.marks) && { isItalic: true }),
      });
    }
  });
  return runs;
}

const listKindOf = (type: NodeType): ListKind | undefined =>
  (Object.keys(LIST_TYPES) as ListKind[]).find(kind => LIST_TYPES[kind] === type);

const savedLevel = (depth: number): 2 | 3 => (depth > 2 ? 3 : 2);

function addListParts(list: Node, kind: ListKind, depth: number, parts: NotePart[]): void {
  list.forEach(item => {
    parts.push({
      kind,
      runs: item.firstChild ? runsOf(item.firstChild) : [],
      ...(depth > 1 && { level: savedLevel(depth) }),
    });
    item.forEach((child, _offset, index) => {
      const childKind = listKindOf(child.type);
      if (index > 0 && childKind) addListParts(child, childKind, depth + 1, parts);
    });
  });
}

export function noteBodyOf(doc: Node): NotePart[] {
  const parts: NotePart[] = [];
  doc.forEach(block => {
    const listKind = listKindOf(block.type);
    if (listKind) {
      addListParts(block, listKind, 1, parts);
      return;
    }
    parts.push({
      kind: block.type === NOTE_NODES.heading ? 'heading' : 'paragraph',
      runs: runsOf(block),
    });
  });
  return parts.some(part => part.runs.length) ? parts : [];
}

export function withNoteBody(state: EditorState, body: readonly NotePart[]): EditorState {
  const doc = noteDocOf(body);
  const start = state.doc.content.findDiffStart(doc.content);
  const end = state.doc.content.findDiffEnd(doc.content);
  if (start === null || !end) return state;
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  const replaced = state.tr.replace(start, end.a + overlap, doc.slice(start, end.b + overlap));
  return state.apply(replaced.setMeta('addToHistory', false));
}
