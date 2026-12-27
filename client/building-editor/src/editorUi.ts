import { type FolderApi, Pane, type TabPageApi } from "tweakpane";
import { MapDefs } from "../../../shared/defs/mapDefs";
import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import { math } from "../../../shared/utils/math";
import { v2 } from "../../../shared/utils/v2";
import {
    type BuildingEditorConfig,
    type ConfigKey,
    type ConfigManager,
    type ConfigType,
    debugRenderConfig,
} from "../../src/config";
import { type InputHandler, Key, MouseWheel } from "../../src/input";
import type { EditorDisplay } from "./editorDisplay";
import {
    getWallsForMaterial,
    type WallMaterial,
    type WallToolConfig,
} from "./editorWalls";
import {
    filterCatalog,
    getLootItemCatalog,
    type PlacementKind,
    type PlacementToolConfig,
} from "./editorPlacement";
import {
    COMMON_SURFACE_TYPES,
    type PainterTarget,
    type PainterToolConfig,
} from "./editorPainter";
import {
    collectDirty,
    copyToClipboard,
    deleteOverride,
    downloadJson,
    exportLiteral,
    saveAllDirty,
    saveOverride,
} from "./editorSave";

function camelCaseToText(str: string) {
    return str
        .replace(/([A-Z])/g, " $1")
        .split(" ")
        .map((s) => {
            return `${s.charAt(0).toUpperCase()}${s.substring(1)}`;
        })
        .join(" ");
}

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 10;
const ZOOM_STEP = 0.2;

/**
 * Tab identifiers for the editor sidebar.
 *
 * Phase-0 only ships `Browse` and `Render` with real content; the rest
 * are present as labelled placeholders so the UI surface is locked in
 * and later phases just fill in pages without rewriting tab plumbing.
 */
const TAB_TITLES = [
    "Browse",
    "Walls",
    "Obstacles",
    "Loot",
    "Floor",
    "Ceiling",
    "MapObst",
    "Decals",
    "SubBldgs",
    "Layers",
    "Test",
    "Save",
    "Render",
] as const;
type TabTitle = (typeof TAB_TITLES)[number];

export class EditorUi {
    params: typeof BuildingEditorConfig;
    renderParams: typeof debugRenderConfig;

    pane: Pane;
    zoomBind!: ReturnType<Pane["addBinding"]>;

    /** Tab pages keyed by title for later phases to add content into. */
    tabs!: Record<TabTitle, TabPageApi>;

    /**
     * Per-tab "turn off whatever this tab owns" callbacks. When the
     * user switches tabs we run every deactivator EXCEPT the one for
     * the newly-active tab, so any tool that's still in its enabled
     * state (placement, walls, painter, test) goes idle automatically.
     * Each tab registers its own callback at build time via
     * {@link registerTabDeactivator}.
     */
    private tabDeactivators: Partial<Record<TabTitle, () => void>> = {};

    constructor(
        public config: ConfigManager,
        public display: EditorDisplay,
    ) {
        this.params = this.config.get("buildingEditor")!;
        this.renderParams = this.config.get("debugRenderer")!;

        const container = document.getElementById("editor-ui") as HTMLDivElement;

        this.pane = new Pane({
            container,
            expanded: true,
            title: "Editor",
        });

        const tabApi = this.pane.addTab({
            pages: TAB_TITLES.map((title) => ({ title })),
        });
        this.tabs = TAB_TITLES.reduce(
            (acc, title, i) => {
                acc[title] = tabApi.pages[i];
                return acc;
            },
            {} as Record<TabTitle, TabPageApi>,
        );

        this.buildBrowseTab(this.tabs.Browse);
        this.buildRenderTab(this.tabs.Render);
        this.buildWallsTab(this.tabs.Walls);
        this.buildPlacementTab(this.tabs.Obstacles, "obstacle");
        this.buildPlacementTab(this.tabs.Loot, "loot");
        this.buildPainterTab(this.tabs.Floor, "floor");
        this.buildPainterTab(this.tabs.Ceiling, "ceiling");
        this.buildPainterTab(this.tabs.MapObst, "mapObst");
        this.buildPlacementTab(this.tabs.Decals, "decal");
        this.buildPlacementTab(this.tabs.SubBldgs, "building");
        this.buildLayersTab(this.tabs.Layers);
        this.buildTestTab(this.tabs.Test);
        this.buildSaveTab(this.tabs.Save);

        // Tweakpane v4 fires no native `select` event on TabApi (only
        // selected-flag changes per page). We poll the page's
        // `selected` state via mutation: each page exposes a
        // `controller_.props.value('selected')` we'd rather not lean
        // on, so instead we wire a click handler to every tab button
        // and diff against the last-known active title.
        this.installTabSwitchHandler();
    }

    private stubTab(page: TabPageApi, msg: string) {
        // Tweakpane has no native "static label" element. A disabled
        // button is the cleanest universally-supported placeholder; the
        // message goes in the title and click is a no-op.
        page.addButton({ title: msg, disabled: true });
    }

    /** Title used when registering a placement tab's deactivator. */
    private placementTabTitle(kind: PlacementKind): TabTitle {
        switch (kind) {
            case "obstacle":
                return "Obstacles";
            case "loot":
                return "Loot";
            case "decal":
                return "Decals";
            case "building":
                return "SubBldgs";
        }
    }

    /**
     * Register a "turn this tab off" callback. The tab-switch handler
     * (see {@link installTabSwitchHandler}) runs every registered
     * callback whose tab isn't the newly-active one. Tabs are free
     * to register multiple deactivators if they own more than one
     * exclusive feature â€” last write wins per title, so for now each
     * tab uses a single callback that disables its primary tool.
     */
    private registerTabDeactivator(title: TabTitle, fn: () => void) {
        this.tabDeactivators[title] = fn;
    }

    /**
     * Wire click handlers on every tweakpane tab button so we can
     * detect tab switches and run the deactivator for the previously
     * active tab. We deliberately don't poke tweakpane internals;
     * clicking the *currently active* tab is a no-op so re-clicks
     * don't double-disable.
     */
    private installTabSwitchHandler() {
        const container = this.pane.element;
        // Tab buttons live under `.tp-tabv_t > .tp-tbiv > .tp-tbiv_b`.
        // Match in-document order, which lines up with TAB_TITLES.
        const buttons = container.querySelectorAll<HTMLButtonElement>(
            ".tp-tabv_t .tp-tbiv .tp-tbiv_b",
        );
        let activeTitle: TabTitle | undefined;
        buttons.forEach((btn, i) => {
            const title = TAB_TITLES[i];
            if (!title) return;
            btn.addEventListener("click", () => {
                if (activeTitle === title) return;
                const prev = activeTitle;
                activeTitle = title;
                if (prev) {
                    const fn = this.tabDeactivators[prev];
                    if (fn) fn();
                }
            });
        });
    }

    private buildBrowseTab(page: TabPageApi) {
        // zoom
        const addSlider = (key: keyof EditorUi["params"]) => {
            const label = (key as string)
                .charAt(0)
                .toUpperCase()
                .concat((key as string).substring(1));
            const bind = page.addBinding(this.params, key, {
                label,
                min: MIN_ZOOM,
                max: MAX_ZOOM,
                step: ZOOM_STEP,
            });
            bind.on("change", () => {
                this.config.set("buildingEditor", this.params);
            });
            return bind;
        };
        this.zoomBind = addSlider("zoom");

        // Position
        const mapCenter = v2.create(
            this.display.map.width / 2,
            this.display.map.height / 2,
        );

        const posBind = page.addBinding(this.params, "pos", {
            x: { min: -mapCenter.x, max: mapCenter.x, step: 0.1 },
            y: { inverted: true, min: -mapCenter.y, max: mapCenter.y, step: 0.1 },
            picker: "inline",
            label: "Camera Position",
        });

        const visualBind = { pos: v2.create(0, 0) };
        const mousePosBind = page.addBinding(visualBind, "pos", {
            x: { min: -mapCenter.x, max: mapCenter.x, step: 0.1 },
            y: { inverted: true, min: -mapCenter.y, max: mapCenter.y, step: 0.1 },
            label: "Cursor Position",
        });

        const changePos = true;
        posBind.on("change", (v) => {
            if (changePos) {
                this.display.setPlayerPos(this.display.toWorldPos(v.value));
            }
            this.config.set("buildingEditor", this.params);
        });

        const canvas = this.display.pixi.view as HTMLCanvasElement;
        canvas.addEventListener("mousemove", (e: MouseEvent) => {
            // Skip pan when the selection tool is mid-drag, or when an
            // input-consuming tool (wall, etc.) owns the canvas.
            const dragging = this.display.selection?.isDragging?.() ?? false;
            const toolActive = this.display.activeTool !== "select";
            if (e.buttons === 1 && !dragging && !toolActive) {
                canvas.style.cursor = "grabbing";
                const delta = v2.div(
                    v2.create(e.movementX, -e.movementY),
                    this.display.camera.m_z(),
                );
                const pos = v2.sub(this.display.activePlayer.m_pos, delta);
                pos.x = Math.round(pos.x * 10) / 10;
                pos.y = Math.round(pos.y * 10) / 10;
                this.display.setPlayerPos(pos);
                this.params.pos = this.display.toBuildingPos(pos);
                this.config.set("buildingEditor", this.params);
                posBind.refresh();
            } else {
                canvas.style.cursor = "crosshair";
            }

            visualBind.pos = this.display.toBuildingPos(
                this.display.camera.m_screenToPoint(v2.create(e.clientX, e.clientY)),
            );
            mousePosBind.refresh();
        });

        // Map
        const maps = Object.keys(MapDefs).reduce(
            (a, key) => {
                a[key] = key;
                return a;
            },
            {} as Record<string, string>,
        );
        const mapBind = page.addBinding(this.params, "map", {
            options: maps,
            label: "Map",
        });
        mapBind.on("change", (e) => {
            if (MapDefs[e.value]) {
                this.config.set("buildingEditor", this.params);
                this.display.resetObj();
            }
        });

        // Object picker
        const avaliableObjects = Object.entries(MapObjectDefs)
            .filter(([, def]) => {
                if (def.type === "loot_spawner") return false;
                if (def.type === "obstacle" && def.isWall) return false;
                return true;
            })
            .map(([key]) => key);

        const bind = page.addBinding(this.params, "object", { label: "Type" });
        const input = bind.element.querySelector("input") as HTMLInputElement;

        input.addEventListener("keyup", (e) => e.stopPropagation());
        input.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Enter" && avaliableObjects.includes(input.value)) {
                this.params.object = input.value;
                this.config.set("buildingEditor", this.params);
                this.display.resetObj();
            }
        });
        const button = page.addButton({ title: "Spawn" });
        button.on("click", () => {
            if (avaliableObjects.includes(input.value)) {
                this.config.set("buildingEditor", this.params);
                this.display.resetObj();
            }
        });

        const dataList = document.createElement("datalist");
        dataList.id = "editor-loot-list";
        input.setAttribute("list", dataList.id);
        input.parentElement?.appendChild(dataList);
        for (const loot of avaliableObjects) {
            const opt = document.createElement("option");
            opt.value = loot;
            dataList.appendChild(opt);
        }

        // Edit-doc status readout. Tiny but useful while we don't have
        // a save button yet â€” lets you watch the doc revision tick when
        // future tool changes start landing.
        const status = {
            editing: this.display.state.rootType || "(none)",
            kind: this.display.state.rootKind as string,
            revision: this.display.state.revision,
            dirty: false,
        };
        const editingBind = page.addBinding(status, "editing", {
            readonly: true,
            label: "Editing",
        });
        const kindBind = page.addBinding(status, "kind", {
            readonly: true,
            label: "Kind",
        });
        const revBind = page.addBinding(status, "revision", {
            readonly: true,
            label: "Doc rev",
        });
        const dirtyBind = page.addBinding(status, "dirty", {
            readonly: true,
            label: "Dirty",
        });
        this.display.state.onChange(() => {
            status.editing = this.display.state.rootType || "(none)";
            status.kind = this.display.state.rootKind;
            status.revision = this.display.state.revision;
            status.dirty = this.display.state.isDirty();
            editingBind.refresh();
            kindBind.refresh();
            revBind.refresh();
            dirtyBind.refresh();
        });

        // Phase 1 inspector: a folder we tear down/rebuild whenever the
        // selection changes. Lives at the bottom of Browse so the user
        // can see status + inspector without switching tabs.
        this.inspectorParent = page;
        // Selection wiring is deferred: SelectionTool isn't created
        // until display.init() finishes. wireSelectionInspector() is
        // called from main.ts (after display.init) but is also safe
        // to call lazily here on the first revision tick.
        this.maybeWireInspector();
        this.display.state.onChange(() => this.maybeWireInspector());
    }

    private inspectorParent?: TabPageApi;
    private inspectorFolder?: FolderApi;
    private inspectorWired = false;

    /**
     * Subscribe to {@link SelectionTool.onChange} the first time the
     * selection tool exists. Safe to call repeatedly.
     */
    private maybeWireInspector(): void {
        if (this.inspectorWired) return;
        const sel = this.display.selection;
        if (!sel || !this.inspectorParent) return;
        this.inspectorWired = true;
        sel.onChange(() => this.rebuildInspector());
        this.rebuildInspector();
    }

    private rebuildInspector(): void {
        if (!this.inspectorParent) return;
        if (this.inspectorFolder) {
            this.inspectorFolder.dispose();
            this.inspectorFolder = undefined;
        }
        const sel = this.display.selection;
        if (!sel) return;
        const picked = sel.getSelected();
        if (!picked) return;

        const folder = this.inspectorParent.addFolder({
            title: "Selection",
            expanded: true,
        });
        this.inspectorFolder = folder;

        // Type readout. For weighted-pool entries we show the JSON
        // since there's no single "type" to display.
        const typeStr =
            typeof picked.entry.type === "string"
                ? picked.entry.type
                : JSON.stringify(picked.entry.type ?? "");
        const typeView = { v: typeStr };
        folder.addBinding(typeView, "v", { readonly: true, label: "Type" });

        const kindView = { v: picked.kind as string };
        folder.addBinding(kindView, "v", { readonly: true, label: "Kind" });

        const idxView = { v: picked.ref.mapObjectIndex };
        folder.addBinding(idxView, "v", { readonly: true, label: "Index" });

        // Editable local pos. Values write straight back through the
        // tool; respawn happens via the standard state.notify pipeline.
        const posView = { x: picked.entry.pos.x, y: picked.entry.pos.y };
        const posXBind = folder.addBinding(posView, "x", {
            label: "Pos X",
            step: 0.1,
        });
        const posYBind = folder.addBinding(posView, "y", {
            label: "Pos Y",
            step: 0.1,
        });
        let posWriting = false;
        const writePos = () => {
            if (posWriting) return;
            posWriting = true;
            try {
                sel.setLocalPos({ x: posView.x, y: posView.y });
            } finally {
                posWriting = false;
            }
        };
        posXBind.on("change", writePos);
        posYBind.on("change", writePos);

        // Ori cycle (0..3). Use a list binding so the user can pick
        // directly; Q/E hotkeys still work.
        const oriView = { v: picked.entry.ori };
        const oriBind = folder.addBinding(oriView, "v", {
            label: "Ori",
            options: { "0\u00b0": 0, "90\u00b0": 1, "180\u00b0": 2, "270\u00b0": 3 },
        });
        oriBind.on("change", (e) => {
            const cur = sel.getSelected();
            if (!cur) return;
            const delta = (((e.value - cur.entry.ori) % 4) + 4) % 4;
            if (delta !== 0) sel.rotateOri(delta);
        });

        const scaleView = { v: picked.entry.scale };
        const scaleBind = folder.addBinding(scaleView, "v", {
            label: "Scale",
            min: 0.1,
            max: 4,
            step: 0.05,
        });
        scaleBind.on("change", () => sel.setScale(scaleView.v));

        folder
            .addButton({ title: "Delete entry" })
            .on("click", () => sel.deleteSelected());
        folder.addButton({ title: "Deselect" }).on("click", () => sel.select(-1));
    }

    /**
     * Walls tab. Lets the user enable wall-authoring mode, pick a
     * material + wall type (or auto-fit by drag length), and toggle
     * grid snap. Click-drag on the canvas places the wall; the
     * preview is rendered by {@link import("./editorWalls").WallTool}.
     */
    private buildWallsTab(page: TabPageApi) {
        // Tweakpane doesn't support changing a list-binding's options
        // after construction, so we tear down + rebuild the wall-type
        // dropdown whenever the material changes.
        const config: WallToolConfig = {
            enabled: false,
            material: "any",
            wallType: "",
            snap: true,
            autoFit: true,
        };

        page.addBinding(config, "enabled", {
            label: "Enable",
        }).on("change", (e) => {
            // Defer to the tool itself so it can flip activeTool.
            this.display.walls?.setConfig({ enabled: e.value });
        });
        const wallsEnabledRef = config; // captured for the deactivator
        // Tab-switch auto-disable: only the tab the user is leaving
        // gets nudged, so re-clicking Walls won't toggle itself off.
        this.registerTabDeactivator("Walls", () => {
            if (!wallsEnabledRef.enabled) return;
            wallsEnabledRef.enabled = false;
            // Tweakpane refresh on the whole pane is the cheapest way
            // to flip the bound checkbox without holding a binding ref.
            this.pane.refresh();
            this.display.walls?.setConfig({ enabled: false });
        });

        const materialOpts: Record<string, WallMaterial> = {
            Any: "any",
            Wood: "wood",
            "Wood (perm)": "woodPerm",
            Metal: "metal",
            Brick: "brick",
            Stone: "stone",
            Concrete: "concrete",
            Glass: "glass",
            Cobalt: "cobalt",
        };
        page.addBinding(config, "material", {
            label: "Material",
            options: materialOpts,
        }).on("change", (e) => {
            this.display.walls?.setConfig({ material: e.value });
            // Material change resets the explicit wall-type pick to the
            // first member of the new pool so the dropdown stays valid.
            const pool = getWallsForMaterial(e.value);
            const next = pool[0]?.type ?? "";
            config.wallType = next;
            this.display.walls?.setConfig({ wallType: next });
            rebuildWallTypeBinding();
        });

        page.addBinding(config, "snap", { label: "Grid snap" }).on(
            "change",
            (e) => {
                this.display.walls?.setConfig({ snap: e.value });
            },
        );

        page.addBinding(config, "autoFit", { label: "Auto-fit length" }).on(
            "change",
            (e) => {
                this.display.walls?.setConfig({ autoFit: e.value });
            },
        );

        // Wall-type dropdown lives in its own folder so we can dispose
        // it cleanly when the material filter changes the option set.
        const typeFolder = page.addFolder({ title: "Wall type", expanded: true });
        let typeBinding: ReturnType<TabPageApi["addBinding"]> | undefined;

        // Catalog-size readout so a too-narrow material filter is
        // visible at a glance.
        const status = { walls: getWallsForMaterial(config.material).length };
        const statusBind = page.addBinding(status, "walls", {
            readonly: true,
            label: "In catalog",
        });

        const rebuildWallTypeBinding = () => {
            if (typeBinding) {
                typeBinding.dispose();
                typeBinding = undefined;
            }
            const pool = getWallsForMaterial(config.material);
            status.walls = pool.length;
            statusBind.refresh();
            if (pool.length === 0) return;
            // Seed wallType to first if unset / out-of-pool so the
            // bound value matches the option list.
            if (!pool.some((w) => w.type === config.wallType)) {
                config.wallType = pool[0].type;
                this.display.walls?.setConfig({ wallType: config.wallType });
            }
            const opts: Record<string, string> = {};
            for (const w of pool) {
                // Label includes the natural length so picking by sight
                // is realistic. Length is `longExtent * 2` world units.
                opts[`${w.type}  (${(w.longExtent * 2).toFixed(1)}u)`] = w.type;
            }
            typeBinding = typeFolder.addBinding(config, "wallType", {
                label: "Type",
                options: opts,
            });
            typeBinding.on("change", (e) => {
                this.display.walls?.setConfig({ wallType: e.value });
            });
        };
        rebuildWallTypeBinding();
    }

    /**
     * Phase-3 Obstacles + Loot tabs. Same surface, different catalog.
     *
     * Layout:
     *   - Enable / Search / Type dropdown / Snap / Ori
     *   - "Catalog markers" toggle (always-on visualization for loot)
     *   - Pool-mode folder: weighted dict editor + add/remove buttons
     *
     * Picking a row from the search-filtered Type dropdown writes
     * `selectedType` on the placement tool. Switching tabs (kind)
     * resets the pool dict so we don't accidentally export an obstacle
     * pool that contains loot tiers.
     */
    private buildPlacementTab(page: TabPageApi, kind: PlacementKind) {
        const local: PlacementToolConfig = {
            enabled: false,
            kind,
            selectedType: "",
            snap: true,
            ori: 0,
            poolMode: false,
            pool: {},
            showMarkers: kind === "loot",
            lootMode: "tier",
            lootItem: "",
            lootCount: 1,
        };
        // Push the marker-default into the tool immediately so the Loot
        // tab shows markers from frame one without the user toggling.
        if (kind === "loot") {
            this.display.placement?.setConfig({ showMarkers: true });
        }

        const enabledBinding = page.addBinding(local, "enabled", {
            label: "Enable",
        });
        enabledBinding.on("change", (e) => {
            // Switching to this tab's kind happens here too â€” the
            // tool is shared across both tabs, so enabling re-asserts
            // the kind in case the other tab last touched it.
            this.display.placement?.setConfig({
                enabled: e.value,
                kind: local.kind,
                selectedType: local.selectedType,
                snap: local.snap,
                ori: local.ori,
                poolMode: local.poolMode,
                pool: { ...local.pool },
                lootMode: local.lootMode,
                lootItem: local.lootItem,
                lootCount: local.lootCount,
            });
        });
        // Tab-switch auto-disable hook (see registerTabDeactivator).
        this.registerTabDeactivator(this.placementTabTitle(kind), () => {
            if (!local.enabled) return;
            local.enabled = false;
            enabledBinding.refresh();
            this.display.placement?.setConfig({ enabled: false });
        });

        const search = { query: "" };
        page.addBinding(search, "query", { label: "Search" }).on(
            "change",
            () => rebuildTypeDropdown(),
        );

        const typeFolder = page.addFolder({ title: "Type", expanded: true });
        let typeBinding: ReturnType<TabPageApi["addBinding"]> | undefined;

        const status = { matches: 0 };
        const statusBind = page.addBinding(status, "matches", {
            readonly: true,
            label: "Matches",
        });

        const rebuildTypeDropdown = () => {
            if (typeBinding) {
                typeBinding.dispose();
                typeBinding = undefined;
            }
            const pool = filterCatalog(local.kind, search.query);
            status.matches = pool.length;
            statusBind.refresh();
            if (pool.length === 0) return;
            // Cap the dropdown so a blank query in the obstacle catalog
            // (~hundreds of entries) doesn't make tweakpane unusable.
            // The user narrows by typing in Search; we expose the
            // current cap in the folder title so it's discoverable.
            const CAP = 200;
            const capped = pool.slice(0, CAP);
            typeFolder.title = `Type (${capped.length}${pool.length > CAP ? ` of ${pool.length}` : ""})`;
            if (!capped.some((e) => e.type === local.selectedType)) {
                local.selectedType = capped[0].type;
                this.display.placement?.setConfig({
                    selectedType: local.selectedType,
                });
            }
            const opts: Record<string, string> = {};
            for (const e of capped) opts[e.displayLabel] = e.type;
            typeBinding = typeFolder.addBinding(local, "selectedType", {
                label: "Type",
                options: opts,
            });
            typeBinding.on("change", (e) => {
                this.display.placement?.setConfig({ selectedType: e.value });
            });
        };
        rebuildTypeDropdown();

        page.addBinding(local, "snap", { label: "Grid snap" }).on(
            "change",
            (e) => this.display.placement?.setConfig({ snap: e.value }),
        );
        page.addBinding(local, "ori", {
            label: "Ori (Q/E)",
            options: { "0Â°": 0, "90Â°": 1, "180Â°": 2, "270Â°": 3 },
        }).on("change", (e) =>
            this.display.placement?.setConfig({ ori: e.value }),
        );
        page.addBinding(local, "showMarkers", { label: "Show markers" }).on(
            "change",
            (e) => this.display.placement?.setConfig({ showMarkers: e.value }),
        );

        // Pool-mode folder. Pool entries are stored as a flat record so
        // tweakpane can bind weights as numeric inputs. We rebuild the
        // weight bindings whenever entries are added/removed.
        const poolFolder = page.addFolder({
            title: "Pool mode (weighted)",
            expanded: false,
        });
        poolFolder.addBinding(local, "poolMode", { label: "Use pool" }).on(
            "change",
            (e) => this.display.placement?.setConfig({ poolMode: e.value }),
        );

        const addBuf = { add: "" };
        poolFolder.addBinding(addBuf, "add", {
            label: "Add type",
        });
        poolFolder
            .addButton({ title: "Add to pool" })
            .on("click", () => {
                const t = addBuf.add.trim() || local.selectedType;
                if (!t) return;
                if (!(t in local.pool)) {
                    local.pool[t] = 1;
                    rebuildPoolEntries();
                    syncPool();
                }
                addBuf.add = "";
            });
        poolFolder.addButton({ title: "Clear pool" }).on("click", () => {
            local.pool = {};
            rebuildPoolEntries();
            syncPool();
        });

        // Subfolder holding one numeric binding per pool entry. Recreated
        // wholesale on add/remove since tweakpane has no per-binding
        // remove API on object-shaped bindings.
        const entriesFolder = poolFolder.addFolder({
            title: "Entries",
            expanded: true,
        });
        const entryBindings: Array<{ dispose(): void }> = [];

        const syncPool = () => {
            this.display.placement?.setPool(local.pool);
        };

        const rebuildPoolEntries = () => {
            for (const b of entryBindings) b.dispose();
            entryBindings.length = 0;
            const keys = Object.keys(local.pool).sort();
            for (const key of keys) {
                const row = poolFolder.addFolder({
                    title: key,
                    expanded: false,
                });
                entryBindings.push(row);
                const weightBind = row.addBinding(local.pool, key, {
                    label: "weight",
                    min: 0,
                    step: 1,
                });
                weightBind.on("change", () => syncPool());
                row.addButton({ title: "Remove" }).on("click", () => {
                    delete local.pool[key];
                    rebuildPoolEntries();
                    syncPool();
                });
            }
            // The Entries inner folder is empty in this layout (rows
            // live as siblings). Hide it to reduce visual noise when
            // pool is empty; tweakpane has no hidden API so we just
            // re-title to convey state.
            entriesFolder.title = keys.length === 0 ? "Entries (empty)" : "Entries";
        };
        rebuildPoolEntries();

        // Loot tab: "Specific item" mode lets the user pin a guaranteed
        // pickup. We synthesize a single-item loot_spawner def at
        // commit time (see PlacementTool.commit + ensureLootItemSpawnerDef);
        // the synthetic def is auto-saved as an override and the
        // server's loot_spawner case spawns the literal item directly.
        if (kind === "loot") {
            const itemFolder = page.addFolder({
                title: "Specific item",
                expanded: false,
            });
            itemFolder.addBinding(local, "lootMode", {
                label: "Mode",
                options: { "Loot table": "tier", "Specific item": "item" },
            }).on("change", (e) =>
                this.display.placement?.setConfig({ lootMode: e.value }),
            );

            const itemSearch = { query: "" };
            itemFolder.addBinding(itemSearch, "query", { label: "Search" }).on(
                "change",
                () => rebuildItemDropdown(),
            );
            const itemTypeFolder = itemFolder.addFolder({
                title: "Item",
                expanded: true,
            });
            let itemBinding: ReturnType<TabPageApi["addBinding"]> | undefined;

            const rebuildItemDropdown = () => {
                if (itemBinding) {
                    itemBinding.dispose();
                    itemBinding = undefined;
                }
                const all = getLootItemCatalog();
                const q = itemSearch.query.trim().toLowerCase();
                const pool = q
                    ? all.filter(
                          (e) =>
                              e.type.toLowerCase().includes(q) ||
                              e.displayLabel.toLowerCase().includes(q),
                      )
                    : all;
                if (pool.length === 0) return;
                const CAP = 200;
                const capped = pool.slice(0, CAP);
                itemTypeFolder.title = `Item (${capped.length}${pool.length > CAP ? ` of ${pool.length}` : ""})`;
                if (!capped.some((e) => e.type === local.lootItem)) {
                    local.lootItem = capped[0].type;
                    this.display.placement?.setConfig({
                        lootItem: local.lootItem,
                    });
                }
                const opts: Record<string, string> = {};
                for (const e of capped) opts[e.displayLabel] = e.type;
                itemBinding = itemTypeFolder.addBinding(local, "lootItem", {
                    label: "Item",
                    options: opts,
                });
                itemBinding.on("change", (e) =>
                    this.display.placement?.setConfig({ lootItem: e.value }),
                );
            };
            rebuildItemDropdown();

            itemFolder.addBinding(local, "lootCount", {
                label: "Count",
                min: 1,
                max: 200,
                step: 1,
            }).on("change", (e) =>
                this.display.placement?.setConfig({ lootCount: e.value }),
            );
        }

        // Per-tab Undo last (Phase-9 polish). Pops the most recently
        // *placed* entry off the active building by object identity,
        // so concurrent edits from other tools don't make us delete
        // the wrong row. See PlacementTool.undoLast.
        page.addButton({ title: "Undo last placement" }).on("click", () => {
            this.display.placement?.undoLast();
        });
    }

    /**
     * Phase-4 Floor / Ceiling / MapObst tabs. All three drive the
     * shared {@link import("./editorPainter").PainterTool} with a
     * different `target`. Per-tab state is local; on Enable we copy
     * the entire local config into the tool so the painter always
     * reflects the tab the user just enabled (matters when switching
     * between e.g. Floor and Ceiling â€” both can have Enable on but
     * only one owns the painter at a time).
     */
    private buildPainterTab(page: TabPageApi, target: PainterTarget) {
        const local: PainterToolConfig = {
            enabled: false,
            target,
            snap: true,
            surfaceType: "concrete",
            surfaceIsBright: false,
            ceilingZoomOutPadding: 2,
            ceilingZoom: 0,
            ceilingNoZoom: false,
            showExisting: true,
        };
        // Push showExisting=true into the tool right away so the
        // overlay is visible even before the user enables the tool â€”
        // it's the most useful read-only inspection mode for these.
        this.display.painter?.setConfig({
            target,
            showExisting: true,
        });

        page.addBinding(local, "enabled", { label: "Enable" }).on(
            "change",
            (e) => {
                this.display.painter?.setConfig({
                    enabled: e.value,
                    target: local.target,
                    snap: local.snap,
                    surfaceType: local.surfaceType,
                    surfaceIsBright: local.surfaceIsBright,
                    ceilingZoomOutPadding: local.ceilingZoomOutPadding,
                    ceilingZoom: local.ceilingZoom,
                    ceilingNoZoom: local.ceilingNoZoom,
                    showExisting: local.showExisting,
                });
            },
        );
        // Painter tabs (Floor / Ceiling / MapObst) all map onto the
        // same TabTitle dictionary used by the deactivator registry.
        const painterTabTitle: TabTitle =
            target === "floor"
                ? "Floor"
                : target === "ceiling"
                  ? "Ceiling"
                  : "MapObst";
        this.registerTabDeactivator(painterTabTitle, () => {
            if (!local.enabled) return;
            local.enabled = false;
            this.pane.refresh();
            this.display.painter?.setConfig({ enabled: false });
        });

        page.addBinding(local, "snap", { label: "Grid snap" }).on(
            "change",
            (e) => this.display.painter?.setConfig({ snap: e.value }),
        );
        page.addBinding(local, "showExisting", {
            label: "Show existing rects",
        }).on("change", (e) => {
            // Keep the overlay in sync with whatever target *this* tab
            // owns â€” switching tabs flips target via Enable.
            this.display.painter?.setConfig({
                showExisting: e.value,
                target: local.target,
            });
        });

        if (target === "floor") {
            // Surface picker: dropdown of common types + free-form
            // "Custom" field for one-offs (e.g. theme-specific names
            // some buildings use).
            const surfaceOpts: Record<string, string> = {};
            for (const s of COMMON_SURFACE_TYPES) surfaceOpts[s] = s;
            page.addBinding(local, "surfaceType", {
                label: "Surface",
                options: surfaceOpts,
            }).on("change", (e) =>
                this.display.painter?.setConfig({ surfaceType: e.value }),
            );
            const customBuf = { custom: "" };
            page.addBinding(customBuf, "custom", { label: "Custom type" });
            page.addButton({ title: "Use custom" }).on("click", () => {
                const t = customBuf.custom.trim();
                if (!t) return;
                local.surfaceType = t;
                this.display.painter?.setConfig({ surfaceType: t });
            });
            page.addBinding(local, "surfaceIsBright", {
                label: "isBright",
            }).on("change", (e) =>
                this.display.painter?.setConfig({ surfaceIsBright: e.value }),
            );
        } else if (target === "ceiling") {
            page.addBinding(local, "ceilingZoomOutPadding", {
                label: "ZoomOut pad",
                min: 0,
                max: 16,
                step: 0.5,
            }).on("change", (e) =>
                this.display.painter?.setConfig({
                    ceilingZoomOutPadding: e.value,
                }),
            );
            page.addBinding(local, "ceilingZoom", {
                label: "Zoom (0=def)",
                min: 0,
                max: 64,
                step: 1,
            }).on("change", (e) =>
                this.display.painter?.setConfig({ ceilingZoom: e.value }),
            );
            page.addBinding(local, "ceilingNoZoom", {
                label: "noZoom",
            }).on("change", (e) =>
                this.display.painter?.setConfig({ ceilingNoZoom: e.value }),
            );
        }
        // mapObst has no extra parameters â€” it's a pure rect collector.

        page.addButton({ title: "Undo last" }).on("click", () => {
            // Make sure the painter's target matches this tab so undo
            // always pops the right list, even if the user toggled
            // tabs without enabling first.
            this.display.painter?.setConfig({ target: local.target });
            this.display.painter?.undoLast();
        });
    }

    /**
     * Phase-5 Layers tab. For structure roots: switch active layer
     * (0/1), tweak per-layer pos/ori/underground, manage stairs, and
     * add a basement layer when only one is present. For building
     * roots: a single button wraps the building in a generated
     * structure + empty basement so the rest of the layer/stair
     * controls become available.
     */
    private buildLayersTab(page: TabPageApi) {
        // Tweakpane lacks a "rebuild whole tab" API, so we hold the
        // dynamic content under a single folder and tear it down +
        // rebuild whenever the structure topology changes.
        const dyn = page.addFolder({ title: "Active root", expanded: true });
        let dynChildren: Array<{ dispose(): void }> = [];

        const clearDyn = () => {
            for (const c of dynChildren) c.dispose();
            dynChildren = [];
        };

        const rebuild = () => {
            clearDyn();
            const layers = this.display.layers;
            if (!layers) return;

            const rootType = this.display.state.rootType;
            const rootDef = rootType
                ? this.display.state.getDef(rootType)
                : undefined;
            if (!rootDef) {
                const empty = { msg: "(no root loaded)" };
                const note = dyn.addBinding(empty, "msg", {
                    readonly: true,
                    label: "",
                });
                dynChildren.push(note);
                return;
            }

            // Always show the root type/kind so the user knows what
            // they're operating on.
            const info = { type: rootType ?? "", kind: rootDef.type };
            const t1 = dyn.addBinding(info, "type", { readonly: true, label: "Root" });
            const t2 = dyn.addBinding(info, "kind", { readonly: true, label: "Kind" });
            dynChildren.push(t1, t2);

            if (rootDef.type === "building") {
                // Building root â†’ only the wrap action is meaningful.
                const wrap = dyn.addButton({
                    title: "Wrap as structure (+ basement)",
                });
                wrap.on("click", () => {
                    layers.wrapBuildingAsStructure();
                    rebuild();
                });
                dynChildren.push(wrap);
                return;
            }

            if (rootDef.type !== "structure") {
                const noteState = { msg: "Layers controls require a building or structure root." };
                const note = dyn.addBinding(noteState, "msg", {
                    readonly: true,
                    label: "",
                });
                dynChildren.push(note);
                return;
            }

            // Structure root: layer switcher + per-layer editors.
            const structure = rootDef as import("../../../shared/defs/mapObjectsTyping").StructureDef;
            const layerOpts: Record<string, number> = {};
            for (let i = 0; i < structure.layers.length; i++) {
                const l = structure.layers[i];
                const tag = l.underground ? "basement" : "surface";
                layerOpts[`Layer ${i}: ${l.type}  (${tag})`] = i;
            }
            const sel = { active: this.display.activeLayer };
            const activeBind = dyn.addBinding(sel, "active", {
                label: "Active layer",
                options: layerOpts,
            });
            activeBind.on("change", (e) => {
                layers.setActiveLayer(e.value);
            });
            dynChildren.push(activeBind);

            // Per-layer subfolders with pos/ori/underground tweaks.
            for (let i = 0; i < structure.layers.length; i++) {
                const layer = structure.layers[i];
                const folder = dyn.addFolder({
                    title: `Layer ${i} â€” ${layer.type}`,
                    expanded: i === this.display.activeLayer,
                });
                dynChildren.push(folder);
                const view = {
                    x: layer.pos.x,
                    y: layer.pos.y,
                    ori: layer.ori % 4,
                    underground: !!layer.underground,
                };
                const writeBack = () => {
                    const claimed = this.display.state.claim(rootType!) as
                        | typeof structure
                        | undefined;
                    if (!claimed) return;
                    const target = claimed.layers[i];
                    if (!target) return;
                    target.pos.x = view.x;
                    target.pos.y = view.y;
                    target.ori = view.ori;
                    target.underground = view.underground;
                    this.display.state.notify();
                };
                folder.addBinding(view, "x", { step: 0.5, label: "pos.x" })
                    .on("change", writeBack);
                folder.addBinding(view, "y", { step: 0.5, label: "pos.y" })
                    .on("change", writeBack);
                folder.addBinding(view, "ori", {
                    label: "ori",
                    options: { "0Â°": 0, "90Â°": 1, "180Â°": 2, "270Â°": 3 },
                }).on("change", writeBack);
                folder.addBinding(view, "underground", { label: "underground" })
                    .on("change", writeBack);
            }

            // Add-basement when there's only a surface layer.
            if (structure.layers.length < 2) {
                const add = dyn.addButton({ title: "Add basement layer" });
                add.on("click", () => {
                    layers.addBasementLayer();
                    rebuild();
                });
                dynChildren.push(add);
            }

            // Stairs subfolder. List + per-entry remove + Add button.
            const stairsFolder = dyn.addFolder({
                title: `Stairs (${structure.stairs.length})`,
                expanded: false,
            });
            dynChildren.push(stairsFolder);
            for (let i = 0; i < structure.stairs.length; i++) {
                const s = structure.stairs[i];
                const row = stairsFolder.addFolder({
                    title: `Stair ${i}`,
                    expanded: false,
                });
                // Show midpoint + downDir as readouts. Editing of the
                // collision rect itself is left to a future phase
                // (drag-rect tool against stairs[]); the user can
                // delete + re-add to "move" one for now.
                const mid = {
                    x: (s.collision.min.x + s.collision.max.x) / 2,
                    y: (s.collision.min.y + s.collision.max.y) / 2,
                    dx: s.downDir.x,
                    dy: s.downDir.y,
                };
                row.addBinding(mid, "x", { readonly: true, label: "mid.x" });
                row.addBinding(mid, "y", { readonly: true, label: "mid.y" });
                row.addBinding(mid, "dx", { readonly: true, label: "down.x" });
                row.addBinding(mid, "dy", { readonly: true, label: "down.y" });
                row.addButton({ title: "Remove" }).on("click", () => {
                    layers.removeStair(i);
                    rebuild();
                });
            }
            const addStair = stairsFolder.addButton({ title: "Add default stairs" });
            addStair.on("click", () => {
                layers.addDefaultStairs();
                rebuild();
            });
        };

        rebuild();

        // The Browse tab can switch the root via the object picker â€”
        // re-render the Layers tab whenever state changes so the
        // dynamic folders stay in sync. Same hook used by the
        // selection inspector.
        this.display.state.onChange(() => rebuild());
    }

    /**
     * Phase-7 Test tab. Toggles client-only sandbox mode so the
     * authored building can be walked + melee'd against shared
     * collider/coldet. The toggle flips
     * {@link import("./editorDisplay").EditorDisplay.activeTool} via
     * {@link import("./editorTest").TestTool.setEnabled}, which also
     * causes main.ts to route per-frame input to the test tool and
     * idle every editing tool.
     *
     * Movement speed is exposed as a slider for "I want to inspect
     * a tight corridor at walking pace" and "I want to fly across
     * the map" both being one-knob away. Reset position drops the
     * player back at the active building's center so users can
     * recover from getting wedged.
     */
    private buildTestTab(page: TabPageApi) {
        const local = {
            enabled: false,
            speed: 12,
        };

        page.addBinding(local, "enabled", { label: "Test mode" }).on(
            "change",
            (e) => {
                this.display.test?.setEnabled(e.value);
            },
        );
        // Tabbing away from Test should drop the user out of test
        // mode so the canvas inputs go back to camera-pan / select.
        this.registerTabDeactivator("Test", () => {
            if (!local.enabled) return;
            local.enabled = false;
            this.pane.refresh();
            this.display.test?.setEnabled(false);
        });

        page.addBinding(local, "speed", {
            label: "Move speed",
            min: 2,
            max: 40,
            step: 1,
        }).on("change", (e) => {
            if (this.display.test) this.display.test.speed = e.value;
        });

        // Help text â€” Tweakpane has no static label, so a disabled
        // button is the cleanest single-line readout.
        page.addButton({
            title: "Controls: WASD move, Mouse aim, LMB melee",
            disabled: true,
        });
        page.addButton({
            title: "Notes: Hits despawn destructibles only; respawn restores them.",
            disabled: true,
        });

        page.addButton({ title: "Reset to building center" }).on("click", () => {
            // Drop the player back at the map center (which is where
            // the active building / structure was spawned).
            const center = v2.create(
                this.display.map.width / 2,
                this.display.map.height / 2,
            );
            this.display.setPlayerPos(center);
        });

        page.addButton({ title: "Respawn building (clears damage)" }).on(
            "click",
            () => {
                // Test-mode hits delete obstacles outright but leave
                // the edit doc untouched â€” a respawn rebuilds them.
                this.display.respawn();
            },
        );
    }

    /**
     * Phase-8 Save tab. Surfaces every dirty def in the edit doc
     * (anything in {@link import("./editorState").EditorState.defs}
     * that diverges from the canonical {@link MapObjectDefs} entry â€”
     * including Phase-5 synthetic basements / wrappers, which never
     * existed in MapObjectDefs and are therefore always dirty).
     *
     * Per dirty def the user can:
     *   - Save to disk (PUT to the dev plugin's side-car folder).
     *   - Copy a TS object literal to clipboard.
     *   - Download as `<type>.json` (browser fallback).
     *
     * Plus bulk Save All / Discard All. Save All loops the per-def
     * save endpoint; Discard All rebuilds the doc from scratch by
     * calling state.loadRoot(rootType) so the user can recover from
     * mistakes without reloading the page.
     *
     * Auto-rebuilds on state.onChange so the dirty list stays current.
     */
    private buildSaveTab(page: TabPageApi) {
        const dyn = page.addFolder({ title: "Dirty defs", expanded: true });
        let dynChildren: Array<{ dispose(): void }> = [];

        const status = { dirty: 0, lastSaved: "(none)" };
        const dirtyBind = page.addBinding(status, "dirty", {
            readonly: true,
            label: "Dirty count",
        });
        const lastBind = page.addBinding(status, "lastSaved", {
            readonly: true,
            label: "Last result",
        });

        const setStatus = (msg: string) => {
            status.lastSaved = msg;
            lastBind.refresh();
        };

        const clearDyn = () => {
            for (const c of dynChildren) c.dispose();
            dynChildren = [];
        };

        const rebuild = () => {
            clearDyn();
            const dirty = collectDirty(this.display.state);
            status.dirty = dirty.length;
            dirtyBind.refresh();

            if (dirty.length === 0) {
                const empty = { msg: "(no dirty defs)" };
                const note = dyn.addBinding(empty, "msg", {
                    readonly: true,
                    label: "",
                });
                dynChildren.push(note);
                return;
            }

            for (const type of dirty) {
                const folder = dyn.addFolder({
                    title: type,
                    expanded: false,
                });
                dynChildren.push(folder);
                const def = this.display.state.defs[type];

                folder.addButton({ title: "Save to overrides" }).on(
                    "click",
                    () => {
                        saveOverride(type, def)
                            .then(() => setStatus(`saved ${type}`))
                            .catch((err) =>
                                setStatus(`save failed: ${err.message}`),
                            );
                    },
                );
                folder.addButton({ title: "Copy TS literal" }).on(
                    "click",
                    () => {
                        const text = exportLiteral(type, def);
                        copyToClipboard(text).then((ok) =>
                            setStatus(
                                ok
                                    ? `copied literal: ${type}`
                                    : `copy failed: ${type}`,
                            ),
                        );
                    },
                );
                folder.addButton({ title: "Download .json" }).on(
                    "click",
                    () => {
                        downloadJson(type, def);
                        setStatus(`downloaded ${type}.json`);
                    },
                );
                folder.addButton({ title: "Delete override" }).on(
                    "click",
                    () => {
                        // Removes the on-disk file but leaves the
                        // in-memory edit doc alone (use Discard All
                        // to also drop in-memory edits).
                        deleteOverride(type)
                            .then(() => setStatus(`deleted ${type}`))
                            .catch((err) =>
                                setStatus(`delete failed: ${err.message}`),
                            );
                    },
                );
            }
        };

        // Bulk operations row.
        page.addButton({ title: "Save all dirty" }).on("click", () => {
            saveAllDirty(this.display.state)
                .then((saved) =>
                    setStatus(
                        saved.length === 0
                            ? "(nothing to save)"
                            : `saved ${saved.length} def(s)`,
                    ),
                )
                .catch((err) => setStatus(`save failed: ${err.message}`));
        });
        page.addButton({ title: "Discard all (reload root)" }).on("click", () => {
            const root = this.display.state.rootType;
            if (!root) {
                setStatus("no root loaded");
                return;
            }
            this.display.state.loadRoot(root);
            setStatus(`reloaded ${root}`);
        });

        rebuild();
        this.display.state.onChange(() => rebuild());
    }

    private buildRenderTab(page: TabPageApi) {
        const addObject = (
            defaultObj: Record<string, unknown>,
            outObj: Record<string, unknown>,
            parentObj: Record<string, unknown>,
            folder: FolderApi | TabPageApi,
            configKey: ConfigKey,
        ) => {
            for (const key in defaultObj) {
                const entry = defaultObj[key];

                if (typeof entry === "object") {
                    const folder2 = folder.addFolder({
                        title: camelCaseToText(key),
                        expanded: true,
                    });
                    addObject(
                        entry as Record<string, unknown>,
                        outObj[key] as Record<string, unknown>,
                        parentObj,
                        folder2,
                        configKey,
                    );
                } else if (typeof entry === "boolean") {
                    const label = camelCaseToText(key);
                    const fbind = folder.addBinding(outObj, key, { label });
                    fbind.on("change", () => {
                        this.config.set(configKey, parentObj as ConfigType[ConfigKey]);
                    });
                }
            }
        };
        addObject(
            debugRenderConfig,
            this.renderParams,
            this.renderParams,
            page,
            "debugRenderer",
        );
    }

    m_update(input: InputHandler) {
        let zoom = this.params.zoom;

        if (input.keyPressed(Key.Plus) || input.mouseWheelState === MouseWheel.Down) {
            zoom -= ZOOM_STEP;
        }

        if (input.keyPressed(Key.Minus) || input.mouseWheelState === MouseWheel.Up) {
            zoom += ZOOM_STEP;
        }

        zoom = math.clamp(zoom, MIN_ZOOM, MAX_ZOOM);
        if (zoom !== this.params.zoom) {
            this.params.zoom = zoom;
            this.zoomBind.refresh();
            this.config.set("buildingEditor", this.params);
        }

        this.config.config.debugRenderer = this.renderParams;
    }
}