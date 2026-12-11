import { useWorkbenchStore } from '../../../../stores/workbenchStore';
import { nameKey, type CalculationResult } from '../../../../utils/formulas/boardCalculation';
import { WorkbenchTreeRail, type TreeRailPlace } from '../../board/WorkbenchTreeRail';

import { WorkbenchCalculationWorkingRow } from './WorkbenchCalculationWorkingRow';

import type { WorkingNode, WorkingRef } from '../../../../utils/formulas/workingTree';

interface WorkbenchCalculationWorkingChainProps {
  name: string;
  result: CalculationResult | undefined;
  shortName: (name: string) => string;
  followed: ReadonlySet<string>;
  onFollow: (name: string) => void;
  onAddMissing?: (name: string) => void;
}

interface ChainLevelProps extends WorkbenchCalculationWorkingChainProps {
  depth: number;
  rail: TreeRailPlace | undefined;
}

const LEVEL_INDENT = 18;
const RAIL_OFFSET = 4;

const railLeft = (depth: number) => (depth - 1) * LEVEL_INDENT + RAIL_OFFSET;

function workedOutRefs(node: WorkingNode): WorkingRef[] {
  switch (node.kind) {
    case 'ref':
      return node.source === 'calculation' ? [node] : [];
    case 'literal':
      return [];
    case 'group':
      return workedOutRefs(node.inner);
    case 'negate':
      return workedOutRefs(node.operand);
    case 'call':
      return node.args.flatMap(workedOutRefs);
    case 'binary':
      return [...workedOutRefs(node.left), ...workedOutRefs(node.right)];
  }
}

function FollowedLevel({
  calculationId,
  ...rest
}: Omit<ChainLevelProps, 'result'> & { calculationId: string }) {
  const result = useWorkbenchStore(state => state.board.results.get(calculationId));
  return <ChainLevel {...rest} result={result} />;
}

function ChainLevel({ depth, rail, ...props }: ChainLevelProps) {
  const { result, shortName, followed, onFollow, onAddMissing } = props;
  const shared = { shortName, followed, onFollow, onAddMissing };
  const working = result?.status === 'ok' && result.showsWorking ? result.working : undefined;
  const opened = working
    ? [...new Map(workedOutRefs(working).map(ref => [ref.id, ref])).values()].filter(ref =>
        followed.has(nameKey(ref.name))
      )
    : [];
  return (
    <>
      <div className="relative py-1" style={{ paddingLeft: depth * LEVEL_INDENT }}>
        {rail && <WorkbenchTreeRail place={rail} color={undefined} left={railLeft(depth)} />}
        <WorkbenchCalculationWorkingRow {...props} />
      </div>
      {opened.length > 0 && (
        <div className="relative">
          {rail === 'middle' && (
            <WorkbenchTreeRail place="passing" color={undefined} left={railLeft(depth)} />
          )}
          {opened.map((ref, index) => (
            <FollowedLevel
              key={ref.id}
              {...shared}
              name={ref.name}
              calculationId={ref.id}
              depth={depth + 1}
              rail={index === opened.length - 1 ? 'end' : 'middle'}
            />
          ))}
        </div>
      )}
    </>
  );
}

export function WorkbenchCalculationWorkingChain(props: WorkbenchCalculationWorkingChainProps) {
  return <ChainLevel {...props} depth={0} rail={undefined} />;
}
