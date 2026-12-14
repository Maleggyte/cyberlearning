import { SCENARIO_APPS, SCENARIO_CATEGORIES, SCENARIO_EVENTS } from '../../shared/scenario';
import { parseScenarioUrl } from '../../shared/scenarioUrl';
import { asObject, label, type Draft } from './adminData';
import type { Section } from './ScenarioFields';

export type Check = { title: string; status: 'complete' | 'warning' | 'error'; detail?: string; blocksImport?: boolean };
const list = (value: unknown) => Array.isArray(value) ? value : [];
const objects = (value: unknown) => list(value).map(asObject);
const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const names = (items: Draft[], key = 'id') => new Set(items.map(item => item[key]));
const unique = (items: Draft[]) => names(items).size === items.length && items.every(item => text(item.id));
const urlKey = (value: unknown) => typeof value === 'string' ? parseScenarioUrl(value)?.href : undefined;
const hasText = (value: unknown) => list(value).some(text);
const check = (title: string, valid: boolean, detail: string, status: 'error' | 'warning' = 'error'): Check =>
  valid ? { title, status: 'complete' } : { title, status, detail };

const sectionPaths: Record<Section, string[]> = {
  metadata: ['metadata', 'scenario_id', 'schema_version', 'os_version', 'platforms'],
  initial_desktop: ['initial_desktop'], browser: ['apps_data.browser'], mail: ['apps_data.mail'],
  chat: ['apps_data.chat'], explorer: ['apps_data.explorer'], terminal: ['apps_data.terminal'],
  security: ['apps_data.security'], triggers: ['triggers'], evaluation: ['evaluation', 'scoring_rules'],
};

export function scenarioChecklist(config: Draft, errors: string[], existingId = false): Record<Section, Check[]> {
  const meta = asObject(config.metadata);
  const desktop = asObject(config.initial_desktop);
  const enabled = new Set(Array.isArray(desktop.enabled_apps) ? desktop.enabled_apps : SCENARIO_APPS);
  const windows = list(desktop.open_windows);
  const icons = list(desktop.desktop_icons);
  const apps = asObject(config.apps_data);
  const browser = asObject(apps.browser);
  const pages = Object.entries(asObject(browser.pages)).map(([key, data]) => ({ ...asObject(data), key }) as Draft);
  const bookmarks = objects(browser.bookmarks);
  const internal = new Set([...pages.map(page => urlKey(page.key)), ...list(browser.live_urls).map(urlKey)].filter(Boolean));
  const triggers = objects(config.triggers);
  const triggerActions = triggers.flatMap(trigger => objects(trigger.actions));
  const emails = objects(asObject(apps.mail).emails);
  const allEmails = [...emails, ...triggerActions.filter(action => action.type === 'add_email').map(action => asObject(action.email))];
  const contacts = objects(asObject(apps.chat).contacts);
  const messages = contacts.flatMap(contact => objects(contact.messages));
  const folders = Object.values(asObject(asObject(apps.explorer).folders));
  const files = folders.flatMap(objects);
  const terminal = asObject(apps.terminal);
  const security = asObject(apps.security);
  const evaluation = asObject(config.evaluation ?? config.scoring_rules);
  const scored = evaluation.mode === 'scoring' || config.scoring_rules !== undefined;
  const rules = objects(evaluation.rules);
  const steps = objects(evaluation.required_steps);
  const maximum = Number(evaluation.maximum ?? evaluation.max_score);
  const threshold = Number(evaluation.threshold ?? evaluation.passing_score);
  const maxEarned = rules.reduce((total, rule) => total + (rule.type === 'positive' ? Math.max(0, Number(rule.points) || 0) * (Number(rule.max_awards) || 1) : 0), 0);
  const linked = [...allEmails.flatMap(email => objects(email.links).map(link => link.url)),
    ...messages.flatMap(message => message.action_link ? [message.action_link] : [])];
  const buttons = [...pages, ...allEmails, ...messages, ...triggerActions.filter(action => action.type === 'add_chat_message')]
    .flatMap(item => objects(item.buttons));
  const emailIds = names(allEmails);
  const contactIds = names(contacts);
  const messageIds = new Set([...names(messages), ...triggerActions.map(action => action.message_id)]);
  const formIds = names(pages.map(page => asObject(page.form)));
  const eventDefinitions = [...triggers, ...rules, ...steps].flatMap(entry => [entry, ...objects(entry.when).filter(when => when.type === 'event_seen')]);
  const eventApps = { email: 'mail', chat: 'chat', terminal: 'terminal', browser: 'browser', url: 'browser', website: 'browser', form: 'browser', warning: 'browser' } as const;
  const disabledEventApps = new Set(eventDefinitions.flatMap(({ event }) => {
    if (typeof event !== 'string') return [];
    const prefix = event.split('_', 1)[0];
    if (!Object.hasOwn(eventApps, prefix)) return [];
    const app = eventApps[prefix as keyof typeof eventApps];
    return enabled.has(app) ? [] : [app];
  }));
  const targetSets: Record<string, Set<unknown>> = {
    email_opened: emailIds, email_reported: emailIds, email_deleted: emailIds, email_replied: emailIds,
    chat_opened: contactIds, chat_replied: contactIds, chat_reported: messageIds, chat_flagged: messageIds,
    form_submitted: formIds, app_opened: enabled,
  };
  const inferredFileNames = names([...files, ...allEmails.flatMap(email => objects(email.attachments)),
    ...messages.flatMap(message => objects(message.attachments)), ...pages.flatMap(page => objects(page.downloads)),
    ...triggerActions.flatMap(action => objects(action.attachments))], 'name');
  const invalidAppTargets = [...new Set(eventDefinitions.flatMap(({ event, target }) =>
    event === 'app_opened' && typeof target === 'string' && target.trim() && !enabled.has(target) ? [target] : []))];
  const unmatched = eventDefinitions.filter(({ event, target }) => {
    if (typeof event !== 'string' || !text(target)) return false;
    if (event === 'app_opened') return false;
    if (Object.hasOwn(targetSets, event)) return !targetSets[event].has(target);
    if (['file_opened', 'file_downloaded', 'file_inspected', 'file_reported'].includes(event)) return !inferredFileNames.has(target);
    if (['url_visited', 'email_link_clicked', 'chat_link_clicked', 'website_reported', 'browser_link_clicked'].includes(event)) return !urlKey(target);
    return false;
  });
  const finishEarly = triggers.some(trigger => {
    const actions = objects(trigger.actions);
    const finish = actions.findIndex(action => action.type === 'finish');
    return finish >= 0 && (finish < actions.length - 1 || (trigger.event === 'scenario_started' && !list(trigger.when).length));
  });
  const manualFinish = evaluation.mode === 'non_scoring' || text(meta.lab);
  const shadowed = triggers.some((trigger, index) => list(trigger.when).length > 0 && triggers.slice(0, index).some(previous =>
    previous.event === trigger.event && (!previous.target || previous.target === trigger.target) && !list(previous.when).length));
  const indicatorsMissing = pages.filter(page => page.is_suspicious === true && !hasText(page.risk_indicators));
  const mailMissingTrigger = allEmails.filter(email => asObject(email.risk).category === 'phishing' || email.is_phishing === true)
    .flatMap(email => objects(email.links)).some(link => !triggers.some(trigger =>
      (trigger.event === 'email_link_clicked' || trigger.event === 'url_visited') && (!trigger.target || urlKey(trigger.target) === urlKey(link.url))));
  const fileMissingTrigger = files.some(file => file.is_suspicious === true && !triggers.some(trigger =>
    trigger.event === 'file_opened' && (!trigger.target || trigger.target === file.name)));
  const checks: Record<Section, Check[]> = {
    metadata: [
      check('ID skenario', typeof config.scenario_id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(config.scenario_id),
        'Gunakan huruf kecil, angka, dan tanda hubung.'),
      ...(existingId ? [check('ID sudah dipakai', false, 'Penyimpanan dengan ID yang sama akan memperbarui skenario lokal.', 'warning')] : []),
      check('Judul skenario', text(meta.title), 'Isi judul latihan.'),
      check('Kategori dan tingkat', SCENARIO_CATEGORIES.some(category => category === meta.category) && ['easy', 'medium', 'hard'].some(level => level === meta.difficulty),
        'Pilih kategori dan tingkat kesulitan.'),
      check('Durasi', typeof meta.estimated_duration_minutes === 'number' && meta.estimated_duration_minutes >= 0, 'Isi durasi dalam menit.'),
      check('Tujuan belajar', hasText(meta.objectives), 'Tambahkan minimal satu tujuan belajar.'),
    ],
    initial_desktop: [
      check('Jendela awal dan ikon desktop', Array.isArray(desktop.open_windows) && Array.isArray(desktop.desktop_icons),
        'Isi daftar jendela awal dan ikon desktop. Daftar boleh kosong.'),
      check('Aplikasi tersedia', [...windows, ...icons, ...triggerActions.filter(action => action.type === 'open_app').map(action => action.app)]
        .every(app => enabled.has(app)), 'Aktifkan aplikasi yang dipakai oleh desktop dan aksi Buka aplikasi.'),
      check('Aplikasi untuk event', disabledEventApps.size === 0,
        `Periksa aplikasi yang dipakai oleh pemicu atau evaluasi. ${[...disabledEventApps].map(label).join(', ')} belum aktif.`, 'warning'),
      check('Jendela fokus', !desktop.focused_window || windows.includes(desktop.focused_window), 'Pilih salah satu jendela yang terbuka saat mulai.'),
    ],
    browser: [
      check('Alamat awal dan halaman latihan', !enabled.has('browser') || (Boolean(urlKey(browser.default_url)) && pages.length > 0),
        'Isi URL awal dan tambahkan minimal satu halaman latihan jika Browser dipakai.'),
      check('Detail halaman', pages.every(page => Boolean(urlKey(page.url)) && urlKey(page.url) === urlKey(page.key) &&
        [page.title, page.summary, page.body].every(text)), 'Isi judul, ringkasan, isi, dan URL yang sama dengan kunci halaman.', 'warning'),
      check('Tujuan bookmark', bookmarks.every(item => text(item.title) && internal.has(urlKey(item.url))),
        'Hubungkan bookmark ke halaman simulasi atau URL publik yang dideklarasikan.', 'warning'),
      check('Indikator risiko', indicatorsMissing.length === 0,
        `Tambahkan indikator risiko pada ${indicatorsMissing.length} halaman yang ditandai mencurigakan.`),
    ],
    mail: [
      check('Kotak masuk untuk lab Mail', meta.lab !== 'email' || emails.length > 0, 'Tambahkan minimal satu email.'),
      check('ID email unik', unique(allEmails), 'Beri setiap email ID yang berbeda, termasuk email yang muncul dari pemicu.'),
      check('Detail email', emails.every(email => [email.from_name, email.from_email, email.subject, email.preview, email.body, email.time].every(text)),
        'Lengkapi pengirim, subjek, pratinjau, isi, dan waktu.', 'warning'),
      check('Tautan dan peringatan email', !mailMissingTrigger, 'Periksa pemicu klik atau kunjungan untuk tautan phishing simulasi.', 'warning'),
    ],
    chat: [
      check('Kontak untuk lab Teams', meta.lab !== 'chat' || contacts.length > 0, 'Tambahkan minimal satu kontak.'),
      check('ID kontak dan pesan', unique(contacts) && unique(messages), 'Gunakan ID berbeda untuk setiap kontak dan pesan.'),
      check('Detail kontak dan pesan', contacts.every(contact => [contact.name, contact.role, contact.initials, contact.status].every(text)) &&
        messages.every(message => [message.sender, message.text, message.time].every(text)), 'Lengkapi identitas kontak dan isi pesan.', 'warning'),
    ],
    explorer: [
      check('Folder untuk lab Explorer', meta.lab !== 'explorer' || folders.length > 0, 'Tambahkan minimal satu folder.'),
      check('Detail file', files.every(file => [file.name, file.kind, file.size, file.modified].every(text) &&
        (file.kind !== 'Text Document' || text(file.content))), 'Isi detail file dan konten untuk dokumen teks.'),
      check('Peringatan file berisiko', !fileMissingTrigger, 'Pertimbangkan pemicu file_opened untuk memberi umpan balik saat file virtual dibuka.', 'warning'),
    ],
    terminal: [
      check('Direktori awal dan banner', !enabled.has('terminal') || (text(terminal.initial_cwd) && text(terminal.banner)), 'Isi direktori awal dan banner Terminal.'),
      check('Keluaran perintah', Object.values(asObject(terminal.custom_commands)).every(value => Array.isArray(value) && value.every(line => typeof line === 'string')),
        'Isi keluaran setiap perintah sebagai daftar baris teks.'),
    ],
    security: [
      check('Pengaturan dan aktivitas', apps.security === undefined || (unique(objects(security.settings)) && unique(objects(security.activities))),
        'Gunakan ID unik untuk pengaturan dan aktivitas.'),
      ...(apps.security !== undefined && meta.lab !== 'system' ? [check('Pengelompokan lab', false, 'Pilih lab Sistem bila latihan berfokus pada pengaturan keamanan.', 'warning')] : []),
    ],
    triggers: [
      check('Event dan ID pemicu', unique(triggers) && triggers.every(trigger => SCENARIO_EVENTS.some(event => event === trigger.event)),
        'Pilih event dan beri setiap pemicu ID unik.'),
      check('Respons pemicu', triggers.every(trigger => Array.isArray(trigger.actions)), 'Pastikan setiap pemicu memiliki daftar respons. Daftar boleh kosong.'),
      ...invalidAppTargets.map(target => ({
        title: 'Aplikasi yang dipantau',
        status: 'error' as const,
        blocksImport: true,
        detail: `Event app_opened tidak akan cocok dengan “${target}”. ${enabled.size
          ? `Ganti target dengan ID aplikasi yang aktif: ${[...enabled].join(', ')}.`
          : 'Aktifkan aplikasi di Desktop awal, lalu pilih ID aplikasi itu sebagai target.'} Kosongkan target jika semua aplikasi aktif boleh memicu event ini.`,
      })),
      check('Target event', unmatched.length === 0,
        unmatched.map(entry => `Simulator tidak menemukan target “${entry.target}” untuk ${entry.event}. Pilih ID, URL, atau nama file yang sesuai dengan event tersebut.`).join(' '), 'warning'),
      check('Tombol dan kontak', unique(buttons) && triggerActions.filter(action => action.type === 'add_chat_message').every(action => contactIds.has(action.contact_id)),
        'Gunakan ID tombol yang unik dan pilih kontak Teams yang tersedia.'),
      check('Urutan pemicu', !shadowed && !finishEarly, 'Letakkan pemicu bersyarat sebelum cadangan dan aksi Selesai setelah aksi lain.', 'warning'),
      check('Cara latihan selesai', manualFinish || triggerActions.some(action => action.type === 'finish'),
        'Peserta belum punya cara untuk menyelesaikan latihan. Pada pemicu untuk tindakan terakhir, tambahkan aksi finish. Jika latihan perlu tombol selesai, pilih Lab yang sesuai atau gunakan mode non-scoring.', 'warning'),
      check('Data latihan', pages.length + emails.length + contacts.length + folders.length + Object.keys(asObject(terminal.custom_commands)).length > 0 ||
        hasText([terminal.banner]) || list(security.settings).length > 0 || list(security.activities).length > 0,
        'Tambahkan data pada minimal satu aplikasi.', 'warning'),
      check('Tujuan tautan Mail dan Teams', linked.every(url => internal.has(urlKey(url))), 'Pastikan tautan latihan menuju halaman simulasi atau URL publik yang dideklarasikan.', 'warning'),
    ],
    evaluation: scored ? [
      check('Skor maksimum dan ambang', maximum > threshold && threshold >= 0, 'Skor maksimum harus lebih besar dari ambang kelulusan.'),
      check('Aturan poin', rules.length > 0 && unique(rules) && rules.every(rule => text(rule.label) && text(rule.description) && typeof rule.points === 'number'),
        'Tambahkan aturan dengan ID unik, label, deskripsi, dan jumlah poin.'),
      ...(Number.isFinite(threshold) && threshold >= 0 ? [
        check('Peluang untuk lulus', maxEarned >= threshold,
          `Aturan saat ini memberi maksimal ${maxEarned} poin, sedangkan ambang lulus ${threshold} poin. Tambah setidaknya ${threshold - maxEarned} poin pada aturan langkah benar atau turunkan ambang lulus menjadi ${maxEarned}.`, 'warning'),
      ] : []),
      check('Aturan yang dipanggil aksi', triggerActions.filter(action => action.type === 'award_rule').every(action => names(rules).has(action.rule_id)),
        'Pilih ID aturan poin yang tersedia untuk aksi award_rule.'),
    ] : [
      check('Tahap wajib', steps.length > 0 && unique(steps) && steps.every(step => text(step.label) && text(step.event)),
        'Tambahkan minimal satu tahap wajib di Uji & Simpan. Isi label dan tindakan untuk setiap tahap.'),
      check('Aksi khusus scoring', !triggerActions.some(action => action.type === 'award_rule'), 'Hapus aksi pemberian poin dari skenario non-scoring.'),
    ],
  };
  for (const section of Object.keys(sectionPaths) as Section[]) {
    for (const error of errors.filter(error => sectionPaths[section].some(path => error.startsWith(path)))) {
      checks[section].push({ status: 'error', title: 'Validasi skema', detail: error });
    }
  }
  return checks;
}

export function checklistMessages(checks: Record<Section, Check[]>, statuses: readonly Check['status'][], blocksImport?: boolean) {
  return Object.entries(checks).flatMap(([section, items]) => items.flatMap(item =>
    statuses.includes(item.status) && item.detail && item.title !== 'Validasi skema' &&
      (blocksImport === undefined || Boolean(item.blocksImport) === blocksImport) ? [`${label(section)} · ${item.title} — ${item.detail}`] : []));
}
