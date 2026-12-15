/**
 * maxout-network.ts - Maxout Networks
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A maxout unit takes the elementwise maximum of several affine maps of its
 * input. Unlike a fixed activation, the activation itself is learned through
 * the affine pieces, so the unit is a convex piecewise-linear function. A
 * network that composes maxout units is therefore a convex piecewise-linear
 * function per layer region, and with enough pieces it can approximate any
 * continuous function. This module evaluates a two-layer maxout network over
 * a grid of scalar inputs, showing every affine piece, the maximum envelope,
 * and the final composed output.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L * k * n) for L layers, k pieces per layer, and n inputs
 *   Space: O(n) for the running values and the envelope
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per input value shows the current layer values.
 *   - The affine piece being evaluated is yellow (comparing).
 *   - The maximum envelope and the final output are green (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Piece {
    w: number;
    b: number;
}

interface MaxoutInput {
    inputs?: number[];
    layers?: Piece[][];
}

/** Build one bar per input value for the current values. */
function makeBars(xs: number[], values: number[], state: EntityState): VisualEntity[] {
    return xs.map((x, index) => {
        const value = values[index] ?? 0;
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `x=${x}: ${value.toFixed(2)}`,
            value,
            state,
            x: index * 44,
            y: 0,
            width: 36,
            height: Math.max(0, value) * 24,
            metadata: { index, x, value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MaxoutInput | null) ?? {};
    const xs = task.inputs ?? [0, 1, 2, 3, 4];
    const layers: Piece[][] = task.layers ?? [
        [
            { w: 1, b: 0 },
            { w: -0.5, b: 3 },
            { w: 0.25, b: 1 },
        ],
        [
            { w: 0.5, b: 1 },
            { w: -0.25, b: 3 },
        ],
    ];
    const n = xs.length;
    let values = [...xs];
    let envelope = new Array<number>(n).fill(0);
    let step = 0;

    const snap = (
        description: string,
        line: number,
        layer: number,
        piece: number,
        state: EntityState,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(xs, values, state),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            layer,
            piece,
            pieces: layers[layer]?.length ?? 0,
            inputs: n,
            values: [...values],
            envelope: [...envelope],
            ...extra,
        },
    });

    yield snap(`Initialize ${layers.length} maxout layers over ${n} inputs.`, 0, 0, -1, "idle");
    step += 1;

    for (let layer = 0; layer < layers.length; layer += 1) {
        const pieces = layers[layer] ?? [];
        const source = [...values];
        envelope = new Array<number>(n).fill(-Infinity);
        for (let p = 0; p < pieces.length; p += 1) {
            const piece = pieces[p] ?? { w: 0, b: 0 };
            values = source.map((x) => piece.w * x + piece.b);
            yield snap(
                `Layer ${layer + 1}, piece ${p + 1}: ${piece.w} * x + ${piece.b}.`,
                layer === 0 ? 1 : 3,
                layer,
                p,
                "comparing",
            );
            step += 1;
            envelope = envelope.map((v, i) => Math.max(v, values[i] ?? -Infinity));
        }
        values = [...envelope];
        yield snap(
            `Layer ${layer + 1}: elementwise maximum of ${pieces.length} affine pieces.`,
            2,
            layer,
            -1,
            "sorted",
            { max: true, final: layer === layers.length - 1 },
        );
        step += 1;
    }

    yield snap(
        "Every layer has been applied, so the composition is convex and piecewise linear.",
        4,
        layers.length - 1,
        -1,
        "sorted",
        { final: true },
    );
    step += 1;
    yield snap(
        `Done: final output ${values.map((v) => v.toFixed(2)).join(", ")}.`,
        5,
        layers.length - 1,
        -1,
        "sorted",
        { final: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A maxout unit does not commit to one activation curve. It keeps several affine maps and reports the largest of them, so the unit behaves like the upper envelope of a family of lines. Because the envelope of convex functions is convex, each unit is a convex piecewise-linear function, and stacking units lets the network carve the input space into regions where a different affine piece wins.",
        invariants: [
            "The output of a maxout unit is at least as large as every affine piece it contains.",
            "Each unit output is convex in its input because a maximum of affine functions is convex.",
            "The number of linear regions grows with the number of pieces and layers, never shrinks.",
        ],
        correctness:
            "For a fixed input the unit returns the maximum over a finite set of affine values, which is exactly the definition of maxout. The envelope is computed by folding the maximum over the pieces, so after the last piece the running value equals the unit output. Repeating the same argument layer by layer shows that the final bars are the network output. Since a maximum of affine functions is convex, each unit is convex, and a composition of convex nondecreasing maps stays convex.",
        complexityRationale:
            "Each of the n inputs is touched once per affine piece, so a layer costs O(k n) and L layers cost O(L k n) time. Only the current values and the envelope are kept, which is O(n) space.",
        uses: [
            "Dropout-free regularization in speech and image classifiers",
            "Building convex piecewise-linear approximators",
            "A theoretical tool for counting linear regions of deep networks",
        ],
        references: [
            "Goodfellow, Warde-Farley, Mirza, Courville, and Bengio, Maxout Networks, ICML 2013",
            "Montufar, Pascanu, Cho, and Bengio, On the Number of Linear Regions of Deep Neural Networks, NeurIPS 2014",
        ],
        workedExample:
            "With pieces x, 3 - x/2, and 1 + x/4 at x = 2 the values are 2, 2, and 1.5, so the unit returns 2. At x = 4 they are 4, 1, and 2, so the envelope is 4. The envelope switches which piece wins as x grows, which is exactly the piecewise-linear behavior.",
    },
    id: "maxout-network",
    name: "Maxout Network",
    category: "ml-ai",
    complexity: { time: "O(L * k * n)", space: "O(n)" },
    defaultInput: {
        inputs: [0, 1, 2, 3, 4],
        layers: [
            [
                { w: 1, b: 0 },
                { w: -0.5, b: 3 },
                { w: 0.25, b: 1 },
            ],
            [
                { w: 0.5, b: 1 },
                { w: -0.25, b: 3 },
            ],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize each maxout layer with k affine pieces and read the input grid",
        "evaluate every affine piece w_j times x plus b_j over the inputs",
        "take the elementwise maximum across the pieces of the layer",
        "feed the maximum forward and repeat with the next layer's pieces",
        "stop once every layer has been applied",
        "done: the composed network is a convex piecewise-linear function",
    ],
};

export default module;
