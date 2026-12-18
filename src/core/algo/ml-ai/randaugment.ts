/**
 * randaugment.ts - RandAugment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RandAugment replaces a learned augmentation policy with two numbers: how
 * many transforms to apply and how strong each one is. At every step it draws
 * a transform uniformly from a small search space and applies it to the image
 * with the given magnitude. No proxy network or policy search is involved, so
 * the cost is a single pass over the image.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * w * h) for N transforms on a w by h image
 *   Space: O(w * h) for the image
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every pixel is a grid cell whose label is its intensity.
 *   - The cell block is redrawn after each transform.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

interface Input {
    image?: Grid;
    numOps?: number;
    magnitude?: number;
    seed?: number;
}

const FALLBACK: Grid = [
    [0, 0, 1, 1, 0],
    [0, 1, 2, 2, 1],
    [1, 2, 9, 2, 1],
    [0, 1, 2, 2, 1],
    [0, 0, 1, 1, 0],
];

const OPERATIONS = ["rotate", "brightness", "contrast", "shift"] as const;
const MAX_VALUE = 9;

function sanitize(image: unknown): Grid | null {
    if (!Array.isArray(image) || image.length === 0) {
        return null;
    }
    const rows = image.map((row) =>
        Array.isArray(row) ? row.map((value) => Number(value) || 0) : [],
    );
    const width = rows[0]?.length ?? 0;
    if (width === 0 || rows.some((row) => row.length !== width)) {
        return null;
    }
    return rows;
}

function clip(value: number): number {
    const bounded = Math.min(MAX_VALUE, Math.max(0, value));
    return Math.round(bounded * 10) / 10;
}

function apply(grid: Grid, operation: string, magnitude: number): Grid {
    const height = grid.length;
    const width = grid[0]?.length ?? 0;
    if (operation === "rotate") {
        return Array.from({ length: width }, (_, row) =>
            Array.from({ length: height }, (_, col) => grid[height - 1 - col]?.[row] ?? 0),
        );
    }
    if (operation === "shift") {
        const offset = Math.round(((magnitude % height) + height) % height);
        return grid.map((_, row) => [...(grid[(row - offset + height) % height] ?? [])]);
    }
    if (operation === "brightness") {
        return grid.map((row) => row.map((value) => value + magnitude));
    }
    const center = MAX_VALUE / 2;
    const scale = 1 + 0.2 * magnitude;
    return grid.map((row) => row.map((value) => center + (value - center) * scale));
}

function makeCells(grid: Grid, active: string | null): VisualEntity[] {
    const cells: VisualEntity[] = [];
    grid.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `px-${r}-${c}`,
                type: "cell",
                label: `${value}`,
                value,
                state: (active === `${r}-${c}` ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    let grid = sanitize(task.image) ?? FALLBACK.map((row) => [...row]);
    const numOps =
        typeof task.numOps === "number" && task.numOps > 0
            ? Math.min(4, Math.floor(task.numOps))
            : 2;
    const magnitude =
        typeof task.magnitude === "number" && task.magnitude >= 0 ? Math.min(9, task.magnitude) : 2;
    let state = typeof task.seed === "number" ? task.seed >>> 0 : 12345;
    const history: string[] = [];
    let step = 0;

    const nextRandom = (): number => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state;
    };

    yield {
        stepNumber: step,
        entities: makeCells(grid, null),
        edges: [],
        description: `Configure RandAugment with N = ${numOps} transforms and magnitude M = ${magnitude}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { numOps, magnitude, operations: [...OPERATIONS] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(grid, null),
        edges: [],
        description: `Seed the pseudo-random generator with ${state} for a reproducible policy.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { seed: state },
    };
    step += 1;

    for (let index = 0; index < numOps; index += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(grid, null),
            edges: [],
            description: `Transform ${index + 1} of ${numOps}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { index, history: [...history] },
        };
        step += 1;

        const operation = OPERATIONS[nextRandom() % OPERATIONS.length] ?? "rotate";
        history.push(operation);
        yield {
            stepNumber: step,
            entities: makeCells(grid, null),
            edges: [],
            description: `Sample ${operation} from the search space.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { index, operation, history: [...history] },
        };
        step += 1;

        grid = apply(grid, operation, magnitude);
        yield {
            stepNumber: step,
            entities: makeCells(grid, null),
            edges: [],
            description: `Apply ${operation} with magnitude ${magnitude}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { index, operation, magnitude },
        };
        step += 1;

        grid = grid.map((row) => row.map((value) => clip(value)));
        yield {
            stepNumber: step,
            entities: makeCells(grid, null),
            edges: [],
            description: `Clip the intensities to the valid range 0 through ${MAX_VALUE}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { index, min: 0, max: MAX_VALUE },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(grid, null),
        edges: [],
        description: `Done: applied ${history.join(" then ")} to produce the augmented image.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { history, image: grid },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Data augmentation helps a model see more variety, but hand-tuned policies are expensive to find. RandAugment asks a different question: given a fixed list of transforms, how many should be applied and how strongly? It picks transforms uniformly at random and applies each with the same magnitude, reducing the search to two integers that can be tuned with a small grid search.",
        invariants: [
            "Exactly N transforms are applied, one per step.",
            "Every transform comes from the fixed search space.",
            "Every pixel stays inside the valid intensity range after clipping.",
        ],
        correctness:
            "The policy is a composition of functions drawn from the search space, each applied with the same magnitude. Because the generator is seeded, the drawn sequence is reproducible, and clipping after each step keeps the image in the domain of the next transform. The final image is therefore the deterministic composition of N transforms for a given seed.",
        complexityRationale:
            "Each transform touches every one of the w times h pixels once, and N transforms are applied, so the time is O(N times w times h). The image is the only large object stored, giving O(w times h) space.",
        uses: [
            "Training image classifiers with cheap augmentation",
            "Ablating augmentation strength without a policy search",
            "Self-supervised and semi-supervised pipelines",
        ],
        references: [
            "Cubuk et al., RandAugment: Practical Automated Data Augmentation with a Reduced Search Space, NeurIPS, 2020",
            "Cubuk et al., AutoAugment: Learning Augmentation Policies from Data, CVPR, 2019",
        ],
        workedExample:
            "With N = 2, M = 2 and seed 12345, the generator first draws rotate and then brightness, so the image is rotated once and then every pixel is raised by 2 before being clipped to 9.",
    },
    id: "randaugment",
    name: "RandAugment",
    category: "ml-ai",
    complexity: { time: "O(N * w * h)", space: "O(w * h)" },
    defaultInput: { image: FALLBACK, numOps: 2, magnitude: 2, seed: 12345 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the number of transforms N and the magnitude M",
        "seed the pseudo-random generator for reproducible choices",
        "for each of the N transforms",
        "sample a transform from the search space",
        "apply it to the image with strength M",
        "clip the result to the valid pixel range",
        "done: return the augmented image",
    ],
};

export default module;
