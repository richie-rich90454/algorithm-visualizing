/**
 * highway-network.ts - Highway Networks
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A highway layer mixes its input with a transformed candidate through a
 * learned gate. Given the input x, the transform gate is T = sigmoid(W_T x +
 * b_T), the candidate is H = tanh(W_H x + b_H), and the output is
 * y = T * H + (1 - T) * x. The carry path (1 - T) * x lets gradients and
 * information flow unchanged across many layers, which is what made very deep
 * networks trainable before residual connections became standard. This module
 * runs a two-layer highway network on a three-dimensional vector and shows the
 * gate, the candidate, and the blended output for each layer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L * u^2) for L layers and u units
 *   Space: O(u) for the vector and the gate values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A four-row grid holds the input, the transform gate, the candidate, and
 *     the output, one column per unit.
 *   - The row being computed is yellow (comparing); finished rows are green.
 *   - Uncomputed cells show a question mark.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface HighwayLayer {
    wt: number[][];
    bt: number[];
    wh: number[][];
    bh: number[];
}

interface HighwayInput {
    input?: number[];
    layers?: HighwayLayer[];
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function affine(weights: number[][], bias: number[], x: number[]): number[] {
    return weights.map((row, i) => row.reduce((sum, w, j) => sum + w * (x[j] ?? 0), bias[i] ?? 0));
}

interface Rows {
    input: number[];
    gate: number[];
    candidate: number[];
    output: number[];
    revealed: number;
}

function makeCells(rows: Rows): VisualEntity[] {
    const definitions: Array<[number, number[], string]> = [
        [0, rows.input, "input"],
        [1, rows.gate, "gate"],
        [2, rows.candidate, "candidate"],
        [3, rows.output, "output"],
    ];
    const cells: VisualEntity[] = [];
    for (const [row, values, kind] of definitions) {
        values.forEach((value, col) => {
            const shown = row <= rows.revealed;
            const state: EntityState = !shown
                ? "idle"
                : row === rows.revealed
                  ? "comparing"
                  : "sorted";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: shown ? value.toFixed(3) : "?",
                value,
                state,
                x: col * 80,
                y: row * 60,
                width: 70,
                height: 50,
                metadata: { row, col, kind },
            });
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HighwayInput | null) ?? {};
    const start = task.input ?? [0.5, -0.2, 0.8];
    const layers: HighwayLayer[] = task.layers ?? [
        {
            wt: [
                [0.6, -0.3, 0.2],
                [0.1, 0.7, -0.4],
                [-0.2, 0.5, 0.9],
            ],
            bt: [0.1, -0.2, 0.0],
            wh: [
                [0.4, 0.2, -0.5],
                [-0.3, 0.8, 0.1],
                [0.6, -0.1, 0.7],
            ],
            bh: [0.0, 0.3, -0.1],
        },
        {
            wt: [
                [-0.5, 0.2, 0.3],
                [0.4, -0.6, 0.1],
                [0.2, 0.3, -0.7],
            ],
            bt: [0.0, 0.1, -0.2],
            wh: [
                [0.3, -0.4, 0.5],
                [0.2, 0.6, -0.3],
                [-0.5, 0.1, 0.4],
            ],
            bh: [0.2, -0.1, 0.0],
        },
    ];
    const units = start.length;
    let current = [...start];
    let step = 0;

    const snap = (
        description: string,
        line: number,
        rows: Rows,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(rows),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            units,
            rows: 4,
            cols: units,
            input: [...rows.input],
            gate: [...rows.gate],
            candidate: [...rows.candidate],
            output: [...rows.output],
            revealed: rows.revealed,
            ...extra,
        },
    });

    const empty = new Array<number>(units).fill(0);
    yield snap(`Read a ${units}-dimensional input vector.`, 0, {
        input: current,
        gate: empty,
        candidate: empty,
        output: empty,
        revealed: 0,
    });
    step += 1;

    for (let layer = 0; layer < layers.length; layer += 1) {
        const spec = layers[layer] ?? { wt: [], bt: [], wh: [], bh: [] };
        const source = [...current];
        const rows: Rows = {
            input: source,
            gate: empty,
            candidate: empty,
            output: empty,
            revealed: 0,
        };
        yield snap(`Layer ${layer + 1}: take the current vector as input.`, 1, { ...rows }, { layer: layer + 1 });
        step += 1;

        const gate = affine(spec.wt, spec.bt, source).map(sigmoid);
        rows.gate = gate;
        rows.revealed = 1;
        yield snap(
            `Transform gate T = sigmoid(W_T x + b_T) = ${gate.map((v) => v.toFixed(3)).join(", ")}.`,
            2,
            { ...rows },
            { layer: layer + 1 },
        );
        step += 1;

        const candidate = affine(spec.wh, spec.bh, source).map((v) => Math.tanh(v));
        rows.candidate = candidate;
        rows.revealed = 2;
        yield snap(
            `Candidate H = tanh(W_H x + b_H) = ${candidate.map((v) => v.toFixed(3)).join(", ")}.`,
            3,
            { ...rows },
            { layer: layer + 1 },
        );
        step += 1;

        const output = gate.map((t, i) => t * (candidate[i] ?? 0) + (1 - t) * (source[i] ?? 0));
        rows.output = output;
        rows.revealed = 3;
        yield snap(
            `Blend y = T * H + (1 - T) * x = ${output.map((v) => v.toFixed(3)).join(", ")}.`,
            4,
            { ...rows },
            { layer: layer + 1, meanGate: gate.reduce((a, b) => a + b, 0) / Math.max(1, gate.length) },
        );
        step += 1;

        current = [...output];
        rows.input = current;
        rows.revealed = 0;
        yield snap(`Pass y to layer ${layer + 2} as its input.`, 5, { ...rows }, { layer: layer + 1 });
        step += 1;
    }

    yield snap(
        `Done: the final highway output is ${current.map((v) => v.toFixed(3)).join(", ")}.`,
        6,
        { input: current, gate: empty, candidate: empty, output: current, revealed: 3 },
        { layer: layers.length, final: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A plain deep layer must transform everything it receives. A highway layer instead learns how much to transform and how much to copy. The transform gate sits between zero and one, so the layer can behave like an identity map when that is easiest to optimize, and the carry path keeps the gradient of the loss from vanishing as depth grows.",
        invariants: [
            "Every transform gate lies between zero and one.",
            "The output is a convex combination of the candidate and the input at each unit.",
            "When the gate is zero the layer is exactly the identity, so depth cannot hurt that path.",
        ],
        correctness:
            "The gate is a sigmoid, hence in (0, 1), and the output is t * h + (1 - t) * x by definition, which is a convex combination of two finite values. That makes each output lie between the candidate and the input. The identity case follows by setting t to zero. Nothing in the update depends on the layer index, so the argument applies recursively to any depth.",
        complexityRationale:
            "Each layer applies two u-by-u matrix-vector products, which cost O(u^2) time, and keeps a handful of u-dimensional vectors, which is O(u) space. With L layers the total time is O(L u^2).",
        uses: [
            "Training very deep feedforward networks",
            "Sequence models that need gated skip paths",
            "A teaching example of gating before residual connections",
        ],
        references: [
            "Srivastava, Greff, and Schmidhuber, Training Very Deep Networks, NeurIPS 2015",
            "He, Zhang, Ren, and Sun, Deep Residual Learning for Image Recognition, CVPR 2016",
        ],
        workedExample:
            "With input 1, gate 0.75, and candidate -1, the output is 0.75 * (-1) + 0.25 * 1 = -0.5. The carry path keeps a quarter of the original value while the transform contributes the rest, so the layer can move toward the candidate without discarding the input.",
    },
    id: "highway-network",
    name: "Highway Network",
    category: "ml-ai",
    complexity: { time: "O(L * u^2)", space: "O(u)" },
    defaultInput: {
        input: [0.5, -0.2, 0.8],
        layers: [
            {
                wt: [
                    [0.6, -0.3, 0.2],
                    [0.1, 0.7, -0.4],
                    [-0.2, 0.5, 0.9],
                ],
                bt: [0.1, -0.2, 0.0],
                wh: [
                    [0.4, 0.2, -0.5],
                    [-0.3, 0.8, 0.1],
                    [0.6, -0.1, 0.7],
                ],
                bh: [0.0, 0.3, -0.1],
            },
            {
                wt: [
                    [-0.5, 0.2, 0.3],
                    [0.4, -0.6, 0.1],
                    [0.2, 0.3, -0.7],
                ],
                bt: [0.0, 0.1, -0.2],
                wh: [
                    [0.3, -0.4, 0.5],
                    [0.2, 0.6, -0.3],
                    [-0.5, 0.1, 0.4],
                ],
                bh: [0.2, -0.1, 0.0],
            },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the input vector and the weights of each highway layer",
        "for each layer take the current vector as input",
        "compute the transform gate as the sigmoid of its affine map",
        "compute the candidate as the tanh of its affine map",
        "blend the candidate and the input with the gate",
        "hand the blended vector to the next layer",
        "done: return the last layer output",
    ],
};

export default module;
