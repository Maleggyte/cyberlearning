
import { httpServerHandler } from "cloudflare:node";
import app from "./app";
import { refreshR2Catalog } from "./modules/scenarios/r2Catalog";
import { manageCatalog } from "./modules/scenarios/manageCatalog";

app.listen(3000);

const server = httpServerHandler({ port: 3000 });

export default {
    async fetch(request, env, ctx) {
        const path = new URL(request.url).pathname;
        if (path === "/api/scenarios/admin/catalog") return manageCatalog(request, env);
        if (env.SCENARIO_BUCKET && (path === "/api/scenarios" || /^\/api\/scenarios\/[^/]+\/(config|start)\/?$/.test(path))) {
            await refreshR2Catalog(env.SCENARIO_BUCKET);
        }
        return server.fetch!(request, env, ctx);
    },
} satisfies ExportedHandler<{ SCENARIO_BUCKET?: R2Bucket; SCENARIO_ADMIN_TOKEN?: string }>;
