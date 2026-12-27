import { GameConfig } from "../../gameConfig";
import type { DeepPartial } from "../../utils/util";
import { v2 } from "../../utils/v2";
import type { MapDef } from "../mapDefs";
import { MapId } from "../types/misc";

// @NOTE: Entries defined as single-element arrays, like fixedSpawns: [{ }],
// are done this way so that util.mergeDeep(...) will function as expected
// when used by derivative maps.
//
// Arrays are not mergeable, so the derived map will always redefine all
// elements if that property is set.


// ─────────────────────────────────────────────────────────────────────────
// ── Goiky ────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────
export const DreamIsland: MapDef = {
    mapId: MapId.DreamIsland,
    desc: {
        name: "Dream Island",
        icon: "img/gui/four.svg",
        buttonCss: "btn-mode-dream-island",
        backgroundImg: "img/main_splash_dream_island.png",
    },
    assets: {
        audio: [{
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
                name: "last_man_assigned_01",
                channel: "ui",
            },
            {
                name: "last_man_assigned_02",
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
            {
                name: "kill_leader_assigned_03",
                channel: "ui",
            },
            {
                name: "xp_drop_01",
                channel: "sfx",
            },
            {
                name: "trick_01",
                channel: "ui",
            },
            {
                name: "trick_02",
                channel: "ui",
            },
            {
                name: "trick_03",
                channel: "ui",
            },
            {
                name: "treat_01",
                channel: "ui",
            },
            {
                name: "coconut_01",
                channel: "sfx",
            },
            {
                name: "tomahawk_01",
                channel: "sfx",
            },
            { name: "oven_control_01", channel: "sfx" },
        ],
        atlases: ["gradient", "loadout", "shared", "main", "dreamIsland"],
    },
    biome: {
        colors: {
            background: 0x20536e,
            water: 0x0096f9,
            waterRipple: 0xb3f0ff,
            beach: 0xcdb35b,
            riverbank: 0x68a76c,
            grass: 0x85c284,
            underground: 0x1b0d03,
            playerSubmerge: 0x007bcc,
            playerGhillie: 0x84c183,
        },
        valueAdjust: 1,
        sound: { riverShore: "sand" },
        particles: { camera: "" },
        tracerColors: {},
        airdrop: {
            planeImg: "map-plane-01.img",
            planeSound: "plane_01",
            airdropImg: "map-chute-01.img",
        },
    },
    gameMode: {
        maxPlayers: 80,
        killLeaderEnabled: true,
        dreamIslandMode: true,
    },
    /* STRIP_FROM_PROD_CLIENT:START */
    gameConfig: {
        planes: {
            timings: [
                {
                    circleIdx: 1,
                    wait: 10,
                    options: { type: GameConfig.Plane.Airdrop },
                },
                {
                    circleIdx: 3,
                    wait: 2,
                    options: { type: GameConfig.Plane.Airdrop },
                },
            ],
            crates: [
                { name: "airdrop_crate_01", weight: 10 },
                { name: "airdrop_crate_02", weight: 1 },
            ],
            crates3: [
                { name: "airdrop_crate_06", weight: 10 },
            ],
        },
        bagSizes: {},
        bleedDamage: 2,
        bleedDamageMult: 1,
    },
    // NOTE: this loot table is not the original one so its not accurate
    // ? are guesses based on statistics
    // ! are uncertain data based on leak
    lootTable: {
        tier_world: [
            { name: "tier_guns", count: 1, weight: 0.39 }, // TODO get more data on this from original
            { name: "tier_melee", count: 1, weight: 0.2 },
            { name: "tier_ammo", count: 1, weight: 0.12 }, // ? (originally 0.04)
            { name: "tier_scopes", count: 1, weight: 0.15 }, // ?
            { name: "tier_armor", count: 1, weight: 0.1 }, // ?
            { name: "tier_medical", count: 1, weight: 0.17 }, // ?
            { name: "tier_throwables", count: 1, weight: 0.05 }, // ?
            { name: "tier_packs", count: 1, weight: 0.09 }, // ?
            { name: "tier_perks", count: 1, weight: 0.02},
        ],
        tier_surviv: [
            { name: "tier_scopes", count: 1, weight: 0.15 }, // TODO get more data on this from original
            { name: "tier_armor", count: 1, weight: 0.1 }, // ?
            { name: "tier_medical", count: 1, weight: 0.17 }, // ?
            { name: "tier_throwables", count: 1, weight: 0.05 }, // ?
            { name: "tier_packs", count: 1, weight: 0.09 }, // ?
        ],
        tier_container: [
            { name: "tier_guns", count: 1, weight: 0.29 },
            { name: "tier_ammo", count: 1, weight: 0.04 },
            { name: "tier_scopes", count: 1, weight: 0.15 },
            { name: "tier_armor", count: 1, weight: 0.1 },
            { name: "tier_medical", count: 1, weight: 0.17 },
            { name: "tier_throwables", count: 1, weight: 0.05 },
            { name: "tier_packs", count: 1, weight: 0.09 },
            { name: "tier_outfits", count: 1, weight: 0.035 }, // !
        ],
        tier_leaf_pile: [
            { name: "tier_ammo", count: 1, weight: 0.2 },
            { name: "tier_scopes", count: 1, weight: 0.2 },
            { name: "tier_armor", count: 1, weight: 0.2 },
            { name: "tier_medical", count: 1, weight: 0.2 },
            { name: "tier_throwables", count: 1, weight: 0.15 },
            { name: "tier_packs", count: 1, weight: 0.05 },
        ],
        tier_soviet: [
            { name: "tier_guns", count: 1, weight: 3 }, // ?
            { name: "tier_armor", count: 1, weight: 2 }, // ?
            { name: "tier_packs", count: 1, weight: 1 }, // ?
        ],
        tier_toilet: [
            { name: "tier_guns", count: 1, weight: 0.1 },
            { name: "tier_scopes", count: 1, weight: 0.05 },
            { name: "tier_medical", count: 1, weight: 0.6 },
            { name: "tier_throwables", count: 1, weight: 0.05 },
            { name: "tier_outfits", count: 1, weight: 0.025 }, // !
        ],
        tier_scopes: [
            { name: "4xscope", count: 1, weight: 10 }, // was 5
            { name: "8xscope", count: 1, weight: 5 }, // ? was 1
            { name: "15xscope", count: 1, weight: 0.2 }, // ? was 0.02
        ],
        tier_armor: [
            { name: "helmet02", count: 1, weight: 12 }, // was 6
            { name: "helmet03", count: 1, weight: 6 }, // was 0.2
            { name: "helmet04", count: 1, weight: 0.8 }, // was 0.01
            { name: "chest02", count: 1, weight: 12 }, // was 6
            { name: "chest03", count: 1, weight: 6 }, // was 0.2
            { name: "chest04", count: 1, weight: 0.8 }, // was 0.01
        ],
        tier_packs: [
            { name: "backpack02", count: 1, weight: 15 }, // was 15, for backpack01
            { name: "backpack03", count: 1, weight: 6 }, // was 6
            { name: "backpack04", count: 1, weight: 0.2 }, // was 0.2
        ],
        tier_medical: [
            { name: "bandage", count: 5, weight: 16 },
            { name: "healthkit", count: 1, weight: 4 },
            { name: "soda", count: 1, weight: 15 },
            { name: "painkiller", count: 1, weight: 5 },
        ],
        tier_throwables: [
            { name: "frag", count: 2, weight: 1 }, // !
            { name: "smoke", count: 1, weight: 1 },
            { name: "coconut", count: 3, weight: 1 },
            { name: "mirv", count: 2, weight: 0.7 },
            { name: "tomahawk", count: 3, weight: 0.5 },
            { name: "strobe", count: 1, weight: 0.35 },
        ],
        tier_ammo: [
            { name: "9mm", count: 60, weight: 3 },
            { name: "762mm", count: 60, weight: 3 },
            { name: "556mm", count: 60, weight: 3 },
            { name: "45acp", count: 60, weight: 3 },
            { name: "12gauge", count: 10, weight: 3 },
            { name: "50AE", count: 21, weight: 1},
            { name: "308sub", count: 5, weight: 1},
            { name: "flare", count: 1, weight: 0.5},
        ],
        tier_ammo_crate: [
            { name: "9mm", count: 60, weight: 3 },
            { name: "762mm", count: 60, weight: 3 },
            { name: "556mm", count: 60, weight: 3 },
            { name: "45acp", count: 60, weight: 3 },
            { name: "12gauge", count: 10, weight: 3 },
            { name: "50AE", count: 21, weight: 1 },
            { name: "308sub", count: 5, weight: 1 },
            { name: "flare", count: 1, weight: 1 },
        ],
        tier_vending_soda: [
            { name: "soda", count: 1, weight: 1 }, // ?
            { name: "tier_ammo", count: 1, weight: 1 }, // ?
        ],
        tier_sv98: [
            { name: "sv98", count: 1, weight: 1 },
            { name: "tac50", count: 1, weight: 0.04 },
        ],
        tier_diamond: [
            { name: "tac50", count: 1, weight: 1 },
            { name: "awc", count: 1, weight: 1 },
            { name: "pkp", count: 1, weight: 1 },
            { name: "m249", count: 1, weight: 1 },
            { name: "spas16", count: 1, weight: 1 },
            { name: "m960", count: 1, weight: 1 },
            { name: "scarssr", count: 1, weight: 1 },
        ],
        tier_scopes_sniper: [
            { name: "4xscope", count: 1, weight: 10 }, // ?
            { name: "8xscope", count: 1, weight: 5 }, // ?
            { name: "15xscope", count: 1, weight: 0.2 }, // ?
        ],
        tier_mansion_floor: [{ name: "outfitCasanova", count: 1, weight: 1 }],
        tier_vault_floor: [{ name: "outfitJester", count: 1, weight: 1 }],
        tier_police_floor: [{ name: "outfitPrisoner", count: 1, weight: 1 }],
        tier_fragtastic: [
            { name: "", count: 1, weight: 1 },
            { name: "outfitFragtastic", count: 1, weight: 0.15 },
        ],
        tier_turkey_outfit: [
            { name: "", count: 1, weight: 1 },
            { name: "outfitTurkey", count: 1, weight: 0.05 },
        ],
        tier_chrys_01: [{ name: "outfitImperial", count: 1, weight: 1 }],
        tier_chrys_02: [{ name: "katana", count: 1, weight: 1 }],
        tier_chrys_03: [
            { name: "2xscope", count: 1, weight: 5 }, // ?
            { name: "4xscope", count: 1, weight: 5 }, // ?
            { name: "8xscope", count: 1, weight: 5 }, // ?
            { name: "15xscope", count: 1, weight: 0.1 }, // ?
        ],
        tier_chrys_case: [
            { name: "", count: 1, weight: 5 }, // ?
            { name: "tier_katanas", count: 1, weight: 3 }, // ?
            { name: "naginata", count: 1, weight: 1 }, // ?
        ],
        tier_crow_case_melee: [{ name: "crowbar", count: 1, weight: 1 }],
        tier_crow_case_skin: [
            { name: "outfitCarbonFiber", count: 1, weight: 1 },
            { name: "outfitDarkGloves", count: 1, weight: 1 },
        ],
        tier_eye_02: [{ name: "stonehammer", count: 1, weight: 1 }],
        tier_eye_block: [
            { name: "m9", count: 1, weight: 1 },
            { name: "m960", count: 1, weight: 1},
            { name: "ots38_dual", count: 1, weight: 1 },
            { name: "flare_gun", count: 1, weight: 1 },
            { name: "colt45", count: 1, weight: 1 },
            { name: "45acp", count: 1, weight: 1 },
            { name: "painkiller", count: 1, weight: 1 },
            { name: "m4a1", count: 1, weight: 1 },
            { name: "m249", count: 1, weight: 1 },
            { name: "awc", count: 1, weight: 1 },
            { name: "pkp", count: 1, weight: 1 },
            { name: "bonus_assault", count: 1, weight: 1},
        ],
        tier_eye_stone: [
            { name: "vector45", count: 1, weight: 1 },
            { name: "45acp", count: 1, weight: 1 },
            { name: "garand", count: 1, weight: 1 },
            { name: "strobe", count: 1, weight: 1 },
            { name: "healthkit", count: 1, weight: 1 },
            { name: "painkiller", count: 1, weight: 1 },
            { name: "m4a1", count: 1, weight: 0.7 },
            { name: "m249", count: 1, weight: 0.2 },
            { name: "scarssr", count: 1, weight: 0.1 },
            { name: "awc", count: 1, weight: 0.1 },
            { name: "pkp", count: 1, weight: 0.1 },
        ],
        tier_jawbreaker: [
            { name: "", count: 1, weight: 5 },
            { name: "15xscope", count: 1, weight: 1 },
            { name: "m249", count: 1, weight: 1 },
            { name: "m960", count: 1, weight: 1 },
            { name: "g11", count: 1, weight: 1 },
            { name: "aras12", count: 1, weight: 0.65 },
            { name: "awc", count: 1, weight: 1 },
            { name: "pkp", count: 1, weight: 1 },
            { name: "backpack04", count: 1, weight: 1},
            { name: "bonus_assault", count: 1, weight: 1},
            { name: "fabricate", count: 1, weight: 1 },
            { name: "flare_gun_webley", count: 1, weight: 0.35 },
            { name: "targeting", count: 1, weight: 0.25},
            { name: "ntw20", count: 1, weight: 0.1 },
        ],
        tier_funny_plant: [
            { name: "targeting", count: 1, weight: 1 },
            { name: "whizzbanger20", count: 1, weight: 1 },
            { name: "chest05", count: 1, weight: 1 },
        ],
        tier_role_helmet: [
            // 50v50
            { name: "helmet03_lt_aged", count: 1, weight: 1 },
            { name: "helmet03_recon_aged", count: 1, weight: 1 },
            { name: "helmet03_marksman_aged", count: 1, weight: 1 },
            { name: "helmet03_grenadier_aged", count: 1, weight: 1 },
            { name: "helmet04_leader_aged", count: 1, weight: 0.35 },

            // Woods
            { name: "helmet03_forest_aged", count: 1, weight: 0.6 },

            // Others
            { name: "helmet04_mailman", count: 1, weight: 0.35 },
        ],
        tier_barn_melee: [{ name: "sledgehammer", count: 1, weight: 1 }],
        tier_chest_04: [
            { name: "p30l", count: 1, weight: 40 }, // ?
            { name: "p30l_dual", count: 1, weight: 1 }, // ?
            { name: "m960", count: 1, weight: 0.1 },
            { name: "m1887_dual", count: 1, weight: 10 },
        ],
        tier_woodaxe: [{ name: "woodaxe", count: 1, weight: 1 }],
        tier_club_melee: [{ name: "machete_taiga", count: 1, weight: 1 }],
        tier_melee: [
            { name: "woodaxe", count: 1, weight: 8 },
            { name: "woodaxe_bloody", count: 1, weight: 8 },
            { name: "fireaxe", count: 1, weight: 6 },
            { name: "tier_katanas", count: 1, weight: 5.5 },
            { name: "naginata", count: 1, weight: 3 },
            { name: "machete_taiga", count: 1, weight: 5.5 },
            { name: "kukri_trad", count: 1, weight: 5.5 },
            { name: "kukri_sniper", count: 1, weight: 5.5 },
            { name: "hook", count: 1, weight: 4 },
            { name: "pan", count: 1, weight: 1 },
            { name: "bonesaw_rusted", count: 1, weight: 1 },
            { name: "bonesaw_healer", count: 1, weight: 1 },
            { name: "crowbar", count: 1, weight: 5.5 },
            { name: "crowbar_recon", count: 1, weight: 5.5 },
            { name: "crowbar_scout", count: 1, weight: 5.5 },
            { name: "spade_assault", count: 1, weight: 5.35 },
            { name: "stonehammer", count: 1, weight: 2.5 },
            { name: "sledgehammer", count: 1, weight: 2.5 },
            { name: "warhammer_tank", count: 1, weight: 1 },
            { name: "iceaxe", count: 1, weight: 3.5 },
            { name: "cutlass", count: 1, weight: 3 },
        ],
        tier_guns: [
            { name: "famas", count: 1, weight: 1.2 },
            { name: "hk416", count: 1, weight: 2 },
            { name: "mk12", count: 1, weight: 1.0 },
            { name: "pkp", count: 1, weight: 0.2 },
            { name: "m249", count: 1, weight: 0.2 },
            { name: "m960", count: 1, weight: 0.2 },
            { name: "ak47", count: 1, weight: 1.5 },
            { name: "scar", count: 1, weight: 0.6 },
            { name: "dp28", count: 1, weight: 0.8 },
            { name: "imbel", count: 1, weight: 0.8 },
            { name: "spas16", count: 1, weight: 0.4 },
            { name: "bar", count: 1, weight: 0.6 },
            { name: "mosin", count: 1, weight: 0.6 },
            { name: "m39", count: 1, weight: 1.0 },
            { name: "mp5", count: 1, weight: 3 },
            { name: "mac10", count: 1, weight: 2 },
            { name: "ump9", count: 1, weight: 1.5 },
            { name: "m870", count: 1, weight: 2.5 },
            { name: "m1100", count: 1, weight: 2 },
            { name: "mp220", count: 1, weight: 1 },
            { name: "saiga", count: 1, weight: 1.0 },
            { name: "ot38", count: 1, weight: 2.5 },
            { name: "m9", count: 1, weight: 5 },
            { name: "m93r", count: 1, weight: 2 },
            { name: "glock", count: 1, weight: 2 },
            { name: "deagle", count: 1, weight: 0.6 },
            { name: "vector", count: 1, weight: 0.6 },
            { name: "sv98", count: 1, weight: 0.6 },
            { name: "spas12", count: 1, weight: 1 },
            { name: "qbb97", count: 1, weight: 0.6 },
            { name: "flare_gun", count: 1, weight: 1.0 }, // !
            { name: "flare_gun_dual", count: 1, weight: 0.1 }, // !
            { name: "groza", count: 1, weight: 1.2 },
            { name: "grozas", count: 1, weight: 1 },
            { name: "scout_elite", count: 1, weight: 1.0 },
            { name: "vss", count: 1, weight: 1.0 }, // !
            { name: "ots38", count: 1, weight: 1.25 },
            { name: "tier_airdrop_rare", count: 1, weight: 0.5 }, // ?
            { name: "tier_airdrop_mythic", count: 1, weight: 0.25 },
            { name: "tier_guns_othermodes", count: 1, weight: 5 },

            // Your original guns
            { name: "firestorm_cannon", count: 1, weight: 0.2 },
            { name: "shak", count: 1, weight: 0.45 },
            { name: "tac50", count: 1, weight: 0.33 },
            { name: "m1887", count: 1, weight: 0.8 },
            { name: "ntw20", count: 1, weight: 0.005 },

        ],
        tier_guns_othermodes: [
            // 45 ACP Guns
            { name: "m1911", count: 1, weight: 10 },
            { name: "m1a1", count: 1, weight: 5 },
            { name: "colt45", count: 1, weight: 5 },
            { name: "model94", count: 1, weight: 5 },
            { name: "mkg45", count: 1, weight: 3.5 },
            { name: "vector45", count: 1, weight: 3.5 },
            //

            // 50v50 Guns
            { name: "an94", count: 1, weight: 1.2 },
            { name: "m1014", count: 1, weight: 2 },

            // Savannah Guns
            { name: "l86", count: 1, weight: 2 },
            { name: "svd", count: 1, weight: 2 },
            { name: "blr", count: 1, weight: 5 },

            // Other
            { name: "potato_cannon", count: 1, weight: 0.4 },
            { name: "potato_smg", count: 1, weight: 0.4 },
            { name: "potato_lmg", count: 1, weight: 0.4 },
        ],
        tier_police: [
            { name: "scar", count: 1, weight: 0.5 },
            { name: "helmet03", count: 1, weight: 0.15 },
            { name: "chest03", count: 1, weight: 0.1 },
            { name: "backpack03", count: 1, weight: 0.25 },
            { name: "scarssr", count: 1, weight: 0.008 },
        ],
        tier_ring_case: [
            { name: "grozas", count: 1, weight: 0.75 }, // ?
            { name: "ots38_dual", count: 1, weight: 0.15 }, // ?
            { name: "pkp", count: 1, weight: 0.1 }, // ?
            { name: "m9", count: 1, weight: 0.01 }, // ?
            { name: "m960", count: 1, weight: 0.1 },
        ],
        tier_chest: [
            { name: "famas", count: 1, weight: 1.15 },
            { name: "hk416", count: 1, weight: 4 },
            { name: "mk12", count: 1, weight: 0.55 },
            { name: "m249", count: 1, weight: 0.07 },
            { name: "ak47", count: 1, weight: 4 },
            { name: "scar", count: 1, weight: 0.27 },
            { name: "dp28", count: 1, weight: 0.55 },
            { name: "bar", count: 1, weight: 0.27 },
            { name: "mosin", count: 1, weight: 0.55 },
            { name: "m39", count: 1, weight: 0.55 },
            { name: "saiga", count: 1, weight: 0.26 },
            { name: "mp220", count: 1, weight: 1.5 },
            { name: "deagle", count: 1, weight: 0.15 },
            { name: "shak", count: 1, weight: 0.07 },
            { name: "vector", count: 1, weight: 0.1 },
            { name: "sv98", count: 1, weight: 0.1 },
            { name: "spas12", count: 1, weight: 1 },
            { name: "groza", count: 1, weight: 1.15 },
            { name: "helmet02", count: 1, weight: 1 },
            { name: "helmet03", count: 1, weight: 0.25 },
            { name: "chest02", count: 1, weight: 1 },
            { name: "chest03", count: 1, weight: 0.25 },
            { name: "4xscope", count: 1, weight: 1.5 },
            { name: "8xscope", count: 1, weight: 0.75 },
        ],
        tier_conch: [
            { name: "outfitAqua", count: 1, weight: 1 },
            { name: "outfitCoral", count: 1, weight: 1 },
        ],
        tier_noir_outfit: [{ name: "outfitNoir", count: 1, weight: 1 }],
        tier_khaki_outfit: [
            { name: "outfitKhaki", count: 1, weight: 20 },
            { name: "outfitParmaPrestige", count: 1, weight: 1 },
        ],
        tier_pirate_melee: [{ name: "hook", count: 1, weight: 1 }],
        tier_hatchet: [
            { name: "vector", count: 1, weight: 0.4 },
            { name: "bar", count: 1, weight: 0.25 },
            { name: "mp220", count: 1, weight: 0.15 },
            { name: "pkp", count: 1, weight: 0.01 },
            { name: "m249", count: 1, weight: 0.01 },
            { name: "m9", count: 1, weight: 0.01 },
        ],
        tier_lmgs: [
            { name: "dp28", count: 1, weight: 2 }, // ?
            { name: "bar", count: 1, weight: 1.5 }, // ?
            { name: "qbb97", count: 1, weight: 0.5 }, // ?
            { name: "m249", count: 1, weight: 0.05 }, // ?
            { name: "pkp", count: 1, weight: 0.05 }, // ?
        ],
        tier_shotguns: [
            { name: "spas12", count: 1, weight: 2 }, // ?
            { name: "mp220", count: 1, weight: 1.5 }, // ?
            { name: "m1100", count: 1, weight: 1 }, // ?
            { name: "m870", count: 1, weight: 1 }, // ?
            { name: "saiga", count: 1, weight: 0.15 }, // ?
            { name: "usas", count: 1, weight: 0.01 }, // ?
        ],
        tier_snipers: [
            { name: "model94", count: 1, weight: 6 }, // ?
            { name: "blr", count: 1, weight: 6 }, // ?
            { name: "scout_elite", count: 1, weight: 3 }, // ?
            { name: "mk12", count: 1, weight: 2 }, // ?
            { name: "m39", count: 1, weight: 2 }, // ?
            { name: "vss", count: 1, weight: 1.5 }, // ?
            { name: "mosin", count: 1, weight: 0.75 }, // ?
            { name: "mkg45", count: 1, weight: 0.75 }, // ?
            { name: "l86", count: 1, weight: 0.75 }, // ?
            { name: "svd", count: 1, weight: 0.75 }, // ?
            { name: "garand", count: 1, weight: 0.45 }, // ?
            { name: "scarssr", count: 1, weight: 0.15 }, // ?
            { name: "awc", count: 1, weight: 0.15 }, // ?
            { name: "sv98", count: 1, weight: 0.1 }, // ?
        ],
        tier_hatchet_melee: [
            { name: "fireaxe", count: 1, weight: 5 }, // ?
            { name: "tier_katanas", count: 1, weight: 3 }, // ?
            { name: "stonehammer", count: 1, weight: 1 }, // ?
        ],
        tier_pavilion: [
            { name: "naginata", count: 1, weight: 2 }, // ?
            { name: "pkp", count: 1, weight: 2 }, // ?
            { name: "dp28", count: 1, weight: 1 }, // ?
            { name: "bar", count: 1, weight: 1 }, // ?
            { name: "m9", count: 1, weight: 0.1 }, // ?
            { name: "m960", count: 1, weight: 1 },
        ],
        tier_safe: [
            { name: "m9", count: 1, weight: 0.01 },
            { name: "fabricate", count: 1, weight: 1 },
            { name: "flak_jacket", count: 1, weight: 1 },
            { name: "explosive", count: 1, weight: 1 },
        ],
        tier_safe_throwables: [
            { name: "", count: 1, weight: 1 },
            { name: "strobe", count: 1, weight: 1 },
        ],
        tier_forest_helmet: [{ name: "helmet03_forest", count: 1, weight: 1 }],
        tier_outfits: [
            { name: "outfitCobaltShell", count: 1, weight: 0.2 }, // ?
            { name: "outfitRed", count: 1, weight: 0.2 }, // ?
            { name: "outfitWhite", count: 1, weight: 0.2 }, // ?
            { name: "outfitKeyLime", count: 1, weight: 0.15 }, // ?
            { name: "outfitWoodland", count: 1, weight: 0.1 }, // ?
            { name: "outfitCarbonFiber", count: 1, weight: 0.1 }, // ?
            { name: "outfitDarkGloves", count: 1, weight: 0.1 }, // ?
            { name: "outfitCamo", count: 1, weight: 0.1 }, // ?
            { name: "outfitGhillie", count: 1, weight: 0.01 }, // ?
        ],
        tier_egg_outfits: [
            { name: "outfitBarrel", count: 1, weight: 1 },
            { name: "outfitWoodBarrel", count: 1, weight: 1 },
            { name: "outfitStone", count: 1, weight: 1 },
            { name: "outfitSpringTree", count: 1, weight: 1 },
            { name: "outfitBush", count: 1, weight: 1 },
            { name: "outfitCrate", count: 1, weight: 1 },
            { name: "outfitTable", count: 1, weight: 1 },
            { name: "outfitSoviet", count: 1, weight: 1 },
            { name: "outfitOven", count: 1, weight: 1 },
            { name: "outfitRefrigerator", count: 1, weight: 1 },
            { name: "outfitVending", count: 1, weight: 1 },
            { name: "outfitToilet", count: 1, weight: 1 },
            { name: "outfitBushRiver", count: 1, weight: 1 },
            { name: "outfitCrab", count: 1, weight: 1 },
        ],
        tier_pirate_outfits: [{ name: "outfitRoyalFortune", count: 1, weight: 1 }],
        tier_islander_outfit: [{ name: "outfitIslander", count: 1, weight: 1 }],
        tier_imperial_outfit: [{ name: "outfitImperial", count: 1, weight: 1 }],
        tier_pineapple_outfit: [{ name: "outfitPineapple", count: 1, weight: 1 }],
        tier_tarkhany_outfit: [{ name: "outfitTarkhany", count: 1, weight: 1 }],
        tier_spetsnaz_outfit: [{ name: "outfitSpetsnaz", count: 1, weight: 1 }],
        tier_lumber_outfit: [{ name: "outfitLumber", count: 1, weight: 1 }],
        tier_verde_outfit: [{ name: "outfitVerde", count: 1, weight: 1 }],
        tier_coconut_outfit: [
            { name: "", count: 1, weight: 19 },
            { name: "outfitCoconut", count: 1, weight: 1 },
        ],
        //
        // Cobalt class pods
        //
        tier_guns_common_scout: [
            { name: "glock_dual", count: 1, weight: 1 },
            { name: "ot38_dual", count: 1, weight: 1 },
            { name: "m93r_dual", count: 1, weight: 1 },
            { name: "deagle", count: 1, weight: 0.2 },
        ],
        tier_guns_common_sniper: [
            { name: "blr", count: 1, weight: 1 },
            { name: "mosin", count: 1, weight: 0.2 },
            { name: "scout_elite", count: 1, weight: 1 },
        ],
        tier_guns_common_healer: [
            { name: "mk12", count: 1, weight: 1 },
            { name: "m39", count: 1, weight: 1 },
            { name: "vss", count: 1, weight: 1 },
        ],
        tier_guns_common_demo: [
            { name: "m870", count: 1, weight: 1 },
            { name: "spas12", count: 1, weight: 0.5 },
            { name: "mp220", count: 1, weight: 1 },
        ],
        tier_guns_common_assault: [
            { name: "hk416", count: 1, weight: 1 },
            { name: "ak47", count: 1, weight: 1 },
            { name: "groza", count: 1, weight: 1 },
            { name: "famas", count: 1, weight: 1 },
        ],
        tier_guns_common_tank: [
            { name: "dp28", count: 1, weight: 1 },
            { name: "qbb97", count: 1, weight: 0.2 },
            { name: "bar", count: 1, weight: 0.5 },
        ],
        tier_guns_rare_scout: [
            { name: "ots38_dual", count: 1, weight: 1 },
            { name: "p30l_dual", count: 1, weight: 0.5 },
            { name: "deagle_dual", count: 1, weight: 0.5 },
        ],
        tier_guns_rare_sniper: [
            { name: "mosin", count: 1, weight: 1 },
            { name: "sv98", count: 1, weight: 0.1 },
            { name: "awc", count: 1, weight: 0.05 },
        ],
        tier_guns_rare_demo: [
            { name: "saiga", count: 1, weight: 1 },
            { name: "usas", count: 1, weight: 0.1 },
            { name: "m1014", count: 1, weight: 0.1 },
        ],
        tier_guns_rare_healer: [
            { name: "svd", count: 1, weight: 1 },
            { name: "l86", count: 1, weight: 1 },
            { name: "garand", count: 1, weight: 0.5 },
            { name: "scarssr", count: 1, weight: 0.05 },
        ],
        tier_guns_rare_assault: [
            { name: "scar", count: 1, weight: 1 },
            { name: "grozas", count: 1, weight: 1 },
            { name: "m4a1", count: 1, weight: 1 },
            { name: "an94", count: 1, weight: 0.5 },
        ],
        tier_guns_rare_tank: [
            { name: "qbb97", count: 1, weight: 1.3 },
            { name: "pkp", count: 1, weight: 0.1 },
            { name: "m249", count: 1, weight: 0.2 },
        ],
        tier_class_crate_mythic: [
            { name: "scavenger_adv", count: 1, weight: 1 },
            { name: "explosive", count: 1, weight: 1 },
            { name: "splinter", count: 1, weight: 1 },
            { name: "ap_rounds", count: 1, weight: 1 },
        ],
        tier_scavenger_adv: [
            //{ name: "m9", count: 1, weight: 1 },
            { name: "tier_perks", count: 1, weight: 1 },
            { name: "ots38_dual", count: 1, weight: 1 },
            { name: "p30l_dual", count: 1, weight: 1 },
            { name: "mk23_dual", count: 1, weight: 1 },
            { name: "saiga", count: 1, weight: 1 },
            { name: "spas16", count: 1, weight: 1 },
            { name: "m1887_dual", count: 1, weight: 1 },
            { name: "usas", count: 1, weight: 1 },
            { name: "deagle_dual", count: 1, weight: 1 },
            { name: "tac50", count: 1, weight: 1 },
            { name: "rsh12", count: 1, weight: 1 },
            { name: "vector", count: 1, weight: 1 },
            { name: "scorpion", count: 1, weight: 1 },
            { name: "m4a1", count: 1, weight: 1 },
            { name: "garand", count: 1, weight: 1 },
            { name: "grozas", count: 1, weight: 1 },
            { name: "flare_gun_webley", count: 1, weight: 1 },
            { name: "awc", count: 1, weight: 1 },
            { name: "scarssr", count: 1, weight: 1 },
            { name: "pkp", count: 1, weight: 1 },
            { name: "m249", count: 1, weight: 1 },
            { name: "m960", count: 1, weight: 1 },
            { name: "m1928", count: 1, weight: 1 },
            { name: "m1928_gold", count: 1, weight: 0.5 },
            { name: "sv98", count: 1, weight: 1 },
            { name: "pan", count: 1, weight: 1 },
            { name: "naginata", count: 1, weight: 1 },
            { name: "bonesaw_healer", count: 1, weight: 1 },
            { name: "8xscope", count: 1, weight: 1 },
            { name: "15xscope", count: 1, weight: 1 },
            { name: "mirv", count: 4, weight: 1 },
            { name: "strobe", count: 2, weight: 1 },
            { name: "tomahawk", count: 6, weight: 1 },
            { name: "outfitGhillie", count: 1, weight: 1 },
            { name: "painkiller", count: 2, weight: 1 },
            { name: "healthkit", count: 1, weight: 1 },
            { name: "helmet04", count: 1, weight: 1 },
            { name: "chest04", count: 1, weight: 1 },
            { name: "backpack04", count: 1, weight: 1 },
        ],
        tier_pirate: [
            { name: "tier_ammo", count: 1, weight: 0.1 },
            { name: "tier_scopes", count: 1, weight: 0.1 },
            { name: "tier_armor", count: 1, weight: 0.05 },
            { name: "tier_medical", count: 1, weight: 0.25 },
            { name: "tier_throwables", count: 1, weight: 0.15 },
            { name: "tier_packs", count: 1, weight: 0.05 },
        ],
        tier_pirate_rare: [
            { name: "m9", count: 1, weight: 0.5 },
            { name: "m4a1", count: 1, weight: 1 },
            { name: "scorpion", count: 1, weight: 1 },
            { name: "scar", count: 1, weight: 1 },
            { name: "flare", count: 1, weight: 1 },
            { name: "garand", count: 1, weight: 0.75 },
            { name: "mosin", count: 1, weight: 0.5 },
            { name: "deagle", count: 1, weight: 1 },
            { name: "saiga", count: 1, weight: 1 },
            { name: "p30l_dual", count: 1, weight: 0.5 },
            { name: "deagle_dual", count: 1, weight: 0.5 },
            { name: "sv98", count: 1, weight: 0.3 },
            { name: "awc", count: 1, weight: 0.3 },
            { name: "m249", count: 1, weight: 0.25 },
        ],
        tier_airdrop_uncommon: [
            { name: "mk12", count: 1, weight: 2.5 },
            { name: "scar", count: 1, weight: 0.75 },
            { name: "bar", count: 1, weight: 1 },
            { name: "mosin", count: 1, weight: 1.5 },
            { name: "m39", count: 1, weight: 2.5 },
            { name: "saiga", count: 1, weight: 1 },
            { name: "deagle", count: 1, weight: 1 },
            { name: "vector", count: 1, weight: 1 },
            { name: "sv98", count: 1, weight: 0.5 },
            { name: "qbb97", count: 1, weight: 1.5 },
            { name: "m9", count: 1, weight: 0.01 },
            { name: "flare_gun", count: 1, weight: 0.5 },
            { name: "scout_elite", count: 1, weight: 2.5 },
            { name: "vss", count: 1, weight: 2.5 }, // !
        ],
        tier_airdrop_rare: [
            { name: "garand", count: 1, weight: 6 },
            { name: "awc", count: 1, weight: 3 },
            { name: "pkp", count: 1, weight: 0.08 },
            { name: "m249", count: 1, weight: 0.1 },
            { name: "m4a1", count: 1, weight: 4 },
            { name: "scorpion", count: 1, weight: 5 }, // ?
        ],
        tier_airdrop_mythic: [
            { name: "usas", count: 1, weight: 1 },
            { name: "scarssr", count: 1, weight: 1 },
            { name: "sv98", count: 1, weight: 1 },
            { name: "p30l_dual", count: 1, weight: 1 },
            { name: "awc", count: 1, weight: 0.75 },
            { name: "pkp", count: 1, weight: 1 },
            { name: "m249", count: 1, weight: 1 },
        ],
        tier_airdrop_legendary: [
            { name: "an94", count: 1, weight: 1 },
            { name: "m1014", count: 1, weight: 1 },
            { name: "spas16", count: 1, weight: 1 },
            { name: "m249", count: 1, weight: 1 },
            { name: "pkp", count: 1, weight: 1 },
            { name: "p30l", count: 1, weight: 1 },
            { name: "usas", count: 1, weight: 1 },
            { name: "ntw20", count: 1, weight: 0.7 },
            { name: "whizzbanger20", count: 1, weight: 0.7 },
        ],
        tier_airdrop_ammo: [
            { name: "9mm", count: 30, weight: 3 },
            { name: "762mm", count: 30, weight: 3 },
            { name: "556mm", count: 30, weight: 3 },
            { name: "45acp", count: 30, weight: 3 },
            { name: "12gauge", count: 5, weight: 3 },
        ],
        tier_airdrop_outfits: [
            { name: "", count: 1, weight: 20 },
            { name: "outfitMeteor", count: 1, weight: 5 }, // !
            { name: "outfitHeaven", count: 1, weight: 1 }, // !
            { name: "outfitGhillie", count: 1, weight: 0.5 },
        ],
        tier_airdrop_throwables: [
            { name: "frag", count: 2, weight: 1 },
            { name: "mirv", count: 2, weight: 0.5 },
            { name: "strobe", count: 1, weight: 0.5 },
            { name: "coconut", count: 5, weight: 0.5 },
            { name: "tomahawk", count: 4, weight: 0.35 },
        ],
        tier_airdrop_melee: [
            { name: "", count: 1, weight: 19 },
            { name: "pan", count: 1, weight: 1 },
        ],
        tier_airdrop_armor: [
            { name: "helmet03", count: 1, weight: 1 },
            { name: "chest03", count: 1, weight: 1 },
            { name: "backpack03", count: 1, weight: 1 },
            { name: "helmet04", count: 1, weight: 0.6 },
            { name: "chest04", count: 1, weight: 0.6 },
            { name: "backpack04", count: 1, weight: 0.6 },
            { name: "tier_role_helmet", count: 1, weight: 0.45 },
            { name: "chest03_gladiator", count: 1, weight: 0.45 },
        ],
        tier_airdrop_scopes: [
            { name: "", count: 1, weight: 24 }, // ?
            { name: "4xscope", count: 1, weight: 5 }, // ?
            { name: "8xscope", count: 1, weight: 1 }, // ?
            { name: "15xscope", count: 1, weight: 0.02 }, // ?
        ],
        tier_katanas: [
            { name: "katana", count: 1, weight: 4 }, // ?
            { name: "katana_rusted", count: 1, weight: 4 }, // ?
            { name: "katana_orchid", count: 1, weight: 1 }, // ?
        ],
        tier_stonehammer: [{ name: "stonehammer", count: 1, weight: 1 }],
        tier_saloon: [
            { name: "vector45", count: 1, weight: 1 },
            { name: "mkg45", count: 1, weight: 1 },
        ],
        tier_cattle_crate: [
            { name: "m1a1", count: 1, weight: 1 },
            { name: "model94", count: 1, weight: 1 },
            { name: "colt45", count: 1, weight: 1 },
            { name: "outfitVerde", count: 1, weight: 0.1 },
            { name: "outfitDesertCamo", count: 1, weight: 0.3 },
        ],
        tier_cloud_02: [
            { name: "", count: 1, weight: 1 },
            { name: "outfitWheat", count: 1, weight: 0.3 },
        ],
        tier_xp_uncommon: [
            { name: "xp_book_tallow", count: 1, weight: 1 },
            { name: "xp_book_greene", count: 1, weight: 1 },
            { name: "xp_book_parma", count: 1, weight: 1 },
            { name: "xp_book_nevelskoy", count: 1, weight: 1 },
            { name: "xp_book_rinzo", count: 1, weight: 1 },
            { name: "xp_book_kuga", count: 1, weight: 1 },
        ],
        tier_xp_rare: [
            { name: "xp_glasses", count: 1, weight: 0.1 },
            { name: "xp_compass", count: 1, weight: 0.1 },
            { name: "xp_stump", count: 1, weight: 0.1 },
            { name: "xp_bone", count: 1, weight: 0.1 },
        ],
        tier_xp_mythic: [{ name: "xp_donut", count: 1, weight: 0.01 }],
        // xp and halloween perks guessed with no base on real data!
        tier_fruit_xp: [
            { name: "", count: 1, weight: 40 },
            /* commented until we have a pass so the xp artifacts do something
            { name: "tier_xp_uncommon", count: 1, weight: 1 },
            { name: "tier_xp_rare", count: 1, weight: 0.1 },
            { name: "tier_xp_mythic", count: 1, weight: 0.001 },
            */
        ],
        tier_airdrop_xp: [
            { name: "", count: 1, weight: 15 },
            /*
            { name: "tier_xp_uncommon", count: 1, weight: 1 },
            { name: "tier_xp_rare", count: 1, weight: 0.1 },
            { name: "tier_xp_mythic", count: 1, weight: 0.001 },
            */
        ],
        tier_halloween_mystery_perks: [
            { name: "trick_nothing", count: 1, weight: 1 },
            { name: "trick_size", count: 1, weight: 1 },
            { name: "trick_m9", count: 1, weight: 1 },
            { name: "trick_ot38", count: 1, weight: 1 },
            { name: "trick_chatty", count: 1, weight: 1 },
            { name: "trick_drain", count: 1, weight: 1 },

            { name: "treat_9mm", count: 1, weight: 1 },
            { name: "treat_12g", count: 1, weight: 1 },
            { name: "treat_556", count: 1, weight: 1 },
            { name: "treat_762", count: 1, weight: 1 },
            { name: "treat_super", count: 1, weight: 0.1 },
        ],
        tier_faction_outfits: [
            { name: "outfitVerde", count: 1, weight: 1 },
            { name: "outfitWoodland", count: 1, weight: 1 },
            { name: "outfitKeyLime", count: 1, weight: 1 },
            { name: "outfitWhite", count: 1, weight: 1 },
            { name: "outfitCarbonFiber", count: 1, weight: 1 },
            { name: "outfitDarkGloves", count: 1, weight: 1 },
            { name: "outfitCamo", count: 1, weight: 1 },
        ],
        tier_airdrop_faction_outfits: [{ name: "outfitGhillie", count: 1, weight: 1 }],
        tier_airdrop_faction_melee: [{ name: "pan", count: 1, weight: 1 }],
        tier_perks: [
            { name: "firepower", count: 1, weight: 1 },
            { name: "windwalk", count: 1, weight: 1 },
            { name: "endless_ammo", count: 1, weight: 1 },
            { name: "steelskin", count: 1, weight: 1 },
            { name: "splinter", count: 1, weight: 1 },
            { name: "small_arms", count: 1, weight: 1 },
            { name: "takedown", count: 1, weight: 1 },
            { name: "field_medic", count: 1, weight: 1 },
            { name: "tree_climbing", count: 1, weight: 1 },
            { name: "scavenger", count: 1, weight: 1 },
            { name: "chambered", count: 1, weight: 1 },
            { name: "martyrdom", count: 1, weight: 1 },
            { name: "self_revive", count: 1, weight: 1 },
            { name: "bonus_9mm", count: 1, weight: 1 },
            { name: "bonus_45", count: 1, weight: 1 },
            { name: "bonus_762", count: 1, weight: 1},
            { name: "bonus_556", count: 1, weight: 1},
            { name: "bonus_12g", count: 1, weight: 1},
            { name: "high_velocity", count: 1, weight: 1 },
            { name: "bonus_assault", count: 1, weight: 1 },
            { name: "flak_jacket", count: 1, weight: 1 },
            { name: "fabricate", count: 1, weight: 1 },
            { name: "broken_arrow", count: 1, weight: 1 },
            { name: "arbalest", count: 1, weight: 1},
            { name: "trickshot", count: 1, weight: 1},
            { name: "overdose", count: 1, weight: 1},
            { name: "watchtower", count: 1, weight: 1},
            { name: "speedloader", count: 1, weight: 1},
            { name: "unyielding", count: 1, weight: 1 },
            { name: "recycler_rounds", count: 1, weight: 1 },
        ],
        tier_perks_2:[        
            { name: "", count: 1, weight: 24 },
            { name: "trigger_happy", count: 1, weight: 1},
            { name: "savagery", count: 1, weight: 1},
            { name: "explosive", count: 1, weight: 1 },
            { name: "aoe_heal", count: 1, weight: 1 },
            { name: "inspiration", count: 1, weight: 1 },
            { name: "targeting", count: 1, weight: 0.1 },
            { name: "ap_rounds", count: 1, weight: 1 },
            { name: "scavenger_adv", count: 1, weight: 0.75 },
            { name: "merciless", count: 1, weight: 1 },
        ],
        tier_potato_perks: [
            { name: "", count: 1, weight: 25 },
            { name: "tier_perks", count: 1, weight: 1 },
            { name: "tier_perks_2", count: 1, weight: 1 },
        ],
        tier_airdrop_potato: [
            { name: "potato_cannon", count: 1, weight: 1 },
            { name: "potato_smg", count: 1, weight: 1 },
            { name: "potato_lmg", count: 1, weight: 1 },
        ],
        tier_dev_guns: [
            { name: "m1100", count: 1, weight: 11 },
            { name: "m9", count: 1, weight: 9 },
            { name: "m1911", count: 1, weight: 3 },
            { name: "garand", count: 1, weight: 1 },
            { name: "m9_cursed", count: 1, weight: 0.1 },
        ],
        tier_dev_melee: [
            { name: "bowie_frontier", count: 1, weight: 1 },
            { name: "bowie_vintage", count: 1, weight: 1 },
            { name: "huntsman_burnished", count: 1, weight: 1 },
            { name: "huntsman_rugged", count: 1, weight: 1 },
            { name: "bayonet_woodland", count: 1, weight: 1 },
            { name: "bayonet_rugged", count: 1, weight: 1 },
            { name: "karambit_drowned", count: 1, weight: 1 },
            { name: "karambit_prismatic", count: 1, weight: 1 },
        ],
        tier_tree_cache: [
            { name: "mosin", count: 1, weight: 0.25 },
            { name: "model94", count: 1, weight: 0.17 },
            { name: "sv98", count: 1, weight: 0.25 },
            { name: "scout_elite", count: 1, weight: 0.17 },
            { name: "blr", count: 1, weight: 0.1 },
            { name: "tac50", count: 1, weight: 0.12 },
            { name: "awc", count: 1, weight: 0.06 },
            { name: "awc_winter", count: 1, weight: 0.02 },
        ],
        tier_knives: [],
    },
    mapGen: {
        map: {
            baseWidth: 512,
            baseHeight: 512,
            scale: { small: 1.35, large: 1.5 },
            extension: 112,
            shoreInset: 48,
            grassInset: 18,
            rivers: {
                lakes: [],
                weights: [
                    /*{ weight: 0.1, widths: [4] },
                    { weight: 0.15, widths: [8] },
                    { weight: 0.25, widths: [8, 4] },
                    { weight: 0.21, widths: [16] },
                    { weight: 0.09, widths: [16, 8] },
                    { weight: 0.2, widths: [16, 8, 4] },
                    {
                        weight: 1e-4,
                        widths: [16, 16, 8, 6, 4],
                    },*/
                    { weight: 0.1, widths: [20, 20, 10, 10, 8] },
                ],
                smoothness: 0.45,
                spawnCabins: false,
                masks: [],
            },
        },
        places: [
            {
                name: "Goiky",
                pos: v2.create(0.5, 0.45),
            },
            {
                name: "Bottomless Pit",
                pos: v2.create(0.53, 0.64),
            },
            {
                name: "Band Land",
                pos: v2.create(0.84, 0.18),
            },
            {
                name: "Birdhouse",
                pos: v2.create(0.15, 0.18),
            },
            {
                name: "Pristine Park",
                pos: v2.create(0.25, 0.42),
            },
            {
                name: "Glassroad",
                pos: v2.create(0.81, 0.85),
            },
            {
                name: "Yeast Cake",
                pos: v2.create(0.21, 0.79),
            },
            {
                name: "Evil Forest",
                pos: v2.create(0.73, 0.47),
            },
            {
                name: "So-Haspital",
                pos: v2.create(0.53, 0.25),
            },
        ],
        bridgeTypes: {
            medium: "bridge_md_structure_01",
            large: "bridge_lg_structure_01",
            xlarge: "",
        },
        customSpawnRules: {
            locationSpawns: [
                /*{
                    type: "club_complex_01",
                    pos: v2.create(0.5, 0.5),
                    rad: 150,
                    retryOnFailure: true,
                },*/
            ],
            placeSpawns: [
                /*"warehouse_01", 
                "house_red_01", 
                "house_red_02", 
                "barn_01"*/],
        },
        densitySpawns: [
            {
                //stone_01: 350,
                barrel_01: 76,
                jawbreaker_01: 18,
                crate_01: 80,
                crate_23di: 10,
                crate_03: 8,
                bush_01: 78,
                cache_06: 12,
                tree_01di: 420,
                tree_13: 30,
                hedgehog_01: 24,
                container_01: 5,
                container_02: 5,
                container_03: 5,
                container_04: 5,
                shack_01: 7,
                outhouse_01: 5,
                loot_tier_1: 48,
                loot_tier_beach: 16,
            },
        ],
        fixedSpawns: [
            {
                // small is spawn count for solos and duos, large is spawn count for squads
                /*warehouse_01: { small: 1, large: 2 },
                warehouse_03: 1,
                house_red_01: { small: 3, large: 4 },
                house_red_02: { small: 3, large: 4 },
                barn_01: { small: 1, large: 3 },
                barn_02: 1,
                hut_01: 3,
                hut_02: 1, // spas hut
                hut_03: 1, // scout hut
                shack_03a: 2,
                shack_03b: { small: 2, large: 3 },
                greenhouse_01: 1,
                cache_01: 1,
                cache_07: 1,
                bunker_structure_01: { odds: 0.05 },
                bunker_structure_02: 1,
                bunker_structure_03: 1,
                bunker_structure_04: 1,
                bunker_structure_05: 1,
                warehouse_complex_01: 1,
                chest_01: 1,
                chest_03: { odds: 0.2 },
                mil_crate_02: { odds: 0.25 },
                tree_02: 3,
                teahouse_complex_01su: {
                    small: 1,
                    large: 2,
                },
                stone_04: 1,*/

                cache_02di: 1, // mosin tree
                outhouse_complex: 4
            },
        ],
        randomSpawns: [
            /*{
                spawns: ["mansion_structure_01", "police_01", "bank_01"],
                choose: 2,
            },*/
        ],
        spawnReplacements: [{}],
        importantSpawns: ["club_complex_01"],
    },
    /* STRIP_FROM_PROD_CLIENT:END */
};


// ─────────────────────────────────────────────────────────────────────────
// ── Yoyleland ────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────
export const DreamIslandYoyleland: MapDef = {
    mapId: MapId.DreamIsland,
    desc: {
        name: "Dream Island (Yoyleland)",
        icon: "img/gui/four.svg",
        buttonCss: "btn-mode-dream-island",
        backgroundImg: "img/main_splash_dream_island.png",
    },
    assets: {
        audio: DreamIsland.assets.audio,
        atlases: ["gradient", "loadout", "shared", "main", "dreamIsland"],
    },
    biome: {
        colors: {
            background: 0x20536e,
            water: 0x2c529b, //0x0096f9
            waterRipple: 0x5f81c2, //0xb3f0ff
            beach: 0x9e6890, //0xcdb35b,
            riverbank: 0x4a414d, //0x2d292e,
            grass: 0x7d3483, //0x954992 //0x4b0053
            underground: 0x1b0d03,
            playerSubmerge: 0x007bcc,
            playerGhillie: 0x84c183,
        },
        valueAdjust: 1,
        sound: { riverShore: "stone" },
        particles: { camera: "" },
        tracerColors: {},
        airdrop: {
            planeImg: "map-plane-01.img",
            planeSound: "plane_01",
            airdropImg: "map-chute-01.img",
        },
    },
    gameMode: {
        maxPlayers: 80,
        killLeaderEnabled: true,
        dreamIslandMode: true,
    },
    /* STRIP_FROM_PROD_CLIENT:START */
    gameConfig: {
        planes: {
            timings: [
                {
                    circleIdx: 1,
                    wait: 10,
                    options: { type: GameConfig.Plane.Airdrop },
                },
                {
                    circleIdx: 3,
                    wait: 2,
                    options: { type: GameConfig.Plane.Airdrop },
                },
            ],
            crates: [
                { name: "airdrop_crate_01", weight: 10 },
                { name: "airdrop_crate_02", weight: 1 },
            ],
        },
        bagSizes: {},
        bleedDamage: 2,
        bleedDamageMult: 1,
    },
    
    lootTable: DreamIsland.lootTable,
    mapGen: {
        map: {
            baseWidth: 512,
            baseHeight: 512,
            scale: { small: 1.35, large: 1.5 },
            extension: 112,
            shoreInset: 48,
            grassInset: 18,
            rivers: {
                lakes: [],
                weights: [
                    /*{ weight: 0.1, widths: [4] },
                    { weight: 0.15, widths: [8] },
                    { weight: 0.25, widths: [8, 4] },
                    { weight: 0.21, widths: [16] },
                    { weight: 0.09, widths: [16, 8] },
                    { weight: 0.2, widths: [16, 8, 4] },
                    {
                        weight: 1e-4,
                        widths: [16, 16, 8, 6, 4],
                    },*/
                    { weight: 0.1, widths: [2, 3] },
                ],
                smoothness: 0.45,
                spawnCabins: false,
                masks: [],
            },
        },
        places: [
            {
                name: "Yoylecity",
                pos: v2.create(0.5, 0.45),
            },
            {
                name: "Leafy Hideaway",
                pos: v2.create(0.53, 0.64),
            },
            {
                name: "Yoylite Mines",
                pos: v2.create(0.25, 0.42),
            },
            {
                name: "Yoyle Coasts",
                pos: v2.create(0.21, 0.79),
            },
            {
                name: "Funny Plant",
                pos: v2.create(0.76, 0.3),
                dontSpawnObjects: true,
            },
            {
                name: "Yoyleland",
                pos: v2.create(0.53, 0.25),
            },
        ],
        bridgeTypes: {
            medium: "bridge_md_structure_01",
            large: "bridge_lg_structure_01",
            xlarge: "",
        },
        customSpawnRules: {
            locationSpawns: [
                {
                    type: "funny_plant",
                    pos: v2.create(0.76, 0.69),
                    rad: 10,
                    retryOnFailure: true,
                },
            ],
            placeSpawns: [
                /*"warehouse_01", 
                "house_red_01", 
                "house_red_02", 
                "barn_01"*/],
        },
        densitySpawns: [
            {
                stone_01: 125,
                barrel_01: 76,
                jawbreaker_01: 18,
                crate_01: 80,
                crate_23di: 10,
                crate_03: 8,
                bush_07di: 128,
                bush_08di: 78,
                cache_06: 12,
                //tree_01di: 420,
                tree_13: 30,
                hedgehog_01: 24,
                //container_01: 5,
                //container_02: 5,
                //container_03: 5,
                //container_04: 5,
                shack_01: 7,
                outhouse_01: 8,
                loot_tier_1: 48,
                loot_tier_beach: 16,
            },
        ],
        fixedSpawns: [
            {
                // small is spawn count for solos and duos, large is spawn count for squads
                /*warehouse_01: { small: 1, large: 2 },
                warehouse_03: 1,
                house_red_01: { small: 3, large: 4 },
                house_red_02: { small: 3, large: 4 },
                barn_01: { small: 1, large: 3 },
                barn_02: 1,
                hut_01: 3,
                hut_02: 1, // spas hut
                hut_03: 1, // scout hut
                shack_03a: 2,
                shack_03b: { small: 2, large: 3 },
                greenhouse_01: 1,
                cache_01: 1,
                cache_07: 1,
                bunker_structure_01: { odds: 0.05 },
                bunker_structure_02: 1,
                bunker_structure_03: 1,
                bunker_structure_04: 1,
                bunker_structure_05: 1,
                warehouse_complex_01: 1,
                chest_01: 1,
                chest_03: { odds: 0.2 },
                mil_crate_02: { odds: 0.25 },
                tree_02: 3,
                teahouse_complex_01su: {
                    small: 1,
                    large: 2,
                },
                stone_04: 1,*/

                cache_02di: 1, // mosin tree
            },
        ],
        randomSpawns: [
            /*{
                spawns: ["mansion_structure_01", "police_01", "bank_01"],
                choose: 2,
            },*/
        ],
        spawnReplacements: [{bush_07: "bush_07di",}],
        importantSpawns: ["club_complex_01"],
    },
    /* STRIP_FROM_PROD_CLIENT:END */
};

// ─────────────────────────────────────────────────────────────────────────
// ── Pillary Ruins ────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────
export const DreamIslandRuins: MapDef = {
    mapId: MapId.DreamIsland,
    desc: {
        name: "Dream Island (Ruins)",
        icon: "img/gui/four.svg",
        buttonCss: "btn-mode-dream-island",
        backgroundImg: "img/main_splash_dream_island.png",
    },
    assets: {
        audio: DreamIsland.assets.audio,
        atlases: ["gradient", "loadout", "shared", "main", "dreamIsland"],
    },
    biome: {
        colors: {
            background: 0x20536e,
            water: 0x0096f9,
            waterRipple: 0xb3f0ff,
            beach: 0xcdb35b,
            riverbank: 0x68a76c,
            grass: 0xa4d05d,
            underground: 0x1b0d03,
            playerSubmerge: 0x007bcc,
            playerGhillie: 0x84c183,
        },
        valueAdjust: 1,
        sound: { riverShore: "sand" },
        particles: { camera: "" },
        tracerColors: {},
        airdrop: {
            planeImg: "map-plane-01.img",
            planeSound: "plane_01",
            airdropImg: "map-chute-01.img",
        },
    },
    gameMode: {
        maxPlayers: 80,
        killLeaderEnabled: true,
        dreamIslandMode: true,
    },
    /* STRIP_FROM_PROD_CLIENT:START */
    gameConfig: {
        planes: {
            timings: [
                {
                    circleIdx: 1,
                    wait: 10,
                    options: { type: GameConfig.Plane.Airdrop },
                },
                {
                    circleIdx: 3,
                    wait: 2,
                    options: { type: GameConfig.Plane.Airdrop },
                },
            ],
            crates: [
                { name: "airdrop_crate_01", weight: 10 },
                { name: "airdrop_crate_02", weight: 1 },
            ],
        },
        bagSizes: {},
        bleedDamage: 2,
        bleedDamageMult: 1,
    },
    // NOTE: this loot table is not the original one so its not accurate
    // ? are guesses based on statistics
    // ! are uncertain data based on leak
    lootTable: DreamIsland.lootTable,
    mapGen: {
        map: {
            baseWidth: 512,
            baseHeight: 512,
            scale: { small: 1.5, large: 1.65 },
            extension: 112,
            shoreInset: 48,
            grassInset: 18,
            rivers: {
                lakes: [],
                weights: [
                    /*{ weight: 0.1, widths: [4] },
                    { weight: 0.15, widths: [8] },
                    { weight: 0.25, widths: [8, 4] },
                    { weight: 0.21, widths: [16] },
                    { weight: 0.09, widths: [16, 8] },
                    { weight: 0.2, widths: [16, 8, 4] },
                    {
                        weight: 1e-4,
                        widths: [16, 16, 8, 6, 4],
                    },*/
                    { weight: 0.1, widths: [] },
                ],
                smoothness: 0.45,
                spawnCabins: false,
                masks: [],
            },
        },
        places: [
            {
                name: "The Ruins",
                pos: v2.create(0.5, 0.45),
            },
            {
                name: "Bottomless Pit",
                pos: v2.create(0.53, 0.64),
            },
            {
                name: "Band Land",
                pos: v2.create(0.84, 0.18),
            },
            {
                name: "Birdhouse",
                pos: v2.create(0.15, 0.18),
            },
            {
                name: "Pristine Park",
                pos: v2.create(0.25, 0.42),
            },
            {
                name: "Glassroad",
                pos: v2.create(0.81, 0.85),
            },
            {
                name: "Yeast Cake",
                pos: v2.create(0.21, 0.79),
            },
            {
                name: "Evil Forest",
                pos: v2.create(0.73, 0.47),
            },
            {
                name: "So-Haspital",
                pos: v2.create(0.53, 0.25),
            },
        ],
        bridgeTypes: {
            medium: "bridge_md_structure_01",
            large: "bridge_lg_structure_01",
            xlarge: "",
        },
        customSpawnRules: {
            locationSpawns: [
                /*{
                    type: "club_complex_01",
                    pos: v2.create(0.5, 0.5),
                    rad: 150,
                    retryOnFailure: true,
                },*/
            ],
            placeSpawns: [
                /*"warehouse_01", 
                "house_red_01", 
                "house_red_02", 
                "barn_01"*/],
        },
        densitySpawns: [
            {
                //stone_01: 350,
                barrel_01: 76,
                jawbreaker_01: 18,
                crate_01: 80,
                crate_23di: 10,
                crate_03: 8,
                bush_01: 78,
                cache_06: 12,
                tree_01di: 420,
                tree_13: 30,
                hedgehog_01: 24,
                container_01: 5,
                container_02: 5,
                container_03: 5,
                container_04: 5,
                shack_01: 7,
                outhouse_01: 5,
                loot_tier_1: 48,
                loot_tier_beach: 16,
            },
        ],
        fixedSpawns: [
            {
                // small is spawn count for solos and duos, large is spawn count for squads
                /*warehouse_01: { small: 1, large: 2 },
                warehouse_03: 1,
                house_red_01: { small: 3, large: 4 },
                house_red_02: { small: 3, large: 4 },
                barn_01: { small: 1, large: 3 },
                barn_02: 1,
                hut_01: 3,
                hut_02: 1, // spas hut
                hut_03: 1, // scout hut
                shack_03a: 2,
                shack_03b: { small: 2, large: 3 },
                greenhouse_01: 1,
                cache_01: 1,
                cache_07: 1,
                bunker_structure_01: { odds: 0.05 },
                bunker_structure_02: 1,
                bunker_structure_03: 1,
                bunker_structure_04: 1,
                bunker_structure_05: 1,
                warehouse_complex_01: 1,
                chest_01: 1,
                chest_03: { odds: 0.2 },
                mil_crate_02: { odds: 0.25 },
                tree_02: 3,
                teahouse_complex_01su: {
                    small: 1,
                    large: 2,
                },
                stone_04: 1,*/

                cache_02di: 1, // mosin tree
                outhouse_complex: 4
            },
        ],
        randomSpawns: [
            /*{
                spawns: ["mansion_structure_01", "police_01", "bank_01"],
                choose: 2,
            },*/
        ],
        spawnReplacements: [{}],
        importantSpawns: ["club_complex_01"],
    },
    /* STRIP_FROM_PROD_CLIENT:END */
};

export type PartialMapDef = DeepPartial<MapDef>;
