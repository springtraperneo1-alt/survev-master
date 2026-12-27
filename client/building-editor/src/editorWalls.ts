import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type { ObstacleDef } from "../../../shared/defs/mapObjectsTyping";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { debugLines } from "../../src/debug/debugLines";
import { type InputHandler, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import { inverseAddAdjust } from "./editorState";

const SNAP_STEP = 0.5;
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
 * `longExtent` is the larger of the two AABB extents â€” it determines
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

export interface WallToolConfig {
    enabled: boolean;
    material: WallMaterial;
    /** Wall type to use when {@link autoFit} is false. */
    wallType: string;
    /** When true, snap drag endpoints to {@link SNAP_STEP}. */
    snap: boolean;
    /**
     * When true, ignore {@link wallType} and pick the wall of the
     * current material whose `longExtent * 2` best matches the drag
     * length. Snaps to the catalog rather than a continuous scale â€”
     * keeps the placed obstacle at scale=1 so future re-placements
     * produce identical geometry to authored buildings.
     */
    autoFit: boolean;
}

/**
 * Phase-2 wall authoring tool.
 *
 * Click-drag on the canvas to lay down a wall obstacle. The drag's
 * dominant axis (x vs y) decides ori: 0 if dx â‰¥ dy and the wall is
 * naturally horizontal at ori=0, else 1 (90Â°). Drag midpoint becomes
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
        autoFit: true,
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

    private snap(v: Vec2): Vec2 {
        if (!this.config.snap) return v2.copy(v);
        return v2.create(
            Math.round(v.x / SNAP_STEP) * SNAP_STEP,
            Math.round(v.y / SNAP_STEP) * SNAP_STEP,
        );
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
        // rotates +90Â°, swapping axes.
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
        // Wall ori is *building-local* â€” undo the parent ori the
        // standard spawn path will re-apply via (child.ori + ori) % 4.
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

        const overUi = this.cursorOverUi(input);
        const worldPos = this.cursorWorld(input);

        if (input.mousePressed(MouseButton.Left) && !overUi && worldPos) {
            this.dragging = true;
            this.dragStart = this.snap(worldPos);
            this.dragEnd = this.dragStart;
        }

        if (this.dragging) {
            if (worldPos) this.dragEnd = this.snap(worldPos);
            if (!input.mouseDown(MouseButton.Left)) {
                // Release: commit if the drag has a non-zero length.
                const length = v2.length(v2.sub(this.dragEnd, this.dragStart));
                if (length > 1e-3) {
                    const wall = this.pickWall(length);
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
        // Live preview while dragging.
        if (this.dragging) {
            const length = v2.length(v2.sub(this.dragEnd, this.dragStart));
            const wall = this.pickWall(length);
            if (wall) {
                const placement = this.computePlacement(
                    wall,
                    this.dragStart,
                    this.dragEnd,
                );
                if (placement) {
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
            // Always draw the drag line itself for clarity.
            debugLines.addLine(this.dragStart, this.dragEnd, PREVIEW_COLOR);
        }

        // Outline every existing wall on the active building so the
        // user can see the layout while planning. Cheap because walls
        // are sparse and debugLines is just lines.
        for (const o of this.display.map.m_obstaclePool.m_getPool()) {
            if (o.active && o.isWall && o.collider) {
                debugLines.addCollider(o.collider, COMMITTED_COLOR, 0);
            }
        }
    }

    /** Draw a wall AABB at `worldPos`, rotated by `ori` (radians math). */
    private drawWallAabb(
        worldPos: Vec2,
        ori: number,
        halfLen: number,
        halfThick: number,
        longAxisIsY: boolean,
        color: number,
    ): void {
        // The wall's local AABB at ori=0 has extents (halfX, halfY)
        // where the longer side is the long axis. After applying ori
        // (90Â° steps) via math.addAdjust, even/odd ori swap which world
        // axis is long.
        const localHalfX = longAxisIsY ? halfThick : halfLen;
        const localHalfY = longAxisIsY ? halfLen : halfThick;
        const swap = ori % 2 === 1;
        const worldHalfX = swap ? localHalfY : localHalfX;
        const worldHalfY = swap ? localHalfX : localHalfY;
        debugLines.addAabb(
            v2.create(worldPos.x - worldHalfX, worldPos.y - worldHalfY),
            v2.create(worldPos.x + worldHalfX, worldPos.y + worldHalfY),
            color,
            0,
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
        if (el.id === "cvs") return false;
        return !!el.closest("#editor-ui");
    }
}

// Suppress unused-import warning for `math` when tree-shaken.
void math;
