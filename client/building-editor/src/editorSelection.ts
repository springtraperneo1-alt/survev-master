import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type { BuildingDef, MapObjectDef } from "../../../shared/defs/mapObjectsTyping";
import { type Collider, coldet } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import { editorOverlay } from "./editorOverlay";
import { cloneDef, inverseAddAdjust } from "./editorState";

const HIGHLIGHT_COLOR = 0xffff00;
const HOVER_COLOR = 0x66aaff;
const MARQUEE_COLOR = 0x38b2ac;
const LOOT_COLOR = 0x63b3ed;
const LOOT_ITEM_COLOR = 0x4fd1c5;
const LOOT_POOL_COLOR = 0xf687b3;
const LOOT_HIT_RAD = 0.75;

export interface SelectionSlot {
    parentBuildingType: string;
    mapObjectIndex: number;
}

export type MapObjectEntry = BuildingDef["mapObjects"][number];

export interface ResolvedSelection {
    slot: SelectionSlot;
    kind: "obstacle" | "decal" | "building" | "structure" | "loot_spawner" | "other";
    ref: {
        parentBuildingType: string;
        parentPos: Vec2;
        parentOri: number;
        mapObjectIndex: number;
    };
    entry: MapObjectEntry;
}

export type AlignMode = "left" | "centerX" | "right" | "top" | "centerY" | "bottom";

function slotEq(a: SelectionSlot, b: SelectionSlot): boolean {
    return (
        a.parentBuildingType === b.parentBuildingType &&
        a.mapObjectIndex === b.mapObjectIndex
    );
}

export function classifyEntryKind(
    entry: MapObjectEntry,
): ResolvedSelection["kind"] {
    let typeKey: string | undefined;
    if (typeof entry.type === "string") {
        typeKey = entry.type;
    } else if (typeof entry.type === "object" && entry.type !== null) {
        typeKey = Object.keys(entry.type)[0];
    }
    if (!typeKey) return "other";
    const def = MapObjectDefs[typeKey] as MapObjectDef | undefined;
    if (!def) return "other";
    if (
        def.type === "obstacle" ||
        def.type === "decal" ||
        def.type === "building" ||
        def.type === "structure" ||
        def.type === "loot_spawner"
    ) {
        return def.type;
    }
    return "other";
}

function rotateLocalOffset90(d: Vec2, delta: number): Vec2 {
    const steps = ((delta % 4) + 4) % 4;
    switch (steps) {
        case 1:
            return v2.create(-d.y, d.x);
        case 2:
            return v2.create(-d.x, -d.y);
        case 3:
            return v2.create(d.y, -d.x);
        default:
            return v2.copy(d);
    }
}

/**
 * Phase-2 slot-based multi-selection & transform tool.
 *
 * Supports:
 *   - Click to select / Shift+click to toggle in multi-selection
 *   - Left-drag on empty canvas for marquee box-selection (Shift adds)
 *   - Whole sub-building selection & movement by default (`editSubBuildingChildren = false`)
 *   - First-class clickable, draggable, editable, deletable `loot_spawner` entries
 *   - Group drag, group rotate (Q/E), mirror X/Y, align, arrow-key nudge
 *   - Duplicate (Ctrl+D), Copy (Ctrl+C), Paste (Ctrl+V), Select All (Ctrl+A)
 */
export class SelectionTool {
    /** Selected canonical slots. Survives respawn cleanly. */
    selectedSlots: SelectionSlot[] = [];
    /** Hovered canonical slot, or null. */
    hoverSlot: SelectionSlot | null = null;
    /** Kept for quick empty-space checks. */
    hoverId = -1;

    /**
     * When false (default), clicking inside a nested sub-building selects
     * the sub-building entry on the active building so it moves as a whole.
     * Toggle true to reach into sub-buildings' own children directly.
     */
    editSubBuildingChildren = false;

    /** In-memory clipboard for Copy/Paste (works across layers & buildings). */
    clipboard: MapObjectEntry[] = [];

    private dragging = false;
    private dragAnchorWorld: Vec2 = v2.create(0, 0);
    private dragStarts: Array<{ slot: SelectionSlot; startLocal: Vec2; parentOri: number }> = [];
    private dragCoalesceKey = "";

    private marqueeActive = false;
    private marqueeAdditive = false;
    private marqueeStart: Vec2 = v2.create(0, 0);
    private marqueeEnd: Vec2 = v2.create(0, 0);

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

    isDragging(): boolean {
        return this.dragging || this.marqueeActive;
    }

    hasSelection(): boolean {
        return this.getSelectedList().length > 0;
    }

    selectionCount(): number {
        return this.getSelectedList().length;
    }

    isSlotSelected(parentBuildingType: string, mapObjectIndex: number): boolean {
        return this.selectedSlots.some(
            (s) =>
                s.parentBuildingType === parentBuildingType &&
                s.mapObjectIndex === mapObjectIndex,
        );
    }

    /** Resolve a single slot to its building context + entry. */
    resolveSlot(slot: SelectionSlot): ResolvedSelection | undefined {
        const parentDef = this.display.state.getDef(slot.parentBuildingType);
        if (!parentDef || parentDef.type !== "building") return undefined;
        const entry = parentDef.mapObjects[slot.mapObjectIndex];
        if (!entry) return undefined;

        // Try to grab world parentPos/parentOri from active building context or spawnMap
        const ctx = this.display.getActiveBuildingContext();
        let parentPos = ctx ? v2.copy(ctx.pos) : v2.create(0, 0);
        let parentOri = ctx ? ctx.ori : 0;
        if (!ctx || ctx.type !== slot.parentBuildingType) {
            for (const ref of this.display.state.spawnMap.values()) {
                if (ref.parentBuildingType === slot.parentBuildingType) {
                    parentPos = v2.copy(ref.parentPos);
                    parentOri = ref.parentOri;
                    break;
                }
            }
        }

        return {
            slot,
            kind: classifyEntryKind(entry),
            ref: {
                parentBuildingType: slot.parentBuildingType,
                parentPos,
                parentOri,
                mapObjectIndex: slot.mapObjectIndex,
            },
            entry,
        };
    }

    /** Returns the single selected item when exactly 1 item is selected. */
    getSelected(): ResolvedSelection | undefined {
        const list = this.getSelectedList();
        return list.length === 1 ? list[0] : undefined;
    }

    /** Returns all valid resolved selected items. */
    getSelectedList(): ResolvedSelection[] {
        const out: ResolvedSelection[] = [];
        for (const s of this.selectedSlots) {
            const r = this.resolveSlot(s);
            if (r) out.push(r);
        }
        return out;
    }

    /** Clear selection (kept compatible with select(-1)). */
    select(id: number): void {
        if (id === -1) {
            if (this.selectedSlots.length === 0) return;
            this.selectedSlots = [];
            this.dragging = false;
            this.notify();
            return;
        }
        const ref = this.display.state.lookupSpawn(id);
        if (!ref) {
            this.select(-1);
            return;
        }
        this.selectBySlot(ref.parentBuildingType, ref.mapObjectIndex, false);
    }

    selectBySlot(
        parentBuildingType: string,
        mapObjectIndex: number,
        additive = false,
    ): void {
        const target: SelectionSlot = { parentBuildingType, mapObjectIndex };
        if (additive) {
            const idx = this.selectedSlots.findIndex((s) => slotEq(s, target));
            if (idx >= 0) this.selectedSlots.splice(idx, 1);
            else this.selectedSlots.push(target);
        } else {
            this.selectedSlots = [target];
        }
        this.dragging = false;
        this.notify();
    }

    selectAll(): void {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return;
        const def = this.display.state.getDef(ctx.type);
        if (!def || def.type !== "building") return;
        this.selectedSlots = def.mapObjects.map((_, idx) => ({
            parentBuildingType: ctx.type,
            mapObjectIndex: idx,
        }));
        this.dragging = false;
        this.notify();
    }

    // -----------------------------------------------------------------
    // Single & Group Mutations (all undo-tracked)
    // -----------------------------------------------------------------

    setLocalPos(pos: Vec2, coalesceKey?: string): void {
        const sel = this.getSelected();
        if (!sel) return;
        this.display.state.pushUndo("Move object", coalesceKey);
        const parentDef = this.display.state.claim<BuildingDef>(sel.ref.parentBuildingType);
        if (!parentDef || parentDef.type !== "building") return;
        const entry = parentDef.mapObjects[sel.ref.mapObjectIndex];
        if (!entry) return;
        entry.pos = v2.copy(pos);
        this.display.state.notify();
        this.notify();
    }

    setScale(scale: number, coalesceKey?: string): void {
        const list = this.getSelectedList();
        if (list.length === 0) return;
        this.display.state.pushUndo(
            list.length === 1 ? "Scale object" : `Scale ${list.length} objects`,
            coalesceKey,
        );
        for (const item of list) {
            const parentDef = this.display.state.claim<BuildingDef>(item.ref.parentBuildingType);
            if (!parentDef || parentDef.type !== "building") continue;
            const entry = parentDef.mapObjects[item.ref.mapObjectIndex];
            if (entry) entry.scale = scale;
        }
        this.display.state.notify();
        this.notify();
    }

    rotateOri(delta: number): void {
        const list = this.getSelectedList();
        if (list.length === 0) return;
        this.display.state.pushUndo(
            list.length === 1 ? "Rotate object" : `Rotate ${list.length} objects`,
        );

        if (list.length === 1) {
            const item = list[0];
            const parentDef = this.display.state.claim<BuildingDef>(item.ref.parentBuildingType);
            if (!parentDef || parentDef.type !== "building") return;
            const entry = parentDef.mapObjects[item.ref.mapObjectIndex];
            if (entry) entry.ori = (((entry.ori + delta) % 4) + 4) % 4;
        } else {
            // Rotate group around its local midpoint
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            for (const item of list) {
                minX = Math.min(minX, item.entry.pos.x);
                minY = Math.min(minY, item.entry.pos.y);
                maxX = Math.max(maxX, item.entry.pos.x);
                maxY = Math.max(maxY, item.entry.pos.y);
            }
            const cx = Math.round(((minX + maxX) * 0.5) * 4) / 4;
            const cy = Math.round(((minY + maxY) * 0.5) * 4) / 4;
            for (const item of list) {
                const parentDef = this.display.state.claim<BuildingDef>(item.ref.parentBuildingType);
                if (!parentDef || parentDef.type !== "building") continue;
                const entry = parentDef.mapObjects[item.ref.mapObjectIndex];
                if (!entry) continue;
                const rel = v2.create(entry.pos.x - cx, entry.pos.y - cy);
                const rot = rotateLocalOffset90(rel, delta);
                entry.pos = v2.create(
                    Number((cx + rot.x).toFixed(3)),
                    Number((cy + rot.y).toFixed(3)),
                );
                entry.ori = (((entry.ori + delta) % 4) + 4) % 4;
            }
        }
        this.display.state.notify();
        this.notify();
    }

    mirrorSelected(axis: "x" | "y"): void {
        const list = this.getSelectedList();
        if (list.length === 0) return;
        this.display.state.pushUndo(
            `Mirror ${axis.toUpperCase()} (${list.length})`,
        );

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const item of list) {
            minX = Math.min(minX, item.entry.pos.x);
            minY = Math.min(minY, item.entry.pos.y);
            maxX = Math.max(maxX, item.entry.pos.x);
            maxY = Math.max(maxY, item.entry.pos.y);
        }
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;

        for (const item of list) {
            const parentDef = this.display.state.claim<BuildingDef>(item.ref.parentBuildingType);
            if (!parentDef || parentDef.type !== "building") continue;
            const entry = parentDef.mapObjects[item.ref.mapObjectIndex];
            if (!entry) continue;
            if (axis === "x") {
                entry.pos = v2.create(
                    Number((2 * cx - entry.pos.x).toFixed(3)),
                    entry.pos.y,
                );
                if (entry.ori % 4 === 0) entry.ori = 2;
                else if (entry.ori % 4 === 2) entry.ori = 0;
            } else {
                entry.pos = v2.create(
                    entry.pos.x,
                    Number((2 * cy - entry.pos.y).toFixed(3)),
                );
                if (entry.ori % 4 === 1) entry.ori = 3;
                else if (entry.ori % 4 === 3) entry.ori = 1;
            }
        }
        this.display.state.notify();
        this.notify();
    }

    alignSelected(mode: AlignMode): void {
        const list = this.getSelectedList();
        if (list.length < 2) return;
        this.display.state.pushUndo(`Align ${mode} (${list.length})`);

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const item of list) {
            minX = Math.min(minX, item.entry.pos.x);
            minY = Math.min(minY, item.entry.pos.y);
            maxX = Math.max(maxX, item.entry.pos.x);
            maxY = Math.max(maxY, item.entry.pos.y);
        }
        const midX = (minX + maxX) * 0.5;
        const midY = (minY + maxY) * 0.5;

        for (const item of list) {
            const parentDef = this.display.state.claim<BuildingDef>(item.ref.parentBuildingType);
            if (!parentDef || parentDef.type !== "building") continue;
            const entry = parentDef.mapObjects[item.ref.mapObjectIndex];
            if (!entry) continue;
            if (mode === "left") entry.pos.x = minX;
            else if (mode === "centerX") entry.pos.x = midX;
            else if (mode === "right") entry.pos.x = maxX;
            else if (mode === "bottom") entry.pos.y = minY;
            else if (mode === "centerY") entry.pos.y = midY;
            else if (mode === "top") entry.pos.y = maxY;
        }
        this.display.state.notify();
        this.notify();
    }

    nudgeSelected(worldDx: number, worldDy: number): void {
        const list = this.getSelectedList();
        if (list.length === 0) return;
        this.display.state.pushUndo(
            list.length === 1 ? "Nudge object" : `Nudge ${list.length} objects`,
            "nudge",
        );
        for (const item of list) {
            const parentDef = this.display.state.claim<BuildingDef>(item.ref.parentBuildingType);
            if (!parentDef || parentDef.type !== "building") continue;
            const entry = parentDef.mapObjects[item.ref.mapObjectIndex];
            if (!entry) continue;
            const localDelta = inverseAddAdjust(
                v2.create(worldDx, worldDy),
                item.ref.parentOri,
            );
            entry.pos = v2.create(
                Number((entry.pos.x + localDelta.x).toFixed(3)),
                Number((entry.pos.y + localDelta.y).toFixed(3)),
            );
        }
        this.display.state.notify();
        this.notify();
    }

    duplicateSelected(): number {
        const list = this.getSelectedList();
        if (list.length === 0) return 0;
        const step = this.display.snapStep > 0 ? Math.max(this.display.snapStep, 1) : 1;
        this.display.state.pushUndo(
            list.length === 1 ? "Duplicate object" : `Duplicate ${list.length} objects`,
        );

        const newSlots: SelectionSlot[] = [];
        for (const item of list) {
            const parentDef = this.display.state.claim<BuildingDef>(item.ref.parentBuildingType);
            if (!parentDef || parentDef.type !== "building") continue;
            const copy = cloneDef(item.entry);
            copy.pos = v2.create(
                Number((copy.pos.x + step).toFixed(3)),
                Number((copy.pos.y - step).toFixed(3)),
            );
            parentDef.mapObjects.push(copy);
            newSlots.push({
                parentBuildingType: item.ref.parentBuildingType,
                mapObjectIndex: parentDef.mapObjects.length - 1,
            });
        }
        this.selectedSlots = newSlots;
        this.display.state.notify();
        this.notify();
        return newSlots.length;
    }

    copySelected(): number {
        const list = this.getSelectedList();
        if (list.length === 0) return 0;
        this.clipboard = list.map((item) => cloneDef(item.entry));
        return this.clipboard.length;
    }

    pasteClipboard(): number {
        if (this.clipboard.length === 0) return 0;
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return 0;
        const def = this.display.state.claim<BuildingDef>(ctx.type);
        if (!def || def.type !== "building") return 0;

        this.display.state.pushUndo(`Paste ${this.clipboard.length} object(s)`);
        const step = this.display.snapStep > 0 ? Math.max(this.display.snapStep, 1) : 1;
        const newSlots: SelectionSlot[] = [];
        for (const src of this.clipboard) {
            const copy = cloneDef(src);
            copy.pos = v2.create(
                Number((copy.pos.x + step).toFixed(3)),
                Number((copy.pos.y - step).toFixed(3)),
            );
            def.mapObjects.push(copy);
            newSlots.push({
                parentBuildingType: ctx.type,
                mapObjectIndex: def.mapObjects.length - 1,
            });
        }
        // Shift clipboard so repeated Ctrl+V cascades neatly
        for (const c of this.clipboard) {
            c.pos = v2.create(
                Number((c.pos.x + step).toFixed(3)),
                Number((c.pos.y - step).toFixed(3)),
            );
        }
        this.selectedSlots = newSlots;
        this.display.state.notify();
        this.notify();
        return newSlots.length;
    }

    deleteSelected(): void {
        const list = this.getSelectedList();
        if (list.length === 0) return;
        this.display.state.pushUndo(
            list.length === 1 ? "Delete object" : `Delete ${list.length} objects`,
        );

        // Group indices by parentBuildingType and splice in descending index order
        const byParent = new Map<string, number[]>();
        for (const item of list) {
            const arr = byParent.get(item.ref.parentBuildingType) ?? [];
            arr.push(item.ref.mapObjectIndex);
            byParent.set(item.ref.parentBuildingType, arr);
        }
        for (const [parentType, indices] of byParent.entries()) {
            const parentDef = this.display.state.claim<BuildingDef>(parentType);
            if (!parentDef || parentDef.type !== "building") continue;
            const uniqueSorted = [...new Set(indices)].sort((a, b) => b - a);
            for (const idx of uniqueSorted) {
                if (idx >= 0 && idx < parentDef.mapObjects.length) {
                    parentDef.mapObjects.splice(idx, 1);
                }
            }
        }
        this.selectedSlots = [];
        this.dragging = false;
        this.display.state.notify();
        this.notify();
    }

    // -----------------------------------------------------------------
    // Hit-Testing & Marquee Helpers
    // -----------------------------------------------------------------

    private getLootSlotsOnActiveBuilding(): Array<{
        slot: SelectionSlot;
        worldPos: Vec2;
        entry: MapObjectEntry;
        isPool: boolean;
        isSpecificItem: boolean;
    }> {
        const out: Array<{
            slot: SelectionSlot;
            worldPos: Vec2;
            entry: MapObjectEntry;
            isPool: boolean;
            isSpecificItem: boolean;
        }> = [];
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return out;
        const def = this.display.state.getDef(ctx.type);
        if (!def || def.type !== "building") return out;

        for (let i = 0; i < def.mapObjects.length; i++) {
            const entry = def.mapObjects[i];
            if (classifyEntryKind(entry) !== "loot_spawner") continue;
            const isPool = typeof entry.type === "object" && entry.type !== null;
            const isSpecificItem =
                typeof entry.type === "string" && entry.type.startsWith("loot_item__");
            const worldPos = math.addAdjust(ctx.pos, entry.pos, ctx.ori);
            out.push({
                slot: { parentBuildingType: ctx.type, mapObjectIndex: i },
                worldPos,
                entry,
                isPool,
                isSpecificItem,
            });
        }
        return out;
    }

    private hitTest(worldPos: Vec2): SelectionSlot | null {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return null;

        let bestSlot: SelectionSlot | null = null;
        let bestArea = Infinity;

        // 1. Check loot spawners first (small precise clickable targets)
        for (const loot of this.getLootSlotsOnActiveBuilding()) {
            const dSq = v2.lengthSqr(v2.sub(worldPos, loot.worldPos));
            if (dSq <= LOOT_HIT_RAD * LOOT_HIT_RAD) {
                const area = Math.PI * LOOT_HIT_RAD * LOOT_HIT_RAD;
                if (area < bestArea) {
                    bestArea = area;
                    bestSlot = loot.slot;
                }
            }
        }

        const considerObj = (id: number, col: Collider) => {
            const ref = this.display.state.lookupSpawn(id);
            if (!ref) return;
            // Unless editSubBuildingChildren is on, only hit direct children
            // of the active building so nested sub-buildings move as a whole!
            if (!this.editSubBuildingChildren && ref.parentBuildingType !== ctx.type) {
                return;
            }
            let inside = false;
            let area: number;
            if (col.type === collider.Type.Circle) {
                inside = v2.lengthSqr(v2.sub(worldPos, col.pos)) <= col.rad * col.rad;
                area = Math.PI * col.rad * col.rad;
            } else {
                inside = coldet.testPointAabb(worldPos, col.min, col.max);
                area = (col.max.x - col.min.x) * (col.max.y - col.min.y);
            }
            if (inside && area < bestArea) {
                bestArea = area;
                bestSlot = {
                    parentBuildingType: ref.parentBuildingType,
                    mapObjectIndex: ref.mapObjectIndex,
                };
            }
        };

        const activeLayer = this.display.getActiveGameLayer();
        for (const o of this.display.map.m_obstaclePool.m_getPool()) {
            if (o.active && o.collider && o.layer === activeLayer) {
                considerObj(o.__id, o.collider);
            }
        }
        for (const o of this.display.decalBarn.decalPool.m_getPool()) {
            if (o.active && o.collider && o.layer === activeLayer) {
                considerObj(o.__id, o.collider);
            }
        }
        for (const o of this.display.map.m_buildingPool.m_getPool()) {
            if (o.active && o.bounds && o.layer === activeLayer) {
                considerObj(o.__id, o.bounds);
            }
        }
        for (const o of this.display.map.m_structurePool.m_getPool()) {
            if (o.active && o.aabb) {
                considerObj(o.__id, o.aabb);
            }
        }

        return bestSlot;
    }

    private collectSlotsInBox(boxMin: Vec2, boxMax: Vec2): SelectionSlot[] {
        const ctx = this.display.getActiveBuildingContext();
        if (!ctx) return [];
        const def = this.display.state.getDef(ctx.type);
        if (!def || def.type !== "building") return [];

        const matched: SelectionSlot[] = [];
        for (let i = 0; i < def.mapObjects.length; i++) {
            const entry = def.mapObjects[i];
            const wp = math.addAdjust(ctx.pos, entry.pos, ctx.ori);
            if (coldet.testPointAabb(wp, boxMin, boxMax)) {
                matched.push({ parentBuildingType: ctx.type, mapObjectIndex: i });
            }
        }
        return matched;
    }

    // -----------------------------------------------------------------
    // Per-Frame Update
    // -----------------------------------------------------------------

    update(input: InputHandler): void {
        const worldPos = this.cursorWorld(input);
        const overUi = this.cursorOverUi(input);
        const panning = this.display.isPanning || input.keyDown(Key.Space);

        if (worldPos && !overUi && !panning) {
            this.hoverSlot = this.hitTest(worldPos);
            this.hoverId = this.hoverSlot ? this.hoverSlot.mapObjectIndex : -1;
        } else {
            this.hoverSlot = null;
            this.hoverId = -1;
        }

        const shift = input.keyDown(Key.Shift);
        const clicked = !panning && !overUi && input.mousePressed(MouseButton.Left);

        if (clicked && worldPos) {
            if (this.hoverSlot) {
                const alreadySel = this.isSlotSelected(
                    this.hoverSlot.parentBuildingType,
                    this.hoverSlot.mapObjectIndex,
                );
                if (shift) {
                    this.selectBySlot(
                        this.hoverSlot.parentBuildingType,
                        this.hoverSlot.mapObjectIndex,
                        true,
                    );
                } else if (!alreadySel) {
                    this.selectBySlot(
                        this.hoverSlot.parentBuildingType,
                        this.hoverSlot.mapObjectIndex,
                        false,
                    );
                }

                // Start group drag if the clicked item is now selected
                if (
                    this.isSlotSelected(
                        this.hoverSlot.parentBuildingType,
                        this.hoverSlot.mapObjectIndex,
                    )
                ) {
                    this.dragging = true;
                    this.dragAnchorWorld = v2.copy(worldPos);
                    this.dragCoalesceKey = `groupDrag:${Date.now()}`;
                    this.dragStarts = this.getSelectedList().map((item) => ({
                        slot: item.slot,
                        startLocal: v2.copy(item.entry.pos),
                        parentOri: item.ref.parentOri,
                    }));
                }
            } else {
                // Empty canvas: begin marquee box-select
                if (!shift && this.selectedSlots.length > 0) {
                    this.selectedSlots = [];
                    this.notify();
                }
                this.marqueeActive = true;
                this.marqueeAdditive = shift;
                this.marqueeStart = v2.copy(worldPos);
                this.marqueeEnd = v2.copy(worldPos);
            }
        }

        // Handle marquee drag
        if (this.marqueeActive) {
            if (worldPos) this.marqueeEnd = v2.copy(worldPos);
            if (!input.mouseDown(MouseButton.Left) || panning) {
                const min = v2.create(
                    Math.min(this.marqueeStart.x, this.marqueeEnd.x),
                    Math.min(this.marqueeStart.y, this.marqueeEnd.y),
                );
                const max = v2.create(
                    Math.max(this.marqueeStart.x, this.marqueeEnd.x),
                    Math.max(this.marqueeStart.y, this.marqueeEnd.y),
                );
                if (!panning && (max.x - min.x > 0.15 || max.y - min.y > 0.15)) {
                    const hits = this.collectSlotsInBox(min, max);
                    if (this.marqueeAdditive) {
                        for (const h of hits) {
                            if (!this.isSlotSelected(h.parentBuildingType, h.mapObjectIndex)) {
                                this.selectedSlots.push(h);
                            }
                        }
                    } else {
                        this.selectedSlots = hits;
                    }
                    this.notify();
                }
                this.marqueeActive = false;
            }
        }

        // Handle group drag
        if (this.dragging) {
            if (!input.mouseDown(MouseButton.Left) || panning) {
                this.dragging = false;
            } else if (worldPos && this.dragStarts.length > 0) {
                const rawDelta = v2.sub(worldPos, this.dragAnchorWorld);
                const worldDelta = this.display.snapPos(rawDelta, shift);
                let changed = false;
                for (const ds of this.dragStarts) {
                    const localDelta = inverseAddAdjust(worldDelta, ds.parentOri);
                    const nextX = Number((ds.startLocal.x + localDelta.x).toFixed(3));
                    const nextY = Number((ds.startLocal.y + localDelta.y).toFixed(3));
                    const def = this.display.state.getDef(ds.slot.parentBuildingType);
                    if (!def || def.type !== "building") continue;
                    const cur = def.mapObjects[ds.slot.mapObjectIndex];
                    if (
                        cur &&
                        (Math.abs(cur.pos.x - nextX) > 1e-4 ||
                            Math.abs(cur.pos.y - nextY) > 1e-4)
                    ) {
                        changed = true;
                        break;
                    }
                }
                if (changed) {
                    this.display.state.pushUndo(
                        this.dragStarts.length === 1
                            ? "Move object"
                            : `Move ${this.dragStarts.length} objects`,
                        this.dragCoalesceKey,
                    );
                    for (const ds of this.dragStarts) {
                        const parentDef = this.display.state.claim<BuildingDef>(
                            ds.slot.parentBuildingType,
                        );
                        if (!parentDef || parentDef.type !== "building") continue;
                        const entry = parentDef.mapObjects[ds.slot.mapObjectIndex];
                        if (!entry) continue;
                        const localDelta = inverseAddAdjust(worldDelta, ds.parentOri);
                        entry.pos = v2.create(
                            Number((ds.startLocal.x + localDelta.x).toFixed(3)),
                            Number((ds.startLocal.y + localDelta.y).toFixed(3)),
                        );
                    }
                    this.display.state.notify();
                }
            }
        }

        // Hotkeys
        const activeEl = document.activeElement;
        const focusedInput =
            activeEl instanceof HTMLInputElement ||
            activeEl instanceof HTMLTextAreaElement ||
            activeEl instanceof HTMLSelectElement;
        if (!focusedInput) {
            if (input.keyPressed(Key.Q)) this.rotateOri(-1);
            if (input.keyPressed(Key.E)) this.rotateOri(1);
            if (input.keyPressed(46) || input.keyPressed(Key.Backspace)) {
                this.deleteSelected();
            }
            if (input.keyPressed(Key.Escape)) this.select(-1);

            // Arrow-key nudging
            const nudgeStep = shift
                ? 0.1
                : this.display.snapStep > 0
                  ? this.display.snapStep
                  : 0.5;
            if (input.keyPressed(37)) this.nudgeSelected(-nudgeStep, 0); // Left
            if (input.keyPressed(39)) this.nudgeSelected(nudgeStep, 0); // Right
            if (input.keyPressed(38)) this.nudgeSelected(0, nudgeStep); // Up
            if (input.keyPressed(40)) this.nudgeSelected(0, -nudgeStep); // Down
        }

        this.drawOverlays();
    }

    private drawOverlays(): void {
        const activeLayer = this.display.getActiveGameLayer();

        const checkSlotState = (
            parentType: string,
            idx: number,
        ): "selected" | "hover" | null => {
            if (this.isSlotSelected(parentType, idx)) return "selected";
            if (
                this.hoverSlot &&
                this.hoverSlot.parentBuildingType === parentType &&
                this.hoverSlot.mapObjectIndex === idx
            ) {
                return "hover";
            }
            return null;
        };

        // 1. Spawned obstacles, decals, sub-buildings, sub-structures
        for (const o of this.display.map.m_obstaclePool.m_getPool()) {
            if (!o.active || !o.collider || o.layer !== activeLayer) continue;
            const ref = this.display.state.lookupSpawn(o.__id);
            if (!ref) continue;
            const st = checkSlotState(ref.parentBuildingType, ref.mapObjectIndex);
            if (st === "selected") {
                editorOverlay.addCollider(o.collider, HIGHLIGHT_COLOR, 0.14, 2);
            } else if (st === "hover") {
                editorOverlay.addCollider(o.collider, HOVER_COLOR, 0.07, 1.5);
            }
        }
        for (const o of this.display.decalBarn.decalPool.m_getPool()) {
            if (!o.active || !o.collider || o.layer !== activeLayer) continue;
            const ref = this.display.state.lookupSpawn(o.__id);
            if (!ref) continue;
            const st = checkSlotState(ref.parentBuildingType, ref.mapObjectIndex);
            if (st === "selected") {
                editorOverlay.addCollider(o.collider, HIGHLIGHT_COLOR, 0.14, 2);
            } else if (st === "hover") {
                editorOverlay.addCollider(o.collider, HOVER_COLOR, 0.07, 1.5);
            }
        }
        for (const o of this.display.map.m_buildingPool.m_getPool()) {
            if (!o.active || !o.bounds || o.layer !== activeLayer) continue;
            const ref = this.display.state.lookupSpawn(o.__id);
            if (!ref) continue;
            const st = checkSlotState(ref.parentBuildingType, ref.mapObjectIndex);
            if (st === "selected") {
                editorOverlay.addCollider(o.bounds, HIGHLIGHT_COLOR, 0.1, 2.5);
            } else if (st === "hover") {
                editorOverlay.addCollider(o.bounds, HOVER_COLOR, 0.05, 1.8);
            }
        }
        for (const o of this.display.map.m_structurePool.m_getPool()) {
            if (!o.active || !o.aabb) continue;
            const ref = this.display.state.lookupSpawn(o.__id);
            if (!ref) continue;
            const st = checkSlotState(ref.parentBuildingType, ref.mapObjectIndex);
            if (st === "selected") {
                editorOverlay.addCollider(o.aabb, HIGHLIGHT_COLOR, 0.1, 2.5);
            } else if (st === "hover") {
                editorOverlay.addCollider(o.aabb, HOVER_COLOR, 0.05, 1.8);
            }
        }

        // 2. Always draw crisp selectable markers for loot spawners on the active building
        for (const loot of this.getLootSlotsOnActiveBuilding()) {
            const st = checkSlotState(
                loot.slot.parentBuildingType,
                loot.slot.mapObjectIndex,
            );
            const baseColor = loot.isPool
                ? LOOT_POOL_COLOR
                : loot.isSpecificItem
                  ? LOOT_ITEM_COLOR
                  : LOOT_COLOR;
            const color =
                st === "selected"
                    ? HIGHLIGHT_COLOR
                    : st === "hover"
                      ? HOVER_COLOR
                      : baseColor;
            const s = st === "selected" ? 0.65 : 0.45;
            editorOverlay.addCircle(
                loot.worldPos,
                s,
                color,
                st === "selected" ? 0.3 : 0.15,
                st === "selected" ? 2.2 : 1.5,
            );
            editorOverlay.addLine(
                v2.create(loot.worldPos.x - s, loot.worldPos.y),
                v2.create(loot.worldPos.x + s, loot.worldPos.y),
                color,
                1.5,
            );
            editorOverlay.addLine(
                v2.create(loot.worldPos.x, loot.worldPos.y - s),
                v2.create(loot.worldPos.x, loot.worldPos.y + s),
                color,
                1.5,
            );
        }

        // 3. Marquee box
        if (this.marqueeActive) {
            const min = v2.create(
                Math.min(this.marqueeStart.x, this.marqueeEnd.x),
                Math.min(this.marqueeStart.y, this.marqueeEnd.y),
            );
            const max = v2.create(
                Math.max(this.marqueeStart.x, this.marqueeEnd.x),
                Math.max(this.marqueeStart.y, this.marqueeEnd.y),
            );
            editorOverlay.addAabb(min, max, MARQUEE_COLOR, 0.18, 1.5);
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

