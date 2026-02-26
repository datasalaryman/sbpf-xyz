import {
  Account,
  InstructionDataField,
  INSTRUCTION_DATA_TYPES,
  Offset,
  SPL_MINT_FIELDS,
  SPL_TOKEN_FIELDS,
  TOKEN2022_MINT_FIELDS,
  SYSVAR_CLOCK_FIELDS,
  SYSVAR_RENT_FIELDS,
} from "../types";

const ACCOUNT_PADDING_BYTES = 10240;
const PROGRAM_ID_BYTES = 32;

export type AccountMemoryRange = {
  name: string;
  type: Account["type"];
  start: number;
  end: number;
  size: number;
  dataStart: number;
  dataEnd: number;
};

export type InstructionFieldRange = {
  name: string;
  type: InstructionDataField["type"];
  start: number;
  end: number;
  size: number;
};

export type MemoryFieldSegment = {
  name: string;
  start: number;
  end: number;
  size: number;
  category: "meta" | "account" | "instruction" | "padding" | "alignment";
  accountName?: string;
};

export type MemoryLayout = {
  offsets: Offset[];
  accountRanges: AccountMemoryRange[];
  instructionDataLenOffset: number;
  instructionDataStart: number;
  instructionDataEnd: number;
  instructionFieldRanges: InstructionFieldRange[];
  fieldSegments: MemoryFieldSegment[];
  programIdOffset: number;
  totalBytes: number;
};

const getFieldSize = (field: {
  type: InstructionDataField["type"];
  size?: number;
}) => {
  if (field.type === "[u8;N]") {
    return field.size || 1;
  }

  return INSTRUCTION_DATA_TYPES[field.type];
};

export const calculateMemoryLayout = (
  accounts: Account[],
  instructionData: InstructionDataField[]
): MemoryLayout => {
  let currentOffset = 0x0008;
  const offsets: Offset[] = [];
  const accountRanges: AccountMemoryRange[] = [];
  const fieldSegments: MemoryFieldSegment[] = [];

  const addSegment = (
    name: string,
    start: number,
    size: number,
    category: MemoryFieldSegment["category"],
    accountName?: string
  ) => {
    if (size <= 0) {
      return;
    }

    fieldSegments.push({
      name,
      start,
      end: start + size,
      size,
      category,
      accountName,
    });
  };

  const addOffset = (
    accountName: string,
    fieldName: string,
    size?: number,
    comment?: string
  ) => {
    offsets.push({
      name: `${accountName}_${fieldName}`,
      offset: "0x" + currentOffset.toString(16).padStart(4, "0"),
      comment,
    });
    addSegment(`${accountName}_${fieldName}`, currentOffset, size || 0, "account", accountName);
    currentOffset += size || 0;
  };

  const align = () => {
    if (currentOffset % 8 !== 0) {
      const alignmentPadding = 8 - (currentOffset % 8);
      currentOffset += alignmentPadding;
      return alignmentPadding;
    }

    return 0;
  };

  const addStructuredDataSegments = (
    accountName: string,
    dataStartOffset: number,
    dataLength: number,
    fields: {
      name: string;
      offset: number;
      size: number;
    }[]
  ) => {
    const orderedFields = [...fields].sort((a, b) => a.offset - b.offset);
    let cursor = 0;

    orderedFields.forEach((field, index) => {
      if (field.offset > cursor) {
        addSegment(
          `${accountName}_PADDING_${index + 1}`,
          dataStartOffset + cursor,
          field.offset - cursor,
          "account",
          accountName
        );
      }

      addSegment(
        `${accountName}_${field.name.toUpperCase()}`,
        dataStartOffset + field.offset,
        field.size,
        "account",
        accountName
      );
      cursor = Math.max(cursor, field.offset + field.size);
    });

    if (cursor < dataLength) {
      addSegment(
        `${accountName}_PADDING_TAIL`,
        dataStartOffset + cursor,
        dataLength - cursor,
        "account",
        accountName
      );
    }
  };

  offsets.push({
    name: "NUM_ACCOUNTS",
    offset: "0x0000",
  });
  addSegment("NUM_ACCOUNTS", 0, 8, "meta");

  accounts.forEach((account, index) => {
    const accountName = account.name.replace(/ /g, "_").toUpperCase();
    const accountStart = currentOffset;

    addOffset(accountName, "HEADER", 8);
    addOffset(accountName, "KEY", 32);
    addOffset(accountName, "OWNER", 32);
    addOffset(accountName, "LAMPORTS", 8);
    addOffset(accountName, "DATA_LEN", 8);

    const dataStartOffset = currentOffset;

    const shouldShowDataOffset = !(
      account.type === "SPL Mint" ||
      account.type === "SPL Token" ||
      account.type === "Sysvar Clock" ||
      account.type === "Sysvar Rent" ||
      (account.type === "TypedAccount" &&
        account.customFields &&
        account.customFields.length > 0)
    );

    if (shouldShowDataOffset) {
      addOffset(accountName, "DATA", 0);
    }

    if (account.type === "SPL Mint") {
      const accountFields = SPL_MINT_FIELDS.map((field) => ({
        name: field.name,
        offset: field.offset,
        size: INSTRUCTION_DATA_TYPES[field.type],
      }));

      SPL_MINT_FIELDS.forEach((field) => {
        const fieldSize = INSTRUCTION_DATA_TYPES[field.type];
        offsets.push({
          name: `${accountName}_${field.name.toUpperCase()}`,
          offset: "0x" + (dataStartOffset + field.offset).toString(16).padStart(4, "0"),
          comment: `${field.type} (${fieldSize} bytes)`,
        });
      });

      addStructuredDataSegments(accountName, dataStartOffset, account.dataLength, accountFields);
      currentOffset += account.dataLength;
    } else if (account.type === "SPL Token") {
      const accountFields = SPL_TOKEN_FIELDS.map((field) => ({
        name: field.name,
        offset: field.offset,
        size: INSTRUCTION_DATA_TYPES[field.type],
      }));

      SPL_TOKEN_FIELDS.forEach((field) => {
        const fieldSize = INSTRUCTION_DATA_TYPES[field.type];
        offsets.push({
          name: `${accountName}_${field.name.toUpperCase()}`,
          offset: "0x" + (dataStartOffset + field.offset).toString(16).padStart(4, "0"),
          comment: `${field.type} (${fieldSize} bytes)`,
        });
      });

      addStructuredDataSegments(accountName, dataStartOffset, account.dataLength, accountFields);
      currentOffset += account.dataLength;
    } else if (account.type === "Sysvar Clock") {
      const accountFields = SYSVAR_CLOCK_FIELDS.map((field) => ({
        name: field.name,
        offset: field.offset,
        size: INSTRUCTION_DATA_TYPES[field.type],
      }));

      SYSVAR_CLOCK_FIELDS.forEach((field) => {
        const fieldSize = INSTRUCTION_DATA_TYPES[field.type];
        offsets.push({
          name: `${accountName}_${field.name.toUpperCase()}`,
          offset: "0x" + (dataStartOffset + field.offset).toString(16).padStart(4, "0"),
          comment: `${field.type} (${fieldSize} bytes)`,
        });
      });

      addStructuredDataSegments(accountName, dataStartOffset, account.dataLength, accountFields);
      currentOffset += account.dataLength;
    } else if (account.type === "Sysvar Rent") {
      const accountFields = SYSVAR_RENT_FIELDS.map((field) => ({
        name: field.name,
        offset: field.offset,
        size: INSTRUCTION_DATA_TYPES[field.type],
      }));

      SYSVAR_RENT_FIELDS.forEach((field) => {
        const fieldSize = INSTRUCTION_DATA_TYPES[field.type];
        offsets.push({
          name: `${accountName}_${field.name.toUpperCase()}`,
          offset: "0x" + (dataStartOffset + field.offset).toString(16).padStart(4, "0"),
          comment: `${field.type} (${fieldSize} bytes)`,
        });
      });

      addStructuredDataSegments(accountName, dataStartOffset, account.dataLength, accountFields);
      currentOffset += account.dataLength;
    } else if (account.type === "Token2022 Mint") {
      const accountFields = TOKEN2022_MINT_FIELDS.map((field) => ({
        name: field.name,
        offset: field.offset,
        size: INSTRUCTION_DATA_TYPES[field.type],
      }));

      TOKEN2022_MINT_FIELDS.forEach((field) => {
        const fieldSize = INSTRUCTION_DATA_TYPES[field.type];
        offsets.push({
          name: `${accountName}_${field.name.toUpperCase()}`,
          offset: "0x" + (dataStartOffset + field.offset).toString(16).padStart(4, "0"),
          comment: `${field.type} (${fieldSize} bytes)`,
        });
      });

      addStructuredDataSegments(accountName, dataStartOffset, account.dataLength, accountFields);
      currentOffset += account.dataLength;
    } else if (account.type === "TypedAccount" && account.customFields) {
      let fieldOffset = 0;
      account.customFields.forEach((field) => {
        const fieldSize = getFieldSize(field);

        offsets.push({
          name: `${accountName}_${field.name.toUpperCase()}`,
          offset: "0x" + (dataStartOffset + fieldOffset).toString(16).padStart(4, "0"),
          comment: `${field.type}${field.type === "[u8;N]" ? `[${field.size}]` : ""} (${fieldSize} bytes)`,
        });

        addSegment(
          `${accountName}_${field.name.toUpperCase()}`,
          dataStartOffset + fieldOffset,
          fieldSize,
          "account",
          accountName
        );

        fieldOffset += fieldSize;
      });

      if (fieldOffset < account.dataLength) {
        addSegment(
          `${accountName}_PADDING_TAIL`,
          dataStartOffset + fieldOffset,
          account.dataLength - fieldOffset,
          "account",
          accountName
        );
      }

      currentOffset += account.dataLength;
    } else {
      addSegment(`${accountName}_DATA`, dataStartOffset, account.dataLength, "account", accountName);
      currentOffset += account.dataLength;
    }

    addSegment(`${accountName}_PADDING`, currentOffset, ACCOUNT_PADDING_BYTES, "padding", accountName);
    currentOffset += ACCOUNT_PADDING_BYTES;

    addSegment(`${accountName}_RENT_EXEMPTION`, currentOffset, 8, "account", accountName);
    currentOffset += 8;

    const alignmentPadding = align();
    if (alignmentPadding > 0) {
      addSegment(
        `${accountName}_ALIGNMENT_PADDING`,
        currentOffset - alignmentPadding,
        alignmentPadding,
        "alignment",
        accountName
      );
    }

    accountRanges.push({
      name: account.name.trim() || `ACCOUNT${index + 1}`,
      type: account.type,
      start: accountStart,
      end: currentOffset,
      size: currentOffset - accountStart,
      dataStart: dataStartOffset,
      dataEnd: dataStartOffset + account.dataLength,
    });
  });

  const instructionDataLenOffset = currentOffset;
  offsets.push({
    name: "INSTRUCTION_DATA_LEN",
    offset: "0x" + currentOffset.toString(16).padStart(4, "0"),
  });
  addSegment("INSTRUCTION_DATA_LEN", currentOffset, 8, "meta");
  currentOffset += 8;

  const instructionDataStart = currentOffset;
  offsets.push({
    name: "INSTRUCTION_DATA",
    offset: "0x" + instructionDataStart.toString(16).padStart(4, "0"),
  });

  const instructionFieldRanges: InstructionFieldRange[] = instructionData.map((field) => {
    const fieldSize = getFieldSize(field);
    const fieldStart = currentOffset;

    offsets.push({
      name: `INSTRUCTION_${field.name.toUpperCase()}`,
      offset: "0x" + currentOffset.toString(16).padStart(4, "0"),
      comment: `${field.type}${field.type === "[u8;N]" ? `[${field.size}]` : ""} (${fieldSize} bytes)`,
    });

    addSegment(`INSTRUCTION_${field.name.toUpperCase()}`, currentOffset, fieldSize, "instruction");
    currentOffset += fieldSize;

    return {
      name: field.name,
      type: field.type,
      start: fieldStart,
      end: currentOffset,
      size: fieldSize,
    };
  });

  const instructionDataEnd = currentOffset;
  const programIdOffset = currentOffset;

  offsets.push({
    name: "PROGRAM_ID",
    offset: "0x" + programIdOffset.toString(16).padStart(4, "0"),
  });
  addSegment("PROGRAM_ID", currentOffset, PROGRAM_ID_BYTES, "meta");
  currentOffset += PROGRAM_ID_BYTES;

  return {
    offsets,
    accountRanges,
    instructionDataLenOffset,
    instructionDataStart,
    instructionDataEnd,
    instructionFieldRanges,
    fieldSegments,
    programIdOffset,
    totalBytes: currentOffset,
  };
};
