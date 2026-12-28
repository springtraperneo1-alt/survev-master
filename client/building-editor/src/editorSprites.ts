import * as PIXI from "pixi.js-legacy";
import { GameObjectDefs } from "../../../shared/defs/gameObjectDefs";
import { MapObjectDefs } from "../../../shared/defs/mapObjectDefs";
import type { DecalDef, ObstacleDef } from "../../../shared/defs/mapObjectsTyping";
import { clear, el, makeButton, makeTextInput } from "./editorDom";

export type SpriteCategory =
    | "all"
    | "walls"
    | "floors"
    | "ceilings"
    | "props"
    | "decals"
    | "loot";

export interface SpriteCatalogEntry {
    name: string;
    widthPx: number;
    heightPx: number;
    category: Exclude<SpriteCategory, "all">;
}

export interface ObjectVisualInfo {
    sprite: string;
    scale: number;
    tint: number;
    alpha: number;
    rot: number;
    mirrorX: boolean;
    mirrorY: boolean;
}

const THUMB_CACHE = new Map<string, string>();
const PPU = 16;

interface OffAtlasFrameInfo {
    imageUrl: string;
    x: number;
    y: number;
    w: number;
    h: number;
    rotated: boolean;
}

const OFF_ATLAS_FRAMES = new Map<string, OffAtlasFrameInfo>();
const SHEET_IMAGE_PROMISES = new Map<string, Promise<HTMLImageElement | null>>();

/**
 * Register all atlas spritesheet definitions so the Visual Browser can
 * preview sprites from other maps' atlases without loading them into Pixi.
 */
export function registerAtlasDefs(
    atlasDefs: Record<string, PIXI.ISpritesheetData[]>,
    basePath = "../",
): void {
    OFF_ATLAS_FRAMES.clear();
    // Prefer shared/main first so common frames point at already-cached PNGs
    const keys = Object.keys(atlasDefs).sort((a, b) => {
        const rank = (k: string) => (k === "shared" ? 0 : k === "main" ? 1 : 2);
        return rank(a) - rank(b) || a.localeCompare(b);
    });
    for (const atlasName of keys) {
        const sheets = atlasDefs[atlasName];
        if (!Array.isArray(sheets)) continue;
        for (const sheet of sheets) {
            const imgRel = sheet.meta?.image;
            if (!imgRel || !sheet.frames) continue;
            const imageUrl = basePath + imgRel;
            for (const [frameName, fData] of Object.entries(sheet.frames)) {
                if (OFF_ATLAS_FRAMES.has(frameName)) continue;
                const fr = fData.frame;
                if (!fr || fr.w <= 1 || fr.h <= 1) continue;
                OFF_ATLAS_FRAMES.set(frameName, {
                    imageUrl,
                    x: fr.x,
                    y: fr.y,
                    w: fr.w,
                    h: fr.h,
                    rotated: !!fData.rotated,
                });
            }
        }
    }
}

function loadSheetImage(url: string): Promise<HTMLImageElement | null> {
    const existing = SHEET_IMAGE_PROMISES.get(url);
    if (existing) return existing;
    const promise = new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
    });
    SHEET_IMAGE_PROMISES.set(url, promise);
    return promise;
}

/** True iff `spriteName` is loaded in the active map's PIXI TextureCache. */
export function isSpriteInCurrentAtlas(spriteName: string): boolean {
    if (!spriteName) return true;
    const tex = PIXI.utils.TextureCache[spriteName];
    return Boolean(tex && tex.valid && tex.baseTexture?.valid);
}

function classifySprite(name: string): Exclude<SpriteCategory, "all"> {
    const l = name.toLowerCase();
    if (l.includes("wall") || l.includes("railing") || l.includes("fence") || l.includes("counter")) {
        return "walls";
    }
    if (l.includes("ceiling") || l.includes("roof")) return "ceilings";
    if (l.includes("floor") || l.includes("ground") || l.includes("carpet") || l.includes("rug")) {
        return "floors";
    }
    if (l.includes("decal") || l.includes("blood") || l.includes("vent") || l.includes("stain")) {
        return "decals";
    }
    if (l.startsWith("loot-") || l.includes("gun-") || l.includes("melee-") || l.includes("helmet")) {
        return "loot";
    }
    return "props";
}

/**
 * Enumerate ALL sprites across all registered atlases (plus any currently
 * loaded PIXI frames), flagging whether each is in the active map's atlas.
 */
export function getLoadedSpriteCatalog(): Array<
    SpriteCatalogEntry & { inCurrentAtlas: boolean }
> {
    const seen = new Map<string, SpriteCatalogEntry & { inCurrentAtlas: boolean }>();
    const cache = PIXI.utils.TextureCache;
    for (const key of Object.keys(cache)) {
        if (!key || key.includes("/") || key.endsWith(".png") || key.endsWith(".webp")) {
            continue;
        }
        const tex = cache[key];
        if (!tex || !tex.valid || !tex.baseTexture?.valid) continue;
        const w = Math.round(tex.orig?.width ?? tex.width ?? 0);
        const h = Math.round(tex.orig?.height ?? tex.height ?? 0);
        if (w <= 1 || h <= 1) continue;
        seen.set(key, {
            name: key,
            widthPx: w,
            heightPx: h,
            category: classifySprite(key),
            inCurrentAtlas: true,
        });
    }
    for (const [key, info] of OFF_ATLAS_FRAMES.entries()) {
        if (seen.has(key)) continue;
        seen.set(key, {
            name: key,
            widthPx: info.w * 2,
            heightPx: info.h * 2,
            category: classifySprite(key),
            inCurrentAtlas: false,
        });
    }
    const out = [...seen.values()];
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
}

/** Look up sprite metadata (with scale/tint/rot) for an obstacle, decal, or loot item. */
export function getObjectVisual(type: string): ObjectVisualInfo | null {
    const mapDef = MapObjectDefs[type];
    if (mapDef) {
        if (mapDef.type === "obstacle") {
            const obs = mapDef as ObstacleDef;
            if (!obs.img?.sprite) return null;
            return {
                sprite: obs.img.sprite,
                scale: obs.img.scale ?? 0.5,
                tint: obs.img.tint ?? 0xffffff,
                alpha: obs.img.alpha ?? 1,
                rot: obs.img.rot ?? 0,
                mirrorX: !!obs.img.mirrorX,
                mirrorY: !!obs.img.mirrorY,
            };
        }
        if (mapDef.type === "decal") {
            const dec = mapDef as DecalDef;
            if (!dec.img?.sprite) return null;
            return {
                sprite: dec.img.sprite,
                scale: dec.img.scale ?? 0.5,
                tint: dec.img.tint ?? 0xffffff,
                alpha: dec.img.alpha ?? 1,
                rot: 0,
                mirrorX: false,
                mirrorY: false,
            };
        }
    }
    const gameDef = (GameObjectDefs as Record<string, { lootImg?: { sprite?: string; tint?: number; scale?: number } }>)[type];
    if (gameDef?.lootImg?.sprite) {
        return {
            sprite: gameDef.lootImg.sprite,
            scale: gameDef.lootImg.scale ?? 0.3,
            tint: gameDef.lootImg.tint ?? 0xffffff,
            alpha: 1,
            rot: 0,
            mirrorX: false,
            mirrorY: false,
        };
    }
    return null;
}

/**
 * Compute world-unit extents (width, height) for a loaded sprite given scale & 90° ori rot.
 */
export function getSpriteWorldSize(
    spriteName: string,
    scale: number,
    rot = 0,
): { w: number; h: number } | null {
    const tex = PIXI.utils.TextureCache[spriteName];
    if (!tex || !tex.valid) return null;
    const pxW = tex.orig?.width ?? tex.width;
    const pxH = tex.orig?.height ?? tex.height;
    const swap = Math.abs(rot) % 2 === 1;
    const rawW = (pxW * scale) / PPU;
    const rawH = (pxH * scale) / PPU;
    return swap ? { w: rawH, h: rawW } : { w: rawW, h: rawH };
}

/**
 * Compute the ideal `img.scale` so `spriteName` (rotated by `rot`) best matches
 * a wall's full length (`targetLen`) along its long axis.
 */
export function computeAutoFitWallScale(
    spriteName: string,
    targetLen: number,
    targetThick: number,
    rot = 0,
): number | null {
    const tex = PIXI.utils.TextureCache[spriteName];
    if (!tex || !tex.valid) return null;
    const pxW = tex.orig?.width ?? tex.width;
    const pxH = tex.orig?.height ?? tex.height;
    if (pxW <= 0 || pxH <= 0) return null;
    const swap = Math.abs(rot) % 2 === 1;
    const orientedPxLen = swap ? pxH : pxW;
    const orientedPxThick = swap ? pxW : pxH;
    // Match the primary length, clamped reasonably so aspect mismatch doesn't explode
    const lenScale = (targetLen * PPU) / orientedPxLen;
    const thickScale = (targetThick * PPU) / orientedPxThick;
    // Prefer length fit unless sprite is dramatically taller than wall thickness
    const chosen = lenScale > 0 ? lenScale : thickScale;
    return Number(Math.max(0.05, Math.min(4, chosen)).toFixed(3));
}

/**
 * Render a loaded PIXI sprite texture to a cached 48x48 data URL thumbnail.
 * Returns null if the texture isn't loaded or its underlying source isn't drawable.
 */
function drawCroppedThumb(
    source: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    tint: number,
    size: number,
    rotated = false,
): string | null {
    const cvs = document.createElement("canvas");
    cvs.width = size;
    cvs.height = size;
    const ctx = cvs.getContext("2d");
    if (!ctx) return null;

    const pad = 4;
    const avail = size - pad * 2;
    const srcW = rotated ? sh : sw;
    const srcH = rotated ? sw : sh;
    const fit = Math.min(avail / srcW, avail / srcH);
    const dw = Math.max(2, srcW * fit);
    const dh = Math.max(2, srcH * fit);
    const dx = (size - dw) * 0.5;
    const dy = (size - dh) * 0.5;

    try {
        ctx.clearRect(0, 0, size, size);
        const drawRaw = () => {
            if (rotated) {
                ctx.save();
                ctx.translate(size * 0.5, size * 0.5);
                ctx.rotate(-Math.PI * 0.5);
                ctx.drawImage(source, sx, sy, sh, sw, -dh * 0.5, -dw * 0.5, dh, dw);
                ctx.restore();
            } else {
                ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
            }
        };
        drawRaw();

        if (tint !== 0xffffff) {
            const r = (tint >> 16) & 0xff;
            const g = (tint >> 8) & 0xff;
            const b = tint & 0xff;
            ctx.globalCompositeOperation = "multiply";
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            ctx.fillRect(0, 0, size, size);
            ctx.globalCompositeOperation = "destination-in";
            drawRaw();
        }
        return cvs.toDataURL();
    } catch {
        return null;
    }
}

export function renderSpriteThumbUrl(
    spriteName: string,
    tint = 0xffffff,
    size = 48,
): string | null {
    const key = `${spriteName}|${tint}|${size}`;
    const cached = THUMB_CACHE.get(key);
    if (cached !== undefined) return cached || null;

    const tex = PIXI.utils.TextureCache[spriteName];
    if (!tex || !tex.valid || !tex.baseTexture?.valid) {
        return null;
    }

    const res = tex.baseTexture.resource as { source?: CanvasImageSource } | null;
    const source = res?.source;
    if (!source) return null;

    const frame = tex.frame;
    if (!frame || frame.width <= 0 || frame.height <= 0) return null;

    const resScale = tex.baseTexture.resolution || 1;
    const url = drawCroppedThumb(
        source,
        frame.x * resScale,
        frame.y * resScale,
        frame.width * resScale,
        frame.height * resScale,
        tint,
        size,
        false,
    );
    THUMB_CACHE.set(key, url ?? "");
    return url;
}

async function renderOffAtlasThumbUrl(
    spriteName: string,
    tint = 0xffffff,
    size = 48,
): Promise<string | null> {
    const key = `${spriteName}|${tint}|${size}`;
    const cached = THUMB_CACHE.get(key);
    if (cached !== undefined) return cached || null;

    const info = OFF_ATLAS_FRAMES.get(spriteName);
    if (!info) return null;
    const sheetImg = await loadSheetImage(info.imageUrl);
    if (!sheetImg) return null;

    const url = drawCroppedThumb(
        sheetImg,
        info.x,
        info.y,
        info.w,
        info.h,
        tint,
        size,
        info.rotated,
    );
    THUMB_CACHE.set(key, url ?? "");
    return url;
}

export function createSpriteThumbEl(
    spriteName: string,
    tint = 0xffffff,
    size = 40,
    opts?: { showMissingAtlasBadge?: boolean },
): HTMLElement {
    const wrap = el("div", "ed-thumb");
    wrap.style.width = `${size}px`;
    wrap.style.height = `${size}px`;

    const missingAtlas = !!spriteName && !isSpriteInCurrentAtlas(spriteName);
    const url = spriteName ? renderSpriteThumbUrl(spriteName, tint, size * 2) : null;
    if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = spriteName;
        img.draggable = false;
        wrap.appendChild(img);
    } else if (spriteName && OFF_ATLAS_FRAMES.has(spriteName)) {
        // Lazy-load off-atlas sprite preview without touching Pixi's active atlases
        const placeholder = el("span", undefined, "…");
        wrap.appendChild(placeholder);
        void renderOffAtlasThumbUrl(spriteName, tint, size * 2).then((offUrl) => {
            if (!wrap.isConnected && !wrap.parentElement) return;
            if (offUrl) {
                placeholder.remove();
                const img = document.createElement("img");
                img.src = offUrl;
                img.alt = spriteName;
                img.draggable = false;
                wrap.appendChild(img);
            } else {
                placeholder.textContent = "—";
            }
        });
    } else {
        wrap.textContent = "—";
    }

    if (opts?.showMissingAtlasBadge && missingAtlas) {
        const badge = el("span", "ed-thumb-warn", "!");
        badge.title = "Not in current map atlas";
        wrap.appendChild(badge);
    }
    return wrap;
}

export interface VisualPickerItem {
    id: string;
    label: string;
    sprite: string;
    tint?: number;
    meta?: string;
    category?: SpriteCategory;
    score?: number;
}

/**
 * Open a searchable visual thumbnail grid picker modal for sprites,
 * obstacles, decals, or loot items.
 *
 * - Renders sprites from all atlases; marks sprites missing from the
 *   active map's atlas with a red `!` badge in the top-left corner.
 * - When `onPickPool` is supplied, adds a "Multi-select Pool" toggle
 *   button in the top bar for selecting multiple items into a weighted pool.
 */
export function openVisualPickerModal(
    host: HTMLElement,
    opts: {
        title: string;
        items: VisualPickerItem[];
        categories?: Array<{ id: SpriteCategory; label: string }>;
        initialCategory?: SpriteCategory;
        initialQuery?: string;
        onQueryChange?: (q: string) => void;
        onPick: (id: string) => void;
        onPickPool?: (ids: string[]) => void;
    },
): () => void {
    const backdrop = el("div", "ed-modal-backdrop");
    const modal = el("div", "ed-modal ed-picker-modal");

    let multiMode = false;
    const pickedPool = new Set<string>();

    const hdr = el("div", "ed-row");
    hdr.style.justifyContent = "space-between";
    hdr.appendChild(el("h3", undefined, opts.title));

    const hdrActions = el("div", "ed-picker-hdr-actions");
    let multiToggleBtn: HTMLButtonElement | null = null;
    let commitPoolBtn: HTMLButtonElement | null = null;

    const refreshMultiButtons = () => {
        if (!multiToggleBtn || !commitPoolBtn) return;
        multiToggleBtn.classList.toggle("active", multiMode);
        commitPoolBtn.style.display = multiMode ? "inline-flex" : "none";
        commitPoolBtn.disabled = pickedPool.size === 0;
        commitPoolBtn.textContent = `Add ${pickedPool.size} to Pool`;
    };

    if (opts.onPickPool) {
        multiToggleBtn = makeButton(
            "Multi-select Pool",
            () => {
                multiMode = !multiMode;
                if (!multiMode) pickedPool.clear();
                refreshMultiButtons();
                renderGrid();
            },
            { small: true, title: "Select multiple entries to add to weighted pool" },
        );
        commitPoolBtn = makeButton(
            "Add 0 to Pool",
            () => {
                if (pickedPool.size === 0) return;
                opts.onPickPool?.([...pickedPool]);
                close();
            },
            { small: true, variant: "primary", disabled: true },
        );
        commitPoolBtn.style.display = "none";
        hdrActions.append(multiToggleBtn, commitPoolBtn);
    }

    hdrActions.appendChild(makeButton("×", () => close(), { small: true }));
    hdr.appendChild(hdrActions);
    modal.appendChild(hdr);

    // Off-atlas warning note
    const warnNote = el(
        "div",
        "ed-picker-warn-note",
        'Entries marked with "!" will not render in your current atlas.',
    );
    modal.appendChild(warnNote);

    let query = opts.initialQuery ?? "";
    let activeCat: SpriteCategory = opts.initialCategory ?? "all";

    const searchIn = makeTextInput(
        query,
        (v) => {
            query = v;
            opts.onQueryChange?.(v);
            renderGrid();
        },
        { placeholder: "Search by name...", live: true },
    );
    searchIn.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") close();
    });
    modal.appendChild(searchIn);

    if (opts.categories && opts.categories.length > 0) {
        const catRow = el("div", "ed-picker-cats");
        const btns = new Map<SpriteCategory, HTMLButtonElement>();
        for (const cat of opts.categories) {
            const btn = makeButton(
                cat.label,
                () => {
                    activeCat = cat.id;
                    for (const [cid, b] of btns.entries()) {
                        b.classList.toggle("active", cid === activeCat);
                    }
                    renderGrid();
                },
                { small: true },
            );
            btn.classList.toggle("active", cat.id === activeCat);
            btns.set(cat.id, btn);
            catRow.appendChild(btn);
        }
        modal.appendChild(catRow);
    }

    const countEl = el("div", "ed-picker-count", "");
    const grid = el("div", "ed-picker-grid");
    modal.append(countEl, grid);

    const renderGrid = () => {
        clear(grid);
        const q = query.trim().toLowerCase();
        const filtered = opts.items.filter((it) => {
            if (activeCat !== "all" && it.category && it.category !== activeCat) {
                return false;
            }
            if (!q) return true;
            return (
                it.id.toLowerCase().includes(q) ||
                it.label.toLowerCase().includes(q) ||
                it.sprite.toLowerCase().includes(q)
            );
        });
        const CAP = 180;
        const shown = filtered.slice(0, CAP);
        countEl.textContent =
            filtered.length > CAP
                ? `Showing ${CAP} of ${filtered.length} matches — type to narrow`
                : `${filtered.length} match(es)`;

        for (const item of shown) {
            const isPicked = multiMode && pickedPool.has(item.id);
            const missingAtlas = !!item.sprite && !isSpriteInCurrentAtlas(item.sprite);
            const card = el("button", `ed-picker-card${isPicked ? " picked" : ""}`);
            card.type = "button";
            card.title = `${item.label}${item.meta ? ` — ${item.meta}` : ""}${
                missingAtlas ? " (! not in current atlas)" : ""
            }`;
            card.append(
                createSpriteThumbEl(item.sprite, item.tint ?? 0xffffff, 48, {
                    showMissingAtlasBadge: true,
                }),
                el("div", "ed-picker-name", item.label),
            );
            if (item.meta) {
                card.appendChild(el("div", "ed-picker-meta", item.meta));
            }
            if (isPicked) {
                card.appendChild(el("span", "ed-picker-check", "✓"));
            }
            card.addEventListener("click", () => {
                if (multiMode) {
                    if (pickedPool.has(item.id)) pickedPool.delete(item.id);
                    else pickedPool.add(item.id);
                    refreshMultiButtons();
                    renderGrid();
                } else {
                    opts.onPick(item.id);
                    close();
                }
            });
            grid.appendChild(card);
        }
    };

    const close = () => {
        backdrop.remove();
    };

    backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) close();
    });

    renderGrid();
    backdrop.appendChild(modal);
    host.appendChild(backdrop);
    searchIn.focus();
    return close;
}
