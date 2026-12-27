import { promises as fs } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";

/**
 * Phase-8 dev-only middleware that exposes the editor's side-car
 * override folder via HTTP so the in-browser building editor can
 * persist its edits without needing the Filesystem Access API.
 *
 * Layout on disk:
 *   shared/defs/mapObjects/overrides/<type>.json
 *
 * Routes (all under /api/editor_overrides):
 *   GET  /api/editor_overrides          â†’ { overrides: { [type]: def } }
 *   PUT  /api/editor_overrides/<type>   â† raw JSON body (the def)
 *   DELETE /api/editor_overrides/<type> â†’ removes the file
 *
 * The folder is created lazily on the first PUT. Type names must
 * match `[A-Za-z0-9_]+` (matches the in-game convention) â€” we reject
 * everything else to avoid path traversal.
 */
export function editorOverridesPlugin(): Plugin {
    const dir = resolve(
        import.meta.dirname,
        "..",
        "..",
        "shared",
        "defs",
        "mapObjects",
        "overrides",
    );
    const TYPE_RX = /^[A-Za-z0-9_]+$/;

    const ensureDir = async () => {
        await fs.mkdir(dir, { recursive: true });
    };

    return {
        name: "editor-overrides",
        apply: "serve",
        configureServer(server) {
            server.middlewares.use(async (req, res, next) => {
                const url = req.url ?? "";
                if (!url.startsWith("/api/editor_overrides")) return next();

                try {
                    if (req.method === "GET" && url === "/api/editor_overrides") {
                        await ensureDir();
                        const files = await fs.readdir(dir).catch(() => []);
                        const overrides: Record<string, unknown> = {};
                        for (const f of files) {
                            if (!f.endsWith(".json")) continue;
                            const type = f.slice(0, -5);
                            if (!TYPE_RX.test(type)) continue;
                            try {
                                const body = await fs.readFile(
                                    resolve(dir, f),
                                    "utf8",
                                );
                                overrides[type] = JSON.parse(body);
                            } catch {
                                /* skip malformed */
                            }
                        }
                        res.setHeader("content-type", "application/json");
                        res.end(JSON.stringify({ overrides }));
                        return;
                    }

                    const m = url.match(
                        /^\/api\/editor_overrides\/([^/?#]+)$/,
                    );
                    if (m) {
                        const type = m[1];
                        if (!TYPE_RX.test(type)) {
                            res.statusCode = 400;
                            res.end("invalid type");
                            return;
                        }
                        const file = resolve(dir, `${type}.json`);

                        if (req.method === "PUT" || req.method === "POST") {
                            await ensureDir();
                            const chunks: Buffer[] = [];
                            for await (const c of req) chunks.push(c as Buffer);
                            const raw = Buffer.concat(chunks).toString("utf8");
                            // Validate JSON before writing to avoid leaving
                            // a half-written / corrupt file on disk.
                            try {
                                JSON.parse(raw);
                            } catch {
                                res.statusCode = 400;
                                res.end("invalid json");
                                return;
                            }
                            await fs.writeFile(file, raw, "utf8");
                            res.setHeader("content-type", "application/json");
                            res.end(JSON.stringify({ ok: true, type }));
                            return;
                        }
                        if (req.method === "DELETE") {
                            await fs.rm(file, { force: true });
                            res.setHeader("content-type", "application/json");
                            res.end(JSON.stringify({ ok: true, type }));
                            return;
                        }
                    }

                    res.statusCode = 404;
                    res.end("not found");
                } catch (err) {
                    res.statusCode = 500;
                    res.end(String((err as Error)?.message ?? err));
                }
            });
        },
    };
}
