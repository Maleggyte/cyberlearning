import type {
    ActivityEvent,
    ActivityEventType,
} from "./activity.types";

import { getSessionById } from "./session.service";

// Temporary storage for local development
const activities = new Map<string, ActivityEvent[]>();

export const recordActivity = (
    sessionId: string,
    eventType: ActivityEventType,
    metadata?: Record<string, string | number | boolean | null>,
    eventId?: string,
): ActivityEvent | undefined => {
    const session = getSessionById(sessionId);

    if (!session || session.status !== "in-progress") {
        return undefined;
    }

    const sessionActivities = activities.get(sessionId) ?? [];
    const existing = eventId && sessionActivities.find(event => event.id === eventId);
    if (existing) return existing;
    const event: ActivityEvent = {
        id: eventId ?? crypto.randomUUID(),
        sessionId,
        scenarioId: session.scenarioId,
        eventType,
        timestamp: new Date().toISOString(),
        metadata,
    };

    sessionActivities.push(event);
    activities.set(sessionId, sessionActivities);

    return event;
};

export const getSessionActivities = (
    sessionId: string
): ActivityEvent[] | undefined => {
    const session = getSessionById(sessionId);

    if (!session) {
        return undefined;
    }

    return activities.get(sessionId) ?? [];
};
