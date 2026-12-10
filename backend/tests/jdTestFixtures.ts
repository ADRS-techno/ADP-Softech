/**
 * Shared fixtures for job-description parsing tests. These helpers build real
 * document bytes so the tests exercise the same extraction path as production
 * without committing binary files.
 */

export const sampleJdText = `Senior Backend Engineer
Company: Acme Technologies
Job Code: BE-1042
Department: Platform Engineering
Location: Pune, India
Employment Type: Full-time
Experience: 5-8 years
Salary: ₹18,00,000 - ₹28,00,000 per annum
Number of openings: 3

About the role
We build APIs for enterprise customers.

Responsibilities:
- Design and build scalable Node.js services
- Work with MongoDB and AWS
- Mentor junior engineers

Requirements:
- 5+ years of backend experience
- Strong TypeScript, Node.js, and PostgreSQL skills
- Bachelor's degree in Computer Science or equivalent

Benefits:
- Health insurance
- Flexible working hours`;

const escapePdfText = (value: string): string =>
  value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

/**
 * Builds a minimal, valid single-page PDF containing the supplied text lines.
 * pdf.js (used by pdf-parse) can read this without any external dependency.
 */
export const buildPdf = (lines: string[]): Buffer => {
  const content = [
    "BT",
    "/F1 12 Tf",
    "14 TL",
    "72 720 Td",
    ...lines.map((line, index) =>
      index === 0
        ? `(${escapePdfText(line)}) Tj`
        : `T* (${escapePdfText(line)}) Tj`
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
    const objectBuffer = Buffer.from(
      `${index + 1} 0 obj\n${body}\nendobj\n`,
      "latin1"
    );
    offsets.push(position);
    parts.push(objectBuffer);
    position += objectBuffer.length;
  });

  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    xref += `${offset.toString().padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${position}\n%%EOF\n`;
  parts.push(Buffer.from(xref, "latin1"));

  return Buffer.concat(parts);
};

/**
 * Minimal DOCX containing a frontend-engineer JD. Stored as base64 because
 * DOCX is a zip archive and the test environment has no zip writer.
 */
const SAMPLE_DOCX_BASE64 =
  "UEsDBBQAAAAIAAZeiV2b/TfqrQAAACkBAAALAAAAX3JlbHMvLnJlbHONzzsOwjAMBuCrRN5pWgaEUNMuCKkrKgewEjetaB5KwqO3JwMDRQyMtn9/luv2aWZ2pxAnZwVURQmMrHRqslrApT9t9sBiQqtwdpYELBShbeozzZjyShwnH1k2bBQwpuQPnEc5ksFYOE82TwYXDKZcBs09yitq4tuy3PHwacDaZJ0SEDpVAesXT//YbhgmSUcnb4Zs+nHiK5FlDJqSgIcLiqt3u8gs8KbmqxebF1BLAwQUAAAACAAGXoldVDrfKTsBAAC2AgAAEQAAAHdvcmQvZG9jdW1lbnQueG1sjVLRSgMxEPyVkFfbpkopcvRaKLQgiEirH5Am2+tqsolJzuv9vbkrKohwfZlks8wMO9nF6mwN+4QQ0VHJbydTzoCU00hVyV9ftuN7zmKSpKVxBCVvIfLVctEU2qnaAiWWBSgWTclPKflCiKhOYGWcOA+Ue0cXrEy5DJVoXNA+OAUxZn1rxN10OhdWIvFO8uB0252+g9BBWu6B0AW2DY4SkGYbqpAAwkJ03Q5Dj/4v8dEpmfJQBVsDVdLUoR6xB9IoB6kb641r++FeWg8F29bGjBNaGKaePQTMCWbWbDxnLcgQB1n7dzQmFmwHUqVRb7pXAX2+PzkNk7dhiR1E7yjiAQ0mhFgMMsZsXaPRrIEDk94bvOR1jdVHjQG6fK6ymd1cYmDuyI7f/wg/Qf2rEEGl5yD6h8taiN+VW34BUEsDBBQAAAAIAAZeiV15bjPX6AAAAK0BAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbH1QyU7DMBD9FWuuKHHggBCK0wPLETiUDxjZk8SqN3nc0v49Tlt6QIXjzFv1+tXeO7GjzDYGBbdtB4KCjsaGScHn+rV5AMEFg0EXAyk4EMNq6NeHRCyqNrCCuZT0KCXrmTxyGxOFiowxeyz1zJNMqDc4kbzrunupYygUSlMWDxj6Zxpx64p42df3qUcmxyCeTsQlSwGm5KzGUnG5C+ZXSnNOaKvyyOHZJr6pBJBXExbk74Cz7r0Ok60h8YG5vKGvLPkVs5Em6q2vyvZ/mys94zhaTRf94pZy1MRcF/euvSAebfjpL49zD99QSwECFAAUAAAACAAGXoldm/036q0AAAApAQAACwAAAAAAAAAAAAAAAAAAAAAAX3JlbHMvLnJlbHNQSwECFAAUAAAACAAGXoldVDrfKTsBAAC2AgAAEQAAAAAAAAAAAAAAAADWAAAAd29yZC9kb2N1bWVudC54bWxQSwECFAAUAAAACAAGXoldeW4z1+gAAACtAQAAEwAAAAAAAAAAAAAAAABAAgAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLBQYAAAAAAwADALkAAABZAwAAAAA=";

export const sampleDocxBuffer = (): Buffer =>
  Buffer.from(SAMPLE_DOCX_BASE64, "base64");

export const samplePdfBuffer = (): Buffer =>
  buildPdf([
    "Senior Backend Engineer",
    "Location: Pune, India",
    "Employment Type: Full-time",
    "Experience: 5-8 years",
    "Salary: USD 120000 - 160000 per year",
    "Skills: Node.js, TypeScript, MongoDB",
    "Responsibilities:",
    "- Build APIs",
    "Requirements:",
    "- 5+ years experience",
  ]);
