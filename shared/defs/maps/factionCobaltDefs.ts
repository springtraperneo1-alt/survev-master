import { GameConfig } from "../../gameConfig";
import { util } from "../../utils/util";
import { getTeamWeapon } from "../gameObjects/roleDefs";
import { v2 } from "../../utils/v2";
import type { MapDef } from "../mapDefs";
import { MapId } from "../types/misc";
import { Main, type PartialMapDef } from "./baseDefs";

export enum TeamColor {
    // NONE = 0, // can be used ambiguously with code that runs the same regardless of team color
    Red = 1,
    Blue = 2,
}

const mapDef: PartialMapDef = {
    mapId: MapId.Faction,
    desc: {
        name: "Class Wars",
        icon: "img/gui/cobalt.svg",
        buttonCss: "btn-mode-faction",
        buttonText: "50v50",
        backgroundImg: "img/main_splash_0_7_0.png",
    },
    assets: {
        audio: [
            {
                name: "lt_assigned_01",
                channel: "ui",
            },
            {
                name: "captain_assigned_01",
                channel: "ui",
            },
            {
                name: "medic_assigned_01",
                channel: "ui",
            },
            {
                name: "marksman_assigned_01",
                channel: "ui",
            },
            {
                name: "recon_assigned_01",
                channel: "ui",
            },
            {
                name: "grenadier_assigned_01",
                channel: "ui",
            },
            {
                name: "bugler_assigned_01",
                channel: "ui",
            },
            {
                name: "breacher_assigned_01",
                channel: "ui",
            },
            {
                name: "quartermaster_assigned_01",
                channel: "ui",
            },
            {
                name: "resistance_assigned_01",
                channel: "ui",
            },
            {
                name: "last_man_assigned_01",
                channel: "ui",
            },
            {
                name: "ping_leader_01",
                channel: "ui",
            },
            {
                name: "bugle_01",
                channel: "activePlayer",
            },
            {
                name: "bugle_02",
                channel: "activePlayer",
            },
            {
                name: "bugle_03",
                channel: "activePlayer",
            },
            {
                name: "bugle_01",
                channel: "otherPlayers",
            },
            {
                name: "bugle_02",
                channel: "otherPlayers",
            },
            {
                name: "bugle_03",
                channel: "otherPlayers",
            },
            { name: "spawn_01", channel: "ui" },
            { name: "ping_unlock_01", channel: "ui" },
            { name: "ambient_lab_01", channel: "ambient" },
        ],
        atlases: ["gradient", "loadout", "shared", "faction", "cobalt", "factionCobalt"],
    },
    biome: {
        colors: {
            background: 0x20e18,
            water: 0x3571,
            beach: 0x684836,
            riverbank: 0x443d3a,
            grass: 0x232d38,
            underground: 0x1b0d03,
            playerSubmerge: 0x123049,
            playerGhillie: 0x222d36,
        },
    },
    gameMode: {
        maxPlayers: 100,
        factionMode: true,
        perkMode: true,
        perkModeRoles: ["scout", "sniper", "healer", "demo", "assault", "tank"],
        factionPerkModeRoles: ["leader", "lieutenant", "captain", "marksman", "recon", "grenadier", "medic", "bugler", "last_man"],
        factionLastManRoles: ["last_man", "last_man_aggressor", "last_man_venator"],
        factions: 2,
    },
    /* STRIP_FROM_PROD_CLIENT:START */
    gameConfig: {
        planes: {
            timings: [
                {
                    circleIdx: 1,
                    wait: 10,
                    options: {
                        type: GameConfig.Plane.Airstrike,
                        numPlanes: [
                            { count: 3, weight: 5 },
                            { count: 4, weight: 1 },
                            { count: 5, weight: 0.1 },
                        ],
                        airstrikeZoneRad: 60,
                        wait: 1.5,
                        delay: 1,
                    },
                },
                {
                    circleIdx: 2,
                    wait: 6,
                    options: { type: GameConfig.Plane.Airdrop },
                },
                {
                    circleIdx: 2,
                    wait: 30,
                    options: {
                        type: GameConfig.Plane.Airstrike,
                        numPlanes: [
                            { count: 3, weight: 4 },
                            { count: 4, weight: 1 },
                            { count: 5, weight: 0.1 },
                        ],
                        airstrikeZoneRad: 55,
                        wait: 1.5,
                        delay: 1,
                    },
                },
                {
                    circleIdx: 3,
                    wait: 8,
                    options: {
                        type: GameConfig.Plane.Airstrike,
                        numPlanes: [
                            { count: 3, weight: 3 },
                            { count: 4, weight: 1 },
                            { count: 5, weight: 0.1 },
                        ],
                        airstrikeZoneRad: 50,
                        wait: 1.5,
                        delay: 1,
                    },
                },
                {
                    circleIdx: 4,
                    wait: 3,
                    options: { type: GameConfig.Plane.Airdrop },
                },
                {
                    circleIdx: 4,
                    wait: 21,
                    options: {
                        type: GameConfig.Plane.Airstrike,
                        numPlanes: [
                            { count: 3, weight: 2 },
                            { count: 4, weight: 1 },
                            { count: 5, weight: 0.1 },
                        ],
                        airstrikeZoneRad: 45,
                        wait: 1.5,
                        delay: 1,
                    },
                },
                {
                    circleIdx: 5,
                    wait: 6,
                    options: {
                        type: GameConfig.Plane.Airstrike,
                        numPlanes: [
                            { count: 3, weight: 1 },
                            { count: 4, weight: 1 },
                            { count: 5, weight: 0.1 },
                        ],
                        airstrikeZoneRad: 40,
                        wait: 1.5,
                        delay: 1,
                    },
                },
            ],
            crates: [{ name: "airdrop_crate_03", weight: 1}],
            crates1: [{ name: "class_shell_02", weight: 10},
                      { name: "class_shell_03", weight: 1 },],
            crates2: [{ name: "class_shell_02", weight: 10 },
                     { name: "class_shell_03", weight: 1 },],
            crates3: [{ name: "airdrop_crate_03", weight: 1}],
        },
        roles: {
            roleOverrides: {
                healer: {
                    defaultItems: {
                        outfit: (teamcolor: TeamColor) =>
                            ({
                            [TeamColor.Red]: "outfitRedLeader",
                            [TeamColor.Blue]: "outfitBlueLeader",
                            })[teamcolor],
                        noDropOutfit: true,
                            },
                        },
                scout: {
                    defaultItems: {
                        outfit: (teamcolor: TeamColor) =>
                            ({
                            [TeamColor.Red]: "outfitRedLeader",
                            [TeamColor.Blue]: "outfitBlueLeader",
                            })[teamcolor],
                        noDropOutfit: true,
                            },
                        },
                sniper: {
                    defaultItems: {
                        outfit: (teamcolor: TeamColor) =>
                            ({
                            [TeamColor.Red]: "outfitRedLeader",
                            [TeamColor.Blue]: "outfitBlueLeader",
                            })[teamcolor],
                        noDropOutfit: true,
                            },
                        },
                assault: {
                    defaultItems: {
                        outfit: (teamcolor: TeamColor) =>
                            ({
                            [TeamColor.Red]: "outfitRedLeader",
                            [TeamColor.Blue]: "outfitBlueLeader",
                            })[teamcolor],
                        noDropOutfit: true,
                            },
                        },
                tank: {
                    defaultItems: {
                        outfit: (teamcolor: TeamColor) =>
                            ({
                            [TeamColor.Red]: "outfitRedLeader",
                            [TeamColor.Blue]: "outfitBlueLeader",
                            })[teamcolor],
                        noDropOutfit: true,
                            },
                        },
                demo: {
                    defaultItems: {
                        outfit: (teamcolor: TeamColor) =>
                            ({
                            [TeamColor.Red]: "outfitRedLeader",
                            [TeamColor.Blue]: "outfitBlueLeader",
                            })[teamcolor],
                        noDropOutfit: true,
                            },
                        },
                            leader: {
                                defaultItems: {
                                    chest: "chest04_leader",
                                    outfit: ""
                                },
                                perks: ["leadership", "steelskin", "windwalk", "bonus_assault"]
                            },
                            lieutenant: {
                                perks: ["firepower", "bonus_assault_plus", "ap_rounds"],
                                defaultItems: {
                                    weapons: [
                                        { type: "", ammo: 0 },
                                        (teamcolor: TeamColor) =>
                                            getTeamWeapon(
                                                {
                                                    [TeamColor.Red]: util.weightedRandom([
                                                        {
                                                            type: "m4a1",
                                                            ammo: 40,
                                                            fillInv: true,
                                                            weight: 0.8,
                                                        },
                                                        {
                                                            type: "g11",
                                                            ammo: 60,
                                                            fillInv: true,
                                                            weight: 0.4,
                                                        },
                                                    ]),
                                                    [TeamColor.Blue]: util.weightedRandom([
                                                        {
                                                            type: "grozas",
                                                            ammo: 40,
                                                            fillInv: true,
                                                            weight: 0.8,
                                                        },
                                                        {
                                                            type: "an94",
                                                            ammo: 60,
                                                            fillInv: true,
                                                            weight: 0.4,
                                                        },
                                                    ]),
                                                },
                                                teamcolor,
                                            ),
                                        { type: "spade_assault", ammo: 0 },
                                        { type: "", ammo: 0 },
                                    ],
                                },
                            },
                            captain: {
                                perks: ["firepower", "bonus_assault_plus", "ap_rounds", "assume_leadership", "pauldrons"],
                                defaultItems: {
                                    chest: "chest04_leader",
                                    backpack: "backpack04",
                                    weapons: [
                                        { type: "", ammo: 0 },
                                        (teamcolor: TeamColor) =>
                                            getTeamWeapon(
                                                {
                                                    [TeamColor.Red]: util.weightedRandom([
                                                        {
                                                            type: "m4a1",
                                                            ammo: 40,
                                                            fillInv: true,
                                                            weight: 0.8,
                                                        },
                                                        {
                                                            type: "g11",
                                                            ammo: 60,
                                                            fillInv: true,
                                                            weight: 0.4,
                                                        },
                                                    ]),
                                                    [TeamColor.Blue]: util.weightedRandom([
                                                        {
                                                            type: "grozas",
                                                            ammo: 40,
                                                            fillInv: true,
                                                            weight: 0.8,
                                                        },
                                                        {
                                                            type: "an94",
                                                            ammo: 60,
                                                            fillInv: true,
                                                            weight: 0.4,
                                                        },
                                                    ]),
                                                },
                                                teamcolor,
                                            ),
                                        { type: "spade_assault", ammo: 0 },
                                        { type: "", ammo: 0 },
                                    ],
                                },
                            },
                            marksman: {
                                perks: ["targeting", "high_velocity", "chambered"],
                                defaultItems: {
                                    weapons: [
                                        { type: "", ammo: 0 },
                                        (teamcolor: TeamColor) =>
                                            getTeamWeapon(
                                                {
                                                    [TeamColor.Red]: util.weightedRandom([
                                                        {
                                                            type: "mosin",
                                                            ammo: 5,
                                                            fillInv: true,
                                                            weight: 0.8,
                                                        },
                                                        {
                                                            type: "sv98",
                                                            ammo: 10,
                                                            fillInv: true,
                                                            weight: 0.5,
                                                        },
                                                        {
                                                            type: "tac50",
                                                            ammo: 5,
                                                            fillInv: true,
                                                            weight: 0.2,
                                                        },
                                                    ]),
                                                    [TeamColor.Blue]: util.weightedRandom([
                                                        {
                                                            type: "mosin",
                                                            ammo: 5,
                                                            fillInv: true,
                                                            weight: 0.8,
                                                        },
                                                        {
                                                            type: "sv98",
                                                            ammo: 60,
                                                            fillInv: true,
                                                            weight: 0.5,
                                                        },
                                                        {
                                                            type: "tac50",
                                                            ammo: 5,
                                                            fillInv: true,
                                                            weight: 0.2,
                                                        },
                                                    ]),
                                                },
                                                teamcolor,
                                            ),
                                        { type: "kukri_sniper", ammo: 0 },
                                        { type: "", ammo: 0 },
                                    ],
                                },
                            },
                            recon: {
                                perks: ["small_arms", "endless_ammo", "tree_climbing"],
                                defaultItems: {
                                    weapons: [
                                        { type: "", ammo: 0 },
                                        (teamcolor: TeamColor) =>
                                            getTeamWeapon(
                                                {
                                                    [TeamColor.Red]: util.weightedRandom([
                                                        {
                                                            type: "m1911_dual",
                                                            ammo: 14,
                                                            fillInv: true,
                                                            weight: 0.8,
                                                        },
                                                        {
                                                            type: "deagle_dual",
                                                            ammo: 14,
                                                            fillInv: true,
                                                            weight: 0.35,
                                                        },
                                                        {
                                                            type: "p30l_dual",
                                                            ammo: 30,
                                                            fillInv: true,
                                                            weight: 0.35,
                                                        },
                                                    ]),
                                                    [TeamColor.Blue]: util.weightedRandom([
                                                        {
                                                            type: "m1911_dual",
                                                            ammo: 14,
                                                            fillInv: true,
                                                            weight: 0.8,
                                                        },
                                                        {
                                                            type: "deagle_dual",
                                                            ammo: 14,
                                                            fillInv: true,
                                                            weight: 0.35,
                                                        },
                                                        {
                                                            type: "p30l_dual",
                                                            ammo: 30,
                                                            fillInv: true,
                                                            weight: 0.35,
                                                        },
                                                    ]),
                                                },
                                                teamcolor,
                                            ),
                                        { type: "crowbar_recon", ammo: 0 },
                                        { type: "", ammo: 0 },
                                    ],
                                },
                            },
                            grenadier: {
                                perks: ["flak_jacket", "amped_explosives", "arbalest"],
                                defaultItems: {
                                    backpack: "backpack04",
                                    weapons: [
                                        { type: "", ammo: 0 },
                                        util.weightedRandom([
                                            { type: "saiga", ammo: 5, fillInv: true, weight: 0.8 },
                                            {
                                                type: "spas16",
                                                ammo: 6,
                                                fillInv: true,
                                                weight: 0.2,
                                            },
                                        ]),
                                        { type: "katana_demo", ammo: 0 },
                                        { type: "mirv", ammo: 8 },
                                    ],
                                },
                            },
                            medic: {
                                perks: ["field_medic", "aoe_heal", "self_revive", "unyielding"],
                                defaultItems: {
                                    backpack: "backpack04",
                                    weapons: [
                                        { type: "", ammo: 0 },
                                        util.weightedRandom([
                                            { type: "svd", ammo: 10, fillInv: true, weight: 1 },
                                            {
                                                type: "l86",
                                                ammo: 30,
                                                fillInv: true,
                                                weight: 1,
                                            },
                                            {
                                                type: "garand",
                                                ammo: 8,
                                                fillInv: true,
                                                weight: 0.5,
                                            },
                                        ]),
                                        { type: "bonesaw_healer", ammo: 0 },
                                        { type: "", ammo: 0 },
                                    ],
                                },
                            },
                            bugler: {
                                perks: ["final_bugle", "inspiration", "firepower", "megaphone"],
                                defaultItems: {
                                    weapons: [
                                        { type: "", ammo: 0 },
                                        { type: "bugle", ammo: 4 },
                                        { type: "pan", ammo: 0 },
                                        { type: "", ammo: 0 },
                                    ],
                                },
                            },
                            breacher: {
                                perks: ["speedloader", "overdose", "bonus_12g", "firepower"],
                            },
                            quartermaster: {
                                perks: ["pauldrons", "endless_ammo", "ammo_supplier"],
                            },
                            resistance_member: {
                                perks: [
                                "bonus_assault",
                                () =>
                                    util.weightedRandom([
                                        { type: "ap_rounds", weight: 1 },
                                        { type: "explosive", weight: 1 },
                                        { type: "high_velocity", weight: 1 },
                                    ]).type,
                                () =>
                                    util.weightedRandom([
                                        { type: "steelskin", weight: 1 },
                                        { type: "speedloader", weight: 1 },
                                        { type: "splinter", weight: 1 },
                                    ]).type,
                                () =>
                                    util.weightedRandom([
                                        { type: "windwalk", weight: 1 },
                                        { type: "field_medic", weight: 1 },
                                        { type: "takedown", weight: 1 },
                                    ]).type,
                                () =>
                                    util.weightedRandom([
                                        { type: "", weight: 5},
                                        { type: "pauldrons", weight: 1 },
                                    ]).type,
                                ],
                            },
                            last_man: {
                                perks: ["last_man_steelskin", "speedloader", "firepower",
                                () =>
                                    util.weightedRandom([
                                        { type: "ap_rounds", weight: 1 },
                                        { type: "explosive", weight: 1 },
                                        { type: "high_velocity", weight: 1 },
                                    ]).type,
                                "windwalk", "field_medic", "takedown", "merciless", "pauldrons", "bonus_assault_plus", "splinter", "lifeline",
                                ]
                                },
                        },
            timings: [
                {
                    role: "leader",
                    circleIdx: 0,
                    wait: 50,
                },
                {
                    role: "lieutenant",
                    circleIdx: 0,
                    wait: 54,
                },
                {
                    role: "marksman",
                    circleIdx: 0,
                    wait: 58,
                },
                {
                    role: "recon",
                    circleIdx: 0,
                    wait: 62,
                },
                {
                    role: "grenadier",
                    circleIdx: 0,
                    wait: 66,
                },
                // {
                //     role: () =>
                //         util.weightedRandom([
                //             { type: "lieutenant", weight: 1 },
                //             { type: "marksman", weight: 1 },
                //             { type: "recon", weight: 1 },
                //             { type: "grenadier", weight: 1 },
                //         ]).type,
                //     circleIdx: 0,
                //     wait: 54,
                // },
                {
                    role: "medic",
                    circleIdx: 0,
                    wait: 70,
                },
                {
                    role: "bugler",
                    circleIdx: 0,
                    wait: 74,
                },
                {
                role: () =>
                         util.weightedRandom([
                             { type: "breacher", weight: 1 },
                             { type: "quartermaster", weight: 1 },
                         ]).type,
                     circleIdx: 0,
                     wait: 78,
                },
            ],
        },
        bagSizes: {},
        bleedDamage: 2,
        bleedDamageMult: 1.25,
    },
    lootTable: {
        tier_guns: [
            { name: "famas", count: 1, weight: 0.9 },
            { name: "hk416", count: 1, weight: 4 },
            { name: "mk12", count: 1, weight: 0.1 },
            { name: "pkp", count: 1, weight: 0.005 },
            { name: "m249", count: 1, weight: 0.006 },
            { name: "ak47", count: 1, weight: 2.7 },
            { name: "scar", count: 1, weight: 0.01 },
            { name: "dp28", count: 1, weight: 0.5 },
            { name: "bar", count: 1, weight: 0.05 },
            { name: "mosin", count: 1, weight: 0.05 },
            { name: "m39", count: 1, weight: 0.1 },
            { name: "mp5", count: 1, weight: 10 },
            { name: "mac10", count: 1, weight: 6 },
            { name: "ump9", count: 1, weight: 3 },
            { name: "m870", count: 1, weight: 9 },
            { name: "m1100", count: 1, weight: 6 },
            { name: "mp220", count: 1, weight: 2 },
            { name: "saiga", count: 1, weight: 0.1 },
            { name: "ot38", count: 1, weight: 8 },
            { name: "m9", count: 1, weight: 19 },
            { name: "m93r", count: 1, weight: 5 },
            { name: "glock", count: 1, weight: 7 },
            { name: "deagle", count: 1, weight: 0.05, preload: true },
            { name: "vector", count: 1, weight: 0.01 },
            { name: "sv98", count: 1, weight: 0.01 },
            { name: "spas12", count: 1, weight: 1 },
            { name: "qbb97", count: 1, weight: 0.01 },
            { name: "flare_gun", count: 1, weight: 0.1, preload: true },
            { name: "groza", count: 1, weight: 0.8 },
            { name: "scout_elite", count: 1, weight: 0.1 },
            { name: "vss", count: 1, weight: 0.1 }, // ?
        ],
        tier_toilet: [
            { name: "tier_guns", count: 1, weight: 0.1 },
            { name: "tier_scopes", count: 1, weight: 0.05 },
            { name: "tier_medical", count: 1, weight: 0.6 },
            {
                name: "tier_throwables",
                count: 1,
                weight: 0.05,
            },
            /*{
                name: "tier_faction_outfits",
                count: 1,
                weight: 0.025,
            },*/
        ],
        tier_container: [
            { name: "tier_guns", count: 1, weight: 0.29 },
            { name: "tier_ammo", count: 1, weight: 0.04 },
            { name: "tier_scopes", count: 1, weight: 0.15 },
            { name: "tier_armor", count: 1, weight: 0.1 },
            {
                name: "tier_medical",
                count: 1,
                weight: 0.17,
            },
            {
                name: "tier_throwables",
                count: 1,
                weight: 0.05,
            },
            { name: "tier_packs", count: 1, weight: 0.09 },
            /*{
                name: "tier_faction_outfits",
                count: 1,
                weight: 0.035,
            },*/
        ],
        tier_medical: [
            { name: "bandage", count: 5, weight: 16 },
            { name: "healthkit", count: 1, weight: 4 },
            { name: "soda", count: 1, weight: 15 },
            { name: "painkiller", count: 1, weight: 5 },
            { name: "frag", count: 1, weight: 2 },
        ],
        tier_airdrop_uncommon: [
            { name: "vector", count: 1, weight: 2 },
            { name: "vss", count: 1, weight: 2 },
            { name: "m39", count: 1, weight: 2 },
            { name: "mk12", count: 1, weight: 2 },
            { name: "saiga", count: 1, weight: 2 },
            { name: "scout_elite", count: 1, weight: 2 },
            { name: "bar", count: 1, weight: 2 },
            { name: "scar", count: 1, weight: 1.5 },
            { name: "mosin", count: 1, weight: 1 },
            { name: "qbb97", count: 1, weight: 1 },
            { name: "deagle", count: 1, weight: 1 },
            { name: "ots38_dual", count: 1, weight: 1 },
            { name: "garand", count: 1, weight: 0.5 },
            { name: "sv98", count: 1, weight: 0.5 },
            { name: "m9", count: 1, weight: 0.01 },
        ],
        tier_airdrop_rare: [
            { name: "scorpion", count: 1, weight: 3 },
            { name: "m4a1", count: 1, weight: 3 },
            { name: "grozas", count: 1, weight: 3 },
            { name: "awc", count: 1, weight: 2.25 },
            { name: "garand", count: 1, weight: 2 },
            { name: "ots38_dual", count: 1, weight: 2 },
            { name: "spas16", count: 1, weight: 2 },
            { name: "sv98", count: 1, weight: 2 },
            { name: "p30l_dual", count: 1, weight: 0.3 },
            { name: "deagle_dual", count: 1, weight: 0.3 },
            { name: "pkp", count: 1, weight: 0.1 },
            { name: "m249", count: 1, weight: 0.1 },
        ],
        tier_airdrop_melee: [
            { name: "", count: 1, weight: 2 },
            { name: "tier_katanas", count: 1, weight: 3 },
            { name: "naginata", count: 1, weight: 1 },
            { name: "fireaxe", count: 1, weight: 1 },
            { name: "sledgehammer", count: 1, weight: 1 },
            { name: "pan", count: 1, weight: 0.5 },
        ],
        tier_airdrop_outfits: [
            { name: "", count: 1, weight: 25 },
            {
                name: "outfitGhillie",
                count: 1,
                weight: 0.5,
            },
        ],
        tier_airdrop_scopes: [
            { name: "", count: 1, weight: 12 },
            { name: "4xscope", count: 1, weight: 5 },
            { name: "8xscope", count: 1, weight: 1 },
            { name: "15xscope", count: 1, weight: 0.01 },
        ],
        tier_ammo_crate: [
            { name: "9mm", count: 60, weight: 3 },
            { name: "762mm", count: 60, weight: 3 },
            { name: "556mm", count: 60, weight: 3 },
            { name: "12gauge", count: 10, weight: 3 },
            { name: "50AE", count: 21, weight: 1 },
            { name: "308sub", count: 5, weight: 1 },
        ],
        tier_mansion_floor: [/*{ name: "outfitCamo", count: 1, weight: 1 }*/
                        { name: "tier_world", count: 1, weight: 3 },],
        tier_conch: [/*{ name: "outfitKeyLime", count: 1, weight: 1 }*/
                        { name: "tier_world", count: 1, weight: 3 },
        ],
        tier_chrys_01: [
            /*{
                name: "outfitCarbonFiber",
                count: 1,
                weight: 1,
            },*/
            { name: "tier_world", count: 1, weight: 3 },
        ],
        tier_guns_common_leader: [
            { name: "tier_guns_common_assault", count: 1, weight: 1 },
            { name: "tier_guns_common_sniper", count: 1, weight: 1 },
            { name: "tier_guns_common_scout", count: 1, weight: 1 },
            { name: "tier_guns_common_healer", count: 1, weight: 1 },
            { name: "tier_guns_common_assault", count: 1, weight: 1 },
            { name: "tier_guns_common_tank", count: 1, weight: 1 },
            { name: "tier_guns_rare_assault", count: 1, weight: 0.4 },
            { name: "tier_guns_rare_sniper", count: 1, weight: 0.4 },
            { name: "tier_guns_rare_scout", count: 1, weight: 0.4 },
            { name: "tier_guns_rare_healer", count: 1, weight: 0.4 },
            { name: "tier_guns_rare_assault", count: 1, weight: 0.4 },
            { name: "tier_guns_rare_tank", count: 1, weight: 0.4 },
        ],
        tier_guns_rare_leader: [
            { name: "tier_guns_rare_assault", count: 1, weight: 1 },
            { name: "tier_guns_rare_sniper", count: 1, weight: 1 },
            { name: "tier_guns_rare_scout", count: 1, weight: 1 },
            { name: "tier_guns_rare_healer", count: 1, weight: 1 },
            { name: "tier_guns_rare_assault", count: 1, weight: 1 },
            { name: "tier_guns_rare_tank", count: 1, weight: 1 },
        ],
        tier_guns_rare_last_man: [
            { name: "ntw20", count: 1, weight: 1 },
            { name: "m1928_gold", count: 1, weight: 1 },
        ],
        tier_vault_floor: [{ name: "tier_world", count: 1, weight: 1 }],
        tier_police_floor: [{ name: "tier_world", count: 1, weight: 1 }],
        tier_fragtastic: [{name: "", count: 1, weight: 1}
        ],
        tier_class_crate_mythic: [
            { name: "lifeline", count: 1, weight: 1 },
            { name: "explosive", count: 1, weight: 1 },
            { name: "splinter", count: 1, weight: 1 },
            { name: "chest03_gladiator", count: 1, weight: 1 },
        ],
    },
    mapGen: {
        map: {
            baseWidth: 512,
            baseHeight: 512,
            scale: { small: 1.5, large: 1.5 },
            extension: 112,
            shoreInset: 48,
            grassInset: 18,
            rivers: {
                weights: [
                    { weight: 1, widths: [20] },
                    { weight: 1, widths: [20, 4] },
                    { weight: 1, widths: [20, 8, 4] },
                ],
                smoothness: 0.15,
            },
        },
        places: [
            { name: "Riverside", pos: v2.create(0.51, 0.5) },
            {
                name: "Pineapple",
                pos: v2.create(0.84, 0.18),
            },
            { name: "Tarkhany", pos: v2.create(0.21, 0.79) },
        ],
        bridgeTypes: {
            medium: "bridge_md_structure_01",
            large: "bridge_lg_structure_01",
            xlarge: "bridge_xlg_structure_01",
        },
        customSpawnRules: {
            locationSpawns: [],
            placeSpawns: [],
        },
        densitySpawns: [
            {
                stone_01cb: 350,
                barrel_01: 76,
                silo_01: 8,
                crate_01: 38,
                crate_02f: 5,
                crate_22: 5,
                crate_03: 8,
                bush_01cb: 78,
                tree_01cb: 520, //320
                //tree_08f: 160,
                hedgehog_01: 24,
                container_01: 5,
                container_02: 5,
                container_03: 5,
                container_04: 5,
                shack_01: 7,
                outhouse_01: 5,
                loot_tier_1: 24,
                loot_tier_beach: 4,
                class_shell_01: 100,
            },
        ],
        fixedSpawns: [
            {
                warehouse_01f: 6,
                house_red_01: 4,
                house_red_02: 4,
                barn_01: 4,
                bank_01: 1,
                police_01: 1,
                hut_01: 4,
                hut_02: 1,
                shack_03a: 2,
                shack_03b: 3,
                greenhouse_01: 1,
                cache_01cb: 1,
                cache_02cb: 1,
                cache_07: 1,
                mansion_structure_01: 1,
                bunker_structure_01: { odds: 1 },
                bunker_structure_03: 1,
                bunker_structure_04: 1,
                warehouse_complex_01: 1,
                chest_01: 1,
                chest_03f: 1,
                mil_crate_02: { odds: 1 },
                tree_02: 3,
            },
        ],
        randomSpawns: [],
        spawnReplacements: [
            {
                bush_01: "bush_01cb",
                crate_02: "crate_01",
                stone_01: "stone_01cb",
                stone_03: "stone_03cb",
                tree_01: "tree_01cb",
            },
        ],
        importantSpawns: [
            "river_town_03",
            "police_01",
            "bank_01",
            "mansion_structure_01",
            "warehouse_complex_01",
        ],
    },
    /* STRIP_FROM_PROD_CLIENT:END */
};

export const factionCobalt = util.mergeDeep({}, Main, mapDef) as MapDef;
