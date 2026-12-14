'use client';

import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, FolderOpen, Globe2, Mail, MessagesSquare, Terminal } from 'lucide-react';
import { SCENARIO_APPS, SCENARIO_CATEGORIES } from '../../shared/scenario';
import { asObject, assessmentLabels, assessmentMode, label, type Draft } from './adminData';
import { availableTargets, GuidedFields, ScenarioFields } from './ScenarioFields';
import ScenarioFlow, { eventTitle, flowEntries, flowProblems, responseTitle } from './ScenarioFlow';
import ScenarioPlatforms from './ScenarioPlatforms';
import SimpleScenarioContent, { contentApps, type ContentApp } from './SimpleScenarioContent';
import styles from './admin.module.css';

const steps = [
  { title: 'Judul & Konten', description: 'Pilih platform, lalu isi konten latihan yang dipakai bersama.' },
  { title: 'Event & Flow', description: 'Pilih tindakan peserta, tentukan itemnya jika ada, lalu pilih respons simulator.' },
  { title: 'Uji & Simpan', description: 'Pilih Scoring atau Non-scoring, lalu coba skenario di simulator.' },
];
const appIcons = { mail: Mail, browser: Globe2, chat: MessagesSquare, explorer: FolderOpen, terminal: Terminal };
const slug = (title: string) => title.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function ScenarioWizard({ config, change, usedIds, isExisting, preview, testFlow, save, saving, result, openJson }: {
  config: Draft; change: (value: Draft) => void; usedIds: ReadonlySet<unknown>; isExisting: boolean; preview: ReactNode; testFlow: ReactNode;
  save: () => void; saving: boolean; result: ReactNode; openJson: () => void;
}) {
  const [step, setStep] = useState(0);
  const [contentApp, setContentApp] = useState<ContentApp>('mail');
  const [previousEvaluations, setPreviousEvaluations] = useState<Partial<Record<'scoring' | 'non_scoring', Draft>>>({});
  const metadata = asObject(config.metadata);
  const desktop = asObject(config.initial_desktop);
  const appsData = asObject(config.apps_data);
  const enabled = Array.isArray(desktop.enabled_apps) ? desktop.enabled_apps : SCENARIO_APPS;
  const selectedApps = contentApps.filter(app => enabled.includes(app));
  const activeContent = selectedApps.includes(contentApp) ? contentApp : selectedApps[0];
  const evaluation = asObject(config.evaluation);
  const activeMode = assessmentMode(config);
  const cards = flowEntries(config.triggers);
  const problems = flowProblems(config);

  function move(next: number) {
    setStep(next);
    window.requestAnimationFrame(() => {
      const heading = document.getElementById('wizard-step-title');
      heading?.scrollIntoView({ block: 'start' });
      heading?.focus({ preventScroll: true });
    });
  }

  function updateTitle(title: string) {
    const base = slug(title);
    let id = base;
    if (base) {
      let number = 2;
      while (usedIds.has(id)) id = base + '-' + number++;
    }
    const objectives = metadata.objectives;
    const autoObjective = !Array.isArray(objectives) || objectives.length === 0 ||
      (objectives.length === 1 && objectives[0] === metadata.title);
    change({ ...config, ...(!isExisting && { scenario_id: id }), metadata: { ...metadata, title,
      ...(autoObjective && { objectives: title.trim() ? [title.trim()] : [] }) } });
  }

  function toggleApp(app: ContentApp, checked: boolean) {
    const next = checked ? [...enabled, app] : enabled.filter(item => item !== app);
    const openWindows = Array.isArray(desktop.open_windows) ? desktop.open_windows : [];
    const windows = openWindows.filter(item => next.includes(item));
    const icons = (Array.isArray(desktop.desktop_icons) ? desktop.desktop_icons : []).filter(item => next.includes(item));
    if (!windows.length && next.length && (openWindows.length || !enabled.length)) windows.push(next[0]);
    if (checked && !icons.includes(app)) icons.push(app);
    const focused = windows.includes(desktop.focused_window) ? desktop.focused_window : windows[0];
    const initialDesktop: Draft = { ...desktop, enabled_apps: next, open_windows: windows, desktop_icons: icons };
    if (focused) initialDesktop.focused_window = focused;
    else delete initialDesktop.focused_window;
    const terminal = asObject(appsData.terminal);
    change({ ...config, initial_desktop: initialDesktop,
      ...(app === 'terminal' && checked && !terminal.banner && { apps_data: { ...appsData, terminal: { ...terminal, banner: 'Windows Terminal' } } }) });
    if (checked) setContentApp(app);
  }

  function selectMode(mode: ReturnType<typeof assessmentMode>) {
    if (mode === activeMode) return;
    const legacy = asObject(config.scoring_rules);
    setPreviousEvaluations(previous => ({ ...previous, [activeMode]: config.evaluation ? evaluation : {
      mode: 'scoring', maximum: legacy.max_score, threshold: legacy.passing_score, rules: legacy.rules,
    } }));
    const nextEvaluation = previousEvaluations[mode] ?? (mode === 'scoring' ? { mode, maximum: 100, threshold: 70, rules: [] } :
        { mode, required_steps: [{ id: `tahap-${crypto.randomUUID().slice(0, 8)}`, label: '', event: '' }] });
    const next: Draft = { ...config, evaluation: nextEvaluation };
    delete next.scoring_rules;
    change(next);
  }

  return <section className={styles.wizard} aria-label="Tahapan skenario">
    <nav className={styles.wizardSteps} aria-label="Langkah pembuatan skenario">
      {steps.map(({ title }, index) => <button type="button" key={title} aria-current={index === step ? 'step' : undefined}
        onClick={() => move(index)}><span>{index + 1}</span>{title}</button>)}
    </nav>
    <div className={styles.wizardBody}>
      <div className={styles.wizardTitle}><h2 id="wizard-step-title" tabIndex={-1}>{steps[step].title}</h2>
        <p>{steps[step].description}</p></div>
      <GuidedFields config={config} compact>
        {step === 0 && <div className={styles.stack}>
          <ScenarioPlatforms config={config} enabled={enabled} change={change} />
          <div className={styles.fields}>
            <label className={styles.field}>Judul skenario<input required value={String(metadata.title ?? '')} onChange={event => updateTitle(event.target.value)} /></label>
            <label className={styles.field}>Kategori latihan
              <select aria-label="Kategori latihan" value={String(metadata.category ?? '')}
                onChange={event => change({ ...config, metadata: { ...metadata, category: event.target.value } })}>
                <option value="" disabled>Pilih kategori…</option>
                {SCENARIO_CATEGORIES.map(category => <option key={category} value={category}>{label(category)}</option>)}
              </select>
            </label>
            <label className={styles.field}>Deskripsi (opsional)<input value={String(metadata.description ?? '')}
              onChange={event => change({ ...config, metadata: { ...metadata, description: event.target.value } })} /></label>
          </div>
          <fieldset className={styles.assessmentChoices}><legend>Aplikasi dan Konten</legend>
            {contentApps.map(app => {
              const Icon = appIcons[app];
              return <label key={app} className={styles.appChoice} data-selected={enabled.includes(app)}>
                <Icon size={18} /><span>{label(app)}</span>
                <input type="checkbox" checked={enabled.includes(app)} onChange={event => toggleApp(app, event.target.checked)} />
              </label>;
            })}
          </fieldset>
          {activeContent ? <div className={styles.contentLayout}>
            <nav className={styles.contentNav} aria-label="Aplikasi untuk diisi">{selectedApps.map(app => <button type="button" key={app}
              aria-pressed={activeContent === app} onClick={() => setContentApp(app)}>{label(app)}</button>)}</nav>
            <SimpleScenarioContent key={activeContent} app={activeContent} data={asObject(appsData[activeContent])}
              change={value => change({ ...config, apps_data: { ...appsData, [activeContent]: value } })} />
          </div> : <p className={styles.muted}>Centang aplikasi untuk menambahkan konten.</p>}
        </div>}
        {step === 1 && <ScenarioFlow config={config} change={change} openJson={openJson} openContent={() => move(0)} />}
        {step === 2 && <div className={styles.stack}>
          <section className={styles.flowSummary}>
            <h3>Ringkasan alur</h3>
            {cards.length ? <ol>{cards.map((card, index) => {
              const actions = flowEntries(card.actions);
              const target = availableTargets(config, card.event)?.find(item => item.value === card.target)?.name ?? card.target;
              return <li key={String(card.id ?? index)}><strong>{eventTitle(card.event)}</strong>
                {typeof target === 'string' && target && <span> · {target}</span>}
                <span>{actions.length ? actions.map(responseTitle).join(' → ') : 'Tanpa respons otomatis'}</span></li>;
            })}</ol> : <p className={styles.muted}>Skenario belum memiliki reaksi otomatis.</p>}
          </section>
          {!!problems.length && <ul className={styles.errors}>{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>}
          <fieldset className={styles.assessmentChoices}><legend>Mode penilaian</legend>
            {(['scoring', 'non_scoring'] as const).map(mode => <label key={mode} className={styles.appChoice} data-selected={mode === activeMode}>
              <input type="radio" name="assessment-mode" value={mode} checked={mode === activeMode} onChange={() => selectMode(mode)} />
              <span><strong>{assessmentLabels[mode]}</strong>
                <small>{mode === 'scoring' ? 'Berikan poin dan tentukan ambang lulus.' :
                  'Peserta harus menyelesaikan semua tahap wajib.'}</small></span>
            </label>)}
          </fieldset>
          <ScenarioFields section="evaluation" config={config} change={change} />
          {result}
          {testFlow}
          {preview}
        </div>}
      </GuidedFields>
    </div>
    <footer className={styles.wizardFooter}>
      {step > 0 ? <button type="button" onClick={() => move(step - 1)}><ArrowLeft size={16} /> Kembali</button> : <span />}
      <span>Langkah {step + 1} dari {steps.length}</span>
      {step < steps.length - 1 ? <button type="button" className={styles.primary} onClick={() => move(step + 1)}>Lanjut <ArrowRight size={16} /></button> :
        <button type="button" className={styles.primary} disabled={saving} onClick={save}><Check size={16} /> {saving ? 'Menyimpan…' : 'Simpan'}</button>}
    </footer>
  </section>;
}
