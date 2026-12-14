import type { Request, Response } from "express";
import { indexScenarioPages, parseScenarioUrl, resolveScenarioPage } from "../../shared/scenarioUrl";
import { authorizeSession, getSessionBrowserConfig } from "../modules/scenarios/session.service";
import { recordActivity } from "../modules/scenarios/activity.service";

export function navigateBrowser(req: Request<{ sessionId: string }>, res: Response): void {
    res.set("Cache-Control", "no-store");
    const access = authorizeSession(req.params.sessionId, req.get("Authorization"));
    if (access.status !== 200) {
        res.status(access.status).json({ success: false, message: "Session access denied" });
        return;
    }
    const { url, scenarioId, kind = "page", fileName, tabId } = req.body ?? {};
    if (typeof scenarioId !== "string" || typeof url !== "string" || url.length > 2048 ||
        !["page", "live-visit", "download"].includes(kind)) {
        res.status(400).json({ success: false, message: "Invalid navigation request" });
        return;
    }
    if (scenarioId !== access.session.scenarioId) {
        res.status(403).json({ success: false, message: "Scenario does not belong to session" });
        return;
    }
    const address = parseScenarioUrl(url);
    if (!address) {
        res.status(400).json({ success: false, message: "Invalid HTTP(S) address" });
        return;
    }
    const browser = getSessionBrowserConfig(access.session)?.apps_data.browser;
    if (kind === "live-visit") {
        if (!browser?.live_urls?.some(target => parseScenarioUrl(target)?.href === address.href)) {
            res.status(404).json({ success: false, message: "URL unavailable in this scenario" });
            return;
        }
        recordActivity(access.session.id, "url_visited", {
            application: "browser", url: address.origin,
            ...(Number.isSafeInteger(tabId) && tabId > 0 ? { tabId } : {}),
        });
        res.json({ success: true });
        return;
    }

    const pages = indexScenarioPages(browser?.pages);
    const result = resolveScenarioPage(pages, address.href);
    if (kind === "download") {
        const file = typeof fileName === "string" && result?.page.downloads?.find(item => item.name === fileName);
        if (!file || result?.page.warning === "blocked") {
            res.status(404).json({ success: false, message: "Download unavailable in this scenario" });
            return;
        }
        res.json({ success: true, data: file });
        return;
    }
    if (result) {
        res.json({ success: true, data: result });
        return;
    }
    res.status(404).json({ success: false, message: "URL unavailable in this scenario" });
}
