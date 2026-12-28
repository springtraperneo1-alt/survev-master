import type { AABB, Circle } from "../../../shared/utils/coldet";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import type { Camera } from "../../src/camera";
import { editorOverlay } from "./editorOverlay";

export type AabbHandle =
    | "nw"
    | "n"
    | "ne"
    | "e"
    | "se"
    | "s"
    | "sw"
    | "w"
    | "move";

export type CircleHandle = "radius" | "move";

const HANDLE_SCREEN_PX = 5.5;
const HANDLE_HIT_PX = 9;
const HANDLE_FILL_COLOR = 0xffffff;
const HANDLE_ACTIVE_COLOR = 0x38b2ac;
const MIN_AABB_SIZE = 0.25;
const MIN_CIRCLE_RAD = 0.25;

export function getAabbHandlePoints(aabb: AABB): Array<{ handle: Exclude<AabbHandle, "move">; pos: Vec2 }> {
    const cx = (aabb.min.x + aabb.max.x) * 0.5;
    const cy = (aabb.min.y + aabb.max.y) * 0.5;
    // Note: world +Y is UP on screen (camera flips Y).
    return [
        { handle: "nw", pos: v2.create(aabb.min.x, aabb.max.y) },
        { handle: "n", pos: v2.create(cx, aabb.max.y) },
        { handle: "ne", pos: v2.create(aabb.max.x, aabb.max.y) },
        { handle: "e", pos: v2.create(aabb.max.x, cy) },
        { handle: "se", pos: v2.create(aabb.max.x, aabb.min.y) },
        { handle: "s", pos: v2.create(cx, aabb.min.y) },
        { handle: "sw", pos: v2.create(aabb.min.x, aabb.min.y) },
        { handle: "w", pos: v2.create(aabb.min.x, cy) },
    ];
}

export function hitTestAabbHandles(
    aabb: AABB,
    worldPos: Vec2,
    camera: Camera,
): Exclude<AabbHandle, "move"> | null {
    const hitWorld = HANDLE_HIT_PX / Math.max(camera.m_z(), 0.001);
    const hitSq = hitWorld * hitWorld;
    for (const h of getAabbHandlePoints(aabb)) {
        if (v2.lengthSqr(v2.sub(worldPos, h.pos)) <= hitSq) {
            return h.handle;
        }
    }
    return null;
}

export function drawAabbHandles(
    aabb: AABB,
    camera: Camera,
    activeHandle: AabbHandle | null = null,
): void {
    const r = HANDLE_SCREEN_PX / Math.max(camera.m_z(), 0.001);
    for (const h of getAabbHandlePoints(aabb)) {
        const isAct = activeHandle === h.handle;
        editorOverlay.addAabb(
            v2.create(h.pos.x - r, h.pos.y - r),
            v2.create(h.pos.x + r, h.pos.y + r),
            isAct ? HANDLE_ACTIVE_COLOR : HANDLE_FILL_COLOR,
            0.9,
            1.5,
        );
    }
}

/**
 * Apply an AABB handle drag in world space, returning a normalized AABB
 * with guaranteed minimum size.
 */
export function applyAabbHandleDrag(
    startAabb: AABB,
    handle: Exclude<AabbHandle, "move">,
    snappedWorldPos: Vec2,
): AABB {
    let minX = startAabb.min.x;
    let minY = startAabb.min.y;
    let maxX = startAabb.max.x;
    let maxY = startAabb.max.y;

    if (handle === "w" || handle === "nw" || handle === "sw") {
        minX = Math.min(snappedWorldPos.x, maxX - MIN_AABB_SIZE);
    }
    if (handle === "e" || handle === "ne" || handle === "se") {
        maxX = Math.max(snappedWorldPos.x, minX + MIN_AABB_SIZE);
    }
    if (handle === "s" || handle === "sw" || handle === "se") {
        minY = Math.min(snappedWorldPos.y, maxY - MIN_AABB_SIZE);
    }
    if (handle === "n" || handle === "nw" || handle === "ne") {
        maxY = Math.max(snappedWorldPos.y, minY + MIN_AABB_SIZE);
    }

    return {
        type: 1,
        min: v2.create(minX, minY),
        max: v2.create(maxX, maxY),
    };
}

export function getCircleRadiusHandle(circle: Circle): Vec2 {
    return v2.create(circle.pos.x + circle.rad, circle.pos.y);
}

export function hitTestCircleRadiusHandle(
    circle: Circle,
    worldPos: Vec2,
    camera: Camera,
): boolean {
    const hitWorld = HANDLE_HIT_PX / Math.max(camera.m_z(), 0.001);
    const pt = getCircleRadiusHandle(circle);
    return v2.lengthSqr(v2.sub(worldPos, pt)) <= hitWorld * hitWorld;
}

export function drawCircleHandles(
    circle: Circle,
    camera: Camera,
    active = false,
): void {
    const r = HANDLE_SCREEN_PX / Math.max(camera.m_z(), 0.001);
    const pt = getCircleRadiusHandle(circle);
    editorOverlay.addLine(circle.pos, pt, active ? HANDLE_ACTIVE_COLOR : 0xcccccc, 1, 0.7);
    editorOverlay.addAabb(
        v2.create(pt.x - r, pt.y - r),
        v2.create(pt.x + r, pt.y + r),
        active ? HANDLE_ACTIVE_COLOR : HANDLE_FILL_COLOR,
        0.9,
        1.5,
    );
}

export function computeCircleRadiusFromDrag(
    center: Vec2,
    worldPos: Vec2,
    snapStep: number,
): number {
    let rad = v2.length(v2.sub(worldPos, center));
    if (snapStep > 0) {
        rad = Math.round(rad / snapStep) * snapStep;
    }
    return Math.max(MIN_CIRCLE_RAD, rad);
}
