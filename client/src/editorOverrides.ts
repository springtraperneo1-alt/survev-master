import { MapObjectDefs } from "../../shared/defs/mapObjectDefs";
import type { MapObjectDef } from "../../shared/defs/mapObjectsTyping";

/**
 * Dev-only client-side loader for building-editor side-car overrides.
 *
 * The dev Vite plugin {@link import("../vite-plugins/editorOverridesPlugin")}
 * exposes the side-car JSON under `/api/editor_overrides`. We fetch
 * once at boot and overwrite the matching entries in
 * {@link MapObjectDefs}, so the regular game client renders the same
 * geometry the server is now spawning (the server applies the same
 * overrides via `shared/defs/mapObjects/overridesLoader.ts`).
 *
 * In production builds the endpoint doesn't exist, the fetch fails,
 * and this is a no-op.
 */
export async function loadMapObjectOverrides(): Promise<number> {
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

