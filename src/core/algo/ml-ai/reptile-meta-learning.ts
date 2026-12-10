/**
 * reptile-meta-learning.ts - Reptile Meta-Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reptile learns a weight initialization from which a few gradient steps solve
 * new tasks quickly. For every task it copies the shared weights, adapts the
 * copy with ordinary gradient descent, and records how far the adapted weights
 * moved. The shared weights then move a fraction of the way toward the average
 * adapted weights. Unlike MAML it never differentiates through the inner loop,
 * so it needs only first-order gradients.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(meta-iterations * tasks * inner-steps * points)
 *   Space: O(parameters + points) for the shared model and one adapted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Training points of the current task are plotted at their coordinates.
 *   - Correctly classified points are green, mistakes red.
 *   - Metadata tracks the shared weights, the adapted weights, and the gaps.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface Task {
    points: Point[];
    labels: number[];
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Mean squared error of a linear score on one task. */
function taskLoss(weights: number[], task: Task): number {
    const [w0, w1, bias] = weights as [number, number, number];
    let total = 0;
    for (let i = 0; i < task.points.length; i += 1) {
        const point = task.points[i]!;
        const target = task.labels[i] ?? 0;
        const error = w0 * point[0] + w1 * point[1] + bias - target;
        total += error * error;
    }
    return task.points.length === 0 ? 0 : total / task.points.length;
}

/** Gradient of the mean squared error with respect to (w0, w1, bias). */
function taskGradient(weights: number[], task: Task): number[] {
    const [w0, w1, bias] = weights as [number, number, number];
    const n = Math.max(1, task.points.length);
    let g0 = 0;
    let g1 = 0;
    let gb = 0;
    for (let i = 0; i < task.points.length; i += 1) {
        const point = task.points[i]!;
        const target = task.labels[i] ?? 0;
        const error = w0 * point[0] + w1 * point[1] + bias - target;
        g0 += (2 * error * point[0]) / n;
        g1 += (2 * error * point[1]) / n;
        gb += (2 * error) / n;
    }
    return [g0, g1, gb];
}

/** Plot the current task, coloring points by whether the model is right. */
function makePoints(weights: number[], task: Task): VisualEntity[] {
    const [w0, w1, bias] = weights as [number, number, number];
    return task.points.map(([x, y], index) => {
        const target = task.labels[index] ?? 0;
        const predicted = w0 * x + w1 * y + bias >= 0 ? 1 : -1;
        const state: EntityState = predicted === target ? "sorted" : "swapped";
        return {
            id: `point-${index}`,
            type: "node" as const,
            label: target > 0 ? "+" : "-",
            value: [x, y],
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, target, predicted },
        };
    });
}

/** Reptile meta-training over a fixed task distribution. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as
            | {
                  tasks?: Task[];
                  innerSteps?: number;
                  metaIterations?: number;
                  innerLR?: number;
                  metaLR?: number;
                  seed?: number;
              }
            | null
    ) ?? {};
    const tasks: Task[] = Array.isArray(task.tasks) && task.tasks.length > 0
        ? task.tasks
        : [
              {
                  points: [
                      [0, 0],
                      [0, 1],
                      [1, 0],
                      [1, 1],
                  ],
                  labels: [-1, 1, 1, 1],
              },
              {
                  points: [
                      [0, 0],
                      [0, 1],
                      [1, 0],
                      [1, 1],
                  ],
                  labels: [-1, -1, -1, 1],
              },
              {
                  points: [
                      [0, 0],
                      [0, 1],
                      [1, 0],
                      [1, 1],
                  ],
                  labels: [-1, 1, 1, -1],
              },
          ];
    const innerSteps = Math.max(1, Math.min(10, Math.floor(task.innerSteps ?? 3)));
    const metaIterations = Math.max(1, Math.min(20, Math.floor(task.metaIterations ?? 3)));
    const innerLR = Math.max(0.001, Math.min(1, task.innerLR ?? 0.05));
    const metaLR = Math.max(0.01, Math.min(1, task.metaLR ?? 0.5));
    const seed = Math.floor(task.seed ?? 7);
    const random = mulberry32(seed);

    let weights = [random() - 0.5, random() - 0.5, random() - 0.5];
    let stepNumber = 0;

    yield {
        stepNumber: stepNumber++,
        entities: makePoints(weights, tasks[0]!),
        edges: [],
        description: `Initialized shared weights (${weights.map((value) => value.toFixed(3)).join(", ")}) from seed ${seed}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { w0: weights[0]!, w1: weights[1]!, bias: weights[2]!, iteration: 0 },
    };

    for (let iteration = 1; iteration <= metaIterations; iteration += 1) {
        yield {
            stepNumber: stepNumber++,
            entities: makePoints(weights, tasks[0]!),
            edges: [],
            description: `Meta-iteration ${iteration}: adapting the shared weights on ${tasks.length} tasks.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { w0: weights[0]!, w1: weights[1]!, bias: weights[2]!, iteration },
        };

        const gaps: number[][] = [];
        for (let ti = 0; ti < tasks.length; ti += 1) {
            const currentTask = tasks[ti]!;
            yield {
                stepNumber: stepNumber++,
                entities: makePoints(weights, currentTask),
                edges: [],
                description: `Task ${ti + 1} of ${tasks.length}: starting from the shared weights.`,
                codeLineNumber: 2,
                layout: "point",
                meta: {
                    task: ti,
                    w0: weights[0]!,
                    w1: weights[1]!,
                    bias: weights[2]!,
                    loss: Number(taskLoss(weights, currentTask).toFixed(6)),
                },
            };

            let adapted = [...weights];
            for (let inner = 1; inner <= innerSteps; inner += 1) {
                const before = taskLoss(adapted, currentTask);
                const gradient = taskGradient(adapted, currentTask);
                adapted = adapted.map((value, index) => value - innerLR * gradient[index]!);
                const after = taskLoss(adapted, currentTask);
                yield {
                    stepNumber: stepNumber++,
                    entities: makePoints(adapted, currentTask),
                    edges: [],
                    description: `Task ${ti + 1}, inner step ${inner}: loss ${before.toFixed(4)} -> ${after.toFixed(4)}.`,
                    codeLineNumber: 3,
                    layout: "point",
                    meta: {
                        task: ti,
                        inner,
                        w0: adapted[0]!,
                        w1: adapted[1]!,
                        bias: adapted[2]!,
                        lossBefore: Number(before.toFixed(6)),
                        lossAfter: Number(after.toFixed(6)),
                    },
                };
            }

            const gap = adapted.map((value, index) => value - weights[index]!);
            gaps.push(gap);
            yield {
                stepNumber: stepNumber++,
                entities: makePoints(adapted, currentTask),
                edges: [],
                description: `Task ${ti + 1} adapted: gap from the shared weights is (${gap.map((value) => value.toFixed(3)).join(", ")}).`,
                codeLineNumber: 4,
                layout: "point",
                meta: {
                    task: ti,
                    adaptedW0: adapted[0]!,
                    adaptedW1: adapted[1]!,
                    adaptedBias: adapted[2]!,
                    gapW0: gap[0]!,
                    gapW1: gap[1]!,
                    gapBias: gap[2]!,
                },
            };
        }

        const meanGap = gaps
            .reduce(
                (sum, gap) => sum.map((value, index) => value + gap[index]!),
                [0, 0, 0],
            )
            .map((value) => value / gaps.length);
        const before = [...weights];
        weights = weights.map((value, index) => value + metaLR * meanGap[index]!);
        yield {
            stepNumber: stepNumber++,
            entities: makePoints(weights, tasks[0]!),
            edges: [],
            description: `Moved the shared weights toward the mean adapted weights by ${metaLR}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: {
                iteration,
                metaLR,
                beforeW0: before[0]!,
                beforeW1: before[1]!,
                beforeBias: before[2]!,
                meanGapW0: meanGap[0]!,
                meanGapW1: meanGap[1]!,
                meanGapBias: meanGap[2]!,
                w0: weights[0]!,
                w1: weights[1]!,
                bias: weights[2]!,
            },
        };
    }

    yield {
        stepNumber,
        entities: makePoints(weights, tasks[0]!),
        edges: [],
        description: `Done: meta-learned initialization (${weights.map((value) => value.toFixed(3)).join(", ")}) after ${metaIterations} meta-iterations.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            iterations: metaIterations,
            innerSteps,
            w0: weights[0]!,
            w1: weights[1]!,
            bias: weights[2]!,
        },
    };
}

/** The Reptile meta-learning module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A good starting point is one from which a few steps land on the solution of many different tasks. Reptile nudges that starting point toward the solutions it reaches, so over time the initialization sits in the middle of the task family and adaptation becomes short.",
        invariants: [
            "Each task starts from an identical copy of the shared weights.",
            "Inner updates only change the copy, never the shared weights.",
            "The shared weights move by metaLR times the mean of the recorded gaps.",
        ],
        correctness:
            "For a task with adapted weights phi and shared weights theta, Reptile applies theta <- theta + epsilon (mean(phi) - theta). Expanding the update shows it is a first-order approximation of the MAML gradient when the inner problem is solved to a stationary point: at that point the derivative of the inner loss vanishes, so the second-order term drops out and the remaining gradient is proportional to (phi - theta). This is why Reptile matches MAML's fixed point while needing only first-order gradients.",
        complexityRationale:
            "Every task performs innerSteps gradient evaluations over its points, and there are tasks times meta-iterations of them, giving the product bound. The shared parameters and one adapted copy are the only persistent storage beyond the plotted points.",
        uses: [
            "Few-shot regression and classification with a shared initialization",
            "Fast adaptation of control policies to new environments",
            "Pretraining that transfers with only a handful of gradient steps",
        ],
        references: [
            "Nichol, Achiam, and Schulman, On First-Order Meta-Learning Algorithms, 2018",
            "Finn, Abbeel, and Levine, Model-Agnostic Meta-Learning, ICML 2017",
        ],
        workedExample:
            "On the OR, AND, and XOR tasks the shared weights start random. The OR and AND adaptations pull the bias up while XOR pushes one weight in each direction, so the averaged gap mostly raises the bias. After a few meta-iterations the initialization predicts OR and AND almost perfectly after one inner step, while XOR stays hard because no linear rule separates it.",
    },
    id: "reptile-meta-learning",
    name: "Reptile Meta-Learning",
    category: "ml-ai",
    complexity: {
        time: "O(meta-iterations * tasks * inner-steps * points)",
        space: "O(parameters + points)",
    },
    defaultInput: {
        tasks: [
            {
                points: [
                    [0, 0],
                    [0, 1],
                    [1, 0],
                    [1, 1],
                ],
                labels: [-1, 1, 1, 1],
            },
            {
                points: [
                    [0, 0],
                    [0, 1],
                    [1, 0],
                    [1, 1],
                ],
                labels: [-1, -1, -1, 1],
            },
            {
                points: [
                    [0, 0],
                    [0, 1],
                    [1, 0],
                    [1, 1],
                ],
                labels: [-1, 1, 1, -1],
            },
        ],
        innerSteps: 3,
        metaIterations: 3,
        innerLR: 0.05,
        metaLR: 0.5,
        seed: 7,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the shared weights from a seeded start",
        "for each meta-iteration",
        "for each task",
        "adapt a copy of the weights with inner gradient steps",
        "measure the gap between adapted and shared weights",
        "move the shared weights toward the mean adapted weights",
        "done: report the meta-learned initialization",
    ],
};

export default module;
