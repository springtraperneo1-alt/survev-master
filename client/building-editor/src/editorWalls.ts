import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type { MapObjectDef, ObstacleDef } from "../../../shared/defs/mapObjectsTyping";
import { collider } from "../../../shared/utils/collider";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import { editorOverlay } from "./editorOverlay";
import { type EditorState, inverseAddAdjust } from "./editorState";

/** Spacing of the visual grid lines drawn in {@link import("./editorDisplay").EditorDisplay.update}. */
const GRID_STEP = 1;
/** Matches `createLowWall`'s height in mapObjectDefs.ts — below GameConfig.bullet.height (0.25) so bullets/melee pass over. */
const LOW_WALL_HEIGHT = 0.2;
const PREVIEW_COLOR = 0x66ffaa;
const COMMITTED_COLOR = 0xffaa44;

export type WallMaterial =
    | "any"
    | "wood"
    | "woodPerm"
    | "metal"
    | "brick"
    | "stone"
    | "concrete"
    | "glass"
    | "cobalt";

/**
 * Editor-internal record describing a wall obstacle that's available to
 * place. Built once at startup from {@link MapObjectDefs}.
 *
 * `longExtent` is the larger of the two AABB extents — it determines
 * how the wall is laid out along its primary axis. `shortExtent` is
 * the perpendicular thickness. We use these for auto-fit length
 * matching (pick the wall whose `longExtent * 2` best matches drag
 * length) without re-deriving from the collider on every drag tick.
 */
export interface WallEntry {
    type: string;
    material: WallMaterial;
    longExtent: number;
    shortExtent: number;
    /** True when the long extent is along the y axis at ori=0. */
    longAxisIsY: boolean;
}

/**
 * Cached catalog of every `isWall: true` obstacle in {@link MapObjectDefs}.
 * Lazily built; survives across editor sessions.
 */
let WALL_CATALOG: WallEntry[] | null = null;

function buildCatalog(): WallEntry[] {
    const out: WallEntry[] = [];
    for (const [type, def] of Object.entries(MapObjectDefs)) {
        if (def.type !== "obstacle") continue;
        const obs = def as ObstacleDef & { material?: string };
        if (!obs.isWall) continue;
        if (!obs.collision || obs.collision.type !== collider.Type.Aabb) continue;

        // createWall always uses createAabbExtents centered at origin,
        // so the AABB is symmetric and (max.x - min.x) / 2 is the
        // x-extent. We compute both extents directly from the AABB so
        // we don't depend on the synthetic `extents` field surviving
        // through util.mergeDeep.
        const xExt = (obs.collision.max.x - obs.collision.min.x) / 2;
        const yExt = (obs.collision.max.y - obs.collision.min.y) / 2;
        const longExtent = Math.max(xExt, yExt);
        const shortExtent = Math.min(xExt, yExt);
        if (longExtent <= 0) continue;

        const material =
            (obs.material as WallMaterial) ?? ("wood" as WallMaterial);

        out.push({
            type,
            material,
            longExtent,
            shortExtent,
            longAxisIsY: yExt >= xExt,
        });
    }
    out.sort((a, b) => a.longExtent - b.longExtent || a.type.localeCompare(b.type));
    return out;
}

export function getWallCatalog(): WallEntry[] {
    if (!WALL_CATALOG) WALL_CATALOG = buildCatalog();
    return WALL_CATALOG;
}

/**
 * Returns wall entries matching `material` (or all when `"any"`),
 * sorted by ascending long extent.
 */
export function getWallsForMaterial(material: WallMaterial): WallEntry[] {
    const all = getWallCatalog();
    if (material === "any") return all;
    return all.filter((w) => w.material === material);
}

function sanitizeWallTypeName(raw: string): string {
    const cleaned = raw
        .trim()
        .replace(/[^A-Za-z0-9_]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return `custom_wall_${cleaned || Date.now()}`;
}

/**
 * Builds a brand-new wall {@link ObstacleDef} from user-chosen specs
 * and registers it with both {@link MapObjectDefs} (so the spawn path
 * and wall catalog can resolve it) and the editor's {@link EditorState}
 * doc (so the Save tab picks it up as a dirty def).
 *
 * `MaterialDefs`/`createWall` aren't exported from mapObjectDefs.ts, so
 * we clone an existing wall of the requested material as a base — it
 * carries over the right sound/particle/reflectBullets fields for free
 * instead of duplicating that table here. Returns the final type name
 * (uniquified against name collisions), or undefined if no reference
 * wall exists for the chosen material (shouldn't happen — all 8
 * materials have catalog entries).
 */
export function createCustomWallDef(
    state: EditorState,
    spec: {
        typeName: string;
        material: Exclude<WallMaterial, "any">;
        halfLen: number;
        halfThick: number;
        health: number;
        indestructible: boolean;
        /** When true, sets a short height so bullets/melee pass over (bar counters, rails). */
        lowWall: boolean;
        /** Empty string = no sprite (collision-only, invisible wall). */
        sprite: string;
        spriteTint: number;
        spriteScale: number;
        spriteRot?: number;
        spriteMirrorX?: boolean;
        spriteMirrorY?: boolean;
    },
): string | undefined {
    const reference = getWallsForMaterial(spec.material)[0];
    if (!reference) return undefined;
    const refDef = MapObjectDefs[reference.type] as
        | (ObstacleDef & Record<string, unknown>)
        | undefined;
    if (!refDef) return undefined;

    const defsMap = MapObjectDefs as Record<string, MapObjectDef>;
    let type = sanitizeWallTypeName(spec.typeName);
    if (defsMap[type]) {
        let n = 2;
        while (defsMap[`${type}_${n}`]) n++;
        type = `${type}_${n}`;
    }

    const def = structuredClone(refDef) as ObstacleDef & {
        __editorSynth?: boolean;
        material?: string;
    };
    def.collision = collider.createAabbExtents(
        v2.create(0, 0),
        v2.create(spec.halfLen, spec.halfThick),
    );
    def.isWall = true;
    def.material = spec.material;
    def.destructible = !spec.indestructible;
    def.health = Math.max(1, spec.health);
    if (spec.lowWall) def.height = LOW_WALL_HEIGHT;
    else if (def.height <= LOW_WALL_HEIGHT) def.height = 1;
    def.img = spec.sprite
        ? {
              sprite: spec.sprite,
              scale: spec.spriteScale,
              alpha: 1,
              tint: spec.spriteTint,
              zIdx: 10,
              ...(spec.spriteRot ? { rot: spec.spriteRot } : {}),
              ...(spec.spriteMirrorX ? { mirrorX: true } : {}),
              ...(spec.spriteMirrorY ? { mirrorY: true } : {}),
          }
        : {};
    def.__editorSynth = true;

    state.registerNewDef(type, def);
    WALL_CATALOG = null;
    return type;
}

/** Returns all `custom_wall_*` types currently in MapObjectDefs, sorted. */
export function getCustomWallTypes(): string[] {
    return Object.entries(MapObjectDefs)
        .filter(([k, d]) => d.type === "obstacle" && (d as ObstacleDef).isWall && k.startsWith("custom_wall_"))
        .map(([k]) => k)
        .sort();
}

/** Invalidates the cached wall catalog (after in-place wall def edits). */
export function invalidateWallCatalog(): void {
    WALL_CATALOG = null;
}

export interface WallToolConfig {
    enabled: boolean;
    material: WallMaterial;
    /** Wall type to use when {@link autoFit} is false. */
    wallType: string;
    /** When true, snap drag endpoints to {@link SNAP_STEP}. */
    snap: boolean;
    /**
     * When true (and {@link snap} is on), snap endpoints to the full
     * grid lines ({@link GRID_STEP}) instead of the finer 0.5 grid —
     * wall sprites are drawn centered on their placement coordinate,
     * so this puts the wall's centerline exactly on the grid line.
     */
    halfGrid: boolean;
    /**
     * When true, ignore {@link wallType} and pick the wall of the
     * current material whose `longExtent * 2` best matches the drag
     * length. Snaps to the catalog rather than a continuous scale —
     * keeps the placed obstacle at scale=1 so future re-placements
     * produce identical geometry to authored buildings.
     */
    autoFit: boolean;
    /**
     * When true, drags create a brand-new wall {@link ObstacleDef}
     * (via {@link createCustomWallDef}) instead of picking one from
     * the catalog. The drag's length becomes the new wall's length;
     * {@link customThickness} supplies the perpendicular thickness
     * since a single drag only has one degree of freedom.
     */
    customMode: boolean;
    /** Desired name; sanitized + prefixed with `custom_wall_` on create. */
    customTypeName: string;
    customMaterial: Exclude<WallMaterial, "any">;
    /** Full thickness (not half) of the new wall, in world units. */
    customThickness: number;
    customHealth: number;
    /** When true, forces `destructible: false` regardless of material. */
    customIndestructible: boolean;
    /** When true, wall is short enough that bullets/melee pass over it (bar counters, rails, broken windows). */
    customLowWall: boolean;
    /** Sprite image name; empty = invisible collision-only wall. */
    customSprite: string;
    customSpriteRgb: { r: number; g: number; b: number };
    customSpriteScale: number;
    customSpriteRot: number;
    customSpriteMirrorX: boolean;
    customSpriteMirrorY: boolean;
    /** Optional existing `custom_wall_*` type selected for in-place editing. */
    editingCustomType: string;
    /** Readout: type name of the most recently created custom wall. */
    lastCustomType: string;
}

/**
 * Phase-2 wall authoring tool.
 *
 * Click-drag on the canvas to lay down a wall obstacle. The drag's
 * dominant axis (x vs y) decides ori: 0 if dx ≥ dy and the wall is
 * naturally horizontal at ori=0, else 1 (90°). Drag midpoint becomes
 * the entry's local pos.
 *
 * Mutations write through {@link EditorDisplay.state} so the standard
 * respawn pipeline shows the new wall immediately.
 */
export class WallTool {
    config: WallToolConfig = {
        enabled: false,
        material: "any",
        wallType: "",
        snap: true,
        halfGrid: false,
        autoFit: true,
        customMode: false,
        customTypeName: "",
        customMaterial: "wood",
        customThickness: 1,
        customHealth: 150,
        customIndestructible: false,
        customLowWall: false,
        customSprite: "",
        customSpriteRgb: { r: 255, g: 255, b: 255 },
        customSpriteScale: 0.5,
        customSpriteRot: 0,
        customSpriteMirrorX: false,
        customSpriteMirrorY: false,
        editingCustomType: "",
        lastCustomType: "",
    };

    /** True while the user holds left-mouse over the canvas to drag. */
    private dragging = false;
    /** Drag start in world coords. */
    private dragStart: Vec2 = v2.create(0, 0);
    /** Latest cursor world pos during a drag. */
    private dragEnd: Vec2 = v2.create(0, 0);

    /** Notified on config change so the UI can refresh derived widgets. */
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

    setConfig(patch: Partial<WallToolConfig>) {
        Object.assign(this.config, patch);
        this.notify();
        // Toggle the editor's activeTool when enabled flips.
        if (patch.enabled !== undefined) {
            this.display.activeTool = patch.enabled ? "wall" : "select";
        }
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
     * Choose which wall entry to place for the current drag length.
     * If autoFit is on, picks the catalog entry whose `longExtent*2`
     * is closest to `length`. Otherwise honors `config.wallType`.
     */
    private pickWall(length: number): WallEntry | undefined {
        const candidates = getWallsForMaterial(this.config.material);
        if (candidates.length === 0) return undefined;
        if (!this.config.autoFit) {
            return candidates.find((w) => w.type === this.config.wallType);
        }
        let best = candidates[0];
        let bestDiff = Math.abs(best.longExtent * 2 - length);
        for (const w of candidates) {
            const diff = Math.abs(w.longExtent * 2 - length);
            if (diff < bestDiff) {
                best = w;
                bestDiff = diff;
            }
        }
        return best;
    }

    /**
     * Preview-only stand-in {@link WallEntry} for {@link customMode} —
     * mirrors the geometry {@link createCustomWallDef} will produce for
     * the current drag length, without touching MapObjectDefs.
     */
    private previewCustomWallEntry(length: number): WallEntry {
        const halfLen = length / 2;
        const halfThick = Math.max(this.config.customThickness / 2, 0.05);
        return {
            type: "",
            material: this.config.customMaterial,
            longExtent: halfLen,
            shortExtent: halfThick,
            longAxisIsY: halfThick >= halfLen,
        };
    }

    /**
     * Materializes a new wall {@link ObstacleDef} from the current
     * custom-mode config + drag length, then looks up its freshly
     * rebuilt catalog entry so the normal commit path can place it.
     */
    private commitCustomWall(length: number): WallEntry | undefined {
        const c = this.config;
        const type = createCustomWallDef(this.display.state, {
            typeName: c.customTypeName,
            material: c.customMaterial,
            halfLen: length / 2,
            halfThick: Math.max(c.customThickness / 2, 0.05),
            health: c.customHealth,
            indestructible: c.customIndestructible,
            lowWall: c.customLowWall,
            sprite: c.customSprite.trim(),
            spriteTint:
                (Math.round(c.customSpriteRgb.r) << 16) |
                (Math.round(c.customSpriteRgb.g) << 8) |
                Math.round(c.customSpriteRgb.b),
            spriteScale: c.customSpriteScale,
            spriteRot: c.customSpriteRot,
            spriteMirrorX: c.customSpriteMirrorX,
            spriteMirrorY: c.customSpriteMirrorY,
        });
        if (!type) return undefined;
        c.lastCustomType = type;
        c.editingCustomType = type;
        this.notify();
        return getWallCatalog().find((w) => w.type === type);
    }

    /** Populate the Custom Wall form from an existing wall def for in-place editing. */
    loadCustomWallIntoConfig(type: string): boolean {
        const def = this.display.state.getDef(type) as ObstacleDef | undefined;
        if (!def || def.type !== "obstacle" || !def.isWall) return false;
        const c = this.config;
        c.editingCustomType = type;
        c.customMaterial = (def.material as WallToolConfig["customMaterial"]) || "wood";
        if (def.collision?.type === collider.Type.Aabb) {
            const xExt = (def.collision.max.x - def.collision.min.x) / 2;
            const yExt = (def.collision.max.y - def.collision.min.y) / 2;
            c.customThickness = Number((Math.min(xExt, yExt) * 2).toFixed(2));
        }
        c.customHealth = def.health ?? 150;
        c.customIndestructible = !def.destructible;
        c.customLowWall = (def.height ?? 1) <= LOW_WALL_HEIGHT + 0.01;
        c.customSprite = def.img?.sprite ?? "";
        const tint = def.img?.tint ?? 0xffffff;
        c.customSpriteRgb = {
            r: (tint >> 16) & 0xff,
            g: (tint >> 8) & 0xff,
            b: tint & 0xff,
        };
        c.customSpriteScale = def.img?.scale ?? 0.5;
        c.customSpriteRot = def.img?.rot ?? 0;
        c.customSpriteMirrorX = !!def.img?.mirrorX;
        c.customSpriteMirrorY = !!def.img?.mirrorY;
        this.notify();
        return true;
    }

    /** Apply current Custom Wall settings IN-PLACE to `editingCustomType` (no new file created). */
    applyToEditingCustomWall(overrideLength?: number): boolean {
        const type = this.config.editingCustomType;
        if (!type) return false;
        const existing = this.display.state.getDef(type) as ObstacleDef | undefined;
        if (!existing || existing.type !== "obstacle") return false;

        this.display.state.pushUndo(`Edit custom wall ${type}`);
        const def = this.display.state.claim<ObstacleDef>(type);
        if (!def || def.type !== "obstacle") return false;
        const c = this.config;

        if (def.collision?.type === collider.Type.Aabb) {
            const curX = (def.collision.max.x - def.collision.min.x) / 2;
            const curY = (def.collision.max.y - def.collision.min.y) / 2;
            const halfLen =
                overrideLength !== undefined && overrideLength > 0.1
                    ? overrideLength / 2
                    : Math.max(curX, curY);
            const halfThick = Math.max(c.customThickness / 2, 0.05);
            def.collision = collider.createAabbExtents(
                v2.create(0, 0),
                v2.create(halfLen, halfThick),
            );
        }
        def.material = c.customMaterial;
        def.destructible = !c.customIndestructible;
        def.health = Math.max(1, c.customHealth);
        def.height = c.customLowWall ? LOW_WALL_HEIGHT : 1;
        const tint =
            ((Math.round(c.customSpriteRgb.r) & 0xff) << 16) |
            ((Math.round(c.customSpriteRgb.g) & 0xff) << 8) |
            (Math.round(c.customSpriteRgb.b) & 0xff);
        def.img = c.customSprite.trim()
            ? {
                  sprite: c.customSprite.trim(),
                  scale: c.customSpriteScale,
                  alpha: 1,
                  tint,
                  zIdx: 10,
                  ...(c.customSpriteRot ? { rot: c.customSpriteRot } : {}),
                  ...(c.customSpriteMirrorX ? { mirrorX: true } : {}),
                  ...(c.customSpriteMirrorY ? { mirrorY: true } : {}),
              }
            : {};

        invalidateWallCatalog();
        this.display.state.notify();
        this.notify();
        return true;
    }

    /**
     * Compute placement params for a drag from `start` to `end` using
     * `wall`. Returns world-space pos + ori we'd commit. Returns
     * undefined if the drag is degenerate (zero length).
     */
    private computePlacement(
        wall: WallEntry,
        start: Vec2,
        end: Vec2,
    ): { worldPos: Vec2; ori: number; halfLen: number; halfThick: number } | undefined {
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        if (dx === 0 && dy === 0) return undefined;
        const horizontal = Math.abs(dx) >= Math.abs(dy);

        // Anchor the wall along the dominant axis of the drag, midpoint
        // is the entry pos. For the perpendicular axis we keep the
        // start coord so a wall lies exactly along the user's drag line.
        const worldPos = horizontal
            ? v2.create((start.x + end.x) / 2, start.y)
            : v2.create(start.x, (start.y + end.y) / 2);

        // Decide ori so the wall's long axis aligns with drag direction.
        // long axis at ori=0: if longAxisIsY, that's vertical. ori=1
        // rotates +90°, swapping axes.
        let ori: number;
        if (horizontal) {
            ori = wall.longAxisIsY ? 1 : 0;
        } else {
            ori = wall.longAxisIsY ? 0 : 1;
        }

        return {
            worldPos,
            ori,
            halfLen: wall.longExtent,
            halfThick: wall.shortExtent,
        };
    }

    /** Append the wall entry to the active building's mapObjects. */
    private commit(wall: WallEntry, worldPos: Vec2, ori: number): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const def = this.display.state.claim(ctx.type);
        if (!def || def.type !== "building") return;
        const localPos = inverseAddAdjust(v2.sub(worldPos, ctx.pos), ctx.ori);
        const localOri = (((ori - ctx.ori) % 4) + 4) % 4;
        def.mapObjects.push({
            type: wall.type,
            pos: localPos,
            scale: 1,
            ori: localOri,
        });
        this.display.state.notify();
    }

    update(input: InputHandler): void {
        if (!this.config.enabled) {
            this.dragging = false;
            return;
        }

        const panning = this.display.isPanning || input.keyDown(Key.Space);
        const overUi = this.cursorOverUi(input);
        const worldPos = this.cursorWorld(input);
        const free = input.keyDown(Key.Shift);

        if (!panning && input.mousePressed(MouseButton.Left) && !overUi && worldPos) {
            this.dragging = true;
            this.dragStart = this.snap(worldPos, free);
            this.dragEnd = this.dragStart;
        }

        if (this.dragging) {
            if (worldPos) this.dragEnd = this.snap(worldPos, free);
            if (!input.mouseDown(MouseButton.Left) || panning) {
                const length = v2.length(v2.sub(this.dragEnd, this.dragStart));
                if (!panning && length > 1e-3) {
                    this.display.state.pushUndo(
                        this.config.customMode ? "Create custom wall" : "Place wall",
                    );
                    const wall = this.config.customMode
                        ? this.commitCustomWall(length)
                        : this.pickWall(length);
                    if (wall) {
                        const placement = this.computePlacement(
                            wall,
                            this.dragStart,
                            this.dragEnd,
                        );
                        if (placement) {
                            this.commit(wall, placement.worldPos, placement.ori);
                        }
                    }
                }
                this.dragging = false;
            }
        }

        this.drawPreview();
    }

    private drawPreview(): void {
        if (this.dragging) {
            const length = v2.length(v2.sub(this.dragEnd, this.dragStart));
            const wall = this.config.customMode
                ? this.previewCustomWallEntry(length)
                : this.pickWall(length);
            if (wall) {
                const placement = this.computePlacement(
                    wall,
                    this.dragStart,
                    this.dragEnd,
                );
                if (placement) {
                    // Render translucent sprite ghost during drag
                    if (this.config.customMode && this.config.customSprite.trim()) {
                        const tint =
                            ((Math.round(this.config.customSpriteRgb.r) & 0xff) << 16) |
                            ((Math.round(this.config.customSpriteRgb.g) & 0xff) << 8) |
                            (Math.round(this.config.customSpriteRgb.b) & 0xff);
                        this.display.showGhostSprite({
                            sprite: this.config.customSprite.trim(),
                            worldPos: placement.worldPos,
                            ori: placement.ori,
                            imgRot: this.config.customSpriteRot,
                            scale: this.config.customSpriteScale,
                            tint,
                            alpha: 0.6,
                            mirrorX: this.config.customSpriteMirrorX,
                            mirrorY: this.config.customSpriteMirrorY,
                        });
                    } else if (!this.config.customMode && wall.type) {
                        const wDef = MapObjectDefs[wall.type] as ObstacleDef | undefined;
                        if (wDef?.img?.sprite) {
                            this.display.showGhostSprite({
                                sprite: wDef.img.sprite,
                                worldPos: placement.worldPos,
                                ori: placement.ori,
                                imgRot: wDef.img.rot,
                                scale: wDef.img.scale ?? 0.5,
                                tint: wDef.img.tint ?? 0xffffff,
                                alpha: 0.6,
                                mirrorX: !!wDef.img.mirrorX,
                                mirrorY: !!wDef.img.mirrorY,
                            });
                        }
                    }
                    this.drawWallAabb(
                        placement.worldPos,
                        placement.ori,
                        placement.halfLen,
                        placement.halfThick,
                        wall.longAxisIsY,
                        PREVIEW_COLOR,
                    );
                }
            }
            editorOverlay.addLine(this.dragStart, this.dragEnd, PREVIEW_COLOR, 2);
        }

        const activeLayer = this.display.getActiveGameLayer();
        for (const o of this.display.map.m_obstaclePool.m_getPool()) {
            if (o.active && o.isWall && o.collider && o.layer === activeLayer) {
                editorOverlay.addCollider(o.collider, COMMITTED_COLOR, 0, 1.5, 0.85);
            }
        }
    }

    private drawWallAabb(
        worldPos: Vec2,
        ori: number,
        halfLen: number,
        halfThick: number,
        longAxisIsY: boolean,
        color: number,
    ): void {
        const localHalfX = longAxisIsY ? halfThick : halfLen;
        const localHalfY = longAxisIsY ? halfLen : halfThick;
        const swap = ori % 2 === 1;
        const worldHalfX = swap ? localHalfY : localHalfX;
        const worldHalfY = swap ? localHalfX : localHalfY;
        editorOverlay.addAabb(
            v2.create(worldPos.x - worldHalfX, worldPos.y - worldHalfY),
            v2.create(worldPos.x + worldHalfX, worldPos.y + worldHalfY),
            color,
            0.15,
            2,
        );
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
