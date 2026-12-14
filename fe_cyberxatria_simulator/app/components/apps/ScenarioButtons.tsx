import type { ScenarioButton } from '../../types/scenario';
import controls from '../Controls.module.css';
import styles from './ScenarioButtons.module.css';

export default function ScenarioButtons({ buttons, onPress }: {
  buttons?: ScenarioButton[]; onPress?: (id: string) => void;
}) {
  if (!buttons?.length) return null;
  return <div className={styles.group} role="group" aria-label="Aksi latihan">
    {buttons.map(button => <button key={button.id} type="button" className={`${controls.button} ${styles.button}`}
      data-variant={button.variant ?? 'secondary'} disabled={!onPress} onClick={() => onPress?.(button.id)}>{button.label}</button>)}
  </div>;
}
