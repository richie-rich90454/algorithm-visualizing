/**
 * counterfactual-explanation.ts - Counterfactual Explanation
 *
 * Given a query point, a linear model, and a desired prediction, find a nearby
 * point that the model scores close to the target. The search minimizes a
 * weighted sum of the squared prediction gap and the squared distance to the
 * query by gradient descent, so the explanation balances validity against
 * proximity.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Model score for a two-dimensional point. */
function score(point: number[], weights: number[], bias: number): number {
    return (weights[0] ?? 0) * (point[0] ?? 0) + (weights[1] ?? 0) * (point[1] ?? 0) + bias;
}

/** Squared Euclidean distance to the query point. */
function proximity(point: number[], query: number[]): number {
    const d0 = (point[0] ?? 0) - (query[0] ?? 0);
    const d1 = (point[1] ?? 0) - (query[1] ?? 0);
    return d0 * d0 + d1 * d1;
}

/** Build nodes for the query and every visited candidate, plus path edges. */
function makeView(
    path: number[][],
    query: number[],
    done: boolean,
): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const entities: VisualEntity[] = [
        {
            id: "query",
            type: "node",
            label: "query",
            value: [query[0] ?? 0, query[1] ?? 0],
            state: "pivot",
            x: query[0] ?? 0,
            y: query[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { role: "query", x0: query[0] ?? 0, x1: query[1] ?? 0 },
        },
    ];
    const edges: VisualEdge[] = [];
    path.forEach((point, index) => {
        let state: EntityState = "visited";
        if (index === path.length - 1) {
            state = done ? "sorted" : "active";
        }
        entities.push({
            id: `path-${index}`,
            type: "node",
            label: `${index}`,
            value: [point[0] ?? 0, point[1] ?? 0],
            state,
            x: point[0] ?? 0,
            y: point[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { role: "candidate", iteration: index, z0: point[0] ?? 0, z1: point[1] ?? 0 },
        });
        edges.push({
            id: `link-${index}`,
            sourceId: index === 0 ? "query" : `path-${index - 1}`,
            targetId: `path-${index}`,
            label: "",
            state: "path",
            directed: true,
        });
    });
    return { entities, edges };
}

/** The counterfactual explanation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            point?: number[];
            weights?: number[];
            bias?: number;
            target?: number;
            lambda?: number;
            lr?: number;
            iterations?: number;
        } | null) ?? {};
    const query: number[] = (task.point ?? [2, 2]).slice();
    const weights: number[] = (task.weights ?? [1, -1]).slice();
    const bias = typeof task.bias === "number" ? task.bias : 0;
    const target = typeof task.target === "number" ? task.target : 1;
    const lambda = typeof task.lambda === "number" ? task.lambda : 1;
    const lr = typeof task.lr === "number" ? task.lr : 0.1;
    const rawIterations = Math.floor(task.iterations ?? 12);
    const iterations = Math.min(
        1000,
        Math.max(1, Number.isFinite(rawIterations) ? rawIterations : 12),
    );

    const current: number[] = query.slice();
    const path: number[][] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeView(path, query, false).entities,
        edges: makeView(path, query, false).edges,
        description: `Starting at the query point (${query[0]}, ${query[1]}) with desired score ${target}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: {
            iteration: 0,
            score: score(query, weights, bias),
            distance: 0,
            loss: lambda * (score(query, weights, bias) - target) ** 2,
            z0: query[0] ?? 0,
            z1: query[1] ?? 0,
            target,
            converged: false,
        },
    };
    step += 1;

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const viewStart = makeView(path, query, false);
        const startScore = score(current, weights, bias);
        const startProximity = proximity(current, query);
        yield {
            stepNumber: step,
            entities: viewStart.entities,
            edges: viewStart.edges,
            description: `Iteration ${iteration + 1} begins at (${(current[0] ?? 0).toFixed(3)}, ${(current[1] ?? 0).toFixed(3)}).`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                iteration,
                score: startScore,
                distance: Math.sqrt(startProximity),
                loss: lambda * (startScore - target) ** 2 + startProximity,
                z0: current[0] ?? 0,
                z1: current[1] ?? 0,
                target,
                converged: Math.abs(startScore - target) < 1e-6,
            },
        };
        step += 1;

        const s = score(current, weights, bias);
        const proximityTerm = proximity(current, query);
        const objective = lambda * (s - target) ** 2 + proximityTerm;
        const viewScore = makeView(path, query, false);
        yield {
            stepNumber: step,
            entities: viewScore.entities,
            edges: viewScore.edges,
            description: `Score ${s.toFixed(4)}, proximity penalty ${proximityTerm.toFixed(4)}, combined loss ${objective.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                iteration,
                score: s,
                distance: Math.sqrt(proximityTerm),
                loss: objective,
                z0: current[0] ?? 0,
                z1: current[1] ?? 0,
                target,
                converged: Math.abs(s - target) < 1e-6,
            },
        };
        step += 1;

        const common = 2 * lambda * (s - target);
        const gradient = [
            common * (weights[0] ?? 0) + 2 * ((current[0] ?? 0) - (query[0] ?? 0)),
            common * (weights[1] ?? 0) + 2 * ((current[1] ?? 0) - (query[1] ?? 0)),
        ];
        current[0] = (current[0] ?? 0) - lr * (gradient[0] ?? 0);
        current[1] = (current[1] ?? 0) - lr * (gradient[1] ?? 0);
        path.push(current.slice());
        const viewMove = makeView(path, query, false);
        yield {
            stepNumber: step,
            entities: viewMove.entities,
            edges: viewMove.edges,
            description: `Moved opposite the gradient by ${lr}, now at (${(current[0] ?? 0).toFixed(3)}, ${(current[1] ?? 0).toFixed(3)}).`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                iteration,
                score: score(current, weights, bias),
                distance: Math.sqrt(proximity(current, query)),
                loss:
                    lambda * (score(current, weights, bias) - target) ** 2 +
                    proximity(current, query),
                z0: current[0] ?? 0,
                z1: current[1] ?? 0,
                target,
                gradient0: gradient[0] ?? 0,
                gradient1: gradient[1] ?? 0,
                converged: Math.abs(score(current, weights, bias) - target) < 1e-6,
            },
        };
        step += 1;
    }

    const finalView = makeView(path, query, true);
    const finalScore = score(current, weights, bias);
    yield {
        stepNumber: step,
        entities: finalView.entities,
        edges: finalView.edges,
        description: `Finished at (${(current[0] ?? 0).toFixed(4)}, ${(current[1] ?? 0).toFixed(4)}) with score ${finalScore.toFixed(4)} and distance ${Math.sqrt(proximity(current, query)).toFixed(4)} from the query.`,
        codeLineNumber: 4,
        layout: "point",
        meta: {
            iteration: iterations,
            score: finalScore,
            distance: Math.sqrt(proximity(current, query)),
            loss: lambda * (finalScore - target) ** 2 + proximity(current, query),
            z0: current[0] ?? 0,
            z1: current[1] ?? 0,
            target,
            converged: Math.abs(finalScore - target) < 1e-6,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An explanation that matters is often a nearby alternative: what small change would flip the decision? The search starts at the query point and walks toward the model's desired score, but pays a price for every unit of distance it travels. The balance between those two pressures decides whether the answer is a bold change that certainly flips the prediction or a tiny nudge that just crosses the line.",
        invariants: [
            "The proximity penalty is zero only at the query point and grows with the squared distance from it.",
            "Each update moves the candidate in the direction that lowers the weighted objective, unless the step is too large.",
            "The reported distance is the Euclidean norm of the difference between the candidate and the query.",
        ],
        correctness:
            "The objective is a smooth sum of a squared linear residual and a squared distance, so its gradient is exactly the expression used in the update. For a small enough step the objective decreases at every iteration, and the candidate converges to a point that trades a small prediction gap against a small displacement. Because the gradient is evaluated in closed form, the sequence of candidates is fully determined by the inputs.",
        complexityRationale:
            "Each iteration evaluates the model and the proximity term in constant time for two dimensions and updates two coordinates, so the time is O(iterations) and the space is O(iterations) for the recorded path.",
        uses: [
            "Explaining loan, credit, or hiring model decisions to a person",
            "Debugging a classifier by inspecting near-miss inputs",
            "Providing actionable recourse such as which feature to change",
        ],
        references: [
            "Wachter, Mittelstadt, and Russell, Counterfactual Explanations Without Opening the Black Box, 2017",
            "Mothilal, Sharma, and Tan, Explaining Machine Learning Classifiers through Diverse Counterfactual Explanations, 2020",
        ],
        workedExample:
            "With query (2, 2), weights (1, -1), and target 1, the initial score is 0. The gradient pulls the point toward increasing x and decreasing y. After a few steps with rate 0.1 the score rises toward 1 while the point stays as close to (2, 2) as the objective allows.",
    },
    id: "counterfactual-explanation",
    name: "Counterfactual Explanation",
    category: "ml-ai",
    complexity: { time: "O(iterations)", space: "O(iterations)" },
    defaultInput: {
        point: [2, 2],
        weights: [1, -1],
        bias: 0,
        target: 1,
        lambda: 1,
        lr: 0.1,
        iterations: 12,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from the query point with the desired target score",
        "for each of a fixed number of iterations",
        "compute the model score and the proximity penalty",
        "move the candidate one step opposite the gradient of their weighted sum",
        "done: report the candidate, its score, and its distance",
    ],
};

export default module;
