import { replaceRemoteScenarios } from "./scenario.service";

export const catalogKey = "scenarios/catalog.json";
export const catalogMaxBytes = 2 * 1024 * 1024;
let nextRefresh = 0;

export function updateCatalogCache(entries: unknown[]) {
    replaceRemoteScenarios(entries);
    nextRefresh = Date.now() + 60_000;
}

export async function refreshR2Catalog(bucket: Pick<R2Bucket, 'get'>) {
    if (Date.now() < nextRefresh) return;
    try {
        const object = await bucket.get(catalogKey);
        if (!object) replaceRemoteScenarios([]);
        else {
            if (object.size > catalogMaxBytes) {
                await object.body.cancel();
                throw new Error("Scenario catalog exceeds 2 MiB");
            }
            const entries: unknown = await object.json();
            if (!Array.isArray(entries) || entries.length > 100) throw new Error("Invalid scenario catalog");
            replaceRemoteScenarios(entries);
        }
        nextRefresh = Date.now() + 60_000;
    } catch (error) {
        nextRefresh = Date.now() + 10_000;
        console.warn("Could not refresh the scenario catalog", error instanceof Error ? error.name : "UnknownError");
    }
}
