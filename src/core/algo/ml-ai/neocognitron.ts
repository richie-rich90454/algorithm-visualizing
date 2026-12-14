/**
 * neocognitron.ts - Neocognitron
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Neocognitron is Fukushima's hierarchical vision network. Alternating
 * S-layers (feature detectors that convolve a learned kernel) and C-layers
 * (pooling units that take a local maximum) build tolerance to small shifts.
 * Each stage sees a coarser plane than the one before, so the final pooled
 * features can be classified by a simple output layer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 * k^2) for an n by n plane and a k by k kernel
 *   Space: O(n^2) for the input, S, and C planes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0..n-1 hold the input plane.
 *   - The next block holds the S plane, then the C plane.
 *   - The last row holds the softmax output probabilities.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

interface Input {
    image?: Grid;
}

const KERNEL: Grid = [
    [1, 0, -1],
    [1, 0, -1],
    [1, 0, -1],
];

const FALLBACK: Grid = [
    [0, 0, 1, 0, 0],
    [0, 1, 0, 1, 0],
    [1, 1, 1, 1, 1],
    [0, 1, 0, 1, 0],
    [0, 1, 0, 1, 0],
];

interface CellSpec {
    id: string;
    label: string;
    value: number;
    state: EntityState;
    row: number;
    col: number;
}

/** Accept a square input plane of at least 4 by 4, otherwise reject it. */
function square(image: unknown): Grid | null {
    if (!Array.isArray(image) || image.length < 4) {
        return null;
    }
    const rows = image.map((row) =>
        Array.isArray(row) ? row.map((value) => Number(value) || 0) : [],
    );
    const n = rows.length;
    if (rows.some((row) => row.length !== n)) {
        return null;
    }
    return rows;
}

function makeCells(specs: CellSpec[]): VisualEntity[] {
    return specs.map((spec) => ({
        id: spec.id,
        type: "cell" as const,
        label: spec.label,
        value: spec.value,
        state: spec.state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: spec.row, col: spec.col },
    }));
}

function convolve(image: Grid, row: number, col: number): number {
    let sum = 0;
    for (let i = 0; i < 3; i += 1) {
        for (let j = 0; j < 3; j += 1) {
            sum += (image[row + i]?.[col + j] ?? 0) * (KERNEL[i]?.[j] ?? 0);
        }
    }
    return sum;
}

function softmax(values: number[]): number[] {
    const max = values.length > 0 ? Math.max(...values) : 0;
    const exps = values.map((value) => Math.exp(value - max));
    const total = exps.reduce((acc, value) => acc + value, 0) || 1;
    return exps.map((value) => value / total);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const image = square(task.image) ?? FALLBACK;
    const n = image.length;
    const sSize = n - 2;
    const cSize = sSize - 1;
    const sPlane: number[][] = [];
    const cPlane: number[][] = [];
    let probs: number[] | null = null;
    let active: { kind: "s" | "c"; row: number; col: number } | null = null;
    let step = 0;

    const specs = (): CellSpec[] => {
        const cells: CellSpec[] = [];
        for (let row = 0; row < n; row += 1) {
            for (let col = 0; col < n; col += 1) {
                cells.push({
                    id: `in-${row}-${col}`,
                    label: `${image[row]?.[col] ?? 0}`,
                    value: image[row]?.[col] ?? 0,
                    state: "idle",
                    row,
                    col,
                });
            }
        }
        for (let row = 0; row < sPlane.length; row += 1) {
            for (let col = 0; col < (sPlane[row]?.length ?? 0); col += 1) {
                const value = sPlane[row]?.[col] ?? 0;
                cells.push({
                    id: `s-${row}-${col}`,
                    label: value.toFixed(2),
                    value,
                    state:
                        active?.kind === "s" && active.row === row && active.col === col
                            ? "comparing"
                            : "visited",
                    row: n + row,
                    col,
                });
            }
        }
        for (let row = 0; row < cPlane.length; row += 1) {
            for (let col = 0; col < (cPlane[row]?.length ?? 0); col += 1) {
                const value = cPlane[row]?.[col] ?? 0;
                cells.push({
                    id: `c-${row}-${col}`,
                    label: value.toFixed(2),
                    value,
                    state:
                        active?.kind === "c" && active.row === row && active.col === col
                            ? "comparing"
                            : "highlight",
                    row: n + sSize + row,
                    col,
                });
            }
        }
        if (probs) {
            const winner = probs.indexOf(Math.max(...probs));
            probs.forEach((value, index) => {
                cells.push({
                    id: `out-${index}`,
                    label: `p${index}=${value.toFixed(2)}`,
                    value,
                    state: index === winner ? "sorted" : "idle",
                    row: n + sSize + cSize,
                    col: index,
                });
            });
        }
        return cells;
    };

    yield {
        stepNumber: step,
        entities: makeCells(specs()),
        edges: [],
        description: `Initialize a ${n} by ${n} input plane for the Neocognitron.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, kernel: KERNEL },
    };
    step += 1;

    for (let row = 0; row < sSize; row += 1) {
        sPlane[row] = [];
        for (let col = 0; col < sSize; col += 1) {
            const sum = convolve(image, row, col);
            sPlane[row]![col] = sum;
            active = { kind: "s", row, col };
            yield {
                stepNumber: step,
                entities: makeCells(specs()),
                edges: [],
                description: `Convolve the 3 by 3 kernel at S-cell (${row}, ${col}): response ${sum.toFixed(2)}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { row, col, convolution: sum },
            };
            step += 1;

            const rectified = Math.max(0, sum);
            sPlane[row]![col] = rectified;
            yield {
                stepNumber: step,
                entities: makeCells(specs()),
                edges: [],
                description: `Rectify the response: max(${sum.toFixed(2)}, 0) = ${rectified.toFixed(2)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { row, col, convolution: sum, rectified },
            };
            step += 1;
        }
    }

    for (let row = 0; row < cSize; row += 1) {
        cPlane[row] = [];
        for (let col = 0; col < cSize; col += 1) {
            let best = 0;
            for (let i = 0; i < 2; i += 1) {
                for (let j = 0; j < 2; j += 1) {
                    best = Math.max(best, sPlane[row + i]?.[col + j] ?? 0);
                }
            }
            cPlane[row]![col] = best;
            active = { kind: "c", row, col };
            yield {
                stepNumber: step,
                entities: makeCells(specs()),
                edges: [],
                description: `Pool the 2 by 2 window at C-cell (${row}, ${col}): maximum ${best.toFixed(2)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { row, col, pooled: best },
            };
            step += 1;
        }
    }

    const logits = cPlane.flat();
    yield {
        stepNumber: step,
        entities: makeCells(specs()),
        edges: [],
        description: `Flatten the ${logits.length} pooled features into the output logits.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { logits },
    };
    step += 1;

    probs = softmax(logits);
    yield {
        stepNumber: step,
        entities: makeCells(specs()),
        edges: [],
        description: `Apply softmax: class probabilities ${probs.map((p) => p.toFixed(3)).join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { logits, probabilities: probs },
    };
    step += 1;

    const winner = probs.indexOf(Math.max(...probs));
    yield {
        stepNumber: step,
        entities: makeCells(specs()),
        edges: [],
        description: `Done: predicted class ${winner} with confidence ${(probs[winner] ?? 0).toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { predicted: winner, confidence: probs[winner] ?? 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Neocognitron stacks pairs of layers. S-cells look for a small pattern anywhere in their input using a shared kernel, and C-cells keep only the strongest response in a neighborhood. Because the kernel is shared, a feature found slightly off-center still lands in the same C-cell, which gives the network its shift tolerance.",
        invariants: [
            "Every S-cell in a layer uses the same kernel, so the layer has one set of weights.",
            "A C-cell output is the maximum of its window and therefore at least as large as any member.",
            "Rectification keeps every S-cell response nonnegative.",
        ],
        correctness:
            "The S-plane is a discrete convolution followed by a rectifier, so each entry equals the kernel response at that position. The C-plane takes a local maximum, which is invariant to translations smaller than the pooling window. Stacking these stages composes two equivariant operations, and the final softmax normalizes the pooled scores into a probability distribution whose largest entry is the predicted class.",
        complexityRationale:
            "Each of the roughly n squared S-cells evaluates a constant 3 by 3 kernel, so the convolution costs O(n squared). The C-plane and the output layer are linear in the number of cells, and every plane is stored for the visualization, giving O(n squared) space.",
        uses: [
            "Teaching the ancestry of convolutional networks",
            "Shift-tolerant character recognition",
            "Illustrating shared weights and pooling in one model",
        ],
        references: [
            "Fukushima, Neocognitron: A Self-organizing Neural Network Model for a Mechanism of Pattern Recognition Unaffected by Shift in Position, Biological Cybernetics, 1980",
            "LeCun et al., Gradient-Based Learning Applied to Document Recognition, Proceedings of the IEEE, 1998",
        ],
        workedExample:
            "On the 5 by 5 cross input, the vertical-edge kernel responds strongly on the left and right arms of the cross. Pooling keeps the strongest response in each 2 by 2 window, and the softmax concentrates on the class whose pooled feature is largest.",
    },
    id: "neocognitron",
    name: "Neocognitron",
    category: "ml-ai",
    complexity: { time: "O(n^2 * k^2)", space: "O(n^2)" },
    defaultInput: { image: FALLBACK },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the n by n input plane",
        "for each S-cell: convolve the 3 by 3 kernel over the input",
        "rectify the response: keep max(sum, 0)",
        "for each C-cell: pool the maximum over a 2 by 2 window",
        "flatten the pooled features into the output logits",
        "softmax the logits into class probabilities",
        "done: report the predicted class",
    ],
};

export default module;
