export const PerkProperties = {
    leadership: {
        minBoost: 100,
        scale: 0.25,
    },
    assume_leadership: {
        minBoost: 50,
        scale: 0.15,
    },
    steelskin: {
        scale: 0.4,
        damageReduction: 0.45,
    },
    stainlesssteelskin: {
        scale: 0.45,
        damageReduction: 0.75,
        explosionDamageReduction: 0.85,
    },
    last_man_steelskin: {
        scale: 0.45,
        damageReduction: 0.75,
        explosionDamageReduction: 0.85,
    },
    pauldrons: {
        scale: 0.15,
        damageReduction: 0.25,
        meleeBonusDamageMult: 1.35,
    },
    flak_jacket: {
        scale: 0.1,
        damageReduction: 0.1,
        explosionDamageReduction: 0.9,
    },
    small_arms: {
        scale: -0.25,
    },
    splinter: {
        mainDamageMult: 0.6,
        splitsDamageMult: 0.5,
    },
    party_trick: {
        projAmountAdded: 1,
    },
    ap_rounds: {
        armorPenetration: 0.8,
        obstacleMult: 1.5,
    },
    trick_size: {
        scale: 0.25,
    },
    final_bugle: {
        scaleOnDeath: 0.2,
    },
    broken_arrow: {
        bonusAirstrikes: 2,
    },
    fabricate: {
        refillInterval: 12, // means refill every x seconds
        giveInterval: 0.08, // interval between each grenade being given until the backpack is full
    },
    ammo_supplier: {
        refillInterval: 9, // means refill every x seconds
        giveInterval: 9, // interval between each grenade being given until the backpack is full
    },
    gotw: {
        scale: 0.2,
        healthRegen: 1, // per second
        speedBoost: 2.2,
    },
    gotw_di: {
        healthRegen: 1, // per second
        speedBoost: 2,
    },
    field_medic: {
        speedBoost: 1.4,
    },
    combat_stims: {
        bonusDamageMult: 1.12,
        healPercent: 0.06,
    },
    bonushp_stims: {
        bonusHealMult: 0.33,
        damageReduction: 0.33,
    },
    self_revive: {
        bonusHealth: 16,
        bonusBoost: 20,
    },
    tree_climbing: {
        waterSpeedBoost: 2,
    },
    bonus_9mm: {
        spreadMul: 1.1,
        speedMult: 1.25,
        distanceMult: 1.25,
    },
    bonus_762: {
        spreadMul: 0.65,
        speedMult: 1.35,
        distanceMult: 1.35,
        firerateMult: 1.1
    },
    bonus_556: {
        spreadMul: 1.3,
        distanceMult: 1.25,
        firerateMult: 0.88
    },
    bonus_45: {
        speedMul: 1.18,
        distanceMult: 0.8,
        firerateMult: 0.8
    },
    bonus_12g: {
        spreadMul: 1.15,
        pelletsMult: 0.5,
        distanceMult: 0.75
    },
    bonus_assault_plus: {
        speedMul: 1.12,
        spreadMul: 0.85,
        distanceMult: 0.85,
        firerateMult: 0.9,
    },
    rare_potato: {
        quality: 1,
    },
    reinforcement: {
        reductionMult: 1.25,
    },
    potatoskin: {
        scale: 0.325,
        damageReduction: 0.4,
        quality: 1,
    },
    high_velocity: {
        speedMult: 1.4,
        distanceMult: 1.3,
    },
    targeting: {
        damageMultPerPerk: 0.05,
    },
    totd: {
        minBoost: 25,
        healthRegen: 1,
    },
    arbalest: {
        flatStr: 65,
        velMult: 1.5,
    },
    amped_explosives: {
        throwableRangeMult: 1.75,
        throwableSpeedMult: 2,
        shrapnelCountMult: 2,
        shrapnelDamageMult: 1.5,
        shrapnelSpeedMult: 1.4,
    },
    thaumiel_rounds: {
        mainDamageMult: 1,
        splitsDamageMult: 1,
        ammoBonusDamageMult: 1.35,
        speedMult: 1.8,
        distanceMult: 1.6,
        armorPenetration: 0.5,
    },
    bonus_assault: {
        ammoBonusDamageMult: 1.08,
        speedMult: 1.1,
    },
    overdose: {
        boostSpeedMult: 1.5,
        healthRegen: 1.5,
        decayMult: 3,
    },
    savagery: {
        obstacleDamageMult: 1.5,
    },
    watchtower: {
        scale: 0.3,
        damageReduction: 0.15,
    },
    sightseer: {
        scopeMult: 1.3
    },
    speedloader: {
        durationMult: 0.8,
    },
    megaphone: {
        rangeMult: 3.5,
        durationMult: 2,
    },
    recycler_rounds: {
        ammoPercentage: 0.33,
    },
    patch_notes: {
        // Monday
        damageReduction: 0.25,

        // Tuesday
        distanceMult: 1.35,

        // Wednesday
        ammoBonusDamageMult: 1.1,

        // Thursday
        spreadMul: 0.7,

        // Friday
        speedBoost: 3.2,

        // Saturday
        firerateMult: 0.8,

        // Sunday
        healthRegen: 2,

    },
    lifeline: {
        decayMult: 0.75, // Adrenaline decay multiplier
        conversionRate: 2, // How much adrenaline used per health
    },
    // map of ammo type to perk that boosts that ammo
    ammoBonuses: {
        "9mm": ["treat_9mm", "bonus_9mm"],
        "762mm": ["treat_762", "bonus_762"],
        "556mm": ["treat_556", "bonus_556"],
        "12gauge": ["treat_12g", "bonus_12g"],
        "45acp": ["bonus_45"],
    } as Record<string, string[]>,
    ammoBonusDamageMult: 1.14,
};

export interface PerkDef {
    readonly type: "perk";
    name: string;
    lootImg: {
        sprite: string;
        tint: number;
        border: string;
        borderTint: number;
        scale: number;
    };
    sound: {
        pickup: string;
    };
    emoteOnPickup?: string;
    incompatibleGroup?: number;
}

export const PerkDefs: Record<string, PerkDef> = {
    leadership: {
        name: "Leadership",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-leadership.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    assume_leadership: {
        name: "Assume Leadership",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-assume-leadership.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    firepower: {
        name: "Firepower",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-firepower.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    speedloader: {
        name: "Tactical Reloading",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-speedloader.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    gotw: {
        name: "Gift of the Wild",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-gotw.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    gotw_di: {
        name: "Gift of the Wild",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-gotw.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    windwalk: {
        name: "Windwalk",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-windwalk.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    watchtower: {
        name: "Watchtower",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-watchtower.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    sightseer: {
        name: "Sightseer",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-sightseer.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    rare_potato: {
        name: "Rare Potato",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-rare-potato.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    reinforcement: {
        name: "Rare Potato",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-reinforcement.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    potatoskin: {
        name: "Crispy Potatoskin",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-potatoskin.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    aoe_heal: {
        name: "Mass Medicate",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-aoe-heal.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    endless_ammo: {
        name: "Endless Ammo",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-endless-ammo.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    steelskin: {
        name: "Steelskin",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-steelskin.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
        incompatibleGroup: 1
    },
    /*stainlesssteelskin: {
        name: "Stainless Steelskin",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-stainlesssteelskin.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.3,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
        incompatibleGroup: 1
    },*/
    last_man_steelskin: {
        name: "Stainless Steelskin",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-stainlesssteelskin.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.3,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
        incompatibleGroup: 1
    },
    pauldrons: {
        name: "Pauldrons",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-pauldrons.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    ap_rounds: {
        name: "AP Rounds",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-ap-rounds.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    splinter: {
        name: "Splinter Rounds",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-splinter.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    party_trick: {
        name: "Party Trick",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-party-trick.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    small_arms: {
        name: "Small Arms",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-small-arms.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    takedown: {
        name: "Takedown",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-takedown.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    blackened_heart: {
        name: "Takedown",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-blackened-heart-alt.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    overdose: {
        name: "Overdose",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-overdose.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    savagery: {
        name: "Savagery",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-savagery.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    merciless: {
        name: "Merciless",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-merciless.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    field_medic: {
        name: "Field Medic",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-field-medic.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    field_promotion: {
        name: "Field Promotion",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-field-promotion.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    tree_climbing: {
        name: "Tree Climbing",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-tree-climbing.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    scavenger: {
        name: "Scavenger",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-scavenger.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    scavenger_adv: {
        name: "Master Scavenger",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-scavenger_adv.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    pirate: {
        name: "Pirate's Bounty",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-pirate.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    hunted: {
        name: "The Hunted",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-hunted.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    chambered: {
        name: "One in the Chamber",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-chambered.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    martyrdom: {
        name: "Martyrdom",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-martyrdom.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    martyrdom_pinata: {
        name: "Martyrdom",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-pinata-surprise.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    targeting: {
        name: "Targeting",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-targeting.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    prop_hunt: {
        name: "Targeting",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-prop-hunt.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    trigger_happy: {
        name: "Trigger Happy",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-trigger-happy.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    trickshot: {
        name: "Trickshot",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-trickshot.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    bonus_45: {
        name: ".45 in the Chamber",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-bonus-45.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    broken_arrow: {
        name: "Broken Arrow",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-broken-arrow.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    fabricate: {
        name: "Fabricate",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-fabricate.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    ammo_supplier: {
        name: "Fabricate",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-fabricate.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    self_revive: {
        name: "Revivify",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-self-revive.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    unyielding: {
        name: "Unyielding",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-hotw.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    ammunity: {
        name: "Ammunity",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-ammunity.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    bonus_9mm: {
        name: "9mm Overpressure",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-bonus-9mm-no-p.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    bonus_762: {
        name: "7.62mm Overpressure",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-bonus-762.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    bonus_556: {
        name: "5.56mm Overpressure",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-bonus-556.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    bonus_12g: {
        name: "12 Gauge Overpressure",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-bonus-12g.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    flak_jacket: {
        name: "Flak Jacket",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-flak-jacket.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    amped_explosives: {
        name: "Hyperfragmentation",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-amped-explosives.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    explosive: {
        name: "Explosive Rounds",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-explosive.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    explosive_splitter: {
        name: "Explosive Rounds",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-explosive-splitter.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    arbalest: {
        name: "Arbalest",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-arbalest.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    bonus_assault: {
        name: "Hollow-Points",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-bonus-assault.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    bonus_assault_plus: {
        name: "Hollow-Points",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-bonus-assault.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    inspiration: {
        name: "Inspiration",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-inspiration.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    final_bugle: {
        name: "Last Breath",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-final-bugle.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    megaphone: {
        name: "Megaphone",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-megaphone.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    executive_command: {
        name: "Executive Command",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-inspiration.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    lifeline: {
        name: "Indomitable",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-lifeline.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    high_velocity: {
        name: "High-Velocity Rounds",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-high-velocity.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    thaumiel_rounds: {
        name: "Thaumiel Rounds",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-thaumiel-rounds.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.35,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    patch_notes: {
        name: "Patch Notes",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-patch-notes.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    speed_stims: {
        name: "Epinephrine Injection",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-speed-stims.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    combat_stims: {
        name: "Combat Stimulants",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-combat-stims.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    bonushp_stims: {
        name: "Trauma Kit",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-bonushp-stims.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },
    recycler_rounds: {
        name: "Recycler",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-recycler.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: { pickup: "perk_pickup_01" },
    },

    // Halloween Perks
    halloween_mystery: {
        name: "Trick or Treat?",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-halloween-mystery.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    trick_nothing: {
        name: "One With Nothing",
        type: "perk",
        emoteOnPickup: "emote_trick_nothing",
        lootImg: {
            sprite: "loot-perk-trick-nothing.img",
            tint: 0xffffff,
            border: "loot-circle-outer-04.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    trick_size: {
        name: "Feedership",
        type: "perk",
        emoteOnPickup: "emote_trick_size",
        lootImg: {
            sprite: "loot-perk-trick-size.img",
            tint: 0xffffff,
            border: "loot-circle-outer-04.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    trick_m9: {
        name: "Dev Troll Special",
        type: "perk",
        emoteOnPickup: "emote_trick_m9",
        lootImg: {
            sprite: "loot-perk-trick-m9.img",
            tint: 0xffffff,
            border: "loot-circle-outer-04.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    trick_ot38: {
        name: "Dev Troll Special",
        type: "perk",
        emoteOnPickup: "emote_trick_ot38",
        lootImg: {
            sprite: "loot-perk-trick-m9.img",
            tint: 0xffffff,
            border: "loot-circle-outer-04.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
        },
    trick_m249: {
        name: "Dev Troll Exclusive",
        type: "perk",
        emoteOnPickup: "emote_trick_ot38",
        lootImg: {
            sprite: "loot-perk-trick-m9.img",
            tint: 0xffffff,
            border: "loot-circle-outer-04.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    trick_chatty: {
        name: "Gabby Ghost",
        type: "perk",
        emoteOnPickup: "emote_trick_chatty",
        lootImg: {
            sprite: "loot-perk-trick-chatty.img",
            tint: 0xffffff,
            border: "loot-circle-outer-04.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    trick_drain: {
        name: "That Sucks",
        type: "perk",
        emoteOnPickup: "emote_trick_drain",
        lootImg: {
            sprite: "loot-perk-trick-drain.img",
            tint: 0xffffff,
            border: "loot-circle-outer-04.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    treat_9mm: {
        name: "Candy Corn",
        type: "perk",
        emoteOnPickup: "emote_treat_9mm",
        lootImg: {
            sprite: "loot-perk-treat-9mm.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    treat_12g: {
        name: "Red Jelly Beans",
        type: "perk",
        emoteOnPickup: "emote_treat_12g",
        lootImg: {
            sprite: "loot-perk-treat-12g.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    treat_556: {
        name: "Sour Apple Belt",
        type: "perk",
        emoteOnPickup: "emote_treat_556",
        lootImg: {
            sprite: "loot-perk-treat-556.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    treat_762: {
        name: "Blueberry Taffy",
        type: "perk",
        emoteOnPickup: "emote_treat_762",
        lootImg: {
            sprite: "loot-perk-treat-762.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    treat_super: {
        name: "Full Size OKAMI Bar",
        type: "perk",
        emoteOnPickup: "emote_treat_super",
        lootImg: {
            sprite: "loot-perk-treat-super.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    totd: {
        name: "Terror of the Dreams",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-totd.img",
            tint: 0xffffff,
            border: "loot-circle-outer-04.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },

    // Cosmetic Perks
    turkey_shoot: {
        name: "Perky Shoot",
        type: "perk",
        emoteOnPickup: "emote_turkeyanimal",
        lootImg: {
            sprite: "loot-perk-turkey_shoot.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
    uncertainty: {
        name: "Uncertainty",
        type: "perk",
        lootImg: {
            sprite: "loot-perk-uncertainty.img",
            tint: 0xffffff,
            border: "loot-circle-outer-03.img",
            borderTint: 0xffffff,
            scale: 0.275,
        },
        sound: {
            pickup: "perk_pickup_01",
        },
    },
};
