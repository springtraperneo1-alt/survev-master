/// <reference types="node" />
/**
 * Server-side loader for building-editor side-car overrides.
 *
 * The building editor in {@link import("../../../client/building-editor")}
 * persists authored defs as JSON files under
 * {@link OVERRIDES_DIR} (one file per `type`). At server startup we
 * scan that directory and overwrite the matching entries in
 * {@link MapObjectDefs} so spawned maps reflect the user's edits.
 *
 * IMPORTANT: `shared/net/net.ts` snapshots `Object.keys(MapObjectDefs)`
 * into a fixed wire-protocol type map the moment it's first imported,
 * so overrides MUST be applied before anything imports net.ts (directly
 * or transitively via Game/GameMap/etc). To guarantee that ordering no
 * matter where callers place their explicit `applyMapObjectOverrides()`
 * call, this module also runs it once as an import-time side effect at
 * the bottom of this file — so simply importing this module first (as
 * gameProcess.ts / gameServer.ts already do) is enough.
 *
 * NOTE: this module uses Node `fs` synchronously and must only ever
 * be imported from server code paths. Do NOT import it from anything
 * that runs in the browser.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MapObjectDefs } from "../mapObjectDefs";
import type { MapObjectDef } from "../mapObjectsTyping";

const OVERRIDES_DIR = join(
    fileURLToPath(new URL(".", import.meta.url)),
    "overrides",
);

let APPLIED = false;
let LAST_COUNT = 0;

/**
 * Read every `*.json` in {@link OVERRIDES_DIR} and replace the
 * corresponding entry in {@link MapObjectDefs}. Idempotent: subsequent
 * calls are no-ops unless {@link force} is set.
 *
 * Quietly no-ops if the overrides directory doesn't exist (e.g. fresh
 * checkout, no edits authored yet). Logs and skips individual files
 * that fail to parse so one bad override doesn't crash the server.
 */
export function applyMapObjectOverrides(force = false): number {
    if (APPLIED && !force) return LAST_COUNT;
    APPLIED = true;
    LAST_COUNT = 0;

    let entries: string[];
    try {
        if (!statSync(OVERRIDES_DIR).isDirectory()) return 0;
        // Sorted: readdirSync's order isn't guaranteed across platforms,
        // and a new (not-previously-existing) type key's insertion order
        // into MapObjectDefs determines its wire-protocol id (see net.ts).
        // The production client bundles overrides via a separate,
        // independently-sorted static import (client/src/editorOverrides.ts).
        // The in-tab sim does the same for its own copy
        // (client/src/localHost/bakedMapObjectOverrides.ts). All three MUST
        // apply overrides in the same deterministic order or ids desync.
        entries = readdirSync(OVERRIDES_DIR).sort();
    } catch {
        // ENOENT — no overrides directory, nothing to do.
        return 0;
    }

    const defs = MapObjectDefs as Record<string, MapObjectDef>;
    for (const name of entries) {
        if (!name.endsWith(".json")) continue;
        const type = name.slice(0, -5);
        if (!/^[A-Za-z0-9_]+$/.test(type)) continue;
        const full = join(OVERRIDES_DIR, name);
        try {
            const raw = readFileSync(full, "utf8");
            const def = JSON.parse(raw) as MapObjectDef;
            defs[type] = def;
            LAST_COUNT++;
        } catch (err) {
            // eslint-disable-next-line no-console
            console.warn(
                `[mapObjectOverrides] skipping ${name}:`,
                (err as Error).message,
            );
        }
    }
    return LAST_COUNT;
}

// Import-time side effect — see the IMPORTANT note above. Subsequent
// explicit calls (gameProcess.ts / gameServer.ts) are no-ops via the
// APPLIED guard.
applyMapObjectOverrides();
