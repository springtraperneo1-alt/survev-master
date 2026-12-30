import { threadName } from "node:worker_threads";
import { GameObjectDefs } from "../../../shared/defs/gameObjectDefs";
import { GunDefs, type GunDef } from "../../../shared/defs/gameObjects/gunDefs";
import type { MeleeDef } from "../../../shared/defs/gameObjects/meleeDefs";
import { PerkProperties } from "../../../shared/defs/gameObjects/perkDefs";
import {
    type ThrowableDef,
    ThrowableDefs,
} from "../../../shared/defs/gameObjects/throwableDefs";
import { DamageType, GameConfig, type InventoryItem, WeaponSlot } from "../../../shared/gameConfig";
import * as net from "../../../shared/net/net";
import { ObjectType } from "../../../shared/net/objectSerializeFns";
import { coldet } from "../../../shared/utils/coldet";
import { collider } from "../../../shared/utils/collider";
import { collisionHelpers } from "../../../shared/utils/collisionHelpers";
import { math } from "../../../shared/utils/math";
import { assert, util } from "../../../shared/utils/util";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import type { BulletParams } from "../game/objects/bullet";
import type { GameObject } from "../game/objects/gameObject";
import type { Player } from "../game/objects/player";
import { Projectile } from "./objects/projectile";
import { AmmoDef,
    type BootsDef,
    type GlovesDef,
} from "../../../shared/defs/gameObjects/gearDefs";
import { group, info } from "node:console";
import { boolean } from "zod";
import { Param } from "drizzle-orm";
import { char } from "drizzle-orm/mysql-core";

/**
 * List of throwables to cycle based on the definition `inventoryOrder`
 */
export const throwableList = Object.keys(ThrowableDefs).filter((a) => {
    const def = ThrowableDefs[a];
    // Trying to pickup a throwable that has no `handImg` will crash the client
    // so filter them out
    return "handImg" in def && "equip" in def.handImg!;
});

throwableList.sort((a, b) => {
    const aDef = ThrowableDefs[a];
    const bDef = ThrowableDefs[b];
    return aDef.inventoryOrder - bDef.inventoryOrder;
});

export class WeaponManager {
    player: Player;

    private _curWeapIdx = 2;

    lastWeaponIdx = 0;

    get curWeapIdx(): number {
        return this._curWeapIdx;
    }

    weapons: Array<{
        type: string;
        ammo: number;
        cooldown: number;
        recoilTime: number;
        hasAltFire?: boolean;
    }> = [];

    scheduledReload = false;

    bursts: number[] = [];
    offHand = false;
    altFireActive = false;

    meleeAttacks: number[] = [];

    cookingThrowable = false;
    cookTicker = 0;

    revTicker = 0;
    revActive = false;

    spreadBloom = 0;

    startedReloading = false;
    reloadedCounter = 0;

    get activeWeapon(): string {
        return this.weapons[this.curWeapIdx].type;
    }

    constructor(player: Player) {
        this.player = player;

        for (let i = 0; i < WeaponSlot.Count; i++) {
            this.weapons.push({
                type: GameConfig.WeaponType[i] === "melee" ? "fists" : "",
                ammo: 0,
                cooldown: 0,
                recoilTime: Infinity,
                hasAltFire: false,
            });
        }
    }

    /**
     *
     * @param idx index being swapped to
     * @param cancelAction cancels current action if true
     * @param shouldReload will attempt automatic reload at 0 ammo if true
     * @param changeCooldown Weather to change the weapons cooldown, used by SwapWeapSlots to keep them the same
     * @returns
     */
    setCurWeapIndex(
        idx: number,
        cancelAction = true,
        cancelSlowdown = true,
        forceSwitch = false,
        changeCooldown = true,
    ): void {
        // if current slot is invalid and next too, switch to melee
        if (!this.activeWeapon && !this.weapons[idx].type) {
            idx = WeaponSlot.Melee;

            if (!this.weapons[idx].type) {
                this.weapons[idx].type = "fists";
                this.weapons[idx].cooldown = 0;
            }
            forceSwitch = true;
        }

        if (idx === this._curWeapIdx) return;
        if (this.weapons[idx].type === "") return;

        const curWeaponDef = GameObjectDefs[this.activeWeapon] as
            | GunDef
            | MeleeDef
            | ThrowableDef;

        if (
            curWeaponDef?.type === "gun" &&
            curWeaponDef.fireMode === "burst" &&
            this.bursts.length &&
            !forceSwitch
        )
            return;

        this.player.cancelAnim();

        if (cancelSlowdown) {
            this.player.shotSlowdownTimer = 0;
        }
        this.bursts.length = 0;
        this.meleeAttacks.length = 0;
        this.scheduledReload = false;

        this.player.recoilTicker = 0;

        const curWeapon = this.weapons[this.curWeapIdx];
        const nextWeapon = this.weapons[idx];
        let effectiveSwitchDelay = 0;

        if (curWeapon.type && nextWeapon.type && changeCooldown) {
            // ensure that player is still holding both weapons (didnt drop one)
            const nextWeaponDef = GameObjectDefs[this.weapons[idx].type] as
                | GunDef
                | MeleeDef
                | ThrowableDef;

            const swappingToGun = nextWeaponDef.type == "gun";

            effectiveSwitchDelay = swappingToGun ? nextWeaponDef.switchDelay : 0;

            if (this.player.freeSwitchTimer < 0) {
                effectiveSwitchDelay = GameConfig.player.baseSwitchDelay;
                this.player.freeSwitchTimer = GameConfig.player.freeSwitchCooldown;
            }

            if (
                swappingToGun &&
                // @ts-expect-error All combinations of non-identical non-zero values (including undefined)
                //                  give NaN or a number not equal to 1, meaning that this correctly checks
                //                  for two identical non-zero numerical deploy groups
                curWeaponDef.deployGroup / nextWeaponDef.deployGroup === 1 &&
                curWeapon.cooldown > 0
            ) {
                effectiveSwitchDelay = nextWeaponDef.switchDelay;
            } else if (nextWeaponDef.type === "melee") {
                effectiveSwitchDelay = math.max(
                    nextWeapon.cooldown,
                    nextWeaponDef.switchDelay,
                );
            }

            nextWeapon.cooldown = effectiveSwitchDelay;
        }

        this.lastWeaponIdx = this._curWeapIdx;
        this._curWeapIdx = idx;
        //this.altFireActive = false;
        this.startedReloading = false;
        this.player.startedReloading = false;
        this.reloadedCounter = 0;
        if (cancelAction) {
            this.player.cancelAction();
        }

        this.player.wearingPan = false;
        if (
            (this.weapons[WeaponSlot.Melee].type.startsWith("pan") &&
            (this.activeWeapon !== "pan" && this.activeWeapon !== "panpaella_last_man"))
        ) {
            this.player.wearingPan = true;
        }

        if (GameConfig.WeaponType[idx] === "gun" && this.weapons[idx].ammo <= 0) {
            this.scheduledReload = true;
        }

        if (idx === this.curWeapIdx && WeaponSlot[idx] == "gun") {
            this.offHand = false;
        }

        this.player.setDirty();
        this.player.weapsDirty = true;
    }

    swapWeaponSlots() {
        const primary = {
            ...this.weapons[WeaponSlot.Primary],
        };
        const secondary = {
            ...this.weapons[WeaponSlot.Secondary],
        };

        this.weapons[WeaponSlot.Primary] = secondary;
        this.weapons[WeaponSlot.Secondary] = primary;

        if (
            this.curWeapIdx == WeaponSlot.Primary ||
            this.curWeapIdx == WeaponSlot.Secondary
        ) {
            const newIdx = this.curWeapIdx ^ 1;

            this.lastWeaponIdx = this._curWeapIdx;
            assert(this.weapons[newIdx].type);
            this._curWeapIdx = newIdx;
        }

        this.player.weapsDirty = true;
    }

    toggleAltFire() {
        const itemDef = GameObjectDefs[this.activeWeapon];
        if (itemDef.type === "gun" && itemDef.hasAltFire) {
            this.altFireActive = !this.altFireActive;
        }
    }

    private getActiveGunFireConfig(itemDef: GunDef) {
        const altActive = this.altFireActive && itemDef.hasAltFire;
        const fireMode = altActive ? itemDef.altFireMode ?? itemDef.fireMode : itemDef.fireMode;
        const fireDelay = altActive ? itemDef.altFireDelayMode2 ?? itemDef.fireDelay : itemDef.fireDelay;
        const burstDelay = altActive ? itemDef.altFireDelayMode2 ?? itemDef.burstDelay : itemDef.burstDelay;
        return { fireMode, fireDelay, burstDelay };
    }

    private getGlovesDef(): GlovesDef | undefined {
        if (!this.player.gloves) return undefined;
        return GameObjectDefs[this.player.gloves] as GlovesDef | undefined;
    }

    private getBootsDef(): BootsDef | undefined {
        if (!this.player.boots) return undefined;
        return GameObjectDefs[this.player.boots] as BootsDef | undefined;
    }

    setWeapon(idx: number, type: string, ammo: number) {
        const weaponDef = GameObjectDefs[type];
        const isMelee = idx === WeaponSlot.Melee;

        // non melee weapons can be set to empty strings to clear the slot
        if (!isMelee && type !== "") {
            assert(
                weaponDef.type === "gun" ||
                    weaponDef.type === "melee" ||
                    weaponDef.type === "throwable",
            );
        }

        // can't wear pan if you're replacing it with another melee
        if (this.weapons[idx].type == "pan") {
            this.player.wearingPan = false;
            this.player.setDirty();
        }

        const newPerk = weaponDef && "perk" in weaponDef ? weaponDef.perk : "";
        const oldDef = GameObjectDefs[this.weapons[idx].type];
        const oldPerk = oldDef && "perk" in oldDef ? oldDef.perk : "";

        if (oldPerk && oldPerk !== newPerk) {
            this.player.removePerk(oldPerk);
            this.player.setDirty();
        }
        if (newPerk && newPerk !== oldPerk) {
            this.player.addPerk(newPerk);
            this.player.setDirty();
        }

        // pan is always "worn" if player has it and any other slot is selected
        if (type.startsWith("pan") && this.curWeapIdx != WeaponSlot.Melee) {
            this.player.wearingPan = true;
            this.player.setDirty();
        }

        this.weapons[idx].type = type;
        this.weapons[idx].cooldown = 0;
        this.weapons[idx].ammo = ammo;
        if (weaponDef?.type === "gun") {
            this.weapons[idx].recoilTime = weaponDef.recoilTime;
            this.weapons[idx].hasAltFire = !!weaponDef.hasAltFire;
        }
        if (weaponDef && "switchDelay" in weaponDef) {
            this.weapons[idx].cooldown = weaponDef.switchDelay;
        }

        if (idx === this.curWeapIdx) {
            this.bursts.length = 0;
            this.player.setDirty();
        }

        if (!this.activeWeapon) {
            this.setCurWeapIndex(WeaponSlot.Melee, undefined, undefined, true);
        }

        this.player.weapsDirty = true;
    }

    bufferInput = false;

    update(dt: number) {
        const player = this.player;

        if (player.downed && !player.hasPerk("unyielding")) {
            return;
        }
        this.bufferInput = false;

        player.freeSwitchTimer -= dt;

        player.recoilTicker += dt;

        for (let i = 0; i < this.weapons.length; i++) {
            this.weapons[i].cooldown -= dt;
            this.weapons[i].recoilTime -= dt;
        }

        if (this.weapons[this.curWeapIdx].cooldown <= 0 && this.scheduledReload) {
            this.scheduledReload = false;
            this.tryReload();
        }

        const itemDef = GameObjectDefs[this.activeWeapon];

        switch (itemDef.type) {
            case "gun": {
                this.gunUpdate(dt);
                break;
            }
            case "melee": {
                this.meleeUpdate(dt);
                break;
            }
            case "throwable": {
                if (player.shootStart && !this.cookingThrowable) {
                    this.cookThrowable();
                }
                break;
            }
        }

        if (this.cookingThrowable) {
            this.cookTicker += dt;
            if (this.curWeapIdx != WeaponSlot.Throwable) {
                this.throwThrowable();
                return;
            }

            if (
                (itemDef.type === "throwable" &&
                    itemDef.cookable &&
                    this.cookTicker > itemDef.fuseTime) || // safety check
                (!player.shootHold && this.cookTicker > GameConfig.player.cookTime)
            ) {
                this.throwThrowable();
            }
        }

        if (!this.bufferInput) {
            player.shootStart = false;
        }
    }

    /*private getAmmoType(weaponDef: GunDef): string {
        return weaponDef.ammo;
    }

    private setWeaponAmmo(
        weapon: (typeof this.weapons)[number],
        ammo: number,
    ): void {
        weapon.ammo = ammo;
    }

    private getWeaponAmmo(
        weapon: (typeof this.weapons)[number],
    ): number {
        return weapon.ammo;
    }

    private syncFedFromPackAmmo(): boolean {
        const weaponDef = GameObjectDefs[this.activeWeapon] as GunDef | undefined;
        if (!weaponDef || weaponDef.type !== "gun" || !weaponDef.fedFromPack) {
            return false;
        }
        const weapon = this.weapons[this.curWeapIdx];
        const ammoType = this.getAmmoType(weaponDef);
        const reserve = this.player.invManager.isValid(ammoType)
            ? this.player.invManager.get(ammoType)
            : 0;
        if (this.getWeaponAmmo(weapon) !== reserve) {
            this.setWeaponAmmo(weapon, reserve);
            this.player.weapsDirty = true;
            return true;
        }
        return false;
    }*/

    gunUpdate(dt: number) {
        const itemDef = GameObjectDefs[this.activeWeapon] as GunDef;
        const player = this.player;
        const weapon = this.weapons[this.curWeapIdx];
        const { fireMode, fireDelay, burstDelay } = this.getActiveGunFireConfig(itemDef);

        // Mirror clip <-> backpack reserve for fed-from-pack guns.
        //this.syncFedFromPackAmmo();
        
        const revTime = itemDef.revTime ?? 0;
        // If we have a rev time but the player isn't holding fire, reset the
        // rev state and broadcast.
        if (revTime > 0 && !player.shootHold && fireMode !== "chargeup") {
            if (this.revActive) {
                this.revActive = false;
                if (player.revving) {
                    player.revving = false;
                    player.setDirty();
                }
            }
            this.revTicker = 0;
        }

        if (itemDef.clipInfinite) {
            weapon.ammo = 1
        }

        const hasBloom = itemDef.hasSpreadBloom;
        const spreadBloomDecay = itemDef.spreadBloomDecay ?? 0.1;
        if (hasBloom && (!player.shootHold || weapon.ammo == 0) && this.spreadBloom != 0) {
            if (this.spreadBloom > 0) {
                this.spreadBloom -= spreadBloomDecay
            } else this.spreadBloom = 0
        }

        if (this.player.hasPerk("trigger_happy") 
            && itemDef.fireDelay <= 0.5 && itemDef.fireMode == "single") {
                itemDef.hasAltFire = true
                itemDef.altFireMode = "auto"
                itemDef.altFireDelayMode2 = itemDef.fireDelay
                this.altFireActive = true
        } else if (!this.player.hasPerk("trigger_happy")  
            && itemDef.fireDelay <= 0.5 && itemDef.fireMode == "single") {
                this.altFireActive = false
        }

        if (this.player.hasPerk("megaphone") 
            && itemDef.ammo == "bugle_ammo") {
                itemDef.hasAltFire = true
                this.altFireActive = true
        } else if (!this.player.hasPerk("megaphone")  
            && itemDef.ammo == "bugle_ammo") {
                this.altFireActive = false
        }

        switch (fireMode) {
            case "chargeup":
                if (itemDef.revTime == undefined) {
                    itemDef.revTime = 1
                }

                if (revTime > 0) {
                    if (player.shootHold && weapon.cooldown <= 0 && weapon.ammo > 0) {
                        this.player.cancelAction();
                        if (!this.revActive) {
                            this.revActive = true;
                            this.revTicker = 0;
                            if (!player.revving) {
                                player.revving = true;
                                player.setDirty();
                            }
                        }
                        this.revTicker += dt;
                    }
                    if (
                            this.revTicker >= revTime &&
                            weapon.cooldown <= 0 && !this.player.shootHold
                        ) {
                            this.fireWeapon(this.offHand);
                            this.offHand = !this.offHand;
                            this.revTicker = 0;
                            this.revActive = false;
                            player.revving = false;
                            player.setDirty();
                        } else if (this.revTicker < revTime && !this.player.shootHold)
                        {
                            this.revTicker = 0;
                            this.revActive = false;
                            player.revving = false;
                            player.setDirty();
                        }
                }
                break;
            case "auto":
                /*if (player.shootHold && weapon.cooldown <= 0) {
                    this.fireWeapon(this.offHand);
                    this.offHand = !this.offHand;
                }
                break;*/

                if (revTime > 0) {
                    if (player.shootHold && weapon.ammo > 0) {
                        if (!this.revActive) {
                            this.revActive = true;
                            this.revTicker = 0;
                            this.player.cancelAction();
                            if (!player.revving) {
                                player.revving = true;
                                player.setDirty();
                            }
                        }
                        this.revTicker += dt;

                        if (
                            this.revTicker >= revTime &&
                            weapon.cooldown <= 0
                        ) {
                            this.fireWeapon(this.offHand);
                            this.offHand = !this.offHand;
                        }
                    } else {
                        this.revActive = false
                        player.revving = false;
                        player.setDirty;
                    }
                } else if (player.shootHold && weapon.cooldown <= 0) {
                    this.fireWeapon(this.offHand);
                    this.offHand = !this.offHand;
                }
                break;
            case "single":
                if (player.shootStart) {
                    if (weapon.cooldown < 0) {
                        this.fireWeapon(this.offHand);
                        this.offHand = !this.offHand;
                    } else if (weapon.cooldown < 0.1) {
                        this.bufferInput = true;
                    }
                }
                break;
            case "burst":
                if (player.shootHold && weapon.cooldown < 0) {
                    weapon.cooldown = 0;
                    for (let i = 0; i < itemDef.burstCount!; i++) {
                        this.bursts.push(weapon.cooldown);
                        weapon.cooldown += burstDelay!;
                    }
                    this.offHand = !this.offHand;
                    weapon.cooldown += fireDelay;
                }
                for (let i = 0; i < this.bursts.length; i++) {
                    this.bursts[i] -= dt;
                    if (this.bursts[i] <= 0) {
                        this.fireWeapon(this.offHand);
                        this.bursts.splice(i, 1);
                        i--;
                    }
                }
            break;
        }
    }

    meleeUpdate(dt: number) {
        const itemDef = GameObjectDefs[this.activeWeapon] as MeleeDef;
        const player = this.player;
        const attack = itemDef.attack;
        const weapon = this.weapons[this.curWeapIdx];

        if (
            player.animType !== GameConfig.Anim.Melee &&
            (player.shootStart || (player.shootHold && itemDef.autoAttack) || (player.shootHold && player.hasPerk("savagery"))) &&
            weapon.cooldown < 0
        ) {
            this.player.cancelAction();

            /*this.player.playAnim(GameConfig.Anim.Melee, attack.cooldownTime);
            weapon.cooldown = attack.cooldownTime;
            this.meleeAttacks = [...attack.damageTimes];*/

            const meleeSpdMult = this.getGlovesDef()?.meleeSpd ?? 1;
            const cooldownTime = attack.cooldownTime / meleeSpdMult;
            this.player.playAnim(GameConfig.Anim.Melee, cooldownTime);
            weapon.cooldown = cooldownTime;
            this.meleeAttacks = attack.damageTimes.map((t) => t / meleeSpdMult);
        }

        for (let i = 0; i < this.meleeAttacks.length; i++) {
            this.meleeAttacks[i] -= dt;
            if (this.meleeAttacks[i] <= 0) {
                this.meleeDamage();
                this.meleeAttacks.splice(i, 1);
                i--;
            }
        }
    }

    getAmmoStats(weaponDef: GunDef): {
        maxClip: number;
        maxReload: number;
        maxReloadAlt: number | undefined;
        maxReloadEnd: number | undefined;
        maxReloadEndAlt: number | undefined;
    } {
        if (this.player.hasPerk("firepower")) {
            return {
                maxClip: weaponDef.extendedClip,
                maxReload: weaponDef.extendedReload,
                maxReloadAlt: weaponDef.extendedReloadAlt,
                maxReloadEnd: weaponDef.extendedReloadEnd,
                maxReloadEndAlt:  weaponDef.extendedReloadEnd,
            };
        }

        return {
            maxClip: weaponDef.maxClip,
            maxReload: weaponDef.maxReload,
            maxReloadAlt: weaponDef.maxReloadAlt,
            maxReloadEnd: weaponDef.maxReloadEnd,
            maxReloadEndAlt: weaponDef.maxReloadAlt,
        };
    }

    isInfinite(weaponDef: GunDef): boolean {
        return (
            !weaponDef.ignoreEndlessAmmo &&
            (weaponDef.ammoInfinite || this.player.hasPerk("endless_ammo"))
        );
    }

    isThrowableInfinite(weaponDef: ThrowableDef): boolean {
        return (weaponDef.throwableInfinite ? true : false)
    }

    /**
     * Try to schedule a reload action if all conditions are met
     */
    tryReload() {
        if (
            this.player.actionType === GameConfig.Action.Reload ||
            this.player.actionType === GameConfig.Action.ReloadAlt ||
            this.player.actionType === GameConfig.Action.ReloadEnd ||
            this.player.actionType === GameConfig.Action.ReloadEndAlt
        ) {
            return;
        }
        const weaponDef = GameObjectDefs[this.activeWeapon] as GunDef;

        if (
            this.player.actionType == GameConfig.Action.Revive ||
            this.player.actionType == GameConfig.Action.UseItem ||
            this.curWeapIdx == WeaponSlot.Melee ||
            this.curWeapIdx == WeaponSlot.Throwable
        ) {
            return;
        }
        if (
            weaponDef.clipInfinite
        ) {
            return;
        }

        const isInfinite = this.isInfinite(weaponDef);

        let invAmmo = Infinity;

        if (!isInfinite) {
            if (this.player.invManager.isValid(weaponDef.ammo)) {
                invAmmo = this.player.invManager.get(weaponDef.ammo);
                if (invAmmo <= 0) return;
            } else {
                // not a valid ammo type and not an infinite ammo gun (e.g bugle)
                // so dont try to reload it
                // since bugle reloads are managed in a timer elsewhere
                return;
            }
        }

        const curWeapon = this.weapons[this.curWeapIdx];
        const stats = this.getAmmoStats(weaponDef);
        const hasSpeedloader = this.player.hasPerk("speedloader");

        // gun is full
        if (curWeapon.ammo >= stats.maxClip) {
            return;
        }

        let durationMult = 1;
        let duration = weaponDef.reloadTime;
        let action: number = GameConfig.Action.Reload;
        const reloadSpd = this.getGlovesDef()?.reloadSpd ?? 1;

        // Reload Speed Boosters
        if (hasSpeedloader) {
            durationMult *= PerkProperties.speedloader.durationMult;
        }

        if (this.player.hasteType == GameConfig.HasteType.Stimulants) {
            durationMult *= 0.75
        }

        // schedule an alt reload if ammo is 0 and we have more inventory ammo
        // than a single reload
        // so if you have a mosin with 0 ammo and 1 ammo in the inventory it will
        // schedule the single bullet reload instead of longer 5 bullets reload
        if (
            weaponDef.reloadTimeAlt &&
            this.weapons[this.curWeapIdx].ammo === 0 &&
            invAmmo > stats.maxReload
        ) {
            duration = weaponDef.reloadTimeAlt!;
            action = GameConfig.Action.ReloadAlt;
            this.startedReloading = true
        } else if (
            weaponDef.reloadTimeAlt &&
            weaponDef.reloadAltAtStart &&
            invAmmo > stats.maxReload && !this.startedReloading
        ) {
            duration = weaponDef.reloadTimeAlt!;
            action = GameConfig.Action.ReloadAlt;
            this.startedReloading = true
        }

        if (
            (weaponDef.reloadTimeEnd &&
            this.weapons[this.curWeapIdx].ammo >= weaponDef.maxClip - weaponDef.maxReloadEnd! &&
            invAmmo > stats.maxReload && !this.player.hasPerk("firepower"))
        ) {

            if (weaponDef.reloadTimeEndAlt && this.reloadedCounter < 1) {
            duration = weaponDef.reloadTimeEndAlt!
            action = GameConfig.Action.ReloadEndAlt
            } else {
                duration = weaponDef.reloadTimeEnd!
                action = GameConfig.Action.ReloadEnd
            }
        } else if (
            (weaponDef.reloadTimeEnd &&
            this.weapons[this.curWeapIdx].ammo >= weaponDef.extendedClip - weaponDef.maxReloadEnd! &&
            invAmmo > stats.maxReload && this.player.hasPerk("firepower"))
        ) {
            if (weaponDef.reloadTimeEndAlt && this.reloadedCounter < 1) {
            duration = weaponDef.reloadTimeEndAlt!
            action = GameConfig.Action.ReloadEndAlt
            } else {
                duration = weaponDef.reloadTimeEnd!
                action = GameConfig.Action.ReloadEnd
            }
        }

        if (
            weaponDef.reloadTimeEndAlt &&
            this.weapons[this.curWeapIdx].ammo === 0 &&
            invAmmo == 1
        ) {
            duration = weaponDef.reloadTimeEndAlt!;
            action = GameConfig.Action.ReloadEndAlt;
            this.startedReloading = true
        }

        let finalDuration = (duration * durationMult) / reloadSpd;

        this.player.doAction(this.activeWeapon, action, finalDuration);
    }

    /**
     * called when reload action completed, actually updates all state variables
     */
    reload(curWeapIdx = this.curWeapIdx, fullReload = false): void {
        if (!this.weapons[curWeapIdx].type) return; // prevent rare bug
        const weapon = this.weapons[curWeapIdx];
        const weaponDef = GameObjectDefs[weapon.type] as GunDef;
        const ammoStats = this.getAmmoStats(weaponDef);
        const activeWeaponAmmo = weapon.ammo;

        let maxReload: number;
        if (fullReload) {
            maxReload = ammoStats.maxClip;
        } else if (
            this.player.actionType === GameConfig.Action.ReloadAlt &&
            ammoStats.maxReloadAlt
        ) {
            maxReload = ammoStats.maxReloadAlt;
        } else if (
            this.player.actionType === (GameConfig.Action.ReloadEnd || GameConfig.Action.ReloadEndAlt) &&
            ammoStats.maxReloadEnd
        ) {
            maxReload = ammoStats.maxReloadEnd;
        } else {
            maxReload = ammoStats.maxReload;
        }

        const spaceLeft = ammoStats.maxClip - activeWeaponAmmo;
        if (spaceLeft <= 0) return;

        let amountToReload = math.min(maxReload, spaceLeft);

        if (amountToReload <= 0) return;

        const isInfinite = this.isInfinite(weaponDef);
        // isValid check because some ammo types are not "valid" as in "they are in the player backpack"
        // eg potato and bugle ammo
        if (!isInfinite && this.player.invManager.isValid(weaponDef.ammo)) {
            amountToReload = this.player.invManager.take(weaponDef.ammo, amountToReload);
            if (amountToReload <= 0) return;
        }

        if (weaponDef.ammo === "nightmare_ammo") {
            this.player.damage(
                {amount: weaponDef.specialRuleNumber ?? amountToReload, 
                damageType: GameConfig.DamageType.Nightmare, 
                dir: this.player.pos
            })
        }

        weapon.ammo += amountToReload;
        this.reloadedCounter += amountToReload;

        // reload again if we still have ammo in the inventory but didnt fill the weapon
        // for single reload shotguns
        if (
            weapon.ammo < ammoStats.maxClip &&
            (isInfinite || this.player.invManager.has(weaponDef.ammo as InventoryItem))
        ) {
            this.player.reloadAgain = true;
        }

        if (weapon.ammo == ammoStats.maxClip) {
            this.startedReloading = false
            this.reloadedCounter = 0
            this.player.startedReloading = false;
            this.player.setDirty();
        } else {this.player.startedReloading = true
            this.player.setDirty();}

        this.player.weapsDirty = true;
        this.bursts.length = 0;
    }

    private _dropGun(weapIdx: number): void {
        const weap = this.weapons[weapIdx];
        if (!weap || !weap.type) return;
        const weaponDef = GameObjectDefs[weap.type] as GunDef;
        if (!weaponDef) return;
        if (weaponDef.noDrop) return;
        const weaponAmmoType = weaponDef.ammo;
        const weaponAmmoCount = weap.ammo;

        let item = weap.type;

        let amountToDrop = 0;
        if (!this.isInfinite(weaponDef)) {
            const res = this.player.invManager.give(
                weaponAmmoType as InventoryItem,
                weaponAmmoCount,
            );
            amountToDrop = res.remaining;
        }

        if (weaponDef.isDual) {
            item = item.replace("_dual", "");
            this.player.dropLoot(item, 0, true);
        }
        this.player.dropLoot(item, amountToDrop, true);
        this.player.weapsDirty = true;
    }

    dropGun(weapIdx: number): void {
        const def = GameObjectDefs[this.weapons[weapIdx].type] as GunDef | undefined;
        if (def?.noDrop) return;

        this._dropGun(weapIdx);
        this.setWeapon(weapIdx, "", 0);
    }

    replaceGun(idx: number, type: string): void {
        const oldDef = GameObjectDefs[this.weapons[idx].type] as GunDef | undefined;
        let ammo = 0;

        if (oldDef) {
            ammo = oldDef.dualWieldType === type ? this.weapons[idx].ammo : 0;
            if (oldDef.dualWieldType !== type) {
                this._dropGun(idx);
            }
        }

        this.setWeapon(idx, type, ammo);
    }

    dropMelee(): void {
        const slot = WeaponSlot.Melee;
        if (this.weapons[slot].type != "fists") {
            this.player.dropLoot(this.weapons[slot].type);
            this.setWeapon(slot, "fists", 0);
            if (slot === this.curWeapIdx) this.player.setDirty();
        }
    }

    /**
     * Checks if player can drop flare gun, if holding one.
     * @param weapIdx The slot index.
     */
    canDropFlare(weapIdx: number): boolean {
        const def = GameObjectDefs[this.weapons[weapIdx].type] as GunDef;
        if (!def) return false;

        if (this.player.role !== "leader") return true;

        return def.ammo !== "flare" || this.player.hasFiredFlare;
    }

    /**
     * Used when firepower perk is removed
     */
    clampGunsAmmo() {
        for (let i = 0; i < this.weapons.length; i++) {
            const weap = this.weapons[i];
            const def = GameObjectDefs[weap.type];
            if (def?.type !== "gun") continue;

            const ammo = this.getAmmoStats(def);
            const ammoType = def.ammo;
            const diff = weap.ammo - ammo.maxClip;
            if (diff <= 0) continue;

            weap.ammo -= diff;
            this.player.weapsDirty = true;
            if (this.player.invManager.isValid(ammoType)) {
                this.player.invManager.giveAndDrop(ammoType, diff);
            }
        }
    }

    isBulletSaturated(ammo: string): boolean {
        if (this.player.lastBreathActive) {
            return true;
        }
        if (this.player.combatStimsActive) {
            return true;
        }

        // avoid other checks if player has no perks
        if (!this.player.perks.length) return false;

        const perks = ["bonus_assault", "treat_super", "thaumiel_rounds", "bonus_assault_plus"];
        if (perks.some((p) => this.player.hasPerk(p))) {
            return true;
        }

        if (this.player.hasPerk("patch_notes")) {
            const currentDay = new Date().getDay();
            if (currentDay == 3)
            {
                return true;
            }
        }

        if (PerkProperties.ammoBonuses[ammo]) {
            for (const perk of this.player.perks) {
                if (PerkProperties.ammoBonuses[ammo].includes(perk.type)) {
                    return true;
                }
            }
        }

        return false;
    }

    fireWeapon(offHand: boolean, forceFire?: boolean) {
        const itemDef = GameObjectDefs[this.activeWeapon] as GunDef;

        const weapon = this.weapons[this.curWeapIdx];
        this.scheduledReload = weapon.ammo <= 1;

        if (weapon.ammo <= 0) return;
        this.startedReloading = false
        this.reloadedCounter = 0
        this.player.startedReloading = false;
        this.player.setDirty();

        const firstShotAccuracy = weapon.recoilTime <= 0;

        const currentAmmo = weapon.ammo;

        const { fireDelay } = this.getActiveGunFireConfig(itemDef);
        weapon.cooldown = fireDelay;
        weapon.recoilTime = itemDef.recoilTime;
        weapon.hasAltFire = !!itemDef.hasAltFire;

        let fireDelayMult = 1;

        const hasBloom = itemDef.hasSpreadBloom;
        const maxSpreadBloom = itemDef.maxSpreadBloom ?? 1;
        const spreadBloomPer = itemDef.spreadBloomPer ?? 0.1;

        if (hasBloom && (spreadBloomPer > 0 && this.spreadBloom < maxSpreadBloom)) {
            this.spreadBloom += spreadBloomPer
        }

        if (this.player.hasPerk("bonus_assault_plus")) {
            fireDelayMult *= PerkProperties.bonus_assault_plus.firerateMult
            weapon.cooldown *= fireDelayMult
        }

        if (itemDef.ammo == "762mm" && this.player.hasPerk("bonus_762")) {
            fireDelayMult *= PerkProperties.bonus_762.firerateMult
            weapon.cooldown *= fireDelayMult
        }

        if (itemDef.ammo == "556mm" && this.player.hasPerk("bonus_556")) {
            fireDelayMult *= PerkProperties.bonus_556.firerateMult
            weapon.cooldown *= fireDelayMult
        }

        if (itemDef.ammo == "45acp" && this.player.hasPerk("bonus_45")) {
            fireDelayMult *= PerkProperties.bonus_45.firerateMult
            weapon.cooldown *= fireDelayMult
        }

        if (this.player.hasPerk("ammunity")) {
            if (this.player.hasPerk("bonus_556")) {
                fireDelayMult *= PerkProperties.bonus_556.firerateMult
                weapon.cooldown *= fireDelayMult
            }

            if (this.player.hasPerk("bonus_45")) {
                fireDelayMult *= PerkProperties.bonus_45.firerateMult
                weapon.cooldown *= fireDelayMult
            }
        }

        if (this.player.hasteType == GameConfig.HasteType.Stimulants) {
            fireDelayMult *= 0.85
            weapon.cooldown *= fireDelayMult
        }

        if (this.player.hasPerk("patch_notes")) {
            const currentDay = new Date().getDay();
                if (currentDay == 6)
                    {
                        fireDelayMult *= PerkProperties.patch_notes.firerateMult
                        weapon.cooldown *= fireDelayMult
                    }
        }

        // Check firing location
        if (itemDef.outsideOnly && this.player.indoors && !forceFire) {
            const msg = new net.PickupMsg();
            msg.type = net.PickupMsgType.GunCannotFire;
            this.player.msgsToSend.push({ type: net.MsgType.Pickup, msg });
            return;
        }

        if (this.activeWeapon.startsWith("flare_gun_p2a1") && !this.player.game.map.factionMode && !forceFire) {
            const msg = new net.PickupMsg();
            msg.type = net.PickupMsgType.GunCannotFire;
            this.player.msgsToSend.push({ type: net.MsgType.Pickup, msg });
            return;
        }

        // Check correct role for firing
        if (itemDef.roleRequired! && this.player.role !== itemDef.roleRequired && !forceFire) {
            const msg = new net.PickupMsg();
            msg.type = net.PickupMsgType.GunCannotFireRole;
            this.player.msgsToSend.push({ type: net.MsgType.Pickup, msg });
            return;
        }

        // P2A1 exclusive, gun cannot be fired once it has been fired by other player in the team
        if (itemDef.specialRule === "oneTimeGlobalUse" && this.player.team!.isLastManApplied == true && !forceFire) {
            const msg = new net.PickupMsg();
            msg.type = net.PickupMsgType.GunCannotFireOtherRole;
            this.player.msgsToSend.push({ type: net.MsgType.Pickup, msg });
            return;
        }

        const travel = v2.sub(this.player.pos, this.player.posOld);

        // Check if player is standing still for certain guns
        if ((v2.length(travel) > 0.01 && itemDef.standstillOnly && this.player.scale <= 1.2)) {
            const msg = new net.PickupMsg();
            msg.type = net.PickupMsgType.GunCannotFireStandstill;
            this.player.msgsToSend.push({ type: net.MsgType.Pickup, msg });
            return;
        }


        const direction = this.player.dir;
        const toMouseLen = this.player.toMouseLen;

        this.player.shotSlowdownTimer = this.getActiveGunFireConfig(itemDef).fireDelay;

        this.player.cancelAction();

        // Special Rules v (on fire)
        if (itemDef.specialRule === "expendAllAmmo") {
            weapon.ammo = 0;}
        else if (itemDef.clipInfinite) {
            weapon.ammo = 1;
        } else weapon.ammo--


        // Special Rules ^

        this.player.weapsDirty = true;

        const collisionLayer = util.toGroundLayer(this.player.layer);
        const bulletLayer = this.player.aimLayer;

        const playerScale = this.player.scale;
        const gunOff =
            (itemDef.isDual
                ? itemDef.dualOffset! * (offHand ? 1.0 : -1.0)
                : itemDef.barrelOffset) * playerScale;
        const gunPos = v2.add(this.player.pos, v2.mul(v2.perp(direction), gunOff));
        const gunLen = itemDef.barrelLength * playerScale;

        // Compute gun pos clipping if there is an obstacle in the way
        // @NOTE: Add an extra 1.5 to account for shotgun shots being
        //        offset to spawn infront of the gun
        let clipLen = gunLen + 1.5;
        let clipPt = v2.add(gunPos, v2.mul(direction, clipLen));
        let clipNrm = v2.mul(direction, -1.0);
        const aabb = collider.createAabbExtents(
            this.player.pos,
            v2.create(this.player.rad + gunLen + 1.5),
        );

        const nearbyObjs = this.player.game.grid.intersectCollider(aabb);

        for (let i = 0; i < nearbyObjs.length; i++) {
            const obj = nearbyObjs[i];
            if (obj.__type !== ObjectType.Obstacle) continue;

            if (
                obj.dead ||
                !obj.collidable ||
                !util.sameLayer(obj.layer, bulletLayer) ||
                obj.height < GameConfig.bullet.height
            ) {
                continue;
            }
            // @NOTE: The player can sometimes be inside a collider.
            // This can happen when the bulletLayer is different from
            // the player's layer, ie when the player is firing down a
            // stairwell. In this case we'll just ignore that particular
            // collider.
            // Create fake circle for detecting collision between guns and map objects.
            if (
                !util.sameLayer(collisionLayer, bulletLayer) &&
                collider.intersectCircle(obj.collider, gunPos, GameConfig.player.radius)
            ) {
                continue;
            }

            const res = collider.intersectSegment(obj.collider, gunPos, clipPt);
            if (res) {
                const colPos = v2.add(res.point, v2.mul(res.normal, 0.01));
                const newLen = v2.length(v2.sub(colPos, gunPos));
                if (newLen < clipLen) {
                    clipLen = newLen;
                    clipPt = colPos;
                    clipNrm = res.normal;
                }
            }
        }

        //
        // Perks
        //
        const hasExplosive = this.player.hasPerk("explosive");
        const hasSplinter = this.player.hasPerk("splinter");
        const hasApRounds = this.player.hasPerk("ap_rounds");
        const hasHighVelocity = this.player.hasPerk("high_velocity");
        const hasArbalest = this.player.hasPerk("arbalest");
        const hasThaumielRounds = this.player.hasPerk("thaumiel_rounds");
        const hasBonusAssault = this.player.hasPerk("bonus_assault");
        const hasPatchNotes = this.player.hasPerk("patch_notes");
        const hasCombatStims = this.player.combatStimsActive;
        const shouldApplyChambered =
            this.player.hasPerk("chambered") &&
            itemDef.ammo !== "12gauge" &&
            (weapon.ammo === 0 || // ammo count already decremented
                weapon.ammo === this.getAmmoStats(itemDef).maxClip - 1);

        let damageMult = 1;
        if (hasSplinter) {
            damageMult *= PerkProperties.splinter.mainDamageMult;
        }

        const saturated = this.isBulletSaturated(itemDef.ammo);

        if (saturated && hasThaumielRounds) {
            damageMult *= PerkProperties.thaumiel_rounds.ammoBonusDamageMult
        }

        if (hasBonusAssault) {
            damageMult *= PerkProperties.bonus_assault.ammoBonusDamageMult
        }

        if (this.player.combatStimsActive) {
            damageMult *= PerkProperties.combat_stims.bonusDamageMult;
        }

        if (saturated && !hasBonusAssault) {
            damageMult *= PerkProperties.ammoBonusDamageMult;
        }

        if (shouldApplyChambered) {
            damageMult *= 1.25;
        }

        if (hasPatchNotes) {
            const currentDay = new Date().getDay();
            if (currentDay == 3)
            {
                damageMult *= PerkProperties.patch_notes.ammoBonusDamageMult;
            }
        }

        //
        // Movement spread
        //
        let spread = itemDef.shotSpread ?? 0;

        if (itemDef.specialRule === "expendAllAmmo") {
            spread = itemDef.shotSpread * (1 + (currentAmmo - 1) * 0.25)
        }

        if (v2.length(travel) > 0.01) {
            spread += itemDef.moveSpread ?? 0;
        }

        // Recoil currently just cancels spread if you shoot slow enough.
        if ((this.player.recoilTicker >= itemDef.recoilTime) && (this.player.hasPerk("splinter") && itemDef.specialRule == "noFsaWithSplinter")) {
            spread = 0.0;
        }
        this.player.recoilTicker = 0.0;

        let bulletType = itemDef.bulletType;
        let altBulletType = itemDef.altBulletType ?? itemDef.bulletType

        let speedMult = 1;
        let distanceMult = 1;

        const glovesDef = this.getGlovesDef();
        if (glovesDef?.spreadMult !== undefined) {
            spread *= glovesDef.spreadMult;
        }
        
        if (itemDef.ammo == "9mm" && this.player.hasPerk("bonus_9mm")) {
            spread *= PerkProperties.bonus_9mm.spreadMul;
            speedMult = PerkProperties.bonus_9mm.speedMult;
            distanceMult = PerkProperties.bonus_9mm.distanceMult;
        }

        if (itemDef.ammo == "762mm" && this.player.hasPerk("bonus_762")) {
            spread *= PerkProperties.bonus_762.spreadMul;
            speedMult = PerkProperties.bonus_762.speedMult;
            distanceMult = PerkProperties.bonus_762.distanceMult;
        }

        if (itemDef.ammo == "556mm" && this.player.hasPerk("bonus_556")) {
            spread *= PerkProperties.bonus_556.spreadMul;
            distanceMult = PerkProperties.bonus_556.distanceMult;
        }

        if (itemDef.ammo == "45acp" && this.player.hasPerk("bonus_45")) {
            speedMult = PerkProperties.bonus_45.speedMul;
            distanceMult = PerkProperties.bonus_45.distanceMult;
        }

        if (itemDef.ammo == "12gauge" && this.player.hasPerk("bonus_12g")) {
            spread *= PerkProperties.bonus_12g.spreadMul;
            distanceMult = PerkProperties.bonus_12g.distanceMult;
        }

        if (this.player.hasPerk("ammunity")) {
            if (this.player.hasPerk("bonus_9mm")) {
                speedMult *= PerkProperties.bonus_9mm.speedMult;
                distanceMult *= PerkProperties.bonus_9mm.distanceMult;
            }

            if (this.player.hasPerk("bonus_762")) {
                spread *= PerkProperties.bonus_762.spreadMul;
                speedMult *= PerkProperties.bonus_762.speedMult;
                distanceMult *= PerkProperties.bonus_762.distanceMult;
            }

            if (this.player.hasPerk("bonus_556")) {
                distanceMult *= PerkProperties.bonus_556.distanceMult;
            }

            if (this.player.hasPerk("bonus_45")) {
                speedMult *= PerkProperties.bonus_45.speedMul;
            }

            if (this.player.hasPerk("bonus_12g")) {
                spread *= PerkProperties.bonus_12g.spreadMul;
            }
        }

        if (this.player.hasPerk("bonus_assault_plus")) {
            spread *= PerkProperties.bonus_assault_plus.spreadMul;
            speedMult *= PerkProperties.bonus_assault_plus.speedMul;
            distanceMult *= PerkProperties.bonus_assault_plus.distanceMult;
        }

        if (this.altFireActive){
            spread *= itemDef.altSpreadMult?? 1;
        }

        if (this.spreadBloom > 0) {
            spread += this.spreadBloom
        }

        if (this.player.hasPerk("bonus_assault")) {
            speedMult *= PerkProperties.bonus_assault.speedMult;
        }
        if (this.player.hasPerk("high_velocity")) {
            speedMult *= PerkProperties.high_velocity.speedMult;
            distanceMult *= PerkProperties.high_velocity.distanceMult;
        }
        if (this.player.hasPerk("thaumiel_rounds")) {
            speedMult *= PerkProperties.thaumiel_rounds.speedMult;
            distanceMult *= PerkProperties.thaumiel_rounds.distanceMult;
        }

        if (this.player.hasPerk("patch_notes")) {
            const currentDay = new Date().getDay();
            if (currentDay == 2)
            {
                distanceMult *= PerkProperties.patch_notes.distanceMult;
            } else if (currentDay == 4) {
                spread *= PerkProperties.patch_notes.spreadMul;
            }
        }

        // Special Rules v (Spread and Speed)
        if (itemDef.specialRule! === "chargeupPower") {

            const minCharge = itemDef.revTime!;
            const maxCharge = itemDef.specialRuleNumber!

            const charge = Math.min(
                Math.max((this.revTicker - minCharge) / (maxCharge - minCharge), 0),
                1
            );

            const power = charge * charge

            spread *= 1 - power * 0.85
            speedMult *= 1 + power * 0.8
            distanceMult *= 1 + power * 1.5
        }
        const isSteamingHot = itemDef.specialRule === "chargeupPower" && (this.revTicker > itemDef.specialRuleNumber!)

        const bulletCount = this.altFireActive && itemDef.altBulletCount ? itemDef.altBulletCount : itemDef.bulletCount;
        const jitter = this.altFireActive && itemDef.altJitter ? itemDef.altJitter : itemDef.jitter ?? 0.25;

        const finalJitter = itemDef.specialRule === "expendAllAmmo" 
            ? jitter + Math.pow(currentAmmo, 1.35) * 0.015 
            : jitter;

        let extraPelletCount = 0;

        if (itemDef.ammo === "12gauge" && this.player.hasPerk("bonus_12g")) {
            extraPelletCount = Math.ceil(bulletCount * PerkProperties.bonus_12g.pelletsMult)
        }

        if (this.player.hasPerk("ammunity") && this.player.hasPerk("bonus_12g")) {
            extraPelletCount = Math.ceil(bulletCount * PerkProperties.bonus_12g.pelletsMult)
        }

        const expendAllAmmo = itemDef.specialRule === "expendAllAmmo";
        
        const finalBulletCount = expendAllAmmo ? currentAmmo : bulletCount + extraPelletCount;

        
        for (let i = 0; i < finalBulletCount; i++) {
            const deviation = firstShotAccuracy
                ? 0
                : util.random(-0.5, 0.5) * (spread || 0);
            const shotDir = v2.rotate(direction, math.deg2rad(deviation));

            // Compute shot start position
            let bltStart = v2.add(gunPos, v2.mul(direction, gunLen));
            if (i > 0) {
                // Add shotgun jitter
                const offset = v2.mul(
                    v2.create(util.random(-finalJitter, finalJitter), util.random(-finalJitter, finalJitter)),
                    1.11,
                );
                bltStart = v2.add(bltStart, offset);
            }

            let toBlt = v2.sub(bltStart, gunPos);
            let toBltLen = v2.length(toBlt);
            toBlt = toBltLen > 0.00001 ? v2.div(toBlt, toBltLen) : v2.create(1.0, 0.0);
            // Clip with nearly obstacle plane
            // @TODO: This doesn't handle interior corners properly;
            //        bullets may still escape if one spawns closer
            //        to a different clipping plane than the gun end.
            const dn = v2.dot(toBlt, clipNrm);
            if (dn < -0.00001) {
                const t = v2.dot(v2.sub(clipPt, gunPos), clipNrm) / dn;
                if (t < toBltLen) {
                    toBltLen = t - 0.1;
                }
            }

            const shotPos = v2.add(gunPos, v2.mul(toBlt, toBltLen));
            let distance = Number.MAX_VALUE;
            if (itemDef.toMouseHit) {
                distance = math.max(toMouseLen - gunLen, 0.0);
            }

            const shootAltCriteria = 
                (itemDef.hasAltFire && this.altFireActive && itemDef.sound.shootAlt && itemDef.ammo !== "bugle_ammo")
                || (itemDef.sound.shouldChamberedShootAlt && itemDef.sound.shootAlt && shouldApplyChambered)
                || (itemDef.specialRule === "expendAllAmmo" && itemDef.sound.shootAlt && currentAmmo >= itemDef.maxClip / 2)
                || (itemDef.specialRule === "chargeupPower" && this.revTicker > itemDef.specialRuleNumber!);

            const params: BulletParams = {
                playerId: this.player.__id,
                bulletType: this.altFireActive && altBulletType ? altBulletType : bulletType,
                gameSourceType: this.activeWeapon,
                damageType: GameConfig.DamageType.Player,
                pos: shotPos,
                dir: shotDir,
                layer: bulletLayer,
                distance,
                clipDistance: itemDef.toMouseHit,
                damageMult,
                speedMult,
                distanceMult,
                shotFx: i === 0,
                shotAlt: shootAltCriteria ? true : false,
                shotOffhand: offHand,
                trailSaturated: shouldApplyChambered || saturated,
                trailSmall: false,
                trailThick: shouldApplyChambered,
                reflectCount: 0,
                splinter: hasSplinter,
                apRounds: hasApRounds,
                thaumielRounds: hasThaumielRounds,
                highVelocity: hasHighVelocity,
                combatStims: hasCombatStims,
                steamingHot: isSteamingHot,
                lastShot: weapon.ammo <= 0,
                reflectObjId: this.player.obstacleOutfit?.__id,
                onHitFx: hasExplosive ? "explosion_rounds" : hasThaumielRounds ? "explosion_rounds_thaumiel" : undefined,
            };

            this.player.game.bulletBarn.fireBullet(params);

            // Shoot a projectile if defined
            let projectile: Projectile | undefined;
            if ((itemDef.projType && (itemDef.noSplinter == true || !itemDef.splinterProjType)) || 
            (itemDef.projType && (!itemDef.noSplinter) && !this.player.hasPerk("splinter"))) {
                const projDef = GameObjectDefs[itemDef.projType];
                assert(
                    projDef.type === "throwable",
                    `Invalid projectile type: ${itemDef.projType}`,
                );

                let finalThrowableSpeedMult = 1

                if (hasArbalest) {
                    finalThrowableSpeedMult *= PerkProperties.arbalest.velMult
                }

                const vel = v2.mul(shotDir, projDef.throwPhysics.speed * finalThrowableSpeedMult);
                projectile = this.player.game.projectileBarn.addProjectile(
                    this.player.__id,
                    itemDef.projType,
                    shotPos,
                    0.5,
                    bulletLayer,
                    vel,
                    projDef.fuseTime,
                    GameConfig.DamageType.Player,
                    shotDir,
                );
            } else if (itemDef.splinterProjType && (itemDef.noSplinter == false || undefined) && this.player.hasPerk("splinter")) {
                const projDef = GameObjectDefs[itemDef.splinterProjType];
                assert(
                    projDef.type === "throwable",
                    `Invalid projectile type: ${itemDef.splinterProjType}`,
                );

                let finalThrowableSpeedMult = 1

                if (hasArbalest) {
                    finalThrowableSpeedMult *= PerkProperties.arbalest.velMult
                }

                const vel = v2.mul(shotDir, projDef.throwPhysics.speed * finalThrowableSpeedMult);
                projectile = this.player.game.projectileBarn.addProjectile(
                    this.player.__id,
                    itemDef.splinterProjType,
                    shotPos,
                    0.5,
                    bulletLayer,
                    vel,
                    projDef.fuseTime,
                    GameConfig.DamageType.Player,
                    shotDir,
                );
            }

            // Shoots random projectiles
            if ((itemDef.projRngType && itemDef.noSplinter === true) || 
            (itemDef.projRngType && (!itemDef.noSplinter) && !this.player.hasPerk("splinter"))) {
                const projRngType = (itemDef.projRngType!).map(c => ({type: c.name, weight: c.weight}));
                const curProjRngType = util.weightedRandom(projRngType).type
                const projRngDef = GameObjectDefs[curProjRngType];

                assert(
                    projRngDef.type === "throwable",
                    `Invalid projectile type: ${curProjRngType}`,
                );

                let finalThrowableSpeedMult = 1

                if (hasArbalest) {
                    finalThrowableSpeedMult *= PerkProperties.arbalest.velMult
                }

                const vel = v2.mul(shotDir, projRngDef.throwPhysics.speed * finalThrowableSpeedMult);
                projectile = this.player.game.projectileBarn.addProjectile(
                    this.player.__id,
                    curProjRngType,
                    shotPos,
                    0.5,
                    bulletLayer,
                    vel,
                    projRngDef.fuseTime,
                    GameConfig.DamageType.Player,
                    shotDir,
                );
            } else if (itemDef.splinterProjRngType && (itemDef.noSplinter == false || undefined) && this.player.hasPerk("splinter")) {
                const projRngType = (itemDef.splinterProjRngType!).map(c => ({type: c.name, weight: c.weight}));
                const curProjRngType = util.weightedRandom(projRngType).type
                const projRngDef = GameObjectDefs[curProjRngType];

                assert(
                    projRngDef.type === "throwable",
                    `Invalid projectile type: ${curProjRngType}`,
                );

                let finalThrowableSpeedMult = 1

                if (hasArbalest) {
                    finalThrowableSpeedMult *= PerkProperties.arbalest.velMult
                }

                const vel = v2.mul(shotDir, projRngDef.throwPhysics.speed * finalThrowableSpeedMult);
                projectile = this.player.game.projectileBarn.addProjectile(
                    this.player.__id,
                    curProjRngType,
                    shotPos,
                    0.5,
                    bulletLayer,
                    vel,
                    projRngDef.fuseTime,
                    GameConfig.DamageType.Player,
                    shotDir,
                );
            }

            if (itemDef.ammo == "bugle_ammo" && this.player.hasPerk("megaphone")) {
                itemDef.altProjType = "bugle_wave"
            if (itemDef.altProjType && this.altFireActive == true) {
                const projDef = GameObjectDefs[itemDef.altProjType];
                assert(
                    projDef.type === "throwable",
                    `Invalid projectile type: ${itemDef.projType}`,
                );

                const vel = v2.mul(shotDir, projDef.throwPhysics.speed * (hasArbalest ? PerkProperties.arbalest.velMult : 1));
                projectile = this.player.game.projectileBarn.addProjectile(
                    this.player.__id,
                    itemDef.altProjType,
                    shotPos,
                    0.5,
                    bulletLayer,
                    vel,
                    projDef.fuseTime,
                    GameConfig.DamageType.Player,
                    shotDir,
                );
            }
        }

            // Splinter creates additional bullets that deviate on either side of
            // the main bullet
            const splinterSpread = math.max(spread, 1.0);

            /*if (itemDef.ammo === "12gauge" && this.player.hasPerk("bonus_12g")) {

                let pelletCount = Math.ceil(itemDef.bulletCount * PerkProperties.bonus_12g.pelletsMult)

                for (let j = 0; j < pelletCount; j++) {
                    const sParams = { ...params };

                    const deviation =
                        util.random(0.2, 0.25) *
                        splinterSpread *
                        (j % pelletCount === 0 ? -2.0 : 2.0);
                    sParams.dir = v2.rotate(sParams.dir, math.deg2rad(deviation));
                    sParams.lastShot = false;
                    sParams.shotFx = false;
                    sParams.trailSmall = true;

                    this.player.game.bulletBarn.fireBullet(sParams);
                    //
                    if (projectile) {
                        this.player.game.projectileBarn.addProjectile(
                            this.player.__id,
                            projectile.type,
                            shotPos,
                            0.5,
                            bulletLayer,
                            v2.rotate(projectile.vel, math.deg2rad(deviation)),
                            projectile.fuseTime,
                            GameConfig.DamageType.Player,
                            sParams.dir,
                        );
                    }
                }
            }*/

            if (hasSplinter && !itemDef.noSplinter) {
                for (let j = 0; j < 2; j++) {
                    const sParams = { ...params };

                    const deviation =
                        util.random(0.2, 0.25) *
                        splinterSpread *
                        (j % 2 === 0 ? -1.0 : 1.0);
                    sParams.dir = v2.rotate(sParams.dir, math.deg2rad(deviation));
                    sParams.lastShot = false;
                    sParams.shotFx = false;
                    sParams.trailSmall = true;
                    sParams.damageMult *= PerkProperties.splinter.splitsDamageMult;

                    this.player.game.bulletBarn.fireBullet(sParams);
                    //
                    if (projectile) {
                        this.player.game.projectileBarn.addProjectile(
                            this.player.__id,
                            projectile.type,
                            shotPos,
                            0.5,
                            bulletLayer,
                            v2.rotate(projectile.vel, math.deg2rad(deviation)),
                            projectile.fuseTime,
                            GameConfig.DamageType.Player,
                            sParams.dir,
                        );
                    }
                }
            } else if (hasThaumielRounds && !itemDef.noSplinter) {
                for (let j = 0; j < 2; j++) {
                    const sParams = { ...params };

                    const deviation =
                        util.random(0.2, 0.25) *
                        splinterSpread *
                        (j % 2 === 0 ? -0.25 : 0.25);
                    sParams.dir = v2.rotate(sParams.dir, math.deg2rad(deviation));
                    sParams.lastShot = false;
                    sParams.shotFx = false;
                    sParams.trailSmall = false;
                    sParams.damageMult *= PerkProperties.thaumiel_rounds.splitsDamageMult;

                    this.player.game.bulletBarn.fireBullet(sParams);
                    //
                    if (projectile) {
                        this.player.game.projectileBarn.addProjectile(
                            this.player.__id,
                            projectile.type,
                            shotPos,
                            0.5,
                            bulletLayer,
                            v2.rotate(projectile.vel, math.deg2rad(deviation)),
                            projectile.fuseTime,
                            GameConfig.DamageType.Player,
                            sParams.dir,
                        );
                    }
                } 
            }
            // Gun disappearing on fire

            const hasP2A1 = this.weapons.findIndex((weap) => { return weap.type.startsWith("flare_gun_p2a1");})
            if (hasP2A1 !== -1 && this.activeWeapon.startsWith("flare_gun_p2a1")) {
                this.setWeapon(hasP2A1, "", 0);
            }
        }

        if (this.activeWeapon == "bugle" && this.player.hasPerk("inspiration")) {
            this.player.playBugle();
        }

        if (bulletType.startsWith("bullet_flare") && this.player.role === "leader") {
            this.player.hasFiredFlare = true;
        }

        if (bulletType === "bullet_flare_p2a1" && this.player.team!.isLastManApplied == false
            && this.player.role === "resistance_member" &&
            !this.player.game.playerBarn.players.every(
                (p) => p.teamId === this.player.teamId && p.role.startsWith("last_man")
            )
        ) {
            this.player.team!.isLastManApplied = true
            this.player.promoteToRole("last_man_selector")
        }

        if (
            this.player.game.map.factionMode &&
            !this.player.game.playerBarn.players.every(
                (p) =>
                    p.teamId === this.player.teamId ||
                    p.dead ||
                    p.disconnected ||
                    v2.distance(p.pos, this.player.pos) > p.zoom,
            )
        ) {
            this.player.timeUntilHidden = 1;
        }
    }

    getMeleeCollider() {
        const meleeDef = GameObjectDefs[this.player.activeWeapon] as MeleeDef;
        const rot = Math.atan2(this.player.dir.y, this.player.dir.x);

        const pos = v2.add(
            meleeDef.attack.offset,
            v2.mul(v2.create(1, 0), this.player.scale - 1),
        );
        const rotated = v2.add(this.player.pos, v2.rotate(pos, rot));
        const rad = meleeDef.attack.rad;
        return collider.createCircle(rotated, rad);
    }

    meleeDamage(): void {
        const meleeDef = GameObjectDefs[this.activeWeapon] as MeleeDef;
        
        const glovesDef = this.getGlovesDef();
        const effectiveDamage =
            this.activeWeapon === "fists" && glovesDef?.fistDmg !== undefined
                ? glovesDef.fistDmg
                : meleeDef.damage;

        const coll = this.getMeleeCollider();
        const lineEnd = coll.rad + v2.length(v2.sub(this.player.pos, coll.pos));

        const hasPauldronBoost = this.player.hasPerk("pauldrons");
        let damageMult = 1;

        const hasSavagery = this.player.hasPerk("savagery");
        let obstacleDamageMult = 1;

        if (hasPauldronBoost){
            damageMult *= PerkProperties.pauldrons.meleeBonusDamageMult;
        }

        if (hasSavagery){
            obstacleDamageMult *= PerkProperties.savagery.obstacleDamageMult;
        }

        const hits: Array<{
            obj: GameObject;
            prio: number;
            pos: Vec2;
            pen: number;
            dir: Vec2;
        }> = [];

        const objs = this.player.game.grid.intersectCollider(coll);

        const obstacles = objs.filter((obj) => obj.__type === ObjectType.Obstacle);

        for (const obj of objs) {
            if (obj.__type === ObjectType.Obstacle) {
                const obstacle = obj;
                if (
                    !obstacle.dead &&
                    !obstacle.isSkin &&
                    obstacle.height >= GameConfig.player.meleeHeight &&
                    util.sameLayer(obstacle.layer, this.player.layer & 1)
                ) {
                    let collision = collider.intersectCircle(
                        obstacle.collider,
                        coll.pos,
                        coll.rad,
                    );

                    if (meleeDef.cleave) {
                        const normalized = v2.normalizeSafe(
                            v2.sub(obstacle.pos, this.player.pos),
                            v2.create(1, 0),
                        );
                        const wallCheck = collisionHelpers.intersectSegment(
                            obstacles,
                            this.player.pos,
                            normalized,
                            lineEnd,
                            obstacle.height,
                            this.player.layer,
                            false,
                        );
                        if (wallCheck && wallCheck.id !== obstacle.__id) {
                            collision = null;
                        }
                    }
                    if (collision) {
                        const pos = v2.add(
                            coll.pos,
                            v2.mul(v2.neg(collision.dir), coll.rad - collision.pen),
                        );
                        hits.push({
                            obj: obstacle,
                            pen: collision.pen,
                            prio: 1,
                            pos,
                            dir: collision.dir,
                        });
                    }
                }
            }
        } 
        
        for (const obj of objs) {  
            if (obj.__type === ObjectType.Player) {
                const player = obj;
                if (
                    player.__id !== this.player.__id &&
                    !player.dead &&
                    util.sameLayer(player.layer, this.player.layer)
                ) {
                    const normalized = v2.normalizeSafe(
                        v2.sub(player.pos, this.player.pos),
                        v2.create(1, 0),
                    );
                    const collision = coldet.intersectCircleCircle(
                        coll.pos,
                        coll.rad,
                        player.pos,
                        player.rad,
                    );
                    if (
                        collision &&
                        math.eqAbs(
                            lineEnd,
                            collisionHelpers.intersectSegmentDist(
                                obstacles,
                                this.player.pos,
                                normalized,
                                lineEnd,
                                GameConfig.player.meleeHeight,
                                this.player.layer,
                                false,
                            ),
                        )
                    ) {
                        hits.push({
                            obj: player,
                            pen: collision.pen,
                            prio: player.teamId === this.player.teamId ? 2 : 0,
                            pos: v2.copy(player.pos),
                            dir: collision.dir,
                        });
                    }
                }
            }
        }

        hits.sort((a, b) => {
            return a.prio === b.prio ? b.pen - a.pen : a.prio - b.prio;
        });

        let maxHits = hits.length;
        if (!meleeDef.cleave) maxHits = math.min(maxHits, 1);

        for (let i = 0; i < maxHits; i++) {
            const hit = hits[i];
            const obj = hit.obj;

            if (obj.__type === ObjectType.Obstacle) {
                obj.damage({
                    amount: effectiveDamage * meleeDef.obstacleDamage * damageMult * obstacleDamageMult,
                    gameSourceType: this.activeWeapon,
                    damageType: GameConfig.DamageType.Player,
                    source: this.player,
                    dir: v2.neg(hit.dir),
                    weaponSourceType: this.activeWeapon,
                });
                if (obj.interactable) obj.interact(this.player);
            } else if (obj.__type === ObjectType.Player) {
                obj.damage({
                    amount: effectiveDamage * damageMult,
                    gameSourceType: this.activeWeapon,
                    damageType: GameConfig.DamageType.Player,
                    source: this.player,
                    dir: hit.dir,
                });

                if (this.player.hasPerk("blackened_heart")) {
                    this.player.health+= 5
                    this.player.healEffectTicker = 0.5
                    this.player.healthDirty = true
                }

                if (this.activeWeapon == "warhammer_potato") {
                    /*obj.game.projectileBarn.addProjectile(
                        this.player.__id,
                        "potato",
                        obj.pos,
                        0.5,
                        obj.layer,
                        obj.moveVel,
                        0,
                        GameConfig.DamageType.Player,
                        )*/
                    obj.decrementViewDistance();
                    obj.freeze("potato", obj.frozenOri, 5)
                }
            }
        }
    }

    cookThrowable(): void {
        if (
            this.player.animType === GameConfig.Anim.Cook ||
            this.player.animType === GameConfig.Anim.Throw
        ) {
            return;
        }
        this.player.cancelAction();
        const itemDef = GameObjectDefs[this.activeWeapon];
        assert(
            itemDef.type === "throwable",
            `Invalid projectile type: ${this.activeWeapon}`,
        );

        this.cookingThrowable = true;
        this.cookTicker = 0;

        this.player.playAnim(
            GameConfig.Anim.Cook,
            itemDef.cookable ? itemDef.fuseTime : Infinity,
        );
    }

    throwThrowable(noSpeed?: boolean): void {
        if (!this.cookingThrowable) return;
        this.cookingThrowable = false;

        if (this.cookTicker < GameConfig.player.cookTime) {
            return;
        }

        const oldThrowableType = this.weapons[GameConfig.WeaponSlot.Throwable].type;
        const amount = this.player.invManager.get(oldThrowableType as InventoryItem);
        if (amount <= 0) return;

        // need to store this incase throwableType gets replaced with its "heavy" variant like snowball => snowball_heavy
        // used to manage inventory since snowball_heavy isnt stored in inventory, when it's thrown you decrement "snowball" from inv

        let throwableType = this.weapons[GameConfig.WeaponSlot.Throwable].type;
        let throwableDef = GameObjectDefs[throwableType];

        assert(throwableDef.type === "throwable");

        if (throwableDef.heavyType && throwableDef.changeTime) {
            if (this.cookTicker >= throwableDef.changeTime) {
                throwableType = throwableDef.heavyType;
                throwableDef = GameObjectDefs[throwableType] as ThrowableDef;
            }
        }
        assert(throwableDef.type === "throwable");

        // Perks
        const isAmped = this.player.hasPerk("amped_explosives");
        const hasArbalest = this.player.hasPerk("arbalest")

        let throwRangeMult = 1
        let throwSpeedMult = 1
        let flatStr = 0

        if (isAmped) {
            throwRangeMult *= PerkProperties.amped_explosives.throwableRangeMult
            throwSpeedMult *= PerkProperties.amped_explosives.throwableSpeedMult
        }

        if (hasArbalest) {
            throwSpeedMult *= PerkProperties.arbalest.velMult
            if (oldThrowableType !== "strobe") {
                flatStr += PerkProperties.arbalest.flatStr
            }
        }

        // 

        const maxDist = GameConfig.player.throwableMaxMouseDist * throwRangeMult;

        let multiplier: number;
        if (throwableDef.forceMaxThrowDistance || (hasArbalest && oldThrowableType !== "strobe")) {
            multiplier = 1;
        } else if (this.curWeapIdx != GameConfig.WeaponSlot.Throwable || noSpeed) {
            // if selected weapon slot is not throwable, that means player switched slots early and velocity needs to be 0
            multiplier = 0;
        } else {
            // default throw strength algorithm, just based on mouse distance from player
            multiplier =
                math.clamp(
                    this.player.toMouseLen,
                    0,
                    maxDist * 1.8, //GameConfig.player.throwableMaxMouseDist * 1.8,
                ) / maxDist; // 15
        }
        const glovesThrowDistMult = this.getGlovesDef()?.throwDist ?? 1;
        const throwStr = flatStr + (multiplier * throwableDef.throwPhysics.speed 
        * throwSpeedMult * glovesThrowDistMult);

        // position of throwing hand
        let pos = v2.add(
            this.player.pos,
            v2.rotate(
                v2.create(0.5, -1.0),
                Math.atan2(this.player.dir.y, this.player.dir.x),
            ),
        );
        let closestDist = Number.MAX_VALUE;
        let spawnPos = v2.copy(pos);
        const spawnHeight = 0.5;

        // clip it to obstacles, similar to bullets
        // so it doesn't spawn inside walls
        const objs = this.player.game.grid.intersectLineSegment(this.player.pos, pos);

        for (let i = 0; i < objs.length; i++) {
            const obj = objs[i];
            if (obj.__type !== ObjectType.Obstacle) continue;

            if (
                obj.dead ||
                !obj.collidable ||
                !util.sameLayer(obj.layer, this.player.layer) ||
                obj.height < spawnHeight
            ) {
                continue;
            }

            const res = collider.intersectSegment(obj.collider, this.player.pos, pos);
            if (res) {
                const colPos = v2.add(res.point, v2.mul(res.normal, 0.01));

                const dist = v2.length(v2.sub(colPos, pos));
                if (dist < closestDist) {
                    closestDist = dist;
                    spawnPos = colPos;
                }
            }
        }

        let dir = v2.copy(this.player.dir);
        // Aim toward a point some distance infront of the player
        if (throwableDef.aimDistance > 0.0) {
            const aimTarget = v2.add(
                this.player.pos,
                v2.mul(this.player.dir, throwableDef.aimDistance),
            );
            dir = v2.normalizeSafe(v2.sub(aimTarget, spawnPos), v2.create(1.0, 0.0));
        }

        // Incorporate some of the player motion into projectile velocity
        const vel = v2.add(
            v2.mul(this.player.moveVel, throwableDef.throwPhysics.playerVelMult),
            // player mouse position is irrelevant for max throwing distance
            v2.mul(dir, throwStr),
        );

        let projAmount = 1

        if (this.player.hasPerk("party_trick")) {
            projAmount += PerkProperties.party_trick.projAmountAdded
        }
        
        for (let i = 0; i < projAmount; i++) {

        const accDeviation = projAmount > 1 ? util.random(-8, 8) * (projAmount || 0) : 0

        const fuseTime = math.max(
            0.0,
            throwableDef.fuseTime - (throwableDef.cookable ? this.cookTicker : 0),
        );

        const projectile = this.player.game.projectileBarn.addProjectile(
            this.player.__id,
            throwableType,
            spawnPos,
            spawnHeight,
            this.player.layer,
            v2.rotate(vel, math.deg2rad(accDeviation)),
            fuseTime,
            GameConfig.DamageType.Player,
            dir,
            oldThrowableType,
        );
        

        if (oldThrowableType == "strobe" && throwableDef.strikeDelay) {
            const duration = 3;
            const airstrikeOffset = 5;
            let airstrikesLeft = 3;
            let strikeDelay = throwableDef.strikeDelay;

            // Randomize the direction to make strobes less predictable, was not in surviv
            let rotAngle = -Math.PI / 2;
            if (Math.random() < 0.5) {
                rotAngle *= -1;
            }

            if (this.player.hasPerk("broken_arrow")) {
                airstrikesLeft += PerkProperties.broken_arrow.bonusAirstrikes;
            }

            projectile.strobe = {
                timeToPing: strikeDelay,
                airstrikesTotal: airstrikesLeft,
                airstrikesLeft: airstrikesLeft,
                airstrikeTicker: 0,
                airstrikeDelay: duration / airstrikesLeft,
                airstrikeOffset: airstrikeOffset,
                rotAngle: rotAngle,
            };
        }

        const isNightmare = throwableDef.specialTag == "nightmare";

        const animationDuration = GameConfig.player.throwTime;
        this.player.playAnim(GameConfig.Anim.Throw, animationDuration);

        /**
         * Remove the throwable from the inventory
         * This will handle showing next throwables or switching weapons if theres none left
         */
        const isThrowableInfinite = this.isThrowableInfinite(throwableDef);

        if (isNightmare) {
            this.player.damage({
                amount: 15,
                damageType: GameConfig.DamageType.Nightmare,
                dir: pos,
            });
        }

        if (isThrowableInfinite) {
            return
        }
        }
        this.player.invManager.take(oldThrowableType as InventoryItem, 1);
    }
    /**
     * switch weapons slot throwable to the next one in the throwables array
     * only call this method after the inventory state has been updated accordingly, this function only changes the weaponManager.weapons' state
     */
    showNextThrowable(): void {
        const slot = WeaponSlot.Throwable;
        const startingIndex = throwableList.indexOf(this.weapons[slot].type) + 1;
        for (let i = startingIndex; i < startingIndex + throwableList.length; i++) {
            const arrayIndex = i % throwableList.length;
            const type = throwableList[arrayIndex];

            if (!throwableList.includes(type)) {
                continue;
            }

            if (this.player.invManager.has(type as InventoryItem)) {
                this.setWeapon(slot, type, 0);
                return;
            }
        }

        if (this.curWeapIdx === slot) {
            const newSlot = this.weapons[this.lastWeaponIdx].type
                ? this.lastWeaponIdx
                : WeaponSlot.Melee;
            this.setCurWeapIndex(newSlot);
        }
        this.setWeapon(slot, "", 0);
    }
}
