import type { InventoryItem } from "../../gameConfig";
import { type DeepPartial, util } from "../../utils/util";
import { TeamColor } from "../maps/factionDefs";

type BasicRoleWeapon = {
    type: string;
    ammo: number;
    /** guns only, fill inventory to the max of the respective ammo */
    fillInv?: boolean;
};
/**
 * a role weapon not only needs to be conditionally defined depending on what team the player with the role is,
 * but it also needs to be able to be randomly chosen to satisfy the requirements of certain roles like marksman
 */
type RoleWeapon = BasicRoleWeapon | ((teamcolor: TeamColor) => BasicRoleWeapon);

export function getTeamWeapon(
    colorToWeaponMap: Record<TeamColor, BasicRoleWeapon>,
    teamcolor: TeamColor,
): BasicRoleWeapon {
    return colorToWeaponMap[teamcolor];
}

export function getTeamHelmet(
    colorToHelmetMap: Record<TeamColor, string>,
    teamcolor: TeamColor,
) {
    return colorToHelmetMap[teamcolor];
}

export function getTeamGloves(
    colorToGlovesMap: Record<TeamColor, string>,
    teamcolor: TeamColor,
) {
    return colorToGlovesMap[teamcolor];
}

type DefaultItems = {
    weapons: [RoleWeapon, RoleWeapon, RoleWeapon, RoleWeapon];
    backpack: string;
    helmet: string | ((teamcolor: TeamColor) => string);
    chest: string;
    gloves: string | ((teamcolor: TeamColor) => string);
    boots: string;
    outfit: string | ((teamcolor: TeamColor) => string);
    noDropOutfit?: boolean;
    inventory: Partial<Record<InventoryItem, number>>;
};

export interface RoleDef {
    readonly type: "role";
    announce: boolean;
    killFeed?: {
        assign?: boolean;
        dead?: boolean;
        color?: string;
    };
    sound: {
        assign?: string;
        dead?: string;
        music?: string;
        musicStartupDelay?: number;
    };

    mapIcon?: {
        alive: string;
        dead?: string;
    };
    defaultItems?: DefaultItems;
    perks?: (string | (() => string))[];
    mapIndicator?: {
        sprite: string;
        tint: number;
        pulse: boolean;
        pulseTint: number;
    };
    visorImg?: {
        baseSprite: string;
        spriteScale: number;
    };
    guiImg?: string;
    color?: number;
}

export function createDefaultItems(e: DeepPartial<DefaultItems>): DefaultItems {
    const defaultItems: DefaultItems = {
        weapons: [
            { type: "", ammo: 0 },
            { type: "", ammo: 0 },
            { type: "", ammo: 0 },
            { type: "", ammo: 0 },
        ],
        backpack: "",
        helmet: "",
        chest: "",
        gloves: "",
        boots: "",
        outfit: "",
        // perks: [] as Array<{ type: string; droppable?: boolean }>,
        inventory: {
            "9mm": 0,
            "762mm": 0,
            "556mm": 0,
            "12gauge": 0,
            "50AE": 0,
            "308sub": 0,
            flare: 0,
            "45acp": 0,
            frag: 0,
            smoke: 0,
            strobe: 0,
            mirv: 0,
            snowball: 0,
            potato: 0,
            bandage: 0,
            healthkit: 0,
            soda: 0,
            painkiller: 0,
            "1xscope": 1,
            "2xscope": 0,
            "4xscope": 0,
            "8xscope": 0,
            "15xscope": 0,
        },
    };
    return util.mergeDeep(defaultItems, e || {});
}

export const RoleDefs: Record<string, RoleDef> = {
    leader: {
        type: "role",
        announce: true,
        killFeed: { assign: true, dead: true },
        sound: {
            assign: "leader_assigned_01",
            dead: "leader_dead_01",
        },
        mapIcon: {
            alive: "player-star.img",
            dead: "skull-leader.img",
        },
        perks: ["leadership", "sightseer"],
        defaultItems: createDefaultItems({
            weapons: [
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: { type: "m1014", ammo: 8, fillInv: true },
                            [TeamColor.Blue]: { type: "an94", ammo: 45, fillInv: true },
                        },
                        teamcolor,
                    ),
                { type: "flare_gun_webley", ammo: 1 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: { type: "machete_taiga", ammo: 0 },
                            [TeamColor.Blue]: { type: "kukri_trad", ammo: 0 },
                        },
                        teamcolor,
                    ),
                { type: "", ammo: 0 },
            ],
            backpack: "backpack03",
            helmet: "helmet04_leader",
            chest: "chest03",
            outfit: (teamcolor: TeamColor) =>
                ({
                    [TeamColor.Red]: "outfitRedLeader",
                    [TeamColor.Blue]: "outfitBlueLeader",
                })[teamcolor],
            noDropOutfit: true,
            inventory: {
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
            },
        }),
    },
    captain: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "captain_assigned_01" },
        mapIcon: {
            alive: "player-captain.img",
        },
        perks: ["assume_leadership", "firepower"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "", ammo: 0 },
                { type: "", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack03",
            helmet: "helmet04_captain",
            chest: "chest03",
            outfit: (teamcolor: TeamColor) =>
                ({
                    [TeamColor.Red]: "outfitRedLeader",
                    [TeamColor.Blue]: "outfitBlueLeader",
                })[teamcolor],
            noDropOutfit: true,
            inventory: {
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },
    lieutenant: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "lt_assigned_01" },
        perks: ["firepower"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: { type: "m4a1", ammo: 40, fillInv: true },
                            [TeamColor.Blue]: { type: "grozas", ammo: 40, fillInv: true },
                        },
                        teamcolor,
                    ),
                { type: "spade_assault", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack03",
            helmet: "helmet03_lt",
            chest: "chest03",
            inventory: {
                "4xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },
    medic: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "medic_assigned_01" },
        mapIcon: {
            alive: "player-medic.img",
            dead: "skull-leader.img",
        },
        perks: ["aoe_heal", "self_revive"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "", ammo: 0 },
                { type: "bonesaw_rusted", ammo: 0 },
                { type: "smoke", ammo: 0 },
            ],
            backpack: "backpack03",
            helmet: "helmet04_medic",
            chest: "chest03",
            inventory: {
                "4xscope": 1,
                bandage: 30,
                healthkit: 4,
                painkiller: 4,
                soda: 15,
                smoke: 6,
            },
        }),
    },
    marksman: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "marksman_assigned_01" },
        perks: ["targeting"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: util.weightedRandom([
                                { type: "l86", ammo: 30, fillInv: true, weight: 0.9 },
                                { type: "scarssr", ammo: 10, fillInv: true, weight: 0.1 },
                            ]),
                            [TeamColor.Blue]: util.weightedRandom([
                                { type: "svd", ammo: 10, fillInv: true, weight: 0.9 },
                                { type: "scarssr", ammo: 10, fillInv: true, weight: 0.1 },
                            ]),
                        },
                        teamcolor,
                    ),
                { type: "kukri_sniper", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack03",
            helmet: "helmet03_marksman",
            chest: "chest03",
            inventory: {
                "8xscope": 1,
                bandage: 5,
            },
        }),
    },
    recon: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "recon_assigned_01" },
        perks: ["small_arms"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "glock_dual", ammo: 34, fillInv: true },
                { type: "crowbar_recon", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack03",
            helmet: "helmet03_recon",
            chest: "chest03",
            inventory: {
                "4xscope": 1,
                soda: 6,
                bandage: 5,
            },
        }),
    },
    grenadier: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "grenadier_assigned_01" },
        perks: ["flak_jacket"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "saiga", ammo: 5, fillInv: true },
                { type: "katana", ammo: 0 },
                { type: "mirv", ammo: 8 },
            ],
            backpack: "backpack03",
            helmet: "helmet03_grenadier",
            chest: "chest03",
            inventory: {
                mirv: 8,
                frag: 12,
                "4xscope": 1,
                bandage: 5,
            },
        }),
    },
    bugler: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "bugler_assigned_01" },
        perks: ["inspiration", "final_bugle"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "bugle", ammo: 1 },
                { type: "pan", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack03",
            helmet: "helmet03_bugler",
            chest: "chest03",
            inventory: {
                "4xscope": 1,
                bandage: 5,
            },
        }),
    },
    resistance_member: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "resistance_assigned_01" },
        perks: [
            "field_promotion",
            () =>
                util.weightedRandom([
                    { type: "bonus_assault", weight: 1 },
                    { type: "small_arms", weight: 1 },
                    { type: "takedown", weight: 1 },
                    { type: "amped_explosives", weight: 1 },
                    { type: "field_medic", weight: 1 },
                    { type: "steelskin", weight: 1 },
                ]).type,
                () =>
                util.weightedRandom([
                    { type: "firepower", weight: 1 },
                    { type: "tree_climbing", weight: 1 },
                    { type: "chambered", weight: 1 },
                    { type: "flak_jacket", weight: 1 },
                    { type: "combat_stims", weight: 1 },
                    { type: "reinforcement", weight: 1 },
                ]).type,
            () =>
                util.weightedRandom([
                    { type: "", weight: 5 },
                    { type: "ap_rounds", weight: 1 },
                    { type: "explosive", weight: 1 },
                    { type: "high_velocity", weight: 1 },
                    { type: "endless_ammo", weight: 1 },
                    { type: "speedloader", weight: 1 },
                    { type: "windwalk", weight: 1 },
                    { type: "splinter", weight: 1 },
                ]).type,
        ],
        defaultItems: createDefaultItems({
            helmet: (teamcolor: TeamColor) =>
                getTeamHelmet(
                    {
                        [TeamColor.Red]: "helmet04_resistance_red",
                        [TeamColor.Blue]: "helmet04_resistance_blue",
                    },
                    teamcolor,
                ),
            backpack: "backpack03",
            chest: "chest04",
            inventory: {
                mirv: 8,
                "4xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
        visorImg: {
            baseSprite: "player-visor-factions.img",
            spriteScale: 0.3,
        },
    },
    /*last_man_custom: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "last_man_assigned_01" },
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "", ammo: 0},
                { type: "", ammo: 0 },
                { type: "mirv", ammo: 8 },
            ],
            backpack: "backpack04",
            chest: "chest05_last_man",
            outfit: (teamcolor: TeamColor) =>
                ({
                    [TeamColor.Red]: "outfitRedLeader",
                    [TeamColor.Blue]: "outfitBlueLeader",
                })[teamcolor],
            noDropOutfit: true,
            inventory: {
                mirv: 8,
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },*/
    last_man_selector: {type: "role", announce: false, killFeed: {assign: false}, sound: {}},
    last_man: {
        type: "role",
        guiImg: "img/gui/role-last_man.svg",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "last_man_assigned_01", dead: "leader_dead_01" },
        mapIcon: {
            alive: "player-last-man.img",
            dead: "skull-leader.img",
        },
        perks: [
            "last_man_steelskin", "takedown", "merciless",
            () =>
                util.weightedRandom([
                    { type: "firepower", weight: 1 },
                    { type: "speedloader", weight: 1 },
                ]).type,
            () =>
                util.weightedRandom([
                    { type: "lifeline", weight: 1 },
                    { type: "combat_stims", weight: 1 },
                    { type: "bonushp_stims", weight: 1 },
                ]).type,
            () =>
                util.weightedRandom([
                    { type: "ap_rounds", weight: 1 },
                    { type: "explosive", weight: 1 },
                    { type: "high_velocity", weight: 1 },
                ]).type,
            /*() =>
                util.weightedRandom([
                    { type: "takedown", weight: 1 },
                    { type: "merciless", weight: 1 },
                ]).type,*/
            () =>
                util.weightedRandom([
                    { type: "windwalk", weight: 1 },
                    { type: "field_medic", weight: 1 },
                ]).type,
            () =>
                util.weightedRandom([
                    { type: "bonus_assault", weight: 1 },
                    { type: "splinter", weight: 1 },
                ]).type,
        ],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "", ammo: 0 },
                /*(teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: util.weightedRandom([
                                { type: "m249", ammo: 100, fillInv: true, weight: 1 },
                                { type: "pkp", ammo: 200, fillInv: true, weight: 1 },
                                //{ type: "m1887_dual", ammo: 16, fillInv: true, weight: 1 },
                            ]),
                            [TeamColor.Blue]: util.weightedRandom([
                                { type: "m249", ammo: 100, fillInv: true, weight: 1 },
                                { type: "pkp", ammo: 200, fillInv: true, weight: 1 },
                                //{ type: "m1887_dual", ammo: 16, fillInv: true, weight: 1 },
                            ]),
                        },
                        teamcolor,
                    ),*/
                { type: "", ammo: 0 },
                { type: "mirv", ammo: 8 },
            ],
            backpack: "backpack04",
            helmet: (teamcolor: TeamColor) =>
                getTeamHelmet(
                    {
                        [TeamColor.Red]: "helmet04_last_man_red",
                        [TeamColor.Blue]: "helmet04_last_man_blue",
                    },
                    teamcolor,
                ),
            chest: "chest05_last_man",
            gloves: "gloves04_last_man",
            boots: "boots04_last_man",
            outfit: (teamcolor: TeamColor) =>
                ({
                    [TeamColor.Red]: "outfitRedLeader",
                    [TeamColor.Blue]: "outfitBlueLeader",
                })[teamcolor],
            noDropOutfit: true,
            inventory: {
                mirv: 8,
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
                "762mm": 300,
                "556mm": 300,
                "9mm": 420,
                "12gauge": 60,
                "308sub": 60,
                "50AE": 128,
            },
        }),
    },
    last_man_aggressor: {
        type: "role",
        guiImg: "img/gui/role-last_man.svg",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "last_man_assigned_01", dead: "leader_dead_01" },
        mapIcon: {
            alive: "player-last-man-aggressor.img",
            dead: "skull-leader.img",
        },
        perks: [
            "pauldrons", "gotw", "steelskin", "merciless", "takedown", "savagery",
            () =>
                util.weightedRandom([
                    { type: "bonus_12g", weight: 1 },
                    { type: "overdose", weight: 1 },
                ]).type,
            /*() =>
                util.weightedRandom([
                    { type: "takedown", weight: 1 },
                    { type: "merciless", weight: 1 },
                ]).type,*/
            () =>
                util.weightedRandom([
                    { type: "lifeline", weight: 1 },
                    { type: "windwalk", weight: 1 },
                    { type: "unyielding", weight: 1},
                ]).type,
        ],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: util.weightedRandom([
                                { type: "m1887_dual", ammo: 12, fillInv: true, weight: 1 },
                                { type: "usas", ammo: 10, fillInv: true, weight: 1 },
                                { type: "spas16", ammo: 6, fillInv: true, weight: 1 },
                            ]),
                            [TeamColor.Blue]: util.weightedRandom([
                                { type: "m1887_dual", ammo: 12, fillInv: true, weight: 1 },
                                { type: "usas", ammo: 10, fillInv: true, weight: 1 },
                                { type: "spas16", ammo: 6, fillInv: true, weight: 1 },
                            ]),
                        },
                        teamcolor,
                    ),
                { type: "", ammo: 0 },
                { type: "mirv", ammo: 8 },
            ],
            backpack: "backpack04",
            helmet: (teamcolor: TeamColor) =>
                getTeamHelmet(
                    {
                        [TeamColor.Red]: "helmet04_last_man_aggressor_red",
                        [TeamColor.Blue]: "helmet04_last_man_aggressor_blue",
                    },
                    teamcolor,
                ),
            chest: "chest05_last_man",
            gloves: "gloves04_last_man",
            boots: "boots04_last_man",
            outfit: (teamcolor: TeamColor) =>
                ({
                    [TeamColor.Red]: "outfitRedLeader",
                    [TeamColor.Blue]: "outfitBlueLeader",
                })[teamcolor],
            noDropOutfit: true,
            inventory: {
                mirv: 8,
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },
    last_man_venator: {
        type: "role",
        guiImg: "img/gui/role-last_man.svg",
        announce: true,
        killFeed: { assign: true },
        mapIcon: {
            alive: "player-last-man-venator.img",
            dead: "skull-leader.img",
        },
        visorImg: {
            baseSprite: "player-visor-venator.img",
            spriteScale: 0.3,
        },
        sound: { assign: "last_man_assigned_01", dead: "leader_dead_01" },
        perks: [
            "watchtower", "chambered", "windwalk", "merciless", "takedown", "speedloader",
            () =>
                util.weightedRandom([
                    { type: "ap_rounds", weight: 1 },
                    { type: "targeting", weight: 1 },
                    { type: "trickshot", weight: 1}
                ]).type,
            /*() =>
                util.weightedRandom([
                    { type: "takedown", weight: 1 },
                    { type: "merciless", weight: 1 },
                ]).type,*/
            () =>
                util.weightedRandom([
                    { type: "bonus_762", weight: 1 },
                    { type: "splinter", weight: 1 },
                    { type: "high_velocity", weight: 1 },
                ]).type,
        ],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: util.weightedRandom([
                                { type: "sv98", ammo: 10, fillInv: true, weight: 1 },
                                { type: "awc", ammo: 5, fillInv: true, weight: 1 },
                                { type: "tac50", ammo: 5, fillInv: true, weight: 1},
                                { type: "barrett", ammo: 10, fillInv: true, weight: 1},
                            ]),
                            [TeamColor.Blue]: util.weightedRandom([
                                { type: "sv98", ammo: 10, fillInv: true, weight: 1 },
                                { type: "awc", ammo: 5, fillInv: true, weight: 1 },
                                { type: "tac50", ammo: 5, fillInv: true, weight: 1},
                                { type: "barrett", ammo: 10, fillInv: true, weight: 1},
                            ]),
                        },
                        teamcolor,
                    ),
                { type: "", ammo: 0 },
                { type: "mirv", ammo: 8 },
            ],
            backpack: "backpack04",
            helmet: (teamcolor: TeamColor) =>
                getTeamHelmet(
                    {
                        [TeamColor.Red]: "helmet04_last_man_venator_red",
                        [TeamColor.Blue]: "helmet04_last_man_venator_blue",
                    },
                    teamcolor,
                ),
            chest: "chest05_last_man_venator",
            gloves: "gloves04_last_man",
            boots: "boots04_last_man",
            outfit: (teamcolor: TeamColor) =>
                ({
                    [TeamColor.Red]: "outfitRedLeader",
                    [TeamColor.Blue]: "outfitBlueLeader",
                })[teamcolor],
            noDropOutfit: true,
            inventory: {
                mirv: 8,
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },
    last_man_salvation: {
        type: "role",
        guiImg: "img/gui/role-last_man.svg",
        announce: true,
        killFeed: { assign: true },
        mapIcon: {
            alive: "player-medic.img",
            dead: "skull-leader.img",
        },
        sound: { assign: "last_man_assigned_01", dead: "leader_dead_01" },
        perks: [
            "aoe_heal", "field_medic", "steelskin", "self_revive", "endless_ammo", "pauldrons",
            () =>
                util.weightedRandom([
                    { type: "bonushp_stims", weight: 1 },
                    { type: "combat_stims", weight: 1 },
                    { type: "speed_stims", weight: 1}
                ]).type,
            /*() =>
                util.weightedRandom([
                    { type: "takedown", weight: 1 },
                    { type: "merciless", weight: 1 },
                ]).type,*/
            () =>
                util.weightedRandom([
                    { type: "speedloader", weight: 1 },
                    { type: "splinter", weight: 1 },
                    { type: "high_velocity", weight: 1 },
                ]).type,
        ],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: util.weightedRandom([
                                { type: "scarssr", ammo: 10, fillInv: true, weight: 1 },
                                { type: "fal", ammo: 20, fillInv: true, weight: 1 },
                                { type: "garand", ammo: 8, fillInv: true, weight: 1 },
                            ]),
                            [TeamColor.Blue]: util.weightedRandom([
                                { type: "scarssr", ammo: 10, fillInv: true, weight: 1 },
                                { type: "fal", ammo: 20, fillInv: true, weight: 1 },
                                { type: "garand", ammo: 8, fillInv: true, weight: 1 },
                            ]),
                        },
                        teamcolor,
                    ),
                { type: "", ammo: 0 },
                { type: "mirv", ammo: 8 },
            ],
            backpack: "backpack04",
            helmet: (teamcolor: TeamColor) =>
                getTeamHelmet(
                    {
                        [TeamColor.Red]: "helmet04_medic",
                        [TeamColor.Blue]: "helmet04_medic",
                    },
                    teamcolor,
                ),
            chest: "chest05_last_man",
            gloves: "gloves04_last_man_salvation",
            boots: "boots04_last_man",
            outfit: (teamcolor: TeamColor) =>
                ({
                    [TeamColor.Red]: "outfitRedLeader",
                    [TeamColor.Blue]: "outfitBlueLeader",
                })[teamcolor],
            noDropOutfit: true,
            inventory: {
                mirv: 8,
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },
    last_man_penelope: {
        type: "role",
        guiImg: "img/gui/role-last_man.svg",
        announce: true,
        killFeed: { assign: true },
        mapIcon: {
            alive: "player-last-man-venator.img",
            dead: "skull-leader.img",
        },
        visorImg: {
            baseSprite: "player-visor-penelope.img",
            spriteScale: 0.3,
        },
        sound: { assign: "last_man_assigned_01", dead: "leader_dead_01", 
            music: "cutie_mew_mew_magic",
            musicStartupDelay: 1000},
        perks: [
            "flak_jacket", "fabricate", "windwalk", "merciless", "takedown", "amped_explosives",
            () =>
                util.weightedRandom([
                    { type: "party_trick", weight: 1 },
                    { type: "martyrdom_pinata", weight: 1 },
                    { type: "arbalest", weight: 1 },
                ]).type,
            () =>
                util.weightedRandom([
                    { type: "broken_arrow", weight: 1 },
                    { type: "explosive", weight: 1 },
                    { type: "explosive_splitter", weight: 1 },
                ]).type,
        ],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: util.weightedRandom([
                                { type: "sv98", ammo: 10, fillInv: true, weight: 1 },
                                { type: "awc", ammo: 5, fillInv: true, weight: 1 },
                                { type: "tac50", ammo: 5, fillInv: true, weight: 1},
                            ]),
                            [TeamColor.Blue]: util.weightedRandom([
                                { type: "sv98", ammo: 10, fillInv: true, weight: 1 },
                                { type: "awc", ammo: 5, fillInv: true, weight: 1 },
                                { type: "tac50", ammo: 5, fillInv: true, weight: 1},
                            ]),
                        },
                        teamcolor,
                    ),
                { type: "naginata_magic_girl", ammo: 0 },
                { type: "mirv", ammo: 8 },
            ],
            backpack: "backpack04",
            helmet: (teamcolor: TeamColor) =>
                getTeamHelmet(
                    {
                        [TeamColor.Red]: "helmet04_last_man_penelope_red",
                        [TeamColor.Blue]: "helmet04_last_man_penelope_blue",
                    },
                    teamcolor,
                ),
            chest: "chest05_last_man",
            gloves: (teamcolor: TeamColor) =>
                getTeamGloves(
                    {
                        [TeamColor.Red]: "gloves04_penelope_red",
                        [TeamColor.Blue]: "gloves04_penelope_blue",
                    },
                    teamcolor,
                ),
            boots: "boots04_last_man",
            outfit: (teamcolor: TeamColor) =>
                ({
                    [TeamColor.Red]: "outfitWhite",
                    [TeamColor.Blue]: "outfitWhite",
                })[teamcolor],
            noDropOutfit: true,
            inventory: {
                mirv: 8,
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },
    last_man_potato: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "last_man_assigned_01" },
        perks: [
            "potatoskin",
            () =>
                util.weightedRandom([
                    { type: "ap_rounds", weight: 1 },
                    { type: "explosive", weight: 1 },
                    { type: "targeting", weight: 1 },
                ]).type,
            () =>
                util.weightedRandom([
                    { type: "splinter", weight: 1 },
                    { type: "bonus_assault", weight: 1 },
                    { type: "high_velocity", weight: 1 },
                ]).type,
        ],
        defaultItems: createDefaultItems({
            backpack: "backpack03",
            helmet: (teamcolor: TeamColor) =>
                getTeamHelmet(
                    {
                        [TeamColor.Red]: "helmet04_last_man_potato_red",
                        [TeamColor.Blue]: "helmet04_last_man_potato_blue",
                    },
                    teamcolor,
                ),
            chest: "chest05_last_man",
            inventory: {
                mirv: 8,
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
                potato: 10,
                tomato: 10,
            },
        }),
    },
    breacher: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "breacher_assigned_01" },
        perks: ["bonus_12g", "overdose"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "spas16", ammo: 6, fillInv: true},
                { type: "fireaxe", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack03",
            helmet: "helmet03_breacher",
            chest: "chest03",
            inventory: {
                "4xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
                painkiller: 1,
            },
        }),
        visorImg: {
            baseSprite: "player-visor-factions.img",
            spriteScale: 0.3,
        },
    },
    quartermaster: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "quartermaster_assigned_01" },
        perks: ["ammo_supplier"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "", ammo: 0 },
                { type: "qbb97", ammo: 75, fillInv: true},
                { type: "sledgehammer", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack04",
            helmet: "helmet03_breacher",
            chest: "chest04_quartermaster",
            inventory: {
                "4xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
                painkiller: 1,
                ammo_box: 6,
            },
        }),
        visorImg: {
            baseSprite: "player-visor-factions.img",
            spriteScale: 0.3,
        },
    },
    controller: {
        type: "role",
        announce: true,
        killFeed: { assign: true },
        sound: { assign: "controller_assigned_01" },
        perks: ["executive_command", "broken_arrow"],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "xpr350", ammo: 3, fillInv: true },
                { type: "radio_srx2200", ammo: 0},
                { type: "sledgehammer", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack04",
            helmet: "helmet03_breacher",
            chest: "chest03",
            inventory: {
                "8xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
                painkiller: 1,
                ammo_box: 6,
            },
        }),
        visorImg: {
            baseSprite: "player-visor-factions.img",
            spriteScale: 0.3,
        },
    },
    roaring_knight: {
        type: "role",
        announce: true,
        killFeed: { assign: false },
        sound: { assign: "roaring_knight_assigned_01", 
            music: "black_knife_vetrom",
            musicStartupDelay: 200 },
        perks: [
            "last_man_steelskin",
            "merciless",
            "windwalk",
            "gotw_di",
            "pauldrons",
            "endless_ammo",
            "firepower",
            "amped_explosives",
            "totd",
            "field_medic",
            "reinforcement",
            "savagery",
            "targeting",
            "prop_hunt",
            "lifeline",
            "self_revive",

            "splinter",
            "bonus_assault",
            "high_velocity",
            "ap_rounds",
            //"thaumiel_rounds",
            //"combat_stims",
            //"speed_stims",
            //"bonushp_stims",
        ],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "starstorm", ammo: 18 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: util.weightedRandom([
                                { type: "m249", ammo: 100, fillInv: true, weight: 1 },
                                { type: "pkp", ammo: 200, fillInv: true, weight: 1 },
                                { type: "m1887_dual", ammo: 16, fillInv: true, weight: 1 },
                            ]),
                            [TeamColor.Blue]: util.weightedRandom([
                                { type: "m249", ammo: 100, fillInv: true, weight: 1 },
                                { type: "pkp", ammo: 200, fillInv: true, weight: 1 },
                                { type: "m1887_dual", ammo: 16, fillInv: true, weight: 1 },
                            ]),
                        },
                        teamcolor,
                    ),
                { type: "black_knife_melee", ammo: 0 },
                { type: "black_knife", ammo: 1 },
            ],
            backpack: "backpack04",
            helmet: "helmet04_rknight",
            chest: "chest04_rknight",
            outfit: "outfitCarbonFiber",
            noDropOutfit: true,
            inventory: {
                mirv: 8,
                black_knife: 1,
                "15xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },
    the_gatekeeper: {
        type: "role",
        announce: true,
        killFeed: { assign: false },
        sound: { assign: "gatekeeper_assigned_01", 
            music: "cloud_of_aureolin",
            musicStartupDelay: 200 },
        perks: [
            "trick_size",
            "bonushp_stims",
            "combat_stims",
            "speed_stims",
            "aoe_heal",
            "self_revive",
            "leadership",
            "savagery",
            "gotw",
            "pauldrons",
        ],
        defaultItems: createDefaultItems({
            weapons: [
                { type: "starstorm", ammo: 18 },
                (teamcolor: TeamColor) =>
                    getTeamWeapon(
                        {
                            [TeamColor.Red]: util.weightedRandom([
                                { type: "m249", ammo: 100, fillInv: true, weight: 1 },
                                { type: "pkp", ammo: 200, fillInv: true, weight: 1 },
                                { type: "m1887_dual", ammo: 16, fillInv: true, weight: 1 },
                            ]),
                            [TeamColor.Blue]: util.weightedRandom([
                                { type: "m249", ammo: 100, fillInv: true, weight: 1 },
                                { type: "pkp", ammo: 200, fillInv: true, weight: 1 },
                                { type: "m1887_dual", ammo: 16, fillInv: true, weight: 1 },
                            ]),
                        },
                        teamcolor,
                    ),
                { type: "bonesaw_rusted", ammo: 0 },
                { type: "", ammo: 0 },
            ],
            backpack: "backpack04",
            helmet: "helmet06_gatekeeper",
            chest: "chest06_gatekeeper",
            outfit: "outfitGold",
            noDropOutfit: true,
            inventory: {
                mirv: 8,
                black_knife: 1,
                "15xscope": 1,
                bandage: 10,
                healthkit: 1,
                soda: 2,
            },
        }),
    },
    woods_king: {
        type: "role",
        announce: false,
        killFeed: { dead: true, color: "#12ff00" },
        sound: { dead: "leader_dead_01" },
        perks: ["gotw", "windwalk"],
    },
    kill_leader: {
        type: "role",
        announce: false,
        killFeed: { assign: true, dead: true, color: "#ff8400" },
        sound: {
            assign: "leader_assigned_01",
            dead: "leader_dead_01",
        },
    },
    the_hunted: {
        type: "role",
        announce: true,
        killFeed: { assign: true, dead: true, color: "#ff8400" },
        sound: {
            assign: "leader_assigned_01",
            dead: "leader_dead_01",
        },
        mapIndicator: {
            sprite: "player-the-hunted.img",
            tint: 0xff8400,
            pulse: true,
            pulseTint: 0xff8400,
        },
        perks: ["hunted"],
    },
    the_malfeasant: {
        type: "role",
        announce: true,
        killFeed: { assign: true, dead: true, color: "#f0003c" },
        sound: {
            assign: "kill_leader_assigned_03",
            dead: "captain_assigned_01",
        },
        mapIndicator: {
            sprite: "player-terror.img",
            tint: 0xf0003c,
            pulse: true,
            pulseTint: 0xf0003c,
        },
        perks: ["totd"],
    },
    healer: {
        type: "role",
        defaultItems: createDefaultItems({
            outfit: "outfitMedic",
            inventory: {
                healthkit: 1,
            },
        }),
        announce: false,
        sound: { assign: "spawn_01" },
        perks: ["field_medic", "combat_stims" /*"self_revive",*/ /*() =>
                util.weightedRandom([
                    { type: "windwalk", weight: 1 },
                    { type: "aoe_heal", weight: 1 },
                    { type: "unyielding", weight: 1 },
                ]).type,*/],
        visorImg: {
            baseSprite: "player-visor-healer.img",
            spriteScale: 0.3,
        },
        guiImg: "img/gui/role-healer.svg",
        color: 0xaf00af,
    },
    tank: {
        type: "role",
        defaultItems: createDefaultItems({
            outfit: "outfitTank",
            chest: "chest01",
        }),
        announce: false,
        sound: { assign: "spawn_01" },
        perks: ["steelskin", "reinforcement", /*() =>
                util.weightedRandom([
                    { type: "bonus_556", weight: 1 },
                    { type: "assume_leadership", weight: 1 },
                    { type: "firepower", weight: 1 },
                ]).type,*/],
        visorImg: {
            baseSprite: "player-visor-tank.img",
            spriteScale: 0.3,
        },
        guiImg: "img/gui/role-tank.svg",
        color: 0xd38600,
    },
    sniper: {
        type: "role",
        defaultItems: createDefaultItems({
            outfit: "outfitSniper",
            inventory: {
                "2xscope": 1,
            },
        }),
        announce: false,
        sound: { assign: "spawn_01" },
        perks: ["chambered", "takedown", /*() =>
                util.weightedRandom([
                    { type: "bonus_762", weight: 1 },
                    { type: "high_velocity", weight: 1 },
                    { type: "windwalk", weight: 1 },
                ]).type,*/],
        visorImg: {
            baseSprite: "player-visor-sniper.img",
            spriteScale: 0.3,
        },
        guiImg: "img/gui/role-sniper.svg",
        color: 0x77e8,
    },
    scout: {
        type: "role",
        defaultItems: createDefaultItems({
            outfit: "outfitScout",
            inventory: {
                soda: 1,
            },
        }),
        announce: false,
        sound: { assign: "spawn_01" },
        perks: ["small_arms", "tree_climbing", /*() =>
                util.weightedRandom([
                    { type: "bonus_9mm", weight: 1 },
                    { type: "gotw_di", weight: 1 },
                    { type: "trigger_happy", weight: 1 },
                ]).type,*/],
        visorImg: {
            baseSprite: "player-visor-scout.img",
            spriteScale: 0.3,
        },
        guiImg: "img/gui/role-scout.svg",
        color: 0x66a000,
    },
    demo: {
        type: "role",
        defaultItems: createDefaultItems({
            outfit: "outfitDemo",
            backpack: "backpack01",
        }),
        announce: false,
        sound: { assign: "spawn_01" },
        perks: ["amped_explosives", "flak_jacket", /*() =>
                util.weightedRandom([
                    { type: "bonus_12g", weight: 1 },
                    { type: "flak_jacket", weight: 1 },
                    { type: "merciless", weight: 1 },
                ]).type,*/],
        visorImg: {
            baseSprite: "player-visor-demo.img",
            spriteScale: 0.3,
        },
        guiImg: "img/gui/role-demo.svg",
        color: 0x670300,
    },
    assault: {
        type: "role",
        defaultItems: createDefaultItems({
            outfit: "outfitAssault",
            inventory: {
                bandage: 5,
            },
        }),
        announce: false,
        sound: { assign: "spawn_01" },
        perks: ["firepower", "bonus_assault" /*() =>
                util.weightedRandom([
                    { type: "leadership", weight: 1 },
                    { type: "high_velocity", weight: 1 },
                    { type: "bonus_12g", weight: 0.25 },
                    { type: "bonus_9mm", weight: 0.25 },
                    { type: "bonus_556", weight: 0.25 },
                    { type: "bonus_762", weight: 0.25 },
                ]).type,*/],
        visorImg: {
            baseSprite: "player-visor-assault.img",
            spriteScale: 0.3,
        },
        guiImg: "img/gui/role-assault.svg",
        color: 0xffec17,
    },
};
