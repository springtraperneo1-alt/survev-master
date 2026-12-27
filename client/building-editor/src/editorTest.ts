import { collider } from "../../../shared/utils/collider";
import { v2, type Vec2 } from "../../../shared/utils/v2";
import { debugLines } from "../../src/debug/debugLines";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";

const PLAYER_RADIUS = 1;
const DEFAULT_SPEED = 12;
const MELEE_REACH = 2.0;
const MELEE_RADIUS = 1.4;
const MELEE_COOLDOWN = 0.4;

const SWING_READY_COLOR = 0x66ffaa;
const SWING_HOT_COLOR = 0xff8866;

/**
 * Phase-7 client-only test mode.
 *
 * When {@link enabled} is true the active player is driven by raw
 * WASD input, aimed at the cursor, and can swing the equipped melee
 * (bayonet_rugged, equipped in {@link EditorDisplay.init}). All
 * physics run against shared {@link collider}/coldet primitives â€” no
 * server, no netcode. Hits despawn the obstacle outright; we don't
 * model health since the goal is just to walk through your authored
 * geometry and verify it feels correct.
 *
 * Tool ownership:
 *   - Setting {@link enabled} flips {@link EditorDisplay.activeTool}
 *     to `"test"` so other tools / pan handler stop consuming input.
 *   - All editing tools (selection / wall / placement / painter)
 *     skip their per-frame input in main.ts when activeTool is
 *     `"test"`.
 *
 * Layer awareness:
 *   - Movement collision filters obstacles by current player layer.
 *     The Layers tab still drives layer switching; entering test
 *     mode doesn't auto-descend you, but you can use the Layers tab
 *     to pop into the basement and walk it.
 */
export class TestTool {
    enabled = false;
    speed = DEFAULT_SPEED;
    private cooldown = 0;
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

    setEnabled(v: boolean): void {
        if (this.enabled === v) return;
        this.enabled = v;
        // We claim the activeTool slot exclusively. When disabling,
        // hand the slot back to the selection tool so panning + the
        // inspector wake up immediately.
        this.display.activeTool = v ? "test" : "select";
        this.cooldown = 0;
        this.notify();
    }

    /** Per-frame entry point. main.ts calls this when activeTool === "test". */
    update(dt: number, input: InputHandler): void {
        if (!this.enabled) return;
        const player = this.display.activePlayer;
        if (!player) return;

        // --- Movement (raw WASD; we deliberately bypass InputBinds
        // because the editor doesn't load the user's keybinds).
        let mv = v2.create(0, 0);
        if (input.keyDown(Key.W)) mv.y += 1;
        if (input.keyDown(Key.S)) mv.y -= 1;
        if (input.keyDown(Key.A)) mv.x -= 1;
        if (input.keyDown(Key.D)) mv.x += 1;
        if (mv.x !== 0 || mv.y !== 0) {
            mv = v2.normalize(mv);
        }
        const desired = v2.add(player.m_pos, v2.mul(mv, this.speed * dt));
        const resolved = this.resolveCollisions(desired, player.layer);

        // --- Aim: cursor world pos minus player pos. Skip when the
        // cursor is over the sidebar so the player doesn't snap to
        // the edge while the user is clicking buttons.
        const dir = this.aimDir(resolved, input);

        this.display.objectCreator.m_updateObjPart(
            this.display.activeId,
            { pos: resolved, dir },
            this.display.getCtx(),
        );

        // --- Melee. Cooldown-gated single click; we don't try to
        // simulate the real charge/release windup.
        this.cooldown = Math.max(0, this.cooldown - dt);
        if (this.cooldown === 0 && input.mouseDown(MouseButton.Left)) {
            this.swing(resolved, dir, player.layer);
            this.cooldown = MELEE_COOLDOWN;
        }

        this.drawSwingDebug(resolved, dir);
    }

    private aimDir(pos: Vec2, input: InputHandler): Vec2 {
        const m = input.mousePos;
        if (!m) return this.display.activePlayer.m_dir;
        const world = this.display.camera.m_screenToPoint(v2.create(m.x, m.y));
        return v2.normalizeSafe(v2.sub(world, pos), v2.create(0, -1));
    }

    /**
     * Iterative push-out against any obstacle that overlaps the
     * player's circle. Three iterations is enough for typical
     * convex-corner cases; we bail early if a pass produces no
     * adjustment. Walls all carry the standard `collider` field on
     * their obstacle objects so this works for everything we author.
     */
    private resolveCollisions(pos: Vec2, layer: number): Vec2 {
        let p = v2.copy(pos);
        const obs = this.display.map.m_obstaclePool.m_getPool();
        for (let iter = 0; iter < 3; iter++) {
            let moved = false;
            for (const o of obs) {
                if (!o.active || o.dead) continue;
                if (!o.collidable) continue;
                if (o.layer !== layer) continue;
                const res = collider.intersectCircle(
                    o.collider,
                    p,
                    PLAYER_RADIUS,
                );
                if (res) {
                    p = v2.add(p, v2.mul(res.dir, res.pen + 0.001));
                    moved = true;
                }
            }
            if (!moved) break;
        }
        return p;
    }

    /**
     * One-shot melee sweep. Builds a circle in front of the player
     * and removes the closest destructible obstacle that overlaps it.
     * We only kill destructibles so the player can't accidentally
     * delete walls during play-test (they're authored geometry).
     * Use the Selection tool's Delete instead for that.
     */
    private swing(pos: Vec2, dir: Vec2, layer: number): void {
        const center = v2.add(pos, v2.mul(dir, MELEE_REACH * 0.5));
        const obs = this.display.map.m_obstaclePool.m_getPool();
        let bestId = -1;
        let bestDist = Infinity;
        for (const o of obs) {
            if (!o.active || o.dead) continue;
            if (o.layer !== layer) continue;
            if (!o.destructible) continue;
            const res = collider.intersectCircle(
                o.collider,
                center,
                MELEE_RADIUS,
            );
            if (!res) continue;
            const d = v2.distance(o.pos, pos);
            if (d < bestDist) {
                bestDist = d;
                bestId = o.__id;
            }
        }
        if (bestId >= 0) {
            // Outright despawn â€” no health model in test mode. The
            // edit doc isn't touched, so the next respawn (e.g. after
            // an authoring tool fires) brings it back.
            this.display.objectCreator.m_deleteObj(bestId);
        }
    }

    private drawSwingDebug(pos: Vec2, dir: Vec2): void {
        const center = v2.add(pos, v2.mul(dir, MELEE_REACH * 0.5));
        const color = this.cooldown > 0 ? SWING_HOT_COLOR : SWING_READY_COLOR;
        debugLines.addCircle(center, MELEE_RADIUS, color, 0);
    }
}
