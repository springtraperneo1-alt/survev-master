// botState.ts — Per-bot path-following state.
//
// PathFollower wraps the waypoint list returned by Pathfinder.findPath() and
// advances through it each game tick, providing a normalized steering
// direction for the bot's movement inputs.
//
// Instantiate one PathFollower per BotBrain instance.
//
// Typical usage inside a movement generator:
//
//   const steerDir = this.pathFollower.tick(bot.pos);
//   if (steerDir) {
//       input.moveUp    = steerDir.y < -0.3;
//       input.moveDown  = steerDir.y >  0.3;
//       input.moveLeft  = steerDir.x < -0.3;
//       input.moveRight = steerDir.x >  0.3;
//   } else {
//       // All waypoints consumed — pick a new goal and call navigateTo().
//   }

import { type Vec2, v2 } from "../../../../shared/utils/v2";
import type { PathResult } from "./pathfinder";

/**
 * Distance (world units) within which a waypoint counts as "reached".
 * 2.5m gives enough slack that the bot doesn't need to hit the exact cell
 * centre — the engine's collision response naturally deflects it slightly,
 * so a tighter threshold can cause the bot to orbit a waypoint forever.
 */
const WAYPOINT_REACH_DIST = 2.5;

export class PathFollower {
    private waypoints: Vec2[] = [];
    private waypointIndex = 0;

    /** True when the last setPath() result reached the exact goal cell. */
    reachedGoalOnPath = false;

    /**
     * True when A* exhausted its search without reaching the goal — the
     * goal is in a walled-off disconnected region.
     * The caller should choose a different destination when this is set.
     */
    exhaustedOnPath = false;

    // -----------------------------------------------------------------------
    // Control
    // -----------------------------------------------------------------------

    /**
     * Load a new PathResult and reset progress to the first waypoint.
     * Call this whenever navigateTo() computes a new path.
     */
    setPath(result: PathResult): void {
        this.waypoints = result.points;
        this.waypointIndex = 0;
        this.reachedGoalOnPath = result.reachedGoal;
        this.exhaustedOnPath = result.exhausted;
    }

    /**
     * Clear the current path.
     * Call this when the bot transitions to a state that doesn't use the
     * path follower (e.g. fighting, where movement is aim-driven).
     */
    reset(): void {
        this.waypoints = [];
        this.waypointIndex = 0;
        this.reachedGoalOnPath = false;
        this.exhaustedOnPath = false;
    }

    // -----------------------------------------------------------------------
    // Per-tick update
    // -----------------------------------------------------------------------

    /**
     * Advance past any already-reached waypoints, then return a normalized
     * steering direction toward the next one.
     *
     * Returns null when all waypoints have been consumed (or no path is set),
     * signalling that the bot has arrived and should pick a new goal.
     */
    tick(currentPos: Vec2): Vec2 | null {
        // Skip waypoints the bot has already passed through.
        while (
            this.waypointIndex < this.waypoints.length
            && v2.distance(currentPos, this.waypoints[this.waypointIndex]) < WAYPOINT_REACH_DIST
        ) {
            this.waypointIndex++;
        }

        if (this.waypointIndex >= this.waypoints.length) return null;

        const target = this.waypoints[this.waypointIndex];
        const diff = v2.sub(target, currentPos);
        // normalizeSafe returns {x:1, y:0} on a zero vector. In practice the
        // reach check above would have advanced the index first, so this is
        // just a safety net.
        return v2.normalizeSafe(diff);
    }

    // -----------------------------------------------------------------------
    // Query helpers
    // -----------------------------------------------------------------------

    /** True when all waypoints have been consumed (or no path was set). */
    isComplete(): boolean {
        return this.waypointIndex >= this.waypoints.length;
    }

    /**
     * Return the final destination waypoint without advancing progress.
     * Useful for checking whether the current path still leads to the right
     * place before deciding to repath.
     */
    getFinalWaypoint(): Vec2 | null {
        if (this.waypoints.length === 0) return null;
        return this.waypoints[this.waypoints.length - 1];
    }
}
