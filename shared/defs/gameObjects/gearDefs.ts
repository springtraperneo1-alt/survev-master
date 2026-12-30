import { util } from "../../utils/util";

function defineSkin(baseType: string, params: unknown) {
    return util.mergeDeep({}, BaseDefs[baseType], { baseType }, params);
}

export interface ChestDef {
    readonly type: "chest";
    name: string;
    noDrop?: boolean;
    perk?: string; // new
    role?: string; // new
    level: number;
    hasDesc?: boolean;
    desc?: string;
    damageReduction: number;
    armorToughness?: number;
    toughnessReduction?: number;
    skinImg: {
        baseTint: number;
        baseTintRed?: number;
        baseTintBlue?: number;
        baseSprite: string;
    };
    lootImg: LootImg;
    sound: {
        pickup: string;
    };
}

const ChestDefs: Record<string, ChestDef> = {
    chest01: {
        name: "Level 1 Vest",
        type: "chest",
        level: 1,
        damageReduction: 0.25,
        skinImg: {
            baseTint: 0xb4b4b4,
            baseSprite: "player-armor-base-01.img",
        },
        lootImg: {
            sprite: "loot-chest-01.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest02: {
        name: "Level 2 Vest",
        type: "chest",
        level: 2,
        damageReduction: 0.38,
        skinImg: {
            baseTint: 0x4b4b4b,
            baseSprite: "player-armor-base-01.img",
        },
        lootImg: {
            sprite: "loot-chest-02.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest03: {
        name: "Level 3 Vest",
        type: "chest",
        level: 3,
        damageReduction: 0.45,
        skinImg: {
            baseTint: 0x000,
            baseSprite: "player-armor-base-01.img",
        },
        lootImg: {
            sprite: "loot-chest-03.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest04: {
        name: "Level 4 Vest",
        type: "chest",
        level: 4,
        damageReduction: 0.6,
        armorToughness: 50,
        toughnessReduction: 0.2,
        skinImg: {
            baseTint: 0x1c2e06,
            baseSprite: "player-armor-base-01.img",
        },
        lootImg: {
            sprite: "loot-chest-04.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest05: {
        name: "Level 4 Vest",
        type: "chest",
        level: 5,
        damageReduction: 0.8,
        armorToughness: 50,
        toughnessReduction: 0.2,
        skinImg: {
            baseTint: 0x241430,
            baseSprite: "player-armor-base-02.img",
        },
        lootImg: {
            sprite: "loot-chest-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest06: {
        name: "Level 4 Vest",
        type: "chest",
        level: 6,
        damageReduction: 0.875,
        armorToughness: 40,
        toughnessReduction: 0.275,
        skinImg: {
            baseTint: 0x1c2e06,
            baseSprite: "player-armor-base-02.img",
        },
        lootImg: {
            sprite: "loot-chest-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest07: {
        name: "Level 4 Vest",
        type: "chest",
        level: 7,
        damageReduction: 0.925,
        armorToughness: 40,
        toughnessReduction: 0.32,
        skinImg: {
            baseTint: 0x1c2e06,
            baseSprite: "player-armor-base-02.img",
        },
        lootImg: {
            sprite: "loot-chest-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest08: {
        name: "Level 4 Vest",
        type: "chest",
        level: 8,
        damageReduction: 0.95,
        armorToughness: 20,
        toughnessReduction: 0.4,
        skinImg: {
            baseTint: 0x1c2e06,
            baseSprite: "player-armor-base-03.img",
        },
        lootImg: {
            sprite: "loot-chest-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest09: {
        name: "Level 4 Vest",
        type: "chest",
        level: 9,
        damageReduction: 0.975,
        armorToughness: 20,
        toughnessReduction: 0.55,
        skinImg: {
            baseTint: 0x1c2e06,
            baseSprite: "player-armor-base-03.img",
        },
        lootImg: {
            sprite: "loot-chest-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
    chest10: {
        name: "Level 4 Vest",
        type: "chest",
        level: 10,
        damageReduction: 0.99,
        armorToughness: 5,
        toughnessReduction: 0.75,
        skinImg: {
            baseTint: 0x1c2e06,
            baseSprite: "player-armor-base-03.img",
        },
        lootImg: {
            sprite: "loot-chest-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    },
};

export interface HelmetDef {
    name: string;
    perk?: string;
    perk2?: string;
    role?: string;
    type: "helmet";
    noDrop?: boolean;
    level: number;
    damageReduction: number;
    armorToughness?: number;
    toughnessReduction?: number;
    zoomDist?: number;
    hasDesc?: boolean;
    desc?: string;
    skinImg: {
        baseTint: number;
        baseTintRed: number;
        baseTintBlue: number;
        baseSprite: string;
        spriteScale?: number;
    };

    lootImg: LootImg;
    sound: {
        pickup: string;
    };
}

const HelmetDefs: Record<string, HelmetDef> = {
    helmet01: {
        name: "Level 1 Helmet",
        type: "helmet",
        level: 1,
        damageReduction: 0.25,
        zoomDist: 8,
        skinImg: {
            baseTint: 0x317fff,
            baseTintRed: 0xa76b6b,
            baseTintBlue: 0x6290be,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-01.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet02: {
        name: "Level 2 Helmet",
        type: "helmet",
        level: 2,
        damageReduction: 0.4,
        zoomDist: 16,
        skinImg: {
            baseTint: 0xc6c6c6,
            baseTintRed: 0x990000,
            baseTintBlue: 0x50a2,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-02.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet03: {
        name: "Level 3 Helmet",
        type: "helmet",
        level: 3,
        damageReduction: 0.55,
        zoomDist: 24,
        skinImg: {
            baseTint: 0x252525,
            baseTintRed: 0x260404,
            baseTintBlue: 0x5192d,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-03.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet04: {
        name: "Level 4 Helmet",
        type: "helmet",
        level: 4,
        damageReduction: 0.7,
        zoomDist: 32,
        skinImg: {
            baseTint: 0x1c2e06,
            baseTintRed: 0x290400,
            baseTintBlue: 0x002329,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-04.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet05: {
        name: "Level 4 Helmet",
        type: "helmet",
        level: 5,
        damageReduction: 0.85,
        armorToughness: 1,
        toughnessReduction: 0.2,
        zoomDist: 40,
        skinImg: {
            baseTint: 0x1c2e06,
            baseTintRed: 0x290400,
            baseTintBlue: 0x002329,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet06: {
        name: "Level 6 Helmet",
        type: "helmet",
        level: 6,
        damageReduction: 0.9,
        armorToughness: 1,
        toughnessReduction: 0.32,
        zoomDist: 48,
        skinImg: {
            baseTint: 0x1c2e06,
            baseTintRed: 0x290400,
            baseTintBlue: 0x002329,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet07: {
        name: "Level 7 Helmet",
        type: "helmet",
        level: 7,
        damageReduction: 0.95,
        armorToughness: 1,
        toughnessReduction: 0.45,
        zoomDist: 56,
        skinImg: {
            baseTint: 0x1c2e06,
            baseTintRed: 0x290400,
            baseTintBlue: 0x002329,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet08: {
        name: "Level 8 Helmet",
        type: "helmet",
        level: 8,
        damageReduction: 0.975,
        armorToughness: 1,
        toughnessReduction: 0.6,
        zoomDist: 64,
        skinImg: {
            baseTint: 0x1c2e06,
            baseTintRed: 0x290400,
            baseTintBlue: 0x002329,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet09: {
        name: "Level 9 Helmet",
        type: "helmet",
        level: 9,
        damageReduction: 1,
        armorToughness: 1,
        toughnessReduction: 0.75,
        zoomDist: 72,
        skinImg: {
            baseTint: 0x1c2e06,
            baseTintRed: 0x290400,
            baseTintBlue: 0x002329,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
    helmet10: {
        name: "Level 10 Helmet",
        type: "helmet",
        level: 10,
        damageReduction: 1.06,
        armorToughness: 1,
        toughnessReduction: 0.8,
        zoomDist: 80,
        skinImg: {
            baseTint: 0x1c2e06,
            baseTintRed: 0x290400,
            baseTintBlue: 0x002329,
            baseSprite: "player-circle-base-01.img",
        },
        lootImg: {
            sprite: "loot-helmet-05.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "helmet_pickup_01",
        },
    },
};

export interface BackpackDef {
    name: string;
    type: "backpack";
    level: number;
    playerRad: number;
    addedPerkSlots?: number;
    hasDesc?: boolean;
    desc?: string;
    tint: number;
    lootImg: LootImg;
    sound: {
        pickup: string;
    };
}

const BackpackDefs: Record<string, BackpackDef> = {
    backpack00: {
        name: "Pouch",
        type: "backpack",
        level: 0,
        playerRad: 0.55,
        tint: 0xffffff,
        lootImg: {
            sprite: "loot-pack-00.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "pack_pickup_01",
        },
    },
    backpack01: {
        name: "Small Pack",
        type: "backpack",
        level: 1,
        playerRad: 0.65,
        tint: 0x663300,
        lootImg: {
            sprite: "loot-pack-01.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "pack_pickup_01",
        },
    },
    backpack02: {
        name: "Regular Pack",
        type: "backpack",
        level: 2,
        tint: 0x6600,
        playerRad: 0.85,
        lootImg: {
            sprite: "loot-pack-02.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "pack_pickup_01",
        },
    },
    backpack03: {
        name: "Military Pack",
        type: "backpack",
        level: 3,
        tint: 0x666633,
        playerRad: 1,
        lootImg: {
            sprite: "loot-pack-03.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "pack_pickup_01",
        },
    },
    backpack04: {
        name: "Tactical Pack",
        type: "backpack",
        level: 4,
        tint: 0x666633,
        playerRad: 1.2,
        addedPerkSlots: 1,
        lootImg: {
            sprite: "loot-pack-04.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "pack_pickup_01",
        },
    },
};

export interface GlovesDef {
    name: string;
    type: "gloves";
    noDrop?: boolean;
    level: number;
    tint: number;
    perk?: string;
    damageReduction?: number;
    fistDmg: number;       // Overwrites the default 24 damage, NOT added on.
    throwDist?: number;    // Multiplies the throw distance of all throwables.
    meleeSpd?: number;     // Multiplies the speed of all melees.
    reloadSpd?: number;    // Multiplies the speed of all gun reloads.
    spreadMult?: number;   // Multiplies the spread of all guns.
    hasDesc?: boolean;
    desc?: string;
    skinImg: {
        baseSprite: string;
        scale?: number;
        leftHandedOnly?: boolean;
        rightHandedOnly?: boolean;
    };
    lootImg: LootImg;
    sound: { pickup: string; };
}

const GlovesDefs: Record<string, GlovesDef> = {
    gloves01: {
        name: "Light Gloves",       
        type: "gloves", level: 1, tint: 0xEBEBEB, fistDmg: 27,
        skinImg: { baseSprite: "player-gloves-base-01.img", scale: 0.35 },
        lootImg: { sprite: "loot-gloves-01.img", tint: 0xffffff, border: "loot-circle-outer-01.img", borderTint: 0, scale: 0.2 },
        sound: { pickup: "pack_pickup_01" },
    },
    gloves02: {
        name: "Leather Gloves",     
        type: "gloves", level: 2, tint: 0x5C3C0B, fistDmg: 30,
        throwDist: 1.1, meleeSpd: 1.05,
        skinImg: { baseSprite: "player-gloves-base-01.img", scale: 0.35 },
        lootImg: { sprite: "loot-gloves-02.img", tint: 0xffffff, border: "loot-circle-outer-01.img", borderTint: 0, scale: 0.2 },
        sound: { pickup: "pack_pickup_01" },
    },
    gloves03: {
        name: "Mailed Gloves",      
        type: "gloves", level: 3, tint: 0x4D4D4D, fistDmg: 33,
        throwDist: 1.1, meleeSpd: 1.1, reloadSpd: 1.1,
        skinImg: { baseSprite: "player-gloves-base-02.img", scale: 0.35 },
        lootImg: { sprite: "loot-gloves-03.img", tint: 0xffffff, border: "loot-circle-outer-01.img", borderTint: 0, scale: 0.2 },
        sound: { pickup: "pack_pickup_01" },
    },
    gloves04: {
        name: "Armored Gauntlets",  
        type: "gloves", level: 4, tint: 0x2B2B2B, fistDmg: 36,
        throwDist: 1.1, meleeSpd: 1.15, reloadSpd: 1.15, spreadMult: 0.9,
        skinImg: { baseSprite: "player-gloves-base-02.img", scale: 0.35 },
        lootImg: { sprite: "loot-gloves-04.img", tint: 0xffffff, border: "loot-circle-outer-01.img", borderTint: 0, scale: 0.2 },
        sound: { pickup: "pack_pickup_01" },
    },
};

export interface BootsDef {
    name: string;
    type: "boots";
    level: number;
    damageReduction?: number;
    tint: number;
    noDrop?: boolean;
    perk?: string;
    speedMult?: number;    // Multiplies the speed of all movement.
    crawlSpd?: number;     // Further multiplies the speed of crawling (downed).
    recoilMult?: number;   // Multiplies active-recoil spread on all guns.
    waterMult?: number;    // Divides the water speed penalty.
    hasDesc?: boolean;
    desc?: string;
    skinImg: {
        baseSprite: string;
        scale?: number;
    };
    lootImg: LootImg;
    sound: { pickup: string; };
}

const BootsDefs: Record<string, BootsDef> = {
    boots01: {
        name: "Sneakers",           
        type: "boots", level: 1, tint: 0xD95034,
        speedMult: 1.05, crawlSpd: 1.05,
        skinImg: { baseSprite: "player-boots-base-01.img", scale: 0.35 },
        lootImg: { sprite: "loot-boots-01.img", tint: 0xffffff, border: "loot-circle-outer-01.img", borderTint: 0, scale: 0.2 },
        sound: { pickup: "pack_pickup_01" },
    },
    boots02: {
        name: "Leather Boots",      
        type: "boots", level: 2, tint: 0x5C3C0B,
        speedMult: 1.1, crawlSpd: 1.1,
        skinImg: { baseSprite: "player-boots-base-01.img", scale: 0.35 },
        lootImg: { sprite: "loot-boots-02.img", tint: 0xffffff, border: "loot-circle-outer-01.img", borderTint: 0, scale: 0.2 },
        sound: { pickup: "pack_pickup_01" },
    },
    boots03: {
        name: "Sturdy Boots",       
        type: "boots", level: 3, tint: 0x4D2828,
        speedMult: 1.15, crawlSpd: 1.15, recoilMult: 0.85, waterMult: 1.1,
        skinImg: { baseSprite: "player-boots-base-02.img", scale: 0.35 },
        lootImg: { sprite: "loot-boots-03.img", tint: 0xffffff, border: "loot-circle-outer-01.img", borderTint: 0, scale: 0.2 },
        sound: { pickup: "pack_pickup_01" },
    },
    boots04: {
        name: "Steel-Toed Boots",   
        type: "boots", level: 4, tint: 0x242020,
        speedMult: 1.2, crawlSpd: 12.2, recoilMult: 0.5, waterMult: 1.2,
        skinImg: { baseSprite: "player-boots-base-02.img", scale: 0.35 },
        lootImg: { sprite: "loot-boots-04.img", tint: 0xffffff, border: "loot-circle-outer-01.img", borderTint: 0, scale: 0.2 },
        sound: { pickup: "pack_pickup_01" },
    },
};

export interface BoostDef {
    name: string;
    type: "boost";
    useTime: number;
    boost: number;
    lootImg: LootImg;
    sound: Sound;
    emitter: string;
    aura: {
        sprite: string;
        tint: number;
    };
}

const BoostDefs: Record<string, BoostDef> = {
    soda: {
        name: "Soda",
        type: "boost",
        useTime: 3,
        boost: 25,
        lootImg: {
            sprite: "loot-medical-soda.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "soda_pickup_01",
            use: "soda_use_01",
        },
        emitter: "boost",
        aura: {
            sprite: "part-aura-circle-01.img",
            tint: 0x199500,
        },
    },
    painkiller: {
        name: "Pills",
        type: "boost",
        useTime: 5,
        boost: 50,
        lootImg: {
            sprite: "loot-medical-pill.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "pills_pickup_01",
            use: "pills_use_01",
        },
        emitter: "boost",
        aura: {
            sprite: "part-aura-circle-01.img",
            tint: 0x199500,
        },
    },
};

export interface HealDef {
    name: string;
    type: "heal";
    useTime: number;
    heal: number;
    maxHeal: number;
    lootImg: LootImg;
    sound: Sound;
    emitter: string;
    aura: {
        sprite: string;
        tint: number;
    };
}

// shared
export interface LootImg {
    sprite: string;
    scale: number;
    tint: number;
    border?: string;
    borderTint?: number;
    tintDark?: number;
    innerScale?: number;
}

export interface Sound {
    pickup: string;
    use: string;
}

const HealDefs: Record<string, HealDef> = {
    bandage: {
        name: "Bandage",
        type: "heal",
        useTime: 3,
        heal: 15,
        maxHeal: 100,
        lootImg: {
            sprite: "loot-medical-bandage.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "bandage_pickup_01",
            use: "bandage_use_01",
        },
        emitter: "heal",
        aura: {
            sprite: "part-aura-circle-01.img",
            tint: 0xff0000,
        },
    },
    healthkit: {
        name: "Med Kit",
        type: "heal",
        useTime: 6,
        heal: 100,
        maxHeal: 100,
        lootImg: {
            sprite: "loot-medical-healthkit.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "healthkit_pickup_01",
            use: "healthkit_use_01",
        },
        emitter: "heal",
        aura: {
            sprite: "part-aura-circle-01.img",
            tint: 0xff0000,
        },
    },
};

export interface AmmoDef {
    name: string;
    type: "ammo";
    special?: boolean;
    minStackSize: number;
    lootImg: LootImg;
    sound: {
        pickup: string;
    };
    hideUi?: boolean;
}

const AmmoDefs: Record<string, AmmoDef> = {
    "9mm": {
        name: "9mm",
        type: "ammo",
        minStackSize: 15,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0xffae00,
            tintDark: 0xbf8300,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    "762mm": {
        name: "7.62mm",
        type: "ammo",
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0x66ff,
            tintDark: 0x4dbf,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    "556mm": {
        name: "5.56mm",
        type: "ammo",
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0x39e00,
            tintDark: 0x27700,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    "12gauge": {
        name: "12 gauge",
        type: "ammo",
        minStackSize: 5,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0xff0000,
            tintDark: 0xbf0000,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    "50AE": {
        name: "12.7mm",
        type: "ammo",
        special: true,
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0x292929,
            tintDark: 0x1f1f1f,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    "308sub": {
        name: ".308 Subsonic",
        type: "ammo",
        special: true,
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0x313800,
            tintDark: 0x252b00,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    flare: {
        name: "Flare",
        type: "ammo",
        special: true,
        minStackSize: 1,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0xd44600,
            tintDark: 0xd44600,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    "45acp": {
        name: ".45 ACP",
        type: "ammo",
        special: true,
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0x7900ff,
            tintDark: 0x5b00bf,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    "20mm": {
        name: "23mm",
        type: "ammo",
        special: true,
        minStackSize: 5,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.25,
            tint: 0x493b5e,
            tintDark: 0x2e2742,
        },
        sound: {
            pickup: "ammo_pickup_02",
        },
    },
    potato_ammo: {
        name: "Potato Ammo",
        type: "ammo",
        special: true,
        hideUi: true,
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0x743f1e,
            tintDark: 0x743f1e,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    tomato_ammo: {
        name: "Tomato Ammo",
        type: "ammo",
        special: true,
        hideUi: true,
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0x540f09,
            tintDark: 0x540f09,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    nightmare_ammo: {
        name: "Nightmare Ammo",
        type: "ammo",
        special: true,
        hideUi: true,
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0x420000,
            tintDark: 0x330000,
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    light_ammo: {
        name: "Light Ammo",
        type: "ammo",
        special: true,
        hideUi: true,
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-box.img",
            scale: 0.2,
            tint: 0xffffff,
            tintDark: 0x1cffff, //0x009e9e
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
    arrow: {
        name: "Arrow",
        type: "ammo",
        special: true,
        minStackSize: 10,
        lootImg: {
            sprite: "loot-ammo-triangle.img",
            scale: 0.2,
            tint: 0xbfbbae,
            tintDark: 0x66645d, //0x009e9e
        },
        sound: {
            pickup: "ammo_pickup_01",
        },
    },
};

const BaseDefs = {
    ...AmmoDefs,
    ...HealDefs,
    ...BoostDefs,
    ...BackpackDefs,
    ...HelmetDefs,
    ...ChestDefs,
    ...GlovesDefs,
    ...BootsDefs,
};

export interface ScopeDef {
    name: string;
    readonly type: "scope";
    level: number;
    lootImg: LootImg;
    sound: {
        pickup: string;
    };
}

const ScopeDefs: Record<string, ScopeDef> = {
    "1xscope": {
        name: "1x Scope",
        type: "scope",
        level: 1,
        lootImg: {
            sprite: "loot-scope-00.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "scope_pickup_01",
        },
    },
    "2xscope": {
        name: "2x Scope",
        type: "scope",
        level: 2,
        lootImg: {
            sprite: "loot-scope-01.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "scope_pickup_01",
        },
    },
    "4xscope": {
        name: "4x Scope",
        type: "scope",
        level: 4,
        lootImg: {
            sprite: "loot-scope-02.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "scope_pickup_01",
        },
    },
    "8xscope": {
        name: "8x Scope",
        type: "scope",
        level: 8,
        lootImg: {
            sprite: "loot-scope-03.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "scope_pickup_01",
        },
    },
    "15xscope": {
        name: "15x Scope",
        type: "scope",
        level: 15,
        lootImg: {
            sprite: "loot-scope-04.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.2,
        },
        sound: {
            pickup: "scope_pickup_01",
        },
    },
};

const SkinDefs = {
    helmet03_leader: defineSkin("helmet03", {
        name: "Leader Helmet",
        lootImg: {
            sprite: "player-helmet-leader.img",
            rot: 0.5 * Math.PI,
        },
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-leader.img",
            spriteScale: 0.3,
        },
    }),
    helmet03_forest: defineSkin("helmet03", {
        name: "Shishigami no Kabuto",
        role: "woods_king",
        mapIndicator: {
            sprite: "player-king-woods.img",
            tint: 0xff00,
            pulse: true,
            pulseTint: 0xff00,
        },
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-forest.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-forest.img",
            border: "loot-circle-outer-01.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_forest_aged: defineSkin("helmet03", {
        name: "Shishigami no Kabuto",
        perk: "gotw",
        perk2: "windwalk",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-forest.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-forest.img",
            border: "loot-circle-outer-01.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_moon: defineSkin("helmet03", {
        name: "Tsukuyomi no Kabuto",
        perk: "sightseer",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-moon.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-moon.img",
            border: "loot-circle-outer-01.img",
            scale: 0.25,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_outlaw: defineSkin("helmet03", {
        name: "Tsukuyomi no Kabuto",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-outlaw.img",
            spriteScale: 0.25,
        },
    }),
    helmet03_lt: defineSkin("helmet03", {
        name: "Lieutenant Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-lieutenant.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-lieutenant.img",
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_lt_aged: defineSkin("helmet03", {
        name: "Lieutenant Helmet",
        perk: "firepower",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-lieutenant.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-lieutenant.img",
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_potato: defineSkin("helmet03", {
        name: "K-pot-ato",
        perk: "rare_potato",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-potato.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-potato.img",
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_marksman: defineSkin("helmet03", {
        name: "Marksman Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-marksman.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-marksman.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_marksman_aged: defineSkin("helmet03", {
        name: "Marksman Helmet",
        perk: "high_velocity",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-marksman.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-marksman.img",
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_recon: defineSkin("helmet03", {
        name: "Recon Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-recon.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-recon.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_recon_aged: defineSkin("helmet03", {
        name: "Recon Helmet",
        perk: "small_arms",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-recon.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-recon.img",
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_grenadier: defineSkin("helmet03", {
        name: "Grenadier Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-grenadier.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-grenadier.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_grenadier_aged: defineSkin("helmet03", {
        name: "Grenadier Helmet",
        perk: "amped_explosives",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-grenadier.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-grenadier.img",
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_bugler: defineSkin("helmet03", {
        name: "Bugler Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-bugler.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-bugler.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet03_breacher: defineSkin("helmet03", {
        name: "Breacher Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-breacher.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-breacher.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_resistance_red: defineSkin("helmet04", {
        name: "Resistance Member Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-resistance-member-01.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-resistance-member-01.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_resistance_blue: defineSkin("helmet04", {
        name: "Resistance Member Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-resistance-member-02.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-resistance-member-02.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_medic: defineSkin("helmet04", {
        name: "Medic Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-medic.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-medic.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_red: defineSkin("helmet04", {
        name: "Lone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-01.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-last-man-01.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_blue: defineSkin("helmet04", {
        name: "Lone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-02.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-last-man-02.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_venator_red: defineSkin("helmet04", {
        name: "Lone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-venator-01.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-last-man-venator-01.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_venator_blue: defineSkin("helmet04", {
        name: "Lone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-venator-02.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-last-man-venator-02.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_aggressor_red: defineSkin("helmet04", {
        name: "Lone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-aggressor-01.img",
            spriteScale: 0.275,
        },
        lootImg: {
            sprite: "player-helmet-last-man-aggressor-01.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_aggressor_blue: defineSkin("helmet04", {
        name: "Lone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-aggressor-02.img",
            spriteScale: 0.275,
        },
        lootImg: {
            sprite: "player-helmet-last-man-aggressor-02.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_penelope_red: defineSkin("helmet04", {
        name: "Lone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-penelope-01.img",
            spriteScale: 0.275,
        },
        lootImg: {
            sprite: "loot-helmet-penelope-01.img",
            scale: 0.3,
            rot: 0,
        },
    }),
    helmet04_last_man_penelope_blue: defineSkin("helmet04", {
        name: "Lone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-penelope-02.img",
            spriteScale: 0.275,
        },
        lootImg: {
            sprite: "loot-helmet-penelope-02.img",
            scale: 0.3,
            rot: 0, //0.5 * Math.PI
        },
    }),
    helmet04_last_man_potato_red: defineSkin("helmet04", {
        name: "Potatone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-potato-01.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-last-man-potato-01.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_potato_blue: defineSkin("helmet04", {
        name: "Potatone Survivr Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-potato-02.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-last-man-potato-02.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_last_man_potato: defineSkin("helmet04", {
        name: "Potatone Survivr Helmet",
        noDrop: true,
        role: "last_man_potato",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-last-man-potato-03.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-last-man-potato-03.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_leader: defineSkin("helmet04", {
        name: "Leader Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-leader.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-leader.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_leader_aged: defineSkin("helmet04", {
        name: "Leader Helmet",
        perk: "leadership",
        perk2: "sightseer",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-leader.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-leader.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_mailman: defineSkin("helmet04", {
        name: "Leader Helmet",
        perk: "patch_notes",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-mailman.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-mailman.img",
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_captain: defineSkin("helmet04", {
        name: "Captain Helmet",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-captain.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-captain.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet04_rknight: defineSkin("helmet04", {
        name: "Roaring Knight Helmet",
        noDrop: true,
        level: 10,
        damageReduction: 1,
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-rknight.img",
            spriteScale: 0.3,
        },
        lootImg: {
            sprite: "player-helmet-rknight.img",
            scale: 0.3,
            rot: 0.5 * Math.PI,
        },
    }),
    helmet06_gatekeeper: defineSkin("helmet06", {
        name: "Tsukuyomi no Kabuto",
        skinImg: {
            baseTint: 0xffffff,
            baseTintRed: 0xffffff,
            baseTintBlue: 0xffffff,
            baseSprite: "player-helmet-gatekeeper.img",
            spriteScale: 0.25,
        },
    }),
    chest03_gladiator: defineSkin("chest03", {
        name: "Gladiator Chestplate",
        noDrop: false,
        perk: "pauldrons",
        skinImg: {
            baseTint: 0x292422, //0x111129,
            baseSprite: "player-armor-base-02.img",
        },
        lootImg: {
            sprite: "loot-chest-gladiator.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    }),
    chest05_last_man: defineSkin("chest05", {
        name: "Level 4 Vest",
        noDrop: true,
        skinImg: {
            baseTint: 0x263224
        }
    }),
    chest05_last_man_venator: defineSkin("chest05", {
        name: "Level 4 Vest",
        noDrop: true,
        armorToughness: 56,
        toughnessReduction: 0.7,
        skinImg: {
            baseTint: 0x1c160f,
            baseSprite: "player-armor-base-03.img",
        }
    }),
    chest04_quartermaster: defineSkin("chest04", {
        name: "Level 4 Vest",
        noDrop: true,
        skinImg: {
            baseTint: 0x0b0b0f,
            baseSprite: "player-armor-base-02.img",
        },
    }),
    chest04_rknight: defineSkin("chest04", {
        name: "Roaring Knight Chestplate",
        noDrop: true,
        level: 10,
        damageReduction: 0.85,
        skinImg: {
            baseTint: 0xffffff,
            baseSprite: "player-armor-base-03.img",
        },
        lootImg: {
            sprite: "loot-chest-gladiator.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    }),
    chest04_leader: defineSkin("chest04", {
        name: "Commander Vest",
        noDrop: true,
        damageReduction: 0.65,
        skinImg: {
            baseTint: 0x1d0e29,
            baseSprite: "player-armor-base-02.img",
        },
        lootImg: {
            sprite: "loot-chest-gladiator.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        sound: {
            pickup: "chest_pickup_01",
        },
    }),
    chest06_gatekeeper: defineSkin("chest06", {
        name: "Level 4 Vest",
        noDrop: true,
        skinImg: {
            baseTint: 0xffffff,
            baseSprite: "player-armor-gatekeeper.img",
        },
        lootImg: {
            sprite: "loot-chest-gladiator.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
    }),
    backpack04_lotsa_perks: defineSkin("backpack04", {
        name: "Tactical Pack",
        type: "backpack",
        level: 4,
        tint: 0x666633,
        playerRad: 1.2,
        addedPerkSlots: 10,
    }),
    gloves04_executioner: defineSkin("gloves04", {
        name: "Executioner's Gauntlets",
        perk: "takedown",
        hasDesc: true,
        desc: "Grants Takedown perk, Increased melee speed, but increased gun spread.",
        skinImg: {rightHandedOnly: true},
        fistDmg: 24,
        throwDist: 1, 
        meleeSpd: 1.35, 
        reloadSpd: 0.9, 
        spreadMult: 1.2,
    }),
    gloves04_last_man: defineSkin("gloves04", {
        name: "Conqueror's Gauntlets",
        noDrop: true,
        skinImg: {rightHandedOnly: true},
        hasDesc: true,
        tint: 0x1c2e06,
        fistDmg: 42,
        throwDist: 1.3, 
        meleeSpd: 1.2, 
        reloadSpd: 1.2, 
        spreadMult: 0.75,
    }),
    gloves04_last_man_salvation: defineSkin("gloves04", {
        name: "Conqueror's Gauntlets",
        noDrop: true,
        hasDesc: true,
        lootImg: {
            sprite: "loot-gloves-surgeon.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        tint: 0x5d9e94,
        fistDmg: 27,
        throwDist: 1, 
        meleeSpd: 1.4, 
        reloadSpd: 1, 
        spreadMult: 1,
    }),
    gloves04_penelope_red: defineSkin("gloves04", {
        name: "Conqueror's Gauntlets",
        noDrop: true,
        lootImg: {
            sprite: "loot-gloves-catpaws.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        skinImg: { 
            baseSprite: "player-gloves-penelope-01.img", 
            scale: 0.35 },
        tint: 0xffffff,
        fistDmg: 27,
        throwDist: 1.5, 
        meleeSpd: 1.4, 
        reloadSpd: 1.25, 
        spreadMult: 1.2,
    }),
    gloves04_penelope_blue: defineSkin("gloves04", {
        name: "Conqueror's Gauntlets",
        noDrop: true,
        lootImg: {
            sprite: "loot-gloves-catpaws.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        skinImg: { 
            baseSprite: "player-gloves-penelope-02.img", 
            scale: 0.35 },
        tint: 0xffffff,
        fistDmg: 27,
        throwDist: 1.5, 
        meleeSpd: 1.4, 
        reloadSpd: 1.25, 
        spreadMult: 1.2,
    }),
    gloves04_penelope: defineSkin("gloves04", {
        name: "Conqueror's Gauntlets",
        noDrop: true,
        lootImg: {
            sprite: "loot-gloves-catpaws.img",
            tint: 0xffffff,
            border: "loot-circle-outer-01.img",
            borderTint: 0,
            scale: 0.3,
        },
        skinImg: { 
            baseSprite: "player-gloves-penelope-01.img", 
            scale: 0.35 },
        tint: 0xffffff,
        fistDmg: 27,
        throwDist: 1.5, 
        meleeSpd: 1.4, 
        reloadSpd: 1.25, 
        spreadMult: 1.2,
    }),
    boots04_last_man: defineSkin("boots04", {
        name: "Conqueror's Boots",
        noDrop: true,
        hasDesc: true,
        tint: 0x1c2e06,
        damageReduction: 0.25,
        speedMult: 1.1, 
        crawlSpd: 2.5, 
        recoilMult: 0.5, 
        waterMult: 1.5,
    }),
    boots04_test: defineSkin("boots04", {
        name: "Level 4 Vest",
        perk: "windwalk",
    }),
};

// Shared with the client; move them somewhere
export const GEAR_TYPES = ["chest", "helmet", "backpack", "gloves", "boots"] as const;
export const SCOPE_LEVELS = Object.keys(ScopeDefs);

type GearDef = HealDef | AmmoDef | BoostDef | BackpackDef | HelmetDef | ChestDef | GlovesDef | BootsDef;

export const GearDefs: Record<string, GearDef> = {
    ...BaseDefs,
    ...ScopeDefs,
    ...SkinDefs,
    ...GlovesDefs,
    ...BootsDefs,
};
