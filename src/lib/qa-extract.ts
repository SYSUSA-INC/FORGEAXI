import "server-only";

/**
 * BL-STAB-5 — the text of a contracting officer's Q&A file in whatever
 * format it was released: Word (tables kept as rows), Excel (one line per
 * row, a cell's line breaks folded), CSV, PDF or plain text. The pairs
 * are then read with `readQaPairs`. No AI here; a scanned file with no
 * text gives "".
 */
import { extractTextFromAny } from "@/lib/solicitation-extract";
import { csvToQaText, docxHtmlToQaText } from "@/lib/solicitation-qa-logic";
import { detectFormat, extractTextFromXlsx } from "@/lib/text-extract";

export async function extractQaText(bytes: Uint8Array, contentType: string, fileName: string): Promise<string> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv") || (contentType || "").toLowerCase() === "text/csv") {
    return csvToQaText(new TextDecoder("utf-8", { fatal: false }).decode(bytes));
  }
  const format = detectFormat(contentType, fileName);
  if (format === "docx") {
    try {
      const mammoth = (await import("mammoth")) as unknown as {
        convertToHtml: (input: { buffer: Buffer }) => Promise<{ value: string }>;
      };
      const html = (await mammoth.convertToHtml({ buffer: Buffer.from(bytes) })).value ?? "";
      const text = docxHtmlToQaText(html);
      if (text) return text;
    } catch {
      // Fall through to the plain read.
    }
  }
  if (format === "xlsx") return extractTextFromXlsx(bytes, { oneLinePerRow: true });
  return (await extractTextFromAny(bytes, contentType, fileName)).text;
}
