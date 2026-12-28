import { GameObjectDefs } from "../../../shared/defs/gameObjectDefs";
import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type {
    BuildingDef,
    DecalDef,
    LootSpawnDef,
    LootSpawnerDef,
    MapObjectDef,
    ObstacleDef,
} from "../../../shared/defs/mapObjectsTyping";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import { editorOverlay } from "./editorOverlay";
import { getObjectVisual } from "./editorSprites";
import { inverseAddAdjust } from "./editorState";

/** Spacing of the visual grid lines drawn in {@link import("./editorDisplay").EditorDisplay.update}. */
const GRID_STEP = 1;
const PREVIEW_COLOR = 0x66ffaa;
const OBSTACLE_MARKER_COLOR = 0xffcc66;
const LOOT_MARKER_COLOR = 0x66ccff;
const DECAL_MARKER_COLOR = 0xcc88ff;
const BUILDING_MARKER_COLOR = 0x88ff88;
const POOL_MARKER_COLOR = 0xff66cc;

export type PlacementKind = "obstacle" | "loot" | "decal" | "building";

/**
 * Entry in the placement-tool catalogs. `displayLabel` is what the
 * UI dropdown shows — for obstacles it's just the type, for loot
 * spawners we append the tier so the user can pick `loot_tier_1
 * (tier_world)` instead of memorising slot names.
 */
export interface PlacementEntry {
    type: string;
    displayLabel: string;
}

let OBSTACLE_CATALOG: PlacementEntry[] | null = null;
let LOOT_CATALOG: PlacementEntry[] | null = null;
let DECAL_CATALOG: PlacementEntry[] | null = null;
let BUILDING_CATALOG: PlacementEntry[] | null = null;

function buildObstacleCatalog(): PlacementEntry[] {
    const out: PlacementEntry[] = [];
    for (const [type, def] of Object.entries(MapObjectDefs)) {
        if (def.type !== "obstacle") continue;
        const obs = def as ObstacleDef;
        // Walls have their own dedicated tool — exclude them here so
        // the obstacle catalog stays focused on props/destructibles.
        if (obs.isWall) continue;
        out.push({ type, displayLabel: type });
    }
    out.sort((a, b) => a.type.localeCompare(b.type));
    return out;
}

function buildLootCatalog(): PlacementEntry[] {
    const out: PlacementEntry[] = [];
    for (const [type, def] of Object.entries(MapObjectDefs)) {
        if (def.type !== "loot_spawner") continue;
        const spawner = def as LootSpawnerDef;
        const tiers = (spawner.loot ?? [])
            .map((l: LootSpawnDef) => l.tier)
            .filter(Boolean)
            .join(", ");
        out.push({
            type,
            displayLabel: tiers ? `${type}  (${tiers})` : type,
        });
    }
    out.sort((a, b) => a.type.localeCompare(b.type));
    return out;
}

export function getObstacleCatalog(): PlacementEntry[] {
    if (!OBSTACLE_CATALOG) OBSTACLE_CATALOG = buildObstacleCatalog();
    return OBSTACLE_CATALOG;
}

export function getLootCatalog(): PlacementEntry[] {
    if (!LOOT_CATALOG) LOOT_CATALOG = buildLootCatalog();
    return LOOT_CATALOG;
}

function buildDecalCatalog(): PlacementEntry[] {
    const out: PlacementEntry[] = [];
    for (const [type, def] of Object.entries(MapObjectDefs)) {
        if (def.type !== "decal") continue;
        const d = def as DecalDef;
        // Surface a hint about the sprite so the user can pick blood
        // splats / footprints / etc by sight rather than memory.
        const sprite = d.img?.sprite;
        out.push({
            type,
            displayLabel: sprite ? `${type}  (${sprite})` : type,
        });
    }
    out.sort((a, b) => a.type.localeCompare(b.type));
    return out;
}

function buildBuildingCatalog(): PlacementEntry[] {
    const out: PlacementEntry[] = [];
    for (const [type, def] of Object.entries(MapObjectDefs)) {
        if (def.type !== "building") continue;
        // Hide the synthetic basements that Phase-5's "Wrap as
        // structure" injects — they're meant to be reached through
        // their wrapper structure, not nested as raw children.
        if ((def as unknown as { __editorBasementOf?: string }).__editorBasementOf) {
            continue;
        }
        out.push({ type, displayLabel: type });
    }
    out.sort((a, b) => a.type.localeCompare(b.type));
    return out;
}

export function getDecalCatalog(): PlacementEntry[] {
    if (!DECAL_CATALOG) DECAL_CATALOG = buildDecalCatalog();
    return DECAL_CATALOG;
}

export function getBuildingCatalog(): PlacementEntry[] {
    if (!BUILDING_CATALOG) BUILDING_CATALOG = buildBuildingCatalog();
    return BUILDING_CATALOG;
}

/**
 * GameObjectDef types that are valid as "specific item drops". Mirrors
 * the categories listed in {@link import("../../../shared/defs/gameObjectDefs").LootDef}
 * — anything the loot pipeline will actually spawn as a pickup.
 */
const LOOT_ITEM_TYPES: ReadonlySet<string> = new Set([
    "ammo",
    "backpack",
    "boost",
    "chest",
    "gun",
    "heal",
    "helmet",
    "melee",
    "outfit",
    "perk",
    "scope",
    "throwable",
    "xp",
]);

let LOOT_ITEM_CATALOG: PlacementEntry[] | null = null;

function buildLootItemCatalog(): PlacementEntry[] {
    const out: PlacementEntry[] = [];
    for (const [type, def] of Object.entries(GameObjectDefs)) {
        const t = (def as { type?: string }).type;
        if (!t || !LOOT_ITEM_TYPES.has(t)) continue;
        out.push({ type, displayLabel: `${type}  (${t})` });
    }
    out.sort((a, b) => a.type.localeCompare(b.type));
    return out;
}

/** Catalog of GameObjectDef item types pickable in Loot → Specific item mode. */
export function getLootItemCatalog(): PlacementEntry[] {
    if (!LOOT_ITEM_CATALOG) LOOT_ITEM_CATALOG = buildLootItemCatalog();
    return LOOT_ITEM_CATALOG;
}

/**
 * Build (or return cached) a synthetic `loot_spawner` MapObjectDef
 * that always drops `count` of `itemType`. We mark it with
 * `__editorSynth: true` so {@link import("./editorSave").collectDirty}
 * can flag it as dirty even though it now lives in MapObjectDefs.
 *
 * The server's map loot_spawner case is patched to honor a literal
 * `loot[i].type/count` pair (when no `tier` is set), so this synth
 * spawns deterministically without needing a map lootTable entry.
 *
 * Naming: `loot_item__<itemtype>__x<count>` is deterministic so the
 * same item+count pair always reuses the same def — important so the
 * Save tab doesn't grow a new override per placement.
 */
export function ensureLootItemSpawnerDef(
    itemType: string,
    count: number,
): string {
    const safeCount = Math.max(1, Math.floor(count));
    const synthType = `loot_item__${itemType}__x${safeCount}`;
    const defs = MapObjectDefs as Record<string, MapObjectDef>;
    if (!defs[synthType]) {
        const def: LootSpawnerDef & {
            __editorSynth?: boolean;
            __editorItemSpawn?: { item: string; count: number };
        } = {
            type: "loot_spawner",
            loot: [{ type: itemType, count: safeCount } as LootSpawnDef],
            __editorSynth: true,
            __editorItemSpawn: { item: itemType, count: safeCount },
        };
        defs[synthType] = def;
    }
    return synthType;
}

/**
 * Returns the catalog for `kind` filtered by a case-insensitive
 * substring match on `query`. Empty query returns the full list.
 */
export function filterCatalog(
    kind: PlacementKind,
    query: string,
): PlacementEntry[] {
    const all =
        kind === "obstacle"
            ? getObstacleCatalog()
            : kind === "loot"
              ? getLootCatalog()
              : kind === "decal"
                ? getDecalCatalog()
                : getBuildingCatalog();
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
        (e) =>
            e.type.toLowerCase().includes(q) ||
            e.displayLabel.toLowerCase().includes(q),
    );
}

export interface PlacementToolConfig {
    enabled: boolean;
    kind: PlacementKind;
    /** Type chosen from the (optionally filtered) catalog. */
    selectedType: string;
    /** Snap-to-grid for placements. */
    snap: boolean;
    /**
     * When true (and {@link snap} is on), snap to the full grid lines
     * ({@link GRID_STEP}) instead of the finer 0.5 grid — obstacle
     * sprites are drawn centered on their placement coordinate, so
     * this puts the sprite's centerline exactly on the grid line.
     */
    halfGrid: boolean;
    /** Default ori applied to placed obstacles. Loot ignores ori. */
    ori: number;
    /**
     * When true, instead of placing a single `selectedType` we place a
     * weighted pool object as the entry's `type`. The build-time spawn
     * path (server map.ts and editor's addBuilding) calls
     * `util.weightedRandomObject` on this dict — so each respawn picks
     * a different concrete type, exactly matching how the original
     * authored buildings work.
     */
    poolMode: boolean;
    /** Active pool entries (`type → weight`). Cloned per placement. */
    pool: Record<string, number>;
    /** When true, draws a marker at every catalog-kind entry. */
    showMarkers: boolean;
    /**
     * Loot-tab only. `"tier"` (default) places a `loot_spawner` def
     * picked from the catalog; `"item"` synthesizes a single-item
     * spawner that always drops the chosen GameObject.
     */
    lootMode: "tier" | "item";
    /** Item type chosen from {@link getLootItemCatalog}. */
    lootItem: string;
    /** Stack count for the spawned item (e.g. 30 for ammo, 1 for guns). */
    lootCount: number;
}

/**
 * Phase-3 single-click placer used by both the Obstacles tab and the
 * Loot tab. The `kind` config field switches catalogs without any
 * other behavioural change — both append a new
 * `{ type, pos, scale, ori }` entry to the active building's
 * `mapObjects` array.
 *
 * Pool mode (most useful for loot) substitutes a weighted dict for
 * `type`; runtime spawn paths roll the dict each respawn. The pool
 * object is **cloned** at commit so further UI edits don't mutate
 * already-placed entries.
 */
export class PlacementTool {
    config: PlacementToolConfig = {
        enabled: false,
        kind: "obstacle",
        selectedType: "",
        snap: true,
        halfGrid: false,
        ori: 0,
        poolMode: false,
        pool: {},
        showMarkers: true,
        lootMode: "tier",
        lootItem: "",
        lootCount: 1,
    };

    /**
     * History of placements made through this tool, in commit order.
     * Each entry references the building def we mutated and the entry
     * object we appended, so {@link undoLast} can splice it out by
     * identity even if other tools have pushed entries since.
     */
    private history: Array<{
        buildingType: string;
        entry: BuildingDef["mapObjects"][number];
    }> = [];

    private listeners: Array<() => void> = [];

    constructor(public display: EditorDisplay) {}

    onChange(cb: () => void): () => void {
        this.listeners.push(cb);
        return () => {
            const i = this.listeners.indexOf(cb);
            if (i >= 0) this.listeners.splice(i, 1);
        };
    }

    private notify() {
        for (const l of this.listeners) l();
    }

    setConfig(patch: Partial<PlacementToolConfig>) {
        Object.assign(this.config, patch);
        this.notify();
        if (patch.enabled !== undefined) {
            this.display.activeTool = patch.enabled ? "place" : "select";
        }
    }

    /** Replace the entire pool (UI manages adds/removes). */
    setPool(pool: Record<string, number>) {
        this.config.pool = { ...pool };
        this.notify();
    }

    private snap(v: Vec2, forceFree = false): Vec2 {
        if (!this.config.snap || forceFree) return v2.copy(v);
        if (this.config.halfGrid) {
            return v2.create(
                Math.round(v.x / GRID_STEP) * GRID_STEP,
                Math.round(v.y / GRID_STEP) * GRID_STEP,
            );
        }
        return this.display.snapPos(v);
    }

    /**
     * Resolve which value to write to `entry.type`. In single-type
     * mode that's just `selectedType`. In pool mode we deep-copy the
     * current pool so subsequent edits don't retroactively change
     * already-placed entries. In loot "item" mode we synthesize (or
     * reuse) a single-item loot_spawner def and use its name.
     */
    private resolveTypeField(): string | Record<string, number> | undefined {
        if (this.config.poolMode) {
            const keys = Object.keys(this.config.pool);
            if (keys.length === 0) return undefined;
            // Skip zero/negative weights; weightedRandomObject would
            // never pick them and they pollute the export.
            const cleaned: Record<string, number> = {};
            for (const k of keys) {
                const w = this.config.pool[k];
                if (w > 0) cleaned[k] = w;
            }
            return Object.keys(cleaned).length > 0 ? cleaned : undefined;
        }
        if (this.config.kind === "loot" && this.config.lootMode === "item") {
            if (!this.config.lootItem) return undefined;
            const synthType = ensureLootItemSpawnerDef(
                this.config.lootItem,
                this.config.lootCount,
            );
            const synthDef = MapObjectDefs[synthType];
            if (synthDef && !this.display.state.defs[synthType]) {
                this.display.state.registerNewDef(synthType, synthDef);
            }
            return synthType;
        }
        return this.config.selectedType || undefined;
    }

    private commit(worldPos: Vec2): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const typeField = this.resolveTypeField();
        if (typeField === undefined) return;
        this.display.state.pushUndo(`Place ${this.config.kind}`);
        const def = this.display.state.claim(ctx.type);
        if (!def || def.type !== "building") return;
        const localPos = inverseAddAdjust(v2.sub(worldPos, ctx.pos), ctx.ori);
        // Loot ignores ori but storing 0 is harmless and matches the
        // shape every other authored entry uses.
        const localOri = (((this.config.ori - ctx.ori) % 4) + 4) % 4;
        const entry = {
            type: typeField,
            pos: localPos,
            scale: 1,
            ori: localOri,
        };
        def.mapObjects.push(entry);
        this.history.push({ buildingType: ctx.type, entry });
        this.display.state.notify();
    }

    /**
     * Pop the most recently placed entry off the active building. We
     * splice by object identity (not index) so any concurrent edits
     * by other tools (walls, painter, etc.) don't make us delete the
     * wrong row.
     */
    undoLast(): boolean {
        while (this.history.length > 0) {
            const last = this.history.pop()!;
            const def = this.display.state.claim(last.buildingType);
            if (!def || def.type !== "building") continue;
            const idx = def.mapObjects.indexOf(last.entry);
            if (idx < 0) {
                // Already removed (e.g. by selection-tool delete); skip
                // and keep popping until we find a still-live entry.
                continue;
            }
            def.mapObjects.splice(idx, 1);
            this.display.state.notify();
            return true;
        }
        return false;
    }

    update(input: InputHandler): void {
        const isActive = this.display.activeTool === "place";
        const panning = this.display.isPanning || input.keyDown(Key.Space);
        const overUi = this.cursorOverUi(input);
        const worldPos = this.cursorWorld(input);
        const free = input.keyDown(Key.Shift);

        const activeEl = document.activeElement;
        const focusedInput =
            activeEl instanceof HTMLInputElement ||
            activeEl instanceof HTMLTextAreaElement ||
            activeEl instanceof HTMLSelectElement;

        if (isActive && !overUi && !panning) {
            if (!focusedInput) {
                if (input.keyPressed(Key.Q)) {
                    this.setConfig({ ori: (((this.config.ori - 1) % 4) + 4) % 4 });
                }
                if (input.keyPressed(Key.E)) {
                    this.setConfig({ ori: (this.config.ori + 1) % 4 });
                }
            }
            if (
                input.mousePressed(MouseButton.Left) &&
                worldPos &&
                this.canCommit()
            ) {
                this.commit(this.snap(worldPos, free));
            }
        }

        if (isActive && worldPos && !overUi && !panning) {
            this.drawHover(this.snap(worldPos, free));
        }
        if (this.config.showMarkers || isActive) {
            this.drawCatalogMarkers();
        }
    }

    /** True when there's something concrete to place. */
    canCommit(): boolean {
        return this.resolveTypeField() !== undefined;
    }

    private drawHover(worldPos: Vec2): void {
        const color = this.config.poolMode
            ? POOL_MARKER_COLOR
            : this.config.kind === "loot"
              ? LOOT_MARKER_COLOR
              : this.config.kind === "decal"
                ? DECAL_MARKER_COLOR
                : this.config.kind === "building"
                  ? BUILDING_MARKER_COLOR
                  : OBSTACLE_MARKER_COLOR;

        if (this.config.kind === "obstacle" && !this.config.poolMode) {
            const vis = getObjectVisual(this.config.selectedType);
            if (vis) {
                this.display.showGhostSprite({
                    sprite: vis.sprite,
                    worldPos,
                    ori: this.config.ori,
                    imgRot: vis.rot,
                    scale: vis.scale,
                    tint: vis.tint,
                    alpha: 0.6,
                    mirrorX: vis.mirrorX,
                    mirrorY: vis.mirrorY,
                });
            }
            const def = MapObjectDefs[this.config.selectedType] as
                | ObstacleDef
                | undefined;
            if (def?.type === "obstacle" && def.collision) {
                this.drawColliderPreview(def.collision, worldPos, this.config.ori, PREVIEW_COLOR);
                return;
            }
        }
        if (this.config.kind === "decal" && !this.config.poolMode) {
            const vis = getObjectVisual(this.config.selectedType);
            if (vis) {
                this.display.showGhostSprite({
                    sprite: vis.sprite,
                    worldPos,
                    ori: this.config.ori,
                    imgRot: vis.rot,
                    scale: vis.scale,
                    tint: vis.tint,
                    alpha: 0.65,
                });
            }
            const def = MapObjectDefs[this.config.selectedType] as
                | DecalDef
                | undefined;
            if (def?.type === "decal" && def.collision) {
                this.drawColliderPreview(def.collision, worldPos, this.config.ori, PREVIEW_COLOR);
                return;
            }
        }
        if (
            this.config.kind === "loot" &&
            this.config.lootMode === "item" &&
            !this.config.poolMode &&
            this.config.lootItem
        ) {
            const vis = getObjectVisual(this.config.lootItem);
            if (vis) {
                this.display.showGhostSprite({
                    sprite: vis.sprite,
                    worldPos,
                    ori: 0,
                    scale: vis.scale,
                    tint: vis.tint,
                    alpha: 0.75,
                });
            }
        }
        if (this.config.kind === "building" && !this.config.poolMode) {
            // Sub-buildings have no single collider; sketch the def's
            // mapObstacleBounds union instead so the user can judge
            // footprint at a glance.
            const def = MapObjectDefs[this.config.selectedType] as
                | BuildingDef
                | undefined;
            const bounds = def?.mapObstacleBounds;
            if (def?.type === "building" && bounds && bounds.length > 0) {
                for (const b of bounds) {
                    this.drawColliderPreview(
                        b as unknown as ObstacleDef["collision"],
                        worldPos,
                        this.config.ori,
                        PREVIEW_COLOR,
                    );
                }
                return;
            }
        }
        // Loot / unknown / pool: simple 0.6u marker at the cursor.
        this.drawMarker(worldPos, color, 0.6);
    }

    private drawColliderPreview(
        c: ObstacleDef["collision"],
        worldPos: Vec2,
        ori: number,
        color: number,
    ): void {
        if (c.type === collider.Type.Aabb) {
            const xExt = (c.max.x - c.min.x) / 2;
            const yExt = (c.max.y - c.min.y) / 2;
            const swap = ori % 2 === 1;
            const wx = swap ? yExt : xExt;
            const wy = swap ? xExt : yExt;
            editorOverlay.addAabb(
                v2.create(worldPos.x - wx, worldPos.y - wy),
                v2.create(worldPos.x + wx, worldPos.y + wy),
                color,
                0.15,
                2,
            );
        } else if (c.type === collider.Type.Circle) {
            editorOverlay.addCircle(worldPos, c.rad, color, 0.15, 2);
        }
    }

    private drawMarker(pos: Vec2, color: number, size: number): void {
        const s = size;
        editorOverlay.addLine(
            v2.create(pos.x - s, pos.y),
            v2.create(pos.x + s, pos.y),
            color,
            1.5,
        );
        editorOverlay.addLine(
            v2.create(pos.x, pos.y - s),
            v2.create(pos.x, pos.y + s),
            color,
            1.5,
        );
        editorOverlay.addCircle(pos, s * 0.7, color, 0.15, 1.5);
    }

    /**
     * Walks the active building's mapObjects and draws a marker for
     * every entry whose type matches the current placement kind.
     * Pool entries (object-typed) are colored distinctly so the user
     * can tell at a glance which slots are randomized.
     */
    private drawCatalogMarkers(): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const def = this.display.state.getDef(ctx.type);
        if (!def || def.type !== "building") return;
        for (const child of def.mapObjects) {
            const t = child.type;
            const worldChildPos = math.addAdjust(ctx.pos, child.pos, ctx.ori);
            if (typeof t === "object" && t !== null) {
                // Pool: classify by the first key's def kind.
                const firstKey = Object.keys(t)[0];
                if (!firstKey) continue;
                const firstDef = MapObjectDefs[firstKey] as
                    | MapObjectDef
                    | undefined;
                const matches = firstDef
                    ? this.config.kind === "loot"
                        ? firstDef.type === "loot_spawner"
                        : this.config.kind === "decal"
                          ? firstDef.type === "decal"
                          : this.config.kind === "building"
                            ? firstDef.type === "building"
                            : firstDef.type === "obstacle"
                    : false;
                if (matches) {
                    this.drawMarker(worldChildPos, POOL_MARKER_COLOR, 0.5);
                }
                continue;
            }
            if (typeof t !== "string") continue;
            const childDef = MapObjectDefs[t] as MapObjectDef | undefined;
            if (!childDef) continue;
            if (this.config.kind === "loot" && childDef.type === "loot_spawner") {
                this.drawMarker(worldChildPos, LOOT_MARKER_COLOR, 0.4);
            } else if (this.config.kind === "decal" && childDef.type === "decal") {
                // Decals render visually but they're often subtle
                // (blood splats, footprints) — a small marker helps
                // locate them without occluding the sprite.
                this.drawMarker(worldChildPos, DECAL_MARKER_COLOR, 0.35);
            } else if (
                this.config.kind === "building" &&
                childDef.type === "building"
            ) {
                this.drawMarker(worldChildPos, BUILDING_MARKER_COLOR, 0.6);
            }
            // Obstacles already render visually so we skip them in
            // marker mode — the goal of obstacle markers would be
            // redundant noise on top of the sprite/collider.
        }
    }

    private cursorWorld(input: InputHandler): Vec2 | undefined {
        const m = input.mousePos;
        if (!m) return undefined;
        return this.display.camera.m_screenToPoint(v2.create(m.x, m.y));
    }

    private cursorOverUi(input: InputHandler): boolean {
        const m = input.mousePos;
        if (!m) return false;
        const el = document.elementFromPoint(m.x, m.y);
        if (!el) return false;
        return el.id !== "cvs";
    }
}
