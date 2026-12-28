import type {
    BuildingDef,
    MapObjectDef,
    ObstacleDef,
    StructureDef,
} from "../../../shared/defs/mapObjectsTyping";
import type { AABB, Circle, Collider } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { mapHelpers } from "../../../shared/utils/mapHelpers";
import { math } from "../../../shared/utils/math";
import {
    generateJaggedAabbPoints,
    generateJaggedCirclePoints,
} from "../../../shared/utils/terrainGen";
import { util } from "../../../shared/utils/util";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import type { EditorDisplay } from "./editorDisplay";

interface MinimapDrawable {
    zIdx: number;
    collider: Collider;
    color: number;
    scale: number;
    sides?: number;
    rot?: number;
}

function hexColor(c: number): string {
    return `#${((c >>> 0) & 0xffffff).toString(16).padStart(6, "0")}`;
}

/**
 * Live 2D Canvas minimap preview renderer matching the in-game minimap
 * logic in `client/src/map.ts` (`renderMap` + `getMinimapRender` +
 * `mapGroundPatches` + `map.hideChildIcons`).
 */
export function renderMinimapPreview(
    canvas: HTMLCanvasElement,
    display: EditorDisplay,
): void {
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;

    const w = canvas.width;
    const h = canvas.height;
    const mapDef = display.map?.mapLoaded ? display.map.getMapDef() : undefined;
    const grassColor = mapDef?.biome.colors.grass ?? 0x80af49;

    ctx2d.fillStyle = hexColor(grassColor);
    ctx2d.fillRect(0, 0, w, h);

    const rootType = display.state.rootType;
    if (!rootType) return;
    const rootDef = display.state.getDef(rootType);
    if (!rootDef) return;

    // Collect ground patches + minimap shapes recursively (matching server/client map gen)
    const patches: Array<{
        order: number;
        points: Vec2[];
        color: number;
    }> = [];
    const shapes: MinimapDrawable[] = [];

    let minX = -15;
    let minY = -15;
    let maxX = 15;
    let maxY = 15;

    const expandBounds = (col: Collider) => {
        if (col.type === collider.Type.Circle) {
            minX = Math.min(minX, col.pos.x - col.rad);
            minY = Math.min(minY, col.pos.y - col.rad);
            maxX = Math.max(maxX, col.pos.x + col.rad);
            maxY = Math.max(maxY, col.pos.y + col.rad);
        } else {
            minX = Math.min(minX, col.min.x);
            minY = Math.min(minY, col.min.y);
            maxX = Math.max(maxX, col.max.x);
            maxY = Math.max(maxY, col.max.y);
        }
    };

    const collectBuilding = (
        type: string,
        pos: Vec2,
        ori: number,
        suppressSelfIcon: boolean,
        depth = 0,
    ) => {
        if (depth > 4) return;
        const def = display.state.getDef(type) as BuildingDef | undefined;
        if (!def || def.type !== "building") return;
        const rot = math.oriToRad(ori);

        // Ground patches
        if (def.mapGroundPatches) {
            for (let pi = 0; pi < def.mapGroundPatches.length; pi++) {
                const p = def.mapGroundPatches[pi];
                if (p.useAsMapShape === false) continue;
                let pts: Vec2[];
                if (p.points && p.points.length >= 3) {
                    pts = p.points.map((pt) => math.addAdjust(pos, pt, ori));
                } else {
                    const worldBound = collider.transform(p.bound, pos, rot, 1);
                    expandBounds(worldBound);
                    const offset = Math.max(p.offsetDist ?? 0, 0.001);
                    const roughness = p.roughness ?? 0;
                    const rand = util.seededRand(1000003 * (pi + 1));
                    if (worldBound.type === collider.Type.Circle) {
                        const divs = Math.round(
                            (2 * Math.PI * worldBound.rad * roughness) / offset,
                        );
                        pts =
                            divs >= 3
                                ? generateJaggedCirclePoints(
                                      worldBound.pos,
                                      worldBound.rad,
                                      divs,
                                      offset,
                                      rand,
                                  )
                                : generateJaggedCirclePoints(
                                      worldBound.pos,
                                      worldBound.rad,
                                      24,
                                      0,
                                      rand,
                                  );
                    } else {
                        const bw = worldBound.max.x - worldBound.min.x;
                        const bh = worldBound.max.y - worldBound.min.y;
                        const dx = Math.round((bw * roughness) / offset);
                        const dy = Math.round((bh * roughness) / offset);
                        pts = generateJaggedAabbPoints(worldBound, dx, dy, offset, rand);
                    }
                }
                for (const pt of pts) {
                    minX = Math.min(minX, pt.x);
                    minY = Math.min(minY, pt.y);
                    maxX = Math.max(maxX, pt.x);
                    maxY = Math.max(maxY, pt.y);
                }
                patches.push({ order: p.order ?? 0, points: pts, color: p.color });
            }
        }

        // Building's own minimap shapes or fallback shape
        if (!suppressSelfIcon && def.map?.display !== false) {
            const zIdx = 750 + (def.zIdx || 0);
            if (def.map?.shapes && def.map.shapes.length > 0) {
                for (const s of def.map.shapes) {
                    const col = collider.transform(s.collider, pos, rot, 1);
                    expandBounds(col);
                    shapes.push({
                        zIdx,
                        collider: col,
                        color: s.color,
                        scale: 1,
                        sides: s.sides,
                        rot:
                            s.sides && s.sides >= 3
                                ? (s.rot ?? Math.PI / s.sides) + rot
                                : undefined,
                    });
                }
            } else if (def.map?.color !== undefined) {
                const baseCol =
                    def.ceiling.zoomRegions.length > 0 && def.ceiling.zoomRegions[0].zoomIn
                        ? def.ceiling.zoomRegions[0].zoomIn
                        : mapHelpers.getBoundingCollider(type);
                if (baseCol) {
                    const col = collider.transform(baseCol, pos, rot, 1);
                    expandBounds(col);
                    shapes.push({
                        zIdx,
                        collider: col,
                        color: def.map.color,
                        scale: def.map.scale ?? 1,
                    });
                }
            }
        }

        // Child mapObjects (obstacles with map.display & sub-buildings)
        const hideChild = def.map?.hideChildIcons === true;
        for (let i = 0; i < def.mapObjects.length; i++) {
            const child = def.mapObjects[i];
            let childType: string | undefined;
            if (typeof child.type === "string") childType = child.type;
            else if (typeof child.type === "object" && child.type !== null) {
                childType = Object.keys(child.type)[0];
            }
            if (!childType) continue;
            const cDef = display.state.getDef(childType) as MapObjectDef | undefined;
            if (!cDef) continue;
            const cOri = child.inheritOri === false ? child.ori : (child.ori + ori) % 4;
            const cPos = math.addAdjust(pos, child.pos, ori);

            if (cDef.type === "building") {
                collectBuilding(childType, cPos, cOri, hideChild, depth + 1);
            } else if (cDef.type === "obstacle") {
                const obs = cDef as ObstacleDef;
                if (obs.map?.display && obs.map.color !== undefined && obs.collision) {
                    const col = collider.transform(
                        obs.collision,
                        cPos,
                        math.oriToRad(cOri),
                        child.scale ?? 1,
                    );
                    expandBounds(col);
                    shapes.push({
                        zIdx: obs.img?.zIdx || 0,
                        collider: col,
                        color: obs.map.color,
                        scale: obs.map.scale ?? 1,
                    });
                }
            }
        }
    };

    if (rootDef.type === "building") {
        collectBuilding(rootType, v2.create(0, 0), 0, false);
    } else if (rootDef.type === "structure") {
        const st = rootDef as StructureDef;
        // Surface layer(s) render on minimap
        for (let i = 0; i < st.layers.length; i++) {
            const l = st.layers[i];
            const isUnderground =
                l.underground !== undefined ? l.underground : i === 1 && !l.aboveGround;
            if (isUnderground) continue;
            collectBuilding(l.type, l.pos, l.ori % 4, false);
        }
    }

    // Fit bounds nicely inside canvas with 12% margin
    const spanX = Math.max(10, maxX - minX);
    const spanY = Math.max(10, maxY - minY);
    const span = Math.max(spanX, spanY) * 1.24;
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const scale = w / span;

    const toPx = (pt: Vec2): Vec2 => ({
        x: w * 0.5 + (pt.x - cx) * scale,
        y: h * 0.5 - (pt.y - cy) * scale,
    });

    // Subtle minimap grid lines (matching the real game minimap)
    ctx2d.strokeStyle = "rgba(0,0,0,0.12)";
    ctx2d.lineWidth = 1;
    const gridStep = span > 80 ? 20 : 10;
    const gx0 = Math.floor((cx - span * 0.5) / gridStep) * gridStep;
    const gy0 = Math.floor((cy - span * 0.5) / gridStep) * gridStep;
    for (let x = gx0; x <= cx + span * 0.5; x += gridStep) {
        const px = toPx(v2.create(x, 0)).x;
        ctx2d.beginPath();
        ctx2d.moveTo(px, 0);
        ctx2d.lineTo(px, h);
        ctx2d.stroke();
    }
    for (let y = gy0; y <= cy + span * 0.5; y += gridStep) {
        const py = toPx(v2.create(0, y)).y;
        ctx2d.beginPath();
        ctx2d.moveTo(0, py);
        ctx2d.lineTo(w, py);
        ctx2d.stroke();
    }

    // Draw ground patches sorted by order
    patches.sort((a, b) => a.order - b.order);
    for (const p of patches) {
        if (p.points.length < 3) continue;
        ctx2d.fillStyle = hexColor(p.color);
        ctx2d.beginPath();
        const first = toPx(p.points[0]);
        ctx2d.moveTo(first.x, first.y);
        for (let i = 1; i < p.points.length; i++) {
            const pt = toPx(p.points[i]);
            ctx2d.lineTo(pt.x, pt.y);
        }
        ctx2d.closePath();
        ctx2d.fill();
    }

    // Draw minimap shapes sorted by zIdx
    shapes.sort((a, b) => a.zIdx - b.zIdx);
    for (const s of shapes) {
        ctx2d.fillStyle = hexColor(s.color);
        if (s.collider.type === collider.Type.Circle) {
            const c = s.collider as Circle;
            if (s.sides && s.sides >= 3) {
                const pts = collider.regularPolygonPoints(
                    c.pos,
                    c.rad * s.scale,
                    s.sides,
                    s.rot ?? Math.PI / s.sides,
                );
                ctx2d.beginPath();
                const first = toPx(pts[0]);
                ctx2d.moveTo(first.x, first.y);
                for (let k = 1; k < pts.length; k++) {
                    const pt = toPx(pts[k]);
                    ctx2d.lineTo(pt.x, pt.y);
                }
                ctx2d.closePath();
                ctx2d.fill();
            } else {
                const p = toPx(c.pos);
                ctx2d.beginPath();
                ctx2d.arc(p.x, p.y, Math.max(1, c.rad * s.scale * scale), 0, Math.PI * 2);
                ctx2d.fill();
            }
        } else {
            const aabb = s.collider as AABB;
            const half = v2.mul(v2.sub(aabb.max, aabb.min), 0.5 * s.scale);
            const mid = v2.mul(v2.add(aabb.min, aabb.max), 0.5);
            const pMin = toPx(v2.create(mid.x - half.x, mid.y + half.y));
            const pMax = toPx(v2.create(mid.x + half.x, mid.y - half.y));
            ctx2d.fillRect(pMin.x, pMin.y, pMax.x - pMin.x, pMax.y - pMin.y);
        }
    }
}
