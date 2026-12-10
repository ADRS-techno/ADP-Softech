import { extractTextFromDocument } from "./src/utils/documentText";

const buildPdf = (lines: string[]): Buffer => {
  const content = [
    "BT",
    "/F1 12 Tf",
    "14 TL",
    "72 720 Td",
    ...lines.map((line, index) =>
      index === 0 ? `(${line}) Tj` : `T* (${line}) Tj`
    ),
    "ET",
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const offsets: number[] = [];
  let position = parts[0].length;

  objects.forEach((body, index) => {
    const objectHeader = `${index + 1} 0 obj\n`;
    const objectText = `${objectHeader}${body}\nendobj\n`;
    offsets.push(position);
    const buffer = Buffer.from(objectText, "latin1");
    parts.push(buffer);
    position += buffer.length;
  });

  const xrefOffset = position;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    xref += `${offset.toString().padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  parts.push(Buffer.from(xref, "latin1"));

  return Buffer.concat(parts);
};

const main = async () => {
  const pdf = buildPdf([
    "Senior Backend Engineer",
    "Location: Pune, India",
    "Employment Type: Full-time",
    "Experience: 5-8 years",
    "Skills: Node.js, TypeScript, MongoDB",
    "Responsibilities:",
    "- Build APIs",
    "Requirements:",
    "- 5+ years experience",
  ]);
  console.log(pdf.length);
  console.log(await extractTextFromDocument(pdf, "application/pdf"));
};

void main();
