export const SCENARIO_SCHEMA_VERSIONS = ['1.0', '2.0'] as const;
export const SCENARIO_OS_VERSIONS = ['win11', 'win10'] as const;
export const SCENARIO_MOBILE_PLATFORMS = ['android', 'ios'] as const;
export const SCENARIO_CATEGORIES = [
  'phishing', 'browser', 'download', 'social-engineering', 'incident-response', 'recovery',
] as const;
export const SCENARIO_APPS = ['browser', 'mail', 'chat', 'explorer', 'terminal', 'run'] as const;
export const SCENARIO_LABS = ['email', 'browser', 'explorer', 'cmd', 'chat', 'system'] as const;
export const SCENARIO_EVENTS = [
  'scenario_started', 'app_opened', 'url_visited', 'email_opened', 'email_link_clicked',
  'email_reported', 'chat_replied', 'file_downloaded', 'file_opened', 'terminal_command',
  'browser_link_clicked', 'browser_popup_opened', 'form_submitted', 'email_replied', 'email_deleted',
  'chat_link_clicked', 'chat_flagged', 'chat_reported',
  'warning_ignored', 'warning_back', 'website_reported',
  'file_inspected', 'file_reported', 'chat_opened', 'security_checked', 'security_changed',
  'security_reported', 'scenario_finished',
  'button_clicked', 'risk_reported',
] as const;
export const SCENARIO_OUTCOMES = ['passed', 'failed', 'completed'] as const;
export const SCENARIO_RISK_CATEGORIES = ['phishing', 'malware', 'social-engineering', 'data-exposure'] as const;

export interface ScenarioRisk {
  id: string;
  category: typeof SCENARIO_RISK_CATEGORIES[number];
}

export type OSVersion = typeof SCENARIO_OS_VERSIONS[number];
export type MobilePlatform = typeof SCENARIO_MOBILE_PLATFORMS[number];
export type ScenarioCategory = typeof SCENARIO_CATEGORIES[number];
export type ScenarioLab = typeof SCENARIO_LABS[number];
export type WindowId = typeof SCENARIO_APPS[number];
export type ScenarioSchemaVersion = typeof SCENARIO_SCHEMA_VERSIONS[number];
export type TriggerEventType = typeof SCENARIO_EVENTS[number];
export type ScenarioValue = string | number | boolean;

export interface ScenarioEvent {
  event: TriggerEventType;
  target?: string;
}

export interface ScenarioOutcome {
  status: typeof SCENARIO_OUTCOMES[number];
  title: string;
  message?: string;
}

export interface ScenarioNotification {
  id: string;
  app: string;
  title: string;
  body: string;
  time: string;
}

export const BROWSER_PAGE_THEMES = {
  blue: { label: 'Biru', accent: '#265993' },
  teal: { label: 'Hijau kebiruan', accent: '#246958' },
  slate: { label: 'Abu kebiruan', accent: '#495872' },
  indigo: { label: 'Indigo', accent: '#4d4391' },
} as const;

export const BROWSER_PAGE_LAYOUTS = ['portal', 'article', 'sign-in'] as const;
export const SCENARIO_BUTTON_VARIANTS = ['primary', 'secondary'] as const;

export interface ScenarioButton {
  id: string;
  label: string;
  variant?: typeof SCENARIO_BUTTON_VARIANTS[number];
}

export function isBrowserPageColor(value: unknown): value is string {
  return typeof value === 'string' && value.length === 7 && /^#[\da-f]{6}$/i.test(value);
}

export interface BrowserPageData {
  title: string;
  url: string;
  summary: string;
  body: string;
  is_suspicious?: boolean;
  risk?: ScenarioRisk;
  risk_indicators?: string[];
  downloads?: ScenarioDownload[];
  auto_download?: boolean;
  links?: MailLink[];
  buttons?: ScenarioButton[];
  popup?: MailLink;
  form?: { id: string; kind: 'login' | 'sso' };
  warning?: 'certificate' | 'deceptive' | 'blocked';
  redirect_to?: string;
  favicon_png_base64?: string;
  appearance?: {
    layout?: typeof BROWSER_PAGE_LAYOUTS[number];
    theme?: keyof typeof BROWSER_PAGE_THEMES;
    site_name?: string;
    html?: string;
    require_demo_sign_in?: boolean;
    sections?: { heading: string; text: string }[];
    colors?: { accent?: string; background?: string; surface?: string; text?: string };
    copy?: {
      login_title?: string;
      login_description?: string;
      account_title?: string;
      login_button?: string;
      form_title?: string;
      form_button?: string;
    };
  };
}

export interface MailLink {
  label: string;
  url: string;
}

export interface MailAttachment {
  name: string;
  size: string;
  is_malicious?: boolean;
  download?: Pick<ScenarioDownload, 'kind' | 'modified' | 'content' | 'preview' | 'risk'>;
}

export interface EmailItem {
  id: string;
  from_name: string;
  from_email: string;
  subject: string;
  preview: string;
  body: string;
  time: string;
  unread: boolean;
  links?: MailLink[];
  attachments?: MailAttachment[];
  buttons?: ScenarioButton[];
  is_phishing?: boolean;
  risk?: ScenarioRisk;
}

export interface ChatMessageItem {
  id: string;
  sender: string;
  text: string;
  time: string;
  self: boolean;
  action_link?: string;
  risk?: ScenarioRisk;
  attachments?: ScenarioDownload[];
  buttons?: ScenarioButton[];
}

export interface ChatContactItem {
  id: string;
  name: string;
  role: string;
  initials: string;
  status: 'online' | 'away' | 'offline';
  messages: ChatMessageItem[];
}

export interface ExplorerFileItem {
  name: string;
  kind:
    | 'Folder'
    | 'Word Document'
    | 'PowerPoint'
    | 'Excel Workbook'
    | 'PNG Image'
    | 'PDF Document'
    | 'Text Document'
    | 'Executable';
  size: string;
  modified: string;
  content?: string;
  is_suspicious?: boolean;
  risk?: ScenarioRisk;
  preview?: ScenarioFilePreview;
}

export interface ScenarioFilePreview {
  slides?: { title: string; body: string }[];
  rows?: (string | number)[][];
  sheets?: { name: string; rows: (string | number)[][] }[];
  pages?: ScenarioDocumentBlock[][];
  entries?: { name: string; size?: string }[];
  png_base64?: string;
  jpeg_base64?: string;
  alt?: string;
}

export type ScenarioDocumentBlock =
  | { type: 'heading' | 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; rows: (string | number)[][] };

export type ScenarioDownload = Omit<ExplorerFileItem, 'kind'> & {
  kind: Exclude<ExplorerFileItem['kind'], 'Folder'>;
};

export interface ScenarioAppsData {
  security?: {
    settings: { id: string; label: string; description: string; enabled: boolean }[];
    activities: { id: string; title: string; detail: string }[];
  };
  browser: {
    live_urls?: string[];
    default_url: string;
    bookmarks: Array<{ title: string; url: string }>;
    pages: Record<string, BrowserPageData>;
  };
  mail: {
    emails: EmailItem[];
  };
  chat: {
    contacts: ChatContactItem[];
  };
  explorer: {
    show_hidden?: boolean;
    folders: Record<string, ExplorerFileItem[]>;
  };
  terminal: {
    initial_cwd: string;
    banner: string;
    custom_commands: Record<string, string[]>;
  };
}

export type ScenarioCondition =
  | ({ type: 'event_seen'; min_count?: number } & ScenarioEvent)
  | { type: 'flag'; key: string; equals: ScenarioValue }
  | { type: 'score_at_least' | 'score_at_most'; points: number };

export type ScenarioEffect =
  | { type: 'show_notification'; app: string; title: string; body: string; presentation?: 'incident' }
  | { type: 'open_app'; app: WindowId; url?: string }
  | ({ type: 'add_chat_message'; contact_id: string; message_id?: string } & Pick<ChatMessageItem, 'sender' | 'text' | 'action_link' | 'attachments' | 'buttons' | 'risk'>)
  | { type: 'add_email'; email: EmailItem };

export type TriggerAction = ScenarioEffect
  | { type: 'show_feedback'; kind: 'success' | 'incident'; title: string; message?: string }
  | { type: 'award_rule'; rule_id: string }
  | { type: 'set_flag'; key: string; value: ScenarioValue }
  | ({ type: 'finish' } & ScenarioOutcome);

export interface ScenarioTrigger {
  id: string;
  event: TriggerEventType;
  target?: string;
  once?: boolean;
  when?: ScenarioCondition[];
  actions: TriggerAction[];
}

export interface ScoringRule {
  id: string;
  label: string;
  description: string;
  points: number;
  type: 'positive' | 'penalty';
  event?: TriggerEventType;
  target?: string;
  when?: ScenarioCondition[];
  max_awards?: number;
  feedback_message?: string;
}

interface PointsEvaluation {
  maximum: number;
  threshold: number;
  rules: ScoringRule[];
}

export interface RequiredScenarioStep extends ScenarioEvent {
  id: string;
  label: string;
}

export type ScenarioConfig = ScenarioDefinition & (
  | { evaluation: ({ mode: 'scoring' } & PointsEvaluation) | ({ mode: 'non_scoring'; required_steps: RequiredScenarioStep[] } & Partial<PointsEvaluation>); scoring_rules?: never }
  | { evaluation?: never; scoring_rules: { max_score: number; passing_score: number; rules: ScoringRule[] } }
);

export function getPointsEvaluation(config: ScenarioConfig): PointsEvaluation | null {
  if (config.evaluation) return config.evaluation.mode === 'scoring' ? config.evaluation : null;
  const { max_score, passing_score, rules } = config.scoring_rules;
  return { maximum: max_score, threshold: passing_score, rules };
}

export function tracksScenarioActions(config: ScenarioConfig) {
  return Boolean(config.metadata.lab || config.evaluation);
}

export interface MobilePlatformProfile {
  enabled_apps: WindowId[];
  home_apps: WindowId[];
  start_app?: WindowId;
}

interface ScenarioDefinition {
  $schema?: string;
  schema_version?: ScenarioSchemaVersion;
  scenario_id: string;
  os_version: OSVersion;
  platforms?: Partial<Record<MobilePlatform, MobilePlatformProfile>>;
  metadata: {
    lab?: ScenarioLab;
    instructions?: string[];
    expected_behavior?: string[];
    risk_explanation?: string;
    recommendations?: string[];
    title: string;
    description: string;
    category: ScenarioCategory;
    difficulty: 'easy' | 'medium' | 'hard';
    estimated_duration_minutes: number;
    objectives: string[];
    version: string;
  };
  initial_desktop: {
    enabled_apps?: WindowId[];
    open_windows: WindowId[];
    focused_window?: WindowId;
    desktop_icons: WindowId[];
    notifications: ScenarioNotification[];
  };
  apps_data: ScenarioAppsData;
  triggers: ScenarioTrigger[];
}

export interface ScenarioSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  lab?: ScenarioLab;
  estimatedDurationMinutes?: number;
  objectives?: string[];
  instructions?: string[];
}

