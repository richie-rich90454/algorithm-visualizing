/**
 * kelly-criterion.ts - Kelly Criterion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a repeated bet that wins with probability p at net odds b, the Kelly
 * fraction maximizes the expected logarithm of wealth. The growth rate of a
 * bet fraction f is p ln(1 + f b) + (1 - p) ln(1 - f), a concave curve whose
 * peak is the optimal fraction. The module evaluates that curve on a grid,
 * computes the analytic Kelly fraction, clips it to a feasible bet, and
 * reports the maximum growth.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k grid fractions
 *   Space: O(k) for the growth curve
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each fraction is a bar whose height is its expected log growth.
 *   - The fraction being evaluated is YELLOW; the Kelly bar is PURPLE at the end.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    winProbability?: number;
    odds?: number;
    steps?: number;
}

/** Bars for the growth curve, revealed up to the current fraction. */
function makeBars(
    growth: number[],
    frontier: number,
    current: number,
    done: boolean,
    kellyRow: number,
): VisualEntity[] {
    return growth.map((value, index) => {
        let state: EntityState;
        if (done) state = index === kellyRow ? "pivot" : "sorted";
        else if (index < frontier) state = "sorted";
        else if (index === current) state = "comparing";
        else state = "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(4),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, growth: value },
        };
    });
}

/** The Kelly criterion generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const p = Number.isFinite(task.winProbability)
        ? Math.min(0.999, Math.max(0.001, Number(task.winProbability)))
        : 0.6;
    const odds = Number.isFinite(task.odds) ? Math.max(1e-3, Number(task.odds)) : 1;
    const steps = Number.isFinite(task.steps)
        ? Math.max(4, Math.min(40, Math.floor(Number(task.steps))))
        : 20;

    const q = 1 - p;
    const maxFraction = 0.95;
    const fractions = Array.from({ length: steps + 1 }, (_, i) => (i / steps) * maxFraction);
    const growth = fractions.map(
        (f) => p * Math.log(1 + f * odds) + q * Math.log(Math.max(1e-12, 1 - f)),
    );
    const rawKelly = (p * odds - q) / odds;
    const kelly = Math.max(0, Math.min(1, rawKelly));
    const kellyRow = fractions.reduce(
        (best, f, i) => (Math.abs(f - kelly) < Math.abs((fractions[best] ?? 0) - kelly) ? i : best),
        0,
    );
    const maxGrowth = p * Math.log(1 + kelly * odds) + q * Math.log(Math.max(1e-12, 1 - kelly));

    let step = 0;
    const frame = (
        frontier: number,
        current: number,
        done: boolean,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(growth, frontier, current, done, kellyRow),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            p,
            q,
            odds,
            steps,
            kelly,
            rawKelly,
            maxGrowth,
            fractions: [...fractions],
            growth: [...growth],
            ...extra,
        },
    });

    yield frame(
        0,
        -1,
        false,
        `Win probability ${p}, net odds ${odds}, ${steps + 1} candidate fractions.`,
        0,
    );
    step += 1;
    yield frame(0, -1, false, `Loss probability q = ${q.toFixed(4)}.`, 1);
    step += 1;

    for (let i = 0; i <= steps; i += 1) {
        const f = fractions[i] ?? 0;
        const value = growth[i] ?? 0;
        yield frame(
            i + 1,
            i,
            false,
            `Fraction ${f.toFixed(4)}: growth = ${p} ln(1 + ${f.toFixed(4)} x ${odds}) + ${q.toFixed(4)} ln(1 - ${f.toFixed(4)}) = ${value.toFixed(6)}.`,
            2,
        );
        step += 1;
    }

    yield frame(
        fractions.length,
        -1,
        true,
        `Kelly fraction = (${p} x ${odds} - ${q}) / ${odds} = ${rawKelly.toFixed(6)}.`,
        3,
    );
    step += 1;
    yield frame(fractions.length, -1, true, `Clip to [0, 1]: ${kelly.toFixed(6)}.`, 4);
    step += 1;
    yield frame(
        fractions.length,
        -1,
        true,
        `Maximum expected log growth at the Kelly fraction: ${maxGrowth.toFixed(6)}.`,
        5,
    );
    step += 1;
    yield frame(
        fractions.length,
        -1,
        true,
        `Final: bet ${(kelly * 100).toFixed(2)}% of capital for growth ${maxGrowth.toFixed(6)} per bet.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Betting too little leaves growth on the table, but betting too much invites ruin: a string of losses shrinks capital so fast that even a fair game cannot recover. Kelly's insight is that long-run wealth is governed by the average logarithm of growth, and that curve peaks at a single fraction. Bet at the peak and wealth grows as fast as possible without risking ruin.",
        invariants: [
            "The growth curve is concave on every feasible fraction.",
            "A fraction of zero has zero growth.",
            "The Kelly fraction is nonnegative exactly when the bet has positive expected value.",
        ],
        correctness:
            "After n bets with wins and losses, the log wealth is the sum of log(1 + f b) over wins and log(1 - f) over losses. Dividing by n and taking the law of large numbers gives p ln(1 + f b) + q ln(1 - f). Differentiating with respect to f gives p b/(1 + f b) - q/(1 - f); setting it to zero yields f = (p b - q)/b. The second derivative is negative, so this stationary point is the unique maximum, and clipping to [0,1] handles the cases where it is infeasible.",
        complexityRationale:
            "Evaluating the growth curve at k fractions costs a constant number of operations each, so the sweep is O(k). Storing the fractions and their growth values is O(k). The analytic peak and its row are found with linear passes.",
        uses: [
            "Sizing positions in a positive-edge betting or trading strategy",
            "Comparing fractional-Kelly variants that trade growth for lower volatility",
            "Teaching why over-betting a good edge still leads to ruin",
        ],
        references: [
            "Kelly, A New Interpretation of Information Rate, Bell System Technical Journal, 1956",
            "Thorp, The Kelly Criterion in Blackjack, Sports Betting, and the Stock Market, 2006",
            "MacLean, Thorp, and Ziemba, The Kelly Capital Growth Investment Criterion",
        ],
        workedExample:
            "With win probability 0.6 and even odds, the Kelly fraction is 0.6 - 0.4 = 0.2, or twenty percent of capital. The growth curve rises from zero at no bet, peaks near 0.2, and turns negative above 0.6, where over-betting makes long-run wealth shrink despite a favorable game.",
    },
    id: "kelly-criterion",
    name: "Kelly Criterion",
    category: "computational-finance",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: { winProbability: 0.6, odds: 1, steps: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "read the win probability p, the net odds b, and a grid of bet fractions",
        "set the loss probability q to one minus p",
        "for each fraction f, set growth(f) = p ln(1 + f b) + q ln(1 - f)",
        "set the Kelly fraction to (p b - q) / b",
        "clip the Kelly fraction to the interval from 0 to 1",
        "set the maximum growth to the growth at the clipped Kelly fraction",
        "done: report the Kelly fraction, its growth rate, and the growth curve",
    ],
};

export default module;
