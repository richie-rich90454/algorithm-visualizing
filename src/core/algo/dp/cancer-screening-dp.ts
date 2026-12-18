/**
 * cancer-screening-dp.ts - Finite-Horizon Screening Policy by Dynamic
 * Programming.
 *
 * A patient passes each year through one of five states: healthy, preclinical
 * (screen-detectable but asymptomatic), early-detected, clinical, or dead. Each
 * year the decision is whether to screen. Screening costs money and can move a
 * preclinical case to early detection, which has a much lower mortality and
 * treatment cost than a clinical diagnosis. The problem is a finite-horizon
 * Markov decision process:
 *
 *   V(t, s) = max over a in {no screen, screen} of
 *             reward(s, a) + sum over s' of P(s' | s, a) * V(t + 1, s')
 *
 * with V(horizon, s) = 0. Time O(T * S^2), space O(T * S) for S = 5 states.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    horizon?: number;
    incidence?: number;
    progression?: number;
    sensitivity?: number;
    mortalityEarly?: number;
    mortalityLate?: number;
    screenCost?: number;
    earlyCost?: number;
    lateCost?: number;
}

const DEFAULTS = {
    horizon: 10,
    incidence: 0.03,
    progression: 0.2,
    sensitivity: 0.8,
    mortalityEarly: 0.02,
    mortalityLate: 0.2,
    screenCost: 0.5,
    earlyCost: 1,
    lateCost: 4,
};

const STATE_NAMES = ["healthy", "preclinical", "early-detected", "clinical", "dead"];
const QUALITY = [1, 0.95, 0.9, 0.6, 0];

function makeCells(dp: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(Math.round(value * 100) / 100),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, year: row, health: STATE_NAMES[col] ?? "unknown" },
            });
        }
    }
    return cells;
}

function normalize(input: unknown): Required<Input> {
    const task = (input as Input | null) ?? {};
    const unit = (value: unknown, fallback: number): number =>
        Math.max(0, Math.min(1, Number.isFinite(value) ? Number(value) : fallback));
    return {
        horizon: Math.max(1, Math.min(12, Math.floor(task.horizon ?? DEFAULTS.horizon))),
        incidence: unit(task.incidence, DEFAULTS.incidence),
        progression: unit(task.progression, DEFAULTS.progression),
        sensitivity: unit(task.sensitivity, DEFAULTS.sensitivity),
        mortalityEarly: unit(task.mortalityEarly, DEFAULTS.mortalityEarly),
        mortalityLate: unit(task.mortalityLate, DEFAULTS.mortalityLate),
        screenCost: Math.max(0, task.screenCost ?? DEFAULTS.screenCost),
        earlyCost: Math.max(0, task.earlyCost ?? DEFAULTS.earlyCost),
        lateCost: Math.max(0, task.lateCost ?? DEFAULTS.lateCost),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = normalize(input);
    const {
        horizon,
        incidence,
        progression,
        sensitivity,
        mortalityEarly,
        mortalityLate,
        screenCost,
        earlyCost,
        lateCost,
    } = cfg;

    const reward = (state: number, screen: boolean): number => {
        const base = (QUALITY[state] ?? 0) - (state === 2 ? earlyCost : state === 3 ? lateCost : 0);
        return screen ? base - screenCost : base;
    };
    const transitions = (state: number, screen: boolean): number[] => {
        const next = [0, 0, 0, 0, 0];
        if (state === 4) {
            next[4] = 1;
        } else if (state === 0) {
            next[0] = 1 - incidence;
            next[1] = incidence;
        } else if (state === 1) {
            if (screen) {
                next[2] = sensitivity;
                next[3] = (1 - sensitivity) * progression;
                next[1] = (1 - sensitivity) * (1 - progression);
            } else {
                next[3] = progression;
                next[1] = 1 - progression;
            }
        } else if (state === 2) {
            next[4] = mortalityEarly;
            next[2] = 1 - mortalityEarly;
        } else {
            next[4] = mortalityLate;
            next[3] = 1 - mortalityLate;
        }
        return next;
    };

    const values: number[][] = Array.from({ length: horizon + 1 }, () =>
        new Array<number>(5).fill(0),
    );
    const policy: boolean[][] = Array.from({ length: horizon }, () =>
        new Array<boolean>(5).fill(false),
    );
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values),
        edges: [],
        description: `Plan ${horizon} years of screening over ${STATE_NAMES.length} health states.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { horizon, states: STATE_NAMES.length, sensitivity, screenCost },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            values,
            new Map<string, EntityState>(
                STATE_NAMES.map(
                    (_name, s) => [`${horizon},${s}`, "sorted"] as [string, EntityState],
                ),
            ),
        ),
        edges: [],
        description: "Terminal row: no reward or cost remains after the last year.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { horizon },
    };
    step += 1;

    for (let t = horizon - 1; t >= 0; t -= 1) {
        yield {
            stepNumber: step,
            entities: makeCells(values),
            edges: [],
            description: `Year ${t}: evaluate screening against watchful waiting using year ${t + 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { year: t },
        };
        step += 1;

        for (let s = 0; s < 5; s += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([[`${t},${s}`, "comparing"]]),
                ),
                edges: [],
                description: `State ${STATE_NAMES[s]} in year ${t}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { year: t, state: s, name: STATE_NAMES[s] },
            };
            step += 1;

            const noScreenNext = transitions(s, false);
            const noScreen =
                reward(s, false) +
                noScreenNext.reduce((sum, p, next) => sum + p * (values[t + 1]?.[next] ?? 0), 0);
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([[`${t},${s}`, "active"]]),
                ),
                edges: [],
                description: `No screen: reward ${Math.round(reward(s, false) * 100) / 100} plus continuation ${Math.round((noScreen - reward(s, false)) * 100) / 100} = ${Math.round(noScreen * 100) / 100}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { year: t, state: s, action: "none", value: noScreen },
            };
            step += 1;

            const screenNext = transitions(s, true);
            const screen =
                reward(s, true) +
                screenNext.reduce((sum, p, next) => sum + p * (values[t + 1]?.[next] ?? 0), 0);
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([[`${t},${s}`, "active"]]),
                ),
                edges: [],
                description: `Screen: reward ${Math.round(reward(s, true) * 100) / 100} plus continuation ${Math.round((screen - reward(s, true)) * 100) / 100} = ${Math.round(screen * 100) / 100}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { year: t, state: s, action: "screen", value: screen },
            };
            step += 1;

            values[t]![s] = Math.max(noScreen, screen);
            policy[t]![s] = screen > noScreen;
            yield {
                stepNumber: step,
                entities: makeCells(
                    values,
                    new Map<string, EntityState>([[`${t},${s}`, "sorted"]]),
                ),
                edges: [],
                description: `V[${t}][${STATE_NAMES[s]}] = ${Math.round((values[t]?.[s] ?? 0) * 100) / 100}; screening is ${policy[t]?.[s] ? "optimal" : "not optimal"}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    year: t,
                    state: s,
                    value: values[t]?.[s] ?? 0,
                    screen: policy[t]?.[s] ?? false,
                },
            };
            step += 1;
        }
    }

    const screenYears: number[] = [];
    for (let t = 0; t < horizon; t += 1) {
        if (policy[t]?.[0] || policy[t]?.[1]) screenYears.push(t);
    }
    const answer = values[0]?.[0] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(values, new Map<string, EntityState>([["0,0", "sorted"]])),
        edges: [],
        description: `Optimal expected quality-adjusted value ${Math.round(answer * 100) / 100}; screening is chosen in years ${screenYears.length > 0 ? screenYears.join(", ") : "none"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer, screenYears, horizon },
    };
}

const module: AlgorithmModule = {
    id: "cancer-screening-dp",
    name: "Cancer Screening MDP",
    category: "dynamic-programming",
    complexity: { time: "O(T\u00b7S\u00b2)", space: "O(T\u00b7S)" },
    defaultInput: {
        horizon: DEFAULTS.horizon,
        incidence: DEFAULTS.incidence,
        progression: DEFAULTS.progression,
        sensitivity: DEFAULTS.sensitivity,
        mortalityEarly: DEFAULTS.mortalityEarly,
        mortalityLate: DEFAULTS.mortalityLate,
        screenCost: DEFAULTS.screenCost,
        earlyCost: DEFAULTS.earlyCost,
        lateCost: DEFAULTS.lateCost,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up V with a row per year plus a terminal row and a column per health state",
        "terminal row: V[horizon][s] <- 0",
        "for year t from last to first",
        "for state s from healthy to dead",
        "noScreen <- reward(s) + sum over s' of P(s'|s, no screen)*V[t+1][s']",
        "screen <- reward(s) - screenCost + sum over s' of P(s'|s, screen)*V[t+1][s']; V[t][s] <- max(noScreen, screen); policy[t][s] <- argmax",
        "report V[0][healthy] and the screening years chosen along the optimal policy",
    ],
    education: {
        intuition:
            "Screening finds a silent cancer early, when treatment is cheap and survival is high, but it costs money and most screens of healthy people find nothing. The value of a screen therefore depends on how likely the patient is to be in the preclinical state and on how much better early detection is than waiting for symptoms. Backward induction compares those forces at every age and state, and the optimal policy can switch on and off as the balance changes.",
        invariants: [
            "V[t][s] is the maximum expected quality-adjusted value from year t onward starting in health state s.",
            "The terminal row is zero for every state.",
            "Every transition probability vector is nonnegative and sums to one.",
            "The prevalence of preclinical disease only enters through the transition from healthy to preclinical.",
        ],
        correctness:
            "For each state the two actions are exhaustive, and their continuation values use the already-optimal next-year table. The expected value of an action is its immediate reward plus the probability-weighted sum of next states, so the maximum is the optimal value by the principle of optimality. Induction from the terminal row back to year zero proves every entry, and the stored argmax is an optimal policy.",
        complexityRationale:
            "There are (T+1)*S table entries, and each one evaluates two actions over at most S successor states, giving O(T*S^2) time. The value and policy tables hold O(T*S) entries.",
        uses: [
            "Health-economic evaluation of screening programs",
            "Breast, cervical, and colorectal screening policy comparisons",
            "Teaching finite-horizon Markov decision processes",
        ],
        references: [
            "Sonnenberg and Beck, Markov models in medical decision making, Medical Decision Making, 1993",
            "Zauber, Lansdorp-Vogelaar, Knudsen, et al., Evaluating test strategies for colorectal cancer screening, Annals of Internal Medicine, 2009",
            "Bertsekas, Dynamic Programming and Optimal Control, Volume 1, Athena Scientific",
        ],
        workedExample:
            "In the first year a healthy patient gains 1.0 from staying healthy, while a screen costs 0.5 and finds nothing, so healthy states rarely screen. A preclinical patient who screens gains early detection with probability 0.8, cutting the death probability from 0.2 to 0.02, so the DP chooses screening there. The balance shifts as the horizon shortens, and the policy table shows exactly where.",
    },
};

export default module;
