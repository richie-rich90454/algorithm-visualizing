/**
 * neural-tangent-kernel.ts - Neural Tangent Kernel of a Two-Layer Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The neural tangent kernel (NTK) describes how a network's outputs for two
 * inputs move together during gradient descent in the infinite-width limit.
 * For a scalar output f(x; theta) it is
 *
 *     K(x, x') = sum over parameters p of (df(x) / dp) * (df(x') / dp),
 *
 * the inner product of the two parameter gradients. This module differentiates
 * a two-layer tanh network by hand, then fills the Gram matrix one entry at a
 * time. The kernel is symmetric and positive semidefinite by construction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 * P) for n inputs and P parameters
 *   Space: O(n * P) for all gradients and O(n^2) for the kernel
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The kernel matrix is drawn as an n by n grid of cells.
 *   - The pair being multiplied is yellow; filled entries are green.
 *   - meta carries the partially filled matrix and the gradient norms.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface NtkInput {
    points?: number[][];
    w1?: number[][];
    b1?: number[];
    w2?: number[];
    b2?: number;
}

interface Network {
    w1: number[][];
    b1: number[];
    w2: number[];
    b2: number;
}

/** Forward pass returning the hidden activations and the scalar output. */
function forward(net: Network, x: number[]): { hidden: number[]; output: number } {
    const hidden = net.w1.map((row, index) => {
        let z = net.b1[index] ?? 0;
        for (let d = 0; d < row.length; d += 1) {
            z += (row[d] ?? 0) * (x[d] ?? 0);
        }
        return Math.tanh(z);
    });
    let output = net.b2;
    for (let index = 0; index < hidden.length; index += 1) {
        output += (net.w2[index] ?? 0) * (hidden[index] ?? 0);
    }
    return { hidden, output };
}

/**
 * Gradient of the scalar output with respect to every parameter, ordered
 * as the rows of w1, then b1, then w2, then b2.
 */
function gradient(net: Network, x: number[]): number[] {
    const { hidden } = forward(net, x);
    const g: number[] = [];
    const delta = hidden.map((value, index) => (net.w2[index] ?? 0) * (1 - value * value));
    for (let index = 0; index < net.w1.length; index += 1) {
        for (let d = 0; d < (net.w1[index]?.length ?? 0); d += 1) {
            g.push((delta[index] ?? 0) * (x[d] ?? 0));
        }
    }
    for (let index = 0; index < net.b1.length; index += 1) {
        g.push(delta[index] ?? 0);
    }
    for (let index = 0; index < net.w2.length; index += 1) {
        g.push(hidden[index] ?? 0);
    }
    g.push(1);
    return g;
}

/** Build the kernel grid, showing only the entries that are already known. */
function makeCells(
    kernel: Array<Array<number | null>>,
    activeRow: number,
    activeCol: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < kernel.length; row += 1) {
        for (let col = 0; col < kernel.length; col += 1) {
            const value = kernel[row]?.[col] ?? null;
            let state: EntityState = "idle";
            if (row === activeRow && col === activeCol) {
                state = "comparing";
            } else if (value !== null) {
                state = "sorted";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: value === null ? "?" : value.toFixed(4),
                value: value ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/** The neural tangent kernel generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NtkInput | null) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((point) => [point[0] ?? 0, point[1] ?? 0])
            : [
                  [1, 0],
                  [0, 1],
                  [1, 1],
                  [-1, 1],
              ];
    const net: Network = {
        w1: task.w1 ?? [
            [0.5, -0.3],
            [0.2, 0.4],
            [-0.6, 0.1],
        ],
        b1: task.b1 ?? [0.1, -0.2, 0.05],
        w2: task.w2 ?? [0.7, -0.5, 0.3],
        b2: typeof task.b2 === "number" ? task.b2 : 0.1,
    };

    const n = points.length;
    const kernel: Array<Array<number | null>> = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => null),
    );
    const gradients: number[][] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(kernel, -1, -1),
        edges: [],
        description: `Initialize a two-layer tanh network and ${n} data points; the kernel is empty.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, filled: 0 },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const point = points[i] ?? [0, 0];
        const { output } = forward(net, point);
        const g = gradient(net, point);
        gradients.push(g);
        const norm = Math.sqrt(g.reduce((acc, value) => acc + value * value, 0));
        yield {
            stepNumber: step,
            entities: makeCells(kernel, i, -1),
            edges: [],
            description: `Point ${i} has output ${output.toFixed(4)} and gradient norm ${norm.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, point: i, output, gradNorm: norm, filled: gradients.length - 1 },
        };
        step += 1;
    }

    let filled = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = i; j < n; j += 1) {
            const gi = gradients[i] ?? [];
            const gj = gradients[j] ?? [];
            yield {
                stepNumber: step,
                entities: makeCells(kernel, i, j),
                edges: [],
                description: `Multiply the gradients of points ${i} and ${j}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, row: i, col: j, filled },
            };
            step += 1;

            const value = gi.reduce((acc, valueI, index) => acc + valueI * (gj[index] ?? 0), 0);
            const rowI = kernel[i];
            const rowJ = kernel[j];
            if (rowI) {
                rowI[j] = value;
            }
            if (rowJ) {
                rowJ[i] = value;
            }
            filled += i === j ? 1 : 2;
            yield {
                stepNumber: step,
                entities: makeCells(kernel, i, j),
                edges: [],
                description: `K(${i}, ${j}) = ${value.toFixed(5)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, row: i, col: j, value, filled },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(kernel, -1, -1),
        edges: [],
        description: `Finished: the ${n} by ${n} neural tangent kernel matrix is complete.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, filled, k: kernel.map((row) => row.slice()), done: true },
    };
}

/** The neural tangent kernel module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Near initialization a wide network barely moves its weights, so its output is almost linear in the parameters. In that regime training is governed by the kernel made of gradient inner products: two inputs are similar when changing the weights to fit one also changes the output for the other. The kernel stays fixed during training, which turns learning into kernel regression.",
        invariants: [
            "The kernel is symmetric because the inner product does not depend on the order of its arguments.",
            "Every diagonal entry is a squared gradient norm and is therefore nonnegative.",
            "Every entry is a sum of products of real numbers, so the matrix is positive semidefinite.",
        ],
        correctness:
            "For a scalar output the kernel entry is the dot product of two gradients. Collecting all gradients as the rows of a matrix J gives K = J J transpose. For any coefficient vector c, c transpose K c equals the squared norm of J transpose c, which is nonnegative, proving positive semidefiniteness. Symmetry follows because the dot product is symmetric. The hand-derived gradient matches the chain rule through the tanh hidden layer.",
        complexityRationale:
            "Each gradient costs O(P) for P parameters and there are n of them, so O(n P) work and space. Filling every pair costs O(n^2 P) multiplications, and the kernel itself stores n squared entries.",
        uses: [
            "Understanding generalization of overparameterized networks",
            "Kernel regression and Bayesian inference at initialization",
            "Analyzing training dynamics without tracking every weight",
        ],
        references: [
            "Jacot, Gabriel, and Hongler, Neural Tangent Kernel: Convergence and Generalization in Neural Networks, NeurIPS, 2018",
            "Arora et al., On Exact Computation with an Infinitely Wide Neural Net, NeurIPS, 2019",
        ],
        workedExample:
            "With two points and one hidden unit, the gradient is a short vector whose entries are the hidden activation for the output weight and the scaled input for the input weight. The kernel entry for a point with itself is that vector's squared length, while the cross entry is largest when the two points point in the same direction.",
    },
    id: "neural-tangent-kernel",
    name: "Neural Tangent Kernel",
    category: "ml-ai",
    complexity: { time: "O(n^2 * P)", space: "O(n * P)" },
    defaultInput: {
        points: [
            [1, 0],
            [0, 1],
            [1, 1],
            [-1, 1],
        ],
        w1: [
            [0.5, -0.3],
            [0.2, 0.4],
            [-0.6, 0.1],
        ],
        b1: [0.1, -0.2, 0.05],
        w2: [0.7, -0.5, 0.3],
        b2: 0.1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the network parameters and the data points",
        "for each data point: run the forward pass and backpropagate to get the gradient J",
        "for each pair of data points i <= j",
        "set K(i, j) = J_i . J_j",
        "done: report the neural tangent kernel matrix",
    ],
};

export default module;
