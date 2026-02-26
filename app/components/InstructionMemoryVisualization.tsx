import { Account, InstructionDataField } from "../types";
import { calculateMemoryLayout } from "../lib/memoryLayout";

type InstructionMemoryVisualizationProps = {
  accounts: Account[];
  instructionData: InstructionDataField[];
};

const formatHex = (value: number) => {
  return "0x" + value.toString(16).padStart(4, "0");
};

const getColorForField = (fieldName: string) => {
  let hash = 0;
  for (let i = 0; i < fieldName.length; i += 1) {
    hash = (hash << 5) - hash + fieldName.charCodeAt(i);
    hash |= 0;
  }

  const hue = Math.abs(hash) % 360;
  return `hsl(${hue} 72% 46%)`;
};

const InstructionMemoryVisualization = ({
  accounts,
  instructionData,
}: InstructionMemoryVisualizationProps) => {
  const layout = calculateMemoryLayout(accounts, instructionData);
  const baseSegments = layout.fieldSegments
    .map((segment) => ({
      ...segment,
      color:
        segment.category === "padding" || segment.category === "alignment"
          ? "hsl(220 9% 46%)"
          : getColorForField(segment.name),
    }));

  const MAX_ROWS = 12000;
  let renderedRows = 0;
  const visibleSegments: (typeof baseSegments[number] & {
    visibleSize: number;
    truncated: boolean;
  })[] = [];

  baseSegments.forEach((segment) => {
    const remaining = MAX_ROWS - renderedRows;
    if (remaining <= 0) {
      return;
    }

    const visibleSize = Math.min(segment.size, remaining);
    renderedRows += visibleSize;

    visibleSegments.push({
      ...segment,
      visibleSize,
      truncated: visibleSize < segment.size,
    });
  });

  const totalRows = baseSegments.reduce((sum, segment) => sum + segment.size, 0);
  const hiddenRows = Math.max(0, totalRows - renderedRows);


  return (
    <div className="flex flex-col gap-y-3">
      <p className="text-xs text-shade-tertiary">
        One row per byte. Left side shows byte bars, right side shows field labels.
      </p>
      <div className="max-h-[28rem] overflow-y-auto border border-border bg-card-foreground/30">
        {visibleSegments.length === 0 ? (
          <div className="p-3 text-xs text-shade-tertiary">
            Add accounts and instruction data fields to visualize bytes.
          </div>
        ) : (
          <div className="space-y-1 p-2">
            {visibleSegments.map((segment) => {
              const isUnused =
                segment.category === "padding" || segment.category === "alignment";
              const barCount = isUnused
                ? Math.min(segment.visibleSize, 5)
                : segment.visibleSize;
              const showEllipsis = isUnused && segment.visibleSize > 5;

              return (
                <div
                  key={`${segment.name}-${segment.start}`}
                  className="grid grid-cols-[140px_16px_1fr] items-stretch gap-2 border border-border bg-card-foreground/20 px-2 py-1"
                >
                  <div className="flex flex-col gap-[2px] py-1">
                    {Array.from({ length: barCount }, (_, byteIndex) => {
                      const byteOffset = segment.start + byteIndex;
                      return (
                        <div
                          key={`${segment.name}-${segment.start}-${byteIndex}`}
                          className="h-3 flex items-center gap-1"
                        >
                          <span className="w-[54px] text-right font-mono text-[10px] leading-3 text-shade-tertiary">
                            {formatHex(byteOffset)}
                          </span>
                          <span
                            className="h-[2px] w-9 rounded-full"
                            style={{ backgroundColor: segment.color }}
                          />
                        </div>
                      );
                    })}
                    {showEllipsis && (
                      <>
                        <div className="-mt-[2px] h-8 flex items-center gap-1">
                          <span className="w-[54px]" />
                          <div className="w-9 flex flex-col items-center justify-center">
                            <span className="block text-[16px] font-bold leading-[8px] text-center text-shade-secondary">⋅</span>
                            <span className="block text-[16px] font-bold leading-[8px] text-center text-shade-secondary">⋅</span>
                            <span className="block text-[16px] font-bold leading-[8px] text-center text-shade-secondary">⋅</span>
                          </div>
                        </div>
                        <div className="h-3 flex items-center gap-1">
                          <span className="w-[54px] text-right font-mono text-[10px] leading-3 text-shade-tertiary">
                            {formatHex(segment.start + segment.visibleSize - 1)}
                          </span>
                          <span
                            className="h-[2px] w-9 rounded-full"
                            style={{ backgroundColor: segment.color }}
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="relative">
                    <span className="absolute right-[2px] top-0 bottom-0 w-px bg-shade-tertiary/70" />
                    <span className="absolute right-[2px] top-0 h-px w-3 bg-shade-tertiary/70" />
                    <span className="absolute right-[2px] bottom-0 h-px w-3 bg-shade-tertiary/70" />
                    <span className="absolute right-[2px] top-1/2 h-px w-4 -translate-y-1/2 bg-shade-secondary" />
                  </div>

                  <div className="flex items-center py-1">
                    <p className="truncate text-[11px] text-shade-secondary">
                      <span className="font-semibold">
                        {isUnused ? "Unused Bytes" : segment.name}
                      </span>
                      <span className="text-shade-tertiary">
                        {" "}
                        ({segment.visibleSize} bytes)
                      </span>
                      {segment.truncated && (
                        <span className="text-warning"> (truncated)</span>
                      )}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {hiddenRows > 0 && (
        <p className="text-[11px] text-warning">
          Showing first {MAX_ROWS.toLocaleString()} bytes ({hiddenRows.toLocaleString()} more hidden for performance).
        </p>
      )}

    </div>
  );
};

export default InstructionMemoryVisualization;
