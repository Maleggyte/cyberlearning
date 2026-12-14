import { createElement, Fragment, type CSSProperties, type ReactNode } from 'react';
import { parseBrowserPageHtml, type BrowserHtmlNode } from '../../../../shared/browserPageHtml';
import { MTM_DEMO_USER } from '../../../../shared/mtmIdentity';
import { BROWSER_PAGE_THEMES, isBrowserPageColor } from '../../../../shared/scenario';
import type { BrowserPageData, MailLink, ScenarioDownload } from '../../../types/scenario';
import DownloadButton, { type DownloadControls } from '../DownloadButton';
import ScenarioLink from '../ScenarioLink';
import ScenarioButtons from '../ScenarioButtons';
import ControlIcon from '../../ControlIcon';
import { parseScenarioUrl } from '../../../../shared/scenarioUrl';
import styles from './BrowserPage.module.css';

export function browserPageLayout(page: BrowserPageData) {
  return page.appearance?.layout ?? (page.form ? 'sign-in' : page.links?.length || page.downloads?.length ? 'portal' : 'article');
}

export function browserPageColors(page: BrowserPageData) {
  return {
    accent: BROWSER_PAGE_THEMES[page.appearance?.theme ?? 'blue'].accent,
    background: '#f8fafc', surface: '#ffffff', text: '#202d42',
  };
}

export function browserPageCopy(page: BrowserPageData) {
  return {
    login_title: 'Masuk ke portal latihan',
    login_description: 'Gunakan akun demo untuk membuka materi dan aktivitas keamanan di simulator.',
    account_title: 'Akun peserta',
    login_button: 'Masuk dengan akun demo',
    form_title: page.form?.kind === 'sso' ? 'SSO simulasi' : 'Login simulasi',
    form_button: 'Kirim formulir demo',
  };
}

function buttonTextColor(hex: string) {
  const [red, green, blue] = [1, 3, 5].map(index => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  const luminance = .2126 * red + .7152 * green + .0722 * blue;
  return luminance > .179 ? '#000' : '#fff';
}

function pageStyle(page: BrowserPageData): CSSProperties {
  const defaults = browserPageColors(page);
  const { accent, background, surface, text } = page.appearance?.colors ?? {};
  return {
    '--brand': isBrowserPageColor(accent) ? accent : defaults.accent,
    '--page': isBrowserPageColor(background) ? background : defaults.background,
    '--paper': isBrowserPageColor(surface) ? surface : defaults.surface,
    '--text': isBrowserPageColor(text) ? text : defaults.text,
    ...(isBrowserPageColor(accent) && {
      '--button-text': buttonTextColor(accent),
      '--button-hover': 'color-mix(in srgb, var(--brand), var(--button-text) 9%)',
    }),
  } as CSSProperties;
}

function highlight(text: string, query: string) {
  if (!query) return text;
  const source = text.toLowerCase();
  const needle = query.toLowerCase();
  const parts = [];
  let offset = 0;
  let next = source.indexOf(needle);
  while (next >= 0) {
    parts.push(text.slice(offset, next), <mark key={next} data-hit>{text.slice(next, next + needle.length)}</mark>);
    offset = next + needle.length;
    next = source.indexOf(needle, offset);
  }
  return [...parts, text.slice(offset)];
}

function renderBrowserHtml(node: BrowserHtmlNode, index: number, query: string): ReactNode {
  if (typeof node === 'string') {
    return <Fragment key={index}>{highlight(node, query)}</Fragment>;
  }
  return createElement(node.tag, { key: index }, ...node.children.map((child, childIndex) =>
    renderBrowserHtml(child, childIndex, query)));
}

function DemoForm({ form, title, button, submitted, onSubmit }: {
  form: NonNullable<BrowserPageData['form']>; title: string; button: string; submitted?: boolean; onSubmit: (id: string) => void;
}) {
  return (
    <form className={styles.signIn} onSubmit={event => { event.preventDefault(); onSubmit(form.id); }}>
      <h3>{title}</h3>
      <label><input type="checkbox" required /> Gunakan akun demo {MTM_DEMO_USER.email}</label>
      <button type="submit" className={styles.submit}>{button}</button>
      {submitted && <p role="status">Formulir demo dikirim.</p>}
    </form>
  );
}

export function TrainingPortalLogin({ page, onEnter }: { page: BrowserPageData; onEnter: () => void }) {
  const name = page.appearance?.site_name ?? page.title;
  const copy = { ...browserPageCopy(page), ...page.appearance?.copy };
  return <section className={styles.site} data-layout="portal-login" data-site-theme={page.appearance?.theme ?? 'blue'}
    data-custom-colors={page.appearance?.colors ? '' : undefined} style={pageStyle(page)} aria-label="Masuk ke portal latihan">
    <header className={styles.siteHeader}><div className={styles.width}>
      <span className={styles.siteMark}><ControlIcon name="shield" /></span><strong>{name}</strong>
    </div></header>
    <div className={`${styles.width} ${styles.loginGrid}`}>
      <div className={styles.loginIntro}>
        <h2>{copy.login_title}</h2>
        {copy.login_description && <p>{copy.login_description}</p>}
      </div>
      <form className={styles.loginCard} onSubmit={event => { event.preventDefault(); onEnter(); }}>
        <h3>{copy.account_title}</h3>
        <div className={styles.account}><span className={styles.siteMark}><ControlIcon name="users" /></span>
          <div><strong>{MTM_DEMO_USER.name}</strong><small>{MTM_DEMO_USER.email}</small></div>
        </div>
        <button type="submit" className={styles.submit}>{copy.login_button}</button>
      </form>
    </div>
  </section>;
}

export default function BrowserPage({
  page, find, popup, onLink, onPopup, onPopupLink, onClosePopup, onForm, onButton, onDownload, isDownloaded,
  downloading, submitted,
}: DownloadControls & {
  page: BrowserPageData; find: string; popup: MailLink | null;
  onLink: (link: MailLink) => void; onPopup: (link: MailLink) => void;
  onPopupLink: (link: MailLink) => void; onClosePopup: () => void; onForm: (id: string) => void;
  onButton?: (id: string) => void;
  downloading: (file: ScenarioDownload) => boolean;
  submitted?: boolean;
}) {
  const { appearance } = page;
  const host = parseScenarioUrl(page.url)?.hostname;
  const layout = browserPageLayout(page);
  const sections = appearance?.sections ?? [];
  const html = appearance?.html ? parseBrowserPageHtml(appearance.html) : undefined;
  const copy = { ...browserPageCopy(page), ...appearance?.copy };
  return (
    <article className={styles.site} data-layout={layout} data-site-theme={appearance?.theme ?? 'blue'}
      data-custom-colors={appearance?.colors ? '' : undefined} style={pageStyle(page)}>
      <header className={styles.siteHeader}><div className={styles.width}>
        <span className={styles.siteMark}><ControlIcon name={layout === 'sign-in' ? 'shield' : 'file'} /></span>
        <strong>{appearance?.site_name ?? host ?? 'Situs latihan'}</strong>
      </div></header>
      {page.is_suspicious && <div className={styles.width}><p className={styles.caution}><ControlIcon name="shield" /> Periksa alamat dan sumber halaman ini sebelum melanjutkan.</p></div>}
      <div className={styles.intro}><div className={styles.width}>
        <h2>{highlight(page.title, find)}</h2>
        {page.summary && <p>{highlight(page.summary, find)}</p>}
      </div></div>
      <div className={`${styles.width} ${styles.main}`}>
        {html && 'nodes' in html ? <div className={styles.customContent}>
          {html.nodes.map((node, index) => renderBrowserHtml(node, index, find))}
        </div> : <>
          {page.body && <p className={styles.prose}>{highlight(page.body, find)}</p>}
          {sections.map((section, index) => <section className={styles.section} key={index}>
            <h3>{highlight(section.heading, find)}</h3><p className={styles.prose}>{highlight(section.text, find)}</p>
          </section>)}
        </>}
        {!!page.risk_indicators?.length && <ul className={styles.risks}>{page.risk_indicators.map((indicator, index) => <li key={index}>{indicator}</li>)}</ul>}
        {page.form && <DemoForm key={page.form.id} form={page.form} title={copy.form_title} button={copy.form_button}
          onSubmit={onForm} submitted={submitted} />}
        <ScenarioButtons buttons={page.buttons} onPress={onButton} />
        {!!page.links?.length && <div className={styles.links} aria-label="Tautan situs">{page.links.map((link, index) =>
          <div className={styles.link} key={index}><ScenarioLink {...link} onClick={() => onLink(link)} /></div>)}</div>}
        {page.popup && <button className={styles.secondary} type="button" onClick={() => page.popup && onPopup(page.popup)}>Buka pop-up simulasi</button>}
        {popup && <section className={styles.popup} aria-label="Pop-up simulasi">
          <strong>{popup.label || 'Pop-up simulasi'}</strong>
          <ScenarioLink {...popup} onClick={() => onPopupLink(popup)} />
          <button className={styles.secondary} type="button" onClick={onClosePopup}>Tutup</button>
        </section>}
        {!!page.downloads?.length && <div className={styles.downloads} aria-label="Unduhan halaman">
          {page.downloads.map(file => <DownloadButton key={file.name} file={file} skin="win10" isDownloaded={isDownloaded}
            onDownload={downloading(file) ? undefined : onDownload} />)}
        </div>}
      </div>
    </article>
  );
}
