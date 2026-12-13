/**
 * signaling-game-equilibrium.ts - Perfect Bayesian Equilibria of a Spence
 * Signaling Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A worker knows its own productivity, high or low, and chooses whether to buy
 * education. An employer sees only the education level and sets a wage equal to
 * expected productivity under its beliefs. Bayes rule pins down beliefs on the
 * equilibrium path; beliefs after an unsent message are free, so a candidate
 * pooling equilibrium survives exactly when some off-path belief keeps both
 * types from deviating. This module checks the pooling-at-zero, pooling-at-one,
 * separating, and reversed separating candidates and reports which survive.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 *   Time:  O(1) for a fixed set of candidates
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Cells show productivities, costs, prior, beliefs, wages, and checks.
 *   - A satisfied incentive condition is green; a violated one is red.
 *   - meta carries every candidate's verdict.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface SignalingInput {
    highValue?: number;
    lowValue?: number;
    highCost?: number;
    lowCost?: number;
    priorHigh?: number;
}

export interface SignalingResult {
    highValue: number;
    lowValue: number;
    highCost: number;
    lowCost: number;
    priorHigh: number;
    poolWage: number;
    poolingZero: {
        wage: number;
        highIC: (offPathWage: number) => boolean;
        lowIC: (offPathWage: number) => boolean;
        maxOffPathBelief: number;
        survives: boolean;
    };
    poolingOne: { wage: number; highPayoff: number; lowPayoff: number; survives: boolean };
    separating: {
        wageHigh: number;
        wageLow: number;
        highIC: boolean;
        lowIC: boolean;
        survives: boolean;
    };
    reverseSeparating: { highIC: boolean; lowIC: boolean; survives: boolean };
    equilibria: string[];
}

/** Check the four classic signaling candidates. */
export function analyzeSignaling(input: SignalingInput = {}): SignalingResult {
    const highValue = Math.max(0, Number(input.highValue ?? 10));
    const lowValue = Math.max(0, Math.min(highValue, Number(input.lowValue ?? 2)));
    const highCost = Math.max(0, Number(input.highCost ?? 1));
    const lowCost = Math.max(0, Number(input.lowCost ?? 9));
    const priorHigh = Math.min(1, Math.max(0, Number(input.priorHigh ?? 0.5)));
    const poolWage = priorHigh * highValue + (1 - priorHigh) * lowValue;
    const gap = highValue - lowValue;

    const highIC = (offPathWage: number): boolean => poolWage >= offPathWage - highCost;
    const lowIC = (offPathWage: number): boolean => poolWage >= offPathWage - lowCost;
    const highBound = gap === 0 ? 1 : (poolWage + highCost - lowValue) / gap;
    const lowBound = gap === 0 ? 1 : (poolWage + lowCost - lowValue) / gap;
    const rawMaxBelief = Math.min(highBound, lowBound);
    const maxOffPathBelief = Math.min(1, Math.max(0, rawMaxBelief));
    const poolingZeroSurvives = rawMaxBelief >= 0;

    const poolingOneHigh = poolWage - highCost;
    const poolingOneLow = poolWage - lowCost;
    const poolingOneSurvives = lowValue <= Math.min(poolingOneHigh, poolingOneLow);

    const sepHighIC = highValue - highCost >= lowValue;
    const sepLowIC = lowValue >= highValue - lowCost;
    const separatingSurvives = sepHighIC && sepLowIC;

    const reverseHighIC = highValue >= lowValue - highCost;
    const reverseLowIC = lowValue - lowCost >= highValue;
    const reverseSurvives = reverseHighIC && reverseLowIC && highValue > lowValue;

    const equilibria: string[] = [];
    if (poolingZeroSurvives)
        equilibria.push(`pooling at 0 for off-path beliefs up to ${maxOffPathBelief.toFixed(3)}`);
    if (poolingOneSurvives) equilibria.push("pooling at 1");
    if (separatingSurvives) equilibria.push("separating high-to-1, low-to-0");
    if (reverseSurvives) equilibria.push("separating high-to-0, low-to-1");

    return {
        highValue,
        lowValue,
        highCost,
        lowCost,
        priorHigh,
        poolWage,
        poolingZero: {
            wage: poolWage,
            highIC,
            lowIC,
            maxOffPathBelief,
            survives: poolingZeroSurvives,
        },
        poolingOne: {
            wage: poolWage,
            highPayoff: poolingOneHigh,
            lowPayoff: poolingOneLow,
            survives: poolingOneSurvives,
        },
        separating: {
            wageHigh: highValue,
            wageLow: lowValue,
            highIC: sepHighIC,
            lowIC: sepLowIC,
            survives: separatingSurvives,
        },
        reverseSeparating: {
            highIC: reverseHighIC,
            lowIC: reverseLowIC,
            survives: reverseSurvives,
        },
        equilibria,
    };
}

function cell(
    row: number,
    col: number,
    label: string,
    value: number | string,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function row(row: number, entries: Array<[string, number | string, EntityState]>): VisualEntity[] {
    return entries.map(([label, value, state], col) => cell(row, col, label, value, state));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SignalingInput | null) ?? {};
    const result = analyzeSignaling(task);
    const base = {
        highValue: result.highValue,
        lowValue: result.lowValue,
        highCost: result.highCost,
        lowCost: result.lowCost,
        priorHigh: result.priorHigh,
        poolWage: result.poolWage,
        equilibria: result.equilibria,
        rows: 3,
        cols: 6,
    };
    let step = 0;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                ["vH", result.highValue, "sorted"],
                ["vL", result.lowValue, "sorted"],
                ["cH(e)", result.highCost, "visited"],
                ["cL(e)", result.lowCost, "visited"],
                ["p(H)", result.priorHigh, "active"],
            ]),
            ...row(1, [
                ["pool wage", result.poolWage, "comparing"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `Spence signaling: productivities ${result.highValue}/${result.lowValue}, education costs ${result.highCost}/${result.lowCost}, prior ${result.priorHigh}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                ["candidate", "pool at 0", "active"],
                ["belief H|0", result.priorHigh, "sorted"],
                ["belief H|1", "free", "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
            ...row(1, [
                ["w(0)", result.poolWage, "comparing"],
                ["w(1)", "in [vL, vH]", "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description:
            "On the pooling path Bayes rule keeps the prior; after the unsent message the belief is free.",
        codeLineNumber: 1,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                ["candidate", "pool at 0", "active"],
                ["w(0)", result.poolWage, "sorted"],
                ["w(1) best", result.highValue, "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
            ...row(1, [
                ["employer wage", "E[v|belief]", "comparing"],
                ["competitive", 1, "sorted"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `Employers pay the expected productivity: wage ${result.poolWage} on the path and any value from ${result.lowValue} to ${result.highValue} off it.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                ["high type", result.poolWage, "sorted"],
                ["deviate at wH", result.highValue - result.highCost, "comparing"],
                [
                    "stays",
                    result.poolingZero.highIC(result.highValue) ? 1 : 0,
                    result.poolingZero.highIC(result.highValue) ? "sorted" : "error",
                ],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
            ...row(1, [
                ["payoff at 0", result.poolWage, "visited"],
                ["payoff at 1", result.highValue - result.highCost, "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `High type: staying pays ${result.poolWage}, the best deviation pays ${result.highValue - result.highCost}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                ["low type", result.poolWage, "sorted"],
                ["deviate at wH", result.highValue - result.lowCost, "comparing"],
                [
                    "stays",
                    result.poolingZero.lowIC(result.highValue) ? 1 : 0,
                    result.poolingZero.lowIC(result.highValue) ? "sorted" : "error",
                ],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
            ...row(1, [
                ["payoff at 0", result.poolWage, "visited"],
                ["payoff at 1", result.highValue - result.lowCost, "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `Low type: staying pays ${result.poolWage}, the best deviation pays ${result.highValue - result.lowCost}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                [
                    "max off-path belief",
                    Number(result.poolingZero.maxOffPathBelief.toFixed(3)),
                    "active",
                ],
                [
                    "pool at 0",
                    result.poolingZero.survives ? "survives" : "fails",
                    result.poolingZero.survives ? "sorted" : "error",
                ],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
            ...row(1, [
                ["for every mu", "below bound", "visited"],
                [
                    "both types stay",
                    result.poolingZero.survives ? 1 : 0,
                    result.poolingZero.survives ? "sorted" : "error",
                ],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `Pooling at zero survives for off-path beliefs up to ${result.poolingZero.maxOffPathBelief.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                ["candidate", "pool at 1", "active"],
                ["wage", result.poolingOne.wage, "sorted"],
                ["high payoff", result.poolingOne.highPayoff, "visited"],
                ["low payoff", result.poolingOne.lowPayoff, "visited"],
                [
                    "survives",
                    result.poolingOne.survives ? 1 : 0,
                    result.poolingOne.survives ? "sorted" : "error",
                ],
            ]),
            ...row(1, [
                ["deviation wage", result.lowValue, "comparing"],
                [
                    "low type needs",
                    result.lowValue <= result.poolingOne.lowPayoff ? 1 : 0,
                    result.lowValue <= result.poolingOne.lowPayoff ? "sorted" : "error",
                ],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `Pooling at one leaves the low type ${result.poolingOne.lowPayoff}; it survives only if that beats the lowest off-path wage.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                ["candidate", "separating", "active"],
                ["w(1)", result.separating.wageHigh, "sorted"],
                ["w(0)", result.separating.wageLow, "sorted"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
            ...row(1, [
                ["high at 1", result.highValue - result.highCost, "visited"],
                ["low at 0", result.lowValue, "visited"],
                ["pool never", 1, "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `Separating assigns wage ${result.separating.wageHigh} to education and ${result.separating.wageLow} to none.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                [
                    "high IC",
                    result.separating.highIC ? 1 : 0,
                    result.separating.highIC ? "sorted" : "error",
                ],
                ["payoff 1", result.highValue - result.highCost, "visited"],
                ["payoff 0", result.lowValue, "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
            ...row(1, [
                [
                    "mimic?",
                    result.separating.highIC ? 0 : 1,
                    result.separating.highIC ? "sorted" : "error",
                ],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `High type does not want to drop education when ${result.highValue - result.highCost} >= ${result.lowValue}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                [
                    "low IC",
                    result.separating.lowIC ? 1 : 0,
                    result.separating.lowIC ? "sorted" : "error",
                ],
                ["payoff 0", result.lowValue, "visited"],
                ["mimic 1", result.highValue - result.lowCost, "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
            ...row(1, [
                [
                    "reversed",
                    result.reverseSeparating.survives ? "survives" : "fails",
                    result.reverseSeparating.survives ? "sorted" : "error",
                ],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `Low type stays only when ${result.lowValue} >= ${result.highValue - result.lowCost}; the reversed candidate ${result.reverseSeparating.survives ? "survives" : "fails"}.`,
        codeLineNumber: 9,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            ...row(0, [
                ["equilibria", result.equilibria.length, "sorted"],
                [
                    "pool at 0",
                    result.poolingZero.survives ? 1 : 0,
                    result.poolingZero.survives ? "sorted" : "idle",
                ],
                [
                    "pool at 1",
                    result.poolingOne.survives ? 1 : 0,
                    result.poolingOne.survives ? "sorted" : "idle",
                ],
                [
                    "separating",
                    result.separating.survives ? 1 : 0,
                    result.separating.survives ? "sorted" : "idle",
                ],
                [
                    "reversed",
                    result.reverseSeparating.survives ? 1 : 0,
                    result.reverseSeparating.survives ? "sorted" : "idle",
                ],
            ]),
            ...row(1, [
                ["done", result.equilibria.length, "visited"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
                ["-", "", "idle"],
            ]),
        ],
        edges: [],
        description: `Done: ${result.equilibria.length} candidate(s) survive, led by ${result.equilibria[0] ?? "none"}.`,
        codeLineNumber: 10,
        layout: "grid",
        meta: { ...base, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Education is only useful here because employers believe it means something. A high type finds education cheap and a low type finds it expensive, so a wage jump can pull the high type in while the low type stays out. Pooling equilibria need beliefs after an unsent message that make deviation unattractive, which is why the off-path belief range is the key number.",
        invariants: [
            "On the equilibrium path the wage equals expected productivity under the posterior given by Bayes rule.",
            "In every candidate equilibrium neither type wants to switch education level given the wages.",
            "The pooling-at-zero candidate survives exactly for off-path beliefs below the reported bound.",
        ],
        correctness:
            "A perfect Bayesian equilibrium is a strategy profile plus beliefs such that beliefs are consistent (Bayes rule where possible) and every action is sequentially rational. The candidate wages satisfy employer zero profit under the stated beliefs. The incentive checks are exactly the sequential-rationality inequalities for each type, and the pooling bound solves both inequalities for the off-path belief, so each reported verdict is equivalent to the definition. The reversed separating candidate always fails because the low type would mimic the high type whenever the low type's wage is higher.",
        complexityRationale:
            "There are four candidates, each checked with a constant number of arithmetic comparisons, so time and space are constant independent of the parameters.",
        uses: [
            "Labor-market and education signaling models",
            "Reputation and warranty signaling in product markets",
            "A teaching model for perfect Bayesian equilibrium",
        ],
        references: [
            "Spence, Job Market Signaling, 1973",
            "Fudenberg and Tirole, Game Theory, 1991",
        ],
        workedExample:
            "With productivities 10 and 2, costs 1 and 9, and prior one half, the pooling wage is 6. Pooling at zero survives off-path beliefs up to (6 + 1 - 2)/8 = 0.625. The separating candidate pays 10 for education and 2 for none: the high type nets 9 against 2 and stays, and the low type nets 2 against 1 and stays, so separation survives. Pooling at one leaves the low type 6 minus 9, which is below the lowest off-path wage, so it fails.",
    },
    id: "signaling-game-equilibrium",
    name: "Signaling Game Equilibria (Spence)",
    category: "game",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { highValue: 10, lowValue: 2, highCost: 1, lowCost: 9, priorHigh: 0.5 },
    visualType: "grid",
    run,
    pseudocode: [
        "read productivities, education costs, and the prior",
        "set on-path beliefs by Bayes rule for the candidate",
        "set the wage equal to the expected productivity under those beliefs",
        "check the high type's incentive to deviate",
        "check the low type's incentive to deviate",
        "solve the off-path belief range that sustains pooling at zero",
        "check the pooling-at-one candidate",
        "check the separating candidate where the high type signals",
        "check the high type does not drop education in the separating candidate",
        "check the low type does not mimic, then check the reversed candidate",
        "done: report which candidate equilibria survive",
    ],
};

export default module;
