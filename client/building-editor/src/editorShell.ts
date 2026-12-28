import { MapDefs } from "../../../shared/defs/mapDefs";
import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type {
    BuildingDef,
    MapObjectDef,
    ObstacleDef,
    StructureDef,
} from "../../../shared/defs/mapObjectsTyping";
import { math } from "../../../shared/utils/math";
import { v2 } from "../../../shared/utils/v2";
import {
    type BuildingEditorConfig,
    type ConfigKey,
    type ConfigManager,
    type ConfigType,
    debugRenderConfig,
} from "../../src/config";
import type { InputHandler } from "../../src/input";
import {
    type EditorDisplay,
    getStructureLayerGameLayer,
    type RoofDisplayMode,
} from "./editorDisplay";
import {
    clear,
    el,
    intToRgb,
    makeButton,
    makeCheckbox,
    makeColorInput,
    makeNumberInput,
    makeRow,
    makeSection,
    makeSelect,
    makeTextInput,
    rgbToInt,
} from "./editorDom";
import {
    COMMON_SURFACE_TYPES,
    ensureCeilingSection,
    getCeilingSection,
    type PainterTarget,
} from "./editorPainter";
import {
    ensureLootItemSpawnerDef,
    filterCatalog,
    getLootItemCatalog,
    type PlacementKind,
} from "./editorPlacement";
import { renderMinimapPreview } from "./editorMinimap";
import {
    collectDirty,
    copyToClipboard,
    deleteOverride,
    downloadJson,
    exportLiteral,
    saveAllDirty,
    saveOverride,
} from "./editorSave";
import {
    computeAutoFitWallScale,
    createSpriteThumbEl,
    getLoadedSpriteCatalog,
    getObjectVisual,
    openVisualPickerModal,
    type SpriteCategory,
    type VisualPickerItem,
} from "./editorSprites";
import { VALID_TYPE_RX } from "./editorState";
import { TEST_GUN_PRESETS, TEST_MELEE_PRESETS } from "./editorTest";
import {
    getCustomWallTypes,
    getWallsForMaterial,
    type WallMaterial,
    type WallToolConfig,
} from "./editorWalls";

type ToolId =
    | "select"
    | "walls"
    | "props"
    | "loot"
    | "paint"
    | "sprites"
    | "shapes"
    | "ground"
    | "layers"
    | "test";

interface ToolDef {
    id: ToolId;
    label: string;
    icon: string;
    hotkey: string;
    hint: string;
}

const TOOL_DEFS: ToolDef[] = [
    {
        id: "select",
        label: "Select",
        icon: "↖",
        hotkey: "1",
        hint: "Drag empty: box-select • Shift+Click: multi • Q/E: rotate • Arrows: nudge • Ctrl+C/V/D • MMB/RMB/Space: pan",
    },
    {
        id: "walls",
        label: "Walls",
        icon: "▬",
        hotkey: "2",
        hint: "Left-drag: draw wall (Shift=free) • MMB/RMB/Space+Drag: pan • Ctrl+Z: undo",
    },
    {
        id: "props",
        label: "Props",
        icon: "⬚",
        hotkey: "3",
        hint: "Left-click: place • Q/E: rotate • Shift: free snap • MMB/RMB/Space+Drag: pan",
    },
    {
        id: "loot",
        label: "Loot",
        icon: "✦",
        hotkey: "4",
        hint: "Left-click: place loot spawner • MMB/RMB/Space+Drag: pan • Ctrl+Z: undo",
    },
    {
        id: "paint",
        label: "Paint",
        icon: "▤",
        hotkey: "5",
        hint: "Click rect: select/move/resize (Del=remove) • Drag empty (or Alt+Drag): paint new rect",
    },
    {
        id: "sprites",
        label: "Sprites",
        icon: "▣",
        hotkey: "6",
        hint: "Click floor/ceiling sprite: select • Drag: move • Q/E: rotate • Arrows: nudge • Del: remove",
    },
    {
        id: "shapes",
        label: "Shapes",
        icon: "◈",
        hotkey: "7",
        hint: "Left-click empty: add minimap shape • Click shape: select, drag & resize • Del: delete",
    },
    {
        id: "ground",
        label: "Ground",
        icon: "▧",
        hotkey: "8",
        hint: "Left-click empty: add ground patch • Click patch: select, drag & resize • Del: delete",
    },
    {
        id: "layers",
        label: "Layers",
        icon: "☰",
        hotkey: "9",
        hint: "Click stair or mask AABB to move/resize • Q/E: rotate stair downDir • Del: remove",
    },
    {
        id: "test",
        label: "Test",
        icon: "▶",
        hotkey: "0",
        hint: "WASD: move • LMB: fire/melee • 1/2/3/Q: weapons • F: doors • R: reset damage • Esc: exit",
    },
];

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 12;
const ZOOM_FACTOR = 1.15;

function camelCaseToText(str: string): string {
    return str
        .replace(/([A-Z])/g, " $1")
        .split(" ")
        .map((s) => `${s.charAt(0).toUpperCase()}${s.substring(1)}`)
        .join(" ");
}

function isInputFocused(): boolean {
    const a = document.activeElement;
    return (
        a instanceof HTMLInputElement ||
        a instanceof HTMLTextAreaElement ||
        a instanceof HTMLSelectElement
    );
}

export class EditorUi {
    params: typeof BuildingEditorConfig;
    renderParams: typeof debugRenderConfig;

    private rootEl: HTMLDivElement;
    private railBtns = new Map<ToolId, HTMLButtonElement>();
    private dockScroll!: HTMLDivElement;
    private outlinerList!: HTMLDivElement;
    private outlinerFilter = "";
    private outlinerCountEl!: HTMLSpanElement;

    // Top-bar refs
    private objectInput!: HTMLInputElement;
    private objectDatalist!: HTMLDataListElement;
    private mapSelect!: HTMLSelectElement;
    private layerBar!: HTMLDivElement;
    private roofBtns = new Map<RoofDisplayMode, HTMLButtonElement>();
    private gridBtn!: HTMLButtonElement;
    private snapSelect!: HTMLSelectElement;
    private undoBtn!: HTMLButtonElement;
    private redoBtn!: HTMLButtonElement;
    private saveBadge!: HTMLSpanElement;
    private minimapBtn!: HTMLButtonElement;
    private minimapBox!: HTMLDivElement;
    private minimapCanvas!: HTMLCanvasElement;
    private minimapVisible = false;

    // Status bar refs
    private statusHintEl!: HTMLSpanElement;
    private statusToastEl!: HTMLSpanElement;
    private statusCursorEl!: HTMLSpanElement;
    private statusZoomEl!: HTMLSpanElement;
    private statusLayerEl!: HTMLSpanElement;
    private toastTimer: ReturnType<typeof setTimeout> | undefined;

    // Popovers / Modals
    private activePopover: "debug" | "save" | null = null;
    private popoverEl: HTMLDivElement | null = null;
    private modalEl: HTMLDivElement | null = null;

    // Active tool & sub-tool state
    private currentTool: ToolId = "select";
    private propsKind: Exclude<PlacementKind, "loot"> = "obstacle";
    private propsSearch = "";
    private lootSearch = "";
    private lootItemSearch = "";
    private paintTarget: PainterTarget = "floor";
    private newCeilingImg = {
        sprite: "",
        x: 0,
        y: 0,
        rot: 0,
        scale: 0.5,
        alpha: 1,
        tintRgb: { r: 255, g: 255, b: 255 },
        removeOnDamaged: false,
    };

    // Camera pan state
    private spaceDown = false;
    private panMode: "none" | "always" | "selectEmpty" = "none";

    constructor(
        public config: ConfigManager,
        public display: EditorDisplay,
    ) {
        this.params = this.config.get("buildingEditor")!;
        this.renderParams = this.config.get("debugRenderer")!;

        this.rootEl = document.getElementById("editor-ui") as HTMLDivElement;
        clear(this.rootEl);

        this.buildShell();
        this.installCanvasNavigation();
        this.installKeyboardShortcuts();
        this.installBeforeUnloadGuard();

        // Subscriptions
        this.display.state.onChange(() => {
            this.refreshTopBar();
            this.refreshOutliner();
            this.renderToolPanel();
            this.refreshMinimap();
            if (this.activePopover === "save") this.renderSavePopover();
        });
        this.display.sprites.onChange(() => {
            if (this.currentTool === "sprites") this.renderToolPanel();
        });
        this.display.selection.onChange(() => {
            this.refreshOutliner();
            if (this.currentTool === "select") this.renderToolPanel();
        });
        this.display.layers.onChange(() => {
            this.refreshTopBar();
            this.refreshOutliner();
            this.renderToolPanel();
        });
        this.display.test.onChange(() => {
            if (this.currentTool === "test") this.renderToolPanel();
        });
        this.display.walls.onChange(() => {
            if (this.currentTool === "walls") this.renderToolPanel();
        });
        this.display.placement.onChange(() => {
            if (this.currentTool === "props" || this.currentTool === "loot") {
                this.renderToolPanel();
            }
        });
        this.display.onUiStateChange(() => {
            this.refreshTopBar();
            this.refreshStatusBar();
        });

        this.selectTool("select");
        this.refreshTopBar();
        this.refreshOutliner();
        this.refreshStatusBar();
    }

    // -----------------------------------------------------------------
    // Shell Construction
    // -----------------------------------------------------------------

    private buildShell(): void {
        const topbar = this.buildTopBar();
        const mid = el("div", "ed-mid");
        const rail = this.buildToolRail();
        const dock = this.buildRightDock();
        mid.append(rail, dock);
        const statusbar = this.buildStatusBar();

        // Floating top-right Minimap Preview widget
        this.minimapBox = el("div", "ed-minimap-box hidden");
        const mmHdr = el("div", "ed-minimap-hdr");
        mmHdr.append(
            el("span", undefined, "Minimap Preview"),
            makeButton("×", () => this.setMinimapVisible(false), { small: true }),
        );
        this.minimapCanvas = document.createElement("canvas");
        this.minimapCanvas.className = "ed-minimap-cvs";
        this.minimapCanvas.width = 256;
        this.minimapCanvas.height = 256;
        this.minimapBox.append(mmHdr, this.minimapCanvas);
        mid.appendChild(this.minimapBox);

        this.rootEl.append(topbar, mid, statusbar);
    }

    private buildTopBar(): HTMLDivElement {
        const bar = el("div", "ed-topbar");
        bar.appendChild(el("div", "ed-brand", "MOLDR"));
        bar.appendChild(el("div", "ed-sep"));

        // Building picker + New / Clone
        const pickerGrp = el("div", "ed-group");
        this.objectInput = el("input", "ed-input mono");
        this.objectInput.style.width = "148px";
        this.objectInput.placeholder = "Building / structure ID...";
        this.objectInput.value = this.display.state.rootType || this.params.object;
        this.objectDatalist = document.createElement("datalist");
        this.objectDatalist.id = "ed-object-datalist";
        this.objectInput.setAttribute("list", this.objectDatalist.id);
        this.refreshObjectDatalist();

        const loadPicked = () => {
            const val = this.objectInput.value.trim();
            if (!val || !MapObjectDefs[val]) {
                this.showToast(`Unknown type: ${val}`);
                return;
            }
            if (!this.confirmDiscardIfDirty()) {
                this.objectInput.value = this.display.state.rootType;
                return;
            }
            this.params.object = val;
            this.config.set("buildingEditor", this.params);
            this.display.resetObj();
            this.showToast(`Loaded ${val}`);
        };

        this.objectInput.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
                loadPicked();
                this.objectInput.blur();
            }
        });
        this.objectInput.addEventListener("keyup", (e) => e.stopPropagation());

        pickerGrp.append(
            this.objectInput,
            this.objectDatalist,
            makeButton("Load", loadPicked, { small: true }),
            makeButton("+ New", () => this.openNewModal(), {
                small: true,
                title: "Create a brand-new building or structure",
            }),
            makeButton("Clone", () => this.openCloneModal(), {
                small: true,
                title: "Duplicate the current building/structure under a new ID",
            }),
        );
        bar.appendChild(pickerGrp);
        bar.appendChild(el("div", "ed-sep"));

        // Map selector
        const mapGrp = el("div", "ed-group");
        mapGrp.appendChild(el("span", "ed-group-label", "Map"));
        this.mapSelect = makeSelect(
            Object.keys(MapDefs).map((k) => ({ label: k, value: k })),
            this.params.map,
            (val) => {
                if (!(val in MapDefs)) return;
                if (!this.confirmDiscardIfDirty()) {
                    this.refreshTopBar();
                    return;
                }
                this.params.map = val as keyof typeof MapDefs;
                this.config.set("buildingEditor", this.params);
                this.display.resetObj();
                this.showToast(`Map: ${val}`);
            },
        );
        this.mapSelect.style.width = "84px";
        mapGrp.appendChild(this.mapSelect);
        bar.appendChild(mapGrp);

        // Structure layer quick-bar (populated dynamically)
        this.layerBar = el("div", "ed-group");
        bar.appendChild(this.layerBar);

        bar.appendChild(el("div", "ed-sep"));

        // Roof visibility toggle
        const roofGrp = el("div", "ed-group");
        roofGrp.appendChild(el("span", "ed-group-label", "Roof"));
        const roofSeg = el("div", "ed-seg");
        const roofModes: Array<{ mode: RoofDisplayMode; label: string }> = [
            { mode: "auto", label: "Auto" },
            { mode: "show", label: "Show" },
            { mode: "semi", label: "35%" },
            { mode: "hide", label: "Hide" },
        ];
        for (const r of roofModes) {
            const btn = el("button", undefined, r.label);
            btn.type = "button";
            btn.title = `Roof display: ${r.label} (R to cycle)`;
            btn.addEventListener("click", () => this.display.setRoofMode(r.mode));
            this.roofBtns.set(r.mode, btn);
            roofSeg.appendChild(btn);
        }
        roofGrp.appendChild(roofSeg);
        bar.appendChild(roofGrp);

        // Grid + Snap
        const snapGrp = el("div", "ed-group");
        this.gridBtn = makeButton(
            "Grid",
            () => {
                this.params.grid = !this.params.grid;
                this.config.set("buildingEditor", this.params);
                this.refreshTopBar();
            },
            { small: true, title: "Toggle grid (G)" },
        );
        this.snapSelect = makeSelect(
            [
                { label: "Snap Off", value: 0 },
                { label: "Snap 0.1", value: 0.1 },
                { label: "Snap 0.25", value: 0.25 },
                { label: "Snap 0.5", value: 0.5 },
                { label: "Snap 1.0", value: 1 },
            ],
            this.display.snapStep,
            (step) => this.display.setSnapStep(step),
        );
        snapGrp.append(this.gridBtn, this.snapSelect);
        bar.appendChild(snapGrp);

        bar.appendChild(
            makeButton(
                "🎲",
                () => {
                    this.display.rerollPools();
                    this.showToast("Re-rolled weighted pools");
                },
                { small: true, title: "Re-roll random weighted pools" },
            ),
        );

        bar.appendChild(el("div", "ed-spacer"));

        // Undo / Redo
        const histGrp = el("div", "ed-group");
        this.undoBtn = makeButton("↶", () => this.doUndo(), {
            small: true,
            title: "Undo (Ctrl+Z)",
        });
        this.redoBtn = makeButton("↷", () => this.doRedo(), {
            small: true,
            title: "Redo (Ctrl+Y)",
        });
        histGrp.append(this.undoBtn, this.redoBtn);
        bar.appendChild(histGrp);

        bar.appendChild(el("div", "ed-sep"));

        // Game debug overlays popover, Minimap preview toggle & Save
        const rightGrp = el("div", "ed-group");
        this.minimapBtn = makeButton(
            "Minimap",
            () => this.setMinimapVisible(!this.minimapVisible),
            {
                small: true,
                title: "Toggle live minimap preview widget (M)",
            },
        );
        rightGrp.appendChild(this.minimapBtn);
        rightGrp.appendChild(
            makeButton("Debug", () => this.togglePopover("debug"), {
                small: true,
                title: "Game debugRenderer overlays (separate from editor overlays)",
            }),
        );

        const saveBtn = el("button", "ed-btn primary sm");
        saveBtn.type = "button";
        saveBtn.title = "Save all dirty defs to disk (Ctrl+S)";
        this.saveBadge = el("span", "ed-badge clean", "0");
        saveBtn.append(document.createTextNode("Save "), this.saveBadge);
        saveBtn.addEventListener("click", () => void this.doSaveAll());

        const exportBtn = makeButton("▾", () => this.togglePopover("save"), {
            small: true,
            title: "Overrides, Copy TS literal, Download JSON, Discard",
        });

        rightGrp.append(saveBtn, exportBtn);
        bar.appendChild(rightGrp);

        return bar;
    }

    private buildToolRail(): HTMLDivElement {
        const rail = el("div", "ed-rail");
        for (const t of TOOL_DEFS) {
            const btn = el("button", "ed-tool-btn");
            btn.type = "button";
            btn.title = `${t.label} (${t.hotkey}) — ${t.hint}`;
            btn.append(
                el("span", "ed-tool-key", t.hotkey),
                el("span", "ed-tool-icon", t.icon),
                el("span", "ed-tool-lbl", t.label),
            );
            btn.addEventListener("click", () => this.selectTool(t.id));
            this.railBtns.set(t.id, btn);
            rail.appendChild(btn);
        }
        return rail;
    }

    private buildRightDock(): HTMLDivElement {
        const dock = el("div", "ed-dock");
        this.dockScroll = el("div", "ed-dock-scroll");

        // Collapsible Object Outliner at bottom of right dock
        const outliner = el("div", "ed-outliner");
        const hdr = el("div", "ed-section-hdr");
        const titleWrap = el("span");
        titleWrap.textContent = "Outliner ";
        this.outlinerCountEl = el("span", undefined, "(0)");
        this.outlinerCountEl.style.color = "var(--ed-text-muted)";
        titleWrap.appendChild(this.outlinerCountEl);
        const arrow = el("span", undefined, "▾");
        hdr.append(titleWrap, arrow);
        hdr.addEventListener("click", () => {
            const c = !outliner.classList.contains("collapsed");
            outliner.classList.toggle("collapsed", c);
            arrow.textContent = c ? "▸" : "▾";
        });

        const body = el("div", "ed-outliner-body");
        const filterInput = makeTextInput(
            this.outlinerFilter,
            (v) => {
                this.outlinerFilter = v;
                this.refreshOutliner();
            },
            { placeholder: "Filter mapObjects...", live: true },
        );
        filterInput.addEventListener("keydown", (e) => e.stopPropagation());
        this.outlinerList = el("div", "ed-outliner-list");
        body.append(filterInput, this.outlinerList);
        outliner.append(hdr, body);

        dock.append(this.dockScroll, outliner);
        return dock;
    }

    private buildStatusBar(): HTMLDivElement {
        const bar = el("div", "ed-statusbar");
        this.statusHintEl = el("span", "ed-status-hint", "");
        this.statusToastEl = el("span", "ed-status-toast", "");
        const right = el("div", "ed-status-right");
        this.statusCursorEl = el("span", undefined, "X: 0.0  Y: 0.0");
        this.statusZoomEl = el("span", undefined, "100%");
        this.statusLayerEl = el("span", undefined, "L0");
        right.append(this.statusCursorEl, this.statusZoomEl, this.statusLayerEl);
        bar.append(this.statusHintEl, this.statusToastEl, right);
        return bar;
    }

    // -----------------------------------------------------------------
    // Tool Switching (1-click, no separate Enable toggle!)
    // -----------------------------------------------------------------

    private deactivateAllTools(): void {
        if (this.display.walls.config.enabled) {
            this.display.walls.setConfig({ enabled: false });
        }
        if (this.display.placement.config.enabled) {
            this.display.placement.setConfig({ enabled: false });
        }
        if (this.display.painter.config.enabled) {
            this.display.painter.setConfig({ enabled: false });
        }
        if (this.display.sprites.config.enabled) {
            this.display.sprites.setConfig({ enabled: false });
        }
        if (this.display.mapShapes.config.enabled) {
            this.display.mapShapes.setConfig({ enabled: false });
        }
        if (this.display.groundPatches.config.enabled) {
            this.display.groundPatches.setConfig({ enabled: false });
        }
        if (this.display.test.enabled) {
            this.display.test.setEnabled(false);
        }
        this.display.activeTool = "select";
    }

    selectTool(id: ToolId): void {
        this.deactivateAllTools();
        this.currentTool = id;

        for (const [tid, btn] of this.railBtns.entries()) {
            btn.classList.toggle("active", tid === id);
        }

        switch (id) {
            case "select":
                this.display.activeTool = "select";
                break;
            case "layers":
                this.display.activeTool = "layers";
                break;
            case "walls":
                this.display.walls.setConfig({ enabled: true });
                break;
            case "props":
                this.display.placement.setConfig({
                    enabled: true,
                    kind: this.propsKind,
                });
                break;
            case "loot":
                this.display.placement.setConfig({
                    enabled: true,
                    kind: "loot",
                    showMarkers: true,
                });
                break;
            case "paint":
                this.display.painter.setConfig({
                    enabled: true,
                    target: this.paintTarget,
                });
                break;
            case "sprites":
                this.display.sprites.setConfig({ enabled: true });
                break;
            case "shapes":
                this.display.mapShapes.setConfig({ enabled: true });
                this.setMinimapVisible(true);
                break;
            case "ground":
                this.display.groundPatches.setConfig({ enabled: true });
                break;
            case "test":
                this.display.test.setEnabled(true);
                break;
        }

        const def = TOOL_DEFS.find((t) => t.id === id);
        if (def) this.statusHintEl.textContent = def.hint;
        this.renderToolPanel();
    }

    // -----------------------------------------------------------------
    // Refreshers
    // -----------------------------------------------------------------

    private refreshObjectDatalist(): void {
        clear(this.objectDatalist);
        const keys = Object.entries(MapObjectDefs)
            .filter(([, def]) => {
                if (def.type === "loot_spawner") return false;
                if (def.type === "obstacle" && def.isWall) return false;
                return true;
            })
            .map(([k]) => k)
            .sort();
        for (const k of keys) {
            const opt = document.createElement("option");
            opt.value = k;
            this.objectDatalist.appendChild(opt);
        }
    }

    private refreshTopBar(): void {
        const root = this.display.state.rootType;
        if (document.activeElement !== this.objectInput && root) {
            this.objectInput.value = root;
        }
        this.refreshObjectDatalist();

        // Layer quick-bar for structure roots
        clear(this.layerBar);
        const rootDef = root ? this.display.state.getDef(root) : undefined;
        if (rootDef?.type === "structure") {
            const st = rootDef as StructureDef;
            const sep = el("div", "ed-sep");
            this.layerBar.appendChild(sep);
            const seg = el("div", "ed-seg");
            for (let i = 0; i < st.layers.length; i++) {
                const l = st.layers[i];
                const gl = getStructureLayerGameLayer(l, i);
                const tag =
                    gl === 1
                        ? "Basement (L1)"
                        : gl === 4
                          ? "2nd Floor (L4)"
                          : "Surface (L0)";
                const btn = el("button", i === this.display.activeLayer ? "active" : "", tag);
                btn.type = "button";
                btn.title = l.type;
                btn.addEventListener("click", () => this.display.layers.setActiveLayer(i));
                seg.appendChild(btn);
            }
            this.layerBar.appendChild(seg);
        }

        // Roof buttons
        for (const [m, btn] of this.roofBtns.entries()) {
            btn.classList.toggle("active", this.display.roofMode === m);
        }

        // Grid + Snap
        this.gridBtn.classList.toggle("active", !!this.params.grid);

        // Undo / Redo
        const canU = this.display.state.canUndo();
        const canR = this.display.state.canRedo();
        this.undoBtn.disabled = !canU;
        this.redoBtn.disabled = !canR;
        this.undoBtn.title = canU
            ? `Undo: ${this.display.state.undoLabel()} (Ctrl+Z)`
            : "Nothing to undo";
        this.redoBtn.title = canR
            ? `Redo: ${this.display.state.redoLabel()} (Ctrl+Y)`
            : "Nothing to redo";

        // Dirty badge
        const dirtyCount = collectDirty(this.display.state).length;
        this.saveBadge.textContent = String(dirtyCount);
        this.saveBadge.classList.toggle("clean", dirtyCount === 0);

        this.refreshStatusBar();
    }

    private refreshStatusBar(): void {
        this.statusZoomEl.textContent = `${Math.round(this.params.zoom * 100)}%`;
        const gl = this.display.getActiveGameLayer();
        this.statusLayerEl.textContent =
            gl === 1 ? "L1 Basement" : gl === 4 ? "L4 2nd Floor" : "L0 Surface";
    }

    private refreshOutliner(): void {
        clear(this.outlinerList);
        const ctx = this.display.getActiveBuildingContext();
        const def = ctx ? this.display.state.getDef(ctx.type) : undefined;
        if (!ctx || !def || def.type !== "building") {
            this.outlinerCountEl.textContent = "(0)";
            return;
        }
        const objs = def.mapObjects;
        this.outlinerCountEl.textContent = `(${objs.length})`;
        const q = this.outlinerFilter.trim().toLowerCase();

        for (let i = 0; i < objs.length; i++) {
            const entry = objs[i];
            const isPool = typeof entry.type === "object" && entry.type !== null;
            const label = isPool
                ? `{ ${Object.keys(entry.type as Record<string, number>).join(", ")} }`
                : String(entry.type ?? "(empty)");
            if (q && !label.toLowerCase().includes(q) && !String(i).includes(q)) {
                continue;
            }

            let pillText = "OBS";
            let pillCls = "obs";
            if (isPool) {
                pillText = "POOL";
                pillCls = "pool";
            } else if (typeof entry.type === "string") {
                const d = MapObjectDefs[entry.type];
                if (d?.type === "loot_spawner") {
                    pillText = "LOOT";
                    pillCls = "loot";
                } else if (d?.type === "decal") {
                    pillText = "DECAL";
                    pillCls = "decal";
                } else if (d?.type === "building" || d?.type === "structure") {
                    pillText = "BLDG";
                    pillCls = "bldg";
                } else if (d?.type === "obstacle" && (d as ObstacleDef).isWall) {
                    pillText = "WALL";
                    pillCls = "wall";
                }
            }

            const isSelected = this.display.selection.isSlotSelected(ctx.type, i);

            const row = el("div", `ed-list-item${isSelected ? " selected" : ""}`);
            row.append(
                el("span", `ed-pill ${pillCls}`, pillText),
                el("span", "ed-item-name", label),
                el(
                    "span",
                    "ed-item-meta",
                    `${entry.pos.x.toFixed(1)},${entry.pos.y.toFixed(1)}`,
                ),
            );
            row.addEventListener("click", (e: MouseEvent) => {
                if (this.currentTool !== "select") this.selectTool("select");
                this.display.selection.selectBySlot(ctx.type, i, e.shiftKey);
            });
            this.outlinerList.appendChild(row);
        }
    }

    showToast(msg: string): void {
        this.statusToastEl.textContent = msg;
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            this.statusToastEl.textContent = "";
        }, 3000);
    }

    // -----------------------------------------------------------------
    // Right Dock: Tool Panels
    // -----------------------------------------------------------------

    private renderToolPanel(): void {
        const savedScroll = this.dockScroll.scrollTop;
        clear(this.dockScroll);
        switch (this.currentTool) {
            case "select":
                this.renderSelectPanel();
                break;
            case "walls":
                this.renderWallsPanel();
                break;
            case "props":
                this.renderPlacementPanel(this.propsKind, true);
                break;
            case "loot":
                this.renderPlacementPanel("loot", false);
                break;
            case "paint":
                this.renderPaintPanel();
                break;
            case "sprites":
                this.renderSpritesPanel();
                break;
            case "shapes":
                this.renderMapShapesPanel();
                break;
            case "ground":
                this.renderGroundPatchPanel();
                break;
            case "layers":
                this.renderLayersPanel();
                break;
            case "test":
                this.renderTestPanel();
                break;
        }
        this.dockScroll.scrollTop = savedScroll;
    }

    private renderSelectPanel(): void {
        const sel = this.display.selection;
        const selectedList = sel.getSelectedList();

        if (selectedList.length > 1) {
            // ---------- Multi-selection group inspector ----------
            const sec = makeSection(`Selection (${selectedList.length} items)`);
            const counts = new Map<string, number>();
            for (const item of selectedList) {
                counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
            }
            const summary = [...counts.entries()]
                .map(([k, n]) => `${n} ${k}${n > 1 ? "s" : ""}`)
                .join(", ");
            sec.body.appendChild(el("div", "ed-note", summary));

            const rotRow = el("div", "ed-grid2");
            rotRow.append(
                makeButton("↺ Rotate CCW (Q)", () => sel.rotateOri(-1), { small: true }),
                makeButton("↻ Rotate CW (E)", () => sel.rotateOri(1), { small: true }),
                makeButton("⇄ Mirror X", () => sel.mirrorSelected("x"), { small: true }),
                makeButton("⇅ Mirror Y", () => sel.mirrorSelected("y"), { small: true }),
            );
            sec.body.appendChild(rotRow);

            const alignHdr = el("div", "ed-group-label", "Align group");
            sec.body.appendChild(alignHdr);
            const alignGrid = el("div", "ed-grid2");
            alignGrid.style.gridTemplateColumns = "1fr 1fr 1fr";
            alignGrid.append(
                makeButton("⇤ Left", () => sel.alignSelected("left"), { small: true }),
                makeButton("⇔ Ctr X", () => sel.alignSelected("centerX"), { small: true }),
                makeButton("⇥ Right", () => sel.alignSelected("right"), { small: true }),
                makeButton("⤒ Top", () => sel.alignSelected("top"), { small: true }),
                makeButton("⇕ Ctr Y", () => sel.alignSelected("centerY"), { small: true }),
                makeButton("⤓ Bottom", () => sel.alignSelected("bottom"), { small: true }),
            );
            sec.body.appendChild(alignGrid);

            const batchMutate = (
                label: string,
                fn: (e: BuildingDef["mapObjects"][number]) => void,
            ) => {
                this.display.state.pushUndo(label);
                for (const item of selectedList) {
                    const p = this.display.state.claim<BuildingDef>(item.ref.parentBuildingType);
                    const target = p?.type === "building" ? p.mapObjects[item.ref.mapObjectIndex] : undefined;
                    if (target) fn(target);
                }
                this.display.state.notify();
            };

            const batchRow = el("div", "ed-grid2");
            batchRow.append(
                makeButton(
                    "inheritOri = ON",
                    () => batchMutate("Batch inheritOri ON", (e) => { delete e.inheritOri; }),
                    { small: true },
                ),
                makeButton(
                    "inheritOri = OFF",
                    () => batchMutate("Batch inheritOri OFF", (e) => { e.inheritOri = false; }),
                    { small: true },
                ),
            );
            sec.body.appendChild(batchRow);

            const actRow = el("div", "ed-grid2");
            actRow.append(
                makeButton("Duplicate (Ctrl+D)", () => {
                    const n = sel.duplicateSelected();
                    this.showToast(`Duplicated ${n} item(s)`);
                }, { small: true }),
                makeButton("Copy (Ctrl+C)", () => {
                    const n = sel.copySelected();
                    this.showToast(`Copied ${n} item(s)`);
                }, { small: true }),
                makeButton(`Delete ${selectedList.length}`, () => sel.deleteSelected(), {
                    variant: "danger",
                    small: true,
                }),
                makeButton("Clear", () => sel.select(-1), { small: true }),
            );
            sec.body.appendChild(actRow);
            this.dockScroll.appendChild(sec.root);
        } else if (selectedList.length === 1) {
            // ---------- Single-item full inspector ----------
            const picked = selectedList[0];
            const sec = makeSection(`Selection #${picked.ref.mapObjectIndex}`);
            const entry = picked.entry;
            const isPool = typeof entry.type === "object" && entry.type !== null;

            const mutateEntry = (
                label: string,
                fn: (e: BuildingDef["mapObjects"][number]) => void,
                coalesceKey?: string,
            ) => {
                this.display.state.pushUndo(label, coalesceKey);
                const parentDef = this.display.state.claim<BuildingDef>(
                    picked.ref.parentBuildingType,
                );
                if (!parentDef || parentDef.type !== "building") return;
                const target = parentDef.mapObjects[picked.ref.mapObjectIndex];
                if (!target) return;
                fn(target);
                this.display.state.notify();
            };

            sec.body.appendChild(
                makeRow("Kind", makeTextInput(picked.kind, () => {}, { readonly: true })),
            );

            // Inline Type editor (single type vs weighted pool)
            if (!isPool) {
                const typeInput = makeTextInput(
                    typeof entry.type === "string" ? entry.type : "",
                    (val) => {
                        const t = val.trim();
                        if (!t) return;
                        if (!MapObjectDefs[t]) {
                            this.showToast(`Unknown MapObjectDef: ${t}`);
                            return;
                        }
                        mutateEntry("Change object type", (e) => {
                            e.type = t;
                        });
                    },
                    { mono: true },
                );
                typeInput.addEventListener("keydown", (e) => e.stopPropagation());
                sec.body.appendChild(makeRow("Type", typeInput));

                // Specific-item loot quick editor when loot_spawner is selected
                if (picked.kind === "loot_spawner" && typeof entry.type === "string") {
                    const match = /^loot_item__(.+)__x(\d+)$/.exec(entry.type);
                    const lootBox = makeSection("Direct Loot Item Override", !match);
                    const allItems = getLootItemCatalog();
                    let curItem = match ? match[1] : allItems[0]?.type ?? "";
                    let curCount = match ? Number(match[2]) : 1;

                    const applyItem = () => {
                        if (!curItem) return;
                        const synthType = ensureLootItemSpawnerDef(curItem, curCount);
                        const synthDef = MapObjectDefs[synthType];
                        if (synthDef && !this.display.state.defs[synthType]) {
                            this.display.state.registerNewDef(synthType, synthDef);
                        }
                        mutateEntry("Change loot item", (e) => {
                            e.type = synthType;
                        });
                    };

                    const itemFilter = makeTextInput(
                        "",
                        (q) => rebuildSel(q),
                        { placeholder: "Filter items...", live: true },
                    );
                    itemFilter.addEventListener("keydown", (e) => e.stopPropagation());
                    const selHost = el("div");
                    const rebuildSel = (q: string) => {
                        clear(selHost);
                        const lq = q.trim().toLowerCase();
                        const list = lq
                            ? allItems.filter(
                                  (it) =>
                                      it.type.toLowerCase().includes(lq) ||
                                      it.displayLabel.toLowerCase().includes(lq),
                              )
                            : allItems;
                        const cap = list.slice(0, 150);
                        if (cap.length > 0 && !cap.some((it) => it.type === curItem)) {
                            curItem = cap[0].type;
                        }
                        selHost.appendChild(
                            makeRow(
                                "Item",
                                makeSelect(
                                    cap.map((it) => ({ label: it.displayLabel, value: it.type })),
                                    curItem,
                                    (v) => {
                                        curItem = v;
                                        applyItem();
                                    },
                                ),
                            ),
                        );
                    };
                    lootBox.body.appendChild(makeRow("Search", itemFilter));
                    rebuildSel("");
                    lootBox.body.appendChild(selHost);
                    lootBox.body.appendChild(
                        makeRow(
                            "Count",
                            makeNumberInput(
                                curCount,
                                (v) => {
                                    curCount = Math.max(1, Math.round(v));
                                    applyItem();
                                },
                                { min: 1, max: 200, step: 1 },
                            ),
                        ),
                    );
                    sec.body.appendChild(lootBox.root);
                }

                // Sub-building quick jump
                if (
                    (picked.kind === "building" || picked.kind === "structure") &&
                    typeof entry.type === "string"
                ) {
                    const childType = entry.type;
                    sec.body.appendChild(
                        makeButton(
                            `Open "${childType}" as root`,
                            () => {
                                if (!this.confirmDiscardIfDirty()) return;
                                this.params.object = childType;
                                this.config.set("buildingEditor", this.params);
                                this.display.resetObj();
                                this.showToast(`Opened ${childType}`);
                            },
                            { small: true, full: true },
                        ),
                    );
                }

                sec.body.appendChild(
                    makeButton(
                        "Convert to Weighted Pool",
                        () => {
                            const cur = typeof entry.type === "string" ? entry.type : "";
                            if (!cur) return;
                            mutateEntry("Convert to weighted pool", (e) => {
                                e.type = { [cur]: 1 };
                            });
                        },
                        { small: true, full: true },
                    ),
                );
            } else {
                // Inline Weighted Pool Editor on existing entry!
                const poolObj = entry.type as Record<string, number>;
                const poolSec = makeSection("Weighted Pool", false);
                for (const key of Object.keys(poolObj).sort()) {
                    const row = el("div", "ed-row");
                    const lbl = el("label", undefined, key);
                    lbl.title = key;
                    const ctrl = el("div", "ed-ctrl");
                    ctrl.append(
                        makeNumberInput(
                            poolObj[key],
                            (w) => {
                                mutateEntry(
                                    "Edit pool weight",
                                    (e) => {
                                        if (typeof e.type === "object" && e.type) {
                                            e.type[key] = Math.max(0, w);
                                        }
                                    },
                                    `poolw:${key}`,
                                );
                            },
                            { min: 0, step: 1 },
                        ),
                        makeButton(
                            "×",
                            () => {
                                mutateEntry("Remove pool key", (e) => {
                                    if (typeof e.type === "object" && e.type) {
                                        delete e.type[key];
                                    }
                                });
                            },
                            { small: true, variant: "danger" },
                        ),
                    );
                    row.append(lbl, ctrl);
                    poolSec.body.appendChild(row);
                }
                let addKey = "";
                const addIn = makeTextInput(
                    "",
                    (v) => {
                        addKey = v;
                    },
                    { placeholder: "Add type ID...", mono: true, live: true },
                );
                addIn.addEventListener("keydown", (e) => e.stopPropagation());
                const addRow = el("div", "ed-row");
                addRow.append(
                    addIn,
                    makeButton(
                        "+ Add",
                        () => {
                            const k = addKey.trim();
                            if (!k || !MapObjectDefs[k]) {
                                this.showToast(`Unknown type: ${k}`);
                                return;
                            }
                            mutateEntry("Add pool entry", (e) => {
                                if (typeof e.type === "object" && e.type) {
                                    e.type[k] = 1;
                                }
                            });
                        },
                        { small: true },
                    ),
                );
                poolSec.body.appendChild(addRow);
                poolSec.body.appendChild(
                    makeButton(
                        "Flatten to single type",
                        () => {
                            const first = Object.keys(poolObj)[0];
                            if (!first) return;
                            mutateEntry("Flatten pool to single type", (e) => {
                                e.type = first;
                            });
                        },
                        { small: true, full: true },
                    ),
                );
                sec.body.appendChild(poolSec.root);
            }

            sec.body.appendChild(
                makeRow(
                    "Pos X",
                    makeNumberInput(
                        entry.pos.x,
                        (v) => sel.setLocalPos({ x: v, y: entry.pos.y }, "posX"),
                        { step: 0.25 },
                    ),
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "Pos Y",
                    makeNumberInput(
                        entry.pos.y,
                        (v) => sel.setLocalPos({ x: entry.pos.x, y: v }, "posY"),
                        { step: 0.25 },
                    ),
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "Ori (Q/E)",
                    makeSelect(
                        [
                            { label: "0°", value: 0 },
                            { label: "90°", value: 1 },
                            { label: "180°", value: 2 },
                            { label: "270°", value: 3 },
                        ],
                        entry.ori % 4,
                        (v) => {
                            const delta = (((v - entry.ori) % 4) + 4) % 4;
                            if (delta !== 0) sel.rotateOri(delta);
                        },
                    ),
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "Scale",
                    makeNumberInput(
                        entry.scale,
                        (v) => sel.setScale(math.clamp(v, 0.1, 6), "scale"),
                        { min: 0.1, max: 6, step: 0.05 },
                    ),
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "Layer ovr",
                    makeSelect(
                        [
                            { label: "(inherit)", value: -1 },
                            { label: "0 (Surface)", value: 0 },
                            { label: "1 (Underground)", value: 1 },
                            { label: "2 (Stair L2)", value: 2 },
                            { label: "3 (Stair L3)", value: 3 },
                            { label: "4 (2nd Floor)", value: 4 },
                        ],
                        entry.layer !== undefined ? entry.layer : -1,
                        (v) => {
                            mutateEntry("Set layer override", (e) => {
                                if (v < 0) delete e.layer;
                                else e.layer = v;
                            });
                        },
                    ),
                ),
            );

            sec.body.appendChild(
                makeCheckbox(
                    "inheritOri (rotate with building)",
                    entry.inheritOri !== false,
                    (v) => {
                        mutateEntry("Toggle inheritOri", (e) => {
                            if (v) delete e.inheritOri;
                            else e.inheritOri = false;
                        });
                    },
                ),
            );
            sec.body.appendChild(
                makeCheckbox(
                    "ignoreMapSpawnReplacement",
                    !!entry.ignoreMapSpawnReplacement,
                    (v) => {
                        mutateEntry("Toggle ignoreMapSpawnReplacement", (e) => {
                            if (v) e.ignoreMapSpawnReplacement = true;
                            else delete e.ignoreMapSpawnReplacement;
                        });
                    },
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "puzzlePiece",
                    makeTextInput(
                        entry.puzzlePiece ?? "",
                        (v) => {
                            mutateEntry("Set puzzlePiece", (e) => {
                                const t = v.trim();
                                if (t) e.puzzlePiece = t;
                                else delete e.puzzlePiece;
                            });
                        },
                        { placeholder: "(none)", mono: true },
                    ),
                ),
            );

            const btns = el("div", "ed-grid2");
            btns.append(
                makeButton(
                    "Duplicate (Ctrl+D)",
                    () => {
                        sel.duplicateSelected();
                        this.showToast("Duplicated object");
                    },
                    { small: true },
                ),
                makeButton(
                    "Copy (Ctrl+C)",
                    () => {
                        sel.copySelected();
                        this.showToast("Copied to clipboard");
                    },
                    { small: true },
                ),
                makeButton("Delete (Del)", () => sel.deleteSelected(), {
                    variant: "danger",
                    small: true,
                }),
                makeButton("Deselect", () => sel.select(-1), { small: true }),
            );
            sec.body.appendChild(btns);
            this.dockScroll.appendChild(sec.root);
        } else {
            const note = el(
                "div",
                "ed-note",
                "Click an object (including loot markers & sub-buildings) or drag on empty space to box-select.",
            );
            this.dockScroll.appendChild(note);
            if (sel.clipboard.length > 0) {
                this.dockScroll.appendChild(
                    makeButton(
                        `Paste ${sel.clipboard.length} clipboard item(s) (Ctrl+V)`,
                        () => {
                            const n = sel.pasteClipboard();
                            this.showToast(`Pasted ${n} item(s)`);
                        },
                        { small: true, full: true },
                    ),
                );
            }
        }

        // Building-level properties
        const rootType = this.display.state.rootType;
        const ctx = this.display.getActiveBuildingContext();
        const activeDef = ctx ? this.display.state.getDef(ctx.type) : undefined;

        const bSec = makeSection("Document & Building");
        bSec.body.appendChild(
            makeRow(
                "Root",
                makeTextInput(rootType || "(none)", () => {}, { readonly: true, mono: true }),
            ),
        );
        bSec.body.appendChild(
            makeRow(
                "Kind",
                makeTextInput(this.display.state.rootKind, () => {}, { readonly: true }),
            ),
        );
        if (ctx && activeDef?.type === "building") {
            if (ctx.type !== rootType) {
                bSec.body.appendChild(
                    makeRow(
                        "Active layer",
                        makeTextInput(ctx.type, () => {}, { readonly: true, mono: true }),
                    ),
                );
            }
            bSec.body.appendChild(
                makeRow(
                    "Roof z-order",
                    makeNumberInput(
                        activeDef.zIdx ?? 0,
                        (v) => {
                            this.display.state.pushUndo("Change roof zIdx", "zIdx");
                            const d = this.display.state.claim<BuildingDef>(ctx.type);
                            if (d?.type === "building") {
                                d.zIdx = Math.round(v);
                                this.display.state.notify();
                            }
                        },
                        { step: 1 },
                    ),
                ),
            );
            bSec.body.appendChild(
                makeCheckbox(
                    "Hide sub-building minimap icons",
                    activeDef.map?.hideChildIcons === true,
                    (v) => {
                        this.display.state.pushUndo("Toggle hideChildIcons");
                        const d = this.display.state.claim<BuildingDef>(ctx.type);
                        if (d?.type === "building") {
                            d.map ??= { display: true };
                            if (v) d.map.hideChildIcons = true;
                            else delete d.map.hideChildIcons;
                            this.display.state.notify();
                        }
                    },
                ),
            );
            bSec.body.appendChild(
                makeCheckbox(
                    "Select inside nested sub-buildings",
                    sel.editSubBuildingChildren,
                    (v) => {
                        sel.editSubBuildingChildren = v;
                    },
                ),
            );
        }

        // Camera quick-center
        const camBtns = el("div", "ed-grid2");
        camBtns.append(
            makeButton("Center Camera", () => {
                const c = v2.create(this.display.map.width / 2, this.display.map.height / 2);
                this.display.setPlayerPos(c);
                this.params.pos = v2.create(0, 0);
                this.config.set("buildingEditor", this.params);
            }),
            makeButton("Reset Zoom", () => {
                this.params.zoom = 1;
                this.config.set("buildingEditor", this.params);
                this.refreshStatusBar();
            }),
        );
        bSec.body.appendChild(camBtns);
        this.dockScroll.appendChild(bSec.root);

        // Expanded BuildingDef property sections (Terrain, Minimap, Ceiling Vision/Damage)
        if (ctx && activeDef?.type === "building") {
            const mutateBld = (
                label: string,
                fn: (d: BuildingDef) => void,
                coalesceKey?: string,
            ) => {
                this.display.state.pushUndo(label, coalesceKey);
                const d = this.display.state.claim<BuildingDef>(ctx.type);
                if (!d || d.type !== "building") return;
                fn(d);
                this.display.state.notify();
            };

            // Terrain Spawn flags
            const tSec = makeSection("Terrain Spawn", true);
            const ter = activeDef.terrain ?? {};
            const terGrid = el("div", "ed-grid2");
            terGrid.append(
                makeCheckbox("grass", !!ter.grass, (v) =>
                    mutateBld("Toggle terrain.grass", (d) => {
                        d.terrain = { ...d.terrain, grass: v };
                    }),
                ),
                makeCheckbox("beach", !!ter.beach, (v) =>
                    mutateBld("Toggle terrain.beach", (d) => {
                        d.terrain = { ...d.terrain, beach: v };
                    }),
                ),
                makeCheckbox("riverShore", !!ter.riverShore, (v) =>
                    mutateBld("Toggle terrain.riverShore", (d) => {
                        d.terrain = { ...d.terrain, riverShore: v };
                    }),
                ),
            );
            tSec.body.appendChild(terGrid);
            tSec.body.appendChild(
                makeRow(
                    "spawnPriority",
                    makeNumberInput(
                        ter.spawnPriority ?? 0,
                        (v) =>
                            mutateBld(
                                "Set spawnPriority",
                                (d) => {
                                    d.terrain = { ...d.terrain, spawnPriority: v };
                                },
                                "spawnPrio",
                            ),
                        { step: 1 },
                    ),
                ),
            );
            this.dockScroll.appendChild(tSec.root);

            // Minimap Config
            const mSec = makeSection("Minimap Config", true);
            const mapCfg = activeDef.map ?? {};
            mSec.body.appendChild(
                makeCheckbox("map.display", mapCfg.display !== false, (v) =>
                    mutateBld("Toggle map.display", (d) => {
                        d.map = { ...d.map, display: v };
                    }),
                ),
            );
            mSec.body.appendChild(
                makeRow(
                    "Fallback color",
                    makeColorInput(intToRgb(mapCfg.color ?? 0x888888), (rgb) =>
                        mutateBld(
                            "Set map.color",
                            (d) => {
                                d.map = { ...d.map, color: rgbToInt(rgb) };
                            },
                            "mapColor",
                        ),
                    ),
                ),
            );
            mSec.body.appendChild(
                makeRow(
                    "Fallback scale",
                    makeNumberInput(
                        mapCfg.scale ?? 1,
                        (v) =>
                            mutateBld(
                                "Set map.scale",
                                (d) => {
                                    d.map = { ...d.map, scale: math.clamp(v, 0.1, 4) };
                                },
                                "mapScale",
                            ),
                        { min: 0.1, max: 4, step: 0.05 },
                    ),
                ),
            );
            this.dockScroll.appendChild(mSec.root);

            // Ceiling Vision & Damage
            const cSec = makeSection("Ceiling Vision & Damage", true);
            const vis = activeDef.ceiling.vision ?? {};
            cSec.body.appendChild(
                makeRow(
                    "vision.dist",
                    makeNumberInput(
                        vis.dist ?? 5.5,
                        (v) =>
                            mutateBld(
                                "Set ceiling.vision.dist",
                                (d) => {
                                    d.ceiling.vision = { ...d.ceiling.vision, dist: Math.max(0, v) };
                                },
                                "cvDist",
                            ),
                        { min: 0, max: 30, step: 0.25 },
                    ),
                ),
            );
            cSec.body.appendChild(
                makeRow(
                    "vision.width",
                    makeNumberInput(
                        vis.width ?? 2.75,
                        (v) =>
                            mutateBld(
                                "Set ceiling.vision.width",
                                (d) => {
                                    d.ceiling.vision = { ...d.ceiling.vision, width: Math.max(0, v) };
                                },
                                "cvWidth",
                            ),
                        { min: 0, max: 20, step: 0.25 },
                    ),
                ),
            );
            cSec.body.appendChild(
                makeRow(
                    "vision.linger",
                    makeNumberInput(
                        vis.linger ?? 0,
                        (v) =>
                            mutateBld(
                                "Set ceiling.vision.linger",
                                (d) => {
                                    d.ceiling.vision = { ...d.ceiling.vision, linger: Math.max(0, v) };
                                },
                                "cvLinger",
                            ),
                        { min: 0, max: 10, step: 0.1 },
                    ),
                ),
            );
            cSec.body.appendChild(
                makeRow(
                    "vision.fadeRate",
                    makeNumberInput(
                        vis.fadeRate ?? 12,
                        (v) =>
                            mutateBld(
                                "Set ceiling.vision.fadeRate",
                                (d) => {
                                    d.ceiling.vision = { ...d.ceiling.vision, fadeRate: Math.max(0.5, v) };
                                },
                                "cvFade",
                            ),
                        { min: 0.5, max: 30, step: 0.5 },
                    ),
                ),
            );
            cSec.body.appendChild(
                makeRow(
                    "damage.obsCnt",
                    makeNumberInput(
                        activeDef.ceiling.damage?.obstacleCount ?? 0,
                        (v) =>
                            mutateBld(
                                "Set ceiling.damage.obstacleCount",
                                (d) => {
                                    const n = Math.max(0, Math.round(v));
                                    if (n > 0) d.ceiling.damage = { obstacleCount: n };
                                    else delete d.ceiling.damage;
                                },
                                "cDmgCnt",
                            ),
                        { min: 0, max: 50, step: 1 },
                    ),
                ),
            );
            this.dockScroll.appendChild(cSec.root);
        }
    }

    private renderWallsPanel(): void {
        const tool = this.display.walls;
        const c = tool.config;

        const sec = makeSection("Wall Tool");
        const materials: Array<{ label: string; value: WallMaterial }> = [
            { label: "Any", value: "any" },
            { label: "Wood", value: "wood" },
            { label: "Wood (perm)", value: "woodPerm" },
            { label: "Metal", value: "metal" },
            { label: "Brick", value: "brick" },
            { label: "Stone", value: "stone" },
            { label: "Concrete", value: "concrete" },
            { label: "Glass", value: "glass" },
            { label: "Cobalt", value: "cobalt" },
        ];
        sec.body.appendChild(
            makeRow(
                "Material",
                makeSelect(materials, c.material, (v) => {
                    const pool = getWallsForMaterial(v);
                    tool.setConfig({ material: v, wallType: pool[0]?.type ?? "" });
                }),
            ),
        );
        sec.body.appendChild(
            makeCheckbox("Auto-fit length to drag", c.autoFit, (v) =>
                tool.setConfig({ autoFit: v }),
            ),
        );
        sec.body.appendChild(
            makeCheckbox("Grid snap", c.snap, (v) => tool.setConfig({ snap: v })),
        );
        sec.body.appendChild(
            makeCheckbox("Snap to 1u grid line", c.halfGrid, (v) =>
                tool.setConfig({ halfGrid: v }),
            ),
        );

        const pool = getWallsForMaterial(c.material);
        if (pool.length > 0) {
            if (!pool.some((w) => w.type === c.wallType)) {
                c.wallType = pool[0].type;
            }
            sec.body.appendChild(
                makeRow(
                    `Wall (${pool.length})`,
                    makeSelect(
                        pool.map((w) => ({
                            label: `${w.type} (${(w.longExtent * 2).toFixed(1)}u)`,
                            value: w.type,
                        })),
                        c.wallType,
                        (v) => tool.setConfig({ wallType: v }),
                    ),
                ),
            );
        }
        this.dockScroll.appendChild(sec.root);

        // Custom Wall section
        const cust = makeSection("Custom Wall Authoring", !c.customMode);
        cust.body.appendChild(
            makeCheckbox("Custom mode (drag creates new wall)", c.customMode, (v) =>
                tool.setConfig({ customMode: v }),
            ),
        );

        // In-place editing for existing custom_wall_* definitions (prevents _2/_3/_4 sprawl!)
        const existingCustoms = getCustomWallTypes();
        if (existingCustoms.length > 0) {
            const opts: Array<{ label: string; value: string }> = [
                { label: "(create new on drag)", value: "" },
                ...existingCustoms.map((t) => ({ label: t, value: t })),
            ];
            cust.body.appendChild(
                makeRow(
                    "Edit existing",
                    makeSelect(opts, c.editingCustomType, (v) => {
                        if (v) {
                            tool.loadCustomWallIntoConfig(v);
                            this.showToast(`Loaded ${v} for in-place edit`);
                        } else {
                            tool.setConfig({ editingCustomType: "" });
                        }
                    }),
                ),
            );
            if (c.editingCustomType) {
                cust.body.appendChild(
                    makeButton(
                        `Apply in-place to ${c.editingCustomType}`,
                        () => {
                            if (tool.applyToEditingCustomWall()) {
                                this.showToast(`Updated ${c.editingCustomType} in-place`);
                            }
                        },
                        { variant: "primary", small: true, full: true },
                    ),
                );
            }
        }

        cust.body.appendChild(
            makeRow(
                "Name",
                makeTextInput(c.customTypeName, (v) => tool.setConfig({ customTypeName: v }), {
                    placeholder: "e.g. office_counter",
                    mono: true,
                }),
            ),
        );
        const custMats: Array<{ label: string; value: WallToolConfig["customMaterial"] }> = [
            { label: "Wood", value: "wood" },
            { label: "Wood (perm)", value: "woodPerm" },
            { label: "Metal", value: "metal" },
            { label: "Brick", value: "brick" },
            { label: "Stone", value: "stone" },
            { label: "Concrete", value: "concrete" },
            { label: "Glass", value: "glass" },
            { label: "Cobalt", value: "cobalt" },
        ];
        cust.body.appendChild(
            makeRow(
                "Material",
                makeSelect(custMats, c.customMaterial, (v) =>
                    tool.setConfig({ customMaterial: v }),
                ),
            ),
        );
        cust.body.appendChild(
            makeRow(
                "Thickness",
                makeNumberInput(
                    c.customThickness,
                    (v) => tool.setConfig({ customThickness: math.clamp(v, 0.1, 6) }),
                    { min: 0.1, max: 6, step: 0.1 },
                ),
            ),
        );
        cust.body.appendChild(
            makeRow(
                "Health",
                makeNumberInput(
                    c.customHealth,
                    (v) => tool.setConfig({ customHealth: Math.max(1, Math.round(v)) }),
                    { min: 1, max: 5000, step: 10 },
                ),
            ),
        );
        cust.body.appendChild(
            makeCheckbox("Indestructible", c.customIndestructible, (v) =>
                tool.setConfig({ customIndestructible: v }),
            ),
        );
        cust.body.appendChild(
            makeCheckbox("Low wall (shoot/melee over)", c.customLowWall, (v) =>
                tool.setConfig({ customLowWall: v }),
            ),
        );

        // Live sprite preview + visual browser + auto-fit scale
        const sprTint = rgbToInt(c.customSpriteRgb);
        const previewStrip = el("div", "ed-preview-strip");
        previewStrip.appendChild(createSpriteThumbEl(c.customSprite, sprTint, 40));
        const pInfo = el("div", "ed-preview-info");
        pInfo.append(
            el("div", "ed-preview-title", c.customSprite || "(invisible / no sprite)"),
            el("div", "ed-preview-sub", `rot ${c.customSpriteRot * 90}° • scale ${c.customSpriteScale}`),
        );
        previewStrip.append(
            pInfo,
            makeButton(
                "Browse…",
                () =>
                    this.openSpriteBrowser("walls", (sprite) => {
                        tool.setConfig({ customSprite: sprite });
                    }),
                { small: true },
            ),
        );
        cust.body.appendChild(previewStrip);

        cust.body.appendChild(
            makeRow(
                "Sprite",
                makeTextInput(c.customSprite, (v) => tool.setConfig({ customSprite: v }), {
                    placeholder: "(blank = invisible)",
                    mono: true,
                }),
            ),
        );
        cust.body.appendChild(
            makeRow(
                "Sprite rot",
                makeSelect(
                    [
                        { label: "0°", value: 0 },
                        { label: "90°", value: 1 },
                        { label: "180°", value: 2 },
                        { label: "270°", value: 3 },
                    ],
                    c.customSpriteRot,
                    (v) => tool.setConfig({ customSpriteRot: v }),
                ),
            ),
        );
        cust.body.appendChild(
            makeRow(
                "Sprite scale",
                makeNumberInput(
                    c.customSpriteScale,
                    (v) => tool.setConfig({ customSpriteScale: math.clamp(v, 0.05, 4) }),
                    { min: 0.05, max: 4, step: 0.05 },
                ),
            ),
        );
        if (c.customSprite.trim()) {
            cust.body.appendChild(
                makeButton(
                    "Auto-fit scale to wall size",
                    () => {
                        // Use editing wall's length if available, else 6u default
                        let targetLen = 6;
                        if (c.editingCustomType) {
                            const wDef = this.display.state.getDef(c.editingCustomType) as
                                | ObstacleDef
                                | undefined;
                            if (wDef?.collision?.type === 1) {
                                const dx = wDef.collision.max.x - wDef.collision.min.x;
                                const dy = wDef.collision.max.y - wDef.collision.min.y;
                                targetLen = Math.max(dx, dy);
                            }
                        }
                        const fitted = computeAutoFitWallScale(
                            c.customSprite.trim(),
                            targetLen,
                            c.customThickness,
                            c.customSpriteRot,
                        );
                        if (fitted !== null) {
                            tool.setConfig({ customSpriteScale: fitted });
                            this.showToast(`Auto-fit scale: ${fitted} (for ${targetLen.toFixed(1)}u)`);
                        }
                    },
                    { small: true, full: true },
                ),
            );
        }
        cust.body.appendChild(
            makeRow(
                "Sprite tint",
                makeColorInput(c.customSpriteRgb, (rgb) =>
                    tool.setConfig({ customSpriteRgb: rgb }),
                ),
            ),
        );
        const mirRow = el("div", "ed-grid2");
        mirRow.append(
            makeCheckbox("Mirror X", c.customSpriteMirrorX, (v) =>
                tool.setConfig({ customSpriteMirrorX: v }),
            ),
            makeCheckbox("Mirror Y", c.customSpriteMirrorY, (v) =>
                tool.setConfig({ customSpriteMirrorY: v }),
            ),
        );
        cust.body.appendChild(mirRow);

        if (c.lastCustomType) {
            cust.body.appendChild(
                makeRow(
                    "Last created",
                    makeTextInput(c.lastCustomType, () => {}, { readonly: true, mono: true }),
                ),
            );
        }
        this.dockScroll.appendChild(cust.root);
    }

    private renderPlacementPanel(kind: PlacementKind, allowKindSwitch: boolean): void {
        const tool = this.display.placement;
        const c = tool.config;

        if (allowKindSwitch) {
            const seg = el("div", "ed-seg");
            seg.style.width = "100%";
            const kinds: Array<{ k: Exclude<PlacementKind, "loot">; lbl: string }> = [
                { k: "obstacle", lbl: "Obstacles" },
                { k: "decal", lbl: "Decals" },
                { k: "building", lbl: "Sub-Buildings" },
            ];
            for (const item of kinds) {
                const btn = el("button", this.propsKind === item.k ? "active" : "", item.lbl);
                btn.type = "button";
                btn.style.flex = "1";
                btn.addEventListener("click", () => {
                    this.propsKind = item.k;
                    this.propsSearch = "";
                    tool.setConfig({ kind: item.k, pool: {}, poolMode: false });
                });
                seg.appendChild(btn);
            }
            this.dockScroll.appendChild(seg);
        }

        const sec = makeSection(kind === "loot" ? "Loot Placement" : `Place ${kind}`);

        if (kind === "loot") {
            const modeSeg = el("div", "ed-seg");
            modeSeg.style.width = "100%";
            for (const m of [
                { v: "tier" as const, l: "Loot Table" },
                { v: "item" as const, l: "Specific Item" },
            ]) {
                const btn = el("button", c.lootMode === m.v ? "active" : "", m.l);
                btn.type = "button";
                btn.style.flex = "1";
                btn.addEventListener("click", () => tool.setConfig({ lootMode: m.v }));
                modeSeg.appendChild(btn);
            }
            sec.body.appendChild(modeSeg);
        }

        if (kind === "loot" && c.lootMode === "item") {
            const itemRowHost = el("div");
            const itemPreviewHost = el("div");
            const rebuildItemPreview = () => {
                clear(itemPreviewHost);
                const curVis = c.lootItem ? getObjectVisual(c.lootItem) : null;
                const strip = el("div", "ed-preview-strip");
                strip.appendChild(
                    createSpriteThumbEl(curVis?.sprite ?? "", curVis?.tint ?? 0xffffff, 36),
                );
                const info = el("div", "ed-preview-info");
                info.append(
                    el("div", "ed-preview-title", c.lootItem || "(none)"),
                    el("div", "ed-preview-sub", `x${c.lootCount}`),
                );
                strip.append(
                    info,
                    makeButton(
                        "Visual…",
                        () => {
                            const items: VisualPickerItem[] = getLootItemCatalog().map((e) => {
                                const v = getObjectVisual(e.type);
                                return {
                                    id: e.type,
                                    label: e.type,
                                    sprite: v?.sprite ?? "",
                                    tint: v?.tint ?? 0xffffff,
                                };
                            });
                            openVisualPickerModal(this.rootEl, {
                                title: "Pick Loot Item",
                                items,
                                initialQuery: this.lootItemSearch,
                                onQueryChange: (q) => {
                                    this.lootItemSearch = q;
                                    searchIn.value = q;
                                    rebuildItemSelect();
                                },
                                onPick: (id) => tool.setConfig({ lootItem: id }),
                                onPickPool: (ids) => {
                                    const next = { ...c.pool };
                                    for (const id of ids) {
                                        const synthType = ensureLootItemSpawnerDef(id, c.lootCount);
                                        const synthDef = MapObjectDefs[synthType];
                                        if (synthDef && !this.display.state.defs[synthType]) {
                                            this.display.state.registerNewDef(synthType, synthDef);
                                        }
                                        if (!(synthType in next)) next[synthType] = 1;
                                    }
                                    tool.setConfig({ poolMode: true });
                                    tool.setPool(next);
                                    this.showToast(`Added ${ids.length} item(s) to weighted pool`);
                                },
                            });
                        },
                        { small: true },
                    ),
                );
                itemPreviewHost.appendChild(strip);
            };
            const rebuildItemSelect = () => {
                clear(itemRowHost);
                const allItems = getLootItemCatalog();
                const q = this.lootItemSearch.trim().toLowerCase();
                const filtered = q
                    ? allItems.filter(
                          (e) =>
                              e.type.toLowerCase().includes(q) ||
                              e.displayLabel.toLowerCase().includes(q),
                      )
                    : allItems;
                const capped = filtered.slice(0, 200);
                if (capped.length > 0 && !capped.some((e) => e.type === c.lootItem)) {
                    c.lootItem = capped[0].type;
                }
                itemRowHost.appendChild(
                    makeRow(
                        `Item (${filtered.length})`,
                        makeSelect(
                            capped.map((e) => ({ label: e.displayLabel, value: e.type })),
                            c.lootItem,
                            (v) => {
                                c.lootItem = v;
                                rebuildItemPreview();
                            },
                        ),
                    ),
                );
                rebuildItemPreview();
            };

            const searchIn = makeTextInput(
                this.lootItemSearch,
                (v) => {
                    this.lootItemSearch = v;
                    rebuildItemSelect();
                },
                { placeholder: "Search guns, meds, ammo, gear...", live: true },
            );
            searchIn.addEventListener("keydown", (e) => e.stopPropagation());
            sec.body.appendChild(makeRow("Search", searchIn));
            rebuildItemSelect();
            sec.body.append(itemRowHost, itemPreviewHost);

            sec.body.appendChild(
                makeRow(
                    "Count",
                    makeNumberInput(
                        c.lootCount,
                        (v) => tool.setConfig({ lootCount: Math.max(1, Math.round(v)) }),
                        { min: 1, max: 200, step: 1 },
                    ),
                ),
            );
        } else {
            const typeRowHost = el("div");
            const typePreviewHost = el("div");
            const rebuildTypePreview = () => {
                clear(typePreviewHost);
                if (kind !== "obstacle" && kind !== "decal") return;
                const curVis = c.selectedType ? getObjectVisual(c.selectedType) : null;
                const strip = el("div", "ed-preview-strip");
                strip.appendChild(
                    createSpriteThumbEl(curVis?.sprite ?? "", curVis?.tint ?? 0xffffff, 36),
                );
                const info = el("div", "ed-preview-info");
                info.append(
                    el("div", "ed-preview-title", c.selectedType || "(none)"),
                    el("div", "ed-preview-sub", curVis?.sprite || "no sprite"),
                );
                strip.append(
                    info,
                    makeButton(
                        "Visual…",
                        () => {
                            const items: VisualPickerItem[] = filterCatalog(kind, "").map((e) => {
                                const v = getObjectVisual(e.type);
                                return {
                                    id: e.type,
                                    label: e.type,
                                    sprite: v?.sprite ?? "",
                                    tint: v?.tint ?? 0xffffff,
                                };
                            });
                            openVisualPickerModal(this.rootEl, {
                                title:
                                    kind === "obstacle"
                                        ? "Visual Obstacle Browser"
                                        : "Visual Decal Browser",
                                items,
                                initialQuery: this.propsSearch,
                                onQueryChange: (q) => {
                                    this.propsSearch = q;
                                    searchIn.value = q;
                                    rebuildTypeSelect();
                                },
                                onPick: (id) => tool.setConfig({ selectedType: id }),
                                onPickPool: (ids) => {
                                    const next = { ...c.pool };
                                    for (const id of ids) {
                                        if (!(id in next)) next[id] = 1;
                                    }
                                    tool.setConfig({ poolMode: true });
                                    tool.setPool(next);
                                    this.showToast(`Added ${ids.length} item(s) to weighted pool`);
                                },
                            });
                        },
                        { small: true },
                    ),
                );
                typePreviewHost.appendChild(strip);
            };
            const rebuildTypeSelect = () => {
                clear(typeRowHost);
                const curQuery = kind === "loot" ? this.lootSearch : this.propsSearch;
                const pool = filterCatalog(kind, curQuery);
                const capped = pool.slice(0, 200);
                if (capped.length > 0 && !capped.some((e) => e.type === c.selectedType)) {
                    c.selectedType = capped[0].type;
                }
                typeRowHost.appendChild(
                    makeRow(
                        `Type (${pool.length})`,
                        makeSelect(
                            capped.map((e) => ({ label: e.displayLabel, value: e.type })),
                            c.selectedType,
                            (v) => {
                                c.selectedType = v;
                                rebuildTypePreview();
                            },
                        ),
                    ),
                );
                rebuildTypePreview();
            };

            const curQuery = kind === "loot" ? this.lootSearch : this.propsSearch;
            const searchIn = makeTextInput(
                curQuery,
                (v) => {
                    if (kind === "loot") this.lootSearch = v;
                    else this.propsSearch = v;
                    rebuildTypeSelect();
                },
                { placeholder: `Search ${kind}s...`, live: true },
            );
            searchIn.addEventListener("keydown", (e) => e.stopPropagation());
            sec.body.appendChild(makeRow("Search", searchIn));
            rebuildTypeSelect();
            sec.body.append(typeRowHost, typePreviewHost);
        }

        sec.body.appendChild(
            makeRow(
                "Ori (Q/E)",
                makeSelect(
                    [
                        { label: "0°", value: 0 },
                        { label: "90°", value: 1 },
                        { label: "180°", value: 2 },
                        { label: "270°", value: 3 },
                    ],
                    c.ori % 4,
                    (v) => tool.setConfig({ ori: v }),
                ),
            ),
        );
        sec.body.appendChild(
            makeCheckbox("Grid snap", c.snap, (v) => tool.setConfig({ snap: v })),
        );
        sec.body.appendChild(
            makeCheckbox("Snap to 1u grid line", c.halfGrid, (v) =>
                tool.setConfig({ halfGrid: v }),
            ),
        );
        sec.body.appendChild(
            makeCheckbox("Keep markers visible in Select mode", c.showMarkers, (v) =>
                tool.setConfig({ showMarkers: v }),
            ),
        );
        this.dockScroll.appendChild(sec.root);

        // Weighted pool mode
        const poolSec = makeSection("Weighted Pool Mode", !c.poolMode);
        poolSec.body.appendChild(
            makeCheckbox("Place as weighted random pool", c.poolMode, (v) =>
                tool.setConfig({ poolMode: v }),
            ),
        );
        const addBtns = el("div", "ed-grid2");
        addBtns.append(
            makeButton("+ Add selected", () => {
                const t = c.selectedType;
                if (!t) return;
                const next = { ...c.pool };
                if (!(t in next)) next[t] = 1;
                tool.setPool(next);
            }),
            makeButton("Clear pool", () => tool.setPool({})),
        );
        poolSec.body.appendChild(addBtns);

        const keys = Object.keys(c.pool).sort();
        for (const key of keys) {
            const row = el("div", "ed-row");
            const nameEl = el("label", undefined, key);
            nameEl.title = key;
            const ctrl = el("div", "ed-ctrl");
            const wInput = makeNumberInput(
                c.pool[key],
                (v) => {
                    const next = { ...c.pool, [key]: Math.max(0, v) };
                    tool.setPool(next);
                },
                { min: 0, step: 1 },
            );
            const rmBtn = makeButton(
                "×",
                () => {
                    const next = { ...c.pool };
                    delete next[key];
                    tool.setPool(next);
                },
                { small: true, variant: "danger" },
            );
            ctrl.append(wInput, rmBtn);
            row.append(nameEl, ctrl);
            poolSec.body.appendChild(row);
        }
        this.dockScroll.appendChild(poolSec.root);
    }

    private renderPaintPanel(): void {
        const tool = this.display.painter;
        const c = tool.config;

        // Target selector
        const seg = el("div", "ed-seg");
        seg.style.width = "100%";
        for (const item of [
            { t: "floor" as const, l: "Floor" },
            { t: "ceiling" as const, l: "Ceiling" },
            { t: "mapObst" as const, l: "MapObst" },
        ]) {
            const btn = el("button", this.paintTarget === item.t ? "active" : "", item.l);
            btn.type = "button";
            btn.style.flex = "1";
            btn.addEventListener("click", () => {
                this.paintTarget = item.t;
                tool.setConfig({ target: item.t });
                this.renderToolPanel();
            });
            seg.appendChild(btn);
        }
        this.dockScroll.appendChild(seg);

        const sec = makeSection(`Paint ${this.paintTarget}`);
        sec.body.appendChild(
            makeCheckbox("Grid snap", c.snap, (v) => tool.setConfig({ snap: v })),
        );
        sec.body.appendChild(
            makeCheckbox("Keep overlay visible in Select mode", c.showExisting, (v) =>
                tool.setConfig({ showExisting: v }),
            ),
        );

        if (this.paintTarget === "floor") {
            sec.body.appendChild(
                makeRow(
                    "Surface",
                    makeSelect(
                        COMMON_SURFACE_TYPES.map((s) => ({ label: s, value: s })),
                        COMMON_SURFACE_TYPES.includes(
                            c.surfaceType as (typeof COMMON_SURFACE_TYPES)[number],
                        )
                            ? c.surfaceType
                            : COMMON_SURFACE_TYPES[0],
                        (v) => tool.setConfig({ surfaceType: v }),
                    ),
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "Custom type",
                    makeTextInput(c.surfaceType, (v) => {
                        const t = v.trim();
                        if (t) tool.setConfig({ surfaceType: t });
                    }),
                ),
            );
            sec.body.appendChild(
                makeCheckbox("isBright", c.surfaceIsBright, (v) =>
                    tool.setConfig({ surfaceIsBright: v }),
                ),
            );
        } else if (this.paintTarget === "ceiling") {
            sec.body.appendChild(
                makeRow(
                    "ZoomOut pad",
                    makeNumberInput(
                        c.ceilingZoomOutPadding,
                        (v) => tool.setConfig({ ceilingZoomOutPadding: Math.max(0, v) }),
                        { min: 0, max: 16, step: 0.5 },
                    ),
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "Zoom (0=def)",
                    makeNumberInput(
                        c.ceilingZoom,
                        (v) => tool.setConfig({ ceilingZoom: Math.max(0, v) }),
                        { min: 0, max: 64, step: 1 },
                    ),
                ),
            );
            sec.body.appendChild(
                makeCheckbox("noZoom", c.ceilingNoZoom, (v) =>
                    tool.setConfig({ ceilingNoZoom: v }),
                ),
            );
        }
        this.dockScroll.appendChild(sec.root);

        if (this.paintTarget === "ceiling") {
            this.renderCeilingGroupsAndImages();
        }
    }

    private renderCeilingGroupsAndImages(): void {
        const tool = this.display.painter;
        const c = tool.config;
        const ctx = this.display.getActiveBuildingContext();
        const ctxDef = ctx ? this.display.state.getDef(ctx.type) : undefined;
        if (!ctx || !ctxDef || ctxDef.type !== "building") return;

        // Ceiling groups
        const gSec = makeSection("Ceiling Groups (Rooms)");
        const groupCount = ctxDef.ceiling.groups?.length ?? 0;
        if (c.ceilingGroupIdx >= groupCount) c.ceilingGroupIdx = -1;
        const opts: Array<{ label: string; value: number }> = [
            { label: "(default / top-level)", value: -1 },
        ];
        for (let i = 0; i < groupCount; i++) {
            opts.push({ label: `Group ${i}`, value: i });
        }
        gSec.body.appendChild(
            makeRow(
                "Active group",
                makeSelect(opts, c.ceilingGroupIdx, (v) => {
                    tool.setConfig({ ceilingGroupIdx: v });
                    this.renderToolPanel();
                }),
            ),
        );
        const gBtns = el("div", "ed-grid2");
        gBtns.append(
            makeButton("+ Add group", () => {
                this.display.state.pushUndo("Add ceiling group");
                const claimed = this.display.state.claim<BuildingDef>(ctx.type);
                if (!claimed || claimed.type !== "building") return;
                const newIdx = claimed.ceiling.groups?.length ?? 0;
                ensureCeilingSection(claimed, newIdx);
                tool.setConfig({ ceilingGroupIdx: newIdx });
                this.display.state.notify();
            }),
            makeButton(
                "Delete group",
                () => {
                    if (c.ceilingGroupIdx < 0) return;
                    this.display.state.pushUndo("Delete ceiling group");
                    const claimed = this.display.state.claim<BuildingDef>(ctx.type);
                    if (!claimed?.ceiling.groups) return;
                    claimed.ceiling.groups.splice(c.ceilingGroupIdx, 1);
                    tool.setConfig({ ceilingGroupIdx: -1 });
                    this.display.state.notify();
                },
                { variant: "danger", disabled: c.ceilingGroupIdx < 0 },
            ),
        );
        gSec.body.appendChild(gBtns);
        this.dockScroll.appendChild(gSec.root);

        // Ceiling images
        const iSec = makeSection("Ceiling Images");
        const section = getCeilingSection(ctxDef, c.ceilingGroupIdx);
        const imgs = section?.imgs ?? [];

        for (let i = 0; i < imgs.length; i++) {
            const img = imgs[i];
            const sub = makeSection(`#${i}: ${img.sprite || "(blank)"}`, true);
            const write = (fn: () => void) => {
                this.display.state.pushUndo("Edit ceiling image", `cimg:${i}`);
                const claimed = this.display.state.claim<BuildingDef>(ctx.type);
                const secRef =
                    claimed &&
                    claimed.type === "building" &&
                    getCeilingSection(claimed, c.ceilingGroupIdx);
                const target = secRef && secRef.imgs[i];
                if (!target) return;
                fn();
                this.display.state.notify();
            };
            sub.body.appendChild(
                makeRow(
                    "Sprite",
                    makeTextInput(img.sprite, (v) =>
                        write(() => {
                            const s = getCeilingSection(
                                this.display.state.claim<BuildingDef>(ctx.type)!,
                                c.ceilingGroupIdx,
                            );
                            if (s?.imgs[i]) s.imgs[i].sprite = v;
                        }),
                    ),
                ),
            );
            sub.body.appendChild(
                makeRow(
                    "Pos X",
                    makeNumberInput(
                        img.pos?.x ?? 0,
                        (v) =>
                            write(() => {
                                const s = getCeilingSection(
                                    this.display.state.claim<BuildingDef>(ctx.type)!,
                                    c.ceilingGroupIdx,
                                );
                                if (s?.imgs[i]) {
                                    s.imgs[i].pos = v2.create(v, s.imgs[i].pos?.y ?? 0);
                                }
                            }),
                        { step: 0.25 },
                    ),
                ),
            );
            sub.body.appendChild(
                makeRow(
                    "Pos Y",
                    makeNumberInput(
                        img.pos?.y ?? 0,
                        (v) =>
                            write(() => {
                                const s = getCeilingSection(
                                    this.display.state.claim<BuildingDef>(ctx.type)!,
                                    c.ceilingGroupIdx,
                                );
                                if (s?.imgs[i]) {
                                    s.imgs[i].pos = v2.create(s.imgs[i].pos?.x ?? 0, v);
                                }
                            }),
                        { step: 0.25 },
                    ),
                ),
            );
            sub.body.appendChild(
                makeRow(
                    "Rot",
                    makeSelect(
                        [
                            { label: "0°", value: 0 },
                            { label: "90°", value: 1 },
                            { label: "180°", value: 2 },
                            { label: "270°", value: 3 },
                        ],
                        img.rot ?? 0,
                        (v) =>
                            write(() => {
                                const s = getCeilingSection(
                                    this.display.state.claim<BuildingDef>(ctx.type)!,
                                    c.ceilingGroupIdx,
                                );
                                if (s?.imgs[i]) s.imgs[i].rot = v;
                            }),
                    ),
                ),
            );
            sub.body.appendChild(
                makeRow(
                    "Scale",
                    makeNumberInput(
                        img.scale,
                        (v) =>
                            write(() => {
                                const s = getCeilingSection(
                                    this.display.state.claim<BuildingDef>(ctx.type)!,
                                    c.ceilingGroupIdx,
                                );
                                if (s?.imgs[i]) s.imgs[i].scale = v;
                            }),
                        { min: 0.05, max: 4, step: 0.05 },
                    ),
                ),
            );
            sub.body.appendChild(
                makeRow(
                    "Tint",
                    makeColorInput(intToRgb(img.tint ?? 0xffffff), (rgb) =>
                        write(() => {
                            const s = getCeilingSection(
                                this.display.state.claim<BuildingDef>(ctx.type)!,
                                c.ceilingGroupIdx,
                            );
                            if (s?.imgs[i]) s.imgs[i].tint = rgbToInt(rgb);
                        }),
                    ),
                ),
            );
            sub.body.appendChild(
                makeButton(
                    "Remove image",
                    () => {
                        this.display.state.pushUndo("Remove ceiling image");
                        const claimed = this.display.state.claim<BuildingDef>(ctx.type);
                        const secRef =
                            claimed &&
                            claimed.type === "building" &&
                            getCeilingSection(claimed, c.ceilingGroupIdx);
                        if (secRef) secRef.imgs.splice(i, 1);
                        this.display.state.notify();
                    },
                    { variant: "danger", small: true },
                ),
            );
            iSec.body.appendChild(sub.root);
        }

        // Add new ceiling image form
        const addSub = makeSection("+ Add Ceiling Image", imgs.length > 0);
        const ni = this.newCeilingImg;
        addSub.body.appendChild(
            makeRow(
                "Sprite",
                makeTextInput(ni.sprite, (v) => {
                    ni.sprite = v;
                }, { mono: true, placeholder: "map-building-..." }),
            ),
        );
        addSub.body.appendChild(
            makeRow("Pos X", makeNumberInput(ni.x, (v) => { ni.x = v; }, { step: 0.25 })),
        );
        addSub.body.appendChild(
            makeRow("Pos Y", makeNumberInput(ni.y, (v) => { ni.y = v; }, { step: 0.25 })),
        );
        addSub.body.appendChild(
            makeRow(
                "Scale",
                makeNumberInput(ni.scale, (v) => { ni.scale = v; }, {
                    min: 0.05,
                    max: 4,
                    step: 0.05,
                }),
            ),
        );
        addSub.body.appendChild(
            makeRow(
                "Tint",
                makeColorInput(ni.tintRgb, (rgb) => {
                    ni.tintRgb = rgb;
                }),
            ),
        );
        addSub.body.appendChild(
            makeButton(
                "Add to active group",
                () => {
                    this.display.state.pushUndo("Add ceiling image");
                    const claimed = this.display.state.claim<BuildingDef>(ctx.type);
                    if (!claimed || claimed.type !== "building") return;
                    const secRef = ensureCeilingSection(claimed, c.ceilingGroupIdx);
                    secRef.imgs.push({
                        sprite: ni.sprite.trim(),
                        pos: v2.create(ni.x, ni.y),
                        rot: ni.rot,
                        scale: ni.scale,
                        alpha: ni.alpha,
                        tint: rgbToInt(ni.tintRgb),
                        removeOnDamaged: ni.removeOnDamaged || undefined,
                    });
                    this.display.state.notify();
                },
                { variant: "primary", full: true },
            ),
        );
        iSec.body.appendChild(addSub.root);
        this.dockScroll.appendChild(iSec.root);
    }

    private renderMapShapesPanel(): void {
        const tool = this.display.mapShapes;
        const c = tool.config;

        const sec = makeSection("Minimap Shapes (map.shapes)");
        sec.body.appendChild(
            makeRow(
                "Shape",
                makeSelect(
                    [
                        { label: "Circle", value: "circle" as const },
                        { label: "Rectangle", value: "aabb" as const },
                        { label: "Hexagon", value: "hexagon" as const },
                        { label: "Octagon", value: "octagon" as const },
                    ],
                    c.shapeType,
                    (v) => {
                        const patch: Partial<typeof c> = { shapeType: v };
                        if (v === "octagon") patch.rotDeg = 22.5;
                        else if (v === "hexagon") patch.rotDeg = 0;
                        tool.setConfig(patch);
                        this.renderToolPanel();
                    },
                ),
            ),
        );
        sec.body.appendChild(
            makeRow(
                "Color",
                makeColorInput(c.colorRgb, (rgb) => {
                    tool.setConfig({ colorRgb: rgb });
                    const ctx = this.display.getActiveBuildingContext();
                    if (ctx && tool.getSelectedIdx() >= 0) {
                        tool.setSelectedColor(ctx.type, tool.colorInt());
                    }
                }),
            ),
        );
        if (c.shapeType !== "aabb") {
            sec.body.appendChild(
                makeRow(
                    "Radius",
                    makeNumberInput(
                        c.radius,
                        (v) => tool.setConfig({ radius: math.clamp(v, 0.5, 50) }),
                        { min: 0.5, max: 50, step: 0.5 },
                    ),
                ),
            );
            if (c.shapeType === "hexagon" || c.shapeType === "octagon") {
                sec.body.appendChild(
                    makeRow(
                        "Angle (°)",
                        makeNumberInput(
                            c.rotDeg,
                            (v) => {
                                const deg = ((v % 360) + 360) % 360;
                                tool.setConfig({ rotDeg: deg });
                                const ctx = this.display.getActiveBuildingContext();
                                if (ctx) tool.setSelectedRotation(ctx.type, deg);
                            },
                            { min: 0, max: 360, step: 7.5 },
                        ),
                    ),
                );
            }
        } else {
            sec.body.appendChild(
                makeRow(
                    "Half-W",
                    makeNumberInput(
                        c.halfW,
                        (v) => tool.setConfig({ halfW: math.clamp(v, 0.5, 100) }),
                        { min: 0.5, max: 100, step: 0.5 },
                    ),
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "Half-H",
                    makeNumberInput(
                        c.halfH,
                        (v) => tool.setConfig({ halfH: math.clamp(v, 0.5, 100) }),
                        { min: 0.5, max: 100, step: 0.5 },
                    ),
                ),
            );
        }
        sec.body.appendChild(
            makeCheckbox("Grid snap", c.snap, (v) => tool.setConfig({ snap: v })),
        );
        sec.body.appendChild(
            makeCheckbox("Draw over existing (Shift=select)", c.placeOverExisting, (v) =>
                tool.setConfig({ placeOverExisting: v }),
            ),
        );
        sec.body.appendChild(
            makeCheckbox("Keep overlay visible in Select mode", c.showExisting, (v) =>
                tool.setConfig({ showExisting: v }),
            ),
        );
        this.dockScroll.appendChild(sec.root);
    }

    private renderGroundPatchPanel(): void {
        const tool = this.display.groundPatches;
        const c = tool.config;

        const sec = makeSection("Ground Patches");
        sec.body.appendChild(
            makeRow(
                "Shape",
                makeSelect(
                    [
                        { label: "Rectangle", value: "aabb" as const },
                        { label: "Circle", value: "circle" as const },
                    ],
                    c.shapeType,
                    (v) => {
                        tool.setConfig({ shapeType: v });
                        this.renderToolPanel();
                    },
                ),
            ),
        );
        sec.body.appendChild(
            makeRow(
                "Color",
                makeColorInput(c.colorRgb, (rgb) => tool.setConfig({ colorRgb: rgb })),
            ),
        );
        if (c.shapeType === "circle") {
            sec.body.appendChild(
                makeRow(
                    "Radius",
                    makeNumberInput(c.radius, (v) => tool.setConfig({ radius: v }), {
                        min: 0.5,
                        max: 100,
                        step: 0.5,
                    }),
                ),
            );
        } else {
            sec.body.appendChild(
                makeRow(
                    "Half-W",
                    makeNumberInput(c.halfW, (v) => tool.setConfig({ halfW: v }), {
                        min: 0.5,
                        max: 100,
                        step: 0.5,
                    }),
                ),
            );
            sec.body.appendChild(
                makeRow(
                    "Half-H",
                    makeNumberInput(c.halfH, (v) => tool.setConfig({ halfH: v }), {
                        min: 0.5,
                        max: 100,
                        step: 0.5,
                    }),
                ),
            );
        }
        sec.body.appendChild(
            makeRow(
                "Roughness",
                makeNumberInput(c.roughness, (v) => tool.setConfig({ roughness: v }), {
                    min: 0,
                    max: 2,
                    step: 0.02,
                }),
            ),
        );
        sec.body.appendChild(
            makeRow(
                "Offset dist",
                makeNumberInput(c.offsetDist, (v) => tool.setConfig({ offsetDist: v }), {
                    min: 0,
                    max: 20,
                    step: 0.1,
                }),
            ),
        );
        sec.body.appendChild(
            makeRow(
                "Paint order",
                makeNumberInput(c.order, (v) => tool.setConfig({ order: Math.round(v) }), {
                    min: 0,
                    max: 127,
                    step: 1,
                }),
            ),
        );
        sec.body.appendChild(
            makeCheckbox("Use as map shape", c.useAsMapShape, (v) =>
                tool.setConfig({ useAsMapShape: v }),
            ),
        );
        sec.body.appendChild(
            makeCheckbox("Grid snap", c.snap, (v) => tool.setConfig({ snap: v })),
        );
        sec.body.appendChild(
            makeCheckbox("Keep overlay visible in Select mode", c.showExisting, (v) =>
                tool.setConfig({ showExisting: v }),
            ),
        );

        const btns = el("div", "ed-grid2");
        btns.append(
            makeButton("Apply all to selected", () => {
                const ctx = this.display.getActiveBuildingContext();
                if (ctx && tool.applyConfigToSelected(ctx.type)) {
                    this.showToast("Updated selected ground patch");
                }
            }),
            makeButton("Load from selected", () => {
                const ctx = this.display.getActiveBuildingContext();
                if (ctx && tool.loadConfigFromSelected(ctx.type)) {
                    this.renderToolPanel();
                    this.showToast("Loaded selected patch settings");
                }
            }),
        );
        sec.body.appendChild(btns);
        this.dockScroll.appendChild(sec.root);
    }

    private renderLayersPanel(): void {
        const layers = this.display.layers;
        const rootType = this.display.state.rootType;
        const rootDef = rootType ? this.display.state.getDef(rootType) : undefined;

        const sec = makeSection("Structure Layers");
        if (!rootDef) {
            sec.body.appendChild(el("div", "ed-note", "No root loaded."));
            this.dockScroll.appendChild(sec.root);
            return;
        }

        if (rootDef.type === "building") {
            sec.body.appendChild(
                el(
                    "div",
                    "ed-note",
                    `Current root "${rootType}" is a single-layer Building. Wrap it in a Structure to add a basement (L1), second floor (L4), and stairs.`,
                ),
            );
            sec.body.appendChild(
                makeButton(
                    "Wrap as Structure (+ Basement)",
                    () => layers.wrapBuildingAsStructure(),
                    { variant: "primary", full: true },
                ),
            );
            this.dockScroll.appendChild(sec.root);
            return;
        }

        if (rootDef.type !== "structure") {
            sec.body.appendChild(
                el("div", "ed-note", "Layers controls require a building or structure root."),
            );
            this.dockScroll.appendChild(sec.root);
            return;
        }

        const st = rootDef as StructureDef;
        for (let i = 0; i < st.layers.length; i++) {
            const l = st.layers[i];
            const gl = getStructureLayerGameLayer(l, i);
            const tag =
                gl === 1
                    ? "Basement (L1)"
                    : gl === 4
                      ? "2nd Floor (L4)"
                      : "Surface (L0)";
            const sub = makeSection(`Layer ${i}: ${tag} — ${l.type}`, i !== this.display.activeLayer);
            sub.body.appendChild(
                makeButton(
                    i === this.display.activeLayer ? "✓ Active editing layer" : "Switch to this layer",
                    () => layers.setActiveLayer(i),
                    {
                        variant: i === this.display.activeLayer ? "primary" : "default",
                        small: true,
                        full: true,
                    },
                ),
            );
            const editLayer = (fn: (target: StructureDef["layers"][number]) => void) => {
                this.display.state.pushUndo(`Edit layer ${i}`, `layer:${i}`);
                const claimed = this.display.state.claim<StructureDef>(rootType);
                if (claimed?.layers[i]) {
                    fn(claimed.layers[i]);
                    this.display.state.notify();
                }
            };
            sub.body.appendChild(
                makeRow(
                    "Pos X",
                    makeNumberInput(l.pos.x, (v) => editLayer((t) => { t.pos.x = v; }), {
                        step: 0.5,
                    }),
                ),
            );
            sub.body.appendChild(
                makeRow(
                    "Pos Y",
                    makeNumberInput(l.pos.y, (v) => editLayer((t) => { t.pos.y = v; }), {
                        step: 0.5,
                    }),
                ),
            );
            sub.body.appendChild(
                makeRow(
                    "Ori",
                    makeSelect(
                        [
                            { label: "0°", value: 0 },
                            { label: "90°", value: 1 },
                            { label: "180°", value: 2 },
                            { label: "270°", value: 3 },
                        ],
                        l.ori % 4,
                        (v) => editLayer((t) => { t.ori = v; }),
                    ),
                ),
            );
            sub.body.appendChild(
                makeCheckbox("underground (L1)", gl === 1, (v) =>
                    editLayer((t) => {
                        t.underground = v;
                        if (v) delete t.aboveGround;
                    }),
                ),
            );
            sub.body.appendChild(
                makeCheckbox("aboveGround (L4)", !!l.aboveGround, (v) =>
                    editLayer((t) => {
                        t.aboveGround = v || undefined;
                        if (v) delete t.underground;
                    }),
                ),
            );
            sec.body.appendChild(sub.root);
        }

        const addBtns = el("div", "ed-grid2");
        if (!st.layers.some((l) => l.underground)) {
            addBtns.appendChild(
                makeButton("+ Basement (L1)", () => layers.addBasementLayer()),
            );
        }
        if (!st.layers.some((l) => l.aboveGround)) {
            addBtns.appendChild(
                makeButton("+ 2nd Floor (L4)", () => layers.addAboveGroundLayer()),
            );
        }
        if (addBtns.childElementCount > 0) sec.body.appendChild(addBtns);
        this.dockScroll.appendChild(sec.root);

        // Stairs section
        const stairsSec = makeSection(`Stairs (${st.stairs.length})`);
        for (let i = 0; i < st.stairs.length; i++) {
            const s = st.stairs[i];
            const midX = (s.collision.min.x + s.collision.max.x) / 2;
            const midY = (s.collision.min.y + s.collision.max.y) / 2;
            const isSel =
                layers.selectedGeom?.kind === "stair" && layers.selectedGeom.idx === i;
            const row = el("div", `ed-list-item${isSel ? " selected" : ""}`);
            row.append(
                el("span", "ed-pill bldg", s.goesUp ? "UP" : "DN"),
                el(
                    "span",
                    "ed-item-name",
                    `Stair ${i} (${midX.toFixed(1)}, ${midY.toFixed(1)})`,
                ),
                makeButton(
                    "×",
                    () => layers.removeStair(i),
                    { small: true, variant: "danger" },
                ),
            );
            row.addEventListener("click", (ev) => {
                if ((ev.target as HTMLElement).tagName === "BUTTON") return;
                layers.selectGeom({ kind: "stair", idx: i });
            });
            stairsSec.body.appendChild(row);
        }

        // Selected stair inline inspector
        if (layers.selectedGeom?.kind === "stair") {
            const si = layers.selectedGeom.idx;
            const stItem = st.stairs[si];
            if (stItem) {
                const editStair = (
                    label: string,
                    fn: (t: StructureDef["stairs"][number]) => void,
                ) => {
                    this.display.state.pushUndo(label);
                    const claimed = this.display.state.claim<StructureDef>(rootType);
                    if (claimed?.stairs[si]) {
                        fn(claimed.stairs[si]);
                        this.display.state.notify();
                    }
                };
                const sub = makeSection(`Edit Stair #${si}`);
                const dirRow = el("div", "ed-grid2");
                dirRow.style.gridTemplateColumns = "1fr 1fr 1fr 1fr";
                const dirs: Array<{ l: string; x: number; y: number }> = [
                    { l: "↑ N", x: 0, y: 1 },
                    { l: "→ E", x: 1, y: 0 },
                    { l: "↓ S", x: 0, y: -1 },
                    { l: "← W", x: -1, y: 0 },
                ];
                for (const d of dirs) {
                    dirRow.appendChild(
                        makeButton(
                            d.l,
                            () =>
                                editStair("Set stair downDir", (t) => {
                                    t.downDir = v2.create(d.x, d.y);
                                }),
                            { small: true },
                        ),
                    );
                }
                sub.body.appendChild(makeRow("downDir", dirRow));
                sub.body.appendChild(
                    makeCheckbox("goesUp (ground ↔ 2nd floor L4)", !!stItem.goesUp, (v) =>
                        editStair("Toggle stair goesUp", (t) => {
                            if (v) t.goesUp = true;
                            else delete t.goesUp;
                        }),
                    ),
                );
                sub.body.appendChild(
                    makeCheckbox("noCeilingReveal", !!stItem.noCeilingReveal, (v) =>
                        editStair("Toggle noCeilingReveal", (t) => {
                            if (v) t.noCeilingReveal = true;
                            else delete t.noCeilingReveal;
                        }),
                    ),
                );
                sub.body.appendChild(
                    makeCheckbox("lootOnly", !!stItem.lootOnly, (v) =>
                        editStair("Toggle stair lootOnly", (t) => {
                            if (v) t.lootOnly = true;
                            else delete t.lootOnly;
                        }),
                    ),
                );
                stairsSec.body.appendChild(sub.root);
            }
        }

        const sBtns = el("div", "ed-grid2");
        sBtns.append(
            makeButton("+ Down stair", () => layers.addDefaultStairs(false)),
            makeButton("+ Up stair", () => layers.addDefaultStairs(true)),
        );
        stairsSec.body.appendChild(sBtns);
        this.dockScroll.appendChild(stairsSec.root);

        // Structure Masks section (clickable & resizable on canvas!)
        const maskList = st.mask ?? [];
        const maskSec = makeSection(`Masks (${maskList.length})`);
        for (let i = 0; i < maskList.length; i++) {
            const m = maskList[i];
            const isSel =
                layers.selectedGeom?.kind === "mask" && layers.selectedGeom.idx === i;
            const row = el("div", `ed-list-item${isSel ? " selected" : ""}`);
            row.append(
                el("span", "ed-pill decal", "MASK"),
                el(
                    "span",
                    "ed-item-name",
                    `Mask ${i} (${(m.max.x - m.min.x).toFixed(1)}×${(m.max.y - m.min.y).toFixed(1)})`,
                ),
                makeButton("×", () => layers.removeMask(i), {
                    small: true,
                    variant: "danger",
                }),
            );
            row.addEventListener("click", (ev) => {
                if ((ev.target as HTMLElement).tagName === "BUTTON") return;
                layers.selectGeom({ kind: "mask", idx: i });
            });
            maskSec.body.appendChild(row);
        }
        maskSec.body.appendChild(
            makeButton("+ Add Mask AABB", () => layers.addMask(), { full: true }),
        );
        this.dockScroll.appendChild(maskSec.root);
    }

    private renderSpritesPanel(): void {
        const tool = this.display.sprites;
        const c = tool.config;
        const ctx = this.display.getActiveBuildingContext();
        const def = ctx ? this.display.state.getDef(ctx.type) : undefined;

        const seg = el("div", "ed-seg");
        seg.style.width = "100%";
        for (const item of [
            { b: "floor" as const, l: "Floor Images" },
            { b: "ceiling" as const, l: "Ceiling Images" },
        ]) {
            const btn = el("button", c.bucket === item.b ? "active" : "", item.l);
            btn.type = "button";
            btn.style.flex = "1";
            btn.addEventListener("click", () => tool.setConfig({ bucket: item.b }));
            seg.appendChild(btn);
        }
        this.dockScroll.appendChild(seg);

        if (!ctx || !def || def.type !== "building") {
            this.dockScroll.appendChild(
                el("div", "ed-note", "Load a building or structure layer to edit sprites."),
            );
            return;
        }

        const sec = makeSection(
            c.bucket === "floor" ? "Floor Sprites (floor.imgs)" : "Ceiling Sprites (ceiling.imgs)",
        );

        if (c.bucket === "ceiling") {
            const gCount = def.ceiling.groups?.length ?? 0;
            const opts: Array<{ label: string; value: number }> = [
                { label: "(default ceiling)", value: -1 },
            ];
            for (let i = 0; i < gCount; i++) opts.push({ label: `Group ${i}`, value: i });
            sec.body.appendChild(
                makeRow(
                    "Group",
                    makeSelect(opts, c.ceilingGroupIdx, (v) =>
                        tool.setConfig({ ceilingGroupIdx: v }),
                    ),
                ),
            );
        }

        sec.body.appendChild(
            makeCheckbox("Grid snap", c.snap, (v) => tool.setConfig({ snap: v })),
        );
        sec.body.appendChild(
            makeButton(
                `+ Add ${c.bucket === "floor" ? "Floor" : "Ceiling"} Sprite (Visual…)`,
                () =>
                    this.openSpriteBrowser(
                        c.bucket === "floor" ? "floors" : "ceilings",
                        (sprite) => {
                            tool.addImage(sprite);
                            this.showToast(`Added ${sprite}`);
                        },
                    ),
                { variant: "primary", full: true },
            ),
        );

        const imgs = tool.getImagesReadonly(def);
        const list = el("div", "ed-list");
        for (let i = 0; i < imgs.length; i++) {
            const img = imgs[i];
            const row = el(
                "div",
                `ed-list-item${tool.selectedIdx === i ? " selected" : ""}`,
            );
            row.append(
                createSpriteThumbEl(img.sprite, img.tint ?? 0xffffff, 24),
                el("span", "ed-item-name", `#${i} ${img.sprite || "(blank)"}`),
                el(
                    "span",
                    "ed-item-meta",
                    `${(img.pos?.x ?? 0).toFixed(1)},${(img.pos?.y ?? 0).toFixed(1)}`,
                ),
            );
            row.addEventListener("click", () => tool.selectIndex(i));
            list.appendChild(row);
        }
        sec.body.appendChild(list);
        this.dockScroll.appendChild(sec.root);

        // Selected sprite inspector
        const selImg = tool.getSelectedImage();
        if (selImg) {
            const insp = makeSection(`Sprite #${tool.selectedIdx} Properties`);
            const preview = el("div", "ed-preview-strip");
            preview.appendChild(
                createSpriteThumbEl(selImg.sprite, selImg.tint ?? 0xffffff, 42),
            );
            const pInfo = el("div", "ed-preview-info");
            pInfo.append(
                el("div", "ed-preview-title", selImg.sprite || "(blank)"),
                el("div", "ed-preview-sub", "Drag on canvas or edit below"),
            );
            preview.append(
                pInfo,
                makeButton(
                    "Pick…",
                    () =>
                        this.openSpriteBrowser(
                            c.bucket === "floor" ? "floors" : "ceilings",
                            (sprite) =>
                                tool.mutateSelected("Change sprite", (img) => {
                                    img.sprite = sprite;
                                }),
                        ),
                    { small: true },
                ),
            );
            insp.body.appendChild(preview);

            insp.body.appendChild(
                makeRow(
                    "Sprite",
                    makeTextInput(
                        selImg.sprite,
                        (v) =>
                            tool.mutateSelected("Set sprite name", (img) => {
                                img.sprite = v.trim();
                            }),
                        { mono: true },
                    ),
                ),
            );
            insp.body.appendChild(
                makeRow(
                    "Pos X",
                    makeNumberInput(
                        selImg.pos?.x ?? 0,
                        (v) =>
                            tool.mutateSelected(
                                "Move sprite X",
                                (img) => {
                                    img.pos = v2.create(v, img.pos?.y ?? 0);
                                },
                                "sprX",
                            ),
                        { step: 0.25 },
                    ),
                ),
            );
            insp.body.appendChild(
                makeRow(
                    "Pos Y",
                    makeNumberInput(
                        selImg.pos?.y ?? 0,
                        (v) =>
                            tool.mutateSelected(
                                "Move sprite Y",
                                (img) => {
                                    img.pos = v2.create(img.pos?.x ?? 0, v);
                                },
                                "sprY",
                            ),
                        { step: 0.25 },
                    ),
                ),
            );
            insp.body.appendChild(
                makeRow(
                    "Rot (Q/E)",
                    makeSelect(
                        [
                            { label: "0°", value: 0 },
                            { label: "90°", value: 1 },
                            { label: "180°", value: 2 },
                            { label: "270°", value: 3 },
                        ],
                        (selImg.rot ?? 0) % 4,
                        (v) =>
                            tool.mutateSelected("Rotate sprite", (img) => {
                                img.rot = v;
                            }),
                    ),
                ),
            );
            insp.body.appendChild(
                makeRow(
                    "Scale",
                    makeNumberInput(
                        selImg.scale ?? 0.5,
                        (v) =>
                            tool.mutateSelected(
                                "Scale sprite",
                                (img) => {
                                    img.scale = math.clamp(v, 0.05, 6);
                                },
                                "sprScale",
                            ),
                        { min: 0.05, max: 6, step: 0.05 },
                    ),
                ),
            );
            insp.body.appendChild(
                makeRow(
                    "Alpha",
                    makeNumberInput(
                        selImg.alpha ?? 1,
                        (v) =>
                            tool.mutateSelected(
                                "Sprite alpha",
                                (img) => {
                                    img.alpha = math.clamp(v, 0, 1);
                                },
                                "sprAlpha",
                            ),
                        { min: 0, max: 1, step: 0.05 },
                    ),
                ),
            );
            insp.body.appendChild(
                makeRow(
                    "Tint",
                    makeColorInput(intToRgb(selImg.tint ?? 0xffffff), (rgb) =>
                        tool.mutateSelected(
                            "Tint sprite",
                            (img) => {
                                img.tint = rgbToInt(rgb);
                            },
                            "sprTint",
                        ),
                    ),
                ),
            );
            const flags = el("div", "ed-grid2");
            flags.append(
                makeCheckbox("Mirror X", !!selImg.mirrorX, (v) =>
                    tool.mutateSelected("Toggle mirrorX", (img) => {
                        if (v) img.mirrorX = true;
                        else delete img.mirrorX;
                    }),
                ),
                makeCheckbox("Mirror Y", !!selImg.mirrorY, (v) =>
                    tool.mutateSelected("Toggle mirrorY", (img) => {
                        if (v) img.mirrorY = true;
                        else delete img.mirrorY;
                    }),
                ),
            );
            insp.body.appendChild(flags);

            if (c.bucket === "floor") {
                insp.body.appendChild(
                    makeCheckbox("exterior (darken at night)", !!selImg.exterior, (v) =>
                        tool.mutateSelected("Toggle exterior", (img) => {
                            if (v) img.exterior = true;
                            else delete img.exterior;
                        }),
                    ),
                );
            } else {
                insp.body.appendChild(
                    makeCheckbox("removeOnDamaged", !!selImg.removeOnDamaged, (v) =>
                        tool.mutateSelected("Toggle removeOnDamaged", (img) => {
                            if (v) img.removeOnDamaged = true;
                            else delete img.removeOnDamaged;
                        }),
                    ),
                );
            }

            const acts = el("div", "ed-grid2");
            acts.append(
                makeButton("↑ Move up", () => tool.moveOrder(-1), { small: true }),
                makeButton("↓ Move down", () => tool.moveOrder(1), { small: true }),
                makeButton("Duplicate", () => tool.duplicateSelected(), { small: true }),
                makeButton("Delete", () => tool.deleteSelected(), {
                    small: true,
                    variant: "danger",
                }),
            );
            insp.body.appendChild(acts);
            this.dockScroll.appendChild(insp.root);
        }
    }

    private setMinimapVisible(visible: boolean): void {
        this.minimapVisible = visible;
        this.minimapBox.classList.toggle("hidden", !visible);
        this.minimapBtn.classList.toggle("active", visible);
        if (visible) this.refreshMinimap();
    }

    private refreshMinimap(): void {
        if (!this.minimapVisible || !this.minimapCanvas) return;
        renderMinimapPreview(this.minimapCanvas, this.display);
    }

    private openSpriteBrowser(
        initialCategory: SpriteCategory,
        onPick: (sprite: string) => void,
    ): void {
        const entries = getLoadedSpriteCatalog();
        const items: VisualPickerItem[] = entries.map((e) => ({
            id: e.name,
            label: e.name,
            sprite: e.name,
            meta: `${e.widthPx}×${e.heightPx}px`,
            category: e.category,
        }));
        openVisualPickerModal(this.rootEl, {
            title: "Visual Sprite Browser",
            items,
            initialCategory,
            categories: [
                { id: "all", label: "All" },
                { id: "walls", label: "Walls" },
                { id: "floors", label: "Floors" },
                { id: "ceilings", label: "Ceilings" },
                { id: "props", label: "Props" },
                { id: "decals", label: "Decals" },
                { id: "loot", label: "Loot" },
            ],
            onPick,
        });
    }

    private renderTestPanel(): void {
        const tool = this.display.test;
        const sec = makeSection("Interactive Playtest");
        sec.body.appendChild(
            el(
                "div",
                "ed-note",
                "WASD move • LMB fire/melee • 1/2/3/Q switch weapon • F open/close doors • Walk on stairs to change layers • R reset damage • Esc exit.",
            ),
        );

        // Active weapon slot buttons
        const slotSeg = el("div", "ed-seg");
        slotSeg.style.width = "100%";
        const slots: Array<{ idx: 0 | 1 | 2; lbl: string }> = [
            { idx: 0, lbl: `1: ${tool.primaryWeapon}` },
            { idx: 1, lbl: `2: ${tool.secondaryWeapon}` },
            { idx: 2, lbl: "3: Melee" },
        ];
        for (const s of slots) {
            const btn = el("button", tool.curSlot === s.idx ? "active" : "", s.lbl);
            btn.type = "button";
            btn.style.flex = "1";
            btn.addEventListener("click", () => tool.setLoadout({ curSlot: s.idx }));
            slotSeg.appendChild(btn);
        }
        sec.body.appendChild(slotSeg);

        const gunOpts = TEST_GUN_PRESETS.map((g) => ({ label: g, value: g }));
        sec.body.appendChild(
            makeRow(
                "Primary (1)",
                makeSelect(gunOpts, tool.primaryWeapon, (v) =>
                    tool.setLoadout({ primaryWeapon: v, curSlot: 0 }),
                ),
            ),
        );
        sec.body.appendChild(
            makeRow(
                "Secondary (2)",
                makeSelect(gunOpts, tool.secondaryWeapon, (v) =>
                    tool.setLoadout({ secondaryWeapon: v, curSlot: 1 }),
                ),
            ),
        );
        const meleeOpts = TEST_MELEE_PRESETS.map((m) => ({ label: m, value: m }));
        sec.body.appendChild(
            makeRow(
                "Melee (3)",
                makeSelect(meleeOpts, tool.meleeWeapon, (v) =>
                    tool.setLoadout({ meleeWeapon: v, curSlot: 2 }),
                ),
            ),
        );
        sec.body.appendChild(
            makeRow(
                "Move speed",
                makeNumberInput(
                    tool.speed,
                    (v) => {
                        tool.speed = math.clamp(v, 2, 40);
                    },
                    { min: 2, max: 40, step: 1 },
                ),
            ),
        );

        const curLayer = this.display.activePlayer?.layer ?? 0;
        const layerName =
            curLayer === 1
                ? "L1 Underground"
                : curLayer === 4
                  ? "L4 2nd Floor"
                  : curLayer === 2 || curLayer === 3
                    ? `Stairs (L${curLayer})`
                    : curLayer === 5 || curLayer === 6
                      ? `Up-Stairs (L${curLayer})`
                      : "L0 Surface";
        sec.body.appendChild(
            makeRow("Player layer", makeTextInput(layerName, () => {}, { readonly: true })),
        );

        const actRow = el("div", "ed-grid2");
        actRow.append(
            makeButton("Center Player", () => {
                const center = v2.create(
                    this.display.map.width / 2,
                    this.display.map.height / 2,
                );
                this.display.setPlayerPos(center);
            }),
            makeButton(
                "Reset Damage (R)",
                () => tool.resetBuildingState(),
                { variant: "primary" },
            ),
        );
        sec.body.appendChild(actRow);
        this.dockScroll.appendChild(sec.root);
    }

    // -----------------------------------------------------------------
    // Popovers (Debug Overlays & Save / Export)
    // -----------------------------------------------------------------

    private closePopover(): void {
        if (this.popoverEl) {
            this.popoverEl.remove();
            this.popoverEl = null;
        }
        this.activePopover = null;
    }

    private togglePopover(which: "debug" | "save"): void {
        if (this.activePopover === which) {
            this.closePopover();
            return;
        }
        this.closePopover();
        this.activePopover = which;
        if (which === "debug") this.renderDebugPopover();
        else this.renderSavePopover();
    }

    private renderDebugPopover(): void {
        if (this.popoverEl) this.popoverEl.remove();
        const pop = el("div", "ed-popover");
        const hdr = el("div", "ed-row");
        hdr.style.justifyContent = "space-between";
        const title = el("strong", undefined, "Game Debug Overlays");
        hdr.append(title, makeButton("×", () => this.closePopover(), { small: true }));
        pop.appendChild(hdr);
        pop.appendChild(
            el(
                "div",
                "ed-note",
                "These control the game engine's debugRenderer. Editor tool overlays & grid are always independent.",
            ),
        );

        const addGroup = (
            defaultObj: Record<string, unknown>,
            outObj: Record<string, unknown>,
            container: HTMLElement,
        ) => {
            for (const key of Object.keys(defaultObj)) {
                const val = defaultObj[key];
                if (typeof val === "object" && val !== null) {
                    const sec = makeSection(camelCaseToText(key), false);
                    addGroup(
                        val as Record<string, unknown>,
                        outObj[key] as Record<string, unknown>,
                        sec.body,
                    );
                    container.appendChild(sec.root);
                } else if (typeof val === "boolean") {
                    container.appendChild(
                        makeCheckbox(camelCaseToText(key), !!outObj[key], (checked) => {
                            outObj[key] = checked;
                            this.config.set(
                                "debugRenderer" as ConfigKey,
                                this.renderParams as ConfigType["debugRenderer"],
                            );
                        }),
                    );
                }
            }
        };
        addGroup(
            debugRenderConfig as unknown as Record<string, unknown>,
            this.renderParams as unknown as Record<string, unknown>,
            pop,
        );

        this.popoverEl = pop;
        this.rootEl.appendChild(pop);
    }

    private renderSavePopover(): void {
        if (this.popoverEl) this.popoverEl.remove();
        const pop = el("div", "ed-popover");
        const hdr = el("div", "ed-row");
        hdr.style.justifyContent = "space-between";
        hdr.append(
            el("strong", undefined, "Save & Export Overrides"),
            makeButton("×", () => this.closePopover(), { small: true }),
        );
        pop.appendChild(hdr);

        const dirty = collectDirty(this.display.state);
        const topBtns = el("div", "ed-grid2");
        topBtns.append(
            makeButton("Save all dirty", () => void this.doSaveAll(), {
                variant: "primary",
                disabled: dirty.length === 0,
            }),
            makeButton(
                "Discard all",
                () => {
                    const root = this.display.state.rootType;
                    if (!root) return;
                    if (
                        dirty.length > 0 &&
                        !window.confirm(`Discard all unsaved edits to ${dirty.length} def(s)?`)
                    ) {
                        return;
                    }
                    this.display.state.loadRoot(root);
                    this.showToast(`Discarded edits, reloaded ${root}`);
                },
                { variant: "danger", disabled: dirty.length === 0 },
            ),
        );
        pop.appendChild(topBtns);

        if (dirty.length === 0) {
            pop.appendChild(el("div", "ed-note", "All definitions match saved baselines."));
        } else {
            for (const type of dirty) {
                const def = this.display.state.defs[type];
                const sec = makeSection(type, false);
                const g = el("div", "ed-grid2");
                g.append(
                    makeButton(
                        "Save",
                        () => {
                            saveOverride(type, def)
                                .then(() => {
                                    this.display.state.markSaved(type);
                                    this.showToast(`Saved ${type}`);
                                })
                                .catch((err) => this.showToast(`Save failed: ${err.message}`));
                        },
                        { variant: "primary", small: true },
                    ),
                    makeButton(
                        "Copy TS",
                        () => {
                            void copyToClipboard(exportLiteral(type, def)).then((ok) =>
                                this.showToast(ok ? `Copied TS: ${type}` : "Copy failed"),
                            );
                        },
                        { small: true },
                    ),
                    makeButton(
                        "Download .json",
                        () => {
                            downloadJson(type, def);
                            this.showToast(`Downloaded ${type}.json`);
                        },
                        { small: true },
                    ),
                    makeButton(
                        "Delete override",
                        () => {
                            deleteOverride(type)
                                .then(() => this.showToast(`Deleted override ${type}`))
                                .catch((err) => this.showToast(`Delete failed: ${err.message}`));
                        },
                        { variant: "danger", small: true },
                    ),
                );
                sec.body.appendChild(g);
                pop.appendChild(sec.root);
            }
        }

        // Also offer exporting the current root even when clean
        const root = this.display.state.rootType;
        const rootDef = root ? this.display.state.getDef(root) : undefined;
        if (root && rootDef && !dirty.includes(root)) {
            const curSec = makeSection(`Current root: ${root}`, true);
            const g = el("div", "ed-grid2");
            g.append(
                makeButton(
                    "Copy TS literal",
                    () => {
                        void copyToClipboard(exportLiteral(root, rootDef)).then((ok) =>
                            this.showToast(ok ? `Copied TS: ${root}` : "Copy failed"),
                        );
                    },
                    { small: true },
                ),
                makeButton(
                    "Download .json",
                    () => {
                        downloadJson(root, rootDef);
                        this.showToast(`Downloaded ${root}.json`);
                    },
                    { small: true },
                ),
            );
            curSec.body.appendChild(g);
            pop.appendChild(curSec.root);
        }

        this.popoverEl = pop;
        this.rootEl.appendChild(pop);
    }

    // -----------------------------------------------------------------
    // Modals: New Building / New Structure & Clone ("Save As")
    // -----------------------------------------------------------------

    private closeModal(): void {
        if (this.modalEl) {
            this.modalEl.remove();
            this.modalEl = null;
        }
    }

    private openNewModal(): void {
        if (!this.confirmDiscardIfDirty()) return;
        this.closeModal();

        const backdrop = el("div", "ed-modal-backdrop");
        const modal = el("div", "ed-modal");
        modal.appendChild(el("h3", undefined, "Create New Building / Structure"));

        const form = {
            kind: "building" as "building" | "structure",
            id: "custom_building_01",
            halfW: 10,
            halfH: 8,
            surfaceType: "concrete",
            withBasement: true,
            withSecondFloor: false,
        };
        const errEl = el("div", "ed-error", "");

        const extraBox = el("div");
        const renderExtras = () => {
            clear(extraBox);
            if (form.kind === "structure") {
                extraBox.append(
                    makeCheckbox("Include underground basement (L1)", form.withBasement, (v) => {
                        form.withBasement = v;
                    }),
                    el("div", undefined, ""),
                    makeCheckbox("Include above-ground 2nd floor (L4)", form.withSecondFloor, (v) => {
                        form.withSecondFloor = v;
                    }),
                );
            }
        };

        const idInput = makeTextInput(
            form.id,
            (v) => {
                form.id = v;
            },
            { mono: true, live: true },
        );
        modal.append(
            makeRow(
                "Type",
                makeSelect(
                    [
                        { label: "Building (single layer)", value: "building" as const },
                        { label: "Structure (multi-layer)", value: "structure" as const },
                    ],
                    form.kind,
                    (v) => {
                        form.kind = v;
                        renderExtras();
                    },
                ),
            ),
            makeRow("ID", idInput),
            makeRow(
                "Half-Width",
                makeNumberInput(form.halfW, (v) => { form.halfW = v; }, { min: 2, max: 100, step: 1 }),
            ),
            makeRow(
                "Half-Height",
                makeNumberInput(form.halfH, (v) => { form.halfH = v; }, { min: 2, max: 100, step: 1 }),
            ),
            makeRow(
                "Floor surface",
                makeSelect(
                    COMMON_SURFACE_TYPES.map((s) => ({ label: s, value: s })),
                    form.surfaceType,
                    (v) => { form.surfaceType = v; },
                ),
            ),
            extraBox,
            errEl,
        );
        renderExtras();

        const actions = el("div", "ed-modal-actions");
        actions.append(
            makeButton("Cancel", () => this.closeModal()),
            makeButton(
                "Create",
                () => {
                    const clean = form.id.trim();
                    if (!VALID_TYPE_RX.test(clean)) {
                        errEl.textContent = "ID must match [A-Za-z0-9_]+ (letters, digits, underscores).";
                        return;
                    }
                    if (MapObjectDefs[clean]) {
                        errEl.textContent = `"${clean}" already exists in MapObjectDefs.`;
                        return;
                    }
                    const created =
                        form.kind === "building"
                            ? this.display.state.createNewBuilding(clean, {
                                  halfW: form.halfW,
                                  halfH: form.halfH,
                                  surfaceType: form.surfaceType,
                              })
                            : this.display.state.createNewStructure(clean, {
                                  halfW: form.halfW,
                                  halfH: form.halfH,
                                  surfaceType: form.surfaceType,
                                  withBasement: form.withBasement,
                                  withSecondFloor: form.withSecondFloor,
                              });
                    if (!created) {
                        errEl.textContent = "Could not create (ID or layer ID collision).";
                        return;
                    }
                    this.display.activeLayer = 0;
                    this.params.object = created;
                    this.config.set("buildingEditor", this.params);
                    this.closeModal();
                    this.showToast(`Created ${form.kind} "${created}"`);
                },
                { variant: "primary" },
            ),
        );
        modal.appendChild(actions);
        backdrop.appendChild(modal);
        backdrop.addEventListener("click", (e) => {
            if (e.target === backdrop) this.closeModal();
        });
        this.modalEl = backdrop;
        this.rootEl.appendChild(backdrop);
        idInput.focus();
        idInput.select();
    }

    private openCloneModal(): void {
        const src = this.display.state.rootType;
        if (!src) return;
        this.closeModal();

        const backdrop = el("div", "ed-modal-backdrop");
        const modal = el("div", "ed-modal");
        modal.appendChild(el("h3", undefined, `Clone "${src}" As…`));

        let newId = `${src}_copy`;
        const errEl = el("div", "ed-error", "");
        const idInput = makeTextInput(
            newId,
            (v) => {
                newId = v;
            },
            { mono: true, live: true },
        );
        modal.append(
            el(
                "div",
                "ed-note",
                "Creates an independent copy (including cloned structure layers) registered as dirty until saved.",
            ),
            makeRow("New ID", idInput),
            errEl,
        );

        const actions = el("div", "ed-modal-actions");
        actions.append(
            makeButton("Cancel", () => this.closeModal()),
            makeButton(
                "Clone",
                () => {
                    const clean = newId.trim();
                    if (!VALID_TYPE_RX.test(clean)) {
                        errEl.textContent = "ID must match [A-Za-z0-9_]+.";
                        return;
                    }
                    if (MapObjectDefs[clean]) {
                        errEl.textContent = `"${clean}" already exists.`;
                        return;
                    }
                    const created = this.display.state.cloneCurrentAs(clean);
                    if (!created) {
                        errEl.textContent = "Clone failed.";
                        return;
                    }
                    this.display.activeLayer = 0;
                    this.params.object = created;
                    this.config.set("buildingEditor", this.params);
                    this.closeModal();
                    this.showToast(`Cloned as "${created}"`);
                },
                { variant: "primary" },
            ),
        );
        modal.appendChild(actions);
        backdrop.appendChild(modal);
        backdrop.addEventListener("click", (e) => {
            if (e.target === backdrop) this.closeModal();
        });
        this.modalEl = backdrop;
        this.rootEl.appendChild(backdrop);
        idInput.focus();
        idInput.select();
    }

    // -----------------------------------------------------------------
    // Actions: Undo, Redo, Save, Unsaved Guard
    // -----------------------------------------------------------------

    private doUndo(): void {
        const lbl = this.display.state.undoLabel();
        if (this.display.state.undo()) {
            this.showToast(`Undo: ${lbl}`);
        }
    }

    private doRedo(): void {
        const lbl = this.display.state.redoLabel();
        if (this.display.state.redo()) {
            this.showToast(`Redo: ${lbl}`);
        }
    }

    private async doSaveAll(): Promise<void> {
        try {
            const saved = await saveAllDirty(this.display.state);
            this.showToast(
                saved.length === 0
                    ? "Nothing to save"
                    : `Saved ${saved.length} def(s): ${saved.join(", ")}`,
            );
        } catch (err) {
            this.showToast(`Save failed: ${(err as Error).message}`);
        }
    }

    private confirmDiscardIfDirty(): boolean {
        if (!this.display.state.isDirty()) return true;
        const dirty = collectDirty(this.display.state);
        return window.confirm(
            `You have ${dirty.length} unsaved definition(s) (${dirty.join(", ")}). Discard unsaved changes?`,
        );
    }

    private installBeforeUnloadGuard(): void {
        window.addEventListener("beforeunload", (e) => {
            if (this.display.state.isDirty()) {
                e.preventDefault();
            }
        });
    }

    // -----------------------------------------------------------------
    // Always-On Camera Pan & Cursor-Centered Smooth Zoom
    // -----------------------------------------------------------------

    private installCanvasNavigation(): void {
        const canvas = this.display.pixi.view as HTMLCanvasElement;

        // Suppress right-click menu on canvas so RMB-drag pans cleanly
        canvas.addEventListener("contextmenu", (e) => e.preventDefault());

        canvas.addEventListener("mousedown", (e: MouseEvent) => {
            // Close open popover when clicking canvas
            if (this.activePopover) this.closePopover();

            const isMiddleOrRight = e.button === 1 || e.button === 2;
            const isSpaceLeft = e.button === 0 && this.spaceDown;

            if (isMiddleOrRight || isSpaceLeft) {
                e.preventDefault();
                this.panMode = "always";
                this.display.isPanning = true;
                canvas.style.cursor = "grabbing";
            }
        });

        window.addEventListener("mouseup", () => {
            if (this.panMode !== "none") {
                this.panMode = "none";
                this.display.isPanning = false;
                canvas.style.cursor = this.spaceDown ? "grab" : "crosshair";
            }
        });

        window.addEventListener("mousemove", (e: MouseEvent) => {
            if (this.panMode !== "none") {
                const stillHolding =
                    this.panMode === "selectEmpty"
                        ? (e.buttons & 1) !== 0
                        : (e.buttons & (1 | 2 | 4)) !== 0;
                if (!stillHolding) {
                    this.panMode = "none";
                    this.display.isPanning = false;
                } else {
                    const delta = v2.div(
                        v2.create(e.movementX, -e.movementY),
                        this.display.camera.m_z(),
                    );
                    const pos = v2.sub(this.display.activePlayer.m_pos, delta);
                    this.display.setPlayerPos(pos);
                    this.params.pos = this.display.toBuildingPos(pos);
                    this.config.set("buildingEditor", this.params);
                }
            } else if (e.target === canvas) {
                canvas.style.cursor = this.spaceDown ? "grab" : "crosshair";
            }

            const local = this.display.toBuildingPos(
                this.display.camera.m_screenToPoint(v2.create(e.clientX, e.clientY)),
            );
            this.statusCursorEl.textContent = `X: ${local.x.toFixed(1)}  Y: ${local.y.toFixed(1)}`;
        });

        // Cursor-centered multiplicative zoom ONLY when scrolling over canvas
        canvas.addEventListener(
            "wheel",
            (e: WheelEvent) => {
                e.preventDefault();
                const zoomIn = e.deltaY < 0;
                const oldZoom = this.params.zoom;
                const nextZoom = math.clamp(
                    zoomIn ? oldZoom * ZOOM_FACTOR : oldZoom / ZOOM_FACTOR,
                    MIN_ZOOM,
                    MAX_ZOOM,
                );
                if (Math.abs(nextZoom - oldZoom) < 1e-4) return;

                // Keep the world point under the cursor anchored
                const screenPt = v2.create(e.clientX, e.clientY);
                const worldBefore = this.display.camera.m_screenToPoint(screenPt);

                this.params.zoom = Number(nextZoom.toFixed(3));
                this.display.camera.m_zoom = this.params.zoom;
                this.display.camera.m_targetZoom = this.params.zoom;

                const worldAfter = this.display.camera.m_screenToPoint(screenPt);
                const shift = v2.sub(worldBefore, worldAfter);
                const newPos = v2.add(this.display.activePlayer.m_pos, shift);
                this.display.setPlayerPos(newPos);
                this.params.pos = this.display.toBuildingPos(newPos);

                this.config.set("buildingEditor", this.params);
                this.refreshStatusBar();
            },
            { passive: false },
        );
    }

    // -----------------------------------------------------------------
    // Global Keyboard Shortcuts
    // -----------------------------------------------------------------

    private installKeyboardShortcuts(): void {
        window.addEventListener("keydown", (e: KeyboardEvent) => {
            // Ctrl+S works even from inputs
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                void this.doSaveAll();
                return;
            }

            if (e.key === "Escape") {
                if (this.modalEl) {
                    this.closeModal();
                    return;
                }
                if (this.activePopover) {
                    this.closePopover();
                    return;
                }
                if (this.currentTool !== "select") {
                    this.selectTool("select");
                    return;
                }
            }

            if (isInputFocused()) return;

            // Space for temporary pan mode
            if (e.code === "Space") {
                if (!this.spaceDown) {
                    this.spaceDown = true;
                    const canvas = this.display.pixi.view as HTMLCanvasElement;
                    canvas.style.cursor = "grab";
                }
                e.preventDefault();
                return;
            }

            // Undo / Redo / Selection clipboard shortcuts
            if (e.ctrlKey || e.metaKey) {
                const k = e.key.toLowerCase();
                if (k === "z" && !e.shiftKey) {
                    e.preventDefault();
                    this.doUndo();
                    return;
                }
                if (k === "y" || (k === "z" && e.shiftKey)) {
                    e.preventDefault();
                    this.doRedo();
                    return;
                }
                if (this.currentTool === "select") {
                    if (k === "d") {
                        e.preventDefault();
                        const n = this.display.selection.duplicateSelected();
                        if (n > 0) this.showToast(`Duplicated ${n} item(s)`);
                        return;
                    }
                    if (k === "c") {
                        const n = this.display.selection.copySelected();
                        if (n > 0) {
                            e.preventDefault();
                            this.showToast(`Copied ${n} item(s)`);
                        }
                        return;
                    }
                    if (k === "v") {
                        const n = this.display.selection.pasteClipboard();
                        if (n > 0) {
                            e.preventDefault();
                            this.showToast(`Pasted ${n} item(s)`);
                        }
                        return;
                    }
                    if (k === "a") {
                        e.preventDefault();
                        this.display.selection.selectAll();
                        this.showToast(
                            `Selected all (${this.display.selection.selectionCount()})`,
                        );
                        return;
                    }
                }
                return;
            }

            // Don't hijack WASD or single-letter hotkeys while in Test mode
            if (this.currentTool === "test") return;

            // Zoom keys (fixed direction: + zooms IN, - zooms OUT)
            if (e.key === "=" || e.key === "+") {
                e.preventDefault();
                this.stepZoom(true);
                return;
            }
            if (e.key === "-" || e.key === "_") {
                e.preventDefault();
                this.stepZoom(false);
                return;
            }

            // Roof cycle (R) & Grid toggle (G)
            const lower = e.key.toLowerCase();
            if (lower === "r") {
                this.display.cycleRoofMode();
                this.showToast(`Roof: ${this.display.roofMode}`);
                return;
            }
            if (lower === "g") {
                this.params.grid = !this.params.grid;
                this.config.set("buildingEditor", this.params);
                this.refreshTopBar();
                this.showToast(`Grid: ${this.params.grid ? "ON" : "OFF"}`);
                return;
            }
            if (lower === "m") {
                this.setMinimapVisible(!this.minimapVisible);
                return;
            }

            // Tool hotkeys 1-9, 0, N
            const tool = TOOL_DEFS.find(
                (t) => t.hotkey.toLowerCase() === lower,
            );
            if (tool) {
                this.selectTool(tool.id);
            }
        });

        window.addEventListener("keyup", (e: KeyboardEvent) => {
            if (e.code === "Space") {
                this.spaceDown = false;
                if (this.panMode === "none") {
                    const canvas = this.display.pixi.view as HTMLCanvasElement;
                    canvas.style.cursor = "crosshair";
                }
            }
        });
    }

    private stepZoom(zoomIn: boolean): void {
        const next = math.clamp(
            zoomIn ? this.params.zoom * ZOOM_FACTOR : this.params.zoom / ZOOM_FACTOR,
            MIN_ZOOM,
            MAX_ZOOM,
        );
        this.params.zoom = Number(next.toFixed(3));
        this.config.set("buildingEditor", this.params);
        this.refreshStatusBar();
    }

    m_update(_input: InputHandler): void {
        this.config.config.debugRenderer = this.renderParams;
        if (this.currentTool === "test") {
            const prompt = this.display.test.nearbyDoorPrompt;
            if (prompt) {
                this.statusToastEl.textContent = prompt;
            } else if (this.statusToastEl.textContent?.startsWith("[F]")) {
                this.statusToastEl.textContent = "";
            }
            const pl = this.display.activePlayer?.layer ?? 0;
            this.statusLayerEl.textContent =
                pl === 1 ? "L1 Basement" : pl === 4 ? "L4 2nd Floor" : `L${pl}`;
        }
    }
}
