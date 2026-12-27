import { coldet } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { util } from "../../../shared/utils/util";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import { debugLines } from "../../src/debug/debugLines";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import { inverseAddAdjust } from "./editorState";

const HIGHLIGHT_COLOR = 0xffff00;
const HOVER_COLOR = 0x66aaff;

/** Snap step (world units) for drag operations. Hold Shift to disable. */
const SNAP_STEP = 0.5;

/**
 * Phase-1 selection + transform tool.
 *
 * Hit-tests the active map's obstacle and decal pools against the cursor,
 * draws a highlight box around the selected object, and supports:
 *   - left-click to select / deselect
 *   - left-drag to move (snap to {@link SNAP_STEP}, hold Shift for free)
 *   - Q / E to rotate ori (counter-/clockwise, wraps 0..3)
 *   - Delete / Backspace to remove the entry from def.mapObjects
 *   - Escape to clear the selection
 *
 * All mutations go through {@link EditorDisplay.state} so the respawn
 * pipeline picks them up automatically.
 */
export class SelectionTool {
    /** Currently selected client-object `__id`, or -1 if nothing. */
    selectedId = -1;
    /** Hover preview id, or -1. */
    hoverId = -1;

    /** Set when the user pressed mouse-down on the selected obj. */
    private dragging = false;
    /** Drag offset in world space (cursor - obj.pos at drag-start). */
    private dragOffset: Vec2 = v2.create(0, 0);

    /**
     * The Browse-tab inspector subscribes here; we fire whenever the
     * selection changes so it can re-render its bindings against the
     * new entry. Phase 1 just needs a single listener but we model it
     * as an array so future tools (Walls, Obstacles) can share.
     */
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

    /** True iff the user is currently mid-drag of the selected entry. */
    isDragging(): boolean {
        return this.dragging;
    }

    /** True iff the inspector should show controls. */
    hasSelection(): boolean {
        return this.selectedId !== -1 && this.getSelected() !== undefined;
    }

    /**
     * Resolves the selection to its live spawned client object plus
     * the spawn ref + the canonical mapObjects entry it edits.
     * Returns undefined if anything is stale (post-respawn, pre-rebind).
     */
    getSelected():
        | {
              objId: number;
              kind: "obstacle" | "decal" | "building" | "structure" | "other";
              ref: import("./editorState").SpawnRef;
              entry: {
                  type?: string | Record<string, number>;
                  pos: Vec2;
                  scale: number;
                  ori: number;
                  inheritOri?: boolean;
                  ignoreMapSpawnReplacement?: boolean;
                  puzzlePiece?: string;
              };
          }
        | undefined {
        if (this.selectedId === -1) return undefined;
        const ref = this.display.state.lookupSpawn(this.selectedId);
        if (!ref) return undefined;
        const parentDef = this.display.state.getDef(ref.parentBuildingType);
        if (!parentDef || parentDef.type !== "building") return undefined;
        const entry = parentDef.mapObjects[ref.mapObjectIndex];
        if (!entry) return undefined;
        return { objId: this.selectedId, kind: ref.kind, ref, entry };
    }

    /** Find the object id under `worldPos`, preferring smaller colliders. */
    private hitTest(worldPos: Vec2): number {
        let bestId = -1;
        let bestArea = Infinity;

        const consider = (id: number, col: import("../../../shared/utils/coldet").Collider) => {
            if (!this.display.state.lookupSpawn(id)) return;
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
                bestId = id;
            }
        };

        for (const o of this.display.map.m_obstaclePool.m_getPool()) {
            if (o.active && o.collider) consider(o.__id, o.collider);
        }
        for (const o of this.display.decalBarn.decalPool.m_getPool()) {
            if (o.active && o.collider) consider(o.__id, o.collider);
        }
        return bestId;
    }

    /**
     * Lookup the live client object so we can read its current world
     * pos when starting a drag (the def's local pos may be out of date
     * relative to the visualization in the same frame as a respawn).
     */
    private getObjPos(id: number): Vec2 | undefined {
        for (const o of this.display.map.m_obstaclePool.m_getPool()) {
            if (o.active && o.__id === id) return v2.copy(o.pos);
        }
        for (const o of this.display.decalBarn.decalPool.m_getPool()) {
            if (o.active && o.__id === id) return v2.copy(o.pos);
        }
        return undefined;
    }

    /** Public: select by id (clears if -1 or unknown). */
    select(id: number): void {
        if (id !== -1 && !this.display.state.lookupSpawn(id)) id = -1;
        if (id === this.selectedId) return;
        this.selectedId = id;
        this.dragging = false;
        this.notify();
    }

    /**
     * Mutate the selected entry's `ori` by `delta` (mod 4) and respawn.
     */
    rotateOri(delta: number): void {
        const sel = this.getSelected();
        if (!sel) return;
        const parentDef = this.display.state.claim(sel.ref.parentBuildingType);
        if (!parentDef || parentDef.type !== "building") return;
        const entry = parentDef.mapObjects[sel.ref.mapObjectIndex];
        entry.ori = (((entry.ori + delta) % 4) + 4) % 4;
        // Reselect the same mapObjects index after respawn so the
        // inspector keeps pointing at the user's last pick.
        this.queueReselect(sel.ref);
        this.display.state.notify();
    }

    /** Set the entry's local pos (already in building-local coords). */
    setLocalPos(pos: Vec2): void {
        const sel = this.getSelected();
        if (!sel) return;
        const parentDef = this.display.state.claim(sel.ref.parentBuildingType);
        if (!parentDef || parentDef.type !== "building") return;
        const entry = parentDef.mapObjects[sel.ref.mapObjectIndex];
        entry.pos = v2.copy(pos);
        this.queueReselect(sel.ref);
        this.display.state.notify();
    }

    setScale(scale: number): void {
        const sel = this.getSelected();
        if (!sel) return;
        const parentDef = this.display.state.claim(sel.ref.parentBuildingType);
        if (!parentDef || parentDef.type !== "building") return;
        const entry = parentDef.mapObjects[sel.ref.mapObjectIndex];
        entry.scale = scale;
        this.queueReselect(sel.ref);
        this.display.state.notify();
    }

    /** Remove the entry from def.mapObjects and respawn. Indices shift. */
    deleteSelected(): void {
        const sel = this.getSelected();
        if (!sel) return;
        const parentDef = this.display.state.claim(sel.ref.parentBuildingType);
        if (!parentDef || parentDef.type !== "building") return;
        parentDef.mapObjects.splice(sel.ref.mapObjectIndex, 1);
        this.selectedId = -1;
        this.dragging = false;
        this.display.state.notify();
        this.notify();
    }

    /**
     * After a respawn, all `__id`s are different. We hold the (parentType,
     * index) pair the user last edited and, on the next post-respawn
     * frame, walk spawnMap to find whichever new id matches.
     */
    private pendingReselect: {
        parentBuildingType: string;
        mapObjectIndex: number;
    } | null = null;

    private queueReselect(ref: import("./editorState").SpawnRef): void {
        this.pendingReselect = {
            parentBuildingType: ref.parentBuildingType,
            mapObjectIndex: ref.mapObjectIndex,
        };
    }

    private resolvePendingReselect(): void {
        if (!this.pendingReselect) return;
        const want = this.pendingReselect;
        for (const [id, ref] of this.display.state.spawnMap) {
            if (
                ref.parentBuildingType === want.parentBuildingType &&
                ref.mapObjectIndex === want.mapObjectIndex
            ) {
                this.selectedId = id;
                this.pendingReselect = null;
                this.notify();
                return;
            }
        }
        // Couldn't relocate (entry was deleted or its weighted pool
        // collapsed to nothing); just drop the selection.
        this.pendingReselect = null;
        this.selectedId = -1;
        this.notify();
    }

    /**
     * Per-frame update. Reads input through {@link InputHandler} which
     * the editor is already polling (matches the `ui.m_update` pattern).
     * Draws hover/selection highlights via debugLines so they integrate
     * with the existing debug overlay.
     */
    update(input: InputHandler): void {
        // Reselect after respawn if needed.
        if (this.pendingReselect) this.resolvePendingReselect();

        // Hover.
        const worldPos = this.cursorWorld(input);
        if (worldPos) {
            this.hoverId = this.hitTest(worldPos);
        } else {
            this.hoverId = -1;
        }

        // Selection click. We treat *only* left-click without buttons-
        // already-down as a click; drag on the canvas (mouse already
        // down with movement) is handled by the existing pan logic in
        // editorUi when nothing is selected, and by us when something is.
        // Suppress when the cursor is over the tweakpane sidebar so
        // clicking inspector controls doesn't deselect the entry the
        // inspector is editing.
        const clicked =
            input.mousePressed(MouseButton.Left) && !this.cursorOverUi(input);
        if (clicked && worldPos) {
            // If clicking on the currently selected obj, begin drag;
            // otherwise change selection (or clear if hit nothing).
            if (this.hoverId !== -1 && this.hoverId === this.selectedId) {
                const objPos = this.getObjPos(this.selectedId);
                if (objPos) {
                    this.dragging = true;
                    this.dragOffset = v2.sub(worldPos, objPos);
                }
            } else if (this.hoverId !== -1) {
                this.select(this.hoverId);
                // Allow drag immediately on the new selection too.
                const objPos = this.getObjPos(this.hoverId);
                if (objPos) {
                    this.dragging = true;
                    this.dragOffset = v2.sub(worldPos, objPos);
                }
            } else {
                this.select(-1);
            }
        }

        // Drag.
        if (this.dragging) {
            if (!input.mouseDown(MouseButton.Left)) {
                this.dragging = false;
            } else if (worldPos) {
                const sel = this.getSelected();
                if (sel) {
                    let target = v2.sub(worldPos, this.dragOffset);
                    // Snap unless Shift is held.
                    if (!input.keyDown(Key.Shift)) {
                        target = v2.create(
                            Math.round(target.x / SNAP_STEP) * SNAP_STEP,
                            Math.round(target.y / SNAP_STEP) * SNAP_STEP,
                        );
                    }
                    // Convert world target -> parent-local pos.
                    const local = inverseAddAdjust(
                        v2.sub(target, sel.ref.parentPos),
                        sel.ref.parentOri,
                    );
                    // Only respawn on actual change to avoid rebuilding
                    // the whole building every mousemove tick when the
                    // cursor sits between snap points.
                    if (
                        Math.abs(local.x - sel.entry.pos.x) > 1e-4 ||
                        Math.abs(local.y - sel.entry.pos.y) > 1e-4
                    ) {
                        this.setLocalPos(local);
                    }
                }
            }
        }

        // Hotkeys. Match the editor's convention that we don't fire
        // when an input element has focus (pos input on Browse tab).
        const focusedInput = document.activeElement instanceof HTMLInputElement;
        if (!focusedInput) {
            if (input.keyPressed(Key.Q)) this.rotateOri(-1);
            if (input.keyPressed(Key.E)) this.rotateOri(1);
            // The Key enum doesn't expose Delete; 46 is the standard
            // keycode for the dedicated Delete key.
            if (input.keyPressed(46) || input.keyPressed(Key.Backspace)) {
                this.deleteSelected();
            }
            if (input.keyPressed(Key.Escape)) this.select(-1);
        }

        // Highlights.
        for (const o of this.display.map.m_obstaclePool.m_getPool()) {
            if (!o.active || !o.collider) continue;
            if (o.__id === this.selectedId) {
                debugLines.addCollider(o.collider, HIGHLIGHT_COLOR, 0);
            } else if (o.__id === this.hoverId) {
                debugLines.addCollider(o.collider, HOVER_COLOR, 0);
            }
        }
        for (const o of this.display.decalBarn.decalPool.m_getPool()) {
            if (!o.active || !o.collider) continue;
            if (o.__id === this.selectedId) {
                debugLines.addCollider(o.collider, HIGHLIGHT_COLOR, 0);
            } else if (o.__id === this.hoverId) {
                debugLines.addCollider(o.collider, HOVER_COLOR, 0);
            }
        }
    }

    /**
     * Map the cursor's last screen position to world coords. The editor
     * tracks `mousePos` on InputHandler; we go through Camera so the
     * conversion matches everything else (zoom, pan).
     */
    private cursorWorld(input: InputHandler): Vec2 | undefined {
        const m = input.mousePos;
        if (!m) return undefined;
        return this.display.camera.m_screenToPoint(v2.create(m.x, m.y));
    }

    /**
     * True iff the cursor is currently over the tweakpane sidebar (or
     * any other non-canvas overlay). Used to suppress click-handling
     * so the user can interact with the inspector without losing the
     * selection that the inspector is editing.
     */
    private cursorOverUi(input: InputHandler): boolean {
        const m = input.mousePos;
        if (!m) return false;
        const el = document.elementFromPoint(m.x, m.y);
        if (!el) return false;
        // editor-ui hosts the tweakpane root. Anything that's not the
        // canvas (or a descendant of it) counts as "over UI" for the
        // purposes of selection clicks.
        if (el.id === "cvs") return false;
        return !!el.closest("#editor-ui");
    }
}

// Suppress unused-import warning for `math` and `util` when tree-shaken.
void math;
void util;
