import type { ExplorerFileItem, ScenarioDownload } from './scenario';

const fileKinds = new Map<string, ScenarioDownload['kind']>([
  ['docx', 'Word Document'], ['doc', 'Word Document'],
  ['pptx', 'PowerPoint'], ['ppt', 'PowerPoint'],
  ['xlsx', 'Excel Workbook'], ['xls', 'Excel Workbook'], ['csv', 'Excel Workbook'],
  ['png', 'PNG Image'], ['pdf', 'PDF Document'], ['exe', 'Executable'],
  ['msi', 'Executable'], ['bat', 'Executable'], ['cmd', 'Executable'], ['scr', 'Executable'], ['com', 'Executable'], ['ps1', 'Executable'],
]);

export function fileExtension(name: string) {
  const clean = name.replace(/[. ]+$/, '');
  const dot = clean.lastIndexOf('.');
  return dot < 0 ? '' : clean.slice(dot + 1).toLowerCase();
}

export function inferFileKind(name: string): ScenarioDownload['kind'] | undefined {
  return fileKinds.get(fileExtension(name));
}

export function explorerFileKind(file: ExplorerFileItem): ExplorerFileItem['kind'] {
  if (file.kind === 'Folder') return file.kind;
  const inferred = inferFileKind(file.name);
  return inferred === 'Executable' || (file.kind === 'Text Document' && inferred) ? inferred : file.kind;
}

export type PreviewFormat = 'folder' | 'pdf' | 'word' | 'sheet' | 'slides' | 'image' | 'archive' | 'code' | 'audio' | 'video' | 'text' | 'executable';
const previewKinds: Record<ExplorerFileItem['kind'], PreviewFormat> = {
  'Folder': 'folder', 'Word Document': 'word', 'PDF Document': 'pdf', 'PowerPoint': 'slides', 'Excel Workbook': 'sheet',
  'PNG Image': 'image', 'Text Document': 'text', 'Executable': 'executable',
};
const extraFormats = new Map<string, PreviewFormat>([
  ...['jpg', 'jpeg', 'jpe', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'avif', 'ico'].map(ext => [ext, 'image'] as const),
  ...['zip', 'rar', '7z', 'tar', 'gz'].map(ext => [ext, 'archive'] as const),
  ...['json', 'tex', 'xml', 'html', 'htm', 'svg', 'css', 'js', 'ts', 'md', 'yaml', 'yml', 'log'].map(ext => [ext, 'code'] as const),
  ...['mp3', 'wav', 'aac', 'flac', 'm4a', 'ogg'].map(ext => [ext, 'audio'] as const),
  ...['mp4', 'mov', 'mkv', 'avi', 'webm'].map(ext => [ext, 'video'] as const),
  ['txt', 'text'], ['rtf', 'word'], ['odt', 'word'], ['ods', 'sheet'], ['odp', 'slides'], ['tsv', 'sheet'],
]);
const fallbackLabels: Record<PreviewFormat, string> = {
  folder: 'Folder file', pdf: 'Dokumen PDF', word: 'Dokumen pengolah kata', sheet: 'Lembar kerja', slides: 'Presentasi',
  image: 'Gambar', archive: 'Arsip', code: 'Berkas kode', audio: 'Audio', video: 'Video', text: 'Dokumen teks', executable: 'Program',
};

export function describeFile(file: Pick<ExplorerFileItem, 'name' | 'kind'>) {
  const extension = fileExtension(file.name);
  const recognized = fileKinds.get(extension);
  const format = file.kind === 'Folder' || file.kind === 'Executable' ? previewKinds[file.kind]
    : recognized ? previewKinds[recognized] : extraFormats.get(extension) ?? previewKinds[file.kind];
  const label = format === 'folder' || !extension ? fallbackLabels[format] :
    format === 'code' ? `Berkas ${extension.toUpperCase()}` :
    `${fallbackLabels[format]}${format === 'pdf' ? '' : ` ${extension.toUpperCase()}`}`;
  return { extension, format, label };
}

export function isPreviewPng(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 44 || value.length > 350_000 ||
    value.length % 4 !== 0 || !value.startsWith('iVBORw0KGgoAAAANSUhEUg') ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const header = atob(value.slice(0, 32));
  const dimensions = (offset: number) => (
    header.charCodeAt(offset) * 2 ** 24 + header.charCodeAt(offset + 1) * 2 ** 16 +
    header.charCodeAt(offset + 2) * 2 ** 8 + header.charCodeAt(offset + 3)
  );
  const width = dimensions(16);
  const height = dimensions(20);
  return width > 0 && width <= 2048 && height > 0 && height <= 2048;
}

export function isPreviewJpeg(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 24 || value.length > 350_000 || value.length % 4 !== 0 ||
    !value.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const bytes = atob(value);
  const word = (index: number) => bytes.charCodeAt(index) * 256 + bytes.charCodeAt(index + 1);
  let offset = 2;
  // SOF0/SOF1/SOF2 store height and width before the image scan.
  while (offset + 4 <= bytes.length && bytes.charCodeAt(offset++) === 0xff) {
    while (bytes.charCodeAt(offset) === 0xff) offset += 1;
    const marker = bytes.charCodeAt(offset++);
    if (marker === 0xda || marker === 0xd9) return false;
    const size = word(offset);
    if (!Number.isFinite(size) || size < 2 || offset + size > bytes.length) return false;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return size >= 8 && [word(offset + 3), word(offset + 5)].every(dimension => dimension > 0 && dimension <= 2048);
    }
    offset += size;
  }
  return false;
}

export function parsePreviewDelimited(input: string, separator = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length && rows.length < 1000; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = false;
    } else if (char === '"' && !cell) quoted = true;
    else if (char === separator) { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      row.push(cell);
      rows.push(row.slice(0, 128));
      cell = '';
      row = [];
      if (char === '\r' && source[i + 1] === '\n') i += 1;
    } else cell += char;
  }
  if (rows.length < 1000 && (row.length || cell || source.endsWith('"'))) rows.push([...row, cell].slice(0, 128));
  return rows;
}
