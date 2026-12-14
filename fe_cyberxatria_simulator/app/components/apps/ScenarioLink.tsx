import styles from './ScenarioLink.module.css';
import controls from '../Controls.module.css';
import ControlIcon from '../ControlIcon';

export default function ScenarioLink({ label, url, onClick }: { label: string; url: string; onClick: () => void }) {
  return (
    <button type="button" className={`${controls.button} ${styles.link}`} aria-label={`${label} (${url})`} onClick={onClick}>
      <ControlIcon name="link" />
      <span>{label}</span>
      <span className={styles.preview} aria-hidden="true">{url}</span>
    </button>
  );
}
