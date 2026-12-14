import { SCENARIO_EVENTS } from "../../../shared/scenario";

export const activityEventTypes = [
    ...SCENARIO_EVENTS,
    "suspicious_link_clicked",
    "attachment_downloaded",
    "phishing_reported",
    "browser_opened", "browser_closed", "tab_created", "tab_closed", "url_entered",
    "navigation_back", "navigation_forward", "page_reloaded", "page_blocked",
    "loading_stopped", "warning_displayed",
    "login_form_viewed", "suspicious_url_opened", "download_started", "download_cancelled", "download_completed",
] as const;

export type ActivityEventType =
    (typeof activityEventTypes)[number];

export interface ActivityEvent {
    id: string;
    sessionId: string;
    scenarioId: string;
    eventType: ActivityEventType;
    timestamp: string;
    metadata?: Record<string, string | number | boolean | null>;
}
