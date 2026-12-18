/**
 * plackett-luce-model.ts - Plackett-Luce Ranking Model by MM
 *
 * Every full ranking is read as a sequence of choice sets: first the winner is
 * chosen from everyone, then the runner-up from the rest, and so on. Item
 * strengths multiply into the probability of each choice. The module fits the
 * strengths with the minorize-maximize update theta_i = wins_i / accumulated
 * inverse denominators, which never decreases the log-likelihood.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Stage {
    winner: number;
    remaining: number[];
}

function expand(rankings: number[][], items: number): Stage[] {
    const stages: Stage[] = [];
    for (const order of rankings) {
        for (let position = 0; position + 1 < order.length; position += 1) {
            stages.push({
                winner: order[position] ?? 0,
                remaining: order.slice(position).filter((item) => item >= 0 && item < items),
            });
        }
    }
    return stages;
}

function logLikelihood(theta: number[], stages: Stage[]): number {
    let total = 0;
    for (const stage of stages) {
        const denominator = stage.remaining.reduce((sum, item) => sum + (theta[item] ?? 0), 0);
        total += Math.log((theta[stage.winner] ?? 1e-12) / Math.max(1e-12, denominator));
    }
    return total;
}

function makeBars(theta: number[], active: number, done: boolean): VisualEntity[] {
    return theta.map((value, index) => {
        let state: EntityState = done ? "sorted" : "idle";
        if (!done && index === active) {
            state = "active";
        }
        return {
            id: `item-${index}`,
            type: "bar" as const,
            label: value.toFixed(3),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, strength: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { rankings?: number[][]; items?: number; iterations?: number } | null) ?? {};
    const rankings: number[][] = task.rankings ?? [
        [0, 1, 2, 3],
        [0, 2, 1, 3],
        [1, 0, 2, 3],
        [0, 1, 3, 2],
        [1, 0, 3, 2],
        [2, 0, 1, 3],
    ];
    const items = Math.max(2, Math.floor(typeof task.items === "number" ? task.items : 4));
    const iterations = Math.max(
        1,
        Math.floor(typeof task.iterations === "number" ? task.iterations : 8),
    );
    const theta = new Array<number>(items).fill(1);
    const stages = expand(rankings, items);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(theta, -1, false),
        edges: [],
        description: `Plackett-Luce over ${items} items and ${rankings.length} rankings, starting from equal strengths.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            items,
            rankings: rankings.length,
            iterations,
            theta: theta.slice(),
            logLikelihood: Number(logLikelihood(theta, stages).toFixed(6)),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(theta, -1, false),
        edges: [],
        description: `Expanded the rankings into ${stages.length} choice sets.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { stages: stages.length, theta: theta.slice() },
    };
    step += 1;

    let logLik = logLikelihood(theta, stages);
    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const denominators: number[] = [];
        const accum = new Array<number>(items).fill(0);
        const wins = new Array<number>(items).fill(0);
        for (const stage of stages) {
            const denominator = stage.remaining.reduce((sum, item) => sum + (theta[item] ?? 0), 0);
            denominators.push(Number(denominator.toFixed(6)));
            for (const item of stage.remaining) {
                accum[item] = (accum[item] ?? 0) + 1 / Math.max(1e-12, denominator);
            }
            wins[stage.winner] = (wins[stage.winner] ?? 0) + 1;
        }

        yield {
            stepNumber: step,
            entities: makeBars(theta, -1, false),
            edges: [],
            description: `Iteration ${iteration}: summed the strengths of the remaining items in every choice set.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { iteration, denominators: denominators.slice(), theta: theta.slice() },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(theta, -1, false),
            edges: [],
            description: `Accumulated each item's inverse-denominator weight.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                iteration,
                accum: accum.map((value) => Number(value.toFixed(6))),
                theta: theta.slice(),
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(theta, -1, false),
            edges: [],
            description: `Counted how often each item was chosen: ${wins.join(", ")}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { iteration, wins: wins.slice(), theta: theta.slice() },
        };
        step += 1;

        for (let item = 0; item < items; item += 1) {
            const weight = accum[item] ?? 0;
            if ((wins[item] ?? 0) > 0 && weight > 0) {
                theta[item] = (wins[item] ?? 0) / weight;
            }
        }
        yield {
            stepNumber: step,
            entities: makeBars(theta, -1, false),
            edges: [],
            description: `Iteration ${iteration}: updated every strength to wins over accumulated weight.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { iteration, theta: theta.slice() },
        };
        step += 1;

        logLik = logLikelihood(theta, stages);
        yield {
            stepNumber: step,
            entities: makeBars(theta, -1, false),
            edges: [],
            description: `Log-likelihood after the update is ${logLik.toFixed(6)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { iteration, logLikelihood: Number(logLik.toFixed(6)), theta: theta.slice() },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(theta, -1, false),
        edges: [],
        description: `The strengths have settled after ${iterations} MM updates.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { theta: theta.slice(), logLikelihood: Number(logLik.toFixed(6)) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(theta, -1, true),
        edges: [],
        description: `Final strengths ${theta.map((value) => value.toFixed(4)).join(", ")} with log-likelihood ${logLik.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { theta: theta.slice(), logLikelihood: Number(logLik.toFixed(6)) },
    };
}

/** The Plackett-Luce module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a race where the winner is chosen in proportion to strength, then the winner is removed and the next place is chosen from the rest, and so on. Plackett-Luce models a full ranking exactly that way, so an item that wins often against strong company earns a large strength. Fitting the strengths is a chicken-and-egg problem: the strengths set the choice-set denominators, and the denominators set the strengths.",
        invariants: [
            "Every strength stays positive.",
            "Each ranking contributes one choice set per position except the last.",
            "The update multiplies the log-likelihood's fixed point condition into an alternating ratio.",
        ],
        correctness:
            "The log-likelihood is concave in the log strengths, so any stationary point is a global maximum. The minorize-maximize step replaces each denominator by its current value, which upper-bounds the negative log terms by a tangent; maximizing that surrogate in closed form gives theta_i = wins_i over the accumulated inverse denominators. Because the surrogate touches the true objective at the current point, the objective cannot decrease, and the sequence converges to the maximum.",
        complexityRationale:
            "Expanding the rankings creates O(total ranked positions) stages. Each iteration visits every stage and every remaining item, so time is O(iterations * total positions squared) in the worst case, and space is O(items + stages).",
        uses: [
            "Modeling elections, races, and preference data",
            "Learning-to-rank for search and recommendation",
            "Analyzing tournament outcomes with variable fields",
        ],
        references: [
            "Plackett, The Analysis of Permutations, 1975",
            "Luce, Individual Choice Behavior, 1959",
            "Hunter, MM Algorithms for Generalized Bradley-Terry Models, 2004",
        ],
        workedExample:
            "With four items and six rankings that mostly place item zero first, its chosen count is large while its accumulated inverse weight is modest, so its strength grows well above one. Item three is rarely chosen and often appears in strong choice sets, so its strength shrinks. The normalized strengths then read as the estimated probability of winning from the full field.",
    },
    id: "plackett-luce-model",
    name: "Plackett-Luce Model",
    category: "statistics-probability",
    complexity: { time: "O(iterations * stages * items)", space: "O(items + stages)" },
    defaultInput: {
        rankings: [
            [0, 1, 2, 3],
            [0, 2, 1, 3],
            [1, 0, 2, 3],
            [0, 1, 3, 2],
            [1, 0, 3, 2],
            [2, 0, 1, 3],
        ],
        items: 4,
        iterations: 8,
    },
    visualType: "array",
    run,
    pseudocode: [
        "collect the rankings and set every item strength to one",
        "expand each ranking into the choice sets it implies",
        "sum the strengths of the items still available in each set",
        "count how often each item is chosen",
        "set each strength to its chosen count over its accumulated weight",
        "recompute the log-likelihood",
        "repeat until the strengths settle",
        "done: report the strengths and the final log-likelihood",
    ],
};

export default module;
