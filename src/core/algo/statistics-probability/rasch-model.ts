/**
 * rasch-model.ts - Rasch Item Response Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Rasch model describes a binary response of person i to item j as
 *
 *     P(X[i][j] = 1) = sigmoid(theta[i] - b[j]),
 *
 * where theta[i] is the person's ability and b[j] is the item's difficulty.
 * Abilities and difficulties are estimated jointly by Newton steps: for a
 * person, the step uses the gap between observed and expected score divided by
 * the Fisher information; for an item, the same step with the opposite sign.
 * After each sweep the abilities are centered to fix the arbitrary location.
 * The model is a one-parameter item response theory (IRT) model and is widely
 * used in education testing and survey design.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweeps * persons * items)
 *   Space: O(persons * items + persons + items)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Person nodes sit on the left, item nodes on the right.
 *   - Edges mark correct responses.
 *   - The node or item being updated is highlighted in each frame.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

/** Numerically stable logistic function. */
function sigmoid(z: number): number {
    if (z >= 0) {
        const e = Math.exp(-z);
        return 1 / (1 + e);
    }
    const e = Math.exp(z);
    return e / (1 + e);
}

/** Log-likelihood of the response matrix under the current parameters. */
function logLikelihood(responses: Matrix, theta: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < responses.length; i += 1) {
        for (let j = 0; j < (responses[i]?.length ?? 0); j += 1) {
            const p = sigmoid((theta[i] ?? 0) - (b[j] ?? 0));
            const x = responses[i]?.[j] ?? 0;
            sum += x * Math.log(Math.max(1e-12, p)) + (1 - x) * Math.log(Math.max(1e-12, 1 - p));
        }
    }
    return sum;
}

/** Graph nodes for persons and items, plus an edge per correct response. */
function makeEntities(
    responses: Matrix,
    theta: number[],
    b: number[],
    active: string,
    done: boolean,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const stateFor = (id: string): EntityState => {
        if (done) {
            return "sorted";
        }
        return id === active ? "comparing" : "idle";
    };
    for (let i = 0; i < theta.length; i += 1) {
        entities.push({
            id: `person-${i}`,
            type: "node",
            label: `P${i}: ${(theta[i] ?? 0).toFixed(2)}`,
            value: theta[i] ?? 0,
            state: stateFor(`person-${i}`),
            x: 100,
            y: 90 + 70 * i,
            width: 0,
            height: 0,
            metadata: { role: "person", index: i, theta: theta[i] ?? 0 },
        });
    }
    for (let j = 0; j < b.length; j += 1) {
        entities.push({
            id: `item-${j}`,
            type: "node",
            label: `I${j}: ${(b[j] ?? 0).toFixed(2)}`,
            value: b[j] ?? 0,
            state: stateFor(`item-${j}`),
            x: 400,
            y: 90 + 70 * j,
            width: 0,
            height: 0,
            metadata: { role: "item", index: j, difficulty: b[j] ?? 0 },
        });
    }
    for (let i = 0; i < responses.length; i += 1) {
        for (let j = 0; j < (responses[i]?.length ?? 0); j += 1) {
            if ((responses[i]?.[j] ?? 0) !== 1) {
                continue;
            }
            edges.push({
                id: `resp-${i}-${j}`,
                sourceId: `person-${i}`,
                targetId: `item-${j}`,
                label: "1",
                state: done ? "path" : "idle",
                directed: false,
            });
        }
    }
    return { entities, edges };
}

/** The Rasch generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { responses?: Matrix; sweeps?: number; tolerance?: number } | null) ?? {};
    const responses: Matrix = Array.isArray(task.responses) && task.responses.length > 0
        ? task.responses.map((row) => (row ?? []).map((value) => (Number(value) ? 1 : 0)))
        : [
              [1, 1, 1, 0],
              [1, 1, 0, 0],
              [1, 0, 1, 0],
              [0, 1, 0, 1],
          ];
    const persons = responses.length;
    const items = responses[0]?.length ?? 0;
    const sweeps = Math.max(1, Math.min(50, Math.floor(Number(task.sweeps ?? 6)) || 6));
    const tolerance = Math.max(1e-12, Number(task.tolerance ?? 1e-9) || 1e-9);

    const theta = new Array<number>(persons).fill(0);
    const b = new Array<number>(items).fill(0);

    let step = 0;
    let logLik = logLikelihood(responses, theta, b);
    const frame = (
        description: string,
        line: number,
        active: string,
        done: boolean,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const { entities, edges } = makeEntities(responses, theta, b, active, done);
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                theta: theta.slice(),
                b: b.slice(),
                logLik,
                persons,
                items,
                responses: responses.map((row) => row.slice()),
                ...extra,
            },
        };
    };

    yield frame(`Read ${persons} persons by ${items} items of binary responses.`, 0, "", false);
    step += 1;
    yield frame(`Initialized all abilities and difficulties to zero.`, 1, "", false);
    step += 1;

    for (let sweep = 0; sweep < sweeps; sweep += 1) {
        yield frame(`Sweep ${sweep + 1} begins with log-likelihood ${logLik.toFixed(6)}.`, 2, "", false);
        step += 1;

        for (let i = 0; i < persons; i += 1) {
            let observed = 0;
            let expected = 0;
            let information = 0;
            for (let j = 0; j < items; j += 1) {
                const p = sigmoid((theta[i] ?? 0) - (b[j] ?? 0));
                observed += responses[i]?.[j] ?? 0;
                expected += p;
                information += p * (1 - p);
            }
            if (information > 1e-12) {
                theta[i] = (theta[i] ?? 0) + (observed - expected) / information;
            }
            yield frame(
                `Person ${i}: observed ${observed}, expected ${expected.toFixed(3)}, ability ${(theta[i] ?? 0).toFixed(4)}.`,
                3,
                `person-${i}`,
                false,
                { observed, expected, information },
            );
            step += 1;
        }

        for (let j = 0; j < items; j += 1) {
            let observed = 0;
            let expected = 0;
            let information = 0;
            for (let i = 0; i < persons; i += 1) {
                const p = sigmoid((theta[i] ?? 0) - (b[j] ?? 0));
                observed += responses[i]?.[j] ?? 0;
                expected += p;
                information += p * (1 - p);
            }
            if (information > 1e-12) {
                b[j] = (b[j] ?? 0) - (observed - expected) / information;
            }
            yield frame(
                `Item ${j}: observed ${observed}, expected ${expected.toFixed(3)}, difficulty ${(b[j] ?? 0).toFixed(4)}.`,
                4,
                `item-${j}`,
                false,
                { observed, expected, information },
            );
            step += 1;
        }

        const center = theta.reduce((sum, value) => sum + value, 0) / Math.max(1, persons);
        for (let i = 0; i < persons; i += 1) {
            theta[i] = (theta[i] ?? 0) - center;
        }
        for (let j = 0; j < items; j += 1) {
            b[j] = (b[j] ?? 0) - center;
        }
        yield frame(`Centered abilities and difficulties by ${center.toFixed(4)} to fix the location.`, 5, "", false);
        step += 1;

        const previous = logLik;
        logLik = logLikelihood(responses, theta, b);
        yield frame(`Log-likelihood is now ${logLik.toFixed(6)}.`, 6, "", false);
        step += 1;

        const change = logLik - previous;
        const converged = sweep > 0 && Math.abs(change) < tolerance;
        yield frame(
            converged
                ? `Change ${change.toExponential(2)} is below tolerance; stopping.`
                : `Change ${change.toExponential(2)}; continue sweeping.`,
            7,
            "",
            false,
            { converged },
        );
        step += 1;
        if (converged) {
            break;
        }
    }

    yield frame(`Done: final log-likelihood ${logLik.toFixed(6)}.`, 8, "", true, { done: true });
}

/** The Rasch model module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A person answers an item correctly when their ability exceeds the item's difficulty, with randomness around that threshold. The difference of the two latent numbers goes through a logistic curve, so a strong person on an easy item is almost certain to succeed while the same person on a hard item is near a coin flip. Fitting the model recovers both sets of numbers on a shared scale.",
        invariants: [
            "Only the difference theta minus b affects any response probability.",
            "Centering both parameter vectors together leaves every probability unchanged.",
            "At the maximum likelihood fit, observed and expected scores agree for every person and every item.",
        ],
        correctness:
            "The log-likelihood is concave in each ability when the difficulties are fixed, so the Newton step with the Fisher information converges to the conditional maximum. The score equations set observed equal to expected totals: a person's number correct equals the sum of predicted probabilities, and an item's number correct equals its sum over persons. Centering removes the single additive indeterminacy, and the test checks those sufficient-statistic equalities at the end.",
        complexityRationale:
            "Each Newton update scans the whole response row or column, so one sweep costs O(persons times items), and the response matrix plus the two parameter vectors are all that must be stored.",
        uses: [
            "Scoring educational tests and equating item banks",
            "Measuring latent traits in health and psychology surveys",
            "Detecting misfitting items before a test is published",
        ],
        references: [
            "Rasch, Probabilistic Models for Some Intelligence and Attainment Tests, 1960",
            "Fischer and Molenaar, Rasch Models: Foundations, Recent Developments and Applications, 1995",
        ],
        workedExample:
            "On a 4x4 response matrix, all parameters start at zero, so every predicted probability is one half. After the first person update the strongest respondent's ability jumps upward, and the corresponding item difficulties shift after their updates. A few sweeps later each person's observed score equals the sum of predicted probabilities to many digits.",
    },
    id: "rasch-model",
    name: "Rasch Item Response Model",
    category: "statistics-probability",
    complexity: { time: "O(sweeps * persons * items)", space: "O(persons * items + persons + items)" },
    defaultInput: { sweeps: 6, tolerance: 1e-9 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the binary response matrix of persons by items",
        "initialize every ability and difficulty to zero",
        "for each sweep",
        "for each person update ability by a Newton step",
        "for each item update difficulty by a Newton step",
        "center the abilities so the model is identified",
        "compute the log-likelihood of the responses",
        "repeat until the log-likelihood stops improving",
        "done: report abilities, difficulties, and fit",
    ],
};

export default module;
