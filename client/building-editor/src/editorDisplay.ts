import * as PIXI from "pixi.js-legacy";
import type { BuildingDef, StructureDef } from "../../../shared/defs/mapObjectsTyping";
import { SelectionTool } from "./editorSelection";
import { EditorState } from "./editorState";
import { WallTool } from "./editorWalls";
import { PlacementTool } from "./editorPlacement";
import { PainterTool } from "./editorPainter";
import { LayerOps } from "./editorLayers";
import { TestTool } from "./editorTest";

/**
 * Identifies which interactive tool currently owns canvas input.
 * `select` is the default and pairs with the Browse-tab inspector;
 * other tools register here so the {@link SelectionTool} stays passive
 * (no hover, no click handling) while they're active.
 */
export type EditorTool = "select" | "wall" | "place" | "paint" | "test";
import { MapMsg } from "../../../shared/net/mapMsg";
import { type ObjectData, ObjectType } from "../../../shared/net/objectSerializeFns";
import type { LocalDataWithDirty } from "./../../../shared/net/updateMsg";
import { math } from "../../../shared/utils/math";
import { assert, util } from "../../../shared/utils/util";
import { type Vec2, v2 } from "../../../shared/utils/v2";
import type { Ambiance } from "../../src/ambiance";
import type { AudioManager } from "../../src/audioManager";
import Camera from "../../src/camera";
import type { ConfigManager, DebugRenderOpts } from "../../src/config";
import { debugLines } from "../../src/debug/debugLines";
import { device } from "../../src/device";
import type { Game } from "../../src/game";
import type { InputBinds } from "../../src/inputBinds";
import type { InputHandler } from "../../src/input";
import { Map } from "../../src/map";
import { DecalBarn } from "../../src/objects/decal";
import { Creator } from "../../src/objects/objectPool";
import { ParticleBarn } from "../../src/objects/particles";
import { type Player, PlayerBarn } from "../../src/objects/player";
import { SmokeBarn } from "../../src/objects/smoke";
import { Renderer } from "../../src/renderer";
import type { ResourceManager } from "../../src/resources";
import type { UiManager2 } from "../../src/ui/ui2";

export class EditorDisplay {
    active = false;
    initialized = false;

    canvasMode!: boolean;
    camera!: Camera;
    renderer!: Renderer;
    particleBarn!: ParticleBarn;
    decalBarn!: DecalBarn;
    map!: Map;
    playerBarn!: PlayerBarn;
    smokeBarn!: SmokeBarn;
    objectCreator!: Creator;
    debugDisplay!: PIXI.Graphics;

    activeId = 98;
    activePlayer!: Player;

    nextId = 100;

    mapMsg = new MapMsg();

    /**
     * Owns the deep-cloned, mutable copy of whatever def is currently
     * being edited. All def lookups in this file go through
     * {@link state}.{@link EditorState.getDef getDef} so future editor
     * tools (walls, obstacle placement, layer painters) only need to
     * mutate the doc and call {@link respawn}.
     */
    state = new EditorState();

    /**
     * Phase-1 selection / transform tool. Created in {@link init} once
     * the map and pools are ready. The editor's main {@link update}
     * loop calls {@link SelectionTool.update} after the regular display
     * update so highlights are drawn for the current frame.
     */
    selection!: SelectionTool;

    /**
     * Phase-2 wall-authoring tool. Created in {@link init} alongside
     * the selection tool. Inactive unless {@link activeTool} ===
     * `"wall"`; the Walls tab toggles that.
     */
    walls!: WallTool;

    /**
     * Phase-3 obstacle/loot placer. Shared by the Obstacles and Loot
     * tabs â€” the {@link PlacementTool.config.kind} field switches
     * which catalog is in use. Active only when {@link activeTool}
     * === `"place"`.
     */
    placement!: PlacementTool;

    /**
     * Phase-4 floor/ceiling/mapObst rect painter. Shared by the
     * Floor, Ceiling, and MapObst tabs â€” the
     * {@link PainterTool.config.target} field switches which array
     * gets appended.
     */
    painter!: PainterTool;

    /**
     * Phase-5 layer / structure ops. Manages the surface vs basement
     * layer the painter/wall/placement tools target via
     * {@link activeLayer}, and exposes wrap/add-basement helpers.
     */
    layers!: LayerOps;

    /**
     * Phase-7 client-only test mode. Drives the active player with
     * raw WASD + mouse aim and runs a one-shot melee sweep on LMB.
     * When {@link TestTool.enabled} is true this owns
     * {@link activeTool} = `"test"` and editing tools idle.
     */
    test!: TestTool;

    /**
     * Phase-5: which layer of the active structure the editor is
     * currently authoring against. Ignored for non-structure roots.
     * Defaults to 0 on root reload via
     * {@link LayerOps.setActiveLayer} / {@link wrapBuildingAsStructure}.
     */
    activeLayer = 0;

    /** Which tool currently owns canvas input. See {@link EditorTool}. */
    activeTool: EditorTool = "select";

    /** Set true while {@link respawn} is mid-flight to suppress reentry. */
    private respawning = false;

    getNextId() {
        return this.nextId++;
    }

    constructor(
        public pixi: PIXI.Application,
        public audioManager: AudioManager,
        public config: ConfigManager,
        public inputBinds: InputBinds,
        public ambience: Ambiance,
        public resourceManager: ResourceManager,
    ) {}

    init() {
        this.canvasMode = this.pixi.renderer.type == PIXI.RENDERER_TYPE.CANVAS;
        this.camera = new Camera();
        this.renderer = new Renderer(this as unknown as Game, this.canvasMode);
        this.particleBarn = new ParticleBarn(this.renderer);
        this.decalBarn = new DecalBarn();
        this.map = new Map(this.decalBarn);
        this.playerBarn = new PlayerBarn();
        this.smokeBarn = new SmokeBarn();

        // Register types
        const TypeToPool = {
            [ObjectType.Player]: this.playerBarn.playerPool,
            [ObjectType.Obstacle]: this.map.m_obstaclePool,
            [ObjectType.Building]: this.map.m_buildingPool,
            [ObjectType.Structure]: this.map.m_structurePool,
            [ObjectType.Decal]: this.decalBarn.decalPool,
            [ObjectType.Smoke]: this.smokeBarn.m_smokePool,
        };

        this.objectCreator = new Creator();
        for (const type in TypeToPool) {
            if (TypeToPool.hasOwnProperty(type)) {
                this.objectCreator.m_registerType(
                    type,
                    TypeToPool[type as unknown as keyof typeof TypeToPool],
                );
            }
        }

        // Render ordering
        this.debugDisplay = new PIXI.Graphics();

        const pixiContainers = [
            this.map.display.ground,
            this.renderer.layers[0],
            this.renderer.ground,
            this.renderer.layers[1],
            this.renderer.layers[2],
            this.renderer.layers[3],
            this.debugDisplay,
        ];
        for (let i = 0; i < pixiContainers.length; i++) {
            const container = pixiContainers[i];
            if (container) {
                container.interactiveChildren = false;
                this.pixi.stage.addChild(container);
            }
        }

        this.resetObj();

        this.updatePlayer();

        this.activePlayer = this.playerBarn.getPlayerById(this.activeId)!;
        this.activePlayer.m_setLocalData({
            boost: 100,
            boostDirty: true,
            hasAction: false,
            health: 100,
            inventoryDirty: false,
            scopedIn: false,
            spectatorCountDirty: false,
            weapsDirty: true,
            curWeapIdx: 2,
            weapons: [
                {
                    name: "",
                    ammo: 0,
                },
                {
                    name: "",
                    ammo: 0,
                },
                {
                    name: "bayonet_rugged",
                    ammo: 0,
                },
                {
                    name: "",
                    ammo: 0,
                },
            ],
        } as unknown as LocalDataWithDirty);

        this.activePlayer.layer = this.activePlayer.m_netData.m_layer;
        this.renderer.setActiveLayer(this.activePlayer.layer);
        this.audioManager.activeLayer = this.activePlayer.layer;

        // Future editor tools mutate this.state and call notify(); the
        // display reacts by respawning the visualization. We subscribe
        // here â€” after init has finished its first spawn â€” so the
        // initial loadRoot() in resetObj doesn't trigger a redundant
        // respawn before init is complete.
        this.state.onChange(() => this.respawn());

        // Phase 1 selection tool needs the map / pools to exist; create
        // it after the first spawn completes.
        this.selection = new SelectionTool(this);
        // Phase 2 wall tool. Stays dormant until activeTool === "wall".
        this.walls = new WallTool(this);
        // Phase 3 obstacle/loot placer. Stays dormant until
        // activeTool === "place".
        this.placement = new PlacementTool(this);
        // Phase 4 rect painter (floor / ceiling / mapObst). Stays
        // dormant until activeTool === "paint".
        this.painter = new PainterTool(this);
        // Phase 5 layer ops. Stateless wrt input; the Layers tab
        // calls into it directly.
        this.layers = new LayerOps(this);
        // Phase 7 client-only test mode. Dormant until the Test tab
        // toggles it on.
        this.test = new TestTool(this);

        this.initialized = true;

        this.resize();
    }

    free() {
        if (this.initialized) {
            this.map.m_free();
            this.particleBarn.m_free();
            this.renderer.m_free();
            while (this.pixi.stage.children.length > 0) {
                const e = this.pixi.stage.children[0];
                this.pixi.stage.removeChild(e);
                e.destroy({
                    children: true,
                });
            }
        }
        this.initialized = false;
    }

    getCtx() {
        return {
            audioManager: this.audioManager,
            renderer: this.renderer,
            particleBarn: this.particleBarn,
            map: this.map,
            smokeBarn: this.smokeBarn,
            decalBarn: this.decalBarn,
        };
    }

    toWorldPos(pos: Vec2) {
        const center = v2.create(this.map.width / 2, this.map.height / 2);

        return v2.add(center, pos);
    }

    toBuildingPos(pos: Vec2) {
        const center = v2.create(this.map.width / 2, this.map.height / 2);
        return v2.sub(pos, center);
    }

    /**
     * Returns the building doc + its world transform that mutating
     * tools (walls, obstacles, decals, ...) should write into. For a
     * `building` root that's just the root at map center; for a
     * `structure` root we currently use `layers[0]` (Phase 5 will let
     * the user switch to layer 1). Returns `undefined` for obstacle /
     * decal roots since they have no `mapObjects` array.
     */
    getActiveBuildingContext():
        | { type: string; pos: Vec2; ori: number }
        | undefined {
        const rootType = this.state.rootType;
        if (!rootType) return undefined;
        const rootDef = this.state.getDef(rootType);
        if (!rootDef) return undefined;
        const center = v2.create(this.map.width / 2, this.map.height / 2);
        if (rootDef.type === "building") {
            return { type: rootType, pos: center, ori: 0 };
        }
        if (rootDef.type === "structure") {
            const structure = rootDef as StructureDef;
            const idx = Math.max(
                0,
                Math.min(structure.layers.length - 1, this.activeLayer),
            );
            const layer = structure.layers[idx];
            if (!layer) return undefined;
            return {
                type: layer.type,
                pos: math.addAdjust(center, layer.pos, 0),
                ori: layer.ori % 4,
            };
        }
        return undefined;
    }

    updatePlayer() {
        const pos = this.toWorldPos(this.config.get("buildingEditor")!.pos);
        const obj: ObjectData<ObjectType.Player> = {
            outfit: "outfitDev",
            backpack: "backpack02",
            helmet: "helmet01",
            chest: "chest03",
            gloves: "",
            boots: "",
            activeWeapon: "fists",
            layer: 0,
            dead: true,
            downed: false,
            animType: 0,
            animSeq: 0,
            actionSeq: 0,
            actionType: 0,
            actionItem: "",
            wearingPan: false,
            healEffect: false,
            lastStandEffect: false,
            frozen: false,
            frozenOri: 0,
            frozenType: "",
            hasteType: 0,
            hasteSeq: 0,
            scale: 1,
            role: "",
            perks: [],
            revving: false,
            startedReloading: false,
            pos: pos,
            dir: v2.create(0, -1),
        };

        this.objectCreator.m_updateObjFull(
            ObjectType.Player,
            this.activeId,
            obj as unknown as ObjectData<ObjectType.Player>,
            this.getCtx(),
        );

        this.playerBarn.setPlayerInfo({
            playerId: 98,
            teamId: 1,
            groupId: 0,
            name: "",
            loadout: {
                heal: "heal_basic",
                boost: "boost_basic",
            },
        });
    }

    setPlayerPos(pos: Vec2) {
        this.objectCreator.m_updateObjPart(
            this.activeId,
            {
                pos: pos,
                dir: v2.create(0, -1),
            },
            this.getCtx(),
        );
    }

    addStructure(type: string, pos: Vec2, ori: number) {
        const lookup = this.state.getDef(type);
        assert(lookup?.type === "structure");

        const def = lookup as StructureDef;

        const data: ObjectData<ObjectType.Structure> = {
            type,
            pos,
            ori,
            layerObjIds: [],
            interiorSoundAlt: false,
            interiorSoundEnabled: true,
        };
        const obj = this.objectCreator.m_updateObjFull(
            ObjectType.Structure,
            this.getNextId(),
            data,
            this.getCtx(),
        );

        for (let i = 0; i < def.layers.length; i++) {
            const layerDef = def.layers[i];
            this.addBuilding(
                layerDef.type,
                math.addAdjust(pos, layerDef.pos, ori),
                (layerDef.ori + ori) % 4,
                i,
            );
        }

        return obj;
    }

    addBuilding(type: string, pos: Vec2, ori: number, layer: number) {
        const lookup = this.state.getDef(type);
        assert(lookup?.type === "building");

        const data: ObjectData<ObjectType.Building> = {
            type,
            pos,
            ori,
            layer,
            occupied: false,
            ceilingDamaged: false,
            ceilingDead: false,
            hasPuzzle: false,
            puzzleSolved: false,
            puzzleErrSeq: 0,
        };
        const obj = this.objectCreator.m_updateObjFull(
            ObjectType.Building,
            this.getNextId(),
            data,
            this.getCtx(),
        );
        const def = lookup as BuildingDef;

        for (let i = 0; i < def.mapObjects.length; i++) {
            const child = def.mapObjects[i];
            let partType = child.type;

            if (typeof partType === "object") {
                partType = util.weightedRandomObject(partType);
            }
            if (!partType) continue;

            let partOri: number;
            if (child.inheritOri === false) partOri = child.ori;
            else partOri = (child.ori + ori) % 4;

            const partPos = math.addAdjust(pos, child.pos, ori);

            const childObj = this.addAuto(
                partType,
                partPos,
                layer,
                partOri,
                child.scale,
                obj.__id,
                !!child.puzzlePiece,
            );

            // Phase 1: register the spawn so click-to-select can resolve
            // back to def.mapObjects[i] of *this* building. Recursive
            // addBuilding calls register their own grandchildren against
            // their own type, which is exactly what we want for editing
            // sub-buildings in place.
            if (childObj) {
                const childDef = this.state.getDef(partType);
                const kind: import("./editorState").SpawnRef["kind"] =
                    childDef?.type === "obstacle" ||
                    childDef?.type === "building" ||
                    childDef?.type === "structure" ||
                    childDef?.type === "decal"
                        ? childDef.type
                        : "other";
                this.state.registerSpawn(childObj.__id, {
                    parentBuildingType: type,
                    parentPos: v2.copy(pos),
                    parentOri: ori,
                    mapObjectIndex: i,
                    kind,
                });
            }
        }

        if (def.mapGroundPatches) {
            for (const patch of def.mapGroundPatches) {
                this.mapMsg.groundPatches.push({
                    min: math.addAdjust(pos, patch.bound.min, ori),
                    max: math.addAdjust(pos, patch.bound.max, ori),
                    color: patch.color,
                    roughness: patch.roughness ?? 0,
                    offsetDist: patch.offsetDist ?? 0,
                    order: patch.order ?? 0,
                    useAsMapShape: patch.useAsMapShape ?? true,
                });
            }
        }

        return obj;
    }

    addObstacle(
        type: string,
        pos: Vec2,
        ori: number,
        scale: number,
        layer: number,
        parentId?: number,
        puzzlePiece?: boolean,
    ) {
        assert(this.state.getDef(type)?.type === "obstacle");

        const data: ObjectData<ObjectType.Obstacle> = {
            type,
            pos,
            ori,
            scale,
            layer,
            healthT: 1,
            dead: false,
            isDoor: false,
            door: {
                open: false,
                canUse: false,
                locked: false,
                seq: 0,
            },
            isButton: false,
            button: {
                onOff: false,
                canUse: false,
                seq: 0,
            },
            isPuzzlePiece: !!puzzlePiece,
            parentBuildingId: parentId,
            isSkin: false,
            skinPlayerId: 0,
        };
        const obj = this.objectCreator.m_updateObjFull(
            ObjectType.Obstacle,
            this.getNextId(),
            data,
            this.getCtx(),
        );
        return obj;
    }

    addDecal(type: string, pos: Vec2, ori: number, scale: number, layer: number) {
        assert(this.state.getDef(type)?.type === "decal");

        const data: ObjectData<ObjectType.Decal> = {
            type,
            pos,
            ori,
            scale,
            layer,
            goreKills: 0,
        };
        const obj = this.objectCreator.m_updateObjFull(
            ObjectType.Decal,
            this.getNextId(),
            data,
            this.getCtx(),
        );
        return obj;
    }

    addAuto(
        type: string,
        pos: Vec2,
        layer: number,
        ori: number,
        scale: number,
        parentId?: number,
        puzzlePiece?: boolean,
        ignoreMapSpawnReplacement?: boolean,
    ) {
        const spawnReplacements = this.map.getMapDef().mapGen.spawnReplacements[0];
        if (spawnReplacements[type] && !ignoreMapSpawnReplacement) {
            type = spawnReplacements[type];
        }

        const def = this.state.getDef(type);
        if (!def) return;

        switch (def.type) {
            case "obstacle":
                return this.addObstacle(
                    type,
                    pos,
                    ori,
                    scale,
                    layer,
                    parentId,
                    puzzlePiece,
                );
            case "building":
                return this.addBuilding(type, pos, ori, layer);
            case "structure":
                return this.addStructure(type, pos, ori);
            case "decal": {
                return this.addDecal(type, pos, ori, scale, layer);
            }
            case "loot_spawner":
                // nothing for now
                break;
        }
    }

    clearAllObjs() {
        for (const obj of this.map.m_structurePool.m_getPool()) {
            if (obj.active) {
                this.objectCreator.m_deleteObj(obj.__id);
            }
        }

        for (const obj of this.map.m_buildingPool.m_getPool()) {
            if (obj.active) {
                this.objectCreator.m_deleteObj(obj.__id);
            }
        }

        for (const obj of this.map.m_obstaclePool.m_getPool()) {
            if (obj.active) {
                this.objectCreator.m_deleteObj(obj.__id);
            }
        }

        for (const obj of this.decalBarn.decalPool.m_getPool()) {
            if (obj.active) {
                this.objectCreator.m_deleteObj(obj.__id);
            }
        }
    }

    resetObj() {
        const cfg = this.config.get("buildingEditor")!;
        const mapName = cfg.map;
        const type = cfg.object;

        // Re-seed the edit doc from the canonical defs whenever the
        // user picks a different building/map. Drops any unsaved edits
        // â€” future phases will gate this behind a "discard?" prompt.
        this.state.loadRoot(type);
        // Phase 5: a fresh root always starts on its surface layer.
        this.activeLayer = 0;

        this.respawnInternal(mapName);
    }

    /**
     * Reload the current building from the (possibly mutated) edit doc
     * without dropping the doc itself. Future editor tools call this
     * after every mutation; {@link EditorState.onChange} also calls it
     * automatically once subscribed (see {@link init}).
     */
    respawn() {
        if (!this.initialized || this.respawning) return;
        const cfg = this.config.get("buildingEditor")!;
        this.respawnInternal(cfg.map);
    }

    private respawnInternal(mapName: string) {
        this.respawning = true;
        try {
            this.resourceManager.loadMapAssets(mapName);

            this.mapMsg = new MapMsg();
            this.mapMsg.grassInset = 18;
            this.mapMsg.groundPatches = [];
            this.mapMsg.width = 720;
            this.mapMsg.height = 720;
            this.mapMsg.mapName = mapName;
            this.mapMsg.objects = [];
            this.mapMsg.places = [];
            this.mapMsg.rivers = [];
            this.mapMsg.seed = 218051654;
            this.mapMsg.shoreInset = 48;

            this.map.loadMap(
                this.mapMsg,
                this.camera,
                this.canvasMode,
                this.particleBarn,
            );

            this.clearAllObjs();
            this.state.clearSpawns();
            const center = v2.create(this.map.width / 2, this.map.height / 2);

            const rootType = this.state.rootType;
            if (rootType) {
                this.addAuto(rootType, center, 0, 0, 1);
            }

            // re render the map so ground patches are rendered after the buildings are created
            this.map.display.ground.clear();
            this.map.renderTerrain(
                this.map.display.ground,
                2 / this.camera.m_ppu,
                this.canvasMode,
                false,
            );
        } finally {
            this.respawning = false;
        }
    }

    update(dt: number, input: InputHandler) {
        const debug = this.config.get("debugRenderer")!;
        const editorCfg = this.config.get("buildingEditor")!;
        // Camera
        this.camera.m_pos = v2.copy(this.activePlayer.m_pos);
        this.camera.m_targetZoom = editorCfg.zoom;

        this.camera.m_zoom = math.lerp(
            dt * 5,
            this.camera.m_zoom,
            this.camera.m_targetZoom,
        );

        this.audioManager.cameraPos = v2.copy(this.camera.m_pos);

        if (editorCfg.grid) {
            const width = this.camera.m_screenWidth / this.camera.m_z();
            const height = this.camera.m_screenHeight / this.camera.m_z();

            const roundV2 = (v: Vec2) => {
                return {
                    x: Math.round(v.x / 10) * 10,
                    y: Math.round(v.y / 10) * 10,
                };
            };
            const size = v2.create(width, height);
            const start = roundV2(v2.sub(this.camera.m_pos, size));
            const end = roundV2(v2.add(this.camera.m_pos, size));

            function addGrid(steps: number, color: number) {
                for (let y = start.y; y < end.y; y += steps) {
                    debugLines.addLine(v2.create(start.x, y), v2.create(end.x, y), color);
                }
                for (let x = start.x; x < end.x; x += steps) {
                    debugLines.addLine(v2.create(x, start.y), v2.create(x, end.y), color);
                }
            }
            if (this.camera.m_zoom >= 1.5) {
                addGrid(1, 0x424242);
            }
            if (this.camera.m_zoom >= 4.5) {
                addGrid(0.25, 0x424242);
            }
            addGrid(this.camera.m_zoom > 0.5 ? 5 : 10, 0x7f7f7f);

            debugLines.addRay(this.camera.m_pos, v2.create(0, 1), 1, 0x00ff00);
            debugLines.addRay(this.camera.m_pos, v2.create(1, 0), 1, 0x00ff00);
        }

        this.playerBarn.m_update(
            dt,
            this.activeId,
            this.renderer,
            this.particleBarn,
            this.camera,
            this.map,
            this.inputBinds,
            this.audioManager,
            // ui2 manager is only used for updating perks, as long as we dont add any perks
            // it should be fine :)
            undefined as unknown as UiManager2,
            false,
            false,
        );

        this.map.m_update(
            dt,
            this.activePlayer,
            this.playerBarn,
            this.particleBarn,
            this.audioManager,
            this.ambience,
            this.renderer,
            this.camera,
            [],
            debug,
        );

        this.smokeBarn.m_update(
            dt,
            this.camera,
            this.activePlayer,
            this.map,
            this.renderer,
        );
        this.particleBarn.m_update(dt, this.camera);
        this.decalBarn.m_update(dt, this.camera, this.renderer);
        this.renderer.m_update(dt, this.camera, this.map);
        this.activePlayer.playActionStartSfx = false;

        // Update editor tools with input
        this.selection.update(input);
        this.walls.update(input);
        this.placement.update(input);
        this.painter.update(input);
        this.test.update(dt, input);

        this.render(debug);
    }

    render(debug: DebugRenderOpts) {
        const grassColor = this.map.mapLoaded
            ? this.map.getMapDef().biome.colors.grass
            : 0x80af49;

        this.pixi.renderer.background.color = grassColor;

        // Module rendering
        this.playerBarn.m_render(this.camera, debug);
        this.map.m_render(this.camera);

        this.debugDisplay.clear();
        if (debug.enabled) {
            debugLines.m_render(this.camera, this.debugDisplay);
        }
        debugLines.flush();
    }

    resize() {
        if (this.initialized) {
            this.camera.m_screenWidth = device.screenWidth;
            this.camera.m_screenHeight = device.screenHeight;
            this.map.resize(this.pixi.renderer, this.canvasMode);
            this.renderer.resize(this.map, this.camera);
        }
    }
}
