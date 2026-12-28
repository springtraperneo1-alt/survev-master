import type { BuildingDef, FloorImage } from "../../../shared/defs/mapObjectsTyping";
import { type AABB, coldet } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import { editorOverlay } from "./editorOverlay";
import { ensureCeilingSection, getCeilingSection } from "./editorPainter";
import { getSpriteWorldSize } from "./editorSprites";
import { inverseAddAdjust } from "./editorState";

export type SpriteBucket = "floor" | "ceiling";

const FLOOR_IMG_COLOR = 0x63b3ed;
const CEILING_IMG_COLOR = 0xf6ad55;
const SELECTED_COLOR = 0xffff00;
const HOVER_COLOR = 0x66ffaa;

export interface SpriteToolConfig {
    enabled: boolean;
    bucket: SpriteBucket;
    /** Only used when bucket === "ceiling": -1 = default ceiling, 0+ = ceiling.groups[n] */
    ceilingGroupIdx: number;
    snap: boolean;
}

/**
 * Direct visual canvas editor for `def.floor.imgs` and `def.ceiling.imgs`
 * (including `def.ceiling.groups[n].imgs`).
 *
 * Click any floor or ceiling sprite on the canvas to select it, drag to
 * reposition, Q/E to rotate 90°, arrow keys to nudge, Del to delete.
 */
export class SpriteTool {
    config: SpriteToolConfig = {
        enabled: false,
        bucket: "floor",
        ceilingGroupIdx: -1,
        snap: true,
    };

    selectedIdx = -1;
    hoveredIdx = -1;
    private dragging = false;
    private dragAnchorWorld: Vec2 = v2.create(0, 0);
    private dragStartLocal: Vec2 = v2.create(0, 0);
    private dragCoalesceKey = "";

    private listeners: Array<() => void> = [];

    constructor(public display: EditorDisplay) {}

    onChange(cb: () => void): () => void {
        this.listeners.push(cb);
        return () => {
            const i = this.listeners.indexOf(cb);
            if (i >= 0) this.listeners.splice(i, 1);
        };
    }

    private notify(): void {
        for (const l of this.listeners) l();
    }

    setConfig(patch: Partial<SpriteToolConfig>): void {
        if (
            (patch.bucket !== undefined && patch.bucket !== this.config.bucket) ||
            (patch.ceilingGroupIdx !== undefined &&
                patch.ceilingGroupIdx !== this.config.ceilingGroupIdx)
        ) {
            this.selectedIdx = -1;
            this.dragging = false;
        }
        Object.assign(this.config, patch);
        if (patch.enabled !== undefined) {
            this.display.activeTool = patch.enabled ? "sprite" : "select";
            if (!patch.enabled) {
                this.dragging = false;
                this.hoveredIdx = -1;
            }
        }
        this.notify();
    }

    getImagesReadonly(def: BuildingDef): FloorImage[] {
        if (this.config.bucket === "floor") return def.floor.imgs ?? [];
        const sec = getCeilingSection(def, this.config.ceilingGroupIdx);
        return sec?.imgs ?? [];
    }

    private ensureImages(def: BuildingDef): FloorImage[] {
        if (this.config.bucket === "floor") {
            def.floor.imgs ??= [];
            return def.floor.imgs;
        }
        return ensureCeilingSection(def, this.config.ceilingGroupIdx).imgs;
    }

    getSelectedImage(): FloorImage | undefined {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return undefined;
        const def = this.display.state.getDef(ctx.type);
        if (!def || def.type !== "building") return undefined;
        const imgs = this.getImagesReadonly(def);
        return this.selectedIdx >= 0 && this.selectedIdx < imgs.length
            ? imgs[this.selectedIdx]
            : undefined;
    }

    selectIndex(idx: number): void {
        this.selectedIdx = idx;
        this.dragging = false;
        this.notify();
    }

    addImage(spriteName: string): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        this.display.state.pushUndo(`Add ${this.config.bucket} sprite`);
        const def = this.display.state.claim<BuildingDef>(ctx.type);
        if (!def || def.type !== "building") return;
        const imgs = this.ensureImages(def);
        imgs.push({
            sprite: spriteName,
            pos: v2.create(0, 0),
            rot: 0,
            scale: 0.5,
            alpha: 1,
            tint: 0xffffff,
        });
        this.selectedIdx = imgs.length - 1;
        this.display.state.notify();
        this.notify();
    }

    mutateSelected(
        label: string,
        fn: (img: FloorImage) => void,
        coalesceKey?: string,
    ): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx || this.selectedIdx < 0) return;
        this.display.state.pushUndo(label, coalesceKey);
        const def = this.display.state.claim<BuildingDef>(ctx.type);
        if (!def || def.type !== "building") return;
        const imgs = this.ensureImages(def);
        const target = imgs[this.selectedIdx];
        if (!target) return;
        fn(target);
        this.display.state.notify();
        this.notify();
    }

    duplicateSelected(): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx || this.selectedIdx < 0) return;
        this.display.state.pushUndo(`Duplicate ${this.config.bucket} sprite`);
        const def = this.display.state.claim<BuildingDef>(ctx.type);
        if (!def || def.type !== "building") return;
        const imgs = this.ensureImages(def);
        const src = imgs[this.selectedIdx];
        if (!src) return;
        const copy: FloorImage = structuredClone(src);
        copy.pos = v2.create((copy.pos?.x ?? 0) + 1, (copy.pos?.y ?? 0) - 1);
        imgs.splice(this.selectedIdx + 1, 0, copy);
        this.selectedIdx++;
        this.display.state.notify();
        this.notify();
    }

    moveOrder(delta: -1 | 1): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx || this.selectedIdx < 0) return;
        const readDef = this.display.state.getDef(ctx.type);
        if (!readDef || readDef.type !== "building") return;
        const len = this.getImagesReadonly(readDef).length;
        const nextIdx = this.selectedIdx + delta;
        if (nextIdx < 0 || nextIdx >= len) return;

        this.display.state.pushUndo(`Reorder ${this.config.bucket} sprite`);
        const def = this.display.state.claim<BuildingDef>(ctx.type);
        if (!def || def.type !== "building") return;
        const imgs = this.ensureImages(def);
        const [item] = imgs.splice(this.selectedIdx, 1);
        imgs.splice(nextIdx, 0, item);
        this.selectedIdx = nextIdx;
        this.display.state.notify();
        this.notify();
    }

    deleteSelected(): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx || this.selectedIdx < 0) return;
        this.display.state.pushUndo(`Delete ${this.config.bucket} sprite`);
        const def = this.display.state.claim<BuildingDef>(ctx.type);
        if (!def || def.type !== "building") return;
        const imgs = this.ensureImages(def);
        if (this.selectedIdx >= imgs.length) return;
        imgs.splice(this.selectedIdx, 1);
        this.selectedIdx = -1;
        this.dragging = false;
        this.display.state.notify();
        this.notify();
    }

    private imageWorldAabb(
        img: FloorImage,
        ctx: { pos: Vec2; ori: number },
    ): AABB {
        const localPos = img.pos ?? v2.create(0, 0);
        const worldPos = math.addAdjust(ctx.pos, localPos, ctx.ori);
        const totalRot = ((img.rot ?? 0) + ctx.ori) % 4;
        const sz = getSpriteWorldSize(img.sprite, img.scale ?? 0.5, totalRot) ?? {
            w: 4,
            h: 4,
        };
        const hw = Math.max(0.5, sz.w * 0.5);
        const hh = Math.max(0.5, sz.h * 0.5);
        return collider.createAabb(
            v2.create(worldPos.x - hw, worldPos.y - hh),
            v2.create(worldPos.x + hw, worldPos.y + hh),
        );
    }

    private hitTest(
        imgs: FloorImage[],
        worldPos: Vec2,
        ctx: { pos: Vec2; ori: number },
    ): number {
        let best = -1;
        let bestArea = Infinity;
        for (let i = 0; i < imgs.length; i++) {
            const box = this.imageWorldAabb(imgs[i], ctx);
            if (!coldet.testPointAabb(worldPos, box.min, box.max)) continue;
            const area = (box.max.x - box.min.x) * (box.max.y - box.min.y);
            if (area <= bestArea) {
                bestArea = area;
                best = i;
            }
        }
        return best;
    }

    update(input: InputHandler): void {
        if (!this.config.enabled) return;
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const def = this.display.state.getDef(ctx.type);
        if (!def || def.type !== "building") return;
        const imgs = this.getImagesReadonly(def);
        if (this.selectedIdx >= imgs.length) this.selectedIdx = -1;

        const worldPos = this.cursorWorld(input);
        const overUi = this.cursorOverUi(input);
        const panning = this.display.isPanning || input.keyDown(Key.Space);
        const free = input.keyDown(Key.Shift);

        if (worldPos && !overUi && !panning) {
            this.hoveredIdx = this.hitTest(imgs, worldPos, ctx);
        } else {
            this.hoveredIdx = -1;
        }

        if (!panning && !overUi && input.mousePressed(MouseButton.Left) && worldPos) {
            if (this.hoveredIdx >= 0) {
                this.selectedIdx = this.hoveredIdx;
                const img = imgs[this.selectedIdx];
                this.dragging = true;
                this.dragAnchorWorld = v2.copy(worldPos);
                this.dragStartLocal = v2.copy(img.pos ?? v2.create(0, 0));
                this.dragCoalesceKey = `spriteDrag:${Date.now()}`;
                this.notify();
            } else if (this.selectedIdx !== -1) {
                this.selectedIdx = -1;
                this.dragging = false;
                this.notify();
            }
        }

        if (this.dragging) {
            if (!input.mouseDown(MouseButton.Left) || panning) {
                this.dragging = false;
            } else if (worldPos && this.selectedIdx >= 0) {
                const rawDelta = v2.sub(worldPos, this.dragAnchorWorld);
                const worldDelta =
                    this.config.snap && !free
                        ? this.display.snapPos(rawDelta)
                        : rawDelta;
                const localDelta = inverseAddAdjust(worldDelta, ctx.ori);
                const nextX = Number((this.dragStartLocal.x + localDelta.x).toFixed(3));
                const nextY = Number((this.dragStartLocal.y + localDelta.y).toFixed(3));
                const cur = imgs[this.selectedIdx];
                if (
                    cur &&
                    (Math.abs((cur.pos?.x ?? 0) - nextX) > 1e-4 ||
                        Math.abs((cur.pos?.y ?? 0) - nextY) > 1e-4)
                ) {
                    this.mutateSelected(
                        `Move ${this.config.bucket} sprite`,
                        (img) => {
                            img.pos = v2.create(nextX, nextY);
                        },
                        this.dragCoalesceKey,
                    );
                }
            }
        }

        // Hotkeys
        const activeEl = document.activeElement;
        const focusedInput =
            activeEl instanceof HTMLInputElement ||
            activeEl instanceof HTMLTextAreaElement ||
            activeEl instanceof HTMLSelectElement;
        if (!focusedInput && this.selectedIdx >= 0) {
            if (input.keyPressed(Key.Q)) {
                this.mutateSelected("Rotate sprite", (img) => {
                    img.rot = ((((img.rot ?? 0) - 1) % 4) + 4) % 4;
                });
            }
            if (input.keyPressed(Key.E)) {
                this.mutateSelected("Rotate sprite", (img) => {
                    img.rot = ((img.rot ?? 0) + 1) % 4;
                });
            }
            if (input.keyPressed(46) || input.keyPressed(Key.Backspace)) {
                this.deleteSelected();
            }
            if (input.keyPressed(Key.Escape)) {
                this.selectIndex(-1);
            }
            const step = free
                ? 0.1
                : this.display.snapStep > 0
                  ? this.display.snapStep
                  : 0.5;
            let dx = 0;
            let dy = 0;
            if (input.keyPressed(37)) dx = -step;
            if (input.keyPressed(39)) dx = step;
            if (input.keyPressed(38)) dy = step;
            if (input.keyPressed(40)) dy = -step;
            if (dx !== 0 || dy !== 0) {
                const ld = inverseAddAdjust(v2.create(dx, dy), ctx.ori);
                this.mutateSelected(
                    "Nudge sprite",
                    (img) => {
                        img.pos = v2.create(
                            Number(((img.pos?.x ?? 0) + ld.x).toFixed(3)),
                            Number(((img.pos?.y ?? 0) + ld.y).toFixed(3)),
                        );
                    },
                    "spriteNudge",
                );
            }
        }

        // Draw outlines for every sprite in active bucket
        const baseColor =
            this.config.bucket === "floor" ? FLOOR_IMG_COLOR : CEILING_IMG_COLOR;
        for (let i = 0; i < imgs.length; i++) {
            const box = this.imageWorldAabb(imgs[i], ctx);
            const isSel = i === this.selectedIdx;
            const isHov = i === this.hoveredIdx;
            editorOverlay.addAabb(
                box.min,
                box.max,
                isSel ? SELECTED_COLOR : isHov ? HOVER_COLOR : baseColor,
                isSel ? 0.1 : 0.02,
                isSel ? 2.2 : 1.2,
            );
            if (isSel) {
                const cx = (box.min.x + box.max.x) * 0.5;
                const cy = (box.min.y + box.max.y) * 0.5;
                editorOverlay.addCircle(v2.create(cx, cy), 0.35, SELECTED_COLOR, 0.35, 1.5);
            }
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
