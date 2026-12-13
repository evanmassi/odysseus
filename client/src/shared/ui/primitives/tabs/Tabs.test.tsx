import { useState } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { Tab, Tabs } from './Tabs';

const LETTER_PX = 10;

const resized = new Set<() => void>();
const textWidth = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get');
const textLeft = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get');

const widthOf = (element: HTMLElement) => (element.textContent ?? '').length * LETTER_PX;
const before = (element: HTMLElement): HTMLElement[] => {
  const previous = element.previousElementSibling;
  return previous instanceof HTMLElement ? [...before(previous), previous] : [];
};

beforeEach(() => {
  resized.clear();
  textWidth.mockImplementation(function (this: HTMLElement) {
    return widthOf(this);
  });
  textLeft.mockImplementation(function (this: HTMLElement) {
    return before(this).reduce((left, element) => left + widthOf(element), 0);
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private widths = new Map<HTMLElement, number>();
      constructor(private onResize: () => void) {
        resized.add(this.check);
      }
      private check = () => {
        const isChanged = [...this.widths].some(([element, width]) => widthOf(element) !== width);
        if (isChanged) this.onResize();
      };
      observe(element: HTMLElement) {
        if (element.role !== 'tablist') this.widths.set(element, widthOf(element));
      }
      unobserve(element: HTMLElement) {
        this.widths.delete(element);
      }
      disconnect() {
        this.widths.clear();
      }
    }
  );
});

afterAll(() => {
  textWidth.mockRestore();
  textLeft.mockRestore();
  vi.unstubAllGlobals();
});

const tile = () => {
  const { width, transform } =
    screen.getByRole('tablist').querySelector<HTMLElement>(':scope > [aria-hidden]')?.style ?? {};
  return { width, transform };
};

const twoTabs = (first: string, second: string) => (
  <Tabs value="second" onChange={() => undefined} orientation="horizontal">
    <Tab id="first">{first}</Tab>
    <Tab id="second">{second}</Tab>
  </Tabs>
);

function GrowingName() {
  const [name, setName] = useState('Dose');
  return <span onDoubleClick={() => setName('Dose response')}>{name}</span>;
}

describe('the highlighted tile behind the active tab', () => {
  it('fits the tab when its name changes', () => {
    const { rerender } = render(twoTabs('Setup', 'Dose'));
    expect(tile()).toEqual({ width: '40px', transform: 'translate(50px, 0px)' });
    rerender(twoTabs('Setup', 'Dose response'));
    expect(tile()).toEqual({ width: '130px', transform: 'translate(50px, 0px)' });
  });

  it('follows the tab when the name of one before it changes', () => {
    const { rerender } = render(twoTabs('Setup', 'Dose'));
    rerender(twoTabs('Setup day', 'Dose'));
    expect(tile()).toEqual({ width: '40px', transform: 'translate(90px, 0px)' });
  });

  it('fits what stands in for the active tab while it is renamed, and follows it', () => {
    const renaming = (typed: string) => (
      <Tabs value="second" onChange={() => undefined} orientation="horizontal">
        <Tab id="first">Setup</Tab>
        <span data-tab-tile="active">{typed}</span>
        <Tab id="third">Notes</Tab>
      </Tabs>
    );
    const { rerender } = render(twoTabs('Setup', 'Dose response'));
    rerender(renaming('Dose'));
    expect(tile()).toEqual({ width: '40px', transform: 'translate(50px, 0px)' });
    screen.getByText('Dose').textContent = 'Dose 2';
    act(() => resized.forEach(check => check()));
    expect(tile()).toEqual({ width: '60px', transform: 'translate(50px, 0px)' });
  });

  it('fits a tab that changes on its own', () => {
    render(
      <Tabs value="second" onChange={() => undefined} orientation="horizontal">
        <Tab id="first">Setup</Tab>
        <Tab id="second">
          <GrowingName />
        </Tab>
      </Tabs>
    );
    fireEvent.doubleClick(screen.getByText('Dose'));
    act(() => resized.forEach(check => check()));
    expect(tile()).toEqual({ width: '130px', transform: 'translate(50px, 0px)' });
  });
});
