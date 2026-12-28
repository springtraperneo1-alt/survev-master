import { MapObjectDefs } from "../../shared/defs/mapObjectDefs";
import type { MapObjectDef } from "../../shared/defs/mapObjectsTyping";

/**
 * Client-side loader for building-editor side-car overrides.
 *
 * The building editor persists authored defs as JSON files under
 * `shared/defs/mapObjects/overrides/<type>.json`. The server applies
 * these at runtime via `shared/defs/mapObjects/overridesLoader.ts`.
 *
 * The game client must apply the EXACT same set, in the EXACT same
 * order, or a type key that's new (not already in the base
 * MapObjectDefs, e.g. an editor-created custom wall) gets assigned a
 * different wire-protocol id on each side (see net.ts) — the client
 * then throws "Invalid id given to idToType" the moment the server
 * sends one. So this can't be a dev-only fetch: it's baked into the
 * bundle at build time via Vite's `import.meta.glob`, which works
 * identically in dev AND production (unlike the `/api/editor_overrides`
 * endpoint below, which only exists on the dev server).
 */
const BAKED_OVERRIDES = import.meta.glob<{ default: MapObjectDef }>(
    "../../shared/defs/mapObjects/overrides/*.json",
    { eager: true },
);

function applyBakedOverrides(): number {
    const defs = MapObjectDefs as Record<string, MapObjectDef>;
    let n = 0;
    // Sorted to match overridesLoader.ts's server-side `readdirSync().sort()` —
    // insertion order must match exactly for new type keys' ids to agree.
    for (const path of Object.keys(BAKED_OVERRIDES).sort()) {
        const type = path.match(/([^/]+)\.json$/)?.[1];
        if (!type) continue;
        defs[type] = BAKED_OVERRIDES[path].default;
        n++;
    }
    return n;
}

applyBakedOverrides();

/**
 * Dev-only: re-fetches the live sidecar folder so in-editor saves are
 * reflected without a full page reload. In production the endpoint
 * doesn't exist, the fetch fails, and this is a no-op — the baked-in
 * overrides applied above at module load already cover production.
 */
export async function loadMapObjectOverrides(): Promise<number> {
    // No endpoint exists outside the dev server, so skip the request there
    // instead of logging a 404 in every player's console.
    if (!import.meta.env.DEV) return 0;
    try {
        const res = await fetch("/api/editor_overrides", { method: "GET" });
        if (!res.ok) return 0;
        const json = (await res.json()) as {
            overrides?: Record<string, MapObjectDef>;
        };
        const map = json.overrides ?? {};
        let n = 0;
        const defs = MapObjectDefs as Record<string, MapObjectDef>;
        for (const [type, def] of Object.entries(map)) {
            defs[type] = def;
            n++;
        }
        return n;
    } catch {
        return 0;
    }
}
