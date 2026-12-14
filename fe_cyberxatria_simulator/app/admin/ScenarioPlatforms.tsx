'use client';

import { useRef } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { SCENARIO_APPS, SCENARIO_MOBILE_PLATFORMS, SCENARIO_OS_VERSIONS, type MobilePlatform, type WindowId } from '../../shared/scenario';
import { asObject, label, type Draft } from './adminData';
import styles from './admin.module.css';

const names = { android: 'Android', ios: 'iOS' } as const;
const apps = (value: unknown): WindowId[] => Array.isArray(value)
  ? value.filter((item): item is WindowId => SCENARIO_APPS.some(app => app === item)) : [];

export default function ScenarioPlatforms({ config, enabled, change }: {
  config: Draft; enabled: readonly unknown[]; change: (config: Draft) => void;
}) {
  const settings = useRef<HTMLDetailsElement>(null);
  const desktop = asObject(config.initial_desktop);
  const platforms = asObject(config.platforms);
  const sharedApps = SCENARIO_APPS.filter(app => enabled.includes(app));
  const active = SCENARIO_MOBILE_PLATFORMS.filter(platform => Object.hasOwn(platforms, platform));
  const windows = apps(desktop.open_windows);
  const windowsStart = windows.find(app => app === desktop.focused_window) ?? windows[0] ?? '';

  function setProfile(platform: MobilePlatform, profile?: Draft) {
    const next = { ...platforms };
    if (profile) next[platform] = profile;
    else delete next[platform];
    const updated = { ...config };
    if (Object.keys(next).length) updated.platforms = next;
    else delete updated.platforms;
    change(updated);
  }

  return <section className={styles.stack} aria-label="Platform simulator">
    <fieldset className={styles.assessmentChoices}><legend>Platform simulator</legend>
      <div className={styles.appChoice} data-selected="true" data-static>
        <Monitor size={18} /><span><strong>Windows</strong><small>Pratinjau tersedia</small></span>
      </div>
      {SCENARIO_MOBILE_PLATFORMS.map(platform => <label key={platform} className={styles.appChoice} data-selected={active.includes(platform)}>
        <Smartphone size={18} /><span><strong>{names[platform]}</strong><small>Profil untuk simulator mobile</small></span>
        <input aria-label={names[platform]} type="checkbox" checked={active.includes(platform)}
          onChange={event => {
            const checked = event.target.checked;
            setProfile(platform, checked ? { enabled_apps: sharedApps, home_apps: sharedApps } : undefined);
            if (checked && settings.current) settings.current.open = true;
          }} />
      </label>)}
    </fieldset>
    <details ref={settings} className={styles.optionalPreview}>
      <summary>Pengaturan layar awal</summary>
      <div className={styles.stack}>
        <div className={styles.fields}>
          <label className={styles.field}>Versi Windows
            <select aria-label="Versi Windows" value={String(config.os_version ?? 'win11')}
              onChange={event => change({ ...config, os_version: event.target.value })}>
              {SCENARIO_OS_VERSIONS.map(version => <option key={version} value={version}>{label(version)}</option>)}
            </select>
          </label>
          <label className={styles.field}>Aplikasi awal Windows
            <select aria-label="Aplikasi awal Windows" value={windowsStart} onChange={event => {
              const app = sharedApps.find(app => app === event.target.value);
              const updated: Draft = { ...desktop, open_windows: app ? [...new Set([app, ...windows])] : [] };
              if (app) updated.focused_window = app;
              else delete updated.focused_window;
              change({ ...config, initial_desktop: updated });
            }}>
              <option value="">Desktop</option>
              {sharedApps.map(app => <option key={app} value={app}>{label(app)}</option>)}
            </select>
          </label>
        </div>
        {active.map(platform => {
          const name = names[platform];
          const profile = asObject(platforms[platform]);
          const enabledApps = apps(profile.enabled_apps);
          const choices = [...new Set([...sharedApps, ...enabledApps])];
          return <fieldset key={platform} className={styles.platformProfile}>
            <legend>{name}</legend>
            <div className={styles.checkList} aria-label={`Aplikasi tersedia di ${name}`}>
              {choices.map(app => <label key={app} className={styles.check}>
                <input type="checkbox" checked={enabledApps.includes(app)} onChange={event => {
                  const enabled = event.target.checked ? [...enabledApps, app] : enabledApps.filter(item => item !== app);
                  const icons = apps(profile.home_apps).filter(item => enabled.includes(item));
                  if (event.target.checked && !icons.includes(app)) icons.push(app);
                  const updated: Draft = { ...profile, enabled_apps: enabled, home_apps: icons };
                  if (profile.start_app === app && !event.target.checked) delete updated.start_app;
                  setProfile(platform, updated);
                }} />{label(app)}
              </label>)}
            </div>
            {!enabledApps.length && <p className={styles.muted}>Pilih minimal satu aplikasi untuk profil {name}.</p>}
            <label className={styles.field}>Aplikasi awal {name}
              <select aria-label={`Aplikasi awal ${name}`} value={String(profile.start_app ?? '')} onChange={event => {
                const updated = { ...profile };
                if (event.target.value) updated.start_app = event.target.value;
                else delete updated.start_app;
                setProfile(platform, updated);
              }}>
                <option value="">Layar utama</option>
                {enabledApps.map(app => <option key={app} value={app}>{label(app)}</option>)}
              </select>
            </label>
          </fieldset>;
        })}
      </div>
    </details>
    {active.length > 0 && <p className={styles.muted}>Profil mobile ikut tersimpan di JSON. Pratinjau saat ini tersedia untuk Windows.</p>}
  </section>;
}
