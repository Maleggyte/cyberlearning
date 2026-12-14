import type { ScenarioDownload } from '../../types/scenario';
import type { Skin } from '../../store/windowStore';
import ControlIcon from '../ControlIcon';
import controls from '../Controls.module.css';

export interface DownloadControls {
  onDownload?: (file: ScenarioDownload) => void;
  isDownloaded?: (name: string) => boolean;
}

export default function DownloadButton({
  file, skin, onDownload, isDownloaded,
}: DownloadControls & { file: ScenarioDownload; skin: Skin }) {
  const saved = isDownloaded?.(file.name);
  return (
    <button
      type="button"
      className={`${controls.attachment} ${controls.theme}`}
      data-skin={skin}
      disabled={saved || !onDownload}
      onClick={() => onDownload?.(file)}
    >
      <ControlIcon name="file" />
      <span>
        <span className={controls.fileName}>{file.name}</span>
        <span className={controls.fileDetails}>{file.size} · {saved ? 'Tersimpan di Downloads' : 'Unduh'}</span>
      </span>
      <ControlIcon name={saved ? 'check' : 'download'} />
    </button>
  );
}
