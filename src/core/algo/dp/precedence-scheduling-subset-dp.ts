/**
 * precedence-scheduling-subset-dp.ts - Single-Machine Scheduling with
 * Precedence Constraints by Subset Dynamic Programming.
 *
 * We must sequence n jobs on one machine. Job j needs `durations[j]` time and
 * carries weight `weights[j]`; `precedence[j]` lists jobs that must finish
 * before j starts. The objective is the weighted sum of completion times,
 * sum_j weights[j] * C[j], which models average weighted flow time.
 *
 * A schedule is built by appending one eligible job at a time. If S is the set
 * already scheduled, every job in S completes by time P(S) = sum of their
 * durations, so appending j costs weights[j] * (P(S) + durations[j]):
 *
 *   dp[S + {j}] = min(dp[S + {j}],
 *                     dp[S] + weights[j] * (P(S) + durations[j]))
 *
 * over jobs j whose predecessors all lie in S. Time O(2^n * n), space O(2^n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    durations?: number[];
    weights?: number[];
    precedence?: number[][];
}

const DEFAULTS = {
    durations: [3, 2, 4, 2],
    weights: [1, 3, 2, 1],
    precedence: [[], [0], [0], [1, 2]],
};

function makeCells(
    dp: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return dp.map((value, mask) => ({
        id: `cell-${mask}`,
        type: "cell" as const,
        label: Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "-",
        value: Number.isFinite(value) ? value : 0,
        state: states.get(mask) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: mask, mask },
    }));
}

function normalize(input: unknown): { durations: number[]; weights: number[]; precedence: number[][] } {
    const task = (input as Input | null) ?? {};
    const rawDurations = Array.isArray(task.durations) && task.durations.length > 0
        ? task.durations
        : DEFAULTS.durations;
    const n = Math.max(1, Math.min(8, rawDurations.length));
    const durations = Array.from({ length: n }, (_v, j) =>
        Math.max(1, Math.min(9, Math.floor(Number(rawDurations[j] ?? 1)))));
    const weights = Array.from({ length: n }, (_v, j) =>
        Math.max(1, Math.min(9, Math.floor(Number(task.weights?.[j] ?? 1)))));
    const precedence = Array.from({ length: n }, (_v, j) => {
        const raw = Array.isArray(task.precedence?.[j]) ? task.precedence[j] ?? [] : [];
        return [...new Set(raw.filter((p) => Number.isInteger(p) && p >= 0 && p < j))];
    });
    return { durations, weights, precedence };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { durations, weights, precedence } = normalize(input);
    const n = durations.length;
    const size = 1 << n;
    const total = new Array<number>(size).fill(0);
    for (let mask = 1; mask < size; mask += 1) {
        const bit = mask & -mask;
        const j = 31 - Math.clz32(bit);
        total[mask] = (total[mask ^ bit] ?? 0) + (durations[j] ?? 0);
    }

    const dp = new Array<number>(size).fill(Number.POSITIVE_INFINITY);
    const choice = new Array<number>(size).fill(-1);
    dp[0] = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Sequence ${n} jobs on one machine, respecting precedence and minimizing weighted completion time.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { subsets: size, jobs: n, durations, weights },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Precompute P[S] for every subset; the full set takes ${total[size - 1] ?? 0} time units.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { subsets: size, makespan: total[size - 1] ?? 0 },
    };
    step += 1;

    for (let mask = 0; mask < size; mask += 1) {
        if (!Number.isFinite(dp[mask])) continue;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map<number, EntityState>([[mask, "comparing"]])),
            edges: [],
            description: `Subset ${mask}: ${mask.toString(2).padStart(n, "0")} is scheduled with cost ${Math.round((dp[mask] ?? 0) * 100) / 100}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { mask, cost: dp[mask] ?? 0, finishedAt: total[mask] ?? 0 },
        };
        step += 1;

        for (let j = 0; j < n; j += 1) {
            const bit = 1 << j;
            if ((mask & bit) !== 0) continue;
            if (!(precedence[j] ?? []).every((p) => (mask & (1 << p)) !== 0)) continue;
            const target = mask | bit;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<number, EntityState>([
                    [mask, "comparing"],
                    [target, "active"],
                ])),
                edges: [],
                description: `Job ${j} is eligible: all of its predecessors lie in the subset.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { mask, job: j, target },
            };
            step += 1;

            const completion = (total[mask] ?? 0) + (durations[j] ?? 0);
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<number, EntityState>([[target, "active"]])),
                edges: [],
                description: `Job ${j} finishes at ${completion} = ${total[mask] ?? 0} + ${durations[j] ?? 0}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { mask, job: j, completion },
            };
            step += 1;

            const candidate = (dp[mask] ?? 0) + (weights[j] ?? 0) * completion;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<number, EntityState>([[target, "active"]])),
                edges: [],
                description: `Candidate cost ${Math.round(candidate * 100) / 100} = ${Math.round((dp[mask] ?? 0) * 100) / 100} + ${weights[j] ?? 0} * ${completion}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { mask, job: j, candidate },
            };
            step += 1;

            if (candidate < (dp[target] ?? Number.POSITIVE_INFINITY)) {
                dp[target] = candidate;
                choice[target] = j;
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map<number, EntityState>([[target, "sorted"]])),
                    edges: [],
                    description: `Improved subset ${target}: its best cost is now ${Math.round(candidate * 100) / 100}.`,
                    codeLineNumber: 6,
                    layout: "grid",
                    meta: { mask, job: j, target, cost: candidate },
                };
                step += 1;
            }
        }
    }

    const order: number[] = [];
    let mask = size - 1;
    while (mask !== 0) {
        const j = choice[mask] ?? -1;
        if (j < 0) break;
        order.unshift(j);
        mask ^= 1 << j;
    }
    const answer = dp[size - 1] ?? Number.POSITIVE_INFINITY;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map<number, EntityState>([[size - 1, "sorted"]])),
        edges: [],
        description: `Optimal weighted completion cost ${Math.round(answer * 100) / 100} with order ${order.join(" -> ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { answer, order, subsets: size, jobs: n },
    };
}

const module: AlgorithmModule = {
    id: "precedence-scheduling-subset-dp",
    name: "Precedence Scheduling (Subset DP)",
    category: "dynamic-programming",
    complexity: { time: "O(2^n\u00b7n)", space: "O(2^n)" },
    defaultInput: {
        durations: DEFAULTS.durations,
        weights: DEFAULTS.weights,
        precedence: DEFAULTS.precedence,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp over all subsets with dp[empty] <- 0 and the rest to infinity",
        "compute the total processing time P[S] of every subset S",
        "for each subset S in increasing order",
        "for each job j not in S whose predecessors all lie in S",
        "completion <- P[S] + duration[j]",
        "candidate <- dp[S] + weight[j] * completion",
        "if candidate < dp[S + j] then dp[S + j] <- candidate and remember j",
        "report dp[all jobs] and backtrack the optimal order",
    ],
    education: {
        intuition:
            "Appending a job to a partial schedule delays it and every job after it, but the subset DP sidesteps that bookkeeping: once the set S is fixed, its total duration is fixed too, so the cost of adding j depends only on S and j. Precedence simply filters which jobs may be appended. Enumerating subsets therefore covers every feasible prefix exactly once.",
        invariants: [
            "dp[S] is the minimum weighted completion cost over all feasible orders of exactly the jobs in S.",
            "P[S] equals the sum of durations in S and is the completion time of the last job of any order of S.",
            "A job enters the subset only after every predecessor is already present.",
        ],
        correctness:
            "Every feasible schedule is a chain of subsets starting at the empty set and ending at the full set, and each step appends one eligible job. The recurrence charges each appended job at its true completion time, so the cost of the chain equals the schedule's weighted completion sum. By induction on subset size, dp[S] is the best cost for each S, and the recorded choice pointers rebuild an order attaining dp[full].",
        complexityRationale:
            "There are 2^n subsets and each one inspects at most n jobs, giving O(2^n*n) time. The dp and choice arrays each hold 2^n entries, so space is O(2^n). The precomputed duration table also uses 2^n entries.",
        uses: [
            "Single-machine sequencing with job precedence and flow-time objectives",
            "Small project scheduling where an exact optimum is required",
            "Teaching the connection between subset DP and scheduling orders",
        ],
        references: [
            "Lawler, Lenstra, Rinnooy Kan, and Shmoys, Sequencing and Scheduling, Wiley, 1993",
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Held and Karp, A dynamic programming approach to sequencing problems, SIAM Journal on Applied Mathematics, 1962",
        ],
        workedExample:
            "With durations 3, 2, 4, 2, weights 1, 3, 2, 1, and precedence 1<-0, 2<-0, 3<-1,2, the best order is 0, 1, 2, 3. Completion times are 3, 5, 9, 11, so the cost is 1*3 + 3*5 + 2*9 + 1*11 = 47, which is the value reported for the full subset.",
    },
};

export default module;
