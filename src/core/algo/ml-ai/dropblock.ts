/**
 * dropblock.ts - DropBlock Structured Regularization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DropBlock is dropout with structure. Instead of zeroing isolated units, it
 * zeroes whole contiguous blocks, which removes an entire feature region at
 * once. A convolutional layer can otherwise copy a dropped pixel from its
 * neighbor, so unstructured dropout barely regularizes it. Seeds are sampled
 * with a probability tuned so the expected kept fraction matches the requested
 * keep probability, each seed grows into a block clipped at the border, and the
 * surviving activations are rescaled to preserve their expectation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(h * w) to sample seeds and paint the mask
 *   Space: O(h * w) for the mask
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One cell per activation.
 *   - Dropped cells are red, kept cells green, untouched cells idle.
 *   - Meta records gamma, the seed centers, and the binary mask.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

interface DropBlockInput {
    grid?: Grid;
    keep?: number;
    blockSize?: number;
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

/**
 * Seed probability for a target kept fraction. The denominator counts the
 * block centers that fit inside the grid, so each seed's expected area is
 * accounted for exactly once.
 */
export function seedProbability(rows: number, cols: number, keep: number, block: number): number {
    const validRows = rows - block + 1;
    const validCols = cols - block + 1;
    if (validRows <= 0 || validCols <= 0) {
        return 0;
    }
    const value = ((1 - keep) * rows * cols) / (block * block * validRows * validCols);
    return Math.min(1, Math.max(0, value));
}

function makeCells(
    grid: Grid,
    mask: boolean[][],
    normalized: Grid | null,
    active: { row: number; col: number } | null,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    grid.forEach((row, r) => {
        row.forEach((value, c) => {
            const dropped = mask[r]?.[c] === true;
            const isActive = active !== null && r === active.row && c === active.col;
            let state: EntityState = "idle";
            if (isActive) {
                state = "active";
            } else if (dropped) {
                state = "error";
            } else if (normalized !== null) {
                state = "sorted";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: (normalized ? (normalized[r]?.[c] ?? value) : value).toFixed(3),
                value: normalized ? (normalized[r]?.[c] ?? value) : value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, dropped, active: isActive },
            });
        });
    });
    return entities;
}

function emptyMask(rows: number, cols: number): boolean[][] {
    return Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
}

function maskFromCenters(
    rows: number,
    cols: number,
    block: number,
    centers: Array<[number, number]>,
): boolean[][] {
    const mask = emptyMask(rows, cols);
    for (const [r, c] of centers) {
        for (let dr = 0; dr < block; dr += 1) {
            for (let dc = 0; dc < block; dc += 1) {
                const rr = r + dr;
                const cc = c + dc;
                if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && mask[rr]) {
                    mask[rr]![cc] = true;
                }
            }
        }
    }
    return mask;
}

/** The DropBlock generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DropBlockInput | null) ?? {};
    const grid: Grid = task.grid ?? [
        [1, 2, 3, 4, 5],
        [6, 7, 8, 9, 10],
        [11, 12, 13, 14, 15],
        [16, 17, 18, 19, 20],
        [21, 22, 23, 24, 25],
    ];
    const keep = typeof task.keep === "number" ? Math.min(1, Math.max(0, task.keep)) : 0.7;
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const requested = typeof task.blockSize === "number" ? Math.floor(task.blockSize) : 2;
    const block = Math.max(1, Math.min(requested, rows, cols));
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 5;
    const random = mulberry32(seed);

    const baseMeta = { rows, cols, keep, blockSize: block, seed };
    let step = 0;
    let mask = emptyMask(rows, cols);

    yield {
        stepNumber: step,
        entities: makeCells(grid, mask, null, null),
        edges: [],
        description: `Start with a ${rows} by ${cols} activation grid, keep probability ${keep}, and block size ${block}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta, gamma: 0, centers: [], mask: [] },
    };
    step += 1;

    const gamma = seedProbability(rows, cols, keep, block);
    yield {
        stepNumber: step,
        entities: makeCells(grid, mask, null, null),
        edges: [],
        description: `A seed probability of ${gamma.toFixed(4)} makes the expected kept fraction equal ${keep}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...baseMeta, gamma, centers: [], mask: [] },
    };
    step += 1;

    const centers: Array<[number, number]> = [];
    for (let r = 0; r <= rows - block; r += 1) {
        for (let c = 0; c <= cols - block; c += 1) {
            if (random() < gamma) {
                centers.push([r, c]);
            }
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(grid, mask, null, null),
        edges: [],
        description: `Sampled ${centers.length} seed${centers.length === 1 ? "" : "s"}${centers.length > 0 ? `: ${centers.map(([r, c]) => `(${r},${c})`).join(" ")}` : ""}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...baseMeta, gamma, centers, mask: [] },
    };
    step += 1;

    if (centers.length === 0) {
        yield {
            stepNumber: step,
            entities: makeCells(grid, mask, null, null),
            edges: [],
            description: "No seeds were drawn, so there is no block to expand.",
            codeLineNumber: 3,
            layout: "grid",
            meta: { ...baseMeta, gamma, centers, mask: [] },
        };
        step += 1;
    }
    for (const [r, c] of centers) {
        mask = maskFromCenters(rows, cols, block, [[r, c]]).map((row, rr) =>
            row.map((value, cc) => value || mask[rr]?.[cc] === true),
        );
        yield {
            stepNumber: step,
            entities: makeCells(grid, mask, null, { row: r, col: c }),
            edges: [],
            description: `Expand the seed at (${r},${c}) into a ${block} by ${block} block clipped to the grid.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                ...baseMeta,
                gamma,
                centers,
                mask: mask.map((row) => row.map((v) => (v ? 1 : 0))),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(grid, mask, null, null),
        edges: [],
        description: "Every covered cell is now set to zero.",
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...baseMeta, gamma, centers, mask: mask.map((row) => row.map((v) => (v ? 1 : 0))) },
    };
    step += 1;

    const normalized: Grid = grid.map((row, r) =>
        row.map((value, c) => (mask[r]?.[c] ? 0 : value / Math.max(keep, 1e-12))),
    );
    yield {
        stepNumber: step,
        entities: makeCells(grid, mask, normalized, null),
        edges: [],
        description: `Rescale the survivors by 1 / ${keep} = ${(1 / Math.max(keep, 1e-12)).toFixed(3)} so the mean activation is unchanged.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            ...baseMeta,
            gamma,
            centers,
            mask: mask.map((row) => row.map((v) => (v ? 1 : 0))),
            output: normalized,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(grid, mask, normalized, null),
        edges: [],
        description: "Done: contiguous regions are removed and the kept cells are rescaled.",
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            ...baseMeta,
            gamma,
            centers,
            mask: mask.map((row) => row.map((v) => (v ? 1 : 0))),
            output: normalized,
        },
    };
}

/** The DropBlock module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Dropout tells a network not to rely on any single unit. In a convolutional layer that is easy to defeat: neighboring pixels carry almost the same information, so a dropped cell is reconstructed from its neighbors. DropBlock removes a whole square at once, so the network must find evidence elsewhere in the image. The price is that large blocks remove more than the nominal fraction, which is why the seed probability is set from the block area.",
        invariants: [
            "Every dropped cell lies inside the block of some sampled seed.",
            "The mask is a union of clipped squares, so it is closed under expansion from its seeds.",
            "Kept activations are multiplied by 1 / keep, preserving their expectation.",
        ],
        correctness:
            "Each center in the valid region contributes a block of exactly block^2 cells, and the number of valid centers is (h - block + 1)(w - block + 1). Setting the seed probability to (1 - keep) * h * w divided by that product makes the expected dropped area equal (1 - keep) * h * w, up to overlaps and border clipping. Painting the union of blocks gives precisely the DropBlock mask, and rescaling by 1 / keep restores the expected activation.",
        complexityRationale:
            "Sampling visits each valid center once and painting visits at most block^2 cells per seed, both bounded by h * w. The mask and the output grid each hold h * w entries, so space is O(h * w).",
        uses: [
            "Regularizing convolutional and vision transformer backbones",
            "Improving detection and segmentation heads",
            "Any architecture where neighboring units are highly correlated",
        ],
        references: [
            "Ghiasi, Lin, and Le, DropBlock: A Regularization Method for Convolutional Networks, NeurIPS 2018",
            "Srivastava, Hinton, Krizhevsky, Sutskever, and Salakhutdinov, Dropout: A Simple Way to Prevent Neural Networks from Overfitting, JMLR 2014",
        ],
        workedExample:
            "A 5 by 5 grid with keep 0.7 and block 2 has 16 valid centers. Gamma is 0.3 * 25 / (4 * 16), about 0.117. A seed at (1,1) removes the 2 by 2 square covering rows 1-2 and columns 1-2, and surviving cells are divided by 0.7.",
    },
    id: "dropblock",
    name: "DropBlock Regularization",
    category: "ml-ai",
    complexity: { time: "O(h * w)", space: "O(h * w)" },
    defaultInput: {
        grid: [
            [1, 2, 3, 4, 5],
            [6, 7, 8, 9, 10],
            [11, 12, 13, 14, 15],
            [16, 17, 18, 19, 20],
            [21, 22, 23, 24, 25],
        ],
        keep: 0.7,
        blockSize: 2,
        seed: 5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given an activation grid, keep probability, and block size",
        "set the seed probability so the expected kept fraction equals keep",
        "sample seed positions with that probability",
        "expand every seed into a block of the given size, clipped to the grid",
        "set every cell covered by a block to zero",
        "rescale the kept cells by one over the keep probability",
        "done: return the regularized grid",
    ],
};

export default module;
