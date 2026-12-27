import type { AABB, Collider } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { debugLines } from "../../src/debug/debugLines";
import { type InputHandler, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import { inverseAddAdjust } from "./editorState";

const SNAP_STEP = 0.5;

const PREVIEW_COLOR = 0x66ffaa;
const FLOOR_COLOR = 0xffcc66;
const CEILING_IN_COLOR = 0xffff44;
const CEILING_OUT_COLOR = 0xff8844;
const MAPOBST_COLOR = 0xff66ff;

export type PainterTarget = "floor" | "ceiling" | "mapObst";

/**
 * Curated list of surface type strings that show up across the
 * authored buildings (concrete/wood/container/grass/...). Free-form
 * input is also allowed via the Custom field â€” these just save typing
 * for the common cases.
 */
export const COMMON_SURFACE_TYPES = [
    "container",
    "concrete",
    "wood",
    "metal",
    "tile",
    "stone",
    "carpet",
    "grass",
    "sand",
    "snow",
    "asphalt",
    "brick",
    "water",
] as const;

export interface PainterToolConfig {
    enabled: boolean;
    target: PainterTarget;

    /** Snap drag corners to {@link SNAP_STEP} when true. */
    snap: boolean;

    /* ----- Floor target ----- */
    /** Surface type to write into `floor.surfaces[*].type`. */
    surfaceType: string;
    /** Mirrored to `floor.surfaces[*].data.isBright` when set. */
    surfaceIsBright: boolean;

    /* ----- Ceiling target ----- */
    /** zoomIn AABB drag radius is the user's drag. zoomOut is zoomIn
     *  inflated by this many world units so the ceiling fades over
     *  that band â€” matches how authored ceilings are typically built. */
    ceilingZoomOutPadding: number;
    /** Optional explicit zoom value. 0 = omit (use map default). */
    ceilingZoom: number;
    /** When true, writes `noZoom: true` and skips zoomIn/zoomOut. */
    ceilingNoZoom: boolean;

    /** Show overlay of all existing rects of `target`. */
    showExisting: boolean;
}

/**
 * Phase-4 rect painter â€” drag a rectangle on the canvas and append
 * it to the active building's `floor.surfaces[*]`,
 * `ceiling.zoomRegions[]`, or `mapObstacleBounds[]`.
 *
 * The painter writes building-LOCAL AABBs (pre-rotation). When
 * drawing existing rects we transform their corners through the
 * building's spawn pos/ori so the visualization sits in world space
 * the user is looking at. Because building ori is always a multiple
 * of 90Â°, the result remains axis-aligned and we just re-min/max
 * the transformed corners.
 */
export class PainterTool {
    config: PainterToolConfig = {
        enabled: false,
        target: "floor",
        snap: true,
        surfaceType: "concrete",
        surfaceIsBright: false,
        ceilingZoomOutPadding: 2,
        ceilingZoom: 0,
        ceilingNoZoom: false,
        showExisting: true,
    };

    private dragging = false;
    private dragStart: Vec2 = v2.create(0, 0);
    private dragEnd: Vec2 = v2.create(0, 0);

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

    setConfig(patch: Partial<PainterToolConfig>) {
        Object.assign(this.config, patch);
        this.notify();
        if (patch.enabled !== undefined) {
            this.display.activeTool = patch.enabled ? "paint" : "select";
        }
    }

    private snap(v: Vec2): Vec2 {
        if (!this.config.snap) return v2.copy(v);
        return v2.create(
            Math.round(v.x / SNAP_STEP) * SNAP_STEP,
            Math.round(v.y / SNAP_STEP) * SNAP_STEP,
        );
    }

    /** World-space AABB from the two drag corners (already snapped). */
    private worldAabb(a: Vec2, b: Vec2): AABB {
        return collider.createAabb(
            v2.create(Math.min(a.x, b.x), Math.min(a.y, b.y)),
            v2.create(Math.max(a.x, b.x), Math.max(a.y, b.y)),
        );
    }

    /** World AABB â†’ building-local AABB. */
    private worldAabbToLocal(world: AABB, ctx: { pos: Vec2; ori: number }): AABB {
        const a = inverseAddAdjust(v2.sub(world.min, ctx.pos), ctx.ori);
        const b = inverseAddAdjust(v2.sub(world.max, ctx.pos), ctx.ori);
        return collider.createAabb(
            v2.create(Math.min(a.x, b.x), Math.min(a.y, b.y)),
            v2.create(Math.max(a.x, b.x), Math.max(a.y, b.y)),
        );
    }

    /** Building-local AABB â†’ world AABB (for overlay rendering). */
    private localAabbToWorld(local: AABB, ctx: { pos: Vec2; ori: number }): AABB {
        const a = math.addAdjust(ctx.pos, local.min, ctx.ori);
        const b = math.addAdjust(ctx.pos, local.max, ctx.ori);
        return collider.createAabb(
            v2.create(Math.min(a.x, b.x), Math.min(a.y, b.y)),
            v2.create(Math.max(a.x, b.x), Math.max(a.y, b.y)),
        );
    }

    /** Inflate an AABB by `pad` units on every side. */
    private inflateAabb(a: AABB, pad: number): AABB {
        return collider.createAabb(
            v2.create(a.min.x - pad, a.min.y - pad),
            v2.create(a.max.x + pad, a.max.y + pad),
        );
    }

    private commit(worldAabb: AABB): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const def = this.display.state.claim(ctx.type);
        if (!def || def.type !== "building") return;

        const localAabb = this.worldAabbToLocal(worldAabb, ctx);

        switch (this.config.target) {
            case "floor": {
                // Group with an existing surface of the same type +
                // isBright flag if one exists; matches how authored
                // floors collapse multiple rects under one entry.
                const surfaces = def.floor.surfaces;
                const existing = surfaces.find(
                    (s) =>
                        s.type === this.config.surfaceType &&
                        !!s.data?.isBright === this.config.surfaceIsBright,
                );
                if (existing) {
                    existing.collision.push(localAabb);
                } else {
                    surfaces.push({
                        type: this.config.surfaceType,
                        collision: [localAabb],
                        ...(this.config.surfaceIsBright
                            ? { data: { isBright: true } }
                            : {}),
                    });
                }
                break;
            }
            case "ceiling": {
                const region: {
                    zoomIn?: AABB;
                    zoomOut?: AABB;
                    zoom?: number;
                    noZoom?: boolean;
                } = {};
                if (this.config.ceilingNoZoom) {
                    region.noZoom = true;
                    region.zoomIn = localAabb;
                } else {
                    region.zoomIn = localAabb;
                    region.zoomOut = this.inflateAabb(
                        localAabb,
                        this.config.ceilingZoomOutPadding,
                    );
                    if (this.config.ceilingZoom > 0) {
                        region.zoom = this.config.ceilingZoom;
                    }
                }
                def.ceiling.zoomRegions.push(region);
                break;
            }
            case "mapObst": {
                if (!def.mapObstacleBounds) def.mapObstacleBounds = [];
                def.mapObstacleBounds.push(localAabb);
                break;
            }
        }
        this.display.state.notify();
    }

    update(input: InputHandler): void {
        const isActive = this.display.activeTool === "paint" && this.config.enabled;
        const overUi = this.cursorOverUi(input);
        const worldPos = this.cursorWorld(input);

        if (isActive) {
            if (input.mousePressed(MouseButton.Left) && !overUi && worldPos) {
                this.dragging = true;
                this.dragStart = this.snap(worldPos);
                this.dragEnd = this.dragStart;
            }
            if (this.dragging) {
                if (worldPos) this.dragEnd = this.snap(worldPos);
                if (!input.mouseDown(MouseButton.Left)) {
                    const aabb = this.worldAabb(this.dragStart, this.dragEnd);
                    const w = aabb.max.x - aabb.min.x;
                    const h = aabb.max.y - aabb.min.y;
                    if (w > 1e-3 && h > 1e-3) this.commit(aabb);
                    this.dragging = false;
                }
            }
        } else {
            this.dragging = false;
        }

        // Live preview while dragging.
        if (this.dragging) {
            const aabb = this.worldAabb(this.dragStart, this.dragEnd);
            debugLines.addAabb(aabb.min, aabb.max, PREVIEW_COLOR, 0.15);
        }

        // Existing-rects overlay always drawn when toggled (even
        // outside the painter mode), so the user can see what's there
        // while editing with another tool.
        if (this.config.showExisting) this.drawExisting();
    }

    private drawExisting(): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const def = this.display.state.getDef(ctx.type);
        if (!def || def.type !== "building") return;

        const target = this.config.target;
        if (target === "floor") {
            for (const surface of def.floor.surfaces) {
                for (const c of surface.collision) {
                    if (c.type !== collider.Type.Aabb) continue;
                    const w = this.localAabbToWorld(c, ctx);
                    debugLines.addAabb(w.min, w.max, FLOOR_COLOR, 0.08);
                }
            }
        } else if (target === "ceiling") {
            for (const region of def.ceiling.zoomRegions) {
                if (region.zoomIn) {
                    const w = this.localAabbToWorld(region.zoomIn, ctx);
                    debugLines.addAabb(w.min, w.max, CEILING_IN_COLOR, 0.1);
                }
                if (region.zoomOut) {
                    const w = this.localAabbToWorld(region.zoomOut, ctx);
                    debugLines.addAabb(w.min, w.max, CEILING_OUT_COLOR, 0);
                }
            }
        } else if (target === "mapObst") {
            const bounds = def.mapObstacleBounds ?? [];
            for (const c of bounds) {
                if (c.type !== collider.Type.Aabb) {
                    // Non-AABB entries (rare) â€” render via the generic
                    // collider helper so circles still show.
                    this.drawTransformedCollider(c, ctx, MAPOBST_COLOR, 0.08);
                    continue;
                }
                const w = this.localAabbToWorld(c, ctx);
                debugLines.addAabb(w.min, w.max, MAPOBST_COLOR, 0.08);
            }
        }
    }

    private drawTransformedCollider(
        c: Collider,
        ctx: { pos: Vec2; ori: number },
        color: number,
        fill: number,
    ): void {
        if (c.type === collider.Type.Aabb) {
            const w = this.localAabbToWorld(c, ctx);
            debugLines.addAabb(w.min, w.max, color, fill);
        } else if (c.type === collider.Type.Circle) {
            const worldPos = math.addAdjust(ctx.pos, c.pos, ctx.ori);
            debugLines.addCircle(worldPos, c.rad, color, fill);
        }
    }

    /**
     * Drop the most-recently appended entry of the active target.
     * Used by the tab UI's Undo button â€” simpler than wiring a full
     * undo stack and matches the user's mental model since painting
     * is fundamentally append-only.
     */
    undoLast(): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const def = this.display.state.claim(ctx.type);
        if (!def || def.type !== "building") return;

        switch (this.config.target) {
            case "floor": {
                // Pop the most recently appended *collision* rect off
                // the most recently touched surface. If a surface ends
                // up with no rects, drop the surface entry too.
                const surfaces = def.floor.surfaces;
                for (let i = surfaces.length - 1; i >= 0; i--) {
                    const s = surfaces[i];
                    if (s.collision.length > 0) {
                        s.collision.pop();
                        if (s.collision.length === 0) surfaces.splice(i, 1);
                        break;
                    }
                }
                break;
            }
            case "ceiling":
                def.ceiling.zoomRegions.pop();
                break;
            case "mapObst":
                def.mapObstacleBounds?.pop();
                break;
        }
        this.display.state.notify();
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
