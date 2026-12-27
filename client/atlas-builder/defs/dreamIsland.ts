import type { AtlasDef } from "../atlasDefs";
import { BuildingSprites } from "./buildings";

export const DreamIslandAtlas: AtlasDef = {
    compress: true,
    images: [
        "map/map-tree-01di.svg",
        "map/map-oven-otron-01.svg",
        "map/map-oven-otron-02.svg",

        "map/map-jawbreaker-01.svg",
        "map/map-building-bridge-xlg-floor.svg",

        "map/map-crate-23di.svg",

        ...BuildingSprites.greenhouse,
        ...BuildingSprites.bunker_chrys,

        ...BuildingSprites.warehouse_complex,
         ...BuildingSprites.outhouse_complex,
        
        
     // Yoyleland
        "map/map-funny-plant.svg",
        "map/map-bush-07di.svg",
        "map/map-bush-08di.svg",
    ],
};
