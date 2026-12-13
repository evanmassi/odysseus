import { createEvent, fireEvent, render, screen, within } from '@testing-library/react';

import { RestingTooltipProvider } from '@shared/ui';

import { useWorkbenchStore } from '../../../stores/workbenchStore';
import { blankProtocol } from '../../../utils/protocolFile/blankProtocol';

import { WorkbenchPageBar } from './WorkbenchPageBar';

const pageNames = () => useWorkbenchStore.getState().protocol.pages.map(page => page.name);

function openPages(names: readonly string[]) {
  const protocol = blankProtocol();
  protocol.pages = names.map(name => ({ id: name, name, steps: [] }));
  useWorkbenchStore.getState().openProtocol(protocol, 'pages.json');
  render(
    <RestingTooltipProvider>
      <WorkbenchPageBar />
    </RestingTooltipProvider>
  );
}

const addPage = () => fireEvent.click(screen.getByRole('button', { name: 'Add page' }));

describe('adding a page', () => {
  it('counts on from the pages there are', () => {
    openPages(['Page 1', 'Page 2']);
    addPage();
    expect(pageNames()).toEqual(['Page 1', 'Page 2', 'Page 3']);
  });

  it('never repeats the name of a page left after another was removed', () => {
    openPages(['Page 1', 'page 3']);
    addPage();
    expect(pageNames()).toEqual(['Page 1', 'page 3', 'Page 4']);
  });
});

describe('dragging the page tabs sideways', () => {
  it('scrolls without opening the page it was dragged by', () => {
    openPages(['Page 1', 'Page 2']);
    const tab = screen.getByRole('tab', { name: 'Page 2' });
    const point = (type: string, clientX: number) =>
      fireEvent(tab, new MouseEvent(type, { bubbles: true, buttons: 1, clientX }));
    point('pointerdown', 100);
    point('pointermove', 60);
    point('pointerup', 60);
    fireEvent.click(tab);
    expect(useWorkbenchStore.getState().activePageId).toBe('Page 1');
  });
});

describe('a page’s tab', () => {
  it('holds no controls of its own', () => {
    openPages(['Setup', 'Plates']);
    expect(within(screen.getByRole('tab', { name: 'Plates' })).queryAllByRole('button')).toEqual(
      []
    );
  });

  it('opens its page from anywhere on it but the ×', () => {
    openPages(['Setup', 'Plates']);
    const remove = screen.getByLabelText('Remove the Plates page');
    fireEvent.click(remove.parentElement!);
    expect(useWorkbenchStore.getState().activePageId).toBe('Plates');
    fireEvent.click(remove);
    expect(pageNames()).toEqual(['Setup']);
  });

  it('gets focus back once its rename is finished or dropped', () => {
    openPages(['Setup', 'Plates']);
    const rename = (from: string, to: string, key: string) => {
      fireEvent.keyDown(screen.getByRole('tab', { name: from }), { key: 'F2' });
      const box = screen.getByRole('textbox', { name: 'Page name' });
      fireEvent.change(box, { target: { value: to } });
      const press = createEvent.keyDown(box, { key });
      fireEvent(box, press);
      return press;
    };
    expect(rename('Plates', 'Layout', 'Enter').defaultPrevented).toBe(true);
    expect(screen.getByRole('tab', { name: 'Layout' })).toHaveFocus();
    rename('Layout', 'Other', 'Escape');
    expect(screen.getByRole('tab', { name: 'Layout' })).toHaveFocus();
  });
});
