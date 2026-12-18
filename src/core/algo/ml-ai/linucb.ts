/**
 * linucb.ts - LinUCB Contextual Bandit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LinUCB treats each arm's expected reward as a linear function of the
 * context. For every arm it keeps a matrix A and a vector b, giving a ridge
 * estimate of the arm's coefficient vector. The arm is chosen by adding an
 * uncertainty bonus, so arms whose direction is poorly known are tried more
 * often. After the reward arrives, only the chosen arm's statistics change.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * arms * d^2)
 *   Space: O(arms * d^2) for the per-arm matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per arm shows its upper confidence score for the round.
 *   - The chosen arm is yellow; the others stay idle.
 *   - meta carries the matrices, the estimates, and the running regret.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vector = [number, number];
type Matrix = [[number, number], [number, number]];

interface LinUcbInput {
    rounds: number;
    alpha: number;
    armThetas: Vector[];
    contexts: Vector[];
}

function dot(x: Vector, y: Vector): number {
    return x[0] * y[0] + x[1] * y[1];
}

function matVec(a: Matrix, x: Vector): Vector {
    return [a[0][0] * x[0] + a[0][1] * x[1], a[1][0] * x[0] + a[1][1] * x[1]];
}

function invert(a: Matrix): Matrix {
    const determinant = a[0][0] * a[1][1] - a[0][1] * a[1][0];
    const safe = Math.abs(determinant) < 1e-12 ? 1e-12 : determinant;
    return [
        [a[1][1] / safe, -a[0][1] / safe],
        [-a[1][0] / safe, a[0][0] / safe],
    ];
}

function addOuter(a: Matrix, x: Vector, scale: number): Matrix {
    return [
        [a[0][0] + scale * x[0] * x[0], a[0][1] + scale * x[0] * x[1]],
        [a[1][0] + scale * x[1] * x[0], a[1][1] + scale * x[1] * x[1]],
    ];
}

/** Build one bar per arm from the current upper confidence scores. */
function makeEntities(scores: number[], chosen: number, round: number): VisualEntity[] {
    return scores.map((score, arm) => {
        const state: EntityState = arm === chosen ? "pivot" : "idle";
        return {
            id: `arm-${arm}`,
            type: "bar" as const,
            label: `A${arm}: ${score.toFixed(3)}`,
            value: score,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { arm, score, round },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<LinUcbInput> | null) ?? {};
    // shortcut: rounds capped at 200 to bound the frame count, raise for longer bandit runs
    const rounds =
        typeof task.rounds === "number" ? Math.min(200, Math.max(1, Math.floor(task.rounds))) : 6;
    const alpha = typeof task.alpha === "number" ? Math.max(0, task.alpha) : 0.5;
    const armThetas: Vector[] =
        Array.isArray(task.armThetas) && task.armThetas.length > 0
            ? task.armThetas.map((pair) => [Number(pair[0]) || 0, Number(pair[1]) || 0])
            : [
                  [1, 0.3],
                  [0.2, 1],
              ];
    const contexts: Vector[] =
        Array.isArray(task.contexts) && task.contexts.length > 0
            ? task.contexts.map((pair) => [Number(pair[0]) || 0, Number(pair[1]) || 0])
            : [
                  [1, 0.1],
                  [0.8, 0.3],
                  [0.6, 0.5],
                  [0.4, 0.7],
                  [0.2, 0.9],
                  [0.9, 0.2],
              ];
    const arms = armThetas.length;

    const matrices: Matrix[] = Array.from(
        { length: arms },
        () =>
            [
                [1, 0],
                [0, 1],
            ] as Matrix,
    );
    const vectors: Vector[] = Array.from({ length: arms }, () => [0, 0] as Vector);
    let cumulativeReward = 0;
    let cumulativeRegret = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(new Array(arms).fill(0), -1, 0),
        edges: [],
        description: `Start LinUCB with ${arms} arms and alpha ${alpha}; every arm begins with the identity matrix.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            round: 0,
            chosen: -1,
            reward: 0,
            cumulativeReward,
            cumulativeRegret,
            alpha,
            matrices: matrices.map((m) => [m[0][0], m[0][1], m[1][0], m[1][1]]),
            vectors: vectors.map((v) => [v[0], v[1]]),
        },
    };
    step += 1;

    for (let round = 0; round < rounds; round += 1) {
        const context = contexts[round % contexts.length] ?? [1, 0];
        const thetas: Vector[] = [];
        const bonuses: number[] = [];
        const scores: number[] = [];

        yield {
            stepNumber: step,
            entities: makeEntities(new Array(arms).fill(0), -1, round),
            edges: [],
            description: `Round ${round + 1}: context (${context[0].toFixed(2)}, ${context[1].toFixed(2)}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                round,
                context: [context[0], context[1]],
                chosen: -1,
                reward: 0,
                cumulativeReward,
                cumulativeRegret,
            },
        };
        step += 1;

        for (let arm = 0; arm < arms; arm += 1) {
            const inverse = invert(matrices[arm] as Matrix);
            const theta = matVec(inverse, vectors[arm] as Vector);
            const variance = Math.max(0, dot(context, matVec(inverse, context)));
            thetas.push(theta);
            bonuses.push(alpha * Math.sqrt(variance));
            scores.push(dot(theta, context) + alpha * Math.sqrt(variance));
        }

        yield {
            stepNumber: step,
            entities: makeEntities(scores, -1, round),
            edges: [],
            description: `Round ${round + 1}: estimated means ${thetas.map((t) => dot(t, context).toFixed(3)).join(", ")} with bonuses ${bonuses.map((b) => b.toFixed(3)).join(", ")}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                round,
                context: [context[0], context[1]],
                thetas: thetas.map((t) => [t[0], t[1]]),
                bonuses,
                scores,
                chosen: -1,
                reward: 0,
                cumulativeReward,
                cumulativeRegret,
            },
        };
        step += 1;

        let chosen = 0;
        for (let arm = 1; arm < arms; arm += 1) {
            if ((scores[arm] ?? 0) > (scores[chosen] ?? 0)) {
                chosen = arm;
            }
        }

        yield {
            stepNumber: step,
            entities: makeEntities(scores, chosen, round),
            edges: [],
            description: `Round ${round + 1}: arm ${chosen} has the largest upper score ${(scores[chosen] ?? 0).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                round,
                context: [context[0], context[1]],
                scores,
                chosen,
                reward: 0,
                cumulativeReward,
                cumulativeRegret,
            },
        };
        step += 1;

        const trueTheta = armThetas[chosen] ?? [0, 0];
        const reward = dot(context, trueTheta);
        const bestReward = Math.max(...armThetas.map((theta) => dot(context, theta)));
        cumulativeReward += reward;
        cumulativeRegret += bestReward - reward;
        matrices[chosen] = addOuter(matrices[chosen] as Matrix, context, 1);
        vectors[chosen] = [
            (vectors[chosen]?.[0] ?? 0) + reward * context[0],
            (vectors[chosen]?.[1] ?? 0) + reward * context[1],
        ];

        yield {
            stepNumber: step,
            entities: makeEntities(scores, chosen, round),
            edges: [],
            description: `Round ${round + 1}: reward ${reward.toFixed(4)}, cumulative reward ${cumulativeReward.toFixed(4)}, regret ${cumulativeRegret.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                round,
                context: [context[0], context[1]],
                chosen,
                reward,
                bestReward,
                cumulativeReward,
                cumulativeRegret,
                matrices: matrices.map((m) => [m[0][0], m[0][1], m[1][0], m[1][1]]),
                vectors: vectors.map((v) => [v[0], v[1]]),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(new Array(arms).fill(0), -1, rounds),
        edges: [],
        description: `Done: cumulative reward ${cumulativeReward.toFixed(4)} with regret ${cumulativeRegret.toFixed(4)} over ${rounds} rounds.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { rounds, cumulativeReward, cumulativeRegret, alpha },
    };
}

const module: AlgorithmModule = {
    id: "linucb",
    name: "LinUCB Contextual Bandit",
    category: "ml-ai",
    complexity: { time: "O(rounds * arms * d^2)", space: "O(arms * d^2)" },
    defaultInput: {
        rounds: 6,
        alpha: 0.5,
        armThetas: [
            [1, 0.3],
            [0.2, 1],
        ],
        contexts: [
            [1, 0.1],
            [0.8, 0.3],
            [0.6, 0.5],
            [0.4, 0.7],
            [0.2, 0.9],
            [0.9, 0.2],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize each arm's matrix A to the identity and vector b to zero",
        "for each round with context vector x",
        "for each arm compute theta = A inverse b and the bonus alpha times sqrt(x^T A inverse x)",
        "choose the arm whose theta dot x plus bonus is largest",
        "observe reward r and update A += x x^T and b += r x",
        "done: report cumulative reward and regret",
    ],
    education: {
        intuition:
            "Each arm is a linear model plus a measure of how unsure that model is. Multiplying the uncertainty by the context and adding it to the predicted reward gives an optimistic score: an arm is worth trying either because it looks good or because little is known about it. Rewards only update the arm that was played, so exploration narrows one arm at a time.",
        invariants: [
            "Every A matrix stays symmetric positive definite because it starts as the identity and only gains rank-one outer products.",
            "The bonus is nonnegative and shrinks as an arm is played in similar contexts.",
            "The chosen arm maximizes the upper confidence score, with ties going to the lower index.",
        ],
        correctness:
            "For a fixed arm, the ridge estimate theta = A inverse b is the least squares solution to the accumulated reward equations with an L2 penalty set by the identity prior. The term sqrt(x^T A inverse x) is the standard deviation of x dot theta, so the score is an upper confidence bound for the mean reward under a linear model. Selecting the maximum is the LinUCB rule, and its regret grows only logarithmically when the rewards are indeed linear.",
        complexityRationale:
            "Each round inverts one d by d matrix per arm and forms a few matrix-vector products, which costs O(arms * d^2) with d equal to two here. The matrices persist across rounds, so memory is O(arms * d^2); the context sequence and the frames add only linear overhead.",
        uses: [
            "News and content recommendation with user features",
            "Adaptive experiment selection in online services",
            "Clinical trial arm assignment with patient covariates",
        ],
        references: [
            "Li, Chu, Langford, and Schapire, A Contextual-Bandit Approach to Personalized News Article Recommendation, WWW 2010",
            "Lattimore and Szepesvari, Bandit Algorithms, Cambridge University Press, 2020",
        ],
        workedExample:
            "With two arms and alpha 0.5, the first context (1, 0.1) gives every arm the same mean zero but bonuses near 0.5, so arm 0 is chosen on the tie-break. Its reward is about 1.03, which fills its b vector and lowers its bonus for later rounds; the second arm then gets a chance when the context points toward its stronger direction.",
    },
};

export default module;
