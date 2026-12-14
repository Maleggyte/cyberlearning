'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowDownToLine, ArrowLeft, ArrowUpRight, Check, ChevronRight, Clipboard, Copy, FileCode2,
  Database, FolderOpen, Monitor, PanelLeft, Plus, Search, ShieldCheck, Trash2, Upload,
} from 'lucide-react';
import { FALLBACK_SCENARIOS, FALLBACK_SCENARIO_LIST } from '../../shared/fallbackScenarios';
import type { ScenarioConfig, ScenarioSummary } from '../../shared/scenario';
import { validateScenarioConfig } from '../../shared/scenarioValidation';
import { decodeScenarioJson, deleteImportedScenario, readImportedScenarios, saveImportedScenario, SCENARIO_PREVIEW_KEY } from '../services/scenarioImport';
import { api, asObject, displayTitle, exportJson, label, newScenario, readList, saveList, type Draft, type DraftRecord } from './adminData';
import { checklistMessages, scenarioChecklist } from './scenarioChecklist';
import ScenarioRunner from './ScenarioRunner';
import ScenarioWizard from './ScenarioWizard';
import { flowProblems } from './ScenarioFlow';
import styles from './admin.module.css';

const Monaco = dynamic(async () => {
  const editor = await import('@monaco-editor/react');
  editor.loader.config({ paths: { vs: '/vendor/monaco/vs' } });
  const monaco = await editor.loader.init();
  monaco.languages.json.jsonDefaults.setDiagnosticsOptions({ allowComments: true });
  return editor.default;
}, { ssr: false });
const templateUrl = '/template-skenario-kosong.json';
const exampleTemplateUrl = '/template-skenario-sederhana.jsonc';
const fullTemplateUrl = '/template-skenario-general.jsonc';

async function readTemplate(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Template tidak bisa dimuat. Coba lagi atau pilih file JSONC dari perangkat.');
  return response.text();
}
const starterIds = ['email-phishing-basic', 'lab-browser-typosquatting', 'lab-browser-download', 'teams-access-verification', 'document-backup-recovery'];
const draftsKey = 'scenario-admin.drafts';
type View = 'home' | 'editor' | 'import' | 'r2';
type Row = { key: string; config: Draft; state: 'active' | 'draft' | 'invalid' | 'built-in'; updatedAt?: number };
type Catalog = { entries: ScenarioConfig[]; size: number; revision: string | null; key: string; bucket: string };
type EditorPane = 'wizard' | 'visual' | 'json' | 'validation' | 'runner';
const viewNames = { home: 'Beranda', editor: 'Editor skenario', import: 'Impor JSON', r2: 'Katalog R2' };
const states = { active: 'Aktif lokal', draft: 'Draf', invalid: 'Perlu perbaikan', 'built-in': 'Bawaan' };

function JsonTree({ value, name }: { value: unknown; name: string }) {
  if (typeof value !== 'object' || value === null) return <div><code>{name}</code><span> = {JSON.stringify(value)}</span></div>;
  const entries = Object.entries(value);
  return <details className={styles.tree} open={name === 'Skenario'}>
    <summary>{name} <small>{entries.length} {Array.isArray(value) ? 'item' : 'field'}</small></summary>
    {entries.map(([key, item]) => <JsonTree key={key} name={key} value={item} />)}
  </details>;
}

function Results({ errors, warnings = [], scenarioId, importing = false }: {
  errors: string[] | null; warnings?: string[]; scenarioId?: string; importing?: boolean;
}) {
  if (errors === null) return null;
  return <div className={styles.stack} aria-live="polite">
    {errors.length ? <div>
      <h2>Perlu dibetulkan sebelum {importing ? 'impor' : 'simpan'}</h2>
      <ul className={styles.errors}>{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
    </div> : <p className={styles.success} role="status"><Check size={16} />
      {importing ? 'Skenario bisa diimpor.' : 'Skenario bisa disimpan ke simulator.'} {scenarioId && <code>{scenarioId}</code>}</p>}
    {!!warnings.length && <div>
      <h2>Saran perbaikan</h2>
      <p className={styles.muted}>Bagian ini tetap bisa {importing ? 'diimpor' : 'disimpan'}. Tinjau sarannya agar latihan berjalan sesuai rencana.</p>
      <ul className={styles.warnings}>{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
    </div>}
  </div>;
}

function Badge({ value }: { value: string }) {
  return <span className={styles.badge} data-kind={value}>{value in states ? states[value as keyof typeof states] : label(value)}</span>;
}

export default function ScenarioAdmin() {
  const [view, setView] = useState<View>('home');
  const [collapsed, setCollapsed] = useState(false);
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [local, setLocal] = useState<ScenarioConfig[]>([]);
  const [builtIn, setBuiltIn] = useState<ScenarioSummary[]>(FALLBACK_SCENARIO_LIST);
  const [search, setSearch] = useState('');
  const [config, setConfig] = useState<Draft>(() => ({ ...newScenario() }));
  const [draftKey, setDraftKey] = useState<string>();
  const [originalId, setOriginalId] = useState<string>();
  const [pane, setPane] = useState<EditorPane>('wizard');
  const [errors, setErrors] = useState<string[] | null>(null);
  const [validatedImport, setValidatedImport] = useState<ScenarioConfig>();
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [template, setTemplate] = useState('');
  const [templateError, setTemplateError] = useState('');
  const [source, setSource] = useState<string | null>(null);
  const [editorSource, setEditorSource] = useState('');
  const [jsonEdit, setJsonEdit] = useState(false);
  const [jsonTree, setJsonTree] = useState(false);
  const [preview, setPreview] = useState<string>();
  const previewFrame = useRef<HTMLIFrameElement>(null);
  const previousPreview = useRef<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ message: string; error?: boolean }>();
  const [confirm, setConfirm] = useState<{ message: string; action: () => void; destructive?: boolean }>();
  const [token, setToken] = useState('');
  const [catalog, setCatalog] = useState<Catalog>();
  const [selectLocal, setSelectLocal] = useState<string[]>([]);
  const [selectRemote, setSelectRemote] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const toolDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const sync = () => {
      setLocal(readImportedScenarios());
      setDrafts(readList<DraftRecord>(draftsKey));
    };
    sync();
    window.addEventListener('storage', sync);
    const controller = new AbortController();
    void api<{ data: ScenarioSummary[] }>('', { signal: controller.signal }).then(response => {
      if (Array.isArray(response.data)) setBuiltIn(response.data);
    }).catch(() => {});
    return () => {
      window.removeEventListener('storage', sync);
      controller.abort();
    };
  }, []);
  useEffect(() => {
    const request = new AbortController();
    void readTemplate(templateUrl, request.signal).then(setTemplate).catch(() => {
      if (!request.signal.aborted) setTemplateError('Template kosong belum bisa dimuat. Coba muat ulang atau pilih file dari perangkat.');
    });
    return () => request.abort();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(undefined), 4800);
    return () => window.clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (preview) previewFrame.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [preview]);
  useEffect(() => {
    if (confirm && !modal.current?.open) modal.current?.showModal();
    if (!confirm) modal.current?.close();
  }, [confirm]);
  useEffect(() => {
    const dialog = toolDialog.current;
    if (view === 'import' || view === 'r2') {
      if (!dialog?.open) dialog?.showModal();
    } else dialog?.close();
  }, [view]);

  const localRows: Row[] = local.map(item => ({ key: `local:${item.scenario_id}`, config: { ...item }, state: 'active',
    updatedAt: drafts.find(draft => draft.config.scenario_id === item.scenario_id)?.updatedAt }));
  const draftRows: Row[] = drafts.map(item => ({ key: item.key, config: item.config, state: item.invalid ? 'invalid' : 'draft', updatedAt: item.updatedAt }));
  const builtInRows: Row[] = builtIn.map(item => {
    const full = FALLBACK_SCENARIOS[item.id];
    return { key: `builtin:${item.id}`, config: full ? { ...full } : { scenario_id: item.id, metadata: item }, state: 'built-in' };
  });
  const rows = [...localRows, ...draftRows, ...builtInRows];
  const filtered = rows.filter(row => (displayTitle(row.config) + ' ' + (row.config.scenario_id ?? '')).toLowerCase().includes(search.trim().toLowerCase()));
  const validation = view === 'editor' ? validateScenarioConfig(config) : null;
  const importSource = source ?? template;
  const hasDuplicateId = config.scenario_id !== originalId && rows.some(row =>
    row.config.scenario_id === config.scenario_id && row.key !== draftKey);
  const checks = validation && scenarioChecklist(config, validation.errors, hasDuplicateId);

  function flash(message: string, error = false) { setToast({ message, error }); }
  function navigate(next: View) {
    setView(next);
    setErrors(null);
  }
  function edit(next: Draft, key?: string, fromActive?: string) {
    setConfig(next);
    setDraftKey(key);
    setOriginalId(fromActive);
    setPane('wizard');
    setJsonEdit(false);
    setPreview(undefined);
    navigate('editor');
  }
  function update(next: Draft) {
    setConfig(next);
    setErrors(null);
    setPreview(undefined);
  }
  function saveDraft(invalid = false) {
    try {
      const key = draftKey ?? crypto.randomUUID();
      const next = [...readList<DraftRecord>(draftsKey).filter(item => item.key !== key), { key, config, updatedAt: Date.now(), invalid }];
      saveList(draftsKey, next);
      setDrafts(next);
      setDraftKey(key);
      flash('Draf disimpan di browser ini.');
    } catch { flash('Penyimpanan draf gagal.', true); }
  }
  async function validate(value: unknown, requireSlug = false, editorChecks = false) {
    const issues: string[] = [];
    try { await api('/validate', { method: 'POST', body: JSON.stringify(value) }); } catch (error) {
      issues.push(...(error instanceof Error ? error.message : 'Validasi gagal.').split('\n'));
    }
    const check = validateScenarioConfig(value);
    if (!check.valid) for (const issue of check.errors) if (!issues.includes(issue)) issues.push(issue);
    if (requireSlug && check.valid && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(check.config.scenario_id)) {
      issues.push('Pada scenario_id, gunakan huruf kecil, angka, dan pemisah tanda hubung. Contoh yang valid adalah latihan-cek-email.');
    }
    if (editorChecks) {
      issues.push(...flowProblems(asObject(value)));
      issues.push(...checklistMessages(scenarioChecklist(asObject(value), []), ['error']));
    } else {
      issues.push(...checklistMessages(scenarioChecklist(asObject(value), []), ['error'], true));
    }
    const hints = [
      [/^evaluation(?:\.| )/, 'Di Uji & Simpan, lengkapi aturan poin atau tahap wajib sesuai mode yang dipilih.'],
      [/^initial_desktop\.(?:open_windows|desktop_icons)/, 'Di initial_desktop, masukkan aplikasi yang dipilih ke enabled_apps atau hapus aplikasi itu dari daftar jendela dan ikon.'],
      [/^scenario_id /, 'Isi scenario_id dengan ID unik, misalnya latihan-cek-email.'],
    ] as const;
    setErrors([...new Set(issues.map(issue => {
      const hint = hints.find(([path]) => path.test(issue));
      const readable = issue.replace(/\btriggers\[(\d+)\](?:\.actions\[(\d+)\])?\.?/g,
        (_, card: string, action?: string) => `Kartu ${Number(card) + 1}${action === undefined ? '' : `, reaksi ${Number(action) + 1}`} — `);
      return hint ? `${readable} ${hint[1]}` : readable;
    }))]);
    return issues.length === 0 && check.valid ? check.config : undefined;
  }
  async function saveActive() {
    setBusy(true);
    try {
      const checked = await validate(config, true, true);
      if (!checked) {
        if (pane !== 'wizard') setPane('validation');
        return;
      }
      const activate = () => {
        try {
          setLocal(saveImportedScenario(checked));
          const next = readList<DraftRecord>(draftsKey).filter(item => item.key !== draftKey);
          saveList(draftsKey, next);
          setDrafts(next);
          setOriginalId(checked.scenario_id);
          setDraftKey(undefined);
          flash('Skenario tersedia di simulator.');
        } catch { flash('Skenario gagal disimpan.', true); }
      };
      if (checked.scenario_id !== originalId && readImportedScenarios().some(item => item.scenario_id === checked.scenario_id)) {
        setConfirm({ message: `Perbarui skenario lokal “${checked.scenario_id}”?`, action: activate });
      } else activate();
    } finally { setBusy(false); }
  }

  function duplicate(row: Row) {
    const base = String(row.config.scenario_id || 'skenario').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'skenario';
    const used = new Set(rows.map(item => item.config.scenario_id));
    let id = `${base}-salinan`;
    let number = 2;
    while (used.has(id)) id = `${base}-salinan-${number++}`;
    edit({ ...structuredClone(row.config), scenario_id: id, schema_version: '2.0',
      metadata: { ...asObject(row.config.metadata), title: `${displayTitle(row.config)} (salinan)` } });
  }
  function remove(row: Row) {
    setConfirm({ message: `Hapus “${displayTitle(row.config)}” dari perangkat ini?`, destructive: true, action: () => {
      try {
        if (row.state === 'active') setLocal(deleteImportedScenario(String(row.config.scenario_id)));
        else {
          const next = readList<DraftRecord>(draftsKey).filter(item => item.key !== row.key);
          saveList(draftsKey, next);
          setDrafts(next);
        }
        flash('Skenario dihapus.');
      } catch { flash('Skenario gagal dihapus.', true); }
    } });
  }
  function updateSource(text: string | null) { setSource(text); setErrors(null); setValidatedImport(undefined); setImportWarnings([]); }
  async function loadTemplate(url: string, apply: (text: string) => void) {
    setBusy(true);
    try {
      const text = url === templateUrl && template ? template : await readTemplate(url, AbortSignal.timeout(8000));
      if (url === templateUrl) {
        setTemplate(text);
        setTemplateError('');
      }
      apply(text);
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Template tidak bisa dimuat.', true);
    } finally { setBusy(false); }
  }
  function startJsonFromTemplate(text: string) {
    setEditorSource(text);
    setJsonTree(false);
    setJsonEdit(true);
  }
  async function readFile(file?: File) {
    if (!file) return;
    if (file.size > 512 * 1024) { flash('File skenario melebihi batas API 512 KiB.', true); return; }
    try { updateSource(await file.text()); } catch { flash('File gagal dibaca.', true); }
  }
  async function validateImport() {
    setBusy(true);
    try {
      const decoded = decodeScenarioJson(importSource);
      setValidatedImport(await validate(decoded, true));
      setImportWarnings(checklistMessages(scenarioChecklist(asObject(decoded), []), ['warning', 'error'], false));
    } catch (error) { setErrors([error instanceof Error ? error.message : 'JSON tidak valid.']); }
    finally { setBusy(false); }
  }
  function importScenario() {
    if (!validatedImport) return;
    const value = validatedImport;
    const commit = () => {
      try {
        setLocal(saveImportedScenario(value));
        flash('Skenario diimpor dan tersedia di simulator.');
        edit({ ...value }, undefined, value.scenario_id);
      } catch { flash('Impor gagal disimpan.', true); }
    };
    if (readImportedScenarios().some(item => item.scenario_id === value.scenario_id)) {
      setConfirm({ message: `Perbarui skenario lokal “${value.scenario_id}” dengan file ini?`, action: commit });
    } else commit();
  }
  function launchPreview() {
    const problems = flowProblems(config);
    if (!validation?.valid || problems.length) {
      setErrors([...problems, ...(validation?.errors ?? [])]);
      if (pane !== 'wizard') setPane('validation');
      return;
    }
    try {
      const key = crypto.randomUUID();
      if (previousPreview.current) window.sessionStorage.removeItem(SCENARIO_PREVIEW_KEY + ':' + previousPreview.current);
      window.sessionStorage.setItem(SCENARIO_PREVIEW_KEY + ':' + key, JSON.stringify(validation.config));
      previousPreview.current = key;
      setPreview('/?preview=' + key);
    } catch { flash('Pratinjau gagal disiapkan.', true); }
  }
  const previewDesktop = <div className={styles.stack}>
    <div className={styles.fieldHeading}><h2>Simulator Windows</h2><div className={styles.rowActions}>
      <button type="button" onClick={launchPreview}><Monitor size={16} /> {preview ? 'Muat ulang preview' : 'Buka preview'}</button>
      {preview && <a className={styles.button} href={preview} target="_blank" rel="opener">Buka ukuran penuh <ArrowUpRight size={16} /></a>}
    </div></div>
    {preview ? <iframe ref={previewFrame} className={styles.frame} title="Pratinjau Windows OS Simulator" src={preview} /> :
      <p className={styles.muted}>Jalankan draf di simulator dengan akun demo.</p>}
  </div>;
  async function refreshCatalog() {
    setBusy(true);
    try {
      const { data } = await api<{ data: Catalog }>('/admin/catalog', { headers: { Authorization: 'Bearer ' + token.trim() } });
      setCatalog(data);
      setSelectRemote([]);
    } catch (error) {
      setCatalog(undefined);
      flash(error instanceof Error ? error.message : 'Katalog R2 belum terhubung.', true);
    } finally { setBusy(false); }
  }
  async function publish(entries: ScenarioConfig[]) {
    if (!catalog) return;
    setBusy(true);
    try {
      const { data } = await api<{ data: Catalog }>('/admin/catalog', { method: 'PUT', headers: { Authorization: 'Bearer ' + token.trim() },
        body: JSON.stringify({ revision: catalog.revision, entries }) });
      setCatalog(data);
      setSelectLocal([]);
      setSelectRemote([]);
      flash('Katalog diperbarui. Skenario tersedia di simulator.');
    } catch (error) { flash(error instanceof Error ? error.message : 'Penyimpanan R2 gagal.', true); }
    finally { setBusy(false); }
  }
  const picked = (id: string, selected: string[], change: (ids: string[]) => void) =>
    change(selected.includes(id) ? selected.filter(current => current !== id) : [...selected, id]);
  const rowActions = (row: Row) => {
    const built = row.state === 'built-in';
    return <div className={styles.rowActions}>
      {built || <button type="button" onClick={() => edit(row.config, row.state === 'active' ? undefined : row.key,
        row.state === 'active' ? String(row.config.scenario_id) : undefined)}>Edit</button>}
      {(row.state === 'active' || built) && <a className={styles.iconButton} aria-label={`Buka ${displayTitle(row.config)} di simulator`}
        href={`/?${built ? 'published' : 'scenario'}=${encodeURIComponent(String(row.config.scenario_id))}`} target="_blank" rel="noopener"><ArrowUpRight size={16} /></a>}
      {row.config.apps_data !== undefined && <>
        <button type="button" className={styles.iconButton} aria-label="Duplikat" title="Duplikat" onClick={() => duplicate(row)}><Copy size={16} /></button>
        <button type="button" className={styles.iconButton} aria-label="Ekspor JSON" title="Ekspor JSON" onClick={() =>
          exportJson(row.config, String(row.config.scenario_id || 'skenario') + '.json')}><ArrowDownToLine size={16} /></button>
        <button type="button" className={styles.iconButton} aria-label="Periksa skenario" title="Periksa skenario" onClick={() => {
          edit(row.config, row.state === 'active' || built ? undefined : row.key, row.state === 'active' ? String(row.config.scenario_id) : undefined);
          setPane('validation');
          void validate(row.config, true, true);
        }}><ShieldCheck size={16} /></button>
      </>}
      {built || <button type="button" className={styles.iconButton} aria-label="Hapus skenario" title="Hapus skenario" onClick={() => remove(row)}><Trash2 size={16} /></button>}
    </div>;
  };
  const start = <button type="button" className={styles.primary} onClick={() => edit({ ...newScenario() })}><Plus size={17} /> Buat Baru</button>;
  const importButton = <button type="button" onClick={() => navigate('import')}><Upload size={16} /> Impor JSON</button>;
  let content: ReactNode;
  if (view !== 'editor') content = <>
    <div className={styles.heading}><h1>Skenario</h1><div className={styles.rowActions}>{importButton}{start}</div></div>
    <section className={styles.panel}>
      <h2>Mulai dari template</h2>
      <div className={styles.templateList}>{starterIds.map(id => {
        const example = FALLBACK_SCENARIOS[id];
        return <button type="button" key={id} onClick={() => duplicate({ key: id, config: { ...example }, state: 'built-in' })}>
          <FileCode2 size={16} />{example.metadata.title}<ChevronRight size={15} />
        </button>;
      })}</div>
    </section>
    <section>
      <h2 className={styles.homeListTitle}>Daftar skenario</h2>
      {filtered.length ? <div className={styles.cards}>{filtered.map(row => <article className={styles.card} key={row.key}>
        <Badge value={row.state} /><h2>{displayTitle(row.config)}</h2>
        <p className={styles.muted}>{String(asObject(row.config.metadata).description || '')}</p>{rowActions(row)}
      </article>)}</div> : <p className={styles.empty}>Tidak ada skenario yang cocok.</p>}
    </section>
  </>;
  else content = <>
    <div className={styles.heading}><div><button type="button" className={styles.linkButton} onClick={() => navigate('home')}><ArrowLeft size={15} /> Daftar skenario</button>
      <h1>{displayTitle(config)}</h1></div>
      <div className={styles.rowActions}>
        <button type="button" disabled={busy} onClick={() => saveDraft(errors !== null && errors.length > 0)}>Simpan draf</button>
        {pane !== 'wizard' && <button type="button" className={styles.primary} disabled={busy} onClick={() => void saveActive()}><Check size={17} /> Simpan ke simulator</button>}
      </div>
    </div>
    <div className={styles.editorNavigation}>
      {pane !== 'wizard' && <button type="button" onClick={() => setPane('wizard')}><ArrowLeft size={15} /> Kembali ke tahapan</button>}
      <details className={styles.advancedMenu} open={pane !== 'wizard' || undefined}>
        <summary>Opsi lanjutan <ChevronRight size={15} /></summary>
        <div className={styles.tabs} aria-label="Opsi editor lanjutan">{([['json', 'Editor JSON'], ['validation', 'Periksa skenario'],
          ['runner', 'Event Runner'], ['visual', 'Preview desktop']] as const)
          .map(([key, name]) => <button type="button" aria-pressed={pane === key} key={key} onClick={() => setPane(key)}>{name}</button>)}</div>
      </details>
    </div>
    {pane === 'wizard' ? <ScenarioWizard config={config} change={update} isExisting={!!(originalId || (draftKey && config.scenario_id))}
      usedIds={new Set(rows.filter(row => row.key !== draftKey).map(row => row.config.scenario_id))}
      openJson={() => setPane('json')}
      save={() => void saveActive()} saving={busy}
      result={<Results errors={errors} warnings={checks ? checklistMessages(checks, ['warning']) : []} />}
      testFlow={<details className={styles.optionalPreview}><summary>Uji alur</summary>
        {validation?.valid && flowProblems(config).length === 0 ? <ScenarioRunner config={validation.config} fromFlow /> :
          <p className={styles.muted}>Lengkapi kartu yang bermasalah dan isi nama skenario untuk menjalankan uji alur.</p>}
      </details>}
      preview={<details className={styles.optionalPreview}><summary>Preview simulator</summary>
        {previewDesktop}
        <div className={styles.rowActions}>
          <button type="button" disabled={busy || !local.some(item => item.scenario_id === config.scenario_id && JSON.stringify(item) === JSON.stringify(config))}
            onClick={() => {
              setSelectLocal([String(config.scenario_id)]);
              navigate('r2');
            }}><Upload size={16} /> Publikasikan ke R2</button>
        </div>
      </details>} /> : <section className={styles.panel}>
      {pane === 'validation' && <div className={styles.stack}>
        <div className={styles.fieldHeading}><h2>Pemeriksaan skenario</h2><button type="button" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await validate(config, true, true); } finally { setBusy(false); }
        }}><ShieldCheck size={16} /> {busy ? 'Memeriksa…' : errors === null ? 'Periksa sebelum simpan' : 'Periksa lagi'}</button></div>
        <p className={styles.muted}>Periksa isian wajib dan hubungan antara aplikasi, pemicu, dan aturan penilaian. Gunakan Preview desktop untuk mencoba alur seperti peserta.</p>
        <Results errors={errors} warnings={checks ? checklistMessages(checks, ['warning']) : []} />
      </div>}
      {pane === 'visual' && previewDesktop}
      {pane === 'json' && <div className={styles.stack}><div className={styles.fieldHeading}><h2>Konfigurasi JSON</h2><div className={styles.rowActions}>
        <button type="button" disabled={busy || (jsonEdit && editorSource === template)}
          onClick={() => void loadTemplate(templateUrl, startJsonFromTemplate)}>Muat template kosong</button>
        <button type="button" onClick={() => setJsonTree(value => !value)}>{jsonTree ? 'Lihat kode' : 'Lihat struktur'}</button>
        <button type="button" onClick={() => {
          if (jsonEdit) { setJsonEdit(false); return; }
          setEditorSource(JSON.stringify(config, null, 2)); setJsonTree(false); setJsonEdit(true);
        }}><FileCode2 size={16} /> {jsonEdit ? 'Batal edit' : 'Edit JSON'}</button>
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(JSON.stringify(config, null, 2)); flash('JSON disalin.'); }
          catch { flash('Papan klip tidak tersedia.', true); }
        }}><Clipboard size={16} /> Salin</button>
        <button type="button" onClick={() => exportJson(config, String(config.scenario_id || 'skenario') + '.json')}><ArrowDownToLine size={16} /> Ekspor</button>
      </div></div>
        <details className={styles.optionalPreview}><summary>Contoh dan template lengkap</summary>
          <div className={styles.rowActions}>
            <button type="button" disabled={busy} onClick={() => void loadTemplate(exampleTemplateUrl, startJsonFromTemplate)}>Muat contoh enam email</button>
            <button type="button" disabled={busy} onClick={() => void loadTemplate(fullTemplateUrl, startJsonFromTemplate)}>Muat template lengkap</button>
            <a className={styles.button} href={fullTemplateUrl} download><ArrowDownToLine size={16} /> Unduh template lengkap</a>
          </div>
        </details>
        {jsonTree ? <JsonTree name="Skenario" value={config} /> :
          <JsonInput value={jsonEdit ? editorSource : JSON.stringify(config, null, 2)} change={setEditorSource} readOnly={!jsonEdit} />}
        {jsonEdit && <div><button type="button" className={styles.primary} onClick={() => {
          try {
            const value = decodeScenarioJson(editorSource);
            if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Konfigurasi harus berupa objek JSON.');
            update(asObject(value)); setJsonEdit(false); flash('JSON diterapkan ke formulir.');
          } catch (error) { flash(error instanceof Error ? error.message : 'JSON tidak valid.', true); }
        }}>Terapkan ke formulir</button></div>}
      </div>}
      {pane === 'runner' && (validation?.valid ? <ScenarioRunner config={validation.config} /> : <Results errors={validation?.errors ?? null} />)}
    </section>}
  </>;
  const importContent = <>
    <div className={styles.heading}><div><h1>Impor JSON</h1><p>Isi template di editor, tempel JSON, atau unggah file skenario.</p></div></div>
    <section className={`${styles.panel} ${styles.stack}`}>
      <div className={styles.dropzone} onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault(); if (!busy) void readFile(event.dataTransfer.files.item(0) ?? undefined);
      }}><Upload size={20} /><span>Letakkan file .json atau .jsonc di sini</span>
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>Pilih file</button>
        <input hidden ref={fileInput} type="file" accept=".json,.jsonc,application/json" onChange={event => {
          void readFile(event.currentTarget.files?.[0]); event.currentTarget.value = '';
        }} />
      </div>
      <div className={styles.fieldHeading}>
        <button type="button" disabled={busy || (!!template && source === null)}
          onClick={() => void loadTemplate(templateUrl, () => updateSource(null))}>Muat template kosong</button>
        <a className={styles.button} href={templateUrl} download><ArrowDownToLine size={16} /> Unduh template kosong</a>
      </div>
      <details className={styles.optionalPreview}><summary>Opsi lanjutan</summary>
        <div className={styles.rowActions}>
          <button type="button" disabled={busy} onClick={() => void loadTemplate(exampleTemplateUrl, updateSource)}>Muat contoh enam email</button>
          <button type="button" disabled={busy} onClick={() => void loadTemplate(fullTemplateUrl, updateSource)}>Muat template lengkap</button>
          <a className={styles.button} href={fullTemplateUrl} download><ArrowDownToLine size={16} /> Unduh template lengkap</a>
        </div>
      </details>
      {templateError && source === null && <p className={styles.muted} role="status">{templateError}</p>}
      <JsonInput value={importSource} change={updateSource} readOnly={busy} />
      <p className={styles.muted}>Untuk template kosong, isi ID, judul, kategori, aplikasi, dan penilaian. Isi setiap profil mobile yang dipakai atau hapus profilnya. Jika latihan hanya untuk Windows, hapus bagian platforms.</p>
      <div className={styles.rowActions}><button type="button" disabled={busy || !importSource.trim()} onClick={() => void validateImport()}><ShieldCheck size={16} /> {busy ? 'Memeriksa…' : 'Periksa sebelum impor'}</button>
        <button type="button" className={styles.primary} disabled={!validatedImport || busy} onClick={importScenario}>Impor skenario</button>
        <button type="button" disabled={busy} onClick={() => { updateSource(null); navigate('home'); }}>Batal</button></div>
      {errors !== null && <Results errors={errors} warnings={importWarnings} scenarioId={validatedImport?.scenario_id} importing />}
    </section>
  </>;
  const r2Content = <>
    <div className={styles.heading}><div><h1>Katalog R2</h1><p>Publikasikan skenario agar bisa dipilih di simulator peserta.</p></div></div>
    <section className={`${styles.panel} ${styles.stack}`}>
      <div className={styles.fieldHeading}><h2>Koneksi katalog</h2><span className={styles.badge} data-kind={catalog ? 'active' : 'draft'}>
        {catalog ? 'Terhubung' : 'Belum terhubung'}
      </span></div>
      <form className={styles.catalogAuth} onSubmit={event => { event.preventDefault(); void refreshCatalog(); }}>
        <label className={styles.field}>Token admin<input type="password" autoComplete="off" value={token} onChange={event => {
          setToken(event.target.value); setCatalog(undefined); setSelectRemote([]);
        }} /></label>
        <button type="submit" disabled={!token.trim() || busy}>{catalog ? 'Muat ulang' : 'Hubungkan'}</button>
      </form>
      <p className={styles.muted}>{catalog ? `${catalog.bucket} / ${catalog.key} · ${catalog.entries.length}/100 skenario · ${Math.ceil(catalog.size / 1024)} KiB / 2 MiB` :
        'Gunakan token yang dikonfigurasi di backend untuk membaca atau memperbarui katalog.'}</p>
    </section>
    {catalog && <div className={styles.dashboard}>
      <section className={styles.panel}><div className={styles.fieldHeading}><h2>Skenario lokal</h2>
        <button type="button" disabled={!selectLocal.length || busy} onClick={() => {
          const selected = local.filter(item => selectLocal.includes(item.scenario_id));
          const keys = new Set(selected.map(item => item.scenario_id));
          const next = [...catalog.entries.filter(item => !keys.has(item.scenario_id)), ...selected];
          if (catalog.entries.some(item => keys.has(item.scenario_id))) setConfirm({ message: 'Perbarui skenario dengan ID yang sama di R2?', action: () => { void publish(next); } });
          else void publish(next);
        }}><Upload size={16} /> Unggah terpilih</button></div>
        {local.map(item => <label className={styles.check} key={item.scenario_id}><input type="checkbox" checked={selectLocal.includes(item.scenario_id)}
          onChange={() => picked(item.scenario_id, selectLocal, setSelectLocal)} />{item.metadata.title}</label>)}
        {!local.length && <p className={styles.empty}>Simpan skenario ke simulator terlebih dahulu.</p>}
      </section>
      <section className={styles.panel}><div className={styles.fieldHeading}><h2>Terbit di R2</h2>
        <div className={styles.rowActions}>
          <button type="button" onClick={() => exportJson(catalog.entries, 'catalog.json')}><ArrowDownToLine size={16} /> Ekspor katalog</button>
          <button type="button" disabled={!selectRemote.length || busy} onClick={() => setConfirm({
            message: `Hapus ${selectRemote.length} skenario dari katalog bersama?`,
            destructive: true,
            action: () => { void publish(catalog.entries.filter(item => !selectRemote.includes(item.scenario_id))); },
          })}><Trash2 size={16} /> Hapus terpilih</button>
        </div></div>
        {catalog.entries.map(item => <div key={item.scenario_id} className={styles.fieldHeading}>
          <label className={styles.check}><input type="checkbox" checked={selectRemote.includes(item.scenario_id)}
            onChange={() => picked(item.scenario_id, selectRemote, setSelectRemote)} />{displayTitle(asObject(item))}</label>
          <div className={styles.rowActions}><button type="button" onClick={() => edit({ ...item })}>Edit salinan</button>
            <a className={styles.iconButton} href={`/?published=${encodeURIComponent(item.scenario_id)}`} target="_blank" rel="noopener" aria-label="Buka skenario terbit"><ArrowUpRight size={16} /></a></div>
        </div>)}
        {!catalog.entries.length && <p className={styles.empty}>Katalog masih kosong.</p>}
      </section>
    </div>}
  </>;

  return <div className={styles.shell} data-collapsed={collapsed}>
    <aside className={styles.sidebar}>
      <a href="/admin/" className={styles.brand}><span><ShieldCheck size={21} /></span><strong>Scenario Admin</strong></a>
      <nav aria-label="Navigasi admin">
        <button type="button" aria-label="Beranda" aria-current={view === 'home' ? 'page' : undefined}
          onClick={() => navigate('home')}><FolderOpen size={18} /><span>Beranda</span></button>
        <button type="button" aria-label="Katalog R2" onClick={() => navigate('r2')}><Database size={18} /><span>Katalog R2</span></button>
      </nav>
      <a className={styles.simulatorLink} href="/" target="_blank" rel="noopener" aria-label="Buka simulator"><Monitor size={18} /><span>Buka simulator</span><ArrowUpRight size={14} /></a>
    </aside>
    <div className={styles.area}>
      <header className={styles.topbar}>
        <button type="button" className={styles.iconButton} aria-label={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'} onClick={() => setCollapsed(value => !value)}><PanelLeft size={19} /></button>
        <span className={styles.crumb}>CyberXatria <ChevronRight size={14} /> <strong>{viewNames[view]}</strong></span>
        <label className={styles.search}><Search size={17} /><input ref={searchInput} aria-label="Cari skenario" placeholder="Cari judul atau ID skenario" value={search} onChange={event => {
          setSearch(event.target.value);
          if (view !== 'home') navigate('home');
        }} /></label>
      </header>
      <main className={styles.main}>{content}</main>
    </div>
    {toast && <div className={toast.error ? styles.errorToast : styles.toast} role={toast.error ? 'alert' : 'status'}>{toast.message}</div>}
    <dialog ref={toolDialog} className={[styles.dialog, styles.toolDialog].join(' ')} aria-label={view === 'import' ? 'Impor JSON' : 'Katalog R2'}
      onCancel={() => navigate('home')}>
      {view === 'import' && importContent}
      {view === 'r2' && <><div className={styles.end}><button type="button" onClick={() => navigate('home')}>Tutup katalog</button></div>{r2Content}</>}
    </dialog>
    <dialog ref={modal} className={styles.dialog} onCancel={() => setConfirm(undefined)}>
      {confirm && <><h2>Konfirmasi perubahan</h2><p>{confirm.message}</p><div className={styles.rowActions}>
        <button type="button" onClick={() => setConfirm(undefined)}>Batal</button>
        <button type="button" className={confirm.destructive ? styles.danger : styles.primary}
          onClick={() => { setConfirm(undefined); confirm.action(); }}>{confirm.destructive ? 'Hapus' : 'Lanjutkan'}</button>
      </div></>}
    </dialog>
  </div>;
}

function JsonInput({ value, change, readOnly }: { value: string; change: (value: string) => void; readOnly?: boolean }) {
  const [plain, setPlain] = useState(false);
  return <div className={styles.codeBox}>
    <div className={styles.fieldHeading}><span>JSON</span><button type="button" onClick={() => setPlain(current => !current)}>
      {plain ? 'Editor kode' : 'Mode teks'}</button></div>
    {plain ? <textarea className={styles.jsonArea} aria-label="Isi JSON" spellCheck={false} value={value} readOnly={readOnly} onChange={event => change(event.target.value)} /> :
      <Monaco height="340px" language="json" theme="vs-dark" value={value} onChange={next => change(next ?? '')}
        options={{ readOnly, ariaLabel: 'Isi JSON', minimap: { enabled: false }, fontFamily: 'JetBrains Mono Variable, Consolas, monospace',
          fontSize: 13, tabSize: 2, wordWrap: 'on', automaticLayout: true }}
        loading={<textarea className={styles.jsonArea} aria-label="Isi JSON" spellCheck={false} value={value} readOnly={readOnly} onChange={event => change(event.target.value)} />} />}
  </div>;
}
