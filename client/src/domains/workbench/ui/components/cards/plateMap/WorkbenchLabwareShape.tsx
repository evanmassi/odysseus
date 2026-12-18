import type { CSSProperties, ReactNode, SVGAttributes } from 'react';

import { SHAPE_PARTS, type ShapePart } from '../../../../utils/plateMap/labwareShapes';
import { SHAPE_METRICS, type LabwareShape } from '../../../../utils/plateMap/labwareSizing';

interface ShapePartLook {
  className: string;
  style?: CSSProperties;
}

interface WorkbenchLabwareShapeProps {
  shape: LabwareShape;
  className: string;
  style?: CSSProperties;
  defs?: ReactNode;
  lookOf: (part: ShapePart) => ShapePartLook;
}

export function labwarePart(part: ShapePart, key: number, look: SVGAttributes<SVGElement>) {
  if ('rect' in part) {
    const [x, y, width, height, rx] = part.rect;
    return <rect key={key} {...look} x={x} y={y} width={width} height={height} rx={rx} />;
  }
  if ('circle' in part) {
    const [cx, cy, r] = part.circle;
    return <circle key={key} {...look} cx={cx} cy={cy} r={r} />;
  }
  return <path key={key} {...look} d={part.path} />;
}

export function WorkbenchLabwareShape({
  shape,
  className,
  style,
  defs,
  lookOf,
}: WorkbenchLabwareShapeProps) {
  const { width, height } = SHAPE_METRICS[shape];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} style={style} aria-hidden>
      {defs && <defs>{defs}</defs>}
      {SHAPE_PARTS[shape].map((part, index) =>
        labwarePart(part, index, { ...lookOf(part), vectorEffect: 'non-scaling-stroke' })
      )}
    </svg>
  );
}
