/**
 * carlini-wagner-attack.ts - Carlini-Wagner L2 Adversarial Attack
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Carlini-Wagner attack searches for the smallest perturbation that makes
 * a classifier return a chosen target label. It reparameterizes the input as
 * x' = tanh(w), which keeps every candidate inside the valid box, and
 * minimizes
 *
 *   ||x' - x||^2 + c * max(0, max_{j != t} z_j - z_t + kappa),
 *
 * where z are the logits and kappa is the confidence margin. The first term
 * keeps the example close to the original and the second terms pushes the
 * target class ahead of its strongest competitor. Gradients flow through the
 * tanh, so plain gradient descent on w solves a smooth unconstrained problem.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * d^2) for d features with a dense classifier
 *   Space: O(steps d) for the recorded path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The original input is a pivot node and the current candidate is active.
 *   - Earlier iterates form a path of visited nodes joined by directed edges.
 *   - meta carries the logits, margin, loss, and L2 distance.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface AttackInput {
    x?: number[];
    target?: number;
    weights?: number[][];
    bias?: number[];
    c?: number;
    kappa?: number;
    lr?: number;
    steps?: number;
}

function logits(weights: number[][], bias: number[], point: number[]): number[] {
    return weights.map(
        (row, i) =>
            (bias[i] ?? 0) + row.reduce((sum, value, j) => sum + value * (point[j] ?? 0), 0),
    );
}

function distance(a: number[], b: number[]): number {
    return Math.sqrt(a.reduce((sum, value, i) => sum + (value - (b[i] ?? 0)) ** 2, 0));
}

function makeEntities(
    original: number[],
    path: number[][],
    states: Map<number, EntityState>,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [
        {
            id: "original",
            type: "node",
            label: "x",
            value: [original[0] ?? 0, original[1] ?? 0],
            state: "pivot",
            x: original[0] ?? 0,
            y: original[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { original: true },
        },
    ];
    const edges: VisualEdge[] = [];
    path.forEach((point, index) => {
        entities.push({
            id: `adv-${index}`,
            type: "node",
            label: index === path.length - 1 ? "x'" : String(index),
            value: [point[0] ?? 0, point[1] ?? 0],
            state: states.get(index) ?? "visited",
            x: point[0] ?? 0,
            y: point[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { step: index, x0: point[0] ?? 0, x1: point[1] ?? 0 },
        });
        if (index > 0) {
            edges.push({
                id: `step-${index}`,
                sourceId: `adv-${index - 1}`,
                targetId: `adv-${index}`,
                label: "",
                state: "path",
                directed: true,
            });
        }
    });
    return { entities, edges };
}

/** The Carlini-Wagner generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AttackInput | null) ?? {};
    const original = (task.x ?? [0.5, 0.2]).slice();
    const target = typeof task.target === "number" ? task.target : 1;
    const weights = task.weights ?? [
        [1.0, 0.5],
        [-0.5, 1.0],
    ];
    const bias = task.bias ?? [0, 0];
    const c = typeof task.c === "number" ? task.c : 1;
    const kappa = typeof task.kappa === "number" ? task.kappa : 0.1;
    const lr = typeof task.lr === "number" ? task.lr : 0.2;
    const steps = Number.isFinite(task.steps)
        ? Math.max(1, Math.min(30, Math.floor(task.steps as number)))
        : 20;

    const w = original.map((value) => Math.atanh(Math.max(-0.999, Math.min(0.999, value))));
    const path: number[][] = [w.map((value) => Math.tanh(value))];
    let current = path[0] ?? original;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(original, path, new Map()).entities,
        edges: [],
        description: `Attack setup: move (${original[0]}, ${original[1]}) to target class ${target} with margin ${kappa}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { original: [...original], target, distance: 0, margin: 0, loss: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(original, path, new Map([[0, "active"]])).entities,
        edges: [],
        description: `Reparameterize with x' = tanh(w); w starts at (${w[0]?.toFixed(3)}, ${w[1]?.toFixed(3)}).`,
        codeLineNumber: 1,
        layout: "point",
        meta: { original: [...original], target, distance: 0, margin: 0, loss: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(original, path, new Map()).entities,
        edges: [],
        description: `Run up to ${steps} gradient steps on the unconstrained variable w.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { original: [...original], target, distance: 0, margin: 0, loss: 0 },
    };
    step += 1;

    let done = false;
    for (let t = 0; t < steps; t += 1) {
        const z = logits(weights, bias, current);
        let competitor = target === 0 ? 1 : 0;
        for (let j = 0; j < z.length; j += 1) {
            if (j !== target && (z[j] ?? -Infinity) > (z[competitor] ?? -Infinity)) competitor = j;
        }
        const margin = (z[competitor] ?? 0) - (z[target] ?? 0) + kappa;
        const penalty = Math.max(0, margin);
        const loss = distance(current, original) ** 2 + c * penalty;

        if (t === 0) {
            yield {
                stepNumber: step,
                entities: makeEntities(original, path, new Map()).entities,
                edges: [],
                description: `Logits (${z.map((value) => value.toFixed(3)).join(", ")}); class ${competitor} is the strongest competitor.`,
                codeLineNumber: 3,
                layout: "point",
                meta: {
                    original: [...original],
                    target,
                    logits: [...z],
                    competitor,
                    distance: distance(current, original),
                    margin,
                    loss,
                },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeEntities(original, path, new Map([[path.length - 1, "active"]])).entities,
            edges: makeEntities(original, path, new Map()).edges,
            description: `Step ${t + 1}: distance ${distance(current, original).toFixed(4)}, margin ${margin.toFixed(4)}, loss ${loss.toFixed(5)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: {
                original: [...original],
                target,
                logits: [...z],
                competitor,
                distance: distance(current, original),
                margin,
                loss,
            },
        };
        step += 1;

        const gradientX = current.map(
            (value, i) =>
                2 * (value - (original[i] ?? 0)) +
                (penalty > 0
                    ? c * ((weights[competitor]?.[i] ?? 0) - (weights[target]?.[i] ?? 0))
                    : 0),
        );
        const gradientW = gradientX.map((value, i) => value * (1 - (current[i] ?? 0) ** 2));
        for (let i = 0; i < w.length; i += 1) w[i] = (w[i] ?? 0) - lr * (gradientW[i] ?? 0);
        current = w.map((value) => Math.tanh(value));
        path.push(current);

        yield {
            stepNumber: step,
            entities: makeEntities(original, path, new Map([[path.length - 1, "active"]])).entities,
            edges: makeEntities(original, path, new Map()).edges,
            description: `Step ${t + 1}: updated x' to (${current[0]?.toFixed(4)}, ${current[1]?.toFixed(4)}).`,
            codeLineNumber: 5,
            layout: "point",
            meta: {
                original: [...original],
                target,
                distance: distance(current, original),
                margin,
                loss,
            },
        };
        step += 1;

        const zNew = logits(weights, bias, current);
        let best = target === 0 ? 1 : 0;
        for (let j = 0; j < zNew.length; j += 1) {
            if (j !== target && (zNew[j] ?? -Infinity) > (zNew[best] ?? -Infinity)) best = j;
        }
        if ((zNew[target] ?? 0) > (zNew[best] ?? 0) && !done) {
            done = true;
            yield {
                stepNumber: step,
                entities: makeEntities(original, path, new Map([[path.length - 1, "sorted"]]))
                    .entities,
                edges: makeEntities(original, path, new Map()).edges,
                description: `Target class ${target} now beats class ${best}: ${(zNew[target] ?? 0).toFixed(3)} versus ${(zNew[best] ?? 0).toFixed(3)}.`,
                codeLineNumber: 6,
                layout: "point",
                meta: {
                    original: [...original],
                    target,
                    logits: [...zNew],
                    competitor: best,
                    distance: distance(current, original),
                    margin: (zNew[best] ?? 0) - (zNew[target] ?? 0) + kappa,
                    success: true,
                },
            };
            step += 1;
            break;
        }
    }

    const zFinal = logits(weights, bias, current);
    yield {
        stepNumber: step,
        entities: makeEntities(
            original,
            path,
            new Map([[path.length - 1, done ? "sorted" : "active"]]),
        ).entities,
        edges: makeEntities(original, path, new Map()).edges,
        description: `Done: x' = (${current[0]?.toFixed(4)}, ${current[1]?.toFixed(4)}), L2 distance ${distance(current, original).toFixed(4)}, logits (${zFinal.map((value) => value.toFixed(3)).join(", ")}).`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            original: [...original],
            target,
            xAdv: [...current],
            logits: [...zFinal],
            distance: distance(current, original),
            success: done,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An adversarial example is a tiny change to an input that flips a model's answer. Rather than searching over pixel edits, the Carlini-Wagner attack asks a continuous question: which point near the original makes the target class score highest? Reparameterizing through tanh keeps the candidate in the valid range, and the loss trades closeness against how far the target lags its competitor.",
        invariants: [
            "The candidate x' = tanh(w) always lies strictly inside the open box.",
            "The loss is the squared L2 distance plus a nonnegative margin penalty.",
            "When the margin is already negative the gradient comes only from the distance term.",
        ],
        correctness:
            "Each step is gradient descent on a smooth objective, so for a small enough learning rate the loss cannot increase. The margin penalty is zero exactly when the target beats every other class by kappa, so a zero-penalty point with small distance is a certified successful attack. Because tanh maps the real line onto the box, the constrained problem is solved exactly as an unconstrained one, and the reported distance is the true L2 norm of the perturbation.",
        complexityRationale:
            "One step evaluates the classifier, which costs O(d^2) for a dense d-feature model, and updates d coordinates, so all steps cost O(steps * d^2). Keeping the iterate path costs O(steps d) space.",
        uses: [
            "Measuring how robust a classifier is to small perturbations",
            "Generating adversarial training examples",
            "Comparing defenses with an optimization-based rather than a one-shot attack",
        ],
        references: [
            "Carlini and Wagner, Towards Evaluating the Robustness of Neural Networks, 2017",
            "Szegedy et al., Intriguing Properties of Neural Networks, 2014",
            "Goodfellow, Shlens, and Szegedy, Explaining and Harnessing Adversarial Examples, 2015",
        ],
        workedExample:
            "With weights [[1, 0.5], [-0.5, 1]] and no bias, the original (0.5, 0.2) has logits (0.6, -0.05), so class 0 wins. To reach class 1 the attack must move along the direction (-1.5, 0.5). The loss balances that move against its squared length, and each gradient step nudges x' until class 1 overtakes class 0.",
    },
    id: "carlini-wagner-attack",
    name: "Carlini-Wagner Attack",
    category: "ml-ai",
    complexity: { time: "O(steps * d^2)", space: "O(steps d)" },
    defaultInput: {
        x: [0.5, 0.2],
        target: 1,
        weights: [
            [1.0, 0.5],
            [-0.5, 1.0],
        ],
        bias: [0, 0],
        c: 1,
        kappa: 0.1,
        lr: 0.2,
        steps: 20,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the input x, the target class, and the classifier weights",
        "reparameterize with x' = tanh(w), starting from w = atanh(x)",
        "for each optimization step",
        "compute the logits of x' and the strongest competing class",
        "form the loss: squared distance plus c times the margin penalty",
        "take a gradient step on w",
        "stop when the target class wins by the margin kappa",
        "done: report x' and its L2 distance from x",
    ],
};

export default module;
