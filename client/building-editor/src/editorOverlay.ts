import type { Graphics } from "pixi.js-legacy";
import type { Collider } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import type { Camera } from "../../src/camera";

enum OverlayShapeKind {
    Line,
    Ray,
    Circle,
    Aabb,
    Poly,
}

interface BaseShape {
    color: number;
    fill: number;
    lineWidth: number;
    alpha: number;
}

interface LineShape extends BaseShape {
    kind: OverlayShapeKind.Line;
    start: Vec2;
    end: Vec2;
}

interface RayShape extends BaseShape {
    kind: OverlayShapeKind.Ray;
    pos: Vec2;
    dir: Vec2;
    len: number;
}

interface CircleShape extends BaseShape {
    kind: OverlayShapeKind.Circle;
    pos: Vec2;
    rad: number;
}

interface AabbShape extends BaseShape {
    kind: OverlayShapeKind.Aabb;
    min: Vec2;
    max: Vec2;
}

interface PolyShape extends BaseShape {
    kind: OverlayShapeKind.Poly;
    points: Vec2[];
}

type OverlayShape = LineShape | RayShape | CircleShape | AabbShape | PolyShape;

/**
 * Dedicated vector overlay renderer for building-editor tools, selection
 * highlights, grid lines, and previews.
 *
 * Kept strictly separate from `debugLines` / `debugRenderer` so editor
 * visuals are always rendered regardless of the game's debug overlay
 * toggles, and rendered *after* tool updates within the same frame (no
 * 1-frame lag).
 */
class EditorOverlay {
    private shapes: OverlayShape[] = [];

    addLine(
        start: Vec2,
        end: Vec2,
        color: number,
        lineWidth = 1.5,
        alpha = 1,
    ) {
        this.shapes.push({
            kind: OverlayShapeKind.Line,
            start: v2.copy(start),
            end: v2.copy(end),
            color,
            fill: 0,
            lineWidth,
            alpha,
        });
    }

    addRay(
        pos: Vec2,
        dir: Vec2,
        len: number,
        color: number,
        lineWidth = 1.5,
        alpha = 1,
    ) {
        this.shapes.push({
            kind: OverlayShapeKind.Ray,
            pos: v2.copy(pos),
            dir: v2.copy(dir),
            len,
            color,
            fill: 0,
            lineWidth,
            alpha,
        });
    }

    addCircle(
        pos: Vec2,
        rad: number,
        color: number,
        fill = 0,
        lineWidth = 1.5,
        alpha = 1,
    ) {
        this.shapes.push({
            kind: OverlayShapeKind.Circle,
            pos: v2.copy(pos),
            rad,
            color,
            fill,
            lineWidth,
            alpha,
        });
    }

    addAabb(
        min: Vec2,
        max: Vec2,
        color: number,
        fill = 0,
        lineWidth = 1.5,
        alpha = 1,
    ) {
        this.shapes.push({
            kind: OverlayShapeKind.Aabb,
            min: v2.copy(min),
            max: v2.copy(max),
            color,
            fill,
            lineWidth,
            alpha,
        });
    }

    addPoly(
        points: Vec2[],
        color: number,
        fill = 0,
        lineWidth = 1.5,
        alpha = 1,
    ) {
        this.shapes.push({
            kind: OverlayShapeKind.Poly,
            points: points.map((p) => v2.copy(p)),
            color,
            fill,
            lineWidth,
            alpha,
        });
    }

    addCollider(
        col: Collider,
        color: number,
        fill = 0,
        lineWidth = 1.5,
        alpha = 1,
    ) {
        if (col.type === collider.Type.Circle) {
            this.addCircle(col.pos, col.rad, color, fill, lineWidth, alpha);
        } else {
            this.addAabb(col.min, col.max, color, fill, lineWidth, alpha);
        }
    }

    render(camera: Camera, gfx: Graphics) {
        gfx.clear();
        for (let i = 0; i < this.shapes.length; i++) {
            const s = this.shapes[i];
            gfx.lineStyle(s.lineWidth, s.color, s.alpha);
            gfx.beginFill(s.color, s.fill);
            switch (s.kind) {
                case OverlayShapeKind.Line: {
                    const a = camera.m_pointToScreen(s.start);
                    const b = camera.m_pointToScreen(s.end);
                    gfx.moveTo(a.x, a.y);
                    gfx.lineTo(b.x, b.y);
                    break;
                }
                case OverlayShapeKind.Ray: {
                    const a = camera.m_pointToScreen(s.pos);
                    const b = camera.m_pointToScreen(
                        v2.add(s.pos, v2.mul(s.dir, s.len)),
                    );
                    gfx.moveTo(a.x, a.y);
                    gfx.lineTo(b.x, b.y);
                    break;
                }
                case OverlayShapeKind.Circle: {
                    const c = camera.m_pointToScreen(s.pos);
                    const r = camera.m_scaleToScreen(s.rad);
                    gfx.drawCircle(c.x, c.y, r);
                    break;
                }
                case OverlayShapeKind.Aabb: {
                    const min = camera.m_pointToScreen(s.min);
                    const max = camera.m_pointToScreen(s.max);
                    const x = Math.min(min.x, max.x);
                    const y = Math.min(min.y, max.y);
                    const w = Math.abs(max.x - min.x);
                    const h = Math.abs(max.y - min.y);
                    gfx.drawRect(x, y, w, h);
                    break;
                }
                case OverlayShapeKind.Poly: {
                    if (s.points.length > 0) {
                        const first = camera.m_pointToScreen(s.points[0]);
                        gfx.moveTo(first.x, first.y);
                        for (let j = 1; j < s.points.length; j++) {
                            const pt = camera.m_pointToScreen(s.points[j]);
                            gfx.lineTo(pt.x, pt.y);
                        }
                        gfx.lineTo(first.x, first.y);
                    }
                    break;
                }
            }
            gfx.endFill();
        }
    }

    flush() {
        this.shapes.length = 0;
    }
}

export const editorOverlay = new EditorOverlay();
