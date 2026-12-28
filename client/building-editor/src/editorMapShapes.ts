import type { AABB, Circle, Collider } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import {
    type AabbHandle,
    applyAabbHandleDrag,
    computeCircleRadiusFromDrag,
    drawAabbHandles,
    drawCircleHandles,
    hitTestAabbHandles,
    hitTestCircleRadiusHandle,
} from "./editorHandles";
import { editorOverlay } from "./editorOverlay";
import { inverseAddAdjust } from "./editorState";

const PREVIEW_COLOR = 0x00ffff;
const HOVER_COLOR = 0xffff00;
const SELECTED_COLOR = 0xff4400;
const EXISTING_FILL = 0.55;
/** Fraction of full brightness for the existing-shape fill (outline stays true color). */
const EXISTING_FILL_DARKEN = 0.55;

export interface MapShapesConfig {
    enabled: boolean;
    shapeType: "circle" | "aabb" | "hexagon" | "octagon";
    /** Color for new shapes + "apply to selected" action. 0–255 per channel. */
    colorRgb: { r: number; g: number; b: number };
    radius: number;
    /** Local rotation in degrees for regular-polygon shapes (hexagon/octagon). */
    rotDeg: number;
    halfW: number;
    halfH: number;
    snap: boolean;
    showExisting: boolean;
    /**
     * When true, left-click places a new shape even if the cursor is over
     * an existing one (appended, so the minimap paints it on top). Shift+click
     * still selects and drags. Off by default so a normal click keeps
     * selecting, and no existing building's shape list is rewritten.
     */
    placeOverExisting: boolean;
}

type ShapeEntry = {
    collider: Collider;
    color: number;
    sides?: number;
    rot?: number;
};

// ---------------------------------------------------------------------------
// Collider helpers
// ---------------------------------------------------------------------------

function getColliderCenter(col: Collider): Vec2 {
    if (col.type === 0) return v2.copy((col as Circle).pos);
    const aabb = col as AABB;
    return v2.mul(v2.add(aabb.min, aabb.max), 0.5);
}

/**
 * Transform a building-local collider to world space.
 *
 * Because `ori` is always a multiple of 90°, transforming the two
 * diagonal corners and re-min/maxing gives the correct world AABB for
 * all four orientations — no need to transform all four corners.
 */
function toWorldCollider(col: Collider, ctx: { pos: Vec2; ori: number }): Collider {
    if (col.type === 0) {
        const c = col as Circle;
        return collider.createCircle(math.addAdjust(ctx.pos, c.pos, ctx.ori), c.rad);
    }
    const aabb = col as AABB;
    const a = math.addAdjust(ctx.pos, aabb.min, ctx.ori);
    const b = math.addAdjust(ctx.pos, aabb.max, ctx.ori);
    return collider.createAabb(
        v2.create(Math.min(a.x, b.x), Math.min(a.y, b.y)),
        v2.create(Math.max(a.x, b.x), Math.max(a.y, b.y)),
    );
}

function shapeWorldPoly(
    worldCol: Collider,
    sides: number | undefined,
    localRot: number | undefined,
    ctxOri: number,
): Vec2[] | null {
    if (worldCol.type !== 0 || !sides || sides < 3) return null;
    const c = worldCol as Circle;
    const rot = (localRot ?? Math.PI / sides) + math.oriToRad(ctxOri);
    return collider.regularPolygonPoints(c.pos, c.rad, sides, rot);
}

function hitTestShape(
    worldCol: Collider,
    sides: number | undefined,
    localRot: number | undefined,
    ctxOri: number,
    worldPos: Vec2,
): boolean {
    const poly = shapeWorldPoly(worldCol, sides, localRot, ctxOri);
    if (poly) return math.pointInsidePolygon(worldPos, poly);
    if (worldCol.type === 0) {
        const c = worldCol as Circle;
        return v2.lengthSqr(v2.sub(worldPos, c.pos)) <= c.rad * c.rad;
    }
    const aabb = worldCol as AABB;
    return (
        worldPos.x >= aabb.min.x &&
        worldPos.x <= aabb.max.x &&
        worldPos.y >= aabb.min.y &&
        worldPos.y <= aabb.max.y
    );
}

function shapeArea(col: Collider, sides?: number): number {
    if (col.type === 0) {
        const c = col as Circle;
        if (sides && sides >= 3) {
            return 0.5 * sides * c.rad * c.rad * Math.sin((Math.PI * 2) / sides);
        }
        return Math.PI * c.rad * c.rad;
    }
    const aabb = col as AABB;
    return (aabb.max.x - aabb.min.x) * (aabb.max.y - aabb.min.y);
}

/** Multiplies each RGB channel by `factor` (0-1) to darken a hex color. */
function darkenColor(hex: number, factor: number): number {
    const r = Math.round(((hex >> 16) & 0xff) * factor);
    const g = Math.round(((hex >> 8) & 0xff) * factor);
    const b = Math.round((hex & 0xff) * factor);
    return (r << 16) | (g << 8) | b;
}

function drawShapeDebug(
    worldCol: Collider,
    sides: number | undefined,
    localRot: number | undefined,
    ctxOri: number,
    color: number,
    fill: number,
) {
    const poly = shapeWorldPoly(worldCol, sides, localRot, ctxOri);
    if (poly) {
        editorOverlay.addPoly(poly, color, fill, 1.5);
    } else if (worldCol.type === 0) {
        const c = worldCol as Circle;
        editorOverlay.addCircle(c.pos, c.rad, color, fill, 1.5);
    } else {
        const aabb = worldCol as AABB;
        editorOverlay.addAabb(aabb.min, aabb.max, color, fill, 1.5);
    }
}

// ---------------------------------------------------------------------------
// MapShapesTool
// ---------------------------------------------------------------------------

/**With "Draw over existing" on, left-click always places (new shapes
 *     are appended and paint on top). Shift+click still selects and drags.
 *   - 
 * Tool for authoring `def.map.shapes` — the array of collider+color
 * entries used to draw this building on the minimap.
 *
 * When enabled (activeTool === "mapshape"):
 *   - Click empty space → place a new shape
 *   - Click existing shape → select it; drag to move
 *   - Delete / Backspace → remove selected shape
 *   - Escape → deselect
 *
 * `showExisting` renders the overlay even when the tool is disabled,
 * identical to how the Painter's showExisting overlay works.
 */
export class MapShapesTool {
    config: MapShapesConfig = {
        enabled: false,
        shapeType: "circle",
        colorRgb: { r: 255, g: 200, b: 100 },
        radius: 5,
        rotDeg: 22.5,
        halfW: 5,
        halfH: 4,
        placeOverExisting: false,
        snap: true,
        showExisting: false,
    };

    private selectedIdx = -1;
    private hoveredIdx = -1;
    private dragging = false;
    private activeHandle: Exclude<AabbHandle, "move"> | "radius" | null = null;
    private resizeStartWorldAabb: AABB | null = null;
    /** Offset from cursor world pos to shape center world pos at drag start. */
    private dragOffset: Vec2 = v2.create(0, 0);

    /**
     * Undo stack. Each entry records the building type so `undoLast`
     * pops from the right def even after a root switch.
     */
    private history: Array<{ buildingType: string }> = [];

    constructor(public display: EditorDisplay) {}

    setConfig(patch: Partial<MapShapesConfig>): void {
        // colorRgb is an object — merge in-place so tweakpane's binding
        // reference stays valid when the UI reads the same object.
        if (patch.colorRgb) {
            Object.assign(this.config.colorRgb, patch.colorRgb);
            const rest = { ...patch } as Partial<MapShapesConfig>;
            delete rest.colorRgb;
            Object.assign(this.config, rest);
        } else {
            Object.assign(this.config, patch);
        }
        if (patch.enabled !== undefined) {
            this.display.activeTool = patch.enabled ? "mapshape" : "select";
            if (!patch.enabled) {
                this.selectedIdx = -1;
                this.dragging = false;
            }
        }
    }

    /** Convert the config's RGB color to a hex integer. */
    colorInt(): number {
        const { r, g, b } = this.config.colorRgb;
        return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
    }

    // -----------------------------------------------------------------------
    // Accessors for the UI inspector
    // -----------------------------------------------------------------------

    getSelectedIdx(): number {
        return this.selectedIdx;
    }

    getSelectedColor(buildingType: string): number | undefined {
        const shapes = this.getShapes(buildingType);
        if (!shapes || this.selectedIdx < 0 || this.selectedIdx >= shapes.length)
            return undefined;
        return shapes[this.selectedIdx].color;
    }

    setSelectedColor(buildingType: string, color: number): void {
        const shapes = this.getShapes(buildingType);
        if (!shapes || this.selectedIdx < 0 || this.selectedIdx >= shapes.length)
            return;
        this.display.state.pushUndo("Recolor map shape");
        shapes[this.selectedIdx].color = color;
        this.display.state.notify();
    }

    setSelectedRotation(buildingType: string, rotDeg: number): void {
        const shapes = this.getShapes(buildingType);
        if (!shapes || this.selectedIdx < 0 || this.selectedIdx >= shapes.length)
            return;
        const sh = shapes[this.selectedIdx];
        if (!sh.sides || sh.sides < 3) return;
        this.display.state.pushUndo("Rotate map shape");
        sh.rot = (rotDeg * Math.PI) / 180;
        this.display.state.notify();
    }

    private snap(p: Vec2): Vec2 {
        if (!this.config.snap) return v2.copy(p);
        return this.display.snapPos(p);
    }

    /** Smallest-area hit-test across all shapes. Returns index or -1. */
    private hitTestAll(
        worldPos: Vec2,
        shapes: ShapeEntry[],
        ctx: { pos: Vec2; ori: number },
    ): number {
        let bestIdx = -1;
        let bestArea = Infinity;
        for (let i = 0; i < shapes.length; i++) {
            const sh = shapes[i];
            const worldCol = toWorldCollider(sh.collider, ctx);
            if (!hitTestShape(worldCol, sh.sides, sh.rot, ctx.ori, worldPos)) continue;
            const area = shapeArea(worldCol, sh.sides);
            if (area < bestArea) {
                bestArea = area;
                bestIdx = i;
            }
        }
        return bestIdx;
    }

    private configSides(): number | undefined {
        if (this.config.shapeType === "hexagon") return 6;
        if (this.config.shapeType === "octagon") return 8;
        return undefined;
    }

    private configRotRad(): number | undefined {
        return this.configSides() !== undefined
            ? (this.config.rotDeg * Math.PI) / 180
            : undefined;
    }

    /** Build a local-space collider centred at `localPos`. */
    private makeCollider(localPos: Vec2): Collider {
        if (this.config.shapeType !== "aabb") {
            return collider.createCircle(localPos, this.config.radius);
        }
        return collider.createAabb(
            v2.sub(localPos, v2.create(this.config.halfW, this.config.halfH)),
            v2.add(localPos, v2.create(this.config.halfW, this.config.halfH)),
        );
    }

    undoLast(): void {
        const last = this.history.pop();
        if (!last) return;
        const shapes = this.getShapes(last.buildingType);
        if (!shapes || shapes.length === 0) return;
        this.display.state.pushUndo("Undo map shape");
        shapes.pop();
        this.selectedIdx = -1;
        this.display.state.notify();
    }

    private getShapes(buildingType: string): ShapeEntry[] | undefined {
        const def = this.display.state.getDef(buildingType);
        if (!def || def.type !== "building") return undefined;
        return def.map?.shapes as ShapeEntry[] | undefined;
    }

    private ensureShapes(buildingType: string): ShapeEntry[] | undefined {
        const def = this.display.state.claim(buildingType);
        if (!def || def.type !== "building") return undefined;
        const map = (def.map ??= {} as NonNullable<typeof def.map>);
        map.shapes ??= [];
        return map.shapes as ShapeEntry[];
    }

    private cursorOverUi(input: InputHandler): boolean {
        const m = input.mousePos;
        if (!m) return false;
        const el = document.elementFromPoint(m.x, m.y);
        if (!el) return false;
        return el.id !== "cvs";
    }

    update(input: InputHandler): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const readShapes = this.getShapes(ctx.type) ?? [];

        const mouseScreen = input.mousePos;
        const worldPos = mouseScreen
            ? this.display.camera.m_screenToPoint(
                  v2.create(mouseScreen.x, mouseScreen.y),
              )
            : undefined;
        const panning = this.display.isPanning || input.keyDown(Key.Space);

        if (this.config.enabled && worldPos && !panning) {
            const overUi = this.cursorOverUi(input);
            const placeOver =
                this.config.placeOverExisting && !input.keyDown(Key.Shift);
            this.hoveredIdx = overUi ? -1 : this.hitTestAll(worldPos, readShapes, ctx);

            const clicked = input.mousePressed(MouseButton.Left) && !overUi;

            if (this.dragging) {
                if (!input.mouseDown(MouseButton.Left)) {
                    this.dragging = false;
                    this.activeHandle = null;
                    this.resizeStartWorldAabb = null;
                    this.display.state.notify();
                } else {
                    const shapes = this.ensureShapes(ctx.type);
                    if (shapes && this.selectedIdx >= 0 && this.selectedIdx < shapes.length) {
                        const sh = shapes[this.selectedIdx];
                        if (this.activeHandle === "radius" && sh.collider.type === 0) {
                            const worldCol = toWorldCollider(sh.collider, ctx) as Circle;
                            const step = this.config.snap && !input.keyDown(Key.Shift)
                                ? this.display.snapStep
                                : 0;
                            (sh.collider as Circle).rad = computeCircleRadiusFromDrag(
                                worldCol.pos,
                                worldPos,
                                step,
                            );
                        } else if (
                            this.activeHandle &&
                            this.activeHandle !== "radius" &&
                            this.resizeStartWorldAabb &&
                            sh.collider.type === 1
                        ) {
                            const snappedPt = input.keyDown(Key.Shift)
                                ? worldPos
                                : this.snap(worldPos);
                            const nextWorld = applyAabbHandleDrag(
                                this.resizeStartWorldAabb,
                                this.activeHandle,
                                snappedPt,
                            );
                            const la = inverseAddAdjust(v2.sub(nextWorld.min, ctx.pos), ctx.ori);
                            const lb = inverseAddAdjust(v2.sub(nextWorld.max, ctx.pos), ctx.ori);
                            (sh.collider as AABB).min = v2.create(
                                Math.min(la.x, lb.x),
                                Math.min(la.y, lb.y),
                            );
                            (sh.collider as AABB).max = v2.create(
                                Math.max(la.x, lb.x),
                                Math.max(la.y, lb.y),
                            );
                        } else {
                            const rawTarget = v2.sub(worldPos, this.dragOffset);
                            const snappedTarget = input.keyDown(Key.Shift)
                                ? rawTarget
                                : this.snap(rawTarget);
                            const localCenter = inverseAddAdjust(
                                v2.sub(snappedTarget, ctx.pos),
                                ctx.ori,
                            );
                            if (sh.collider.type === 0) {
                                (sh.collider as Circle).pos = localCenter;
                            } else {
                                const half = v2.mul(
                                    v2.sub(
                                        (sh.collider as AABB).max,
                                        (sh.collider as AABB).min,
                                    ),
                                    0.5,
                                );
                                (sh.collider as AABB).min = v2.sub(localCenter, half);
                                (sh.collider as AABB).max = v2.add(localCenter, half);
                            }
                        }
                    }
                }
            } else if (clicked) {
                // Check resize handles of the currently selected shape first
                let startedResize = false;
                if (this.selectedIdx >= 0 && this.selectedIdx < readShapes.length) {
                    const selCol = toWorldCollider(readShapes[this.selectedIdx].collider, ctx);
                    if (selCol.type === 0) {
                        if (hitTestCircleRadiusHandle(selCol as Circle, worldPos, this.display.camera)) {
                            this.display.state.pushUndo("Resize map shape");
                            this.activeHandle = "radius";
                            this.dragging = true;
                            startedResize = true;
                        }
                    } else {
                        const h = hitTestAabbHandles(selCol as AABB, worldPos, this.display.camera);
                        if (h) {
                            this.display.state.pushUndo("Resize map shape");
                            this.activeHandle = h;
                            this.resizeStartWorldAabb = selCol as AABB;
                            this.dragging = true;
                            startedResize = true;
                        }
                    }
                }

                if (!startedResize) {
                    if (this.hoveredIdx !== -1 && !placeOver) {
                        this.display.state.pushUndo("Move map shape");
                        this.selectedIdx = this.hoveredIdx;
                        const sh = readShapes[this.selectedIdx];
                        const center = getColliderCenter(sh.collider);
                        const worldCenter = math.addAdjust(ctx.pos, center, ctx.ori);
                        this.dragOffset = v2.sub(worldPos, worldCenter);
                        this.activeHandle = null;
                        this.dragging = true;
                    } else {
                        this.display.state.pushUndo("Place map shape");
                        const shapes = this.ensureShapes(ctx.type);
                        if (shapes) {
                            const snapped = this.snap(worldPos);
                            const localPos = inverseAddAdjust(v2.sub(snapped, ctx.pos), ctx.ori);
                            const sides = this.configSides();
                            const rot = this.configRotRad();
                            const newEntry: ShapeEntry = {
                                collider: this.makeCollider(localPos),
                                color: this.colorInt(),
                                ...(sides !== undefined ? { sides, rot } : {}),
                            };
                            shapes.push(newEntry);
                            this.history.push({ buildingType: ctx.type });
                            this.selectedIdx = shapes.length - 1;
                            this.display.state.notify();
                        }
                    }
                }
            }

            const activeEl = document.activeElement;
            const focusedInput =
                activeEl instanceof HTMLInputElement ||
                activeEl instanceof HTMLTextAreaElement ||
                activeEl instanceof HTMLSelectElement;
            if (!focusedInput) {
                if (input.keyPressed(Key.Escape)) {
                    this.selectedIdx = -1;
                    this.dragging = false;
                }
                if (
                    (input.keyPressed(46) || input.keyPressed(Key.Backspace)) &&
                    this.selectedIdx !== -1
                ) {
                    this.display.state.pushUndo("Delete map shape");
                    const shapes = this.ensureShapes(ctx.type);
                    if (shapes && this.selectedIdx < shapes.length) {
                        shapes.splice(this.selectedIdx, 1);
                    }
                    this.selectedIdx = -1;
                    this.dragging = false;
                    this.display.state.notify();
                }
            }

            if ((this.hoveredIdx === -1 || placeOver) && !this.dragging && !overUi) {
                const snapped = this.snap(worldPos);
                const localPos = inverseAddAdjust(v2.sub(snapped, ctx.pos), ctx.ori);
                const previewCol = this.makeCollider(localPos);
                drawShapeDebug(
                    toWorldCollider(previewCol, ctx),
                    this.configSides(),
                    this.configRotRad(),
                    ctx.ori,
                    PREVIEW_COLOR,
                    0.2,
                );
            }
        } else {
            this.hoveredIdx = -1;
            if (!this.config.enabled) this.dragging = false;
        }

        const drawShapes = this.getShapes(ctx.type) ?? [];
        if (this.config.enabled || this.config.showExisting) {
            for (let i = 0; i < drawShapes.length; i++) {
                const sh = drawShapes[i];
                const worldCol = toWorldCollider(sh.collider, ctx);
                const isSelected = i === this.selectedIdx;
                const isHovered = i === this.hoveredIdx;
                if (isSelected || isHovered) {
                    drawShapeDebug(
                        worldCol,
                        sh.sides,
                        sh.rot,
                        ctx.ori,
                        isSelected ? SELECTED_COLOR : HOVER_COLOR,
                        0,
                    );
                    if (isSelected && this.config.enabled) {
                        if (worldCol.type === 0) {
                            drawCircleHandles(
                                worldCol as Circle,
                                this.display.camera,
                                this.activeHandle === "radius",
                            );
                        } else {
                            drawAabbHandles(
                                worldCol as AABB,
                                this.display.camera,
                                this.activeHandle && this.activeHandle !== "radius"
                                    ? this.activeHandle
                                    : null,
                            );
                        }
                    }
                } else {
                    drawShapeDebug(
                        worldCol,
                        sh.sides,
                        sh.rot,
                        ctx.ori,
                        darkenColor(sh.color, EXISTING_FILL_DARKEN),
                        EXISTING_FILL,
                    );
                    drawShapeDebug(worldCol, sh.sides, sh.rot, ctx.ori, sh.color, 0);
                }
            }
        }
    }
}
