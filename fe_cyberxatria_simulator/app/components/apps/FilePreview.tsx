'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import Image from 'next/image';
import type { ExplorerFileItem, ScenarioDocumentBlock } from '../../types/scenario';
import type { Skin } from '../../store/windowStore';
import { describeFile, isPreviewJpeg, isPreviewPng, parsePreviewDelimited } from '../../../shared/scenarioFile';
import ControlIcon from '../ControlIcon';
import ExplorerFileIcon from './ExplorerFileIcon';
import styles from './FilePreview.module.css';

const NO_CONTENT = 'Konten pratinjau belum disediakan dalam skenario ini.';
type Cell = string | number;

function documentPages(file: ExplorerFileItem): ScenarioDocumentBlock[][] {
  if (file.preview?.pages?.length) return file.preview.pages;
  return (file.content || NO_CONTENT).split('\f').map(page => page.split(/\n[ \t]*\n/).map((text, index, paragraphs) => ({
    type: index === 0 && paragraphs.length > 1 && text.length < 100 && !text.includes('\n') ? 'heading' : 'paragraph', text,
  })));
}

export default function FilePreview({ file, skin, onClose }: { file: ExplorerFileItem; skin: Skin; onClose?: () => void }) {
  const { format, label, extension } = describeFile(file);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const paged = format === 'pdf' || format === 'word';
  const isSlide = format === 'slides';
  const canZoom = paged || format === 'image';
  const pages = paged ? documentPages(file) : [];
  const slides = isSlide ? file.preview?.slides?.length ? file.preview.slides : [{ title: file.name, body: file.content || NO_CONTENT }] : [];
  const total = Math.max(pages.length, slides.length);

  function navigate(next: number) {
    setIndex(Math.max(0, Math.min(total - 1, next)));
    workspace.current?.scrollTo({ top: 0, left: 0 });
  }

  function keys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && onClose) { event.stopPropagation(); onClose(); }
    if (!total || !(event.target === workspace.current || event.target === event.currentTarget)) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      navigate(index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  }

  return <section className={styles.viewer} data-skin={skin} data-format={format} data-embedded={!onClose} aria-label={`Pratinjau ${file.name}`} onKeyDown={keys}>
    <header className={styles.toolbar}>
      {onClose && <button type="button" autoFocus onClick={onClose} aria-label="Kembali ke File Explorer" title="Kembali ke File Explorer"><ControlIcon name="back" /></button>}
      <ExplorerFileIcon file={file} size={onClose ? 28 : 18} />
      <div className={styles.title}><h2 title={file.name}>{file.name}</h2><p>{label}</p></div>
    </header>
    {(total > 0 || canZoom) && <div className={styles.actions} role="group" aria-label="Kontrol pratinjau">
      {total > 0 && <div className={styles.actionGroup}>
        <button type="button" disabled={index === 0} aria-label={isSlide ? 'Slide sebelumnya' : 'Halaman sebelumnya'} onClick={() => navigate(index - 1)}>‹</button>
        <span aria-live="polite">{isSlide ? 'Slide' : 'Halaman'} {index + 1} / {total}</span>
        <button type="button" disabled={index + 1 >= total} aria-label={isSlide ? 'Slide berikutnya' : 'Halaman berikutnya'} onClick={() => navigate(index + 1)}>›</button>
      </div>}
      {canZoom && <div className={styles.actionGroup}>
        <button type="button" aria-label="Perkecil" disabled={zoom === 50} onClick={() => setZoom(value => Math.max(50, (value ?? 100) - 25))}>−</button>
        <button type="button" aria-label="Ukuran 100 persen" onClick={() => setZoom(100)}>{zoom === null ? 'Otomatis' : `${zoom}%`}</button>
        <button type="button" aria-label="Perbesar" disabled={zoom === 200} onClick={() => setZoom(value => Math.min(200, (value ?? 100) + 25))}>+</button>
        <button type="button" aria-pressed={zoom === null} onClick={() => setZoom(null)}>Sesuaikan</button>
      </div>}
    </div>}
    <div ref={workspace} className={styles.workspace} tabIndex={0} aria-label="Isi pratinjau">
      {file.is_suspicious && format !== 'executable' && <p className={styles.caution}>File ini ditandai mencurigakan dalam skenario.</p>}
      {format === 'executable' ? <div className={styles.blocked}>
        <ControlIcon name="shield" /><div><h3>Program tidak dijalankan</h3>
          <p>{file.is_suspicious ? 'Simulator menandai file ini sebagai executable mencurigakan. Periksa nama dan ekstensi terakhirnya.' : 'Berkas program hanya tersedia sebagai informasi dalam simulator.'}</p>
          {file.content && <p className={styles.body}>{file.content}</p>}</div>
      </div> : paged ? <div className={styles.document}>
        <article className={styles.paper} aria-label={`Halaman ${index + 1}`} style={zoom === null ? undefined : { maxWidth: 'none', zoom: zoom / 100 }}>
          {(pages[index] ?? []).map((block, offset) => <DocumentBlock key={offset} block={block} />)}
          <footer>{index + 1}</footer>
        </article>
      </div> : isSlide ? <div className={styles.presentation}>
        <nav className={styles.thumbnails} aria-label="Daftar slide">{slides.map((slide, position) => <button type="button" key={position} aria-current={position === index ? 'true' : undefined}
          onClick={() => navigate(position)}><small>{position + 1}</small><span>{slide.title}</span></button>)}</nav>
        <article className={styles.slide} aria-label={`Slide ${index + 1}`}><h3>{slides[index]?.title}</h3><p className={styles.body}>{slides[index]?.body}</p></article>
      </div> : format === 'sheet' ? <SheetPreview file={file} extension={extension} />
        : format === 'image' ? <ImagePreview file={file} zoom={zoom} />
        : format === 'code' ? <CodePreview file={file} extension={extension} />
        : format === 'archive' ? <ArchivePreview file={file} />
        : format === 'audio' || format === 'video' ? <div className={styles.unavailable}><ExplorerFileIcon file={file} size={38} />
          <p>{file.content || 'Media ini tersedia sebagai informasi berkas di skenario.'}</p></div>
        : <pre className={styles.text}>{file.content ?? NO_CONTENT}</pre>}
    </div>
    <footer className={styles.status}><span>{label}</span><span>{file.size} · {file.modified}</span></footer>
  </section>;
}

function DocumentBlock({ block }: { block: ScenarioDocumentBlock }) {
  if (block.type === 'heading') return <h3>{block.text}</h3>;
  if (block.type === 'paragraph') return <p className={styles.body}>{block.text}</p>;
  if (block.type === 'list') return <ul>{block.items.map((item, index) => <li className={styles.body} key={index}>{item}</li>)}</ul>;
  if (block.type !== 'table') return null;
  return <div className={styles.documentTable}><table><tbody>{block.rows.map((row, index) => <tr key={index}>{row.map((cell, column) =>
    index === 0 ? <th scope="col" key={column}>{cell}</th> : <td key={column}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

function columnLabel(index: number) {
  let label = '';
  for (let number = index + 1; number > 0; number = Math.floor((number - 1) / 26)) label = String.fromCharCode(65 + (number - 1) % 26) + label;
  return label;
}

function SheetPreview({ file, extension }: { file: ExplorerFileItem; extension: string }) {
  const [active, setActive] = useState(0);
  const [cell, setCell] = useState<[number, number]>([0, 0]);
  const sheets = file.preview?.sheets?.length ? file.preview.sheets : [{ name: 'Lembar 1', rows: file.preview?.rows ??
    (extension === 'csv' || extension === 'tsv' ? parsePreviewDelimited(file.content ?? '', extension === 'csv' ? ',' : '\t') : []) }];
  const data = sheets[active].rows;
  const columns = data.reduce((largest, row) => Math.max(largest, row.length), 8);
  const height = Math.max(12, data.length);
  const grid = useRef<HTMLDivElement>(null);
  const value = data[cell[0]]?.[cell[1]] ?? '';

  function navigate(event: KeyboardEvent<HTMLTableElement>) {
    const offsets: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const offset = offsets[event.key];
    if (!offset || !(event.target instanceof HTMLElement) || !event.target.hasAttribute('data-cell')) return;
    event.preventDefault();
    const row = Math.min(height - 1, Math.max(0, cell[0] + offset[0]));
    const column = Math.min(columns - 1, Math.max(0, cell[1] + offset[1]));
    setCell([row, column]);
    event.currentTarget.querySelector<HTMLElement>(`[data-cell="${row}-${column}"]`)?.focus();
  }

  return <div className={styles.workbook}>
    <div className={styles.formula}><strong>{columnLabel(cell[1])}{cell[0] + 1}</strong><em>ƒx</em><span>{value}</span></div>
    <div className={styles.sheetScroll} ref={grid}>
      <table className={styles.sheet} role="grid" aria-label={`Lembar kerja ${sheets[active].name}`} onKeyDown={navigate}>
        <thead><tr><td />{Array.from({ length: columns }, (_, index) => <th scope="col" key={index}>{columnLabel(index)}</th>)}</tr></thead>
        <tbody>{Array.from({ length: height }, (_, row) => <tr key={row}>
          <th scope="row">{row + 1}</th>
          {Array.from({ length: columns }, (_, column) => {
            const selected = row === cell[0] && column === cell[1];
            const current: Cell | undefined = data[row]?.[column];
            return <td role="gridcell" aria-selected={selected} data-cell={`${row}-${column}`} data-current={selected}
              tabIndex={selected ? 0 : -1} key={column} className={typeof current === 'number' ? styles.number : undefined}
              onFocus={() => setCell([row, column])} onClick={event => { setCell([row, column]); event.currentTarget.focus(); }}>{current}</td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <nav className={styles.sheetTabs} aria-label="Daftar lembar kerja">{sheets.map((sheet, index) => <button type="button" aria-pressed={index === active} key={index}
      onClick={() => { setActive(index); setCell([0, 0]); grid.current?.scrollTo({ top: 0, left: 0 }); }}>{sheet.name}</button>)}</nav>
    {!data.length && <p className={styles.sheetNote}>{file.content || NO_CONTENT}</p>}
  </div>;
}

function ImagePreview({ file, zoom }: { file: ExplorerFileItem; zoom: number | null }) {
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(640);
  const jpeg = file.preview?.jpeg_base64;
  const png = file.preview?.png_base64;
  const src = isPreviewJpeg(jpeg) ? `data:image/jpeg;base64,${jpeg}` : isPreviewPng(png) ? `data:image/png;base64,${png}` : undefined;
  if (failed || !src) return <div className={styles.unavailable}><ExplorerFileIcon file={file} size={38} /><p>{file.content || 'Gambar pratinjau belum tersedia.'}</p></div>;
  return <figure className={styles.image}>
    <div className={styles.imageCanvas}><Image unoptimized src={src} width={640} height={360} alt={file.preview?.alt || file.name}
      style={{ width: zoom === null ? 'auto' : Math.round(width * zoom / 100), maxWidth: zoom === null ? '100%' : 'none' }}
      onLoad={event => setWidth(event.currentTarget.naturalWidth)} onError={() => setFailed(true)} /></div>
    {file.content && <figcaption>{file.content}</figcaption>}
  </figure>;
}

function CodePreview({ file, extension }: { file: ExplorerFileItem; extension: string }) {
  const [raw, setRaw] = useState(false);
  const [wrap, setWrap] = useState(false);
  const source = file.content ?? '';
  let formatted: string | undefined;
  if (extension === 'json' && source.trim()) {
    try { formatted = JSON.stringify(JSON.parse(source), null, 2); } catch { /* Show the source even when it is not valid JSON. */ }
  }
  const lines = (raw ? source : formatted ?? source).split(/\r?\n/);
  return <div className={styles.code} data-wrap={wrap}>
    <div className={styles.codeHeader}><span>{extension.toUpperCase()} · {lines.length} baris</span>
      {formatted !== undefined && <button type="button" aria-pressed={raw} onClick={() => setRaw(value => !value)}>Teks asli</button>}
      <button type="button" aria-pressed={wrap} onClick={() => setWrap(value => !value)}>Bungkus baris</button>
    </div>
    {source ? lines.length > 2000 ? <pre>{lines.join('\n')}</pre> : <ol>{lines.map((line, index) => <li key={index}><code>{line || ' '}</code></li>)}</ol> : <p>{NO_CONTENT}</p>}
  </div>;
}

function ArchivePreview({ file }: { file: ExplorerFileItem }) {
  const entries = file.preview?.entries;
  if (!entries?.length) return <div className={styles.unavailable}><ExplorerFileIcon file={file} size={38} /><p>{file.content || 'Daftar isi arsip belum tersedia.'}</p></div>;
  return <table className={styles.archive} aria-label="Isi arsip"><thead><tr><th scope="col">Nama</th><th scope="col">Ukuran</th></tr></thead>
    <tbody>{entries.map((entry, index) => <tr key={index}><td><ExplorerFileIcon file={{ name: entry.name, kind: /[\\/]$/.test(entry.name) ? 'Folder' : 'Text Document' }} />{entry.name}</td>
      <td>{entry.size ?? '—'}</td></tr>)}</tbody></table>;
}
