import type { AABB, Collider } from "../../../shared/utils/coldet";
import { coldet } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import {
    type AabbHandle,
    applyAabbHandleDrag,
    drawAabbHandles,
    hitTestAabbHandles,
} from "./editorHandles";
import { editorOverlay } from "./editorOverlay";
import { inverseAddAdjust } from "./editorState";
import type { BuildingDef, FloorImage } from "../../../shared/defs/mapObjectsTyping";

const PREVIEW_COLOR = 0x66ffaa;
const SELECTED_COLOR = 0xffff00;
const FLOOR_COLOR = 0xffcc66;
const CEILING_IN_COLOR = 0xffff44;
const CEILING_OUT_COLOR = 0xff8844;
const CEILING_INACTIVE_COLOR = 0x888888;
const MAPOBST_COLOR = 0xff66ff;

export type PainterTarget = "floor" | "ceiling" | "mapObst";

type CeilingSectionDef = {
    zoomRegions: BuildingDef["ceiling"]["zoomRegions"];
    imgs: FloorImage[];
    vision?: BuildingDef["ceiling"]["vision"];
};

/**
 * Resolves which `{zoomRegions, imgs}` bucket a ceiling edit targets:
 * `groupIdx < 0` is the default/top-level `def.ceiling`, otherwise
 * `def.ceiling.groups[groupIdx]` (an independently-faded "room" — see
 * `shared/defs/types/building.ts`). Read-only: returns undefined if the
 * group doesn't exist yet rather than creating one.
 */
export function getCeilingSection(
    def: BuildingDef,
    groupIdx: number,
): CeilingSectionDef | undefined {
    if (groupIdx < 0) return def.ceiling;
    return def.ceiling.groups?.[groupIdx];
}

/** Same as {@link getCeilingSection}, but creates every group up to
 *  `groupIdx` (as empty `{zoomRegions: [], imgs: []}`) if missing. */
export function ensureCeilingSection(
    def: BuildingDef,
    groupIdx: number,
): CeilingSectionDef {
    if (groupIdx < 0) return def.ceiling;
    def.ceiling.groups ??= [];
    while (def.ceiling.groups.length <= groupIdx) {
        def.ceiling.groups.push({ zoomRegions: [], imgs: [] });
    }
    return def.ceiling.groups[groupIdx];
}

/**
 * Curated list of surface type strings that show up across the
 * authored buildings (concrete/wood/container/grass/...). Free-form
 * input is also allowed via the Custom field — these just save typing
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
     *  that band — matches how authored ceilings are typically built. */
    ceilingZoomOutPadding: number;
    /** Optional explicit zoom value. 0 = omit (use map default). */
    ceilingZoom: number;
    /** When true, writes `noZoom: true` and skips zoomIn/zoomOut. */
    ceilingNoZoom: boolean;
    /** -1 = default/top-level `def.ceiling`; 0+ = `def.ceiling.groups[n]`,
     *  an independently-faded ceiling "room" within the same building. */
    ceilingGroupIdx: number;

    /** Show overlay of all existing rects of `target`. */
    showExisting: boolean;
}

/**
 * Phase-4 rect painter — drag a rectangle on the canvas and append
 * it to the active building's `floor.surfaces[*]`,
 * `ceiling.zoomRegions[]`, or `mapObstacleBounds[]`.
 *
 * The painter writes building-LOCAL AABBs (pre-rotation). When
 * drawing existing rects we transform their corners through the
 * building's spawn pos/ori so the visualization sits in world space
 * the user is looking at. Because building ori is always a multiple
 * of 90°, the result remains axis-aligned and we just re-min/max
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
        ceilingGroupIdx: -1,
        showExisting: false,
    };

    private dragging = false;
    private dragStart: Vec2 = v2.create(0, 0);
    private dragEnd: Vec2 = v2.create(0, 0);

    // Selected existing rect for direct move/resize/delete
    private selectedRect:
        | { target: "floor"; surfaceIdx: number; rectIdx: number }
        | { target: "ceiling"; groupIdx: number; regionIdx: number }
        | { target: "mapObst"; rectIdx: number }
        | null = null;
    private editMode: "none" | "move" | Exclude<AabbHandle, "move"> = "none";
    private editStartWorldAabb: AABB | null = null;
    private editDragAnchor: Vec2 = v2.create(0, 0);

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
        if (patch.target !== undefined && patch.target !== this.config.target) {
            this.selectedRect = null;
            this.editMode = "none";
        }
        Object.assign(this.config, patch);
        this.notify();
        if (patch.enabled !== undefined) {
            this.display.activeTool = patch.enabled ? "paint" : "select";
            if (!patch.enabled) {
                this.selectedRect = null;
                this.editMode = "none";
            }
        }
    }

    private snap(v: Vec2, forceFree = false): Vec2 {
        if (!this.config.snap || forceFree) return v2.copy(v);
        return this.display.snapPos(v);
    }

    /** World-space AABB from the two drag corners (already snapped). */
    private worldAabb(a: Vec2, b: Vec2): AABB {
        return collider.createAabb(
            v2.create(Math.min(a.x, b.x), Math.min(a.y, b.y)),
            v2.create(Math.max(a.x, b.x), Math.max(a.y, b.y)),
        );
    }

    /** World AABB → building-local AABB. */
    private worldAabbToLocal(world: AABB, ctx: { pos: Vec2; ori: number }): AABB {
        const a = inverseAddAdjust(v2.sub(world.min, ctx.pos), ctx.ori);
        const b = inverseAddAdjust(v2.sub(world.max, ctx.pos), ctx.ori);
        return collider.createAabb(
            v2.create(Math.min(a.x, b.x), Math.min(a.y, b.y)),
            v2.create(Math.max(a.x, b.x), Math.max(a.y, b.y)),
        );
    }

    /** Building-local AABB → world AABB (for overlay rendering). */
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
        this.display.state.pushUndo(`Paint ${this.config.target} rect`);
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
                ensureCeilingSection(def, this.config.ceilingGroupIdx).zoomRegions.push(
                    region,
                );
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

    private getSelectedWorldAabb(
        def: BuildingDef,
        ctx: { pos: Vec2; ori: number },
    ): AABB | undefined {
        const s = this.selectedRect;
        if (!s || s.target !== this.config.target) return undefined;
        if (s.target === "floor") {
            const c = def.floor.surfaces[s.surfaceIdx]?.collision[s.rectIdx];
            if (!c || c.type !== collider.Type.Aabb) return undefined;
            return this.localAabbToWorld(c, ctx);
        }
        if (s.target === "ceiling") {
            const sec = getCeilingSection(def, s.groupIdx);
            const r = sec?.zoomRegions[s.regionIdx];
            if (!r?.zoomIn) return undefined;
            return this.localAabbToWorld(r.zoomIn, ctx);
        }
        const c = def.mapObstacleBounds?.[s.rectIdx];
        if (!c || c.type !== collider.Type.Aabb) return undefined;
        return this.localAabbToWorld(c, ctx);
    }

    private setSelectedWorldAabb(
        def: BuildingDef,
        ctx: { pos: Vec2; ori: number },
        world: AABB,
    ): void {
        const s = this.selectedRect;
        if (!s || s.target !== this.config.target) return;
        const local = this.worldAabbToLocal(world, ctx);
        if (s.target === "floor") {
            const arr = def.floor.surfaces[s.surfaceIdx]?.collision;
            if (arr && arr[s.rectIdx]) arr[s.rectIdx] = local;
        } else if (s.target === "ceiling") {
            const sec = getCeilingSection(def, s.groupIdx);
            const reg = sec?.zoomRegions[s.regionIdx];
            if (reg) {
                reg.zoomIn = local;
                if (reg.zoomOut && !reg.noZoom) {
                    reg.zoomOut = this.inflateAabb(local, this.config.ceilingZoomOutPadding);
                }
            }
        } else if (def.mapObstacleBounds && def.mapObstacleBounds[s.rectIdx]) {
            def.mapObstacleBounds[s.rectIdx] = local;
        }
    }

    private hitTestExistingRect(
        def: BuildingDef,
        ctx: { pos: Vec2; ori: number },
        worldPos: Vec2,
    ): typeof this.selectedRect {
        let best: typeof this.selectedRect = null;
        let bestArea = Infinity;
        const check = (w: AABB, candidate: NonNullable<typeof this.selectedRect>) => {
            if (!coldet.testPointAabb(worldPos, w.min, w.max)) return;
            const area = (w.max.x - w.min.x) * (w.max.y - w.min.y);
            if (area < bestArea) {
                bestArea = area;
                best = candidate;
            }
        };

        if (this.config.target === "floor") {
            for (let si = 0; si < def.floor.surfaces.length; si++) {
                const cols = def.floor.surfaces[si].collision;
                for (let ri = 0; ri < cols.length; ri++) {
                    const c = cols[ri];
                    if (c.type !== collider.Type.Aabb) continue;
                    check(this.localAabbToWorld(c, ctx), {
                        target: "floor",
                        surfaceIdx: si,
                        rectIdx: ri,
                    });
                }
            }
        } else if (this.config.target === "ceiling") {
            const sec = getCeilingSection(def, this.config.ceilingGroupIdx);
            if (sec) {
                for (let ri = 0; ri < sec.zoomRegions.length; ri++) {
                    const z = sec.zoomRegions[ri].zoomIn;
                    if (!z) continue;
                    check(this.localAabbToWorld(z, ctx), {
                        target: "ceiling",
                        groupIdx: this.config.ceilingGroupIdx,
                        regionIdx: ri,
                    });
                }
            }
        } else {
            const bounds = def.mapObstacleBounds ?? [];
            for (let ri = 0; ri < bounds.length; ri++) {
                const c = bounds[ri];
                if (c.type !== collider.Type.Aabb) continue;
                check(this.localAabbToWorld(c, ctx), { target: "mapObst", rectIdx: ri });
            }
        }
        return best;
    }

    private deleteSelectedRect(): void {
        const s = this.selectedRect;
        const ctx = this.display.getActiveBuildingContext();
        if (!s || !ctx) return;
        this.display.state.pushUndo(`Delete ${s.target} rect`);
        const def = this.display.state.claim<BuildingDef>(ctx.type);
        if (!def || def.type !== "building") return;
        if (s.target === "floor") {
            const surf = def.floor.surfaces[s.surfaceIdx];
            if (surf) {
                surf.collision.splice(s.rectIdx, 1);
                if (surf.collision.length === 0) def.floor.surfaces.splice(s.surfaceIdx, 1);
            }
        } else if (s.target === "ceiling") {
            getCeilingSection(def, s.groupIdx)?.zoomRegions.splice(s.regionIdx, 1);
        } else {
            def.mapObstacleBounds?.splice(s.rectIdx, 1);
        }
        this.selectedRect = null;
        this.editMode = "none";
        this.display.state.notify();
    }

    update(input: InputHandler): void {
        const isActive = this.display.activeTool === "paint" && this.config.enabled;
        const panning = this.display.isPanning || input.keyDown(Key.Space);
        const overUi = this.cursorOverUi(input);
        const worldPos = this.cursorWorld(input);
        const free = input.keyDown(Key.Shift);
        const ctx = this.display.getActiveBuildingContext();
        const readDef = ctx ? this.display.state.getDef(ctx.type) : undefined;

        if (isActive && !panning && ctx && readDef?.type === "building") {
            if (input.mousePressed(MouseButton.Left) && !overUi && worldPos) {
                // 1. Check resize handles on currently selected rect
                const selAabb = this.getSelectedWorldAabb(readDef, ctx);
                const handle = selAabb
                    ? hitTestAabbHandles(selAabb, worldPos, this.display.camera)
                    : null;
                if (handle && selAabb) {
                    this.display.state.pushUndo(`Resize ${this.config.target} rect`);
                    this.editMode = handle;
                    this.editStartWorldAabb = selAabb;
                } else {
                    // 2. Check clicking inside an existing rect (unless Alt is held to paint over)
                    const hit = input.keyDown(Key.Alt)
                        ? null
                        : this.hitTestExistingRect(readDef, ctx, worldPos);
                    if (hit) {
                        this.selectedRect = hit;
                        const hitAabb = this.getSelectedWorldAabb(readDef, ctx);
                        if (hitAabb) {
                            this.display.state.pushUndo(`Move ${this.config.target} rect`);
                            this.editMode = "move";
                            this.editStartWorldAabb = hitAabb;
                            this.editDragAnchor = v2.copy(worldPos);
                        }
                    } else {
                        // 3. Empty space → start painting a brand-new rect
                        this.selectedRect = null;
                        this.editMode = "none";
                        this.dragging = true;
                        this.dragStart = this.snap(worldPos, free);
                        this.dragEnd = this.dragStart;
                    }
                }
            }

            if (this.editMode !== "none" && this.editStartWorldAabb) {
                if (!input.mouseDown(MouseButton.Left)) {
                    this.editMode = "none";
                    this.editStartWorldAabb = null;
                    this.display.state.notify();
                } else if (worldPos) {
                    const claimed = this.display.state.claim<BuildingDef>(ctx.type);
                    if (claimed?.type === "building") {
                        let nextWorld: AABB;
                        if (this.editMode === "move") {
                            const rawDelta = v2.sub(worldPos, this.editDragAnchor);
                            const d = this.snap(rawDelta, free);
                            nextWorld = collider.createAabb(
                                v2.add(this.editStartWorldAabb.min, d),
                                v2.add(this.editStartWorldAabb.max, d),
                            );
                        } else {
                            nextWorld = applyAabbHandleDrag(
                                this.editStartWorldAabb,
                                this.editMode,
                                this.snap(worldPos, free),
                            );
                        }
                        this.setSelectedWorldAabb(claimed, ctx, nextWorld);
                    }
                }
            } else if (this.dragging) {
                if (worldPos) this.dragEnd = this.snap(worldPos, free);
                if (!input.mouseDown(MouseButton.Left)) {
                    const aabb = this.worldAabb(this.dragStart, this.dragEnd);
                    const w = aabb.max.x - aabb.min.x;
                    const h = aabb.max.y - aabb.min.y;
                    if (w > 1e-3 && h > 1e-3) this.commit(aabb);
                    this.dragging = false;
                }
            }

            // Delete / Escape hotkeys for selected rect
            const activeEl = document.activeElement;
            const focusedInput =
                activeEl instanceof HTMLInputElement ||
                activeEl instanceof HTMLTextAreaElement ||
                activeEl instanceof HTMLSelectElement;
            if (!focusedInput) {
                if (input.keyPressed(Key.Escape)) {
                    this.selectedRect = null;
                    this.editMode = "none";
                }
                if (
                    (input.keyPressed(46) || input.keyPressed(Key.Backspace)) &&
                    this.selectedRect
                ) {
                    this.deleteSelectedRect();
                }
            }
        } else {
            this.dragging = false;
            this.editMode = "none";
        }

        if (this.dragging) {
            const aabb = this.worldAabb(this.dragStart, this.dragEnd);
            editorOverlay.addAabb(aabb.min, aabb.max, PREVIEW_COLOR, 0.15, 2);
        }

        if (isActive || this.config.showExisting) this.drawExisting(isActive);
    }

    private drawExisting(drawHandles = false): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const def = this.display.state.getDef(ctx.type);
        if (!def || def.type !== "building") return;

        const target = this.config.target;
        if (target === "floor") {
            for (let si = 0; si < def.floor.surfaces.length; si++) {
                const surface = def.floor.surfaces[si];
                for (let ri = 0; ri < surface.collision.length; ri++) {
                    const c = surface.collision[ri];
                    if (c.type !== collider.Type.Aabb) continue;
                    const w = this.localAabbToWorld(c, ctx);
                    const isSel =
                        this.selectedRect?.target === "floor" &&
                        this.selectedRect.surfaceIdx === si &&
                        this.selectedRect.rectIdx === ri;
                    editorOverlay.addAabb(
                        w.min,
                        w.max,
                        isSel ? SELECTED_COLOR : FLOOR_COLOR,
                        isSel ? 0.16 : 0.08,
                        isSel ? 2 : 1.5,
                    );
                    if (isSel && drawHandles) {
                        drawAabbHandles(
                            w,
                            this.display.camera,
                            this.editMode !== "none" ? this.editMode : null,
                        );
                    }
                }
            }
        } else if (target === "ceiling") {
            const sections: Array<{
                section: CeilingSectionDef;
                groupIdx: number;
                active: boolean;
            }> = [
                {
                    section: def.ceiling,
                    groupIdx: -1,
                    active: this.config.ceilingGroupIdx < 0,
                },
                ...(def.ceiling.groups ?? []).map((g, i) => ({
                    section: g,
                    groupIdx: i,
                    active: this.config.ceilingGroupIdx === i,
                })),
            ];
            for (const { section, groupIdx, active } of sections) {
                const inColor = active ? CEILING_IN_COLOR : CEILING_INACTIVE_COLOR;
                const outColor = active ? CEILING_OUT_COLOR : CEILING_INACTIVE_COLOR;
                for (let ri = 0; ri < section.zoomRegions.length; ri++) {
                    const region = section.zoomRegions[ri];
                    const isSel =
                        this.selectedRect?.target === "ceiling" &&
                        this.selectedRect.groupIdx === groupIdx &&
                        this.selectedRect.regionIdx === ri;
                    if (region.zoomIn) {
                        const w = this.localAabbToWorld(region.zoomIn, ctx);
                        editorOverlay.addAabb(
                            w.min,
                            w.max,
                            isSel ? SELECTED_COLOR : inColor,
                            isSel ? 0.18 : active ? 0.1 : 0.03,
                            isSel ? 2 : 1.5,
                        );
                        if (isSel && drawHandles) {
                            drawAabbHandles(
                                w,
                                this.display.camera,
                                this.editMode !== "none" ? this.editMode : null,
                            );
                        }
                    }
                    if (region.zoomOut) {
                        const w = this.localAabbToWorld(region.zoomOut, ctx);
                        editorOverlay.addAabb(w.min, w.max, outColor, 0, 1);
                    }
                }
            }
        } else if (target === "mapObst") {
            const bounds = def.mapObstacleBounds ?? [];
            for (let ri = 0; ri < bounds.length; ri++) {
                const c = bounds[ri];
                if (c.type !== collider.Type.Aabb) {
                    this.drawTransformedCollider(c, ctx, MAPOBST_COLOR, 0.08);
                    continue;
                }
                const w = this.localAabbToWorld(c, ctx);
                const isSel =
                    this.selectedRect?.target === "mapObst" &&
                    this.selectedRect.rectIdx === ri;
                editorOverlay.addAabb(
                    w.min,
                    w.max,
                    isSel ? SELECTED_COLOR : MAPOBST_COLOR,
                    isSel ? 0.18 : 0.08,
                    isSel ? 2 : 1.5,
                );
                if (isSel && drawHandles) {
                    drawAabbHandles(
                        w,
                        this.display.camera,
                        this.editMode !== "none" ? this.editMode : null,
                    );
                }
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
            editorOverlay.addAabb(w.min, w.max, color, fill, 1.5);
        } else if (c.type === collider.Type.Circle) {
            const worldPos = math.addAdjust(ctx.pos, c.pos, ctx.ori);
            editorOverlay.addCircle(worldPos, c.rad, color, fill, 1.5);
        }
    }

    /**
     * Drop the most-recently appended entry of the active target.
     * Used by the tab UI's Undo button — simpler than wiring a full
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
                getCeilingSection(def, this.config.ceilingGroupIdx)?.zoomRegions.pop();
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
        return el.id !== "cvs";
    }
}
