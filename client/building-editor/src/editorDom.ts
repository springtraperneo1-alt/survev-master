/**
 * Lightweight typed DOM builder helpers for the docked building-editor UI.
 */

export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

export function clear(node: HTMLElement): void {
    while (node.firstChild) node.removeChild(node.firstChild);
}

const SECTION_COLLAPSE_STATE = new Map<string, boolean>();

export function makeSection(
    title: string,
    defaultCollapsed = false,
    stateKey?: string,
): { root: HTMLDivElement; body: HTMLDivElement; header: HTMLDivElement } {
    const key = stateKey ?? title;
    const collapsed = SECTION_COLLAPSE_STATE.has(key)
        ? SECTION_COLLAPSE_STATE.get(key)!
        : defaultCollapsed;
    const root = el("div", `ed-section${collapsed ? " collapsed" : ""}`);
    const header = el("div", "ed-section-hdr");
    const titleSpan = el("span", undefined, title);
    const arrow = el("span", undefined, collapsed ? "▸" : "▾");
    header.append(titleSpan, arrow);
    header.addEventListener("click", () => {
        const next = !root.classList.contains("collapsed");
        root.classList.toggle("collapsed", next);
        arrow.textContent = next ? "▸" : "▾";
        SECTION_COLLAPSE_STATE.set(key, next);
    });
    const body = el("div", "ed-section-body");
    root.append(header, body);
    return { root, body, header };
}

export function makeRow(labelText: string, control: HTMLElement): HTMLDivElement {
    const row = el("div", "ed-row");
    const lbl = el("label", undefined, labelText);
    lbl.title = labelText;
    const ctrl = el("div", "ed-ctrl");
    ctrl.appendChild(control);
    row.append(lbl, ctrl);
    return row;
}

export function makeButton(
    text: string,
    onClick: () => void,
    opts?: {
        variant?: "default" | "primary" | "danger";
        small?: boolean;
        full?: boolean;
        disabled?: boolean;
        title?: string;
    },
): HTMLButtonElement {
    const cls = ["ed-btn"];
    if (opts?.variant && opts.variant !== "default") cls.push(opts.variant);
    if (opts?.small) cls.push("sm");
    if (opts?.full) cls.push("full");
    const btn = el("button", cls.join(" "), text);
    btn.type = "button";
    if (opts?.disabled) btn.disabled = true;
    if (opts?.title) btn.title = opts.title;
    btn.addEventListener("click", onClick);
    return btn;
}

export function makeCheckbox(
    labelText: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
): HTMLLabelElement {
    const lbl = el("label", "ed-check");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.addEventListener("change", () => onChange(input.checked));
    const span = el("span", undefined, labelText);
    lbl.append(input, span);
    return lbl;
}

export function makeNumberInput(
    value: number,
    onChange: (v: number) => void,
    opts?: { min?: number; max?: number; step?: number; readonly?: boolean },
): HTMLInputElement {
    const input = el("input", "ed-input mono");
    input.type = "number";
    input.value = String(Number.isFinite(value) ? Number(value.toFixed(3)) : 0);
    if (opts?.min !== undefined) input.min = String(opts.min);
    if (opts?.max !== undefined) input.max = String(opts.max);
    if (opts?.step !== undefined) input.step = String(opts.step);
    if (opts?.readonly) input.readOnly = true;
    input.addEventListener("change", () => {
        const n = Number(input.value);
        if (Number.isFinite(n)) onChange(n);
    });
    return input;
}

export function makeTextInput(
    value: string,
    onChange: (v: string) => void,
    opts?: { placeholder?: string; readonly?: boolean; mono?: boolean; live?: boolean },
): HTMLInputElement {
    const input = el("input", `ed-input${opts?.mono ? " mono" : ""}`);
    input.type = "text";
    input.value = value;
    if (opts?.placeholder) input.placeholder = opts.placeholder;
    if (opts?.readonly) input.readOnly = true;
    input.addEventListener(opts?.live ? "input" : "change", () => {
        onChange(input.value);
    });
    return input;
}

export function makeSelect<T extends string | number>(
    options: Array<{ label: string; value: T }>,
    current: T,
    onChange: (value: T) => void,
): HTMLSelectElement {
    const sel = el("select", "ed-select");
    for (let i = 0; i < options.length; i++) {
        const opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = options[i].label;
        if (options[i].value === current) opt.selected = true;
        sel.appendChild(opt);
    }
    sel.addEventListener("change", () => {
        const idx = Number(sel.value);
        if (options[idx]) onChange(options[idx].value);
    });
    return sel;
}

export function rgbToHex(rgb: { r: number; g: number; b: number }): string {
    const hex = (n: number) =>
        Math.max(0, Math.min(255, Math.round(n)))
            .toString(16)
            .padStart(2, "0");
    return `#${hex(rgb.r)}${hex(rgb.g)}${hex(rgb.b)}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
    const clean = hex.replace(/^#/, "");
    const n = parseInt(clean, 16);
    if (Number.isNaN(n)) return { r: 255, g: 255, b: 255 };
    return {
        r: (n >> 16) & 0xff,
        g: (n >> 8) & 0xff,
        b: n & 0xff,
    };
}

export function intToRgb(color: number): { r: number; g: number; b: number } {
    return {
        r: (color >> 16) & 0xff,
        g: (color >> 8) & 0xff,
        b: color & 0xff,
    };
}

export function rgbToInt(rgb: { r: number; g: number; b: number }): number {
    return (
        ((Math.round(rgb.r) & 0xff) << 16) |
        ((Math.round(rgb.g) & 0xff) << 8) |
        (Math.round(rgb.b) & 0xff)
    );
}

export function parseFlexibleHex(
    raw: string,
): { r: number; g: number; b: number } | null {
    const clean = raw.trim().replace(/^(#|0x)/i, "");
    if (/^[0-9a-f]{3}$/i.test(clean)) {
        const expanded =
            clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
        const n = parseInt(expanded, 16);
        return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
    }
    if (/^[0-9a-f]{6}$/i.test(clean)) {
        const n = parseInt(clean, 16);
        return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
    }
    return null;
}

export function makeColorInput(
    rgb: { r: number; g: number; b: number },
    onChange: (rgb: { r: number; g: number; b: number }) => void,
): HTMLDivElement {
    const wrap = el("div", "ed-color-wrap");
    const swatch = el("input", "ed-input");
    swatch.type = "color";
    const initialHex = rgbToHex(rgb);
    swatch.value = initialHex;

    const hexInput = el("input", "ed-input mono ed-color-hex");
    hexInput.type = "text";
    hexInput.value = initialHex.slice(1);
    hexInput.placeholder = "rrggbb";
    hexInput.title = "Hex color (with or without leading #)";

    swatch.addEventListener("input", () => {
        const parsed = hexToRgb(swatch.value);
        hexInput.value = swatch.value.replace(/^#/, "");
        onChange(parsed);
    });

    const applyHexText = () => {
        const parsed = parseFlexibleHex(hexInput.value);
        if (!parsed) return;
        const normalized = rgbToHex(parsed);
        swatch.value = normalized;
        onChange(parsed);
    };

    hexInput.addEventListener("input", applyHexText);
    hexInput.addEventListener("change", () => {
        const parsed = parseFlexibleHex(hexInput.value);
        if (parsed) {
            const normalized = rgbToHex(parsed);
            swatch.value = normalized;
            hexInput.value = normalized.slice(1);
            onChange(parsed);
        } else {
            hexInput.value = swatch.value.replace(/^#/, "");
        }
    });
    hexInput.addEventListener("keydown", (e) => e.stopPropagation());
    hexInput.addEventListener("keyup", (e) => e.stopPropagation());

    wrap.append(swatch, hexInput);
    return wrap;
}
