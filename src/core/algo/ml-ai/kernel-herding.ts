/**
 * kernel-herding.ts - Kernel Herding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kernel herding builds a small weighted-free sample that mimics a target
 * distribution in a reproducing kernel Hilbert space. Starting from an empty
 * herd, it adds the candidate point that most reduces the squared maximum mean
 * discrepancy between the herd and the target. Because the discrepancy is
 * measured with a kernel, the chosen points cover the target smoothly instead
 * of clustering like plain random sampling.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * N^2) for n selections from N candidates
 *   Space: O(N^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per candidate is placed at its coordinates.
 *   - The chosen point is yellow; earlier herd members are green.
 *   - meta carries the kernel mean, scores, and discrepancy.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface KernelHerdingInput {
    points: number[][];
    kernelWidth: number;
    selections: number;
}

function kernel(a: number[], b: number[], width: number): number {
    const squared = (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2;
    return Math.exp(-squared / (2 * width * width));
}

function makeEntities(points: Point[], selected: number[], chosen: number, scores: number[]): VisualEntity[] {
    return points.map((point, index) => {
        let state: EntityState = "idle";
        if (selected.includes(index)) state = "sorted";
        else if (index === chosen) state = "pivot";
        else if (Number.isFinite(scores[index])) state = "visited";
        return {
            id: `candidate-${index}`,
            type: "node" as const,
            label: `p${index}: ${(scores[index] ?? 0).toFixed(3)}`,
            value: [point[0], point[1]],
            state,
            x: point[0],
            y: point[1],
            width: 0,
            height: 0,
            metadata: { index, selected: selected.includes(index) },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<KernelHerdingInput> | null) ?? {};
    const points: Point[] = Array.isArray(task.points) && task.points.length >= 2
        ? task.points.map((pair) => [Number(pair[0]) || 0, Number(pair[1]) || 0])
        : [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [2, 2], [2, 0.5]];
    const width = Math.max(1e-6, Number(task.kernelWidth) || 1);
    const selections = Math.min(points.length, Math.max(1, Math.floor(Number(task.selections) || 5)));
    const n = points.length;

    const kernelMean = points.map((point) =>
        points.reduce((sum, other) => sum + kernel(point, other, width), 0) / n,
    );
    const selected: number[] = [];
    const scores = new Array(n).fill(Number.NEGATIVE_INFINITY) as number[];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(points, selected, -1, scores),
        edges: [],
        description: `Read ${n} candidates with Gaussian kernel width ${width} and start an empty herd.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n, width, selections },
    };
    step += 1;

    let discrepancy = 0;
    for (let t = 0; t < selections; t += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(points, selected, -1, scores),
            edges: [],
            description: `Selection ${t + 1}: the kernel mean of the target at each candidate is ready.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { kernelMean: [...kernelMean], selected: [...selected] },
        };
        step += 1;

        const size = selected.length;
        const pairSums = points.map((point) =>
            selected.reduce((sum, index) => sum + kernel(point, points[index] as Point, width), 0),
        );
        for (let index = 0; index < n; index += 1) {
            if (selected.includes(index)) {
                scores[index] = Number.NEGATIVE_INFINITY;
                continue;
            }
            const denominator = size + 1;
            scores[index] =
                (2 * (kernelMean[index] ?? 0)) / denominator -
                (2 * (pairSums[index] ?? 0) + 1) / (denominator * denominator);
        }

        yield {
            stepNumber: step,
            entities: makeEntities(points, selected, -1, scores),
            edges: [],
            description: `Selection ${t + 1}: scored every remaining candidate by its change in discrepancy.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { scores: [...scores], pairSums: [...pairSums], selected: [...selected] },
        };
        step += 1;

        let chosen = -1;
        for (let index = 0; index < n; index += 1) {
            if (scores[index] === Number.NEGATIVE_INFINITY) continue;
            if (chosen < 0 || (scores[index] ?? 0) > (scores[chosen] ?? 0)) chosen = index;
        }
        if (chosen < 0) chosen = 0;
        selected.push(chosen);

        yield {
            stepNumber: step,
            entities: makeEntities(points, selected, chosen, scores),
            edges: [],
            description: `Selection ${t + 1}: candidate ${chosen} has the best score ${(scores[chosen] ?? 0).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { chosen, selected: [...selected], score: scores[chosen] ?? 0 },
        };
        step += 1;

        let targetPair = 0;
        for (const a of points) for (const b of points) targetPair += kernel(a, b, width);
        let cross = 0;
        for (const a of points) for (const index of selected) cross += kernel(a, points[index] as Point, width);
        let herdPair = 0;
        for (const a of selected) for (const b of selected) herdPair += kernel(points[a] as Point, points[b] as Point, width);
        const count = selected.length;
        discrepancy =
            targetPair / (n * n) - (2 * cross) / (n * count) + herdPair / (count * count);

        yield {
            stepNumber: step,
            entities: makeEntities(points, selected, chosen, scores),
            edges: [],
            description: `Selection ${t + 1}: herd discrepancy is now ${Math.max(0, discrepancy).toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { discrepancy, selected: [...selected], herdSize: count },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(points, selected, -1, scores),
        edges: [],
        description: `Done: herd of ${selected.length} points with squared discrepancy ${Math.max(0, discrepancy).toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { selected: [...selected], discrepancy, width },
    };
}

const module: AlgorithmModule = {
    id: "kernel-herding",
    name: "Kernel Herding",
    category: "ml-ai",
    complexity: { time: "O(n * N^2)", space: "O(N^2)" },
    defaultInput: {
        points: [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [2, 2], [2, 0.5]],
        kernelWidth: 1,
        selections: 5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the target points and the kernel width",
        "compute the kernel mean at every candidate",
        "score each candidate by the change in mean squared discrepancy",
        "add the candidate with the best score to the herd",
        "recompute the mean squared discrepancy of the herd",
        "done: report the herd and its discrepancy",
    ],
    education: {
        intuition:
            "Random samples leave gaps and clumps. Herding instead looks at the average kernel similarity between each candidate and the target, subtracts the similarity already covered by the herd, and picks whichever candidate adds the most new coverage. The result is a deterministic sequence that spreads over the target like a well-balanced sample.",
        invariants: [
            "The herd grows by exactly one candidate per selection.",
            "A candidate already in the herd is never scored again.",
            "The squared discrepancy is the MMD between the target and the current herd.",
        ],
        correctness:
            "The squared maximum mean discrepancy expands into a target-target term, a cross term, and a herd-herd term. Only the last two depend on the herd, and adding a point changes them by the score computed here up to a positive factor, so greedily maximizing the score minimizes the discrepancy one step at a time. The reported value is the exact MMD after the update, evaluated with the same kernel.",
        complexityRationale:
            "Each selection computes N kernel values against the herd and scores N candidates, and the exact discrepancy needs the N by N target Gram matrix, so O(N^2) per selection and O(n * N^2) overall. Storing the Gram matrix and the herd takes O(N^2) space.",
        uses: [
            "Deterministic sampling for Bayesian quadrature",
            "Selecting representative subsets of a dataset",
            "Generating quasi-random test points in low discrepancy",
        ],
        references: [
            "Chen, Welling, and Smola, Super-Samples from Kernel Herding, UAI 2010",
            "Bach, Lacoste-Julien, and Obozinski, On the Equivalence between Herding and Conditional Gradient Algorithms, ICML 2012",
        ],
        workedExample:
            "With a unit Gaussian kernel and candidates at the corners and center of a unit square, the first choice maximizes the kernel mean minus one half, which lands near the densest part of the target. Later choices are pushed away from the herd by the pair sums, so the selected points fill the square instead of repeating the first pick.",
    },
};

export default module;
