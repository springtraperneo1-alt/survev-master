// pathfinder.ts — Grid-based A* pathfinder for bot navigation.
//
// Usage:
//   const pathfinder = new Pathfinder();
//   const result = pathfinder.findPath(bot.game, bot.pos, targetPos);
//   pathFollower.setPath(result); // then drive movement with PathFollower
//
// Outputs a PathResult with an ordered list of world-space waypoints.
// The list excludes the start position and includes the goal as the last
// point (when reachedGoal is true). When the goal is partially unreachable,
// the best partial path found is returned so the bot still makes progress.

import { GameConfig } from "../../../../shared/gameConfig";
import { ObjectType } from "../../../../shared/net/objectSerializeFns";
import { collider } from "../../../../shared/utils/collider";
import { type Vec2, v2 } from "../../../../shared/utils/v2";
import type { Game } from "../game";
import type { Obstacle } from "../objects/obstacle";

// Grid resolution: 2 world units per cell.
// Coarser = faster search; finer = more precise paths. 2m is a good balance
// for player-sized bodies and typical map obstacle density.
const CELL = 2;

// Hard cap on A* node expansions per findPath() call.
// Prevents frame spikes on complex or enclosed maps.
const MAX_NODES = 800;

// Maximum total path cost in cells before a branch is abandoned.
// 350 cells × 2m/cell = 700m, which covers any map diagonal with room to
// spare. Branches longer than this are dropped without marking the search
// as exhausted — the bot will walk the partial path it has and repath later.
const MAX_PATH_DIST = 350;

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface PathResult {
    /** Ordered world-space waypoints from just-past-start to goal. */
    points: Vec2[];
    /** True when A* actually reached the goal cell. */
    reachedGoal: boolean;
    /**
     * True when the open list emptied before reaching the goal AND no branch
     * was dropped by the path-length budget. Signals that the goal is in a
     * walled-off disconnected region — retrying immediately is futile.
     */
    exhausted: boolean;
}

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface PathNode {
    cx: number;
    cy: number;
    g: number;     // cost from start
    f: number;     // g + heuristic
    parent: PathNode | null;
}

interface ProbeResult {
    walkable: boolean;
    /** Extra A* step cost (0 = normal ground). Positive values make the cell
     *  less preferred without making it impassable. */
    penalty: number;
}

// ---------------------------------------------------------------------------
// Obstacle classification
// ---------------------------------------------------------------------------

/** Type guard: true when obj is an Obstacle game object. */
function isObstacleObject(obj: unknown): obj is Obstacle {
    // ObjectType.Obstacle === 2
    return (obj as { __type?: number }).__type === ObjectType.Obstacle;
}

/**
 * Returns true for obstacles the pathfinder treats as impassable walls.
 *
 * Unlocked doors are NOT blockers — the bot will open them on approach.
 * Dead, cosmetic-skin, and non-collidable objects are always passable.
 */
function isHardBlocker(obs: Obstacle): boolean {
    if (obs.dead || obs.isSkin || !obs.collidable) return false;
    if (obs.isDoor) {
        // Locked doors can't be opened — route around them like a wall.
        return !!obs.door?.locked;
    }
    // Every other collidable, living obstacle is a physical blocker.
    return true;
}

// ---------------------------------------------------------------------------
// Cell walkability probe
// ---------------------------------------------------------------------------

/**
 * Query the live game grid at world position (x, y) and return whether
 * that cell is walkable and what extra cost penalty it carries.
 *
 * Uses a clearance circle of player.radius + 0.1 so generated paths stay
 * slightly away from wall edges and don't graze them mid-step.
 *
 * Pass tightProbe = true to use exactly player.radius with no buffer.
 * Only used as a fallback for the 8 cells immediately surrounding the bot's
 * start, so a bot wedged against a wall can still find a walkable neighbor
 * and escape rather than freezing forever.
 */
function probeCell(game: Game, x: number, y: number, tightProbe = false): ProbeResult {
    const point = v2.create(x, y);
    let penalty = 0;

    // Water penalty: bots prefer dry ground but won't get stranded on islands.
    if (game.map.isOnWater(point, 0)) {
        penalty += 4;
    }

    const probeRad = tightProbe
        ? GameConfig.player.radius
        : GameConfig.player.radius + 0.1;

    const circle = collider.createCircle(point, probeRad);
    const hits = game.grid.intersectCollider(circle);

    for (let i = 0; i < hits.length; i++) {
        if (!isObstacleObject(hits[i])) continue;
        const obs = hits[i] as Obstacle;
        if (isHardBlocker(obs)) {
            return { walkable: false, penalty: 0 };
        }
    }

    return { walkable: true, penalty };
}

// ---------------------------------------------------------------------------
// Straight-line shortcut check (used by simplifyPath)
// ---------------------------------------------------------------------------

/**
 * True if the bot can walk in a straight line from a to b without hitting
 * any hard blocker or penalty zone.
 *
 * Samples every 0.4m so thin walls can't slip between samples and trick
 * the simplifier into taking an illegal shortcut.
 */
function lineWalkable(game: Game, a: Vec2, b: Vec2): boolean {
    const dist = v2.distance(a, b);
    const steps = Math.max(2, Math.ceil(dist / 0.4));
    for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const r = probeCell(game, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
        // Reject cells with any penalty too — don't shortcut across water
        // when A* found a dry detour.
        if (!r.walkable || r.penalty > 0) return false;
    }
    return true;
}

/**
 * Drop intermediate waypoints that can be reached in a straight line,
 * reducing zig-zagging across open ground.
 *
 * Looks ahead up to 12 waypoints from each cursor position.
 */
function simplifyPath(game: Game, start: Vec2, points: Vec2[]): Vec2[] {
    if (points.length <= 1) return points;
    const out: Vec2[] = [];
    let cursor = start;
    let i = 0;
    while (i < points.length) {
        let furthest = i;
        for (let j = i + 1; j < Math.min(i + 12, points.length); j++) {
            if (lineWalkable(game, cursor, points[j])) {
                furthest = j;
            } else {
                break;
            }
        }
        out.push(points[furthest]);
        cursor = points[furthest];
        i = furthest + 1;
    }
    return out;
}

// ---------------------------------------------------------------------------
// Pathfinder class
// ---------------------------------------------------------------------------

export class Pathfinder {
    /**
     * Find a path from start to goal using A* on a virtual 2m cell grid.
     *
     * Cell walkability is queried lazily against the live game grid so
     * the entire world map is never pre-allocated or pre-scanned.
     *
     * Returns a PathResult containing:
     *   - points: ordered world-space waypoints (excludes start, includes
     *     goal when reachedGoal is true).
     *   - reachedGoal: whether A* actually made it to the goal cell.
     *   - exhausted: goal is in a disconnected / walled-off region.
     */
    findPath(game: Game, start: Vec2, goal: Vec2): PathResult {
        const map = game.map;

        // Convert world coords to cell coords.
        const sx = Math.round(start.x / CELL);
        const sy = Math.round(start.y / CELL);
        const gx = Math.round(goal.x / CELL);
        const gy = Math.round(goal.y / CELL);

        // Already at the goal cell.
        if (sx === gx && sy === gy) {
            return { points: [v2.copy(goal)], reachedGoal: true, exhausted: false };
        }

        // Clamp the search box to a padded rect around start↔goal.
        // Prevents a far-away goal from triggering a full-map scan.
        const minCX = Math.max(1, Math.min(sx, gx) - 60);
        const maxCX = Math.min(Math.floor(map.width / CELL) - 1, Math.max(sx, gx) + 60);
        const minCY = Math.max(1, Math.min(sy, gy) - 60);
        const maxCY = Math.min(Math.floor(map.height / CELL) - 1, Math.max(sy, gy) + 60);

        // Encode a cell (cx, cy) as a unique integer key for Map/Set lookup.
        const key = (x: number, y: number) => (x + 4096) * 8192 + (y + 4096);

        // Octile distance heuristic — admissible for 8-directional movement.
        const heuristic = (x: number, y: number) => {
            const dx = Math.abs(x - gx);
            const dy = Math.abs(y - gy);
            return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy);
        };

        // Per-search probe cache so the same cell is never queried twice.
        const probeCache = new Map<number, ProbeResult>();
        const probe = (cx: number, cy: number): ProbeResult => {
            const k = key(cx, cy);
            const cached = probeCache.get(k);
            if (cached !== undefined) return cached;
            const r = probeCell(game, cx * CELL, cy * CELL);
            probeCache.set(k, r);
            return r;
        };

        // Is cell (cx, cy) within bounds and navigable?
        const isWalkable = (cx: number, cy: number): boolean => {
            if (cx < minCX || cx > maxCX || cy < minCY || cy > maxCY) return false;
            // Always allow start and goal cells even if probeCell's clearance
            // radius rejects them (bot standing against a wall, tight doorway).
            // Without this exception findPath returns zero neighbors and the
            // bot freezes forever wherever it landed.
            if ((cx === sx && cy === sy) || (cx === gx && cy === gy)) return true;
            return probe(cx, cy).walkable;
        };

        // Tighter (no clearance buffer) fallback used only for the 8 cells
        // immediately surrounding start — lets a wedged bot find an escape
        // route when every buffered-probe neighbor is rejected.
        const isWalkableEscape = (cx: number, cy: number): boolean => {
            if (cx < minCX || cx > maxCX || cy < minCY || cy > maxCY) return false;
            return probeCell(game, cx * CELL, cy * CELL, /* tightProbe */ true).walkable;
        };

        // --- A* main loop ---
        const open: PathNode[] = [];
        const allNodes = new Map<number, PathNode>();
        const closed = new Set<number>();

        const startNode: PathNode = {
            cx: sx, cy: sy, g: 0, f: heuristic(sx, sy), parent: null,
        };
        allNodes.set(key(sx, sy), startNode);
        open.push(startNode);

        let expansions = 0;
        let best: PathNode = startNode;
        let bestH = heuristic(sx, sy);
        // Set when any node was dropped for exceeding MAX_PATH_DIST.
        // An empty open list caused by this is NOT an exhausted search.
        let pathBudgetTruncated = false;

        while (open.length > 0 && expansions < MAX_NODES) {
            // Linear min-scan — adequate at MAX_NODES=800.
            let bestIdx = 0;
            for (let i = 1; i < open.length; i++) {
                if (open[i].f < open[bestIdx].f) bestIdx = i;
            }
            const node = open.splice(bestIdx, 1)[0];
            const k = key(node.cx, node.cy);
            if (closed.has(k)) continue;
            closed.add(k);
            expansions++;

            // Reached the goal.
            if (node.cx === gx && node.cy === gy) {
                best = node;
                bestH = 0;
                break;
            }

            // Track the node closest to the goal for partial-path fallback.
            const h = heuristic(node.cx, node.cy);
            if (h < bestH) { bestH = h; best = node; }

            // Drop any branch whose total estimated cost exceeds the budget.
            if (node.g + h > MAX_PATH_DIST) { pathBudgetTruncated = true; continue; }

            // Expand 8 neighbours.
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    const nx = node.cx + dx;
                    const ny = node.cy + dy;
                    const nk = key(nx, ny);
                    if (closed.has(nk)) continue;

                    let walk = isWalkable(nx, ny);
                    // Escape-ring: if the buffered probe rejects a cell that
                    // is adjacent to start, try again without the buffer.
                    if (!walk && Math.abs(nx - sx) <= 1 && Math.abs(ny - sy) <= 1) {
                        walk = isWalkableEscape(nx, ny);
                    }
                    if (!walk) continue;

                    // Block diagonal moves that cut through wall corners.
                    if (dx !== 0 && dy !== 0) {
                        if (!isWalkable(node.cx + dx, node.cy)) continue;
                        if (!isWalkable(node.cx, node.cy + dy)) continue;
                    }

                    // Diagonal steps cost √2; straight steps cost 1.
                    // Penalty multiplies the step cost so A* prefers cleaner
                    // ground while still crossing water when it's the only route.
                    const baseStep = dx !== 0 && dy !== 0 ? Math.SQRT2 : 1;
                    const stepCost = baseStep * (1 + probe(nx, ny).penalty);
                    const ng = node.g + stepCost;

                    const existing = allNodes.get(nk);
                    if (existing && ng >= existing.g) continue;

                    const next: PathNode = {
                        cx: nx, cy: ny,
                        g: ng, f: ng + heuristic(nx, ny),
                        parent: node,
                    };
                    allNodes.set(nk, next);
                    open.push(next);
                }
            }
        }

        // Reconstruct the path from the best node reached.
        const cells: PathNode[] = [];
        for (let n: PathNode | null = best; n; n = n.parent) cells.push(n);
        cells.reverse();

        const rawPoints: Vec2[] = [];
        for (let i = 1; i < cells.length; i++) {
            rawPoints.push(v2.create(cells[i].cx * CELL, cells[i].cy * CELL));
        }

        const reachedGoal = best.cx === gx && best.cy === gy;
        // Snap the final waypoint to the exact goal world position so the
        // bot arrives at the precise target rather than the cell centre.
        if (reachedGoal && rawPoints.length > 0) {
            rawPoints[rawPoints.length - 1] = v2.copy(goal);
        }

        // exhausted = open list drained (not by the budget cap), the search
        // genuinely explored beyond the start cell, and the goal was never
        // reached. Indicates an unreachable goal in a walled-off region.
        const exhausted =
            !reachedGoal
            && open.length === 0
            && expansions < MAX_NODES
            && !pathBudgetTruncated
            && expansions > 1;

        return {
            points: simplifyPath(game, start, rawPoints),
            reachedGoal,
            exhausted,
        };
    }
}
