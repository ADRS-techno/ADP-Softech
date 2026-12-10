import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const DOC_MIME_TYPE = "application/msword";

const badRequestError = (message: string) =>
  Object.assign(new Error(message), { statusCode: 400 });

function readCfbStreams(buffer: Buffer): Map<string, Buffer> {
  const streams = new Map<string, Buffer>();
  if (buffer.length < 512) return streams;

  // OLE2 CFB magic header: D0 CF 11 E0 A1 B1 1A E1
  if (
    buffer[0] !== 0xd0 ||
    buffer[1] !== 0xcf ||
    buffer[2] !== 0x11 ||
    buffer[3] !== 0xe0
  ) {
    return streams;
  }

  const sectorShift = buffer.readUInt16LE(30);
  const miniSectorShift = buffer.readUInt16LE(32);
  const sectorSize = 1 << sectorShift;
  const miniSectorSize = 1 << miniSectorShift;
  if (sectorSize < 64 || miniSectorSize < 16) return streams;

  const firstDirSector = buffer.readInt32LE(48);
  const miniStreamCutoff = buffer.readUInt32LE(56);
  const firstMiniFatSector = buffer.readInt32LE(60);
  const firstDifatSector = buffer.readInt32LE(68);
  const numDifatSectors = buffer.readUInt32LE(72);

  const sectorOffset = (sector: number) => (sector + 1) * sectorSize;
  const readSector = (sector: number): Buffer | null => {
    const start = sectorOffset(sector);
    if (sector < 0 || start < 0 || start + sectorSize > buffer.length) {
      return null;
    }
    return buffer.subarray(start, start + sectorSize);
  };

  const fatSectorIds: number[] = [];
  for (let i = 0; i < 109; i += 1) {
    const id = buffer.readInt32LE(76 + i * 4);
    if (id >= 0) fatSectorIds.push(id);
  }

  let difatSector = firstDifatSector;
  let difatCount = 0;
  while (difatSector >= 0 && difatCount < numDifatSectors && difatCount < 1024) {
    const sec = readSector(difatSector);
    if (!sec) break;
    const entriesPerSector = sectorSize / 4 - 1;
    for (let i = 0; i < entriesPerSector; i += 1) {
      const id = sec.readInt32LE(i * 4);
      if (id >= 0) fatSectorIds.push(id);
    }
    difatSector = sec.readInt32LE(sectorSize - 4);
    difatCount += 1;
  }

  const fat: number[] = [];
  for (const fatSecId of fatSectorIds) {
    const sec = readSector(fatSecId);
    if (!sec) continue;
    for (let i = 0; i < sectorSize; i += 4) {
      fat.push(sec.readInt32LE(i));
    }
  }

  const readChain = (startSector: number, maxSize?: number): Buffer => {
    const chunks: Buffer[] = [];
    const visited = new Set<number>();
    let current = startSector;
    let total = 0;

    while (current >= 0 && current < fat.length && !visited.has(current)) {
      visited.add(current);
      const sec = readSector(current);
      if (!sec) break;
      chunks.push(sec);
      total += sec.length;
      if (maxSize !== undefined && total >= maxSize) break;
      current = fat[current];
    }

    const joined = Buffer.concat(chunks);
    return maxSize !== undefined ? joined.subarray(0, maxSize) : joined;
  };

  const dirBuffer = readChain(firstDirSector);
  if (!dirBuffer.length) return streams;

  const miniFatBuffer =
    firstMiniFatSector >= 0 ? readChain(firstMiniFatSector) : Buffer.alloc(0);
  const miniFat: number[] = [];
  for (let i = 0; i + 4 <= miniFatBuffer.length; i += 4) {
    miniFat.push(miniFatBuffer.readInt32LE(i));
  }

  let miniStreamBuffer: Buffer = Buffer.alloc(0);
  const entries: Array<{
    name: string;
    objType: number;
    startSector: number;
    size: number;
  }> = [];

  for (let offset = 0; offset + 128 <= dirBuffer.length; offset += 128) {
    const entry = dirBuffer.subarray(offset, offset + 128);
    const objType = entry[66];
    if (objType === 0) continue;
    const nameLen = entry.readUInt16LE(64);
    const name = entry
      .subarray(0, Math.min(64, Math.max(0, nameLen - 2)))
      .toString("utf16le");
    const startSector = entry.readInt32LE(116);
    const size = entry.readUInt32LE(120);
    if (objType === 5 && startSector >= 0) {
      miniStreamBuffer = readChain(startSector, size);
    }
    entries.push({ name, objType, startSector, size });
  }

  const readMiniChain = (startSector: number, size: number): Buffer => {
    const chunks: Buffer[] = [];
    const visited = new Set<number>();
    let current = startSector;
    let total = 0;

    while (current >= 0 && current < miniFat.length && !visited.has(current)) {
      visited.add(current);
      const start = current * miniSectorSize;
      if (start + miniSectorSize > miniStreamBuffer.length) break;
      chunks.push(miniStreamBuffer.subarray(start, start + miniSectorSize));
      total += miniSectorSize;
      if (total >= size) break;
      current = miniFat[current];
    }

    return Buffer.concat(chunks).subarray(0, size);
  };

  for (const entry of entries) {
    if (entry.objType !== 2 || entry.startSector < 0 || entry.size <= 0) {
      continue;
    }
    const streamData =
      entry.size < miniStreamCutoff && miniStreamBuffer.length > 0
        ? readMiniChain(entry.startSector, entry.size)
        : readChain(entry.startSector, entry.size);
    streams.set(entry.name, streamData);
  }

  return streams;
}

function cleanWordBinaryText(raw: string): string {
  // Remove Word field instructions (\x13 ... \x14 display \x15)
  let output = "";
  let inFieldInstruction = false;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code === 0x13) {
      inFieldInstruction = true;
      continue;
    }
    if (code === 0x14 || code === 0x15) {
      inFieldInstruction = false;
      continue;
    }
    if (inFieldInstruction) continue;

    if (code === 0x0d || code === 0x0b) {
      output += "\n";
    } else if (code === 0x07) {
      output += "\t";
    } else if (code === 0x09 || code >= 0x20) {
      output += raw[i];
    }
  }
  return output;
}

function extractLegacyDocText(buffer: Buffer): string {
  const streams = readCfbStreams(buffer);
  const wordDoc = streams.get("WordDocument");
  if (!wordDoc || wordDoc.length < 0x1aa) {
    throw badRequestError(
      "The DOC file could not be read because it is malformed or unsupported."
    );
  }

  const flags = wordDoc.readUInt16LE(0x0a);
  const tableName = (flags & 0x0200) !== 0 ? "1Table" : "0Table";
  const tableStream = streams.get(tableName);

  const fcClx = wordDoc.readUInt32LE(0x1a2);
  const lcbClx = wordDoc.readUInt32LE(0x1a6);

  if (tableStream && lcbClx > 0 && fcClx + lcbClx <= tableStream.length) {
    const clx = tableStream.subarray(fcClx, fcClx + lcbClx);
    let offset = 0;
    while (offset < clx.length && clx[offset] === 0x01) {
      if (offset + 3 > clx.length) break;
      const cbGrpprl = clx.readUInt16LE(offset + 1);
      offset += 3 + cbGrpprl;
    }

    if (offset + 5 <= clx.length && clx[offset] === 0x02) {
      const lcb = clx.readUInt32LE(offset + 1);
      const plcPcd = clx.subarray(offset + 5, offset + 5 + lcb);
      const pieceCount = Math.floor((plcPcd.length - 4) / 12);

      if (pieceCount > 0) {
        let extracted = "";
        for (let i = 0; i < pieceCount; i += 1) {
          const cpStart = plcPcd.readUInt32LE(i * 4);
          const cpEnd = plcPcd.readUInt32LE((i + 1) * 4);
          const charCount = cpEnd - cpStart;
          if (charCount <= 0) continue;

          const pcdOffset = (pieceCount + 1) * 4 + i * 8;
          const fcRaw = plcPcd.readUInt32LE(pcdOffset + 2);
          const isCompressed = (fcRaw & 0x40000000) !== 0;

          if (isCompressed) {
            const byteOffset = (fcRaw & ~0x40000000) >>> 1;
            const slice = wordDoc.subarray(
              byteOffset,
              Math.min(wordDoc.length, byteOffset + charCount)
            );
            extracted += slice.toString("latin1");
          } else {
            const byteOffset = fcRaw;
            const slice = wordDoc.subarray(
              byteOffset,
              Math.min(wordDoc.length, byteOffset + charCount * 2)
            );
            extracted += slice.toString("utf16le");
          }
        }

        const cleaned = cleanWordBinaryText(extracted);
        if (cleaned.trim()) return cleaned;
      }
    }
  }

  // Fallback for simple WordDocument streams without a standard PlcPcd table
  const fcMin = wordDoc.readUInt32LE(0x18);
  const ccpText = wordDoc.readUInt32LE(0x4c);
  if (fcMin > 0 && ccpText > 0 && fcMin < wordDoc.length) {
    const fComplex = (flags & 0x0004) !== 0;
    if (!fComplex) {
      const unicodeSlice = wordDoc.subarray(
        fcMin,
        Math.min(wordDoc.length, fcMin + ccpText * 2)
      );
      const unicodeText = cleanWordBinaryText(unicodeSlice.toString("utf16le"));
      if (/[A-Za-z]{3,}/.test(unicodeText)) return unicodeText;

      const latinSlice = wordDoc.subarray(
        fcMin,
        Math.min(wordDoc.length, fcMin + ccpText)
      );
      return cleanWordBinaryText(latinSlice.toString("latin1"));
    }
  }

  throw badRequestError(
    "No readable text was found in the uploaded DOC file."
  );
}

export const extractTextFromDocument = async (
  fileBuffer: Buffer,
  mimeType: string
): Promise<string> => {
  if (!fileBuffer.length) {
    throw badRequestError("The uploaded job description file is empty.");
  }

  let text: string;

  if (mimeType === "application/pdf") {
    const parser = new PDFParse({
      data: new Uint8Array(fileBuffer),
      isEvalSupported: false,
      stopAtErrors: true,
    });

    try {
      const result = await parser.getText({ first: 100, pageJoiner: "\n" });
      if (result.total > 100) {
        throw badRequestError(
          "PDF job descriptions longer than 100 pages are not supported."
        );
      }
      text = result.text;
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "statusCode" in error
      ) {
        throw error;
      }
      throw badRequestError(
        "The PDF could not be read. It may be malformed, encrypted, or image-only."
      );
    } finally {
      await parser.destroy();
    }
  } else if (mimeType === DOCX_MIME_TYPE) {
    try {
      text = (await mammoth.extractRawText({ buffer: fileBuffer })).value;
    } catch {
      throw badRequestError(
        "The DOCX file could not be read because it is malformed or unsupported."
      );
    }
  } else if (mimeType === DOC_MIME_TYPE) {
    text = extractLegacyDocText(fileBuffer);
  } else {
    throw badRequestError(
      "Only PDF, DOC, and DOCX files are supported for JD text extraction."
    );
  }

  const cleanedText = text
    .replace(/\u0000/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleanedText) {
    throw badRequestError(
      "No readable text was found in the uploaded job description file."
    );
  }

  if (cleanedText.length > 1_000_000) {
    throw badRequestError(
      "The extracted job description text exceeds the supported size."
    );
  }

  return cleanedText;
};
