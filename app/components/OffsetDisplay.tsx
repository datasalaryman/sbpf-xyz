import { OffsetDisplayProps } from "../types";
import { Codeblock } from "@blueshift-gg/ui-components";
import { calculateMemoryLayout } from "../lib/memoryLayout";

const OffsetDisplay = ({ accounts, instructionData, language }: OffsetDisplayProps) => {
  const formatOffset = (name: string, offset: string, comment?: string) => {
    const commentText = comment ? ` // ${comment}` : "";

    switch (language) {
      case "Rust":
        return (
          <div className="leading-loose">
            <span className="text-[#bf9eee]">const</span>
            <span className="text-shade-secondary"> {name}:</span>
            <span className="text-[#bf9eee]"> usize</span>
            <span className="text-shade-secondary"> = </span>
            <span className="text-[#e7ee98]">{offset}</span>
            <span className="text-shade-secondary">;</span>
            <span className="text-[#62e884]">{commentText}</span>
          </div>
        );
      case "C":
        return (
          <div className="leading-loose">
            <span className="text-[#bf9eee]">#define</span>
            <span className="text-shade-secondary"> {name}</span>
            <span className="text-[#e7ee98]"> {offset}</span>
            <span className="text-[#62e884]">{commentText}</span>
          </div>
        );
      case "ASM":
        return (
          <div className="leading-loose">
            <span className="text-[#bf9eee]">.equ</span>
            <span className="text-shade-secondary"> {name}, </span>
            <span className="text-[#e7ee98]">{offset}</span>
            <span className="text-[#62e884]">{commentText}</span>
          </div>
        );
    }
  };

  const offsets = calculateMemoryLayout(accounts, instructionData).offsets;

  return (
    <Codeblock clipboardText={offsets.map((offset) => `${offset.name}: ${offset.offset}`).join("\n")} language={language === "ASM" ? "assembly" : language === "Rust" ? "rust" : "c"}>
      <div>
        {offsets.map((offset, idx) => (
          <div className="font-code font-medium text-sm px-4" key={idx}>{formatOffset(offset.name, offset.offset, offset.comment)}</div>
        ))}
      </div>
    </Codeblock>
  );
};

export default OffsetDisplay;
