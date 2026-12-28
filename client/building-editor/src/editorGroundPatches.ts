import type { AABB, Circle, Collider } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import {
    generateJaggedAabbPoints,
    generateJaggedCirclePoints,
} from "../../../shared/utils/terrainGen";
import { util } from "../../../shared/utils/util";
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
const EXISTING_FILL = 0.3;

export interface GroundPatchConfig {
    enabled: boolean;
    shapeType: "circle" | "aabb";
    /** Color for new patches + "apply to selected" action. 0–255 per channel. */
    colorRgb: { r: number; g: number; b: number };
    radius: number;
    halfW: number;
    halfH: number;
    /** How jagged the traced edge is — divisions per unit of perimeter/side. */
    roughness: number;
    /** Max inward/outward jitter per edge sample, in world units. */
    offsetDist: number;
    /** Paint order relative to other ground patches (higher draws on top). */
    order: number;
    /** Whether this patch also contributes to the minimap shape. */
    useAsMapShape: boolean;
    snap: boolean;
    showExisting: boolean;
}

interface PatchEntry {
    bound: Collider;
    color: number;
    roughness: number;
    offsetDist: number;
    order: number;
    useAsMapShape: boolean;
}

// ---------------------------------------------------------------------------
// Collider helpers (mirrors editorMapShapes.ts)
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

function hitTestCollider(worldCol: Collider, worldPos: Vec2): boolean {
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

function colliderArea(col: Collider): number {
    if (col.type === 0) {
        const c = col as Circle;
        return Math.PI * c.rad * c.rad;
    }
    const aabb = col as AABB;
    return (aabb.max.x - aabb.min.x) * (aabb.max.y - aabb.min.y);
}

/**
 * Traces the same jagged outline `traceGroundPatch` (client/src/map.ts)
 * draws in the real game, so roughness/offsetDist can be tuned by eye.
 * Falls back to a smooth outline when the roughness is too low to
 * produce at least 3 divisions (matches a plain rect/circle instead of
 * an empty/degenerate polygon).
 */
function groundPatchOutline(bound: Collider, roughness: number, offsetDist: number, seed: number): Vec2[] {
    const offset = Math.max(offsetDist, 0.001);
    const rand = util.seededRand(seed);
    if (bound.type === collider.Type.Circle) {
        const divisions = Math.round((2 * Math.PI * bound.rad * roughness) / offset);
        return divisions >= 3
            ? generateJaggedCirclePoints(bound.pos, bound.rad, divisions, offset, rand)
            : generateJaggedCirclePoints(bound.pos, bound.rad, 32, 0, rand);
    }
    const width = bound.max.x - bound.min.x;
    const height = bound.max.y - bound.min.y;
    const divisionsX = Math.round((width * roughness) / offset);
    const divisionsY = Math.round((height * roughness) / offset);
    return generateJaggedAabbPoints(bound, divisionsX, divisionsY, offset, rand);
}

function drawPatchDebug(entry: Pick<PatchEntry, "roughness" | "offsetDist">, worldBound: Collider, color: number, fill: number, seed: number) {
    const points = groundPatchOutline(worldBound, entry.roughness, entry.offsetDist, seed);
    if (points.length > 0) {
        editorOverlay.addPoly(points, color, fill, 1.5);
    }
}

// ---------------------------------------------------------------------------
// GroundPatchTool
// ---------------------------------------------------------------------------

/**
 * Tool for authoring `def.mapGroundPatches` — colored terrain patches
 * (dirt, sand, rubble, etc) drawn under a building/structure, with a
 * jagged/rough edge instead of a hard rectangle or circle.
 *
 * Mirrors {@link import("./editorMapShapes").MapShapesTool} almost
 * exactly (place / select+drag / delete / undo), with roughness,
 * offsetDist, order and useAsMapShape added on top, and the preview +
 * overlay rendered as the same jagged outline the real renderer draws
 * instead of a plain shape.
 */
export class GroundPatchTool {
    config: GroundPatchConfig = {
        enabled: false,
        shapeType: "aabb",
        colorRgb: { r: 130, g: 110, b: 70 },
        radius: 8,
        halfW: 8,
        halfH: 6,
        roughness: 0.1,
        offsetDist: 0.5,
        order: 0,
        useAsMapShape: true,
        snap: true,
        showExisting: false,
    };

    private selectedIdx = -1;
    private hoveredIdx = -1;
    private dragging = false;
    private activeHandle: Exclude<AabbHandle, "move"> | "radius" | null = null;
    private resizeStartWorldAabb: AABB | null = null;
    /** Offset from cursor world pos to patch center world pos at drag start. */
    private dragOffset: Vec2 = v2.create(0, 0);

    /**
     * Undo stack. Each entry records the building type so `undoLast`
     * pops from the right def even after a root switch.
     */
    private history: Array<{ buildingType: string }> = [];

    constructor(public display: EditorDisplay) {}

    setConfig(patch: Partial<GroundPatchConfig>): void {
        // colorRgb is an object — merge in-place so tweakpane's binding
        // reference stays valid when the UI reads the same object.
        if (patch.colorRgb) {
            Object.assign(this.config.colorRgb, patch.colorRgb);
            const rest = { ...patch } as Partial<GroundPatchConfig>;
            delete rest.colorRgb;
            Object.assign(this.config, rest);
        } else {
            Object.assign(this.config, patch);
        }
        if (patch.enabled !== undefined) {
            this.display.activeTool = patch.enabled ? "groundpatch" : "select";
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
        const patches = this.getPatches(buildingType);
        if (!patches || this.selectedIdx < 0 || this.selectedIdx >= patches.length)
            return undefined;
        return patches[this.selectedIdx].color;
    }

    setSelectedColor(buildingType: string, color: number): void {
        const patches = this.ensurePatches(buildingType);
        if (!patches || this.selectedIdx < 0 || this.selectedIdx >= patches.length)
            return;
        this.display.state.pushUndo("Recolor ground patch");
        patches[this.selectedIdx].color = color;
        this.display.state.notify();
    }

    applyConfigToSelected(buildingType: string): boolean {
        const patches = this.ensurePatches(buildingType);
        if (!patches || this.selectedIdx < 0 || this.selectedIdx >= patches.length) {
            return false;
        }
        this.display.state.pushUndo("Update ground patch properties");
        const p = patches[this.selectedIdx];
        p.color = this.colorInt();
        p.roughness = this.config.roughness;
        p.offsetDist = this.config.offsetDist;
        p.order = this.config.order;
        p.useAsMapShape = this.config.useAsMapShape;
        this.display.state.notify();
        return true;
    }

    loadConfigFromSelected(buildingType: string): boolean {
        const patches = this.getPatches(buildingType);
        if (!patches || this.selectedIdx < 0 || this.selectedIdx >= patches.length) {
            return false;
        }
        const p = patches[this.selectedIdx];
        this.setConfig({
            colorRgb: {
                r: (p.color >> 16) & 0xff,
                g: (p.color >> 8) & 0xff,
                b: p.color & 0xff,
            },
            roughness: p.roughness ?? 0.1,
            offsetDist: p.offsetDist ?? 0.5,
            order: p.order ?? 0,
            useAsMapShape: p.useAsMapShape ?? true,
        });
        return true;
    }

    undoLast(): void {
        const last = this.history.pop();
        if (!last) return;
        const patches = this.ensurePatches(last.buildingType);
        if (!patches || patches.length === 0) return;
        this.display.state.pushUndo("Undo ground patch");
        patches.pop();
        this.selectedIdx = -1;
        this.display.state.notify();
    }

    private getPatches(buildingType: string): PatchEntry[] | undefined {
        const def = this.display.state.getDef(buildingType);
        if (!def || def.type !== "building") return undefined;
        return def.mapGroundPatches as PatchEntry[] | undefined;
    }

    private ensurePatches(buildingType: string): PatchEntry[] | undefined {
        const def = this.display.state.claim(buildingType);
        if (!def || def.type !== "building") return undefined;
        if (!def.mapGroundPatches) def.mapGroundPatches = [];
        return def.mapGroundPatches as PatchEntry[];
    }

    private snap(p: Vec2): Vec2 {
        if (!this.config.snap) return v2.copy(p);
        return this.display.snapPos(p);
    }

    /** Smallest-area hit-test across all patches. Returns index or -1. */
    private hitTestAll(
        worldPos: Vec2,
        patches: PatchEntry[],
        ctx: { pos: Vec2; ori: number },
    ): number {
        let bestIdx = -1;
        let bestArea = Infinity;
        for (let i = 0; i < patches.length; i++) {
            const worldCol = toWorldCollider(patches[i].bound, ctx);
            if (!hitTestCollider(worldCol, worldPos)) continue;
            const area = colliderArea(worldCol);
            if (area < bestArea) {
                bestArea = area;
                bestIdx = i;
            }
        }
        return bestIdx;
    }

    /** Build a local-space bound centred at `localPos`. */
    private makeBound(localPos: Vec2): Collider {
        if (this.config.shapeType === "circle") {
            return collider.createCircle(localPos, this.config.radius);
        }
        return collider.createAabb(
            v2.sub(localPos, v2.create(this.config.halfW, this.config.halfH)),
            v2.add(localPos, v2.create(this.config.halfW, this.config.halfH)),
        );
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
        const readPatches = this.getPatches(ctx.type) ?? [];

        const mouseScreen = input.mousePos;
        const worldPos = mouseScreen
            ? this.display.camera.m_screenToPoint(
                  v2.create(mouseScreen.x, mouseScreen.y),
              )
            : undefined;
        const panning = this.display.isPanning || input.keyDown(Key.Space);

        if (this.config.enabled && worldPos && !panning) {
            const overUi = this.cursorOverUi(input);

            this.hoveredIdx = overUi ? -1 : this.hitTestAll(worldPos, readPatches, ctx);

            const clicked = input.mousePressed(MouseButton.Left) && !overUi;

            if (this.dragging) {
                if (!input.mouseDown(MouseButton.Left)) {
                    this.dragging = false;
                    this.activeHandle = null;
                    this.resizeStartWorldAabb = null;
                    this.display.state.notify();
                } else {
                    const patches = this.ensurePatches(ctx.type);
                    if (patches && this.selectedIdx >= 0 && this.selectedIdx < patches.length) {
                        const sh = patches[this.selectedIdx];
                        if (this.activeHandle === "radius" && sh.bound.type === 0) {
                            const worldCol = toWorldCollider(sh.bound, ctx) as Circle;
                            const step = this.config.snap && !input.keyDown(Key.Shift)
                                ? this.display.snapStep
                                : 0;
                            (sh.bound as Circle).rad = computeCircleRadiusFromDrag(
                                worldCol.pos,
                                worldPos,
                                step,
                            );
                        } else if (
                            this.activeHandle &&
                            this.activeHandle !== "radius" &&
                            this.resizeStartWorldAabb &&
                            sh.bound.type === 1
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
                            (sh.bound as AABB).min = v2.create(
                                Math.min(la.x, lb.x),
                                Math.min(la.y, lb.y),
                            );
                            (sh.bound as AABB).max = v2.create(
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
                            if (sh.bound.type === 0) {
                                (sh.bound as Circle).pos = localCenter;
                            } else {
                                const half = v2.mul(
                                    v2.sub(
                                        (sh.bound as AABB).max,
                                        (sh.bound as AABB).min,
                                    ),
                                    0.5,
                                );
                                (sh.bound as AABB).min = v2.sub(localCenter, half);
                                (sh.bound as AABB).max = v2.add(localCenter, half);
                            }
                        }
                    }
                }
            } else if (clicked) {
                let startedResize = false;
                if (this.selectedIdx >= 0 && this.selectedIdx < readPatches.length) {
                    const selCol = toWorldCollider(readPatches[this.selectedIdx].bound, ctx);
                    if (selCol.type === 0) {
                        if (hitTestCircleRadiusHandle(selCol as Circle, worldPos, this.display.camera)) {
                            this.display.state.pushUndo("Resize ground patch");
                            this.activeHandle = "radius";
                            this.dragging = true;
                            startedResize = true;
                        }
                    } else {
                        const h = hitTestAabbHandles(selCol as AABB, worldPos, this.display.camera);
                        if (h) {
                            this.display.state.pushUndo("Resize ground patch");
                            this.activeHandle = h;
                            this.resizeStartWorldAabb = selCol as AABB;
                            this.dragging = true;
                            startedResize = true;
                        }
                    }
                }

                if (!startedResize) {
                    if (this.hoveredIdx !== -1) {
                        this.display.state.pushUndo("Move ground patch");
                        this.selectedIdx = this.hoveredIdx;
                        const sh = readPatches[this.selectedIdx];
                        const center = getColliderCenter(sh.bound);
                        const worldCenter = math.addAdjust(ctx.pos, center, ctx.ori);
                        this.dragOffset = v2.sub(worldPos, worldCenter);
                        this.activeHandle = null;
                        this.dragging = true;
                    } else {
                        this.display.state.pushUndo("Place ground patch");
                        const patches = this.ensurePatches(ctx.type);
                        if (patches) {
                            const snapped = this.snap(worldPos);
                            const localPos = inverseAddAdjust(v2.sub(snapped, ctx.pos), ctx.ori);
                            const newEntry: PatchEntry = {
                                bound: this.makeBound(localPos),
                                color: this.colorInt(),
                                roughness: this.config.roughness,
                                offsetDist: this.config.offsetDist,
                                order: this.config.order,
                                useAsMapShape: this.config.useAsMapShape,
                            };
                            patches.push(newEntry);
                            this.history.push({ buildingType: ctx.type });
                            this.selectedIdx = patches.length - 1;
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
                    this.display.state.pushUndo("Delete ground patch");
                    const patches = this.ensurePatches(ctx.type);
                    if (patches && this.selectedIdx < patches.length) {
                        patches.splice(this.selectedIdx, 1);
                    }
                    this.selectedIdx = -1;
                    this.dragging = false;
                    this.display.state.notify();
                }
            }

            if (this.hoveredIdx === -1 && !this.dragging && !overUi) {
                const snapped = this.snap(worldPos);
                const localPos = inverseAddAdjust(v2.sub(snapped, ctx.pos), ctx.ori);
                const previewBound = this.makeBound(localPos);
                drawPatchDebug(
                    {
                        roughness: this.config.roughness,
                        offsetDist: this.config.offsetDist,
                    },
                    toWorldCollider(previewBound, ctx),
                    PREVIEW_COLOR,
                    0.2,
                    1,
                );
            }
        } else {
            this.hoveredIdx = -1;
            if (!this.config.enabled) this.dragging = false;
        }

        const drawPatches = this.getPatches(ctx.type) ?? [];
        if (this.config.enabled || this.config.showExisting) {
            for (let i = 0; i < drawPatches.length; i++) {
                const sh = drawPatches[i];
                const worldBound = toWorldCollider(sh.bound, ctx);
                const isSelected = i === this.selectedIdx;
                const isHovered = i === this.hoveredIdx;
                const outlineColor = isSelected
                    ? SELECTED_COLOR
                    : isHovered
                      ? HOVER_COLOR
                      : sh.color;
                const fill = isSelected || isHovered ? 0 : EXISTING_FILL;
                drawPatchDebug(sh, worldBound, outlineColor, fill, 1000003 * (i + 1));
                if (isSelected && this.config.enabled) {
                    if (worldBound.type === 0) {
                        drawCircleHandles(
                            worldBound as Circle,
                            this.display.camera,
                            this.activeHandle === "radius",
                        );
                    } else {
                        drawAabbHandles(
                            worldBound as AABB,
                            this.display.camera,
                            this.activeHandle && this.activeHandle !== "radius"
                                ? this.activeHandle
                                : null,
                        );
                    }
                }
            }
        }
    }
}
