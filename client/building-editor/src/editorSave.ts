import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type { MapObjectDef } from "../../../shared/defs/mapObjectsTyping";
import type { EditorState } from "./editorState";

/**
 * Phase-8 save module.
 *
 * Side-car JSON overrides + clipboard / download fallback.
 *
 * The dev-only vite plugin {@link import("../../vite-plugins/editorOverridesPlugin")}
 * exposes a tiny CRUD API at `/api/editor_overrides`. This module
 * talks to it on the client side. When the API isn't reachable
 * (e.g. running a built bundle) save methods reject and the UI
 * falls back to clipboard + download.
 */

const API = "/api/editor_overrides";

/** Loaded override defs keyed by type. Set after {@link loadOverrides}. */
let LAST_LOADED: Record<string, MapObjectDef> = {};

/**
 * Fetch all side-car overrides from the dev server and merge them
 * into the canonical {@link MapObjectDefs} map. Called once at
 * editor startup BEFORE {@link import("./editorDisplay").EditorDisplay.init}
 * so the spawn pipeline picks the overridden defs from the very
 * first respawn.
 *
 * Quietly no-ops on fetch errors so a missing dev plugin (built
 * bundle, network blip) doesn't prevent the editor from booting.
 * Returns the count merged so the UI can surface it.
 */
export async function loadOverrides(): Promise<number> {
    try {
        const res = await fetch(API, { method: "GET" });
        if (!res.ok) return 0;
        const json = (await res.json()) as {
            overrides?: Record<string, MapObjectDef>;
        };
        const map = json.overrides ?? {};
        LAST_LOADED = map;
        let n = 0;
        for (const [type, def] of Object.entries(map)) {
            // Replace whole-def. The override-on-disk represents the
            // user's last authored intent for that type, so partial
            // merging would silently undo deletions (e.g. removing a
            // wall would just snap back from the canonical def).
            (MapObjectDefs as Record<string, MapObjectDef>)[type] = def;
            n++;
        }
        return n;
    } catch {
        return 0;
    }
}

/** Returns the overrides loaded in the last {@link loadOverrides} call. */
export function getLoadedOverrides(): Record<string, MapObjectDef> {
    return LAST_LOADED;
}

/**
 * Persist a single def to disk via the dev API. Throws on network
 * failure / non-2xx so the caller can fall back to download.
 * After successful save, merges the def back into MapObjectDefs
 * so the client reflects the changes immediately.
 */
export async function saveOverride(
    type: string,
    def: MapObjectDef,
): Promise<void> {
    const res = await fetch(`${API}/${encodeURIComponent(type)}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(def, null, 2),
    });
    if (!res.ok) {
        throw new Error(`save failed: ${res.status} ${res.statusText}`);
    }
    // Immediately merge the saved def back into MapObjectDefs so the
    // client's spawning pipeline sees the updated version without
    // requiring a reload. This ensures respawn() reflects the user's
    // edits right away.
    (MapObjectDefs as Record<string, MapObjectDef>)[type] = def;
}

/** Remove a side-car override file. */
export async function deleteOverride(type: string): Promise<void> {
    const res = await fetch(`${API}/${encodeURIComponent(type)}`, {
        method: "DELETE",
    });
    if (!res.ok) {
        throw new Error(`delete failed: ${res.status} ${res.statusText}`);
    }
}

/**
 * Save every dirty def in the editor state. "Dirty" = present in
 * {@link EditorState.defs} AND structurally different from the
 * canonical {@link MapObjectDefs} entry. We compare via JSON.stringify
 * because the state holds plain mergeDeep clones.
 *
 * Returns the list of types saved (empty when nothing was dirty).
 * After successful saves, the state defs are re-cloned from MapObjectDefs
 * so the respawn pipeline picks up the saved changes while maintaining
 * the clone-isolation for the dirty-checking logic.
 */
export async function saveAllDirty(state: EditorState): Promise<string[]> {
    const dirty = collectDirty(state);
    for (const t of dirty) {
        await saveOverride(t, state.defs[t]);
        // After each successful save, delete the old state.defs entry and
        // re-claim it. This causes claim() to re-clone from the now-updated
        // MapObjectDefs, ensuring:
        // 1. The respawn pipeline sees the saved changes
        // 2. Future edits are cloned and don't leak back into MapObjectDefs
        delete (state as any).defs[t];
        state.claim(t);
    }
    // Notify listeners so the respawn pipeline rebuilds the visualization
    // with the newly saved defs. This is critical: without this, the defs
    // are updated in memory but the editor's 3D scene never refreshes.
    if (dirty.length > 0) {
        state.notify();
    }
    return dirty;
}

/** Names of the dirty defs in the doc. */
export function collectDirty(state: EditorState): string[] {
    const out: string[] = [];
    for (const type of Object.keys(state.defs)) {
        const cur = state.defs[type];
        const orig = MapObjectDefs[type];
        // Treat anything not in MapObjectDefs as dirty (synthetic
        // basements / wrapper structures from Phase 5 land here).
        if (!orig) {
            out.push(type);
            continue;
        }
        // Synthetic defs the editor injected at runtime (e.g. the
        // single-item loot spawners produced by Loot â†’ Specific item).
        // They live in MapObjectDefs from the first placement on, so
        // the JSON.stringify compare below would falsely call them
        // clean. The marker survives the override JSON round-trip but
        // is harmless to the server (extra fields are ignored).
        if ((cur as { __editorSynth?: boolean }).__editorSynth) {
            out.push(type);
            continue;
        }
        if (JSON.stringify(orig) !== JSON.stringify(cur)) out.push(type);
    }
    return out;
}

/**
 * Build a TypeScript object literal for a def, suitable for pasting
 * into `shared/defs/mapObjectDefs.ts`. JSON is a near-perfect
 * superset for these defs (no functions, no dates), but we strip
 * the leading object braces' quoted keys so the result reads as
 * idiomatic TS â€” `{ type: "obstacle", ... }` rather than
 * `{ "type": "obstacle", ... }`.
 */
export function exportLiteral(type: string, def: MapObjectDef): string {
    const json = JSON.stringify(def, null, 4);
    // Unquote keys that are valid JS identifiers. We deliberately
    // avoid touching values; string literals stay quoted.
    const tsBody = json.replace(
        /"([A-Za-z_$][A-Za-z0-9_$]*)":/g,
        "$1:",
    );
    return `// ${type}\nexport const ${safeIdent(type)} = ${tsBody};\n`;
}

/**
 * Triggers a browser download of a single def as `<type>.json`.
 * Useful when the dev API isn't available (e.g. running the editor
 * via a static-built preview).
 */
export function downloadJson(type: string, def: MapObjectDef): void {
    const blob = new Blob([JSON.stringify(def, null, 2)], {
        type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${type}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

/**
 * Best-effort clipboard write that prefers the modern API and
 * falls back to a hidden textarea when called from a non-secure
 * context (some editor setups serve over plain http).
 */
export async function copyToClipboard(text: string): Promise<boolean> {
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        /* fall through */
    }
    try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
    } catch {
        return false;
    }
}

function safeIdent(t: string): string {
    return t.replace(/[^A-Za-z0-9_$]/g, "_");
}
