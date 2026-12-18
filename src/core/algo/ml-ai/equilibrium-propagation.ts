/**
 * equilibrium-propagation.ts - Energy-Based Local Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Equilibrium propagation trains a small energy-based network without
 * backpropagation. In the free phase the units relax to a low-energy state and
 * the visible-hidden correlations are recorded. In the nudged phase the visible
 * units feel a weak extra field that pulls them toward the target data, the
 * network relaxes again, and the change in correlations estimates the gradient
 * of a loss with respect to every weight. Dividing by the nudging strength
 * beta recovers the gradient as beta shrinks, so only local quantities are
 * needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweeps * (V * H + V + H)) per phase
 *   Space: O(V * H) for the weights and correlations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Visible units sit on the bottom row and hidden units on the top row;
 *     each edge is one weight.
 *   - A unit that flipped in the current sweep is highlighted, and the update
 *     frame colors every edge that changed.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface EpInput {
    weights?: number[][];
    visibleBias?: number[];
    hiddenBias?: number[];
    data?: number[];
    beta?: number;
    learningRate?: number;
    maxSweeps?: number;
}

function energy(
    visible: number[],
    hidden: number[],
    weights: number[][],
    visibleBias: number[],
    hiddenBias: number[],
    extra: number[],
): number {
    let total = 0;
    visible.forEach((v, i) => {
        hidden.forEach((h, j) => {
            total -= v * (weights[i]?.[j] ?? 0) * h;
        });
        total -= (visibleBias[i] ?? 0) * v + (extra[i] ?? 0) * v;
    });
    hidden.forEach((h, j) => {
        total -= (hiddenBias[j] ?? 0) * h;
    });
    return total;
}

/** One fixed-order coordinate descent pass; returns the number of flips. */
function sweep(
    visible: number[],
    hidden: number[],
    weights: number[][],
    visibleBias: number[],
    hiddenBias: number[],
    extra: number[],
    flipped: Set<string>,
): number {
    let count = 0;
    hidden.forEach((h, j) => {
        const field =
            visible.reduce((sum, v, i) => sum + v * (weights[i]?.[j] ?? 0), 0) +
            (hiddenBias[j] ?? 0);
        if (h * field < 0) {
            hidden[j] = -h;
            count += 1;
            flipped.add(`h${j}`);
        }
    });
    visible.forEach((v, i) => {
        const field =
            hidden.reduce((sum, h, j) => sum + (weights[i]?.[j] ?? 0) * h, 0) +
            (visibleBias[i] ?? 0) +
            (extra[i] ?? 0);
        if (v * field < 0) {
            visible[i] = -v;
            count += 1;
            flipped.add(`v${i}`);
        }
    });
    return count;
}

function correlations(visible: number[], hidden: number[]): number[][] {
    return visible.map((v) => hidden.map((h) => v * h));
}

function makeNodes(
    visible: number[],
    hidden: number[],
    flipped: Set<string>,
    final: boolean,
): VisualEntity[] {
    const nodes: VisualEntity[] = [];
    visible.forEach((value, i) => {
        const state: EntityState = final ? "sorted" : flipped.has(`v${i}`) ? "active" : "visited";
        nodes.push({
            id: `v${i}`,
            type: "node" as const,
            label: `v${i}:${value > 0 ? "+1" : "-1"}`,
            value,
            state,
            x: i * 2,
            y: 0,
            width: 0,
            height: 0,
            metadata: { layer: "visible", index: i },
        });
    });
    hidden.forEach((value, j) => {
        const state: EntityState = final
            ? "sorted"
            : flipped.has(`h${j}`)
              ? "comparing"
              : "highlight";
        nodes.push({
            id: `h${j}`,
            type: "node" as const,
            label: `h${j}:${value > 0 ? "+1" : "-1"}`,
            value,
            state,
            x: j * 2 + 0.5,
            y: 2,
            width: 0,
            height: 0,
            metadata: { layer: "hidden", index: j },
        });
    });
    return nodes;
}

function makeEdges(weights: number[][], changed: boolean): VisualEdge[] {
    const edges: VisualEdge[] = [];
    weights.forEach((row, i) => {
        row.forEach((weight, j) => {
            edges.push({
                id: `w-${i}-${j}`,
                sourceId: `v${i}`,
                targetId: `h${j}`,
                label: weight.toFixed(3),
                state: changed ? "path" : "idle",
                directed: false,
            });
        });
    });
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EpInput | null) ?? {};
    const weights =
        Array.isArray(task.weights) && task.weights.length > 0
            ? task.weights.map((row) => row.slice())
            : [
                  [0.8, -0.5],
                  [-0.6, 0.7],
                  [0.4, 0.3],
              ];
    const visibleCount = weights.length;
    const hiddenCount = weights[0]?.length ?? 2;
    const visibleBias =
        Array.isArray(task.visibleBias) && task.visibleBias.length === visibleCount
            ? task.visibleBias.slice()
            : [0.1, -0.1, 0.05];
    const hiddenBias =
        Array.isArray(task.hiddenBias) && task.hiddenBias.length === hiddenCount
            ? task.hiddenBias.slice()
            : [0.0, 0.1];
    const data =
        Array.isArray(task.data) && task.data.length === visibleCount
            ? task.data.map((value) => (value >= 0 ? 1 : -1))
            : [1, -1, 1];
    const beta = typeof task.beta === "number" && task.beta > 0 ? task.beta : 0.5;
    const eta =
        typeof task.learningRate === "number" && task.learningRate > 0 ? task.learningRate : 0.1;
    const maxSweeps = Math.min(
        1000,
        typeof task.maxSweeps === "number" ? Math.max(1, Math.floor(task.maxSweeps)) : 12,
    );

    const visible = data.slice();
    const hidden = new Array<number>(hiddenCount).fill(1);
    const zeroField = new Array<number>(visibleCount).fill(0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(visible, hidden, new Set<string>(), false),
        edges: makeEdges(weights, false),
        description: `Initialize ${visibleCount} visible and ${hiddenCount} hidden units with the data state clamped to the visible layer.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: {
            phase: "init",
            weights: weights.map((row) => row.slice()),
            energy: energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(visible, hidden, new Set<string>(), false),
        edges: makeEdges(weights, false),
        description: "Free phase: let every unit relax with no target signal.",
        codeLineNumber: 1,
        layout: "graph",
        meta: {
            phase: "free",
            energy: energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField),
        },
    };
    step += 1;

    let settled = false;
    for (let s = 0; s < maxSweeps && !settled; s += 1) {
        const flipped = new Set<string>();
        const flips = sweep(visible, hidden, weights, visibleBias, hiddenBias, zeroField, flipped);
        yield {
            stepNumber: step,
            entities: makeNodes(visible, hidden, flipped, false),
            edges: makeEdges(weights, false),
            description: `Free sweep ${s + 1}: ${flips} unit${flips === 1 ? "" : "s"} flipped, energy ${energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField).toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: {
                phase: "free",
                sweep: s + 1,
                flips,
                energy: energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField),
            },
        };
        step += 1;
        settled = flips === 0;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(visible, hidden, new Set<string>(), false),
        edges: makeEdges(weights, false),
        description: settled
            ? "Free phase stopped: no unit flip lowers the energy."
            : `Free phase stopped at the sweep limit with energy ${energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField).toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "graph",
        meta: {
            phase: "free-settled",
            settled,
            energy: energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField),
        },
    };
    step += 1;

    const freeCorrelation = correlations(visible, hidden);
    yield {
        stepNumber: step,
        entities: makeNodes(visible, hidden, new Set<string>(), false),
        edges: makeEdges(weights, false),
        description: `Record the free-phase correlations v_i times h_j at energy ${energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: {
            phase: "free-correlations",
            correlations: freeCorrelation,
            energy: energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField),
        },
    };
    step += 1;

    const extra = data.map((value) => beta * value);
    yield {
        stepNumber: step,
        entities: makeNodes(visible, hidden, new Set<string>(), false),
        edges: makeEdges(weights, false),
        description: `Nudged phase: add a field of strength beta = ${beta} pulling each visible unit toward its target.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            phase: "nudged",
            beta,
            extra: extra.slice(),
            energy: energy(visible, hidden, weights, visibleBias, hiddenBias, extra),
        },
    };
    step += 1;

    let nudgedSettled = false;
    for (let s = 0; s < maxSweeps && !nudgedSettled; s += 1) {
        const flipped = new Set<string>();
        const flips = sweep(visible, hidden, weights, visibleBias, hiddenBias, extra, flipped);
        nudgedSettled = flips === 0;
        yield {
            stepNumber: step,
            entities: makeNodes(visible, hidden, flipped, false),
            edges: makeEdges(weights, false),
            description: `Nudged sweep ${s + 1}: ${flips} unit${flips === 1 ? "" : "s"} flipped, energy ${energy(visible, hidden, weights, visibleBias, hiddenBias, extra).toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "graph",
            meta: {
                phase: "nudged",
                sweep: s + 1,
                flips,
                beta,
                energy: energy(visible, hidden, weights, visibleBias, hiddenBias, extra),
            },
        };
        step += 1;
    }

    const nudgedCorrelation = correlations(visible, hidden);
    const delta = weights.map((row, i) =>
        row.map((_weight, j) => (nudgedCorrelation[i]?.[j] ?? 0) - (freeCorrelation[i]?.[j] ?? 0)),
    );
    weights.forEach((row, i) => {
        row.forEach((weight, j) => {
            row[j] = weight + (eta * (delta[i]?.[j] ?? 0)) / beta;
        });
    });
    yield {
        stepNumber: step,
        entities: makeNodes(visible, hidden, new Set<string>(), false),
        edges: makeEdges(weights, true),
        description: `Update every weight by eta over beta times the correlation difference; the largest change is ${Math.max(...delta.flat().map((value) => Math.abs(value))).toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: { phase: "update", beta, eta, delta, weights: weights.map((row) => row.slice()) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(visible, hidden, new Set<string>(), true),
        edges: makeEdges(weights, false),
        description: `Done: energy ${energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField).toFixed(4)} with the updated weights.`,
        codeLineNumber: 8,
        layout: "graph",
        meta: {
            phase: "done",
            weights: weights.map((row) => row.slice()),
            energy: energy(visible, hidden, weights, visibleBias, hiddenBias, zeroField),
            converged: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Equilibrium propagation treats learning as a difference between two relaxed states. First the network settles on its own; then the target gently tugs on the visible units and the network settles again nearby. Weights whose connections changed a lot between the two states carry the learning signal. The trick is that the tug is weak, so the difference divided by its strength approximates a derivative instead of a finite difference.",
        invariants: [
            "Every settled state is a local minimum of its energy: no single unit flip lowers it.",
            "The free phase sees no target field, while the nudged phase sees exactly beta times the target on each visible unit.",
            "The weight update is the scaled difference of the two correlation matrices.",
        ],
        correctness:
            "For an energy function with a clamped or weakly nudged cost, the derivative of the nudged equilibrium value with respect to a parameter equals the difference of the parameter's expectation in the nudged and free equilibria to first order in beta. Dividing by beta removes the leading factor, so the update follows the negative gradient of the cost. Coordinate descent reaches a local minimum because each accepted flip strictly decreases the energy and there are finitely many states.",
        complexityRationale:
            "Each sweep touches every visible-hidden pair once for the fields, so it costs O(V * H + V + H). At most maxSweeps sweeps run in each phase, and the weights and correlations each need O(V * H) space.",
        uses: [
            "Training energy-based models with local learning rules",
            "Neuromorphic hardware where backpropagation is not available",
            "Understanding how biological circuits could approximate gradients",
        ],
        references: [
            "Scellier and Bengio, Equilibrium Propagation: Bridging the Gap between Energy-Based Models and Backpropagation, Frontiers in Computational Neuroscience, 2017",
            "Ernoult, Grollier, Querlioz, Bengio, and Scellier, Updates of Equilibria in Recurrent Neural Networks, NeurIPS 2019",
            "Ackley, Hinton, and Sejnowski, A Learning Algorithm for Boltzmann Machines, Cognitive Science, 1985",
        ],
        workedExample:
            "With one visible unit at plus one and one hidden unit at plus one, the correlation is one. After the nudged phase flips only the hidden unit to minus one, the correlation becomes minus one. The difference of minus two, divided by beta and scaled by the learning rate, pushes the weight in the direction that would make the nudged state less costly.",
    },
    id: "equilibrium-propagation",
    name: "Equilibrium Propagation",
    category: "ml-ai",
    complexity: { time: "O(sweeps * V * H)", space: "O(V * H)" },
    defaultInput: {
        weights: [
            [0.8, -0.5],
            [-0.6, 0.7],
            [0.4, 0.3],
        ],
        visibleBias: [0.1, -0.1, 0.05],
        hiddenBias: [0.0, 0.1],
        data: [1, -1, 1],
        beta: 0.5,
        learningRate: 0.1,
        maxSweeps: 12,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize weights and biases for visible and hidden units",
        "free phase: start from the data state and relax all units",
        "sweep each unit and flip it when that lowers the energy",
        "repeat until no unit changes",
        "record the free-phase correlations between visible and hidden units",
        "nudged phase: pull the visible units toward the data with strength beta",
        "relax again and record the nudged correlations",
        "update each weight by the correlation difference divided by beta",
        "done: report the energy and the updated weights",
    ],
};

export default module;
