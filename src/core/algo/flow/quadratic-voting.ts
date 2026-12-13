/**
 * quadratic-voting.ts - Quadratic Voting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each voter receives the same credit budget C and may cast any whole vote
 * vector x with Σ_j x_j² ≤ C. The quadratic price makes the marginal cost of a
 * vote grow with the votes already cast, so a voter spreads credits instead of
 * dumping them on one option. For a voter with valuations v the optimum is the
 * projection of v onto the budget sphere: x = λ·v with λ = sqrt(C)/||v||. The
 * option totals are the sums of every voter's votes, and the largest total
 * wins.
 *
 * Time:  O(voters · options)
 * Space: O(voters · options)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    valuations?: number[][];
    credits?: number;
}

const OPTION_NAMES = ["A", "B", "C", "D", "E", "F"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.valuations ?? [
        [3, 2, 0],
        [0, 4, 1],
        [1, 1, 5],
    ];
    const credits = Math.max(0, task.credits ?? 9);
    const voters = raw.length;
    const options = raw.reduce((m, row) => Math.max(m, row.length), 0);
    const valuations = raw.map((row) =>
        Array.from({ length: options }, (_, j) => Math.max(0, Number(row[j]) || 0)),
    );

    const allocation = valuations.map((row) => row.map(() => 0));
    const totals = new Array<number>(options).fill(0);
    const spend = new Array<number>(voters).fill(0);
    let winner = -1;
    let step = 0;
    const states = new Map<string, EntityState>();

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let j = 0; j < options; j += 1) {
            out.push({
                id: `total-${j}`,
                type: "cell",
                label: `${OPTION_NAMES[j] ?? j}: ${(totals[j] ?? 0).toFixed(2)}`,
                value: totals[j] ?? 0,
                state: winner === j ? "sorted" : states.get(`total-${j}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: j, total: totals[j] ?? 0 },
            });
        }
        for (let i = 0; i < voters; i += 1) {
            for (let j = 0; j < options; j += 1) {
                const value = allocation[i]?.[j] ?? 0;
                out.push({
                    id: `x-${i}-${j}`,
                    type: "cell",
                    label: value.toFixed(2),
                    value,
                    state: states.get(`x-${i}-${j}`) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i + 1, col: j, voter: i, option: j },
                });
            }
        }
        return out;
    };

    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean | number[][]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                winner: winner >= 0 ? (OPTION_NAMES[winner] ?? String(winner)) : "none",
                totals: totals.map((value) => Number(value.toFixed(6))),
                spend: spend.map((value) => Number(value.toFixed(6))),
                ...extra,
            },
        };
        step += 1;
        states.clear();
        return frame;
    };

    yield snap(
        `Initialize: ${voters} voter(s), ${options} option(s), and ${credits} credits each.`,
        0,
    );

    for (let i = 0; i < voters; i += 1) {
        const row = valuations[i] as number[];
        const norm = Math.sqrt(row.reduce((sum, value) => sum + value * value, 0));
        yield snap(
            `Voter ${i}: valuation norm N = sqrt(${row.join("² + ")}²) = ${norm.toFixed(2)}.`,
            1,
        );
        const lambda = norm === 0 || credits === 0 ? 0 : Math.sqrt(credits) / norm;
        yield snap(
            norm === 0
                ? `Voter ${i} values nothing, so it abstains.`
                : `Voter ${i}: λ = sqrt(${credits}) / ${norm.toFixed(2)} = ${lambda.toFixed(3)}.`,
            2,
        );
        for (let j = 0; j < options; j += 1) {
            allocation[i]![j] = lambda * (row[j] as number);
            states.set(`x-${i}-${j}`, "comparing");
        }
        spend[i] = allocation[i]!.reduce((sum, value) => sum + value * value, 0);
        yield snap(
            `Voter ${i} allocates [${allocation[i]!.map((value) => value.toFixed(2)).join(", ")}] and spends ${spend[i]!.toFixed(2)} credits.`,
            3,
        );
    }

    for (let j = 0; j < options; j += 1) {
        totals[j] = allocation.reduce((sum, row) => sum + (row[j] ?? 0), 0);
        states.set(`total-${j}`, "highlight");
    }
    yield snap(`Aggregate the votes: [${totals.map((value) => value.toFixed(2)).join(", ")}].`, 4);

    winner = totals.reduce((best, value, j) => (value > (totals[best] ?? -Infinity) ? j : best), 0);
    yield snap(
        `Option ${OPTION_NAMES[winner] ?? winner} has the largest total, ${(totals[winner] ?? 0).toFixed(2)}.`,
        5,
    );

    yield snap(
        `Done: winner ${OPTION_NAMES[winner] ?? winner} with ${(totals[winner] ?? 0).toFixed(2)} votes.`,
        6,
        { allocation: allocation.map((row) => row.map((value) => Number(value.toFixed(6)))) },
    );
}

const module: AlgorithmModule = {
    id: "quadratic-voting",
    name: "Quadratic Voting",
    category: "flow",
    complexity: { time: "O(voters · options)", space: "O(voters · options)" },
    defaultInput: {
        valuations: [
            [3, 2, 0],
            [0, 4, 1],
            [1, 1, 5],
        ],
        credits: 9,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: read the valuations v[i][j] and the credit budget C",
        "for each voter i: N_i ← sqrt(Σ_j v[i][j]²)",
        "if N_i = 0 the voter abstains; else λ_i ← sqrt(C) / N_i",
        "allocate x[i][j] ← λ_i · v[i][j], so Σ_j x[i][j]² = C",
        "sum the allocations into option totals X[j] ← Σ_i x[i][j]",
        "the option with the largest total X[j] wins",
        "done: report the totals, the winner, and each voter's spend",
    ],
    education: {
        intuition:
            "A vote costs its square, so the first vote on an option is cheap and later ones are expensive. A voter with a strong preference still spends there, but only up to where the next credit buys the same marginal value elsewhere. The result is a smooth compromise that reflects intensity without letting a rich or passionate minority buy everything.",
        invariants: [
            "Each voter's spend Σ_j x_j² equals the credit budget, unless the voter values nothing.",
            "For every voter, x_j / v_j is the same constant λ across the options with nonzero valuation.",
            "Option totals are the column sums of the allocation matrix.",
        ],
        correctness:
            "For one voter the problem is to maximize v·x subject to ||x||² ≤ C. The objective is linear and the constraint is convex, so the optimum lies on the sphere and satisfies the Lagrange condition v = 2μx, hence x is proportional to v. Substituting gives x = sqrt(C)·v/||v||, which is exactly λv. Summing the independent optima and taking the largest total is then the aggregation rule.",
        complexityRationale:
            "Each voter's norm is one pass over its options, and the allocation and aggregation are one more pass, so the running time is linear in the size of the valuation matrix. The allocation matrix and totals are the only storage.",
        uses: [
            "Funding decisions where intensity of preference matters",
            "Collective prioritization with a shared budget",
            "Teaching mechanism design with convex prices",
        ],
        references: [
            "Posner and Stephanopoulos, 'Quadratic voting as efficient corporate governance', University of Chicago Law Review, 2014",
            "Lalley and Weyl, 'Quadratic voting: how mechanism design can radicalize democracy', 2018",
        ],
        workedExample:
            "With valuations [3, 2, 0] and C = 9, the norm is sqrt(13) ≈ 3.61, so λ ≈ 0.83 and the votes are about [2.50, 1.66, 0]. Their squares 6.23 + 2.77 sum to 9, confirming the budget is tight.",
    },
};

export default module;
