import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type {
    BuildingDef,
    MapObjectDef,
    StructureDef,
} from "../../../shared/defs/mapObjectsTyping";
import type { AABB } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { type Vec2, v2 } from "../../../shared/utils/v2";

export type EditDocKind = "building" | "structure" | "obstacle" | "decal" | "other";

export const VALID_TYPE_RX = /^[A-Za-z0-9_]+$/;

/**
 * Deep clone a def. We deliberately do NOT use {@link util.mergeDeep}
 * here because it copies arrays by reference — every editor mutation
 * would silently mutate the canonical baseline.
 */
export function cloneDef<T>(src: T): T {
    if (typeof structuredClone === "function") {
        return structuredClone(src);
    }
    return JSON.parse(JSON.stringify(src)) as T;
}

/**
 * Editor-side bookkeeping for one spawned child.
 */
export interface SpawnRef {
    parentBuildingType: string;
    parentPos: Vec2;
    parentOri: number;
    mapObjectIndex: number;
    /** Kind of the spawned child for fast filtering in the selection tool. */
    kind: "obstacle" | "building" | "structure" | "decal" | "loot_spawner" | "other";
}

interface HistorySnapshot {
    label: string;
    coalesceKey?: string;
    timestamp: number;
    rootType: string;
    rootKind: EditDocKind;
    defs: Record<string, MapObjectDef>;
}

const MAX_HISTORY = 100;
const COALESCE_WINDOW_MS = 800;

function detectKind(def: MapObjectDef | undefined): EditDocKind {
    if (!def) return "other";
    if (def.type === "structure") return "structure";
    if (def.type === "building") return "building";
    if (def.type === "obstacle") return "obstacle";
    if (def.type === "decal") return "decal";
    return "other";
}

/**
 * Canonical editor edit document.
 *
 * Maintains:
 *  - `baseDefs`: untouched canonical / last-saved baselines for dirty
 *    detection and clean discard/rollback.
 *  - `defs`: live mutable copies mirrored into `MapObjectDefs` so the
 *    game's real `Building` / `Structure` / `Obstacle` renderers always
 *    display edits immediately on `respawn()` without a page reload.
 *  - Global document-level Undo / Redo history (`Ctrl+Z` / `Ctrl+Y`).
 */
export class EditorState {
    /** Type name of the def being edited (e.g. `house_red_01`). */
    rootType = "";
    rootKind: EditDocKind = "other";

    /** Working copies keyed by type name. Mirrored into MapObjectDefs. */
    defs: Record<string, MapObjectDef> = {};

    /**
     * Baseline snapshot for every type touched in `defs` (or `undefined`
     * for brand-new / synthetic types that did not exist before editing).
     * Used for honest dirty detection and clean restore on discard/unload.
     */
    baseDefs = new Map<string, MapObjectDef | undefined>();

    /** Bumped whenever the doc is mutated. */
    revision = 0;

    /** Map from spawned client-object `__id` to its canonical mapObjects slot. */
    spawnMap = new Map<number, SpawnRef>();

    private undoStack: HistorySnapshot[] = [];
    private redoStack: HistorySnapshot[] = [];
    private listeners: Array<() => void> = [];

    /** Subscribe to edit-doc changes. Returns an unsubscribe fn. */
    onChange(cb: () => void): () => void {
        this.listeners.push(cb);
        return () => {
            const i = this.listeners.indexOf(cb);
            if (i >= 0) this.listeners.splice(i, 1);
        };
    }

    /** Mirror working defs into MapObjectDefs and notify listeners. */
    notify(): void {
        this.syncToMapObjectDefs();
        this.revision++;
        for (const l of this.listeners) l();
    }

    /** Push all working defs into MapObjectDefs so client pools see live edits. */
    private syncToMapObjectDefs(): void {
        const globalDefs = MapObjectDefs as Record<string, MapObjectDef>;
        for (const type of Object.keys(this.defs)) {
            globalDefs[type] = this.defs[type];
        }
    }

    /** Restore every touched type in MapObjectDefs back to its baseline. */
    private restoreAllToBase(): void {
        const globalDefs = MapObjectDefs as Record<string, MapObjectDef>;
        for (const [type, base] of this.baseDefs.entries()) {
            if (base === undefined) {
                delete globalDefs[type];
            } else {
                globalDefs[type] = cloneDef(base);
            }
        }
        this.baseDefs.clear();
    }

    /** Capture baseline for `type` the first time it enters the edit session. */
    private ensureBaseline(type: string, isBrandNew = false): void {
        if (this.baseDefs.has(type)) return;
        if (isBrandNew) {
            this.baseDefs.set(type, undefined);
            return;
        }
        const existing = MapObjectDefs[type];
        this.baseDefs.set(type, existing ? cloneDef(existing) : undefined);
    }

    /**
     * Returns the editor's working copy of `type` if present, otherwise
     * the canonical def from {@link MapObjectDefs}.
     */
    getDef(type: string): MapObjectDef | undefined {
        return this.defs[type] ?? MapObjectDefs[type];
    }

    /**
     * Ensure `type` has an editable copy in the doc and return it.
     */
    claim<T extends MapObjectDef = MapObjectDef>(type: string): T | undefined {
        if (!this.defs[type]) {
            const src = MapObjectDefs[type];
            if (!src) return undefined;
            this.ensureBaseline(type, false);
            this.defs[type] = cloneDef(src);
            (MapObjectDefs as Record<string, MapObjectDef>)[type] = this.defs[type];
        }
        return this.defs[type] as T;
    }

    /**
     * Register a brand-new def created inside the editor (new building,
     * structure, custom wall, synthetic basement, or single-item loot
     * spawner). Marks its baseline as `undefined` so it shows up as dirty
     * until saved, and mirrors it into `MapObjectDefs` immediately.
     */
    registerNewDef<T extends MapObjectDef>(type: string, def: T): T {
        const cloned = cloneDef(def);
        this.ensureBaseline(type, true);
        this.defs[type] = cloned;
        (MapObjectDefs as Record<string, MapObjectDef>)[type] = cloned;
        return cloned;
    }

    /**
     * Update the saved baseline after a def is written to disk so
     * dirty indicators clear immediately and switching away doesn't
     * lose the saved version.
     */
    markSaved(type: string): void {
        const cur = this.defs[type];
        if (!cur) return;
        const savedCopy = cloneDef(cur);
        this.baseDefs.set(type, savedCopy);
        (MapObjectDefs as Record<string, MapObjectDef>)[type] = cur;
        this.revision++;
        for (const l of this.listeners) l();
    }

    // -----------------------------------------------------------------
    // Global Undo / Redo
    // -----------------------------------------------------------------

    /**
     * Snapshot the current document onto the undo stack *before* mutating.
     * Pass `coalesceKey` for continuous drags / slider drags so rapid
     * updates collapse into a single undo entry.
     */
    pushUndo(label: string, coalesceKey?: string): void {
        const now = Date.now();
        if (coalesceKey && this.undoStack.length > 0) {
            const top = this.undoStack[this.undoStack.length - 1];
            if (
                top.coalesceKey === coalesceKey &&
                now - top.timestamp < COALESCE_WINDOW_MS
            ) {
                top.timestamp = now;
                this.redoStack.length = 0;
                return;
            }
        }
        this.undoStack.push({
            label,
            coalesceKey,
            timestamp: now,
            rootType: this.rootType,
            rootKind: this.rootKind,
            defs: cloneDef(this.defs),
        });
        if (this.undoStack.length > MAX_HISTORY) {
            this.undoStack.shift();
        }
        this.redoStack.length = 0;
    }

    canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    undoLabel(): string {
        return this.undoStack.length > 0
            ? this.undoStack[this.undoStack.length - 1].label
            : "";
    }

    redoLabel(): string {
        return this.redoStack.length > 0
            ? this.redoStack[this.redoStack.length - 1].label
            : "";
    }

    private applySnapshot(snap: HistorySnapshot): void {
        const globalDefs = MapObjectDefs as Record<string, MapObjectDef>;
        // Restore any def that existed in current `this.defs` but not in `snap.defs`
        for (const type of Object.keys(this.defs)) {
            if (!(type in snap.defs)) {
                const base = this.baseDefs.get(type);
                if (base === undefined) {
                    delete globalDefs[type];
                } else {
                    globalDefs[type] = cloneDef(base);
                }
            }
        }
        this.rootType = snap.rootType;
        this.rootKind = snap.rootKind;
        this.defs = cloneDef(snap.defs);
        this.notify();
    }

    undo(): boolean {
        const snap = this.undoStack.pop();
        if (!snap) return false;
        this.redoStack.push({
            label: snap.label,
            timestamp: Date.now(),
            rootType: this.rootType,
            rootKind: this.rootKind,
            defs: cloneDef(this.defs),
        });
        this.applySnapshot(snap);
        return true;
    }

    redo(): boolean {
        const snap = this.redoStack.pop();
        if (!snap) return false;
        this.undoStack.push({
            label: snap.label,
            timestamp: Date.now(),
            rootType: this.rootType,
            rootKind: this.rootKind,
            defs: cloneDef(this.defs),
        });
        this.applySnapshot(snap);
        return true;
    }

    clearHistory(): void {
        this.undoStack.length = 0;
        this.redoStack.length = 0;
    }

    // -----------------------------------------------------------------
    // Loading, Creating & Cloning Roots
    // -----------------------------------------------------------------

    /**
     * Discard all unsaved overrides, restore MapObjectDefs to their
     * baselines, and load `type` as the active root.
     */
    loadRoot(type: string, preserveOverrides = false): void {
        if (!preserveOverrides) {
            this.restoreAllToBase();
            this.defs = {};
            this.clearHistory();
        }
        this.rootType = type;
        const def = this.defs[type] ?? MapObjectDefs[type];
        this.rootKind = detectKind(def);

        if (def) {
            if (!this.defs[type]) {
                this.ensureBaseline(type, false);
                this.defs[type] = cloneDef(def);
            }
            if (def.type === "structure") {
                for (const layer of def.layers) {
                    const layerDef = this.defs[layer.type] ?? MapObjectDefs[layer.type];
                    if (layerDef && !this.defs[layer.type]) {
                        this.ensureBaseline(layer.type, false);
                        this.defs[layer.type] = cloneDef(layerDef);
                    }
                }
            }
        }
        this.notify();
    }

    /**
     * Create a brand-new `BuildingDef` from scratch and open it as root.
     */
    createNewBuilding(
        id: string,
        opts: {
            halfW?: number;
            halfH?: number;
            surfaceType?: string;
            addDefaultBounds?: boolean;
        } = {},
    ): string | undefined {
        const clean = id.trim();
        if (!VALID_TYPE_RX.test(clean)) return undefined;
        if (MapObjectDefs[clean]) return undefined;

        this.restoreAllToBase();
        this.defs = {};
        this.clearHistory();

        const hw = Math.max(2, opts.halfW ?? 10);
        const hh = Math.max(2, opts.halfH ?? 8);
        const surfaceType = opts.surfaceType || "concrete";
        const floorRect = collider.createAabbExtents(v2.create(0, 0), v2.create(hw, hh));

        const def: BuildingDef = {
            type: "building",
            map: { display: true, shapes: [] },
            terrain: { grass: true, beach: false },
            zIdx: 0,
            ...(opts.addDefaultBounds !== false
                ? { mapObstacleBounds: [collider.copy(floorRect) as AABB] }
                : {}),
            floor: {
                surfaces: [
                    { type: surfaceType, collision: [collider.copy(floorRect) as AABB] },
                ],
                imgs: [],
            },
            ceiling: {
                zoomRegions: [
                    {
                        zoomIn: collider.copy(floorRect) as AABB,
                        zoomOut: collider.createAabbExtents(
                            v2.create(0, 0),
                            v2.create(hw + 2, hh + 2),
                        ),
                    },
                ],
                imgs: [],
            },
            mapObjects: [],
        };

        this.registerNewDef(clean, def);
        this.rootType = clean;
        this.rootKind = "building";
        this.notify();
        return clean;
    }

    /**
     * Create a brand-new `StructureDef` (surface layer + optional basement
     * and/or above-ground second floor) and open it as root.
     */
    createNewStructure(
        id: string,
        opts: {
            halfW?: number;
            halfH?: number;
            surfaceType?: string;
            withBasement?: boolean;
            withSecondFloor?: boolean;
        } = {},
    ): string | undefined {
        const clean = id.trim();
        if (!VALID_TYPE_RX.test(clean)) return undefined;
        const surfaceId = `${clean}_surface`;
        const basementId = `${clean}_basement`;
        const secondId = `${clean}_second`;
        if (
            MapObjectDefs[clean] ||
            MapObjectDefs[surfaceId] ||
            (opts.withBasement && MapObjectDefs[basementId]) ||
            (opts.withSecondFloor && MapObjectDefs[secondId])
        ) {
            return undefined;
        }

        this.restoreAllToBase();
        this.defs = {};
        this.clearHistory();

        const hw = Math.max(2, opts.halfW ?? 12);
        const hh = Math.max(2, opts.halfH ?? 10);
        const surfaceType = opts.surfaceType || "concrete";
        const floorRect = collider.createAabbExtents(v2.create(0, 0), v2.create(hw, hh));

        const makeLayerBuilding = (display: boolean): BuildingDef => ({
            type: "building",
            map: { display, shapes: [] },
            terrain: { grass: true, beach: false },
            zIdx: 0,
            floor: {
                surfaces: [
                    { type: surfaceType, collision: [collider.copy(floorRect) as AABB] },
                ],
                imgs: [],
            },
            ceiling: {
                zoomRegions: [
                    {
                        zoomIn: collider.copy(floorRect) as AABB,
                        zoomOut: collider.createAabbExtents(
                            v2.create(0, 0),
                            v2.create(hw + 2, hh + 2),
                        ),
                    },
                ],
                imgs: [],
            },
            mapObjects: [],
        });

        this.registerNewDef(surfaceId, makeLayerBuilding(true));

        const layers: StructureDef["layers"] = [
            { type: surfaceId, pos: v2.create(0, 0), ori: 0 },
        ];
        const stairs: StructureDef["stairs"] = [];

        if (opts.withBasement) {
            this.registerNewDef(basementId, makeLayerBuilding(false));
            layers.push({
                type: basementId,
                pos: v2.create(0, 0),
                ori: 0,
                underground: true,
            });
            stairs.push({
                collision: collider.createAabbExtents(
                    v2.create(0, 0),
                    v2.create(1.5, 2.6),
                ),
                downDir: v2.create(0, -1),
            });
        }

        if (opts.withSecondFloor) {
            this.registerNewDef(secondId, makeLayerBuilding(false));
            layers.push({
                type: secondId,
                pos: v2.create(0, 0),
                ori: 0,
                aboveGround: true,
            });
            stairs.push({
                collision: collider.createAabbExtents(
                    v2.create(4, 0),
                    v2.create(1.5, 2.6),
                ),
                downDir: v2.create(0, -1),
                goesUp: true,
            });
        }

        const structDef: StructureDef = {
            type: "structure",
            terrain: { grass: true, beach: false },
            ori: 0,
            mapObstacleBounds: [collider.copy(floorRect) as AABB],
            layers,
            stairs,
            mask: [
                collider.createAabbExtents(
                    v2.create(0, 0),
                    v2.create(hw + 4, hh + 4),
                ),
            ],
        };

        this.registerNewDef(clean, structDef);
        this.rootType = clean;
        this.rootKind = "structure";
        this.notify();
        return clean;
    }

    /**
     * Clone the currently loaded building/structure under a new ID.
     * For structures, also clones each layer building under `<newId>_layer_<i|tag>`
     * so editing the clone never mutates the original structure's layers.
     */
    cloneCurrentAs(newId: string): string | undefined {
        const clean = newId.trim();
        if (!VALID_TYPE_RX.test(clean)) return undefined;
        if (MapObjectDefs[clean]) return undefined;
        const srcRoot = this.getDef(this.rootType);
        if (!srcRoot) return undefined;

        const clonedRoot = cloneDef(srcRoot);
        const extraNewDefs: Array<{ type: string; def: MapObjectDef }> = [];

        if (clonedRoot.type === "structure") {
            const st = clonedRoot as StructureDef;
            for (let i = 0; i < st.layers.length; i++) {
                const layer = st.layers[i];
                const layerSrc = this.getDef(layer.type);
                if (!layerSrc) continue;
                const suffix = layer.underground
                    ? "basement"
                    : layer.aboveGround
                      ? "second"
                      : i === 0
                        ? "surface"
                        : `layer_${i}`;
                let layerId = `${clean}_${suffix}`;
                let n = 2;
                while (
                    MapObjectDefs[layerId] ||
                    extraNewDefs.some((e) => e.type === layerId)
                ) {
                    layerId = `${clean}_${suffix}_${n++}`;
                }
                extraNewDefs.push({ type: layerId, def: cloneDef(layerSrc) });
                layer.type = layerId;
            }
        }

        // Preserve any unsaved custom walls/loot synths referenced? Start clean
        // from canonical baselines so original root stays clean.
        this.restoreAllToBase();
        this.defs = {};
        this.clearHistory();

        for (const extra of extraNewDefs) {
            this.registerNewDef(extra.type, extra.def);
        }
        this.registerNewDef(clean, clonedRoot);
        this.rootType = clean;
        this.rootKind = detectKind(clonedRoot);
        this.notify();
        return clean;
    }

    /** Check whether a specific type in `this.defs` differs from its baseline. */
    isTypeDirty(type: string): boolean {
        const cur = this.defs[type];
        if (!cur) return false;
        const base = this.baseDefs.get(type);
        if (base === undefined) return true;
        return JSON.stringify(base) !== JSON.stringify(cur);
    }

    /** Has the user edited anything that differs from the saved baseline? */
    isDirty(): boolean {
        for (const type of Object.keys(this.defs)) {
            if (this.isTypeDirty(type)) return true;
        }
        return false;
    }

    /** Names of all dirty defs in the current document. */
    getDirtyTypes(): string[] {
        const out: string[] = [];
        for (const type of Object.keys(this.defs)) {
            if (this.isTypeDirty(type)) out.push(type);
        }
        return out;
    }

    // -----------------------------------------------------------------
    // Spawn tracking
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
