/**
 * learning-without-forgetting.ts - LwF Continual Learning by Distillation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Learning without Forgetting (LwF) trains a model on a new task while asking
 * it to keep its old answers. The old model is frozen, and for every new-task
 * example its softened outputs become a teacher distribution. The new model
 * minimizes the new-task cross-entropy plus a distillation term that measures
 * how far its softened outputs drift from the teacher. No old data is needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * examples * classes^2)
 *   Space: O(classes * features) for the two linear models
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Three bars show cross-entropy, distillation, and their weighted total.
 *   - The bar for the term being computed turns active.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Example {
    x: [number, number];
    y: number;
}

interface LwfInput {
    oldData?: Example[];
    newData?: Example[];
    oldSteps?: number;
    steps?: number;
    learningRate?: number;
    lambda?: number;
    temperature?: number;
}

type Model = { w: number[][]; b: number[] };

function softmax(z: number[]): number[] {
    const max = Math.max(...z);
    const exps = z.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

function logits(model: Model, x: [number, number]): number[] {
    return model.w.map((row, index) => row[0]! * x[0] + row[1]! * x[1] + model.b[index]!);
}

function cloneModel(model: Model): Model {
    return { w: model.w.map((row) => [...row]), b: [...model.b] };
}

function accuracy(model: Model, data: Example[]): number {
    if (data.length === 0) {
        return 0;
    }
    let correct = 0;
    for (const example of data) {
        const z = logits(model, example.x);
        if ((z[0]! >= z[1]! ? 0 : 1) === example.y) {
            correct += 1;
        }
    }
    return correct / data.length;
}

/** Train a two-class softmax model with full-batch gradient descent. */
function train(model: Model, data: Example[], steps: number, learningRate: number): Model {
    const next = cloneModel(model);
    if (data.length === 0) {
        return next;
    }
    for (let step = 0; step < steps; step += 1) {
        const gradW = [
            [0, 0],
            [0, 0],
        ];
        const gradB = [0, 0];
        for (const example of data) {
            const z = logits(next, example.x);
            const p = softmax(z);
            for (let c = 0; c < 2; c += 1) {
                const g = p[c]! - (example.y === c ? 1 : 0);
                gradW[c]![0]! += g * example.x[0];
                gradW[c]![1]! += g * example.x[1];
                gradB[c]! += g;
            }
        }
        for (let c = 0; c < 2; c += 1) {
            const row = next.w[c]!;
            for (let f = 0; f < 2; f += 1) {
                row[f] = row[f]! - (learningRate * gradW[c]![f]!) / data.length;
            }
            next.b[c] = next.b[c]! - (learningRate * gradB[c]!) / data.length;
        }
    }
    return next;
}

function flatten(model: Model): number[] {
    return [
        model.w[0]![0]!,
        model.w[0]![1]!,
        model.b[0]!,
        model.w[1]![0]!,
        model.w[1]![1]!,
        model.b[1]!,
    ];
}

function makeBars(ce: number, kd: number, total: number, active: number): VisualEntity[] {
    const values = [ce, kd, total];
    const labels = ["CE", "KD", "total"];
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === active) {
            state = "active";
        } else if (index === 2) {
            state = "sorted";
        }
        return {
            id: `bar-${index}`,
            type: "bar",
            label: `${labels[index]} ${value.toFixed(3)}`,
            value,
            state,
            x: index * 90,
            y: 0,
            width: 64,
            height: Math.abs(value) * 60 + 4,
            metadata: { index, term: labels[index]! },
        };
    });
}

/** The LwF generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LwfInput | null) ?? {};
    const oldData: Example[] = task.oldData ?? [
        { x: [-1, -1], y: 0 },
        { x: [-1.2, -0.8], y: 0 },
        { x: [-0.8, -1.2], y: 0 },
        { x: [1, 1], y: 1 },
        { x: [1.2, 0.8], y: 1 },
        { x: [0.8, 1.2], y: 1 },
    ];
    const newData: Example[] = task.newData ?? [
        { x: [-1, 1], y: 0 },
        { x: [-0.8, 1.2], y: 0 },
        { x: [-1.2, 0.8], y: 0 },
        { x: [1, -1], y: 1 },
        { x: [0.8, -1.2], y: 1 },
        { x: [1.2, -0.8], y: 1 },
    ];
    // shortcut: training steps capped at 200 to bound the frame count, raise for longer runs
    const oldSteps = Math.min(
        200,
        Math.max(0, typeof task.oldSteps === "number" ? Math.floor(task.oldSteps) : 20),
    );
    const steps = Math.min(
        200,
        Math.max(1, typeof task.steps === "number" ? Math.floor(task.steps) : 15),
    );
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.5;
    const lambda = typeof task.lambda === "number" ? task.lambda : 1;
    const temperature =
        typeof task.temperature === "number" && task.temperature > 0 ? task.temperature : 2;

    const zero: Model = {
        w: [
            [0, 0],
            [0, 0],
        ],
        b: [0, 0],
    };
    const oldModel = train(zero, oldData, oldSteps, learningRate);
    // Empty data leaves the denominator at zero; keep the averages finite.
    const newCount = Math.max(1, newData.length);
    let model = cloneModel(oldModel);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(0, 0, 0, -1),
        edges: [],
        description: `Old-task model trained: accuracy ${(accuracy(oldModel, oldData) * 100).toFixed(1)} percent on old data.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { oldModel: flatten(oldModel), oldAccuracy: accuracy(oldModel, oldData) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(0, 0, 0, -1),
        edges: [],
        description: `Initialize the new model from the old weights ${flatten(oldModel)
            .map((value) => value.toFixed(3))
            .join(", ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { params: flatten(model), oldModel: flatten(oldModel), temperature, lambda },
    };
    step += 1;

    for (let round = 0; round < steps; round += 1) {
        const gradW = [
            [0, 0],
            [0, 0],
        ];
        const gradB = [0, 0];
        let ce = 0;
        let kd = 0;
        const teacherFirst: number[] = [];
        for (const example of newData) {
            const z = logits(model, example.x);
            const p = softmax(z);
            ce += -Math.log(Math.max(1e-12, p[example.y]!));
            const oldZ = logits(oldModel, example.x);
            const teacher = softmax(oldZ.map((value) => value / temperature));
            const student = softmax(z.map((value) => value / temperature));
            if (teacherFirst.length === 0) {
                teacherFirst.push(...teacher);
            }
            for (let c = 0; c < 2; c += 1) {
                kd +=
                    temperature *
                    temperature *
                    teacher[c]! *
                    (Math.log(Math.max(1e-12, teacher[c]!)) -
                        Math.log(Math.max(1e-12, student[c]!)));
                const gCe = p[c]! - (example.y === c ? 1 : 0);
                const gKd = temperature * (student[c]! - teacher[c]!);
                gradW[c]![0]! += gCe * example.x[0];
                gradW[c]![1]! += gCe * example.x[1];
                gradB[c]! += gCe;
                gradW[c]![0]! += lambda * gKd * example.x[0];
                gradW[c]![1]! += lambda * gKd * example.x[1];
                gradB[c]! += lambda * gKd;
            }
        }
        ce /= newCount;
        kd /= newCount;
        const total = ce + lambda * kd;

        yield {
            stepNumber: step,
            entities: makeBars(ce, kd, total, -1),
            edges: [],
            description: `Training step ${round + 1} of ${steps}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { params: flatten(model), round, ce, kd, total },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(ce, kd, total, 0),
            edges: [],
            description: `New-task cross-entropy is ${ce.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { params: flatten(model), ce, kd, total },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(ce, kd, total, 1),
            edges: [],
            description: `Frozen teacher for the first example is [${teacherFirst.map((value) => value.toFixed(3)).join(", ")}] at temperature ${temperature}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { params: flatten(model), teacher: teacherFirst, temperature },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(ce, kd, total, 1),
            edges: [],
            description: `Distillation loss is ${kd.toFixed(4)}; total is ${total.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { params: flatten(model), ce, kd, total, lambda },
        };
        step += 1;

        for (const [c, f] of [
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
        ] as Array<[number, number]>) {
            const row = model.w[c]!;
            row[f] = row[f]! - (learningRate * gradW[c]![f]!) / newCount;
        }
        model.b[0] = model.b[0]! - (learningRate * gradB[0]!) / newCount;
        model.b[1] = model.b[1]! - (learningRate * gradB[1]!) / newCount;

        yield {
            stepNumber: step,
            entities: makeBars(ce, kd, total, 2),
            edges: [],
            description: `Gradient step applied; weights are now ${flatten(model)
                .map((value) => value.toFixed(3))
                .join(", ")}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { params: flatten(model), ce, kd, total },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(ce, kd, total, -1),
            edges: [],
            description: `Old-task accuracy ${(accuracy(model, oldData) * 100).toFixed(1)} percent, new-task accuracy ${(accuracy(model, newData) * 100).toFixed(1)} percent.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                params: flatten(model),
                oldAccuracy: accuracy(model, oldData),
                newAccuracy: accuracy(model, newData),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(0, 0, 0, -1),
        edges: [],
        description: `Done: old-task accuracy ${(accuracy(model, oldData) * 100).toFixed(1)} percent, new-task accuracy ${(accuracy(model, newData) * 100).toFixed(1)} percent.`,
        codeLineNumber: 4,
        layout: "array",
        meta: {
            params: flatten(model),
            oldAccuracy: accuracy(model, oldData),
            newAccuracy: accuracy(model, newData),
        },
    };
}

/** The LwF module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When a network moves to a new task, its old answers silently drift. LwF keeps a copy of the old network, runs it on the new inputs, and treats its softened outputs as targets. The new network must fit the new labels and still reproduce those targets, so the old decision function survives without storing a single old example.",
        invariants: [
            "The teacher model is frozen for the whole new-task phase.",
            "The distillation term is zero when the student's softened outputs equal the teacher's.",
            "Each update changes the student only; the teacher and the old data are untouched.",
        ],
        correctness:
            "The total objective is a sum of a convex cross-entropy in the student logits and a Kullback-Leibler term that is convex in the student's softmax outputs. Its gradient with respect to a logit is the cross-entropy residual plus lambda times T times the difference between the student and teacher probabilities at temperature T. Descending that gradient decreases the objective for a small enough learning rate, and the distillation term vanishes exactly when the student reproduces the teacher.",
        complexityRationale:
            "Every step evaluates both models on all new examples, and each evaluation costs O(classes * features) with classes fixed at two, so the time is O(steps * examples) up to constants. The two linear models hold O(classes * features) parameters and no old data is retained.",
        uses: [
            "Continual learning when old data cannot be stored",
            "Multi-domain adaptation of a single model",
            "On-device model updates under privacy constraints",
        ],
        references: [
            "Li and Hoiem, Learning without Forgetting, IEEE TPAMI 2017",
            "Hinton, Vinyals, and Dean, Distilling the Knowledge in a Neural Network, 2015",
        ],
        workedExample:
            "The old task separates points by the diagonal x + y, while the new task separates them by x - y. After one new-task step the student still matches the teacher at the start, so the distillation loss is exactly zero; as the new labels pull the boundary, the distillation term grows and opposes the drift.",
    },
    id: "learning-without-forgetting",
    name: "Learning without Forgetting",
    category: "ml-ai",
    complexity: { time: "O(steps * examples * classes^2)", space: "O(classes * features)" },
    defaultInput: {
        oldData: [
            { x: [-1, -1], y: 0 },
            { x: [-1.2, -0.8], y: 0 },
            { x: [-0.8, -1.2], y: 0 },
            { x: [1, 1], y: 1 },
            { x: [1.2, 0.8], y: 1 },
            { x: [0.8, 1.2], y: 1 },
        ],
        newData: [
            { x: [-1, 1], y: 0 },
            { x: [-0.8, 1.2], y: 0 },
            { x: [-1.2, 0.8], y: 0 },
            { x: [1, -1], y: 1 },
            { x: [0.8, -1.2], y: 1 },
            { x: [1.2, -0.8], y: 1 },
        ],
        oldSteps: 20,
        steps: 15,
        learningRate: 0.5,
        lambda: 1,
        temperature: 2,
    },
    visualType: "array",
    run,
    pseudocode: [
        "train the old-task model and freeze its soft targets",
        "initialize the new-task model from the old weights",
        "for each training step: compute cross-entropy, teacher targets, and distillation loss",
        "update the weights with the combined gradient",
        "track old and new accuracy; done: report both",
    ],
};

export default module;
