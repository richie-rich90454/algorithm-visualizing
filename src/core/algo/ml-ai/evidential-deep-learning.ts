/**
 * evidential-deep-learning.ts - Evidential Classification with a Dirichlet Prior
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Instead of a single softmax probability, an evidential classifier outputs
 * evidence for each class. Adding one turns the evidence into the parameters
 * of a Dirichlet distribution, whose mean gives the belief masses and whose
 * total mass gives the uncertainty. Training moves the logits by the gradient
 * of a loss that rewards correct beliefs and punishes high uncertainty, so the
 * model learns to say "I do not know" on ambiguous inputs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * classes) per update
 *   Space: O(classes) for the logits and derived quantities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid cells show each class's logit, evidence, and belief mass.
 *   - Bars show the per-class gradient at the update step.
 *   - meta carries the Dirichlet parameters and the uncertainty per frame.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface EvidentialInput {
    classes?: number;
    targetClass?: number;
    lr?: number;
    epochs?: number;
}

interface Snapshot {
    logits: number[];
    evidence: number[];
    alpha: number[];
    belief: number[];
    uncertainty: number;
    loss: number;
}

function snapshot(logits: number[], target: number[]): Snapshot {
    const k = logits.length;
    const evidence = logits.map((z) => Math.exp(z));
    const alpha = evidence.map((e) => e + 1);
    const S = alpha.reduce((acc, a) => acc + a, 0);
    const belief = evidence.map((e) => e / S);
    const uncertainty = k / S;
    let loss = uncertainty;
    for (let i = 0; i < k; i += 1) {
        loss += (belief[i]! - target[i]!) ** 2;
    }
    return { logits: logits.slice(), evidence, alpha, belief, uncertainty, loss };
}

function cells(snap: Snapshot, active: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const columns = [
        { key: "logit", values: snap.logits },
        { key: "evidence", values: snap.evidence },
        { key: "belief", values: snap.belief },
    ];
    columns.forEach((column, col) => {
        column.values.forEach((value, row) => {
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: `${column.key} ${value.toFixed(4)}`,
                value,
                state: row === active ? "highlight" : column.key === "belief" ? "active" : "idle",
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, role: column.key, value },
            });
        });
    });
    return entities;
}

function metaOf(snap: Snapshot, epoch: number): Record<string, MetaValue> {
    return {
        logits: [...snap.logits],
        evidence: [...snap.evidence],
        alpha: [...snap.alpha],
        belief: [...snap.belief],
        uncertainty: snap.uncertainty,
        loss: snap.loss,
        epoch,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EvidentialInput | null) ?? {};
    const k = Math.max(2, Math.min(6, Math.floor(Number(task.classes ?? 3)) || 3));
    const targetClass = Math.max(0, Math.min(k - 1, Math.floor(Number(task.targetClass ?? 1)) || 0));
    const lr = typeof task.lr === "number" ? task.lr : 0.15;
    const epochs = Math.max(1, Math.min(30, Math.floor(Number(task.epochs ?? 8)) || 8));
    const target = Array.from({ length: k }, (_value, i) => (i === targetClass ? 1 : 0));
    const logits = new Array<number>(k).fill(0);

    let step = 0;
    let current = snapshot(logits, target);

    yield {
        stepNumber: step,
        entities: cells(current, -1),
        edges: [],
        description: `Initialized ${k} class logits to zero: equal beliefs ${(1 / k).toFixed(3)} and uncertainty ${current.uncertainty.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: metaOf(current, 0),
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: cells(current, -1),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs} begins with loss ${current.loss.toFixed(5)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: metaOf(current, epoch + 1),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: cells(current, -1),
            edges: [],
            description: `Evidence ${current.evidence.map((e) => e.toFixed(4)).join(", ")} and Dirichlet parameters ${current.alpha.map((a) => a.toFixed(4)).join(", ")}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: metaOf(current, epoch + 1),
        };
        step += 1;

        const S = current.alpha.reduce((acc, a) => acc + a, 0);
        yield {
            stepNumber: step,
            entities: cells(current, -1),
            edges: [],
            description: `Total mass ${S.toFixed(4)}: beliefs ${current.belief.map((b) => b.toFixed(4)).join(", ")}, uncertainty ${current.uncertainty.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: metaOf(current, epoch + 1),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: cells(current, targetClass),
            edges: [],
            description: `Evidential loss ${current.loss.toFixed(6)} = uncertainty plus squared belief error for target class ${targetClass}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: metaOf(current, epoch + 1),
        };
        step += 1;

        const c = current.belief.reduce((acc, b, i) => acc + (b - target[i]!) * b, 0);
        const gradient = current.logits.map((_z, j) => {
            const e = current.evidence[j] ?? 0;
            const b = current.belief[j] ?? 0;
            return (e / S) * (2 * (b - (target[j] ?? 0)) - 2 * c - current.uncertainty);
        });
        for (let j = 0; j < k; j += 1) {
            logits[j] = Math.max(-15, Math.min(15, (logits[j] ?? 0) - lr * (gradient[j] ?? 0)));
        }
        yield {
            stepNumber: step,
            entities: gradient.map((value, index) => ({
                id: `grad-${index}`,
                type: "cell" as const,
                label: `grad[${index}]=${value.toFixed(4)}`,
                value,
                state: index === targetClass ? ("highlight" as const) : ("idle" as const),
                x: 0,
                y: index,
                width: 0,
                height: 0,
                metadata: { row: index, col: 0, role: "gradient", value },
            })),
            edges: [],
            description: `Gradient ${gradient.map((g) => g.toFixed(4)).join(", ")} applied with learning rate ${lr}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { gradient, lr, ...metaOf(current, epoch + 1) },
        };
        step += 1;

        current = snapshot(logits, target);
        yield {
            stepNumber: step,
            entities: cells(current, targetClass),
            edges: [],
            description: `Recorded epoch ${epoch + 1}: loss ${current.loss.toFixed(6)}, uncertainty ${current.uncertainty.toFixed(4)}, beliefs ${current.belief.map((b) => b.toFixed(4)).join(", ")}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: metaOf(current, epoch + 1),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: cells(current, targetClass),
        edges: [],
        description: `Done: final beliefs ${current.belief.map((b) => b.toFixed(4)).join(", ")} with uncertainty ${current.uncertainty.toFixed(4)} and loss ${current.loss.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...metaOf(current, epochs), epochs, targetClass },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A softmax classifier always spreads its probability over the classes, even when it has never seen anything like the input. An evidential model instead collects support for each class and treats that support as the parameters of a Dirichlet distribution. The mean of the Dirichlet is the belief, and the amount of unseen mass left over is an explicit uncertainty that shrinks only as evidence arrives.",
        invariants: [
            "The Dirichlet parameters are the evidence plus one, so they are always greater than one.",
            "The belief masses are nonnegative and sum to one minus the uncertainty.",
            "The uncertainty equals the number of classes divided by the total Dirichlet mass.",
        ],
        correctness:
            "The belief vector is the mean of the Dirichlet distribution and the uncertainty is its remaining mass, so the decomposition belief plus uncertainty is an identity rather than an approximation. The loss is the uncertainty plus the squared distance between the belief and the one-hot target; the update is its exact gradient with respect to the logits, derived by the chain rule through evidence = exp(logit). Because the step follows the gradient of a smooth objective, the loss decreases for a sufficiently small learning rate, and the test verifies the closed-form update step for step.",
        complexityRationale:
            "Each epoch evaluates the evidence, beliefs, uncertainty, loss, and gradient over k classes in O(k) time, and stores only a handful of length-k vectors, so the total is O(epochs * k) time and O(k) space.",
        uses: [
            "Detecting out-of-distribution inputs in a deployed classifier",
            "Medical or safety-critical prediction where abstention matters",
            "Active learning, where high uncertainty selects the next label to request",
        ],
        references: [
            "Sensoy, Kaplan, and Kandemir, Evidential Deep Learning to Quantify Classification Uncertainty, 2018",
            "Josang, Subjective Logic, 2016",
        ],
        workedExample:
            "With three classes and zero logits, every evidence is one, each Dirichlet parameter is two, and the total mass is six. The beliefs are one third each and the uncertainty is three sixths, one half. After an epoch that favors class one, its evidence grows, its belief rises, and the uncertainty falls below one half.",
    },
    id: "evidential-deep-learning",
    name: "Evidential Classification (Dirichlet)",
    category: "ml-ai",
    complexity: { time: "O(epochs * classes)", space: "O(classes)" },
    defaultInput: { classes: 3, targetClass: 1, lr: 0.15, epochs: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the class logits to zero",
        "for each epoch",
        "convert the logits to evidence with the exponential and add one for the Dirichlet parameters",
        "compute the total evidence, the belief masses, and the uncertainty",
        "compute the evidential loss against the one-hot target",
        "compute the gradient of the loss and update the logits",
        "record the evidence, beliefs, uncertainty, and loss",
        "done: report the final beliefs and uncertainty",
    ],
};

export default module;
