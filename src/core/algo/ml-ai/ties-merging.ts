/**
 * ties-merging.ts - TIES Merging
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TIES merges several fine-tuned models into one. Each fine-tune is written as
 * a task vector, the difference from the shared base weights. For every task
 * vector the smallest entries are trimmed away, a single sign is elected per
 * parameter by summing the surviving values, and only entries that agree with
 * that sign are averaged. The merged vector is then added back to the base
 * model. Trimming and sign election suppress the interference between tasks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * m + m * T log m) for T tasks and m parameters
 *   Space: O(T * m) for the task vectors and trimmed copies
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the base weights, rows 1..T the task vectors.
 *   - The next rows hold the trimmed vectors, the elected sign, and the merge.
 *   - The last row holds the final merged weights.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    base?: number[];
    tasks?: number[][];
    keepRatio?: number;
}

const BASE = [0.5, -1.2, 2.0, 0.3, -0.7, 1.1];
const TASKS = [
    [0.8, -0.2, 0.1, 0, -0.9, 0.4],
    [0.6, 0.3, -0.2, 0.05, -0.8, 0.2],
    [-0.5, 0.4, 0.15, 0.02, -0.6, 0.9],
];

interface CellSpec {
    id: string;
    label: string;
    value: number;
    state: EntityState;
    row: number;
    col: number;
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

function sanitize(values: unknown, fallback: number[]): number[] {
    if (!Array.isArray(values)) {
        return fallback;
    }
    const cleaned = values.map((value) => Number(value)).filter((value) => Number.isFinite(value));
    return cleaned.length > 0 ? cleaned : fallback;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const base = sanitize(task.base, BASE);
    const m = base.length;
    const rawTasks = Array.isArray(task.tasks) ? task.tasks : [];
    const tasks = rawTasks
        .map((vector) => sanitize(vector, []))
        .filter((vector) => vector.length === m);
    const taskVectors = tasks.length > 0 ? tasks : TASKS.map((vector) => vector.slice(0, m));
    const keepRatio =
        typeof task.keepRatio === "number" && task.keepRatio > 0 && task.keepRatio <= 1
            ? task.keepRatio
            : 0.5;
    const keep = Math.max(1, Math.ceil(keepRatio * m));
    const trimmed: number[][] = taskVectors.map(() => new Array<number>(m).fill(0));
    const signs = new Array<number>(m).fill(0);
    const merged = new Array<number>(m).fill(0);
    const final = new Array<number>(m).fill(0);
    let step = 0;

    const specs = (): CellSpec[] => {
        const cells: CellSpec[] = [];
        base.forEach((value, index) => {
            cells.push({
                id: `base-${index}`,
                label: `b${index}=${value.toFixed(2)}`,
                value,
                state: "idle",
                row: 0,
                col: index,
            });
        });
        taskVectors.forEach((vector, t) => {
            vector.forEach((value, index) => {
                cells.push({
                    id: `task-${t}-${index}`,
                    label: value.toFixed(2),
                    value,
                    state: "visited",
                    row: 1 + t,
                    col: index,
                });
            });
        });
        trimmed.forEach((vector, t) => {
            vector.forEach((value, index) => {
                cells.push({
                    id: `trim-${t}-${index}`,
                    label: value.toFixed(2),
                    value,
                    state: value === 0 ? "idle" : "highlight",
                    row: 1 + taskVectors.length + t,
                    col: index,
                });
            });
        });
        signs.forEach((value, index) => {
            cells.push({
                id: `sign-${index}`,
                label: value > 0 ? "+" : value < 0 ? "-" : "0",
                value,
                state: "pivot",
                row: 1 + 2 * taskVectors.length,
                col: index,
            });
        });
        merged.forEach((value, index) => {
            cells.push({
                id: `merged-${index}`,
                label: value.toFixed(3),
                value,
                state: "comparing",
                row: 2 + 2 * taskVectors.length,
                col: index,
            });
        });
        final.forEach((value, index) => {
            cells.push({
                id: `final-${index}`,
                label: value.toFixed(3),
                value,
                state: "sorted",
                row: 3 + 2 * taskVectors.length,
                col: index,
            });
        });
        return cells;
    };

    yield {
        stepNumber: step,
        entities: makeCells(specs()),
        edges: [],
        description: `Start from the base weights and ${taskVectors.length} task vectors over ${m} parameters.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { base, tasks: taskVectors, keepRatio },
    };
    step += 1;

    for (let t = 0; t < taskVectors.length; t += 1) {
        const order = taskVectors[t]!.map((value, index) => ({
            index,
            magnitude: Math.abs(value),
        })).sort((a, b) => b.magnitude - a.magnitude || a.index - b.index);
        const kept = new Set(order.slice(0, keep).map((entry) => entry.index));
        yield {
            stepNumber: step,
            entities: makeCells(specs()),
            edges: [],
            description: `Task ${t + 1}: keep the ${keep} largest entries by magnitude.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { task: t, keep, kept: [...kept] },
        };
        step += 1;

        taskVectors[t]!.forEach((value, index) => {
            trimmed[t]![index] = kept.has(index) ? value : 0;
        });
        yield {
            stepNumber: step,
            entities: makeCells(specs()),
            edges: [],
            description: `Task ${t + 1}: reset the trimmed entries to zero.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { task: t, trimmed: trimmed[t] },
        };
        step += 1;
    }

    for (let index = 0; index < m; index += 1) {
        const total = trimmed.reduce((acc, vector) => acc + (vector[index] ?? 0), 0);
        yield {
            stepNumber: step,
            entities: makeCells(specs()),
            edges: [],
            description: `Parameter ${index}: the trimmed values sum to ${total.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { index, total },
        };
        step += 1;

        signs[index] = Math.sign(total);
        yield {
            stepNumber: step,
            entities: makeCells(specs()),
            edges: [],
            description: `Parameter ${index}: elect sign ${signs[index]! > 0 ? "+" : signs[index]! < 0 ? "-" : "0"}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { index, sign: signs[index] },
        };
        step += 1;
    }

    for (let index = 0; index < m; index += 1) {
        const agreeing: number[] = [];
        for (const vector of trimmed) {
            const value = vector[index] ?? 0;
            if (value !== 0 && Math.sign(value) === signs[index]) {
                agreeing.push(value);
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(specs()),
            edges: [],
            description: `Parameter ${index}: keep ${agreeing.length} entr${agreeing.length === 1 ? "y" : "ies"} that agree with the elected sign.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { index, agreeing },
        };
        step += 1;

        merged[index] =
            agreeing.length > 0
                ? agreeing.reduce((acc, value) => acc + value, 0) / agreeing.length
                : 0;
        yield {
            stepNumber: step,
            entities: makeCells(specs()),
            edges: [],
            description: `Parameter ${index}: average the survivors to ${merged[index]!.toFixed(3)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { index, merged: merged[index] },
        };
        step += 1;
    }

    for (let index = 0; index < m; index += 1) {
        final[index] = (base[index] ?? 0) + (merged[index] ?? 0);
    }
    yield {
        stepNumber: step,
        entities: makeCells(specs()),
        edges: [],
        description: `Add the merged vector to the base weights.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { merged, final },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(specs()),
        edges: [],
        description: `Done: the merged model weights are ${final.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { final },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Fine-tuning several models on different tasks produces several task vectors that often disagree in sign at the same parameter. Naively averaging them cancels real changes. TIES first removes tiny, noisy entries, then lets the tasks vote on one sign per parameter, and finally averages only the votes that agree. The result keeps the strong directions without letting one task overwrite another.",
        invariants: [
            "Each trimmed vector keeps at most the requested number of nonzero entries.",
            "Every surviving entry in the merged vector agrees with the elected sign.",
            "Parameters with no agreeing entries contribute zero to the merge.",
        ],
        correctness:
            "Trimming removes entries whose magnitude is below the per-task cutoff, which bounds the noise each task can inject. Summing the survivors and taking the sign of the sum is a plurality vote weighted by magnitude, so the elected direction is the one the tasks collectively support. Averaging only agreeing entries cannot introduce a sign conflict, and adding the merged vector to the base restores the shared starting point.",
        complexityRationale:
            "Sorting each of the T task vectors costs O(m log m) per task, so the trimming stage is O(T times m log m). The sign and merge stages scan m parameters against T vectors, which is O(T times m). All task vectors and trimmed copies are retained for display, giving O(T times m) space.",
        uses: [
            "Combining independently fine-tuned checkpoints",
            "Merging domain experts without retraining",
            "Reducing interference in multi-task weight averaging",
        ],
        references: [
            "Yadav et al., TIES-Merging: Resolving Interference When Merging Models, NeurIPS, 2023",
            "Ilharco et al., Editing Models with Task Arithmetic, ICLR, 2023",
        ],
        workedExample:
            "With base 1.0 at one parameter and trimmed task values 0.8, -0.2, 0.4, the sum is 1.0, the elected sign is positive, and the disagreeing -0.2 is dropped. The merged value is the average of 0.8 and 0.4, namely 0.6, so the final weight is 1.6.",
    },
    id: "ties-merging",
    name: "TIES Merging",
    category: "ml-ai",
    complexity: { time: "O(T * m log m)", space: "O(T * m)" },
    defaultInput: { base: BASE, tasks: TASKS, keepRatio: 0.5 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from the base model and a set of task vectors",
        "trim each task vector: keep the largest entries by magnitude",
        "reset the trimmed entries to zero",
        "for each parameter, sum the trimmed values across tasks",
        "elect the sign with the largest total magnitude",
        "keep only entries that agree with the elected sign",
        "average the surviving entries to form the merged vector",
        "add the merged vector to the base weights",
        "done: report the merged model",
    ],
};

export default module;
