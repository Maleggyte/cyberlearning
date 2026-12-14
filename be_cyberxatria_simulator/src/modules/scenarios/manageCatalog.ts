import { timingSafeEqual } from "node:crypto";
import { catalogKey, catalogMaxBytes, updateCatalogCache } from "./r2Catalog";
import { isBuiltInScenario, validateCustomScenario } from "./scenario.service";

const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Cache-Control": "no-store",
};
const encode = new TextEncoder();

function authorized(request: Request, token: string) {
    const supplied = encode.encode(request.headers.get("Authorization") ?? "");
    const expected = encode.encode("Bearer " + token);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function readPayload(request: Request) {
    if (!request.body) throw new Error("Payload kosong.");
    const reader = request.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
    let size = 0;
    let text = "";
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > catalogMaxBytes + 4096) {
            void reader.cancel();
            throw new Error("Payload katalog melebihi batas ukuran.");
        }
        text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as { entries?: unknown; revision?: unknown } | null;
}

export async function manageCatalog(request: Request, env: { SCENARIO_BUCKET?: R2Bucket; SCENARIO_ADMIN_TOKEN?: string }) {
    const reply = (data: unknown, status = 200) => Response.json(data, { status, headers });
    const fail = (message: string, status: number) => reply({ success: false, errors: [message] }, status);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const { SCENARIO_BUCKET: bucket, SCENARIO_ADMIN_TOKEN: token } = env;
    if (!bucket || !token) return fail("Katalog R2 memerlukan binding bucket dan token admin.", 503);
    if (!authorized(request, token)) return fail("Token admin tidak valid.", 401);
    try {
        if (request.method === "GET") {
            const object = await bucket.get(catalogKey);
            if (object && object.size > catalogMaxBytes) {
                await object.body.cancel();
                return fail("Katalog R2 melebihi 2 MiB.", 413);
            }
            const entries: unknown = object ? await object.json() : [];
            if (!Array.isArray(entries) || entries.length > 100 || entries.some(entry => !validateCustomScenario(entry).valid)) {
                return fail("Katalog R2 berisi konfigurasi yang tidak valid.", 422);
            }
            return reply({ success: true, data: { key: catalogKey, bucket: "SCENARIO_BUCKET", entries, size: object?.size ?? 0, revision: object?.etag ?? null } });
        }
        if (request.method !== "PUT") return fail("Metode tidak didukung.", 405);
        let payload;
        try {
            payload = await readPayload(request);
        } catch {
            return fail("Kirim JSON yang valid dengan ukuran katalog maksimal 2 MiB.", 400);
        }
        if (!payload || !Array.isArray(payload.entries) || payload.entries.length > 100 ||
            (payload.revision !== null && typeof payload.revision !== "string")) {
            return fail("Katalog membutuhkan revisi dan maksimal 100 skenario.", 400);
        }
        const ids = new Set<string>();
        for (const [index, entry] of payload.entries.entries()) {
            const validation = validateCustomScenario(entry);
            if (!validation.valid) return reply({ success: false, errors: validation.errors.map(error => `Skenario ${index + 1}: ${error}`) }, 400);
            const id = validation.config.scenario_id;
            if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id) || isBuiltInScenario(id)) {
                return fail(`ID "${id}" harus berupa slug unik dan berbeda dari ID bawaan.`, 409);
            }
            ids.add(id);
        }
        const serialized = JSON.stringify(payload.entries);
        if (encode.encode(serialized).byteLength > catalogMaxBytes) return fail("Katalog melebihi 2 MiB.", 413);
        const saved = await bucket.put(catalogKey, serialized, {
            onlyIf: payload.revision === null ? { etagDoesNotMatch: "*" } : { etagMatches: payload.revision },
            httpMetadata: { contentType: "application/json" },
        });
        if (!saved) return fail("Katalog berubah. Muat ulang sebelum menyimpan.", 409);
        updateCatalogCache(payload.entries);
        return reply({ success: true, data: { key: catalogKey, bucket: "SCENARIO_BUCKET", entries: payload.entries, size: saved.size, revision: saved.etag } });
    } catch {
        return fail("Operasi katalog R2 gagal.", 502);
    }
}
