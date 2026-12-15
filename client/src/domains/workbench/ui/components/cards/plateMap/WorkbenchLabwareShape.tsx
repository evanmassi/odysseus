import type { CSSProperties, ReactNode } from 'react';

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
      {SHAPE_PARTS[shape].map((part, index) => {
        const look = { ...lookOf(part), vectorEffect: 'non-scaling-stroke' as const };
        if ('rect' in part) {
          const [x, y, partWidth, partHeight, rx] = part.rect;
          return (
            <rect key={index} {...look} x={x} y={y} width={partWidth} height={partHeight} rx={rx} />
          );
        }
        if ('circle' in part) {
          const [cx, cy, r] = part.circle;
          return <circle key={index} {...look} cx={cx} cy={cy} r={r} />;
        }
        return <path key={index} {...look} d={part.path} />;
      })}
    </svg>
  );
}
