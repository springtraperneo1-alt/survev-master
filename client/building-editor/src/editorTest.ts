import { BulletDefs } from "../../../shared/defs/gameObjects/bulletDefs";
import { GunDefs, type GunDef } from "../../../shared/defs/gameObjects/gunDefs";
import { MeleeDefs, type MeleeDef } from "../../../shared/defs/gameObjects/meleeDefs";
import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type { ObstacleDef } from "../../../shared/defs/mapObjectsTyping";
import { GameConfig } from "../../../shared/gameConfig";
import { type ObjectData, ObjectType } from "../../../shared/net/objectSerializeFns";
import type { Bullet, LocalDataWithDirty } from "../../../shared/net/updateMsg";
import { coldet } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { math } from "../../../shared/utils/math";
import { util } from "../../../shared/utils/util";
import { v2, type Vec2 } from "../../../shared/utils/v2";
import { type InputHandler, Key, MouseButton } from "../../src/input";
import { playHitFx } from "../../src/objects/bullet";
import type { Obstacle } from "../../src/objects/obstacle";
import type { EditorDisplay, RoofDisplayMode } from "./editorDisplay";
import { editorOverlay } from "./editorOverlay";

const PLAYER_RADIUS = 1;
const DEFAULT_SPEED = 12;
const MELEE_REACH = 2.0;
const MELEE_RADIUS = 1.4;
const BULLET_HEIGHT = GameConfig.bullet.height; // 0.25

const DOOR_PROMPT_COLOR = 0x4fd1c5;

export const TEST_GUN_PRESETS = [
    "ak47",
    "m870",
    "mp220",
    "m4a1",
    "scar",
    "svd",
    "mosin",
    "mac10",
    "mp5",
    "saiga",
    "spas12",
    "deagle",
    "m9",
] as const;

export const TEST_MELEE_PRESETS = [
    "fists",
    "bayonet_rugged",
    "katana",
    "pan",
    "fireaxe",
    "crowbar",
] as const;

interface LiveBullet {
    pos: Vec2;
    dir: Vec2;
    speed: number;
    distLeft: number;
    damage: number;
    bulletType: string;
    weaponType: string;
    layer: number;
    canReflect: boolean;
    bouncesLeft: number;
    reflectCount: number;
    reflectObjId: number;
}

interface DoorState {
    closedPos: Vec2;
    closedCenter: Vec2;
    closedOri: number;
    open: boolean;
    openDir: number;
    seq: number;
    autoCooldown: number;
    autoCloseTimer: number;
}

interface ObsHealthState {
    hp: number;
    maxHp: number;
    origScale: number;
    origOri: number;
}

/**
 * Phase-4 rich client-only sandbox playtest mode.
 *
 * Uses the real game's `BulletBarn`, `ShotBarn`, `ParticleBarn`, and
 * `Player` animations (`visualsDirty`, `Anim.Melee`, recoil, shell casings),
 * authentic two-way / sliding / auto-close doors, `destroyType` window
 * sill spawning, and real multi-layer stair traversal.
 */
export class TestTool {
    enabled = false;
    speed = DEFAULT_SPEED;

    primaryWeapon = "ak47";
    secondaryWeapon = "m870";
    meleeWeapon = "fists";
    curSlot: 0 | 1 | 2 = 0;
    private prevSlot: 0 | 1 | 2 = 2;

    private animSeq = 0;
    private fireCooldown = 0;
    private fireHeld = false;
    private bullets: LiveBullet[] = [];
    private doorStates = new Map<number, DoorState>();
    private obsHealth = new Map<number, ObsHealthState>();
    private savedRoofMode: RoofDisplayMode | null = null;
    private savedLayer = 0;

    /** Exposed for status/UI readout. */
    nearbyDoorPrompt = "";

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

    getActiveWeaponType(): string {
        if (this.curSlot === 0) return this.primaryWeapon;
        if (this.curSlot === 1) return this.secondaryWeapon;
        return this.meleeWeapon;
    }

    setLoadout(patch: {
        primaryWeapon?: string;
        secondaryWeapon?: string;
        meleeWeapon?: string;
        curSlot?: 0 | 1 | 2;
    }): void {
        if (patch.primaryWeapon !== undefined) this.primaryWeapon = patch.primaryWeapon;
        if (patch.secondaryWeapon !== undefined) {
            this.secondaryWeapon = patch.secondaryWeapon;
        }
        if (patch.meleeWeapon !== undefined) this.meleeWeapon = patch.meleeWeapon;
        if (patch.curSlot !== undefined && patch.curSlot !== this.curSlot) {
            this.prevSlot = this.curSlot;
            this.curSlot = patch.curSlot;
            this.fireCooldown = 0.08;
        }
        this.syncPlayerWeaponVisuals();
        this.notify();
    }

    resetBuildingState(): void {
        this.bullets.length = 0;
        this.doorStates.clear();
        this.obsHealth.clear();
        this.display.respawn();
        this.syncPlayerWeaponVisuals();
    }

    setEnabled(v: boolean): void {
        if (this.enabled === v) return;
        this.enabled = v;
        this.display.activeTool = v ? "test" : "select";
        this.fireCooldown = 0;
        this.fireHeld = false;
        this.bullets.length = 0;
        this.doorStates.clear();
        this.obsHealth.clear();
        this.nearbyDoorPrompt = "";

        const player = this.display.activePlayer;
        if (v) {
            this.savedRoofMode = this.display.roofMode;
            this.savedLayer = this.display.getActiveGameLayer();
            this.display.setRoofMode("auto");
            if (player) {
                player.m_netData.m_dead = false;
                player.layer = this.savedLayer;
                player.m_netData.m_layer = this.savedLayer;
                this.display.renderer.setActiveLayer(player.layer);
                this.display.renderer.setUnderground(player.layer === 1);
                this.syncPlayerWeaponVisuals();
            }
        } else {
            if (this.savedRoofMode !== null) {
                this.display.setRoofMode(this.savedRoofMode);
                this.savedRoofMode = null;
            }
            if (player) {
                player.m_netData.m_dead = true;
                player.layer = this.display.getActiveGameLayer();
                player.m_netData.m_layer = player.layer;
                this.display.renderer.setActiveLayer(player.layer);
                this.display.renderer.setUnderground(player.layer === 1);
            }
            this.display.respawn();
        }
        this.notify();
    }

    private syncPlayerWeaponVisuals(): void {
        const player = this.display.activePlayer;
        if (!player) return;
        const activeWeap = this.getActiveWeaponType();
        player.m_netData.m_activeWeapon = activeWeap;
        // Crucial: Player.m_update only calls updateVisuals() (which loads
        // gunRSprites / meleeSprite textures!) when visualsDirty is true.
        player.visualsDirty = true;
        player.m_setLocalData({
            boost: 100,
            boostDirty: false,
            armor: 0,
            armorDirty: false,
            hasAction: false,
            health: 100,
            inventoryDirty: false,
            scopedIn: false,
            spectatorCountDirty: false,
            weapsDirty: true,
            curWeapIdx: this.curSlot,
            weapons: [
                { name: this.primaryWeapon, ammo: 99 },
                { name: this.secondaryWeapon, ammo: 99 },
                { name: this.meleeWeapon, ammo: 0 },
                { name: "", ammo: 0 },
            ],
        } as unknown as LocalDataWithDirty);
    }

    /** Per-frame entry point. main.ts calls this when activeTool === "test". */
    update(dt: number, input: InputHandler): void {
        if (!this.enabled) return;
        const player = this.display.activePlayer;
        if (!player) return;

        const activeEl = document.activeElement;
        const focusedInput =
            activeEl instanceof HTMLInputElement ||
            activeEl instanceof HTMLTextAreaElement ||
            activeEl instanceof HTMLSelectElement;

        // --- Weapon switching & quick actions ---
        if (!focusedInput) {
            if (input.keyPressed(Key.One)) this.setLoadout({ curSlot: 0 });
            if (input.keyPressed(Key.Two)) this.setLoadout({ curSlot: 1 });
            if (input.keyPressed(Key.Three)) this.setLoadout({ curSlot: 2 });
            if (input.keyPressed(Key.Q)) this.setLoadout({ curSlot: this.prevSlot });
            if (input.keyPressed(Key.R)) {
                this.resetBuildingState();
                return;
            }
        }

        // --- Movement (WASD) ---
        let mv = v2.create(0, 0);
        if (!focusedInput) {
            if (input.keyDown(Key.W)) mv.y += 1;
            if (input.keyDown(Key.S)) mv.y -= 1;
            if (input.keyDown(Key.A)) mv.x -= 1;
            if (input.keyDown(Key.D)) mv.x += 1;
        }
        if (mv.x !== 0 || mv.y !== 0) {
            mv = v2.normalize(mv);
        }

        const desired = v2.add(player.m_pos, v2.mul(mv, this.speed * dt));
        const resolved = this.resolveCollisions(desired, player.layer);

        // --- Real stair & multi-layer traversal ---
        const nextLayer = this.updatePlayerStairs(resolved, player.layer);
        if (nextLayer !== player.layer) {
            player.layer = nextLayer;
            player.m_netData.m_layer = nextLayer;
            this.display.renderer.setActiveLayer(nextLayer);
            this.display.renderer.setUnderground(nextLayer === 1);
            this.display.audioManager.activeLayer = nextLayer;
            this.notify();
        }
        this.display.map.display.ground.visible = player.layer !== 1;
        this.display.renderer.ground.visible = player.layer === 1;
        if (player.layer === 1) {
            this.display.renderer.ground.alpha = 1;
            this.display.renderer.groundAlpha = 1;
            this.display.pixi.renderer.background.color = this.display.map.mapLoaded
                ? this.display.map.getMapDef().biome.colors.underground
                : 0x1b0d03;
        }

        // --- Aim ---
        const overUi = this.cursorOverUi(input);
        const dir = overUi ? player.m_dir : this.aimDir(resolved, input);

        this.display.objectCreator.m_updateObjPart(
            this.display.activeId,
            { pos: resolved, dir },
            this.display.getCtx(),
        );
        player.m_netData.m_layer = player.layer;

        // --- Interactive Doors (proximity F + autoOpen + autoClose) ---
        this.updateDoors(dt, resolved, player.layer, input, focusedInput);

        // --- Combat: Shooting (Slots 0 & 1) or Melee/Fists (Slot 2) ---
        this.fireCooldown = Math.max(0, this.fireCooldown - dt);
        const lmbDown = !overUi && input.mouseDown(MouseButton.Left);
        if (!lmbDown) this.fireHeld = false;

        if (lmbDown && this.fireCooldown <= 0) {
            if (this.curSlot === 2) {
                this.swingMelee(resolved, dir, player.layer);
            } else {
                const gun = GunDefs[this.getActiveWeaponType()] as GunDef | undefined;
                if (gun) {
                    const isSingle = gun.fireMode === "single";
                    if (!isSingle || !this.fireHeld) {
                        this.fireGun(gun, resolved, dir, player.layer);
                        this.fireCooldown = Math.max(0.05, gun.fireDelay);
                        this.fireHeld = true;
                    }
                }
            }
        }

        // --- Step obstacle-damage bullets (visual tracers rendered by BulletBarn!) ---
        this.updateBullets(dt);
    }

    // -----------------------------------------------------------------
    // Stair & Multi-Layer Traversal (mirrors server gameObject.ts)
    // -----------------------------------------------------------------

    private updatePlayerStairs(pos: Vec2, curLayer: number): number {
        const structures = this.display.map.m_structurePool.m_getPool();
        let layer = curLayer;
        let onStair = false;

        for (let si = 0; si < structures.length; si++) {
            const st = structures[si];
            if (!st.active) continue;
            for (let j = 0; j < st.stairs.length; j++) {
                const stair = st.stairs[j];
                if (stair.lootOnly) continue;
                if (
                    !coldet.testCircleAabb(
                        pos,
                        PLAYER_RADIUS,
                        stair.collision.min,
                        stair.collision.max,
                    )
                ) {
                    continue;
                }
                const downCol = coldet.intersectAabbCircle(
                    stair.downAabb.min,
                    stair.downAabb.max,
                    pos,
                    PLAYER_RADIUS,
                );
                const upCol = coldet.intersectAabbCircle(
                    stair.upAabb.min,
                    stair.upAabb.max,
                    pos,
                    PLAYER_RADIUS,
                );
                if (stair.goesUp) {
                    if (layer === 1 || layer === 3) continue;
                    if (upCol && downCol) {
                        layer = upCol.pen > downCol.pen ? 6 : 5;
                    } else if (downCol) {
                        layer = 5;
                    } else if (upCol) {
                        layer = 6;
                    }
                } else {
                    if (layer === 4 || layer === 5 || layer === 6) continue;
                    if (upCol && downCol) {
                        layer = downCol.pen >= upCol.pen ? 3 : 2;
                    } else if (downCol) {
                        layer = 3;
                    } else if (upCol) {
                        layer = 2;
                    }
                }
                onStair = true;
                break;
            }
            if (onStair) break;
        }

        if (!onStair) {
            if (layer === 2) layer = 0;
            else if (layer === 3) layer = 1;
            else if (layer === 5) layer = 0;
            else if (layer === 6) layer = 4;
        }
        return layer;
    }

    // -----------------------------------------------------------------
    // Proximity Doors, Two-Way Swing & Lab Door Auto-Close
    // -----------------------------------------------------------------

    private ensureDoorState(o: Obstacle): DoorState {
        let st = this.doorStates.get(o.__id);
        if (!st) {
            const closedOri = (((Math.round(o.rot / (Math.PI * 0.5)) % 4) + 4) % 4);
            const closedCenter =
                o.collider.type === collider.Type.Aabb
                    ? v2.mul(v2.add(o.collider.min, o.collider.max), 0.5)
                    : v2.copy(o.pos);
            st = {
                closedPos: v2.copy(o.door?.closedPos ?? o.pos),
                closedCenter,
                closedOri,
                open: !!o.door?.open,
                openDir: 1,
                seq: o.door?.seq ?? 0,
                autoCooldown: 0,
                autoCloseTimer: 0,
            };
            this.doorStates.set(o.__id, st);
        }
        return st;
    }

    private toggleDoor(o: Obstacle, playerPos: Vec2): void {
        const def = MapObjectDefs[o.type] as ObstacleDef | undefined;
        if (!def?.door) return;
        const st = this.ensureDoorState(o);
        st.open = !st.open;
        st.seq = (st.seq + 1) & 15;

        let nextPos = v2.copy(st.closedPos);
        let nextOri = st.closedOri;

        if (st.open) {
            const closedRot = math.oriToRad(st.closedOri);
            if (def.door.slideToOpen) {
                // Exact server slide formula (server/src/game/objects/obstacle.ts:1252)
                const offSet = v2.create(0, -(def.door.slideOffset || 0));
                nextPos = v2.add(st.closedPos, v2.rotate(offSet, closedRot));
            } else {
                // Exact server two-way swing formula (server/src/game/objects/obstacle.ts:1221)
                // Always swings away from whichever side the player is standing on.
                const toDoor = v2.sub(st.closedPos, playerPos);
                const doorDir = v2.rotate(v2.create(1, 0), closedRot);
                const side = v2.dot(toDoor, doorDir) < 0 ? -1 : 1;
                st.openDir = -side;
                nextOri = (((st.closedOri - side) % 4) + 4) % 4;
            }
            if (def.door.autoClose || def.door.autoOpen) {
                st.autoCloseTimer = Math.max(def.door.autoCloseDelay || 1.25, 0.8);
            }
        } else {
            st.autoCloseTimer = 0;
        }

        const hpState = this.getObsHealth(o);
        const data: ObjectData<ObjectType.Obstacle> = {
            type: o.type,
            pos: nextPos,
            ori: nextOri,
            scale: o.scale,
            layer: o.layer,
            healthT: hpState.maxHp > 0 ? hpState.hp / hpState.maxHp : 1,
            dead: o.dead,
            isDoor: true,
            door: {
                open: st.open,
                canUse: true,
                locked: false,
                seq: st.seq,
            },
            isButton: o.isButton,
            button: { onOff: false, canUse: false, seq: 0 },
            isPuzzlePiece: o.isPuzzlePiece,
            parentBuildingId: o.parentBuildingId,
            isSkin: false,
            skinPlayerId: 0,
            burning: false,
        };
        this.display.objectCreator.m_updateObjFull(
            ObjectType.Obstacle,
            o.__id,
            data,
            this.display.getCtx(),
        );
    }

    private updateDoors(
        dt: number,
        playerPos: Vec2,
        playerLayer: number,
        input: InputHandler,
        focusedInput: boolean,
    ): void {
        const obs = this.display.map.m_obstaclePool.m_getPool();
        let bestDoor: Obstacle | null = null;
        let bestDist = Infinity;

        for (let i = 0; i < obs.length; i++) {
            const o = obs[i];
            if (!o.active || o.dead || !o.isDoor) continue;
            if (!util.sameLayer(o.layer, playerLayer)) continue;
            const def = MapObjectDefs[o.type] as ObstacleDef | undefined;
            if (!def?.door) continue;

            const st = this.ensureDoorState(o);
            if (st.autoCooldown > 0) st.autoCooldown = Math.max(0, st.autoCooldown - dt);

            const rad = Math.max(def.door.interactionRad || 2.5, 2.8) + 0.8;
            // Measure proximity to both the closed doorway center AND current panel center
            const curCenter =
                o.collider.type === collider.Type.Aabb
                    ? v2.mul(v2.add(o.collider.min, o.collider.max), 0.5)
                    : o.pos;
            const d = Math.min(
                v2.distance(playerPos, st.closedCenter),
                v2.distance(playerPos, curCenter),
            );

            // Auto-open doors (lab / bunker doors)
            if (def.door.autoOpen && d <= rad) {
                if (!st.open && st.autoCooldown <= 0) {
                    this.toggleDoor(o, playerPos);
                    st.autoCooldown = 0.4;
                } else if (st.open) {
                    // Keep open while player is standing right in the doorway
                    st.autoCloseTimer = Math.max(def.door.autoCloseDelay || 1.25, 0.8);
                }
            }

            // Auto-close lab / sliding doors once player moves clear of doorway
            if (st.open && (def.door.autoClose || def.door.autoOpen) && st.autoCloseTimer > 0) {
                if (d > rad * 0.9) {
                    st.autoCloseTimer -= dt;
                    if (st.autoCloseTimer <= 0) {
                        this.toggleDoor(o, playerPos);
                        st.autoCooldown = 0.4;
                    }
                }
            }

            if (d <= rad && d < bestDist) {
                bestDist = d;
                bestDoor = o;
            }
        }

        if (bestDoor) {
            const st = this.ensureDoorState(bestDoor);
            this.nearbyDoorPrompt = st.open ? "[F] Close door" : "[F] Open door";
            editorOverlay.addCircle(st.closedCenter, 0.75, DOOR_PROMPT_COLOR, 0.14, 1.8);
            if (!focusedInput && input.keyPressed(Key.F)) {
                this.toggleDoor(bestDoor, playerPos);
                // Prevent immediate re-auto-open when manually closing a lab door
                st.autoCooldown = 1.2;
            }
        } else {
            this.nearbyDoorPrompt = "";
        }
    }

    // -----------------------------------------------------------------
    // Real Obstacle Health, destroyType (Windows!), BulletBarn & Melee
    // -----------------------------------------------------------------

    private getObsHealth(o: Obstacle): ObsHealthState {
        let st = this.obsHealth.get(o.__id);
        if (!st) {
            const def = MapObjectDefs[o.type] as ObstacleDef | undefined;
            const maxHp = def?.health ?? 100;
            const origOri = (((Math.round(o.rot / (Math.PI * 0.5)) % 4) + 4) % 4);
            st = { hp: maxHp, maxHp, origScale: o.scale, origOri };
            this.obsHealth.set(o.__id, st);
        }
        return st;
    }

    private damageObstacle(o: Obstacle, dmg: number): void {
        if (!o.active || o.dead || !o.destructible) return;
        const def = MapObjectDefs[o.type] as ObstacleDef | undefined;
        if (!def) return;
        const st = this.getObsHealth(o);
        st.hp = Math.max(0, st.hp - dmg);
        const healthT = st.maxHp > 0 ? st.hp / st.maxHp : 0;
        const dead = st.hp <= 0;
        const destroyScale = def.scale?.destroy ?? 0.5;
        const nextScale = dead
            ? destroyScale
            : math.lerp(healthT, destroyScale, st.origScale);
        const doorSt = this.doorStates.get(o.__id);
        const curOri = doorSt
            ? doorSt.open
                ? (((doorSt.closedOri + doorSt.openDir) % 4) + 4) % 4
                : doorSt.closedOri
            : st.origOri;
        const curPos = v2.copy(o.pos);
        const curLayer = o.layer;
        const parentId = o.parentBuildingId;

        const data: ObjectData<ObjectType.Obstacle> = {
            type: o.type,
            pos: curPos,
            ori: curOri,
            scale: nextScale,
            layer: curLayer,
            healthT,
            dead,
            isDoor: o.isDoor,
            door: {
                open: doorSt?.open ?? false,
                canUse: true,
                locked: false,
                seq: doorSt?.seq ?? 0,
            },
            isButton: o.isButton,
            button: { onOff: false, canUse: false, seq: 0 },
            isPuzzlePiece: o.isPuzzlePiece,
            parentBuildingId: parentId,
            isSkin: false,
            skinPlayerId: 0,
            burning: false,
        };
        this.display.objectCreator.m_updateObjFull(
            ObjectType.Obstacle,
            o.__id,
            data,
            this.display.getCtx(),
        );

        // Spawn destroyType (e.g. windows → unbreakable windowsill half-walls!)
        if (dead && def.destroyType && this.display.state.getDef(def.destroyType)) {
            this.display.addAuto(
                def.destroyType,
                curPos,
                curLayer,
                curOri,
                st.origScale,
                parentId,
                false,
                true,
            );
        }
    }

    private spawnRealBulletVisual(
        b: LiveBullet,
        shotFx: boolean,
        varianceT: number,
    ): void {
        const netBullet = {
            playerId: this.display.activeId,
            pos: v2.copy(b.pos),
            dir: v2.copy(b.dir),
            bulletType: b.bulletType,
            layer: b.layer,
            varianceT,
            distAdjIdx: 8,
            clipDistance: false,
            distance: b.distLeft,
            shotFx,
            shotSourceType: b.weaponType,
            shotOffhand: false,
            lastShot: false,
            shotAlt: false,
            reflectCount: b.reflectCount,
            reflectObjId: b.reflectObjId,
            speedMult: 1,
            distanceMult: 1,
            trailSmall: false,
            trailSaturated: false,
            trailThick: false,
            splinter: false,
            apRounds: false,
            highVelocity: false,
            combatStims: false,
            shadowRounds: false,
            piercingLevel: 0,
        } as unknown as Bullet;

        this.display.bulletBarn.addBullet(
            netBullet,
            this.display.playerBarn,
            this.display.renderer,
        );
        if (shotFx) {
            this.display.shotBarn.addShot(netBullet);
        }
    }

    private fireGun(gun: GunDef, pos: Vec2, dir: Vec2, layer: number): void {
        const bDef = BulletDefs[gun.bulletType];
        if (!bDef) return;
        const weaponType = this.getActiveWeaponType();
        const count = Math.max(1, gun.bulletCount || 1);
        const spreadRad = math.deg2rad((gun.shotSpread || 2) * 0.5);
        const muzzle = v2.add(pos, v2.mul(dir, gun.barrelLength || 2.0));
        const dmg = (bDef.damage || 15) * (bDef.obstacleDamage || 1);

        for (let i = 0; i < count; i++) {
            const ang = (Math.random() - 0.5) * 2 * spreadRad;
            const bDir = v2.normalize(v2.rotate(dir, ang));
            const varianceT = Math.random();
            const variance = 1 + varianceT * (bDef.variance || 0);
            const live: LiveBullet = {
                pos: v2.copy(muzzle),
                dir: bDir,
                speed: (bDef.speed || 90) * variance,
                distLeft: (bDef.distance || 60) * variance,
                damage: dmg,
                bulletType: gun.bulletType,
                weaponType,
                layer,
                canReflect: !bDef.noReflect,
                bouncesLeft: 1,
                reflectCount: 0,
                reflectObjId: 0,
            };
            this.bullets.push(live);
            this.spawnRealBulletVisual(live, i === 0, varianceT);
        }
    }

    private updateBullets(dt: number): void {
        const obs = this.display.map.m_obstaclePool.m_getPool();
        for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
            const b = this.bullets[bi];
            const stepDist = Math.min(b.speed * dt, b.distLeft);
            const nextPos = v2.add(b.pos, v2.mul(b.dir, stepDist));

            let hitObs: Obstacle | null = null;
            let hitPt: Vec2 | null = null;
            let hitNormal: Vec2 | null = null;
            let bestDistSq = Infinity;

            for (let i = 0; i < obs.length; i++) {
                const o = obs[i];
                if (!o.active || o.dead || !o.collidable) continue;
                if (o.__id === b.reflectObjId) continue;
                if (!util.sameLayer(o.layer, b.layer)) continue;
                // Bullets pass right over low walls / windowsills!
                if (o.height < BULLET_HEIGHT) continue;

                const res = collider.intersectSegment(o.collider, b.pos, nextPos);
                if (!res) continue;
                const dSq = v2.lengthSqr(v2.sub(res.point, b.pos));
                if (dSq < bestDistSq) {
                    bestDistSq = dSq;
                    hitObs = o;
                    hitPt = res.point;
                    hitNormal = res.normal;
                }
            }

            if (hitObs && hitPt && hitNormal) {
                this.damageObstacle(hitObs, b.damage);

                const hitDef = MapObjectDefs[hitObs.type] as ObstacleDef | undefined;
                if (b.canReflect && b.bouncesLeft > 0 && hitDef?.reflectBullets) {
                    const dot = v2.dot(b.dir, hitNormal);
                    b.dir = v2.normalize(v2.sub(b.dir, v2.mul(hitNormal, 2 * dot)));
                    b.pos = v2.add(hitPt, v2.mul(hitNormal, 0.05));
                    b.bouncesLeft--;
                    b.reflectCount++;
                    b.reflectObjId = hitObs.__id;
                    b.distLeft *= 0.5;
                    this.spawnRealBulletVisual(b, false, 0.5);
                    continue;
                }
                this.bullets.splice(bi, 1);
                continue;
            }

            b.pos = nextPos;
            b.distLeft -= stepDist;
            if (b.distLeft <= 0) {
                this.bullets.splice(bi, 1);
            }
        }
    }

    private swingMelee(pos: Vec2, dir: Vec2, layer: number): void {
        const meleeDef = MeleeDefs[this.meleeWeapon] as MeleeDef | undefined;
        const dmg = (meleeDef?.damage ?? 28) * (meleeDef?.obstacleDamage ?? 1.5);
        this.fireCooldown = meleeDef?.attack?.cooldownTime ?? 0.3;

        // Trigger the real in-game fist punch / melee swing animation!
        this.animSeq = (this.animSeq + 1) & 15;
        this.display.activePlayer?.playAnim(GameConfig.Anim.Melee, this.animSeq);

        const center = v2.add(pos, v2.mul(dir, MELEE_REACH * 0.5));
        const obs = this.display.map.m_obstaclePool.m_getPool();
        let bestObs: Obstacle | null = null;
        let bestDist = Infinity;
        for (let i = 0; i < obs.length; i++) {
            const o = obs[i];
            if (!o.active || o.dead || !o.destructible) continue;
            if (!util.sameLayer(o.layer, layer)) continue;
            if (!collider.intersectCircle(o.collider, center, MELEE_RADIUS)) continue;
            const d = v2.distance(o.pos, pos);
            if (d < bestDist) {
                bestDist = d;
                bestObs = o;
            }
        }
        if (bestObs) {
            const hitDef = MapObjectDefs[bestObs.type] as ObstacleDef | undefined;
            if (hitDef?.hitParticle) {
                playHitFx(
                    hitDef.hitParticle,
                    hitDef.sound?.punch ?? "",
                    center,
                    v2.neg(dir),
                    layer,
                    this.display.particleBarn,
                    this.display.audioManager,
                );
            }
            this.damageObstacle(bestObs, dmg);
        }
    }

    private aimDir(pos: Vec2, input: InputHandler): Vec2 {
        const m = input.mousePos;
        if (!m) return this.display.activePlayer.m_dir;
        const world = this.display.camera.m_screenToPoint(v2.create(m.x, m.y));
        return v2.normalizeSafe(v2.sub(world, pos), v2.create(0, -1));
    }

    private resolveCollisions(pos: Vec2, layer: number): Vec2 {
        let p = v2.copy(pos);
        const obs = this.display.map.m_obstaclePool.m_getPool();
        for (let iter = 0; iter < 3; iter++) {
            let moved = false;
            for (const o of obs) {
                if (!o.active || o.dead) continue;
                if (!o.collidable) continue;
                if (!util.sameLayer(o.layer, layer)) continue;
                const res = collider.intersectCircle(o.collider, p, PLAYER_RADIUS);
                if (res) {
                    p = v2.add(p, v2.mul(res.dir, res.pen + 0.001));
                    moved = true;
                }
            }
            if (!moved) break;
        }
        return p;
    }

    private cursorOverUi(input: InputHandler): boolean {
        const m = input.mousePos;
        if (!m) return false;
        const el = document.elementFromPoint(m.x, m.y);
        if (!el) return false;
        return el.id !== "cvs";
    }
}

