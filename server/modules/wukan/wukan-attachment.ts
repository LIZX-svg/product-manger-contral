import { BadRequestException } from '@nestjs/common';
import { extname } from 'node:path';
import JSZip from 'jszip';
import { extractRawText } from 'mammoth';
import { read, utils } from 'xlsx';

export type BoardFile = { originalname: string; buffer: Buffer };
type FileType = 'pdf' | 'docx' | 'xlsx' | 'text' | 'image';
type Attachment = { name: string; mimeType: string; type: FileType };
export type AttachmentExtract = { text: string; locator: string; limited: boolean };

export const boardAnalysisBytes = 8 * 1024 * 1024;
const textLimit = 14000;
const documentTypes = {
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx', 'word/document.xml'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx', 'xl/workbook.xml'],
} as const;

function fileName(raw: string) {
  const asUtf8 = /^[\x00-\xff]+$/.test(raw) ? Buffer.from(raw, 'latin1').toString('utf8') : raw;
  const corrected = asUtf8.includes('\ufffd') ? raw : asUtf8;
  return corrected.replace(/^.*[\\/]/, '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255);
}

function decode(buffer: Buffer) {
  const utf16le = buffer[0] === 0xff && buffer[1] === 0xfe;
  const utf16be = buffer[0] === 0xfe && buffer[1] === 0xff;
  const result = new TextDecoder(utf16le ? 'utf-16le' : utf16be ? 'utf-16be' : 'utf-8', { fatal: true }).decode(buffer);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result)) throw new Error('Invalid text file');
  return result;
}

export async function inspectBoardFile(file: BoardFile): Promise<Attachment> {
  const name = fileName(file?.originalname ?? '');
  const bytes = file?.buffer;
  if (!name || !bytes?.length) throw new BadRequestException('请选择非空附件');
  const ext = extname(name).toLowerCase();
  if (bytes.toString('ascii', 0, 5) === '%PDF-' && ext === '.pdf') return { name, type: 'pdf', mimeType: 'application/pdf' };
  if (['.jpg', '.jpeg'].includes(ext) && bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])))
    return { name, type: 'image', mimeType: 'image/jpeg' };
  if (ext === '.png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return { name, type: 'image', mimeType: 'image/png' };
  if (ext === '.webp' && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
    return { name, type: 'image', mimeType: 'image/webp' };
  if (Object.hasOwn(documentTypes, ext) && bytes.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4]))) {
    const [mimeType, type, entry] = documentTypes[ext as keyof typeof documentTypes];
    const zip = await JSZip.loadAsync(bytes).catch(() => null);
    if (zip?.file(entry)) return { name, type, mimeType };
  }
  if (['.txt', '.md', '.csv', '.tsv'].includes(ext)) {
    try {
      decode(bytes);
      return { name, type: 'text', mimeType: 'text/plain; charset=utf-8' };
    } catch {
      throw new BadRequestException('文本附件需使用 UTF-8 或带 BOM 的 UTF-16 编码');
    }
  }
  throw new BadRequestException('附件格式与文件内容不匹配，支持 PDF、DOCX、XLSX、TXT、MD、CSV、TSV 和常见图片');
}

function result(text: string, locator: string, limited = false): AttachmentExtract {
  const normalized = text.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return { text: normalized.slice(0, textLimit), locator, limited: limited || normalized.length > textLimit };
}

export async function extractBoardFile(file: BoardFile, type: FileType): Promise<AttachmentExtract | null> {
  if (type === 'image' || file.buffer.length > boardAnalysisBytes) return null;
  if (type === 'text') return result(decode(file.buffer), '文件正文');
  if (type === 'docx') {
    const output = await extractRawText({ buffer: file.buffer });
    return result(output.value, 'Word 正文');
  }
  if (type === 'xlsx') {
    const workbook = read(Buffer.from(file.buffer), { type: 'buffer', sheetRows: 31 });
    const sheetNames = workbook.SheetNames.slice(0, 4);
    let limited = workbook.SheetNames.length > sheetNames.length;
    const lines = sheetNames.flatMap(name => {
      const sheet = workbook.Sheets[name];
      if (!sheet?.['!ref']) return [];
      const range = utils.decode_range(sheet['!ref']);
      if (range.e.r >= range.s.r + 30 || range.e.c >= range.s.c + 15 || sheet['!fullref'] !== undefined) limited = true;
      range.e.r = Math.min(range.e.r, range.s.r + 29);
      range.e.c = Math.min(range.e.c, range.s.c + 14);
      const rows = utils.sheet_to_json<unknown[]>(sheet, { header: 1, range, raw: false, blankrows: false });
      return rows.some(row => row.some(cell => String(cell ?? '').trim()))
        ? ['工作表：' + name, ...rows.map(row => row.map(cell => String(cell ?? '')).join(' | '))] : [];
    });
    return result(lines.join('\n'), limited ? '前 4 张工作表，每表前 30 行 × 15 列' : '工作表', limited);
  }

  const parsePdf: (buffer: Buffer, options: { max: number }) => Promise<{ text: string; numpages: number }> =
    require('pdf-parse/lib/pdf-parse.js');
  const pdf = await parsePdf(file.buffer, { max: 20 });
  return result(pdf.text, pdf.numpages > 1 ? '正文前 ' + Math.min(20, pdf.numpages) + ' 页' : '第 1 页', pdf.numpages > 20);
}
