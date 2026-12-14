'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { BROWSER_PAGE_THEMES } from '../../shared/scenario';
import defaultTemplate from '../../public/scenario-template.json';
import type { BrowserPageData, ScenarioConfig } from '../types/scenario';
import { parseScenarioJson } from '../services/scenarioImport';
import BrowserPage, { browserPageColors, browserPageCopy, browserPageLayout, TrainingPortalLogin } from './apps/browser/BrowserPage';
import ControlIcon from './ControlIcon';
import styles from './BrowserTemplateEditor.module.css';

type Appearance = NonNullable<BrowserPageData['appearance']>;
type CopyKey = keyof NonNullable<Appearance['copy']>;

const layouts = { portal: 'Portal', article: 'Artikel', 'sign-in': 'Formulir masuk' } satisfies Record<NonNullable<Appearance['layout']>, string>;
const colorLabels = { accent: 'Aksen', background: 'Latar halaman', surface: 'Panel', text: 'Teks' } as const;
const loginFields = [
  ['login_title', 'Judul masuk'], ['login_description', 'Deskripsi masuk'],
  ['account_title', 'Judul kartu akun'], ['login_button', 'Tombol masuk'],
] as const;
const formFields = [['form_title', 'Judul formulir demo'], ['form_button', 'Tombol formulir demo']] as const;

function editablePages(config: ScenarioConfig) {
  return Object.entries(config.apps_data.browser.pages).filter(([, page]) => !page.warning && !page.redirect_to);
}

export default function BrowserTemplateEditor({ imported, onSave, onClose }: {
  imported?: ScenarioConfig; onSave: (config: ScenarioConfig, newCopy: boolean) => void; onClose: () => void;
}) {
  const source = imported && editablePages(imported).length ? imported : undefined;
  const [draft, setDraft] = useState(() => source ?? parseScenarioJson(JSON.stringify(defaultTemplate)));
  const pages = editablePages(draft);
  const [selected, setSelected] = useState(pages[0][0]);
  const [showLogin, setShowLogin] = useState(!!pages[0][1].appearance?.require_demo_sign_in);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const page = draft.apps_data.browser.pages[selected];
  const appearance = page.appearance ?? {};
  const colors = { ...browserPageColors(page), ...appearance.colors };
  const copyDefaults = browserPageCopy(page);
  const sections = appearance.sections ?? [];

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function updatePage(change: Partial<BrowserPageData>) {
    setDraft(current => ({ ...current, apps_data: { ...current.apps_data, browser: {
      ...current.apps_data.browser,
      pages: { ...current.apps_data.browser.pages, [selected]: { ...current.apps_data.browser.pages[selected], ...change } },
    } } }));
  }

  function updateAppearance(change: Partial<Appearance>) {
    updatePage({ appearance: { ...appearance, ...change } });
  }

  function copyField([key, label]: readonly [CopyKey, string]) {
    return <label key={key}>{label}<input maxLength={160} placeholder={copyDefaults[key]} value={appearance.copy?.[key] ?? ''}
      onChange={event => {
        const copy = { ...appearance.copy };
        const value = event.target.value;
        if (value.trim()) copy[key] = value;
        else delete copy[key];
        updateAppearance({ copy });
      }} /></label>;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      onSave(parseScenarioJson(JSON.stringify(draft)), !source);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Template gagal disimpan.');
    }
  }

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={heading} onClick={event => event.stopPropagation()}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className={styles.header}>
      <div><h2 id={heading}>Edit template browser</h2><p>{draft.metadata.title}</p></div>
      <button type="button" className={styles.close} aria-label="Tutup editor" onClick={onClose}><ControlIcon name="close" /></button>
    </header>
    <div className={styles.columns}>
      <form id={`${heading}-form`} className={styles.fields} onSubmit={submit}>
        <label>Halaman<select value={selected} onChange={event => {
          const next = event.target.value;
          setSelected(next);
          setShowLogin(!!draft.apps_data.browser.pages[next].appearance?.require_demo_sign_in);
        }}>
          {pages.map(([url, item]) => <option value={url} key={url}>{item.title || url}</option>)}
        </select></label>
        <label>Nama situs<input value={appearance.site_name ?? ''} placeholder="Gunakan nama situs bawaan"
          onChange={event => updateAppearance({ site_name: event.target.value.trim() ? event.target.value : undefined })} /></label>
        <label>Judul halaman<input required value={page.title} onChange={event => updatePage({ title: event.target.value })} /></label>
        <label>Ringkasan<input value={page.summary} onChange={event => updatePage({ summary: event.target.value })} /></label>
        <label>Isi halaman<textarea rows={3} value={page.body} onChange={event => updatePage({ body: event.target.value })} /></label>
        <div className={styles.row}>
          <label>Layout<select value={browserPageLayout(page)} onChange={event => updateAppearance({ layout: event.target.value as Appearance['layout'] })}>
            {Object.entries(layouts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Tema<select value={appearance.theme ?? 'blue'} onChange={event => updateAppearance({ theme: event.target.value as Appearance['theme'], colors: undefined })}>
            {Object.entries(BROWSER_PAGE_THEMES).map(([key, theme]) => <option key={key} value={key}>{theme.label}</option>)}
          </select></label>
        </div>
        <fieldset><legend>Warna halaman</legend>
          <div className={styles.palette}>
            {(Object.keys(colorLabels) as (keyof typeof colorLabels)[]).map(key => <label key={key}>
              <input type="color" value={colors[key]} onChange={event => updateAppearance({ colors: { ...appearance.colors, [key]: event.target.value } })} />
              {colorLabels[key]}
            </label>)}
          </div>
          {appearance.colors && <button type="button" className={styles.textButton} onClick={() => updateAppearance({ colors: undefined })}>Kembalikan warna tema</button>}
        </fieldset>
        {(appearance.require_demo_sign_in || page.form) && <details>
          <summary>Teks masuk dan tombol</summary>
          <div className={styles.details}>
            {appearance.require_demo_sign_in && loginFields.map(copyField)}
            {page.form && formFields.map(copyField)}
          </div>
        </details>}
        <details>
          <summary>Bagian tambahan</summary>
          <div className={styles.details}>
            {sections.map((section, index) => <div key={index} className={styles.section}>
              <label>Judul bagian {index + 1}<input value={section.heading} required onChange={event =>
                updateAppearance({ sections: sections.map((item, i) => i === index ? { ...item, heading: event.target.value } : item) })} /></label>
              <label>Isi bagian<textarea rows={2} value={section.text} onChange={event =>
                updateAppearance({ sections: sections.map((item, i) => i === index ? { ...item, text: event.target.value } : item) })} /></label>
              <button type="button" className={styles.textButton} onClick={() => updateAppearance({ sections: sections.filter((_, i) => i !== index) })}>Hapus bagian</button>
            </div>)}
            <button type="button" className={styles.textButton} onClick={() => updateAppearance({ sections: [...sections, { heading: 'Bagian baru', text: '' }] })}>Tambah bagian</button>
          </div>
        </details>
      </form>
      <section className={styles.preview} aria-label="Pratinjau halaman">
        <div className={styles.previewBar}><span>Pratinjau</span>
          {appearance.require_demo_sign_in && <div className={styles.views} aria-label="Tampilan pratinjau">
            <button type="button" aria-pressed={showLogin} onClick={() => setShowLogin(true)}>Masuk</button>
            <button type="button" aria-pressed={!showLogin} onClick={() => setShowLogin(false)}>Halaman</button>
          </div>}
        </div>
        <p className={styles.address}>{page.url}</p>
        <div className={styles.viewport} tabIndex={0}>
          <div inert>
            {showLogin ? <TrainingPortalLogin page={page} onEnter={() => {}} /> :
              <BrowserPage page={page} find="" popup={null} onLink={() => {}} onPopup={() => {}} onPopupLink={() => {}}
                onClosePopup={() => {}} onForm={() => {}} onButton={() => {}} downloading={() => false} />}
          </div>
        </div>
      </section>
    </div>
    <footer className={styles.footer}>
      {error && <p role="alert">{error}</p>}
      <div><button type="button" onClick={onClose}>Batal</button>
        <button type="submit" className={styles.primary} form={`${heading}-form`}>Simpan dan jalankan</button></div>
    </footer>
  </dialog>;
}
