import { describeFile, type PreviewFormat } from '../../../shared/scenarioFile';
import type { ExplorerFileItem } from '../../types/scenario';
import ExplorerGlyph from './ExplorerGlyph';
import styles from './ExplorerApp.module.css';

const fileIcons: Record<PreviewFormat, [string, string]> = {
  folder: ['folder_filled', '#efbe62'], pdf: ['document_pdf', '#ef807a'],
  word: ['document_text', '#80afea'], sheet: ['table', '#71c49d'], slides: ['slide_text', '#e6a081'],
  image: ['image', '#8db5ed'], archive: ['archive', '#c4a9ea'], code: ['code', '#86cbd8'],
  audio: ['music_note_2', '#d4a5d6'], video: ['video', '#b8a5eb'],
  text: ['document', '#bac3cd'], executable: ['app_generic', '#c6a4a0'],
};

const locationIcons: Record<string, [string, string]> = {
  desktop: ['desktop', '#7bc6ec'], documents: ['document_text', '#a0bedc'],
  downloads: ['arrow_download', '#7bd0bd'], pictures: ['image', '#8db5ed'],
};

export default function ExplorerFileIcon({ file, size = 17, location = false }: {
  file: Pick<ExplorerFileItem, 'name' | 'kind'>; size?: number; location?: boolean;
}) {
  const { format } = describeFile(file);
  const name = file.name.toLowerCase();
  const [asset, color] = location && Object.hasOwn(locationIcons, name) ? locationIcons[name] : fileIcons[format];
  return <span className={styles.fileGlyph} data-file-icon={format} style={{ color }}>
    <ExplorerGlyph name={asset} size={size} />
  </span>;
}
