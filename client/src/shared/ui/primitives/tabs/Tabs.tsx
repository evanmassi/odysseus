import {
  createContext,
  forwardRef,
  useContext,
  Children,
  useMemo,
  useState,
  useCallback,
  useLayoutEffect,
  useRef,
} from 'react';
import type { ReactNode, CSSProperties, MouseEvent } from 'react';

import { useIconPop } from '@shared/hooks';

export type TabOrientation = 'horizontal' | 'vertical';

export type TabSize = 'md' | 'sm';

type TabTextStyle = 'label' | 'name';

export type TabSpacing = 'loose' | 'snug';

interface TabsProps {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  orientation?: TabOrientation;
  size?: TabSize;
  textStyle?: TabTextStyle;
  spacing?: TabSpacing;
  className?: string;
}

interface TabProps {
  id: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
}

interface TabGroupProps {
  label: string;
  children: ReactNode;
}

interface TabsContextValue {
  value: string;
  onChange: (value: string) => void;
  orientation: TabOrientation;
  size: TabSize;
  textStyle: TabTextStyle;
  spacing: TabSpacing;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const context = useContext(TabsContext);
  if (!context) {
    throw new Error('Tab must be used within a Tabs component');
  }
  return context;
}

const BASE = 'font-medium relative z-10 focus:outline-none cursor-pointer';
const COLOR_FADE = 'transition-colors duration-150';

const TEXT_STYLE: Record<TabTextStyle, string> = {
  label: 'type-label',
  name: 'type-name',
};

const SIZE_TEXT: Record<TabSize, string> = {
  md: 'text-label-lg',
  sm: 'text-label-sm',
};

const TILE_PADDING: Record<TabSize, { button: string; trailing: string }> = {
  md: { button: 'px-4 py-2.5', trailing: 'pr-4' },
  sm: { button: 'px-3 py-2', trailing: 'pr-3' },
};

export const TAB_ACTIVE_TEXT = 'text-foreground phosphor-text';

const SNUG_HOVER = 'hover:bg-primary/5';

const HORIZONTAL_LIST: Record<TabSpacing, string> = {
  loose: 'relative flex items-center gap-6 px-4',
  snug: 'relative flex items-stretch gap-0.5',
};

export const TAB_INACTIVE_TEXT =
  'text-muted-foreground ' +
  'hover:text-foreground dark:hover:[text-shadow:0_0_8px_hsl(var(--sheen)/0.7)]';

export const TAB_TILE_HORIZONTAL =
  'bg-[linear-gradient(0deg,hsl(var(--primary)/0.1),hsl(var(--primary)/0.1))] ' +
  'shadow-[inset_0_-2px_0_0_hsl(var(--primary))] ' +
  'dark:bg-[linear-gradient(0deg,hsl(var(--primary)/var(--alpha-glow-wash-1))_0%,hsl(var(--primary)/var(--alpha-glow-wash-2))_18%,hsl(var(--primary)/var(--alpha-glow-wash-3))_48%,hsl(var(--primary)/var(--alpha-glow-wash-4))_78%,hsl(var(--primary)/0)_100%)] ' +
  'dark:shadow-[inset_0_-2px_0_0_hsl(var(--primary)),inset_0_-14px_36px_-10px_hsl(var(--primary)/var(--alpha-glow-edge-inner)),inset_1px_0_0_hsl(var(--primary)/var(--alpha-glow-edge-rim)),inset_-1px_0_0_hsl(var(--primary)/var(--alpha-glow-edge-rim)),0_0_20px_-4px_hsl(var(--primary)/var(--alpha-glow-outer-near)),0_0_48px_2px_hsl(var(--primary)/var(--alpha-glow-outer-far))]';

const TILE_VERTICAL =
  'bg-[linear-gradient(0deg,hsl(var(--primary)/0.1),hsl(var(--primary)/0.1))] ' +
  'shadow-[inset_2px_0_0_0_hsl(var(--primary))] ' +
  'dark:bg-[linear-gradient(90deg,hsl(var(--primary)/var(--alpha-glow-wash-1))_0%,hsl(var(--primary)/var(--alpha-glow-wash-2))_18%,hsl(var(--primary)/var(--alpha-glow-wash-3))_48%,hsl(var(--primary)/var(--alpha-glow-wash-4))_78%,hsl(var(--primary)/0)_100%)] ' +
  'dark:shadow-[inset_2px_0_0_0_hsl(var(--primary)),inset_14px_0_36px_-10px_hsl(var(--primary)/var(--alpha-glow-edge-inner)),inset_0_1px_0_hsl(var(--primary)/var(--alpha-glow-edge-rim)),inset_0_-1px_0_hsl(var(--primary)/var(--alpha-glow-edge-rim)),0_0_20px_-4px_hsl(var(--primary)/var(--alpha-glow-outer-near)),0_0_48px_2px_hsl(var(--primary)/var(--alpha-glow-outer-far))]';

export const TAB_INDICATOR_TRANSITION =
  'transition-[transform,width,height] duration-[280ms] ease-[cubic-bezier(0.32,0.72,0,1)]';

const tabTile = (tab: HTMLElement): HTMLElement =>
  tab.closest<HTMLElement>('[data-tab-tile]') ?? tab;

export function activeTabTile(tabs: HTMLElement): HTMLElement | undefined {
  const active = tabs.querySelector<HTMLElement>(
    '[role="tab"][aria-selected="true"], [data-tab-tile="active"]'
  );
  return active ? tabTile(active) : undefined;
}

export const Tab = forwardRef<HTMLButtonElement, TabProps>(function Tab(
  { id, icon, trailing, children },
  ref
) {
  const { value, onChange, orientation, size, textStyle, spacing } = useTabsContext();
  const isActive = value === id;
  const isVertical = orientation === 'vertical';

  const { isAnimating, trigger } = useIconPop();
  const handleMouseEnter = () => {
    if (isVertical) trigger();
  };

  const handleClick = () => onChange(id);
  const handleTileClick = (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element && !event.target.closest('button')) handleClick();
  };

  const padding = TILE_PADDING[size];
  const orientationClasses = isVertical
    ? `w-full flex items-center gap-2 ${padding.button} text-left min-w-0`
    : `flex items-center gap-2 ${padding.button}`;

  const textClass = `${TEXT_STYLE[textStyle]} ${SIZE_TEXT[size]}`;
  const tileClass = `${COLOR_FADE} ${isActive ? TAB_ACTIVE_TEXT : TAB_INACTIVE_TEXT} ${
    !isActive && spacing === 'snug' ? SNUG_HOVER : ''
  }`;

  const tab = (
    <button
      ref={ref}
      type="button"
      role="tab"
      aria-selected={isActive}
      tabIndex={0}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      className={`${BASE} ${textClass} ${orientationClasses} ${trailing ? 'pr-0 [text-shadow:inherit]' : tileClass}`}
    >
      {icon && (
        <span className={`flex-shrink-0 ${isAnimating ? 'animate-icon-pop' : ''}`}>{icon}</span>
      )}
      <span className={isVertical ? 'min-w-0 flex-1 break-words' : 'whitespace-nowrap'}>
        {children}
      </span>
    </button>
  );
  if (!trailing) return tab;

  return (
    <span
      data-tab-tile
      role="presentation"
      className={`flex cursor-pointer ${tileClass}`}
      onClick={handleTileClick}
    >
      {tab}
      <span
        className={`relative z-10 flex items-center whitespace-nowrap font-medium ${textClass} ${padding.trailing}`}
      >
        {trailing}
      </span>
    </span>
  );
});

// PITFALL: the group heading is decorative because a `tablist` may only own `tab` elements.
export function TabGroup({ label, children }: TabGroupProps) {
  return (
    <>
      <div
        aria-hidden
        className="px-3 pb-0.5 pt-2 type-label text-label-2xs tracking-label-wide text-foreground/40 first:pt-1"
      >
        {label}
      </div>
      {children}
    </>
  );
}

export function Tabs({
  value,
  onChange,
  children,
  orientation,
  size = 'md',
  textStyle = 'label',
  spacing = 'loose',
  className = '',
}: TabsProps) {
  const tabCount = Children.count(children);
  const resolvedOrientation = orientation ?? (tabCount <= 2 ? 'horizontal' : 'vertical');

  const contextValue = useMemo(
    () => ({ value, onChange, orientation: resolvedOrientation, size, textStyle, spacing }),
    [value, onChange, resolvedOrientation, size, textStyle, spacing]
  );

  const listRef = useRef<HTMLDivElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState<CSSProperties>({});
  const [hasMeasured, setHasMeasured] = useState(false);

  const recomputeIndicator = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const tile = activeTabTile(list);
    if (!tile) return;
    const transform = `translate(${tile.offsetLeft}px, ${tile.offsetTop}px)`;
    const { offsetWidth: width, offsetHeight: height } = tile;
    setIndicatorStyle(shown =>
      shown.transform === transform && shown.width === width && shown.height === height
        ? shown
        : { transform, width, height }
    );
    setHasMeasured(true);
  }, []);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    recomputeIndicator();
    const observer = new ResizeObserver(recomputeIndicator);
    observer.observe(list);
    list
      .querySelectorAll<HTMLElement>('[role="tab"], [data-tab-tile="active"]')
      .forEach(tab => observer.observe(tabTile(tab)));
    return () => observer.disconnect();
  }, [recomputeIndicator, value, children]);

  const containerClass =
    resolvedOrientation === 'vertical' ? 'relative flex flex-col gap-1' : HORIZONTAL_LIST[spacing];

  const indicatorClass = `pointer-events-none absolute top-0 left-0 before:content-[''] before:absolute before:inset-0 dark:before:bg-scanlines ${
    resolvedOrientation === 'horizontal' ? TAB_TILE_HORIZONTAL : TILE_VERTICAL
  } ${hasMeasured ? TAB_INDICATOR_TRANSITION : ''}`;

  return (
    <TabsContext.Provider value={contextValue}>
      <div
        ref={listRef}
        role="tablist"
        aria-orientation={resolvedOrientation}
        className={`${containerClass} ${className}`}
      >
        {children}
        <span aria-hidden className={indicatorClass} style={indicatorStyle} />
      </div>
    </TabsContext.Provider>
  );
}
