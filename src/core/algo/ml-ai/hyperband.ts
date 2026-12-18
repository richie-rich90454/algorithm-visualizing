/**
 * hyperband.ts - Hyperband Resource Allocation
 *
 * Hyperband tunes hyperparameters by running many cheap trials and repeatedly
 * discarding the worst fraction. It plays several brackets at once: a bracket
 * with a small starting budget runs many configurations briefly, while another
 * gives a few configurations a large budget. Every bracket spends the same
 * total budget, which balances broad exploration against deep exploitation
 * without any model of the objective.
 *
 * Time:  O(brackets * configurations * resource) objective evaluations
 * Space: O(configurations per bracket)
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface HyperbandInput {
    poolSize?: number;
    maxResource?: number;
    eta?: number;
    seed?: number;
}

/** Seeded 32-bit generator so every run replays identically. */
export function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Deterministic stand-in objective: a multimodal landscape over config ids. */
export function evaluate(config: number, resource: number, seed: number): number {
    const base = Math.exp(-(((config % 13) - 6) ** 2) / 8);
    let hash =
        Math.imul(config + 1, 374761393) ^
        Math.imul(resource + 1, 668265263) ^
        Math.imul(seed + 1, 2147483647);
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    hash ^= hash >>> 16;
    return base + 0.05 * ((hash >>> 0) / 4294967296 - 0.5);
}

function makeBars(
    configs: number[],
    scores: number[],
    resource: number,
    kept: Set<number>,
    done: boolean,
): VisualEntity[] {
    return configs.map((config, index) => {
        const score = scores[index] ?? 0;
        return {
            id: `bar-${resource}-${index}-${config}`,
            type: "bar" as const,
            label: `c${config}`,
            value: score,
            state: done ? "sorted" : kept.has(index) ? "sorted" : "comparing",
            x: index * 12,
            y: 0,
            width: 8,
            height: Math.max(4, score * 80),
            metadata: { config, score, resource, index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HyperbandInput | null) ?? {};
    const poolSize = Math.max(2, Math.floor(Number(task.poolSize ?? 40)) || 40);
    // shortcut: cap the resource so the exponential bracket schedule stays bounded, raise it for larger runs.
    const maxResource = Math.min(
        4096,
        Math.max(1, Math.floor(Number(task.maxResource ?? 27)) || 27),
    );
    const eta = Math.max(2, Math.floor(Number(task.eta ?? 3)) || 3);
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 12345)) || 12345);
    const sMax = Math.max(0, Math.floor(Math.log(maxResource) / Math.log(eta)));
    const budget = (sMax + 1) * maxResource;

    let step = 0;
    let bestConfig = -1;
    let bestScore = -Infinity;
    let totalBudget = 0;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Hyperband with R = ${maxResource}, eta = ${eta}, ${sMax + 1} bracket(s), and a per-bracket budget of ${budget}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { eta, maxResource, sMax, budget, poolSize, seed },
    };
    step += 1;

    for (let s = sMax; s >= 0; s -= 1) {
        const n = Math.ceil(((sMax + 1) * eta ** s) / (s + 1));
        const startResource = Math.max(1, Math.floor(maxResource * eta ** -s));
        const rng = mulberry32((seed + 101 * s) >>> 0);
        let survivors: number[] = Array.from({ length: n }, () => Math.floor(rng() * poolSize));
        let resource = startResource;
        let finalRoundScore = -Infinity;

        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: `Bracket ${s}: ${n} configurations start with ${startResource} unit(s) of resource.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { bracket: s, n, startResource, eta, totalBudget },
        };
        step += 1;

        for (let round = 0; round <= s; round += 1) {
            const trials = survivors.length;
            const scores = survivors.map((config) => evaluate(config, resource, seed));
            const ranked = survivors
                .map((config, index) => ({ config, score: scores[index] ?? 0, index }))
                .sort((a, b) => b.score - a.score || a.index - b.index);
            const keepCount = Math.max(1, Math.floor(trials / eta));
            const kept = new Set(ranked.slice(0, keepCount).map((entry) => entry.index));
            totalBudget += trials * resource;

            yield {
                stepNumber: step,
                entities: makeBars(survivors, scores, resource, kept, false),
                edges: [],
                description: `Bracket ${s}, round ${round}: evaluated ${trials} configuration(s) at resource ${resource}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: {
                    bracket: s,
                    round,
                    trials,
                    resource,
                    scores,
                    configs: survivors,
                    bestRoundScore: ranked[0]?.score ?? 0,
                    totalBudget,
                },
            };
            step += 1;

            survivors = ranked.slice(0, keepCount).map((entry) => entry.config);
            if (round === s) finalRoundScore = ranked[0]?.score ?? -Infinity;
            yield {
                stepNumber: step,
                entities: makeBars(
                    ranked.slice(0, keepCount).map((entry) => entry.config),
                    ranked.slice(0, keepCount).map((entry) => entry.score),
                    resource,
                    new Set(ranked.slice(0, keepCount).map((_, index) => index)),
                    true,
                ),
                edges: [],
                description: `Kept the best ${keepCount} of ${trials}; the next round gets ${resource * eta} unit(s).`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    bracket: s,
                    round,
                    kept: survivors,
                    resource,
                    nextResource: resource * eta,
                    totalBudget,
                },
            };
            step += 1;
            resource *= eta;
        }

        const bracketBest = survivors[0] ?? -1;
        const bracketScore = finalRoundScore;
        if (bracketScore > bestScore) {
            bestScore = bracketScore;
            bestConfig = bracketBest;
        }
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: `Bracket ${s} finished; the best configuration so far is ${bestConfig} with score ${bestScore.toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { bracket: s, bestConfig, bestScore, totalBudget },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: [
            {
                id: `bar-best-${bestConfig}`,
                type: "bar" as const,
                label: `c${bestConfig}`,
                value: bestScore,
                state: "sorted" as const,
                x: 0,
                y: 0,
                width: 8,
                height: Math.max(4, bestScore * 80),
                metadata: { config: bestConfig, score: bestScore, totalBudget },
            },
        ],
        edges: [],
        description: `Done: configuration ${bestConfig} won with score ${bestScore.toFixed(3)} after ${totalBudget} units of simulated work.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { bestConfig, bestScore, totalBudget, brackets: sMax + 1 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Most hyperparameter configurations are obviously bad after a short run, so there is no reason to give every one a full budget. Hyperband runs a tournament: evaluate many candidates cheaply, keep the best fraction, and give the survivors more resources. It repeats this at several scales because the ideal trade between many cheap trials and a few expensive ones depends on how noisy the objective is.",
        invariants: [
            "Within a bracket each round keeps exactly one over eta of the survivors, rounded down but never below one.",
            "The resource doubles or triples by eta every round while the survivor count shrinks by the same factor.",
            "Every bracket spends roughly the same total budget, (s_max + 1) times R.",
        ],
        correctness:
            "Successive halving is optimal in the simple stochastic-bandit model when the budget per round is fixed: the fraction of configurations that can be eliminated is exactly set by eta, and the surviving set contains the best configuration with high probability once the scores separate. Hyperband hedges against not knowing the right starting budget by running one bracket for every possible value of s. Since one of those brackets uses the budget allocation closest to the unknown optimum, its regret is within a logarithmic factor of the best fixed allocation.",
        complexityRationale:
            "A bracket with starting resource r evaluates n configurations, then n over eta at eta r, and so on, so its cost is n r times the number of rounds divided by a geometric factor, about B. There are s_max + 1 brackets, giving O(B log_eta R) objective evaluations in the worst case. Only the surviving configurations and their scores are stored, O(n) space per bracket.",
        uses: [
            "Tuning learning rates and architecture choices for deep networks",
            "AutoML pipelines with expensive training jobs",
            "Any noisy optimization where early results predict final quality",
        ],
        references: [
            "Li, Jamieson, DeSalvo, Rostamizadeh, and Talwalkar, Hyperband: A Novel Bandit-Based Approach to Hyperparameter Optimization, 2018",
            "Jamieson and Talwalkar, Non-stochastic Best Arm Identification and Hyperparameter Optimization, 2016",
        ],
        workedExample:
            "With R = 27 and eta = 3 there are four brackets. The most aggressive bracket starts 27 configurations at resource 1 and keeps 9, then 3, then 1 at resource 27. The most conservative starts 4 configurations directly at resource 27. Both spend 108 units, but the aggressive bracket explores far more configurations while the conservative one only trusts long runs.",
    },
    id: "hyperband",
    name: "Hyperband",
    category: "ml-ai",
    complexity: { time: "O(B log_eta R)", space: "O(n)" },
    defaultInput: { poolSize: 40, maxResource: 27, eta: 3, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "set the budget R, the reduction factor eta, and the bracket count s_max = floor(log_eta R)",
        "for each bracket s from s_max down to zero set n = ceil((s_max+1) eta^s / (s+1)) and r = R eta^-s",
        "evaluate the surviving configurations for the current resource budget",
        "keep the best one over eta fraction and multiply the budget by eta",
        "record the best configuration seen across all brackets",
        "done: report the best configuration and its score",
    ],
};

export default module;
