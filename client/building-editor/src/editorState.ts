import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type { MapObjectDef } from "../../../shared/defs/mapObjectsTyping";
import { type Vec2, v2 } from "../../../shared/utils/v2";

export type EditDocKind = "building" | "structure" | "obstacle" | "decal" | "other";

/**
 * Deep clone a def. We deliberately do NOT use {@link util.mergeDeep}
 * here because it copies arrays by reference â€” every editor mutation
 * (push to `mapObjects`, `floor.surfaces`, stairs, layers, ...) would
 * silently mutate the canonical {@link MapObjectDefs} entry AND make
 * the doc look clean to {@link EditorState.isDirty}.
 *
 * `structuredClone` handles arrays + nested objects natively in every
 * supported browser; defs are plain data (no functions, no class
 * instances) so it round-trips cleanly. Falls back to JSON-roundtrip
 * for the test/Node environment where {@link structuredClone} may
 * not be available.
 */
function cloneDef<T>(src: T): T {
    if (typeof structuredClone === "function") {
        return structuredClone(src);
    }
    return JSON.parse(JSON.stringify(src)) as T;
}

/**
 * Editor-side bookkeeping for one spawned child.
 *
 * Whenever {@link import("./editorDisplay").EditorDisplay.addBuilding}
 * iterates `def.mapObjects[i]`, the resulting client object's `__id`
 * is registered here so selection / inspector / drag / delete tools
 * can map back to the canonical `def.mapObjects[index]` slot they
 * need to mutate.
 *
 * `parentPos` / `parentOri` are the world transform of the
 * *parent building* the entry lives under; they're needed to convert
 * a world-space drag delta into the building-local coords stored in
 * `mapObjects[i].pos`.
 */
export interface SpawnRef {
    parentBuildingType: string;
    parentPos: Vec2;
    parentOri: number;
    mapObjectIndex: number;
    /** Kind of the spawned child for fast filtering in the selection tool. */
    kind: "obstacle" | "building" | "structure" | "decal" | "other";
}

/**
 * Phase-0 editor edit doc.
 *
 * Owns a deep-cloned, mutable copy of the def for the building/structure
 * the user is currently editing, plus lazily-cloned copies of any child
 * defs they touch (e.g. the per-layer building defs of a structure).
 *
 * All editor render code must look up defs through {@link getDef} instead
 * of indexing {@link MapObjectDefs} directly so that future phases (walls,
 * obstacles, floor/ceiling tools, save) edit one canonical doc and trigger
 * a single respawn pipeline.
 */
export class EditorState {
    /** Type name of the def being edited (e.g. `house_red_01`). */
    rootType = "";
    rootKind: EditDocKind = "other";

    /**
     * Override defs keyed by type name. Anything not present here falls
     * back to {@link MapObjectDefs} via {@link getDef}.
     */
    defs: Record<string, MapObjectDef> = {};

    /**
     * Bumped whenever the doc is mutated. Listeners (the respawn pipeline,
     * future inspector panels) compare against the last value they rendered
     * to decide whether to refresh.
     */
    revision = 0;

    /**
     * Map from spawned client-object `__id` to the canonical mapObjects
     * slot that produced it. Cleared on every respawn (see
     * {@link import("./editorDisplay").EditorDisplay.respawn}); rebuilt
     * incrementally as `addBuilding` walks `def.mapObjects`.
     */
    spawnMap = new Map<number, SpawnRef>();

    private listeners: Array<() => void> = [];

    /** Subscribe to edit-doc changes. Returns an unsubscribe fn. */
    onChange(cb: () => void): () => void {
        this.listeners.push(cb);
        return () => {
            const i = this.listeners.indexOf(cb);
            if (i >= 0) this.listeners.splice(i, 1);
        };
    }

    /** Notify listeners that the doc has changed. */
    notify(): void {
        this.revision++;
        for (const l of this.listeners) l();
    }

    /**
     * Returns the editor's working copy of `type` if present, otherwise
     * the canonical def from {@link MapObjectDefs}. Never returns the
     * original by reference once the type has been claimed via
     * {@link claim}, so it's always safe for callers to read.
     */
    getDef(type: string): MapObjectDef | undefined {
        return this.defs[type] ?? MapObjectDefs[type];
    }

    /**
     * Ensure `type` has an editable copy in the doc and return it.
     * Future phases call this before mutating fields (walls, mapObjects,
     * floor.surfaces, ceiling.zoomRegions, ...).
     */
    claim<T extends MapObjectDef = MapObjectDef>(type: string): T | undefined {
        if (!this.defs[type]) {
            const src = MapObjectDefs[type];
            if (!src) return undefined;
            // Full deep clone (arrays included) so edits never leak
            // back into MapObjectDefs and the dirty check stays honest.
            this.defs[type] = cloneDef(src);
        }
        return this.defs[type] as T;
    }

    /**
     * Discard all overrides and re-seed the doc from MapObjectDefs for
     * the given root type. Called when the user picks a different building
     * from the Browse tab.
     */
    loadRoot(type: string): void {
        this.defs = {};
        this.rootType = type;
        const def = MapObjectDefs[type];
        if (!def) {
            this.rootKind = "other";
        } else if (def.type === "structure") {
            this.rootKind = "structure";
        } else if (def.type === "building") {
            this.rootKind = "building";
        } else if (def.type === "obstacle") {
            this.rootKind = "obstacle";
        } else if (def.type === "decal") {
            this.rootKind = "decal";
        } else {
            this.rootKind = "other";
        }
        if (def) {
            // Eagerly clone the root so mutations to it don't leak into
            // MapObjectDefs even if a caller forgets to claim().
            this.defs[type] = cloneDef(def);

            // For structures, also eagerly clone the layer building defs;
            // they're the things almost every editor tool will touch.
            if (def.type === "structure") {
                for (const layer of def.layers) {
                    const layerDef = MapObjectDefs[layer.type];
                    if (layerDef) {
                        this.defs[layer.type] = cloneDef(layerDef);
                    }
                }
            }
        }
        this.notify();
    }

    /** Has the user edited anything that differs from MapObjectDefs? */
    isDirty(): boolean {
        for (const type in this.defs) {
            const orig = MapObjectDefs[type];
            if (!orig) return true;
            if (JSON.stringify(orig) !== JSON.stringify(this.defs[type])) {
                return true;
            }
        }
        return false;
    }

    // -----------------------------------------------------------------
    // Spawn tracking (Phase 1)
    // -----------------------------------------------------------------

    registerSpawn(objId: number, ref: SpawnRef): void {
        this.spawnMap.set(objId, ref);
    }

    lookupSpawn(objId: number): SpawnRef | undefined {
        return this.spawnMap.get(objId);
    }

    clearSpawns(): void {
        this.spawnMap.clear();
    }
}

/**
 * Inverse of {@link import("../../../shared/utils/math").math.addAdjust}
 * with `pos1 = (0, 0)`. Given a world-space delta from a parent
 * building's origin, returns the corresponding building-local position
 * for the parent's `ori`.
 */
export function inverseAddAdjust(rel: Vec2, ori: number): Vec2 {
    switch (ori) {
        case 1:
            return v2.create(rel.y, -rel.x);
        case 2:
            return v2.create(-rel.x, -rel.y);
        case 3:
            return v2.create(-rel.y, rel.x);
        default:
            return v2.copy(rel);
    }
}
