import tubeInside from '../../../../assets/dilution-pictures/tube-inside.webp';
import tubeOutline from '../../../../assets/dilution-pictures/tube-outline.webp';
import vialInside from '../../../../assets/dilution-pictures/vial-inside.webp';
import vialOutline from '../../../../assets/dilution-pictures/vial-outline.webp';
import { dilutionArrowPoints, type Point } from '../../../../utils/dilutions/dilutionArrow';
import { bodySpanOf, SHAPE_PARTS } from '../../../../utils/plateMap/labwareShapes';
import { SHAPE_METRICS } from '../../../../utils/plateMap/labwareSizing';
import { seriesTint, tinted, WELL_EDGE_TINT } from '../../../../utils/plateMap/wellContents';
import { CELLS_PER_WELL, REPLICATES, TOP_POSITION } from '../../../../utils/terms/termList';
import { labwarePart } from '../plateMap/WorkbenchLabwareShape';

import type { DilutionPrep } from '../../../../utils/dilutions/dilutionPrep';

type ReadyPrep = Extract<DilutionPrep, { kind: 'ready' }>;
type PrepPoint = ReadyPrep['points'][number];

interface WorkbenchDilutionStripPreviewProps {
  prep: ReadyPrep;
  svgId: string;
}

interface Vessel {
  inside: string;
  outline: string;
  aspect: number;
  inner: readonly [left: number, top: number, right: number, bottom: number];
}

interface StripRow {
  key: string;
  label: string;
  isMain: boolean;
  textOf: (point: PrepPoint) => string;
}

const TUBE: Vessel = {
  inside: tubeInside,
  outline: tubeOutline,
  aspect: 0.6278,
  inner: [0.5708, 0.3083, 0.8982, 0.9639],
};
const VIAL: Vessel = {
  inside: vialInside,
  outline: vialOutline,
  aspect: 0.55,
  inner: [0.0657, 0.225, 0.9343, 0.9639],
};

const TUBE_HEIGHT = 168;
const VIAL_HEIGHT = 140;
const TUBE_GAP = 98;
const BASE = 236;
const VIAL_X = 6;
const VIAL_GAP = 14;
const FIRST_TUBE_X = 116;
const ARC_ABOVE_TUBE = 30;
const ARC_STEP = 20;
const MOUTH_DEPTH = 0.76;
const SURFACE_LINE = 3;
const FULLEST_LEVEL = 0.92;
const VIAL_LEVEL = 0.6;
const TUBE_TEXT_AT = 0.6;
const VIAL_TEXT_AT = 0.66;
const AMOUNT_FONT = 14;
const UNIT_FONT = 10;
const MONO_CHARACTER = 0.6;
const ROW_GAP = 15;
const FALLBACK_COLOR = 'hsl(var(--primary))';
const HALO = 'fill-foreground stroke-background font-mono font-bold';
const UNUSED_OPACITY = 0.4;
const ONE_TUBE = 'One tube';
const MICROTUBE_CAPACITY = 1500;
const CONICALS = [
  { shape: 'conical15', capacity: 15000, height: 200 },
  { shape: 'conical50', capacity: 50000, height: 190 },
] as const;
const TUBE_LINE = 6;
const CONICAL_GAP = 14;

type Conical = (typeof CONICALS)[number];

const conicalFor = (microliters: number): Conical | undefined =>
  microliters <= MICROTUBE_CAPACITY
    ? undefined
    : (CONICALS.find(conical => microliters <= conical.capacity) ?? CONICALS[CONICALS.length - 1]);

const conicalScale = ({ shape, height }: Conical) => height / SHAPE_METRICS[shape].height;

const conicalWidth = (conical: Conical) =>
  SHAPE_METRICS[conical.shape].width * conicalScale(conical);

const capBottomOf = ({ shape }: Conical) =>
  Math.max(
    ...SHAPE_PARTS[shape].flatMap(part =>
      part.role === 'cap' && 'rect' in part ? [part.rect[1] + part.rect[3]] : []
    )
  );

const widthOf = (vessel: Vessel, height: number) => height * vessel.aspect;

const centerOf = (vessel: Vessel, x: number, height: number) =>
  x + (widthOf(vessel, height) * (vessel.inner[0] + vessel.inner[2])) / 2;

const fittedFont = (text: string, room: number) =>
  Math.min(AMOUNT_FONT, room / (Math.max(text.length, 1) * MONO_CHARACTER));

function splitAmount(text: string): [amount: string, unit: string] {
  const match = /^(\S+)\s+(.+)$/.exec(text);
  return match ? [match[1], match[2]] : [text, ''];
}

const toPath = (points: readonly Point[]) =>
  points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function stripRows(prep: ReadyPrep): StripRow[] {
  const replicates: StripRow[] = prep.isUneven
    ? [
        {
          key: 'wells',
          label: REPLICATES.word,
          isMain: false,
          textOf: point => String(point.wells),
        },
      ]
    : [];
  if (prep.drugs.length > 1) {
    return [
      ...prep.drugs.map((drug, at) => ({
        key: `final-${drug.key}`,
        label: drug.subject,
        isMain: true,
        textOf: (point: PrepPoint) => point.drugs[at].final,
      })),
      ...prep.drugs.map((drug, at) => ({
        key: `working-${drug.key}`,
        label: `${drug.subject} (${prep.strength})`,
        isMain: false,
        textOf: (point: PrepPoint) => point.drugs[at].workingConc,
      })),
      ...replicates,
    ];
  }
  return [
    { key: 'final', label: prep.finalLabel, isMain: true, textOf: point => point.drugs[0].final },
    ...(prep.points.some(point => point.drugs[0].cellsPerWell)
      ? [
          {
            key: 'cells',
            label: CELLS_PER_WELL.word,
            isMain: false,
            textOf: (point: PrepPoint) => point.drugs[0].cellsPerWell ?? '',
          },
        ]
      : []),
    {
      key: 'working',
      label: prep.workingLabel,
      isMain: false,
      textOf: point => point.drugs[0].workingConc,
    },
    ...replicates,
  ];
}

export function WorkbenchDilutionStripPreview({ prep, svgId }: WorkbenchDilutionStripPreviewProps) {
  const isJoined = prep.drugs.length > 1;
  const colors = prep.drugs.map(drug => drug.color ?? FALLBACK_COLOR);
  const conicals = prep.points.map(point => conicalFor(point.microliters));
  const tallest = Math.max(TUBE_HEIGHT, ...conicals.map(conical => conical?.height ?? 0));
  const lift = (prep.drugs.length - 1) * ARC_STEP + tallest - TUBE_HEIGHT;
  const base = BASE + lift;
  const tubeGap = Math.max(
    TUBE_GAP,
    ...conicals.map(conical => (conical ? conicalWidth(conical) + CONICAL_GAP : 0))
  );
  const vialWidth = widthOf(VIAL, VIAL_HEIGHT);
  const vialPitch = vialWidth + VIAL_GAP;
  const firstTubeX = FIRST_TUBE_X + (prep.drugs.length - 1) * vialPitch;
  const lastPoint = prep.points.length - 1;
  const tubeX = (index: number) => firstTubeX + index * tubeGap;
  const tubeWidth = widthOf(TUBE, TUBE_HEIGHT);
  const mouthY = base - TUBE_HEIGHT * MOUTH_DEPTH;
  const arcTop = base - tallest - ARC_ABOVE_TUBE;
  const vialTop = base - VIAL_HEIGHT;
  const vialX = (at: number) => VIAL_X + at * vialPitch;
  const vialCenter = (at: number) => vialX(at) + vialWidth / 2;
  const rows = stripRows(prep);
  const missing = Math.max(0, (prep.platePoints ?? 0) - prep.points.length);
  const isUnused = (index: number) => prep.platePoints !== undefined && index >= prep.platePoints;
  const width = tubeX(prep.points.length + missing) + 10;
  const height = base + 20 + (rows.length + 1) * ROW_GAP;
  const maskId = (vessel: 'tube' | 'vial', part: 'inside' | 'outline') =>
    `${svgId}-${vessel}-${part}`;
  const clipId = (conical: Conical) => `${svgId}-${conical.shape}`;
  const tubeCenter = (index: number) => centerOf(TUBE, tubeX(index), TUBE_HEIGHT);
  const tubeTop = (index: number) => base - (conicals[index]?.height ?? TUBE_HEIGHT);
  const pourInto = (index: number): Point => [
    tubeCenter(index) + 7,
    (conicals[index] ? tubeTop(index) : mouthY) - 6,
  ];
  const pourFrom = (index: number): Point => [tubeCenter(index) + 17, tubeTop(index) - 2];

  const vessel = (
    shape: Vessel,
    kind: 'tube' | 'vial',
    x: number,
    vesselHeight: number,
    level: number,
    tint: number,
    fills: readonly string[],
    outlineClass: string
  ) => {
    const vesselWidth = widthOf(shape, vesselHeight);
    const top = base - vesselHeight;
    const [innerLeft, innerTop, innerRight, innerBottom] = shape.inner;
    const surface =
      vesselHeight * (1 - innerBottom) + (innerBottom - innerTop) * vesselHeight * level;
    const innerX = x + vesselWidth * innerLeft;
    const partWidth = (vesselWidth * (innerRight - innerLeft)) / fills.length;
    const partX = (at: number) => (at ? innerX + at * partWidth : x);
    const partSpan = (at: number) =>
      fills.length === 1
        ? vesselWidth
        : at === 0
          ? innerX + partWidth - x
          : at === fills.length - 1
            ? x + vesselWidth - partX(at)
            : partWidth;
    return (
      <>
        <g mask={`url(#${maskId(kind, 'inside')})`}>
          <rect x={x} y={top} width={vesselWidth} height={vesselHeight} fill="none" />
          {fills.map((fill, at) => (
            <g key={at}>
              <rect
                x={partX(at)}
                y={base - surface}
                width={partSpan(at)}
                height={surface}
                style={{ fill: tinted(fill, tint) }}
              />
              <rect
                x={partX(at)}
                y={base - surface}
                width={partSpan(at)}
                height={SURFACE_LINE}
                style={{ fill: tinted(fill, WELL_EDGE_TINT) }}
              />
            </g>
          ))}
        </g>
        <rect
          x={x}
          y={top}
          width={vesselWidth}
          height={vesselHeight}
          mask={`url(#${maskId(kind, 'outline')})`}
          className={outlineClass}
        />
      </>
    );
  };

  const conicalTube = (
    conical: Conical,
    index: number,
    level: number,
    tint: number,
    fills: readonly string[]
  ) => {
    const { width: shapeWidth, height: shapeHeight } = SHAPE_METRICS[conical.shape];
    const scale = conicalScale(conical);
    const [left, right] = bodySpanOf(conical.shape);
    const capBottom = capBottomOf(conical);
    const surface = shapeHeight - (shapeHeight - capBottom) * level;
    const partWidth = (right - left) / fills.length;
    return (
      <g
        transform={`translate(${tubeCenter(index) - (shapeWidth * scale) / 2} ${tubeTop(index)}) scale(${scale})`}
      >
        <g clipPath={`url(#${clipId(conical)})`}>
          {fills.map((fill, at) => (
            <g key={at}>
              <rect
                x={left + at * partWidth}
                y={surface}
                width={partWidth}
                height={shapeHeight - surface}
                style={{ fill: tinted(fill, tint) }}
              />
              <rect
                x={left + at * partWidth}
                y={surface}
                width={partWidth}
                height={SURFACE_LINE / scale}
                style={{ fill: tinted(fill, WELL_EDGE_TINT) }}
              />
            </g>
          ))}
        </g>
        {SHAPE_PARTS[conical.shape].map((part, at) =>
          labwarePart(part, at, {
            className: 'fill-none stroke-foreground',
            strokeWidth: TUBE_LINE / scale,
            strokeLinejoin: 'round',
            strokeLinecap: 'round',
          })
        )}
      </g>
    );
  };

  const amountText = (text: string, centerX: number, y: number, room: number) => {
    const [amount, unit] = splitAmount(text);
    const size = fittedFont(amount, room);
    return (
      <text
        x={centerX}
        y={y}
        className={HALO}
        paintOrder="stroke"
        strokeWidth={4}
        strokeLinejoin="round"
      >
        <tspan fontSize={size}>{amount}</tspan>
        {unit && (
          <tspan x={centerX} dy={UNIT_FONT + 1} fontSize={Math.min(UNIT_FONT, size)}>
            {unit}
          </tspan>
        )}
      </text>
    );
  };

  const arrow = (from: Point, to: Point, volume: string, top: number) => (
    <>
      <polygon
        points={toPath(dilutionArrowPoints(from, to, top))}
        strokeWidth={1}
        strokeLinejoin="round"
        className="fill-muted-foreground stroke-muted-foreground"
      />
      <text
        x={from[0] + (to[0] - from[0]) * 0.6}
        y={top - 9}
        fontSize={13}
        className={HALO}
        paintOrder="stroke"
        strokeWidth={4}
        strokeLinejoin="round"
      >
        {volume}
      </text>
    </>
  );

  const tubeRoom = tubeWidth * (TUBE.inner[2] - TUBE.inner[0]) - 2;
  const roomIn = (conical: Conical | undefined) => {
    if (!conical) return tubeRoom;
    const [left, right] = bodySpanOf(conical.shape);
    return (right - left) * conicalScale(conical) - TUBE_LINE * 2;
  };
  const textYIn = (index: number) => {
    const conical = conicals[index];
    if (!conical) return base - TUBE_HEIGHT + TUBE_HEIGHT * TUBE_TEXT_AT;
    const capBottom = tubeTop(index) + capBottomOf(conical) * conicalScale(conical);
    return (capBottom + base) / 2;
  };
  const vialRoom = vialWidth * (VIAL.inner[2] - VIAL.inner[0]) - 2;
  const rowY = (row: number) => base + 20 + row * ROW_GAP;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      className="my-1.5 block h-auto max-w-full"
      textAnchor="middle"
      aria-label="How to make this series"
    >
      <defs>
        {CONICALS.map(conical => (
          <clipPath key={conical.shape} id={clipId(conical)}>
            {SHAPE_PARTS[conical.shape].flatMap((part, at) =>
              part.role === 'body' ? [labwarePart(part, at, {})] : []
            )}
          </clipPath>
        ))}
        {(
          [
            ['tube', TUBE],
            ['vial', VIAL],
          ] as const
        ).flatMap(([kind, shape]) =>
          (['inside', 'outline'] as const).map(part => (
            <mask
              key={`${kind}-${part}`}
              id={maskId(kind, part)}
              maskUnits="objectBoundingBox"
              maskContentUnits="objectBoundingBox"
              style={{ maskType: 'alpha' }}
            >
              <image href={shape[part]} width={1} height={1} preserveAspectRatio="none" />
            </mask>
          ))
        )}
      </defs>
      {prep.drugs.map((drug, at) => {
        const hasStockIssue = drug.stock.kind === 'ask' || drug.stock.kind === 'problem';
        return (
          <g key={drug.key}>
            {vessel(
              VIAL,
              'vial',
              vialX(at),
              VIAL_HEIGHT,
              VIAL_LEVEL,
              seriesTint(0),
              [colors[at]],
              hasStockIssue ? 'fill-warning-text' : 'fill-foreground'
            )}
            {amountText(
              drug.stockShown ?? '?',
              vialCenter(at),
              vialTop + VIAL_HEIGHT * VIAL_TEXT_AT,
              vialRoom
            )}
            <text x={vialCenter(at)} y={rowY(0)} fontSize={11} className="fill-muted-foreground">
              {isJoined ? drug.subject : 'Stock'}
            </text>
          </g>
        );
      })}
      {rows.map(({ key, label }, index) => (
        <text
          key={key}
          x={0}
          y={rowY(index + 1)}
          fontSize={11}
          textAnchor="start"
          className="fill-muted-foreground"
        >
          {label}
        </text>
      ))}
      {prep.points.map((point, index) => {
        const center = tubeCenter(index);
        const tint = seriesTint(lastPoint ? index / lastPoint : 0);
        const conical = conicals[index];
        return (
          <g key={point.point} opacity={isUnused(index) ? UNUSED_OPACITY : undefined}>
            {isUnused(index) && <title>Not used on the plate</title>}
            {conical
              ? conicalTube(
                  conical,
                  index,
                  Math.min(1, point.microliters / conical.capacity),
                  tint,
                  colors
                )
              : vessel(
                  TUBE,
                  'tube',
                  tubeX(index),
                  TUBE_HEIGHT,
                  point.level * FULLEST_LEVEL,
                  tint,
                  colors,
                  'fill-foreground'
                )}
            {amountText(point.volume, center, textYIn(index), roomIn(conical))}
            <text x={center} y={rowY(0)} fontSize={11} className="fill-muted-foreground">
              {index ? point.point : prep.points.length > 1 ? TOP_POSITION : ONE_TUBE}
            </text>
            {rows.map(({ key, isMain, textOf }, row) => (
              <text
                key={key}
                x={center}
                y={rowY(row + 1)}
                fontSize={isMain ? 13 : 11}
                fontWeight={isMain ? 600 : undefined}
                className={`font-mono ${isMain ? 'fill-foreground' : 'fill-muted-foreground'}`}
              >
                {textOf(point)}
              </text>
            ))}
          </g>
        );
      })}
      {Array.from({ length: missing }, (_, offset) => {
        const index = prep.points.length + offset;
        const x = tubeX(index);
        return (
          <g key={`missing-${index}`}>
            <title>Used on the plate, but no tube is made</title>
            {vessel(TUBE, 'tube', x, TUBE_HEIGHT, 0, 0, colors, 'fill-warning-text')}
            <text
              x={centerOf(TUBE, x, TUBE_HEIGHT)}
              y={rowY(0)}
              fontSize={11}
              className="fill-warning-text"
            >
              {index + 1}
            </text>
          </g>
        );
      })}
      {prep.drugs.map((drug, at) => (
        <g key={drug.key}>
          {arrow(
            [vialCenter(at) + 6, vialTop - 6],
            pourInto(0),
            drug.stockText ?? '?',
            arcTop - (prep.drugs.length - 1 - at) * ARC_STEP
          )}
        </g>
      ))}
      {prep.points.slice(1).map((point, offset) => (
        <g key={point.point}>
          {arrow(pourFrom(offset), pourInto(offset + 1), prep.transferText, arcTop)}
        </g>
      ))}
    </svg>
  );
}
