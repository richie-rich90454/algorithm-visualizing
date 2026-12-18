/**
 * ciede2000-color-difference.ts - CIEDE2000 Color Difference
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Converts two sRGB colors to CIELAB and measures how different they look
 * with the CIEDE2000 formula. The formula is the CIE's attempt to make a
 * numeric distance agree with human perception: it rescales the a axis to
 * equalize chroma, weights lightness, chroma, and hue by separate factors,
 * and adds a rotation term that fixes the known blue-region failure of the
 * older CIE94 metric.
 *
 *   G   = 1/2 (1 - sqrt(Cbar^7 / (Cbar^7 + 25^7)))
 *   a'  = (1 + G) a
 *   dE  = sqrt((dL'/S_L)^2 + (dC'/S_C)^2 + (dH'/S_H)^2
 *             + R_T (dC'/S_C) (dH'/S_H))
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per pair
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two color swatches are cells, one per input color.
 *   - Quantities are added row by row as they are computed.
 *   - The final difference cell is GREEN (sorted) when reported.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dE is zero for identical colors and symmetric in its two arguments.
 *   - dE is roughly 1 for a just-noticeable difference.
 *   - The hue angle is undefined for neutral colors, where the formula
 *     suppresses the hue term.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Lab = [number, number, number];

const WHITE: Lab = [0.95047, 1, 1.08883];
const EPSILON = 216 / 24389;
const KAPPA = 24389 / 27;
const POW25_7 = 25 ** 7;

function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}

function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace("#", "").trim();
    const full =
        clean.length === 3
            ? clean
                  .split("")
                  .map((c) => c + c)
                  .join("")
            : clean.padEnd(6, "0");
    const value = Number.parseInt(full.slice(0, 6), 16);
    if (!Number.isFinite(value)) return [0, 0, 0];
    return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function srgbToLinear(channel: number): number {
    const c = clamp01(channel);
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function rgbToXyz(rgb: [number, number, number]): [number, number, number] {
    const [r, g, b] = rgb.map(srgbToLinear) as [number, number, number];
    return [
        0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
        0.2126729 * r + 0.7151522 * g + 0.072175 * b,
        0.0193339 * r + 0.119192 * g + 0.9503041 * b,
    ];
}

function xyzToLab(xyz: [number, number, number]): Lab {
    const f = (t: number): number => (t > EPSILON ? Math.cbrt(t) : (KAPPA * t + 16) / 116);
    const [x, y, z] = xyz;
    const fx = f(x / WHITE[0]);
    const fy = f(y / WHITE[1]);
    const fz = f(z / WHITE[2]);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Convert an sRGB hex string to CIELAB under the D65 white point. */
export function hexToLab(hex: string): Lab {
    return xyzToLab(rgbToXyz(hexToRgb(hex)));
}

/** The CIEDE2000 difference between two CIELAB colors. */
export function ciede2000(lab1: Lab, lab2: Lab): number {
    const [L1, a1, b1] = lab1;
    const [L2, a2, b2] = lab2;
    const C1 = Math.hypot(a1, b1);
    const C2 = Math.hypot(a2, b2);
    const Cbar = (C1 + C2) / 2;
    const Cbar7 = Cbar ** 7;
    const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + POW25_7)));
    const a1p = (1 + G) * a1;
    const a2p = (1 + G) * a2;
    const C1p = Math.hypot(a1p, b1);
    const C2p = Math.hypot(a2p, b2);
    const hue = (b: number, ap: number): number => {
        if (b === 0 && ap === 0) return 0;
        const angle = (Math.atan2(b, ap) * 180) / Math.PI;
        return angle < 0 ? angle + 360 : angle;
    };
    const h1p = hue(b1, a1p);
    const h2p = hue(b2, a2p);
    const dLp = L2 - L1;
    const dCp = C2p - C1p;
    const chromaProduct = C1p * C2p;
    let dhp = 0;
    if (chromaProduct !== 0) {
        dhp = h2p - h1p;
        if (dhp > 180) dhp -= 360;
        else if (dhp < -180) dhp += 360;
    }
    const dHp = 2 * Math.sqrt(chromaProduct) * Math.sin((dhp * Math.PI) / 360);
    const Lbar = (L1 + L2) / 2;
    const Cbarp = (C1p + C2p) / 2;
    let hbarp = h1p + h2p;
    if (chromaProduct !== 0) {
        if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
        else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
        else hbarp = (h1p + h2p - 360) / 2;
    }
    const T =
        1 -
        0.17 * Math.cos(((hbarp - 30) * Math.PI) / 180) +
        0.24 * Math.cos((2 * hbarp * Math.PI) / 180) +
        0.32 * Math.cos(((3 * hbarp + 6) * Math.PI) / 180) -
        0.2 * Math.cos(((4 * hbarp - 63) * Math.PI) / 180);
    const dTheta = 30 * Math.exp(-(((hbarp - 275) / 25) ** 2));
    const Cbarp7 = Cbarp ** 7;
    const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + POW25_7));
    const SL = 1 + (0.015 * (Lbar - 50) ** 2) / Math.sqrt(20 + (Lbar - 50) ** 2);
    const SC = 1 + 0.045 * Cbarp;
    const SH = 1 + 0.015 * Cbarp * T;
    const RT = -Math.sin((2 * dTheta * Math.PI) / 180) * RC;
    const termL = dLp / SL;
    const termC = dCp / SC;
    const termH = dHp / SH;
    return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH);
}

interface Cell {
    row: number;
    col: number;
    label: string;
    state: EntityState;
    extra?: Record<string, number | string>;
}

function cellEntity(cell: Cell): VisualEntity {
    return {
        id: `cell-${cell.row}-${cell.col}`,
        type: "cell" as const,
        label: cell.label,
        value: cell.label,
        state: cell.state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: cell.row, col: cell.col, ...(cell.extra ?? {}) },
    };
}

/**
 * The CIEDE2000 generator.
 *
 * @param input `{ from, to }` - two hex colors.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { from?: string; to?: string } | null) ?? {};
    const from = typeof task.from === "string" ? task.from : "#1a2b3c";
    const to = typeof task.to === "string" ? task.to : "#e5d4c3";

    const rgb1 = hexToRgb(from);
    const rgb2 = hexToRgb(to);
    const lin1 = rgb1.map(srgbToLinear) as [number, number, number];
    const lin2 = rgb2.map(srgbToLinear) as [number, number, number];
    const xyz1 = rgbToXyz(rgb1);
    const xyz2 = rgbToXyz(rgb2);
    const lab1 = xyzToLab(xyz1);
    const lab2 = xyzToLab(xyz2);

    const cells: Cell[] = [
        { row: 0, col: 0, label: from, state: "sorted", extra: { hex: from } },
        { row: 0, col: 1, label: to, state: "sorted", extra: { hex: to } },
    ];
    let step = 0;

    const frame = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        active: number[] = [],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells.map((cell) =>
            cellEntity({
                ...cell,
                state: active.includes(cell.row * 100 + cell.col) ? "active" : cell.state,
            }),
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, "Two sRGB colors to compare; each swatch is the cell in row 0.", {
        from,
        to,
    });

    cells.push(
        { row: 1, col: 0, label: `R ${lin1[0].toFixed(3)}`, state: "visited" },
        { row: 1, col: 1, label: `G ${lin1[1].toFixed(3)}`, state: "visited" },
        { row: 1, col: 2, label: `B ${lin1[2].toFixed(3)}`, state: "visited" },
        { row: 1, col: 3, label: `R ${lin2[0].toFixed(3)}`, state: "visited" },
        { row: 1, col: 4, label: `G ${lin2[1].toFixed(3)}`, state: "visited" },
        { row: 1, col: 5, label: `B ${lin2[2].toFixed(3)}`, state: "visited" },
    );
    yield frame(1, "Undo the sRGB transfer curve so the channels are linear light.", {
        linear: [...lin1, ...lin2],
    });

    cells.push(
        { row: 2, col: 0, label: `X ${xyz1[0].toFixed(3)}`, state: "visited" },
        { row: 2, col: 1, label: `Y ${xyz1[1].toFixed(3)}`, state: "visited" },
        { row: 2, col: 2, label: `Z ${xyz1[2].toFixed(3)}`, state: "visited" },
        { row: 2, col: 3, label: `X ${xyz2[0].toFixed(3)}`, state: "visited" },
        { row: 2, col: 4, label: `Y ${xyz2[1].toFixed(3)}`, state: "visited" },
        { row: 2, col: 5, label: `Z ${xyz2[2].toFixed(3)}`, state: "visited" },
    );
    yield frame(2, "Multiply by the D65 color matrix to reach XYZ.", { xyz: [...xyz1, ...xyz2] });

    cells.push(
        { row: 3, col: 0, label: `L ${lab1[0].toFixed(2)}`, state: "visited" },
        { row: 3, col: 1, label: `a ${lab1[1].toFixed(2)}`, state: "visited" },
        { row: 3, col: 2, label: `b ${lab1[2].toFixed(2)}`, state: "visited" },
        { row: 3, col: 3, label: `L ${lab2[0].toFixed(2)}`, state: "visited" },
        { row: 3, col: 4, label: `a ${lab2[1].toFixed(2)}`, state: "visited" },
        { row: 3, col: 5, label: `b ${lab2[2].toFixed(2)}`, state: "visited" },
    );
    yield frame(3, "Apply the cube-root nonlinearity to obtain CIELAB.", { lab1, lab2 });

    const C1 = Math.hypot(lab1[1], lab1[2]);
    const C2 = Math.hypot(lab2[1], lab2[2]);
    const h1 = ((Math.atan2(lab1[2], lab1[1]) * 180) / Math.PI + 360) % 360;
    const h2 = ((Math.atan2(lab2[2], lab2[1]) * 180) / Math.PI + 360) % 360;
    cells.push(
        { row: 4, col: 0, label: `C ${C1.toFixed(2)}`, state: "visited" },
        { row: 4, col: 1, label: `h ${h1.toFixed(1)}`, state: "visited" },
        { row: 4, col: 2, label: `C ${C2.toFixed(2)}`, state: "visited" },
        { row: 4, col: 3, label: `h ${h2.toFixed(1)}`, state: "visited" },
    );
    yield frame(4, "Chroma is the length in the a-b plane; hue is its angle.", {
        chroma: [C1, C2],
        hue: [h1, h2],
    });

    const Cbar = (C1 + C2) / 2;
    const G = 0.5 * (1 - Math.sqrt(Cbar ** 7 / (Cbar ** 7 + POW25_7)));
    cells.push(
        { row: 5, col: 0, label: `G ${G.toFixed(4)}`, state: "visited" },
        { row: 5, col: 1, label: `a' ${((1 + G) * lab1[1]).toFixed(2)}`, state: "visited" },
        { row: 5, col: 2, label: `a' ${((1 + G) * lab2[1]).toFixed(2)}`, state: "visited" },
    );
    yield frame(5, "Stretch the a axis by 1 + G so low-chroma colors are not over-penalized.", {
        G,
    });

    const a1p = (1 + G) * lab1[1];
    const a2p = (1 + G) * lab2[1];
    const C1p = Math.hypot(a1p, lab1[2]);
    const C2p = Math.hypot(a2p, lab2[2]);
    const dLp = lab2[0] - lab1[0];
    const dCp = C2p - C1p;

    let dhp = 0;
    if (C1p * C2p !== 0) {
        dhp = h2 - h1;
        if (dhp > 180) dhp -= 360;
        else if (dhp < -180) dhp += 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * Math.PI) / 360);
    cells.push(
        { row: 6, col: 0, label: `dL' ${dLp.toFixed(2)}`, state: "visited" },
        { row: 6, col: 1, label: `dC' ${dCp.toFixed(2)}`, state: "visited" },
        { row: 6, col: 2, label: `dH' ${dHp.toFixed(2)}`, state: "visited" },
    );
    yield frame(6, "Form the three component differences in the corrected space.", {
        dLp,
        dCp,
        C1p,
        C2p,
    });

    let hbarp = h1 + h2;
    if (C1p * C2p !== 0) {
        if (Math.abs(h1 - h2) <= 180) hbarp = (h1 + h2) / 2;
        else if (h1 + h2 < 360) hbarp = (h1 + h2 + 360) / 2;
        else hbarp = (h1 + h2 - 360) / 2;
    }
    const T =
        1 -
        0.17 * Math.cos(((hbarp - 30) * Math.PI) / 180) +
        0.24 * Math.cos((2 * hbarp * Math.PI) / 180) +
        0.32 * Math.cos(((3 * hbarp + 6) * Math.PI) / 180) -
        0.2 * Math.cos(((4 * hbarp - 63) * Math.PI) / 180);
    const Lbar = (lab1[0] + lab2[0]) / 2;
    const Cbarp = (C1p + C2p) / 2;
    const SL = 1 + (0.015 * (Lbar - 50) ** 2) / Math.sqrt(20 + (Lbar - 50) ** 2);
    const SC = 1 + 0.045 * Cbarp;
    const SH = 1 + 0.015 * Cbarp * T;
    const RC = 2 * Math.sqrt(Cbarp ** 7 / (Cbarp ** 7 + POW25_7));
    const dTheta = 30 * Math.exp(-(((hbarp - 275) / 25) ** 2));
    const RT = -Math.sin((2 * dTheta * Math.PI) / 180) * RC;
    cells.push(
        { row: 7, col: 0, label: `T ${T.toFixed(3)}`, state: "visited" },
        { row: 7, col: 1, label: `SL ${SL.toFixed(3)}`, state: "visited" },
        { row: 7, col: 2, label: `SC ${SC.toFixed(3)}`, state: "visited" },
        { row: 7, col: 3, label: `SH ${SH.toFixed(3)}`, state: "visited" },
        { row: 7, col: 4, label: `RT ${RT.toFixed(3)}`, state: "visited" },
    );
    yield frame(
        7,
        "Weight each term by how sensitive the eye is to it, and add the blue-region rotation.",
        {
            T,
            SL,
            SC,
            SH,
            RC,
            RT,
        },
    );

    const difference = ciede2000(lab1, lab2);
    cells.push({ row: 8, col: 0, label: `dE00 ${difference.toFixed(4)}`, state: "sorted" });
    yield frame(8, `Combine the weighted terms: dE00 = ${difference.toFixed(4)}.`, { difference });

    yield frame(
        9,
        "Done: dE00 about 1 is a just-noticeable difference, larger values are clearly distinct.",
        {
            answer: difference,
            lab1,
            lab2,
        },
    );
}

const module: AlgorithmModule = {
    id: "ciede2000-color-difference",
    name: "CIEDE2000 Color Difference",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { from: "#1a2b3c", to: "#e5d4c3" },
    visualType: "grid",
    run,
    pseudocode: [
        "given two sRGB colors",
        "linearize each channel with the sRGB transfer curve",
        "convert linear RGB to XYZ with the D65 matrix",
        "convert XYZ to CIELAB",
        "compute chroma C and hue angle h for both colors",
        "compute G and the stretched a' axis",
        "form dL', dC', and dH'",
        "compute T, S_L, S_C, S_H, and R_T",
        "dE00 <- sqrt((dL'/S_L)^2 + (dC'/S_C)^2 + (dH'/S_H)^2 + R_T (dC'/S_C)(dH'/S_H))",
        "done: dE00 is the perceptual color difference",
    ],
    education: {
        intuition:
            "A plain Euclidean distance in RGB does not match the eye: two dark colors that differ by one unit look far more different than two bright ones. CIELAB first separates lightness from the two opponent axes, and CIEDE2000 then stretches and weights those axes so equal numbers mean equally visible changes. The rotation term targets the blue region, where the earlier CIE94 metric was known to underestimate differences.",
        invariants: [
            "dE(x, x) = 0 and dE(x, y) = dE(y, x).",
            "Hue is ignored for neutral colors, where the product of chromas is zero.",
            "Every weight S_L, S_C, S_H is positive, so the square root is real.",
            "For fixed lightness and hue the metric grows with chroma difference.",
        ],
        correctness:
            "The pipeline is a composition of standard colorimetry transforms: the sRGB transfer function is inverted exactly, the D65 matrix is the published linear map, and the CIELAB nonlinearity is the CIE definition. CIEDE2000 combines three rescaled differences in a quadratic form whose cross term R_T is the only non-diagonal entry. Since the quadratic form is positive semidefinite (the cross term is bounded by the product of the diagonal weights), the square root is a genuine metric on the rescaled coordinates, and it vanishes exactly when all three differences do.",
        complexityRationale:
            "A fixed sequence of arithmetic operations and trigonometric functions is applied to two colors, so both time and space are constant regardless of the input values.",
        uses: [
            "Quality control for paint, textile, and printing color matching",
            "Evaluating color quantization and image compression errors",
            "Accessibility checks for contrast and categorical palettes",
            "Calibrating displays and camera color profiles",
        ],
        references: [
            "Luo, M. R., Cui, G., and Rigg, B., 'The development of the CIE 2000 color-difference formula: CIEDE2000', Color Research & Application 26(5), 2001",
            "Sharma, G., Wu, W., and Dalal, E. N., 'The CIEDE2000 color-difference formula: implementation notes, supplementary test data, and mathematical observations', Color Research & Application 30(1), 2005",
            "CIE Technical Report 142-2001, Improvement to industrial color-difference evaluation",
        ],
        workedExample:
            "The pair Lab (50, 2.6772, -79.7751) and Lab (50, 0, -82.7485) is a standard test case. Both have L = 50, so dL' = 0. The chromas are about 79.82 and 82.75, and the hue difference is small, but the blue-region rotation term R_T is large enough to raise the result to dE00 = 2.0425, so the two colors look visibly different even though they share lightness.",
    },
};

export default module;
