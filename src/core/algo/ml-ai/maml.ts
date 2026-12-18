/**
 * maml.ts - Model-Agnostic Meta-Learning (MAML)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MAML looks for an initialization that can adapt quickly. For each task it
 * takes one or more inner gradient steps from the shared parameter, evaluates
 * the task loss at the adapted parameter, and then differentiates that loss
 * with respect to the original parameter. The averaged meta-gradient updates
 * the shared initialization. The demo uses quadratic tasks, where the inner
 * step and the meta-gradient have closed forms, so every number is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(metaSteps * tasks)
 *   Space: O(tasks) per step for the adapted parameters and gradients
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The top row shows task targets.
 *   - The middle row shows each task's adapted parameter.
 *   - The bottom row shows the shared meta parameter.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MamlInput {
    tasks?: number[];
    metaInit?: number;
    innerLr?: number;
    outerLr?: number;
    metaSteps?: number;
}

function node(
    id: string,
    label: string,
    value: number,
    x: number,
    y: number,
    state: EntityState,
): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value,
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { row: y },
    };
}

function makeEntities(tasks: number[], adapted: number[], w: number): VisualEntity[] {
    const entities: VisualEntity[] = tasks.map((target, i) =>
        node(`task-${i}`, `t ${target}`, target, target, 0, "visited"),
    );
    adapted.forEach((value, i) => {
        entities.push(
            node(`adapted-${i}`, `w' ${value.toFixed(3)}`, value, value, 0.5, "comparing"),
        );
    });
    entities.push(node("meta", `w ${w.toFixed(3)}`, w, w, 1, "active"));
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MamlInput | null) ?? {};
    const targets = Array.isArray(task.tasks) && task.tasks.length > 0 ? task.tasks : [1, 2, 4];
    let w = typeof task.metaInit === "number" ? task.metaInit : 0;
    const innerLr = typeof task.innerLr === "number" ? task.innerLr : 0.1;
    const outerLr = typeof task.outerLr === "number" ? task.outerLr : 0.2;
    const metaSteps =
        typeof task.metaSteps === "number" ? Math.max(1, Math.floor(task.metaSteps)) : 5;
    const base = { tasks: targets, innerLr, outerLr };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(targets, [], w),
        edges: [],
        description: `MAML with meta-parameter ${w.toFixed(3)}, inner rate ${innerLr}, outer rate ${outerLr}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...base, metaStep: 0, w },
    };
    step += 1;

    for (let k = 1; k <= metaSteps; k += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(targets, [], w),
            edges: [],
            description: `Meta-iteration ${k}: adapting from w = ${w.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { ...base, metaStep: k, w },
        };
        step += 1;

        const innerGrads = targets.map((target) => 2 * (w - target));
        yield {
            stepNumber: step,
            entities: makeEntities(targets, [], w),
            edges: [],
            description: `Inner gradients: ${innerGrads.map((g) => g.toFixed(3)).join(", ")}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { ...base, metaStep: k, w, innerGrads },
        };
        step += 1;

        const adapted = targets.map((target, i) => w - innerLr * (innerGrads[i] ?? 0));
        yield {
            stepNumber: step,
            entities: makeEntities(targets, adapted, w),
            edges: [],
            description: `Adapted parameters: ${adapted.map((v) => v.toFixed(3)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { ...base, metaStep: k, w, innerGrads, adapted },
        };
        step += 1;

        const losses = targets.map((target, i) => (adapted[i]! - target) ** 2);
        yield {
            stepNumber: step,
            entities: makeEntities(targets, adapted, w),
            edges: [],
            description: `Task losses at the adapted parameters: ${losses.map((v) => v.toFixed(4)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { ...base, metaStep: k, w, adapted, losses },
        };
        step += 1;

        const metaGrads = targets.map(
            (target, i) => 2 * (adapted[i]! - target) * (1 - 2 * innerLr),
        );
        yield {
            stepNumber: step,
            entities: makeEntities(targets, adapted, w),
            edges: [],
            description: `Meta-gradients through the inner step: ${metaGrads.map((g) => g.toFixed(3)).join(", ")}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { ...base, metaStep: k, w, adapted, losses, metaGrads },
        };
        step += 1;

        const meanGrad = metaGrads.reduce((sum, g) => sum + g, 0) / (metaGrads.length || 1);
        yield {
            stepNumber: step,
            entities: makeEntities(targets, adapted, w),
            edges: [],
            description: `Average meta-gradient: ${meanGrad.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { ...base, metaStep: k, w, adapted, losses, metaGrads, meanGrad },
        };
        step += 1;

        w -= outerLr * meanGrad;
        yield {
            stepNumber: step,
            entities: makeEntities(targets, adapted, w),
            edges: [],
            description: `Outer update moved the meta-parameter to ${w.toFixed(5)}.`,
            codeLineNumber: 7,
            layout: "point",
            meta: { ...base, metaStep: k, w, adapted, losses, metaGrads, meanGrad },
        };
        step += 1;
    }

    const finalLosses = targets.map((target) => (w - target) ** 2);
    const meanLoss = finalLosses.reduce((sum, value) => sum + value, 0) / (finalLosses.length || 1);
    yield {
        stepNumber: step,
        entities: makeEntities(targets, [], w),
        edges: [],
        description: `Done: meta-parameter ${w.toFixed(5)} with mean task loss ${meanLoss.toFixed(5)}.`,
        codeLineNumber: 8,
        layout: "point",
        meta: { ...base, metaStep: metaSteps, w, meanLoss, complete: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordinary training finds one parameter that works well on average. MAML instead finds a parameter that is easy to fine-tune: it simulates a small gradient step on each task, checks how good the result is, and moves the starting point so those quick adaptations do better. The update flows through the inner step, so the initialization is shaped by how it adapts, not just by its own loss.",
        invariants: [
            "Each adapted parameter is one inner gradient step away from the shared parameter.",
            "The meta-gradient is the derivative of the adapted loss with respect to the shared parameter, not the adapted one.",
            "For quadratic tasks the meta-gradient equals 2 (w' - t)(1 - 2 alpha).",
        ],
        correctness:
            "Let L_i(w) = (w - t_i)^2 and w_i' = w - alpha L_i'(w). By the chain rule, d/dw L_i(w_i') = L_i'(w_i') * dw_i'/dw = 2(w_i' - t_i)(1 - 2 alpha). Averaging over tasks gives the meta-gradient, and the outer step is gradient descent on the meta-objective. The test checks this closed form against a finite difference of the composed loss.",
        complexityRationale:
            "Each meta-iteration evaluates one inner step and one meta-gradient per task, so time is O(metaSteps * tasks). Only the current adapted values and gradients are kept per step, O(tasks) space.",
        uses: [
            "Few-shot classification and regression",
            "Fast adaptation in robot control",
            "Personalization where each user is a task",
        ],
        references: [
            "Finn, Abbeel and Levine, Model-Agnostic Meta-Learning for Fast Adaptation of Deep Networks, ICML 2017",
            "Nichol, Achiam and Schulman, On First-Order Meta-Learning Algorithms, 2018",
        ],
        workedExample:
            "With tasks 1, 2, 4, w = 0, alpha = 0.1, beta = 0.2: inner gradients are -2, -4, -8, adapted parameters 0.2, 0.4, 0.8, and meta-gradients 2(0.2-1)(0.8) = -1.28, 2(0.4-2)(0.8) = -2.56, 2(0.8-4)(0.8) = -5.12. Their mean is -2.9867, so w becomes 0.5973.",
    },
    id: "maml",
    name: "MAML",
    category: "ml-ai",
    complexity: { time: "O(metaSteps * tasks)", space: "O(tasks)" },
    defaultInput: { tasks: [1, 2, 4], metaInit: 0, innerLr: 0.1, outerLr: 0.2, metaSteps: 5 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the shared meta-parameter w and the task distribution",
        "for each meta-iteration",
        "for each task: compute the inner gradient of its loss at w",
        "adapt a task-specific parameter with one inner gradient step",
        "evaluate the task loss at the adapted parameter",
        "differentiate through the inner step to get the meta-gradient",
        "average the meta-gradients across tasks",
        "update the shared parameter with the outer learning rate",
        "done: report the meta-parameter and mean task loss",
    ],
};

export default module;
