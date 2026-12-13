/**
 * cutmix.ts - CutMix Data Augmentation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CutMix blends two training images by cutting a rectangular patch out of one
 * and pasting it into the other. Every cell of the result still looks like a
 * real region from one of the two images, unlike a pixel-wise convex mix. The
 * label is mixed in proportion to the area that survived: a large patch pulls
 * the label toward the pasted image.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(h * w) to build the combined grid
 *   Space: O(h * w) for the combined grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per grid position, colored by whether it came from image A or B.
 *   - The patch corner and size are chosen with a seeded generator so replay is
 *     deterministic.
 *   - Meta records the sampled ratio, the actual patch fraction, and the label.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

interface Patch {
    top: number;
    left: number;
    height: number;
    width: number;
}

interface CutMixInput {
    gridA?: Grid;
    gridB?: Grid;
    labelA?: number;
    labelB?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Copy image A, then overwrite the patch rectangle with image B's values. */
export function composePatch(a: Grid, b: Grid, patch: Patch): Grid {
    return a.map((row, r) =>
        row.map((value, c) => {
            const inPatch =
                r >= patch.top &&
                r < patch.top + patch.height &&
                c >= patch.left &&
                c < patch.left + patch.width;
            return inPatch ? (b[r]?.[c] ?? value) : value;
        }),
    );
}

function makeCells(grid: Grid, patch: Patch | null): VisualEntity[] {
    const entities: VisualEntity[] = [];
    grid.forEach((row, r) => {
        row.forEach((value, c) => {
            const fromB =
                patch !== null &&
                r >= patch.top &&
                r < patch.top + patch.height &&
                c >= patch.left &&
                c < patch.left + patch.width;
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: value.toFixed(2),
                value,
                state: (fromB ? "swapped" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, fromB },
            });
        });
    });
    return entities;
}

/** The CutMix generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CutMixInput | null) ?? {};
    const gridA: Grid = task.gridA ?? [
        [1, 1, 1, 1],
        [2, 2, 2, 2],
        [3, 3, 3, 3],
        [4, 4, 4, 4],
    ];
    const gridB: Grid = task.gridB ?? [
        [5, 5, 5, 5],
        [6, 6, 6, 6],
        [7, 7, 7, 7],
        [8, 8, 8, 8],
    ];
    const labelA = typeof task.labelA === "number" ? task.labelA : 0;
    const labelB = typeof task.labelB === "number" ? task.labelB : 1;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;
    const random = mulberry32(seed);
    const rows = gridA.length;
    const cols = gridA[0]?.length ?? 0;
    const total = Math.max(1, rows * cols);

    const baseMeta = { rows, cols, seed, labelA, labelB };
    let patch: Patch | null = null;
    let merged = gridA.map((row) => [...row]);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(merged, patch),
        edges: [],
        description: `Start with image A (label ${labelA}) and image B (label ${labelB}) on a ${rows} by ${cols} grid.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta, ratio: 1, patchFraction: 0, mixedLabel: labelA },
    };
    step += 1;

    const ratio = 0.3 + 0.4 * random();
    yield {
        stepNumber: step,
        entities: makeCells(merged, patch),
        edges: [],
        description: `Sample the mixing ratio ${ratio.toFixed(3)}; the patch will cover the rest.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...baseMeta, ratio, patchFraction: 0, mixedLabel: labelA },
    };
    step += 1;

    const patchHeight = Math.max(1, Math.min(rows, Math.round(rows * Math.sqrt(1 - ratio))));
    const patchWidth = Math.max(1, Math.min(cols, Math.round(cols * Math.sqrt(1 - ratio))));
    yield {
        stepNumber: step,
        entities: makeCells(merged, patch),
        edges: [],
        description: `A ratio of ${ratio.toFixed(3)} gives a ${patchHeight} by ${patchWidth} patch.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...baseMeta, ratio, patchFraction: 0, mixedLabel: labelA },
    };
    step += 1;

    const top = Math.floor(random() * (rows - patchHeight + 1));
    const left = Math.floor(random() * (cols - patchWidth + 1));
    patch = { top, left, height: patchHeight, width: patchWidth };
    yield {
        stepNumber: step,
        entities: makeCells(merged, patch),
        edges: [],
        description: `Place the patch's top-left corner at row ${top}, column ${left}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: {
            ...baseMeta,
            ratio,
            patchHeight,
            patchWidth,
            top,
            left,
            patchFraction: 0,
            mixedLabel: labelA,
        },
    };
    step += 1;

    merged = composePatch(gridA, gridB, patch);
    yield {
        stepNumber: step,
        entities: makeCells(merged, patch),
        edges: [],
        description: `Copy B's ${patchHeight * patchWidth} cells into A at that corner.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            ...baseMeta,
            ratio,
            patchHeight,
            patchWidth,
            top,
            left,
            patchFraction: (patchHeight * patchWidth) / total,
            mixedLabel: labelA,
        },
    };
    step += 1;

    const patchFraction = (patchHeight * patchWidth) / total;
    const keptFraction = 1 - patchFraction;
    const mixedLabel = keptFraction * labelA + patchFraction * labelB;
    yield {
        stepNumber: step,
        entities: makeCells(merged, patch),
        edges: [],
        description: `The patch covers ${(patchFraction * 100).toFixed(1)} percent, so the soft label becomes ${mixedLabel.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...baseMeta, ratio, patchHeight, patchWidth, top, left, patchFraction, mixedLabel },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(merged, patch),
        edges: [],
        description: `Done: the combined image keeps ${(keptFraction * 100).toFixed(1)} percent of A with label ${mixedLabel.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...baseMeta, ratio, patchHeight, patchWidth, top, left, patchFraction, mixedLabel },
    };
}

/** The CutMix module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A network trained only on clean crops may lock onto one object part and ignore the rest. CutMix forces it to recognize an object from whatever fragment happens to survive: paste a patch from a second image, and the target becomes a blend weighted by how much of each image remains. Because the pasted region is a contiguous block, the model cannot cheat by spotting the soft edges of an alpha blend.",
        invariants: [
            "Every output cell equals the corresponding cell of exactly one input image.",
            "The patch occupies one axis-aligned rectangle clipped to the grid.",
            "The two label weights are the kept fraction and the patch fraction, which sum to one.",
        ],
        correctness:
            "The pixel assignment is a disjoint union: the rectangle takes B and its complement takes A, so no cell is written twice. The label is the expected target under the same area measure, patchFraction * yB + (1 - patchFraction) * yA, which is the convex combination CutMix prescribes. Rounding the patch dimensions changes the realized fraction, so the code recomputes the weights from the actual area rather than trusting the sampled ratio.",
        complexityRationale:
            "Composing the grids and emitting one cell per position each touch h * w entries once, and the seeded generator consumes a constant number of draws, so time is O(h * w). The merged grid and the frame entities both hold h * w cells, giving O(h * w) space.",
        uses: [
            "Image classification training pipelines",
            "Object detection and segmentation augmentation",
            "Regularizing models that overfit to background context",
        ],
        references: [
            "Yun, Oh, Heo, Han, and Kim, CutMix: Regularization Strategy to Train Strong Classifiers with Localizable Features, ICCV 2019",
            "DeVries and Taylor, Improved Regularization of Convolutional Neural Networks with Cutout, 2017",
        ],
        workedExample:
            "On a 4 by 4 grid with ratio 0.5, the patch is 3 by 3 after rounding. It covers 9 of 16 cells, so the label is 7/16 of A plus 9/16 of B. Moving the corner does not change that weight, only which cells come from which image.",
    },
    id: "cutmix",
    name: "CutMix Augmentation",
    category: "ml-ai",
    complexity: { time: "O(h * w)", space: "O(h * w)" },
    defaultInput: {
        gridA: [
            [1, 1, 1, 1],
            [2, 2, 2, 2],
            [3, 3, 3, 3],
            [4, 4, 4, 4],
        ],
        gridB: [
            [5, 5, 5, 5],
            [6, 6, 6, 6],
            [7, 7, 7, 7],
            [8, 8, 8, 8],
        ],
        labelA: 0,
        labelB: 1,
        seed: 11,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read image A with label yA and image B with label yB",
        "sample the mixing ratio lambda from the uniform range",
        "size the patch so its area is one minus lambda of the image",
        "choose a random top-left corner inside the grid",
        "copy B's patch into A at that corner",
        "set the label to kept * yA + patch * yB using the real area",
        "done: return the combined image and its soft label",
    ],
};

export default module;
