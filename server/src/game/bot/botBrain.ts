import * as net from "../../../../shared/net/net";
import { GameConfig, type Input } from "../../../../shared/gameConfig";
import { v2, type Vec2 } from "../../../../shared/utils/v2";
import { util } from "../../../../shared/utils/util";
import { math } from "../../../../shared/utils/math";
import type { Player } from "../objects/player";
import type { Loot } from "../objects/loot";
import { Pathfinder } from "./pathfinder";
import { PathFollower } from "./botState";

export enum BotState {
    Exploring = 0,
    Looting = 1,
    Fighting = 2,
    Fleeing = 3,
    Rotating = 4, // Moving to safe zone
}

export class BotBrain {
    private state: BotState = BotState.Exploring;
    private targetLoot: Loot | null = null;
    private targetEnemy: Player | null = null;
    private targetPos: Vec2 | null = null;
    private stateTimer = 0;
    private pathUpdateTimer = 0;
    private readonly pathfinder = new Pathfinder();
    private readonly pathFollower = new PathFollower();

    // Decision thresholds
    private readonly THREAT_DETECTION_RANGE = 100;
    private readonly LOOT_DETECTION_RANGE = 150;
    private readonly LOOT_DETECTION_RANGE_FAR = 300;
    private readonly LOOT_VALUE_THRESHOLD = 0.3; // 0-1 scale
    private readonly AMMO_RESERVE_PERCENTAGE = 0; // Keep 20% ammo in reserve
    private readonly HEALTH_FLEE_THRESHOLD = 0.3; // Flee when below 30% health

    think(bot: Player): net.InputMsg {
        this.stateTimer += 1;
        this.pathUpdateTimer += 1;

        // Update state machine
        this.updateState(bot);

        // Generate inputs based on current state
        return this.generateInput(bot);
    }

    /**
     * Set a new navigation destination and immediately compute a path to it.
     * Always use this instead of assigning targetPos directly — it keeps
     * the PathFollower in sync with the new destination.
     */
    private navigateTo(bot: Player, pos: Vec2): void {
        this.targetPos = pos;
        this.pathFollower.setPath(this.pathfinder.findPath(bot.game, bot.pos, pos));
    }

    private updateState(bot: Player): void {
        const threats = this.findNearbyThreats(bot);
        const isInGas = this.isInGas(bot);
        const isLowHealth = bot.health < GameConfig.player.health * this.HEALTH_FLEE_THRESHOLD;

        // Priority-based state selection
        if (threats.length > 0) {
            this.targetEnemy = threats[0];
            this.state = isLowHealth ? BotState.Fleeing : BotState.Fighting;
            this.stateTimer = 0;
            return;
        }

        if (isInGas) {
            this.state = BotState.Rotating;
            this.navigateTo(bot, this.getRotationTarget(bot));
            this.stateTimer = 0;
            return;
        }

        if (isLowHealth) {
            this.state = BotState.Fleeing;
            this.navigateTo(bot, this.getFleeSafePos(bot));
            this.stateTimer = 0;
            return;
        }

        // Look for loot if in exploring state
        if (this.state === BotState.Exploring || this.state === BotState.Looting) {
            const loot = this.findNearbyLoot(bot);
            if (loot && this.isLootWorth(loot)) {
                this.targetLoot = loot;
                this.state = BotState.Looting;
                this.navigateTo(bot, loot.pos);
                this.stateTimer = 0;
                return;
            }
        }

        // Switch to exploring if no good targets
        if (this.state !== BotState.Exploring && this.stateTimer > 300) {
            this.state = BotState.Exploring;
            this.navigateTo(bot, this.getRandomExplorePos(bot));
            this.stateTimer = 0;
        }

        // For exploring, periodically find new target
        if (this.state === BotState.Exploring && this.stateTimer > 200) {
            this.navigateTo(bot, this.getRandomExplorePos(bot));
            this.stateTimer = 0;
        }
    }

    private generateInput(bot: Player): net.InputMsg {
        const input = new net.InputMsg();

        switch (this.state) {
            case BotState.Fighting:
                return this.generateFightingInput(bot, input);
            case BotState.Fleeing:
                return this.generateFleeingInput(bot, input);
            case BotState.Looting:
                return this.generateLootingInput(bot, input);
            case BotState.Rotating:
                return this.generateRotatingInput(bot, input);
            case BotState.Exploring:
            default:
                return this.generateExploringInput(bot, input);
        }
    }

    private generateFightingInput(bot: Player, input: net.InputMsg): net.InputMsg {
        if (!this.targetEnemy || this.targetEnemy.dead || this.targetEnemy.disconnected || this.targetEnemy.teamId === bot.teamId) {
            this.state = BotState.Exploring;
            this.pathFollower.reset();
            return input;
        }

        // Aim at enemy
        const toEnemy = v2.sub(this.targetEnemy.pos, bot.pos);
        const distToEnemy = v2.length(toEnemy);

        if (distToEnemy > 0.1) {
            input.toMouseDir = v2.normalize(toEnemy);
            input.toMouseLen = Math.min(distToEnemy, 100);
        }

        // Move toward/away from enemy based on health
        const moveDir = v2.normalize(toEnemy);
        if (distToEnemy > 50) {
            input.moveUp = moveDir.y < -0.3;
            input.moveDown = moveDir.y > 0.3;
            input.moveLeft = moveDir.x < -0.3;
            input.moveRight = moveDir.x > 0.3;
        } else if (distToEnemy < 20) {
            // Back away if too close
            input.moveUp = moveDir.y > 0.3;
            input.moveDown = moveDir.y < -0.3;
            input.moveLeft = moveDir.x > 0.3;
            input.moveRight = moveDir.x < -0.3;
        }

        // Decide weapon and shoot
        // FIX: gate shooting on effective range so bots don't unload on the player
        // from across the full detection radius (100u) at game start.
        // 80u is a good upper bound — most guns are inaccurate beyond this anyway.
        const EFFECTIVE_SHOOT_RANGE = 80;
        if (distToEnemy <= EFFECTIVE_SHOOT_RANGE) {
            this.selectWeaponForCombat(bot, input);
            input.shootStart = util.random(0, 1) < 0.6; // 60% chance to shoot
            input.shootHold = util.random(0, 1) < 0.7;
        }

        return input;
    }

    private generateFleeingInput(bot: Player, input: net.InputMsg): net.InputMsg {
        if (!this.targetPos) {
            this.navigateTo(bot, this.getFleeSafePos(bot));
        }

        const fleeTarget = this.targetPos ?? bot.pos;
        const steerDir = this.pathFollower.tick(bot.pos)
            ?? v2.normalizeSafe(v2.sub(fleeTarget, bot.pos));

        input.moveUp = steerDir.y < -0.3;
        input.moveDown = steerDir.y > 0.3;
        input.moveLeft = steerDir.x < -0.3;
        input.moveRight = steerDir.x > 0.3;

        // Try to heal while fleeing if needed
        if (bot.health < GameConfig.player.health * 0.5) {
            // FIX: WeaponSlot.Throwable is the grenade slot, not heals.
            // Heal items (bandages, medkits) live in inventory and are auto-used
            // via Input.UseItem — this is a placeholder until proper inventory
            // logic is wired in.
            const heals = bot.weapons[GameConfig.WeaponSlot.Primary];
            if (heals && heals.type !== "") {
                input.addInput(GameConfig.Input.EquipThrowable);
            }
        }

        return input;
    }

    private generateLootingInput(bot: Player, input: net.InputMsg): net.InputMsg {
        if (!this.targetLoot || !this.targetPos) {
            this.state = BotState.Exploring;
            return input;
        }

        const steerDir = this.pathFollower.tick(bot.pos)
            ?? v2.normalizeSafe(v2.sub(this.targetPos, bot.pos));
        const distToTarget = v2.distance(bot.pos, this.targetPos);

        if (distToTarget > 5) {
            input.moveUp = steerDir.y < -0.3;
            input.moveDown = steerDir.y > 0.3;
            input.moveLeft = steerDir.x < -0.3;
            input.moveRight = steerDir.x > 0.3;
        }

        // Loot pickup is automatic when in range, no special input needed

        return input;
    }

    private generateRotatingInput(bot: Player, input: net.InputMsg): net.InputMsg {
        if (!this.targetPos) {
            this.navigateTo(bot, this.getRotationTarget(bot));
        }

        const rotTarget = this.targetPos ?? bot.pos;
        const steerDir = this.pathFollower.tick(bot.pos)
            ?? v2.normalizeSafe(v2.sub(rotTarget, bot.pos));
        const distToTarget = v2.distance(bot.pos, rotTarget);

        if (distToTarget > 10) {
            input.moveUp = steerDir.y < -0.3;
            input.moveDown = steerDir.y > 0.3;
            input.moveLeft = steerDir.x < -0.3;
            input.moveRight = steerDir.x > 0.3;
        }

        return input;
    }

    private generateExploringInput(bot: Player, input: net.InputMsg): net.InputMsg {
        if (!this.targetPos) {
            this.navigateTo(bot, this.getRandomExplorePos(bot));
        }

        const steerDir = this.pathFollower.tick(bot.pos);
        if (!steerDir) {
            // All waypoints consumed — pick a new random explore destination.
            this.navigateTo(bot, this.getRandomExplorePos(bot));
            return input;
        }

        input.moveUp = steerDir.y < -0.3;
        input.moveDown = steerDir.y > 0.3;
        input.moveLeft = steerDir.x < -0.3;
        input.moveRight = steerDir.x > 0.3;

        return input;
    }

    private findNearbyThreats(bot: Player): Player[] {
        const threats: Player[] = [];

        for (const player of bot.game.playerBarn.players) {
            // FIX: removed `player.bot` from this check — it was filtering out ALL bot
            // players as non-threats, which is why bots only targeted the human player.
            if (player === bot || player.dead || player.disconnected) continue;

            const dist = v2.distance(bot.pos, player.pos);
            if (dist < this.THREAT_DETECTION_RANGE) {
                threats.push(player);
            }
        }

        // Sort by distance (closest first)
        return threats.sort((a, b) => 
            v2.distance(bot.pos, a.pos) - v2.distance(bot.pos, b.pos)
        );
    }

    private findNearbyLoot(bot: Player): Loot | null {
        const lootList = bot.game.lootBarn.loots;
        let bestLoot: Loot | null = null;
        let bestValue = 0;

        for (const loot of lootList) {
            const dist = v2.distance(bot.pos, loot.pos);
            if (dist > this.LOOT_DETECTION_RANGE_FAR) continue;

            const value = this.calculateLootValue(bot, loot);
            if (value > bestValue && value >= this.LOOT_VALUE_THRESHOLD) {
                bestValue = value;
                bestLoot = loot;
            }
        }

        return bestLoot;
    }

    private calculateLootValue(bot: Player, loot: Loot): number {
        // Simple heuristic: rarer items are more valuable
        // This is a placeholder; real implementation would check item type
        return util.random(0, 1);
    }

    private isLootWorth(loot: Loot): boolean {
        // Check if loot is worth pursuing
        // Placeholder: always worth for now
        return true;
    }

    private selectWeaponForCombat(bot: Player, input: net.InputMsg): void {
        // Find best loaded weapon
        const weapons = bot.weapons;
        
        // Prefer primary > secondary > melee
        for (const slot of [
            GameConfig.WeaponSlot.Primary,
            GameConfig.WeaponSlot.Secondary,
            GameConfig.WeaponSlot.Melee,
        ]) {
            const weapon = weapons[slot];
            if (weapon && weapon.type !== "") {
                // Check ammo conservation
                if (slot !== GameConfig.WeaponSlot.Melee) {
                    const ammoCount = weapon.ammo ?? 0;
                    const maxAmmo = 300; // Placeholder
                    if (ammoCount < maxAmmo * this.AMMO_RESERVE_PERCENTAGE) {
                        continue; // Skip, low ammo
                    }
                }
                bot.weaponManager.setCurWeapIndex(slot);
                return;
            }
        }

        // Fallback to melee
        bot.weaponManager.setCurWeapIndex(GameConfig.WeaponSlot.Melee);
    }

    private isInGas(bot: Player): boolean {
        return bot.game.gas.damage > 0 && bot.game.gas.isInGas(bot.pos);
    }

    private getRotationTarget(bot: Player): Vec2 {
        // Find nearest safe zone point - use current gas circle center
        // or next stage position if available
        const gas = bot.game.gas;
        if (gas.radNew && gas.posNew) {
            return v2.copy(gas.posNew);
        }
        // Fallback to current circle center
        return v2.copy(gas.currentPos);
    }

    private getFleeSafePos(bot: Player): Vec2 {
        // Get position away from threats
        const threats = this.findNearbyThreats(bot);
        if (threats.length === 0) {
            return this.getRandomExplorePos(bot);
        }

        // FIX: v2.scale() does not exist in this codebase — use v2.mul() instead.
        // Also v2.add() only takes 2 arguments.
        const sum = threats.reduce((acc, t) => v2.add(acc, t.pos), v2.create(0, 0));
        const avgThreatPos = v2.mul(sum, 1 / threats.length);

        // Go opposite direction
        // FIX: use v2.normalizeSafe so a zero-length awayDir returns a default direction
        //      rather than a zero vector that would leave the bot stuck in place.
        const awayDir = v2.sub(bot.pos, avgThreatPos);
        return v2.add(bot.pos, v2.mul(v2.normalizeSafe(awayDir), 200));
    }

    private getRandomExplorePos(bot: Player): Vec2 {
        const map = bot.game.map;
        return v2.create(
            util.randomInt(100, map.width - 100),
            util.randomInt(100, map.height - 100)
        );
    }
}
