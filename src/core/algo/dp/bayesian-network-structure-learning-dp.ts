/**
 * bayesian-network-structure-learning-dp.ts - Exact Bayesian network structure
 * learning by dynamic programming over variable subsets.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a data set over n discrete variables, the goal is the directed acyclic
 * graph (a Bayesian network) with the highest BIC score. A DAG has a
 * topological order, so it can be built by choosing the last variable of a
 * subset and giving it any parents from the remaining variables:
 *
 *   best[v][P] = max over parent sets Q of P of localScore(v, Q)
 *   dp[S]      = max over v in S of dp[S - {v}] + best[v][S - {v}]
 *
 * The local score of v with parents Q is the log-likelihood of the conditional
 * tables minus a BIC penalty for the number of free parameters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * 2^n + n^2 * 2^n) for the scores, plus the data pass
 *   Space: O(n * 2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 lists every variable subset, row 1 holds dp values, row 2 holds
 *     the last variable chosen for that subset.
 *   - The subset being solved is YELLOW (comparing), its predecessor is PINK
 *     (highlight), and a finished subset is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Restricting parents to the predecessors in an order loses no DAG,
 *     because every DAG admits a topological order.
 *   - The BIC penalty keeps spurious edges out when the data is small.
 *   - Ties are broken by a fixed enumeration order, so output is deterministic.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_VARIABLES = ["Rain", "Sprinkler", "WetGrass", "Cloudy"];
const DEFAULT_SAMPLES: number[][] = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 1, 0],
    [0, 1, 0, 0],
    [0, 1, 1, 0],
    [1, 0, 0, 0],
    [1, 1, 1, 0],
    [1, 1, 1, 1],
    [1, 1, 0, 1],
    [1, 0, 1, 1],
    [1, 0, 0, 1],
];

interface Task {
    variables: string[];
    samples: number[][];
}

function normalize(input: unknown): Task {
    const raw = (input as { variables?: unknown; samples?: unknown } | null) ?? {};
    const variables =
        Array.isArray(raw.variables) && raw.variables.length > 0
            ? raw.variables.slice(0, 5).map((entry, index) => String(entry ?? `X${index + 1}`))
            : DEFAULT_VARIABLES;
    const samples = Array.isArray(raw.samples)
        ? raw.samples
              .filter((row): row is unknown[] => Array.isArray(row) && row.length === variables.length)
              .slice(0, 200)
              .map((row) => row.map((value) => Math.max(0, Math.min(3, Math.floor(Number(value) || 0)))))
        : DEFAULT_SAMPLES;
    return { variables, samples: samples.length > 0 ? samples : DEFAULT_SAMPLES };
}

/** Number of distinct values each variable takes, at least one. */
function cardinalities(task: Task): number[] {
    return task.variables.map((_name, v) => {
        let max = 0;
        for (const row of task.samples) max = Math.max(max, row[v] ?? 0);
        return Math.max(1, max + 1);
    });
}

/** BIC score of variable v with the given parent set. */
function localScore(task: Task, cardinality: number[], v: number, parents: number[]): number {
    const parentConfigs = parents.reduce((total, p) => total * (cardinality[p] ?? 1), 1);
    const counts: number[][] = Array.from({ length: parentConfigs }, () =>
        new Array<number>(cardinality[v] ?? 1).fill(0),
    );
    const totals = new Array<number>(parentConfigs).fill(0);
    for (const row of task.samples) {
        let config = 0;
        for (const p of parents) config = config * (cardinality[p] ?? 1) + (row[p] ?? 0);
        const value = row[v] ?? 0;
        counts[config]![value] = (counts[config]![value] ?? 0) + 1;
        totals[config] = (totals[config] ?? 0) + 1;
    }
    let logLikelihood = 0;
    for (let config = 0; config < parentConfigs; config += 1) {
        const total = totals[config] ?? 0;
        if (total === 0) continue;
        for (const count of counts[config] ?? []) {
            if (count > 0) logLikelihood += count * Math.log(count / total);
        }
    }
    const freeParameters = ((cardinality[v] ?? 1) - 1) * parentConfigs;
    const penalty = 0.5 * Math.log(task.samples.length) * freeParameters;
    return logLikelihood - penalty;
}

function maskMembers(mask: number): number[] {
    const members: number[] = [];
    for (let bit = 0; bit < 31; bit += 1) if ((mask & (1 << bit)) !== 0) members.push(bit);
    return members;
}

function subsetLabel(mask: number, variables: string[]): string {
    const members = maskMembers(mask);
    if (members.length === 0) return "∅";
    return members.map((v) => variables[v]?.slice(0, 2) ?? "?").join(",");
}

function makeCells(rows: Array<Array<number | string>>, states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(value),
                value: typeof value === "number" ? value : String(value),
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

function formatScore(value: number): string {
    return Number.isFinite(value) ? value.toFixed(2) : "·";
}

/**
 * The structure learning generator.
 *
 * @param input `{ variables, samples }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const n = task.variables.length;
    const full = (1 << n) - 1;
    const cardinality = cardinalities(task);
    let step = 0;

    const local: number[][] = Array.from({ length: n }, () => new Array<number>(1 << n).fill(Number.NEGATIVE_INFINITY));
    for (let v = 0; v < n; v += 1) {
        for (let mask = 0; mask <= full; mask += 1) {
            if ((mask & (1 << v)) !== 0) continue;
            local[v]![mask] = localScore(task, cardinality, v, maskMembers(mask));
        }
    }

    const bestParent: number[][] = Array.from({ length: n }, () => new Array<number>(1 << n).fill(Number.NEGATIVE_INFINITY));
    const bestMask: number[][] = Array.from({ length: n }, () => new Array<number>(1 << n).fill(0));
    for (let v = 0; v < n; v += 1) {
        for (let mask = 0; mask <= full; mask += 1) {
            let best = Number.NEGATIVE_INFINITY;
            let arg = 0;
            for (let sub = mask; ; sub = (sub - 1) & mask) {
                const candidate = local[v]![sub] ?? Number.NEGATIVE_INFINITY;
                if ((mask & (1 << v)) === 0 && candidate > best) {
                    best = candidate;
                    arg = sub;
                }
                if (sub === 0) break;
            }
            bestParent[v]![mask] = best;
            bestMask[v]![mask] = arg;
        }
    }

    const subsetRow = Array.from({ length: 1 << n }, (_v, mask) => subsetLabel(mask, task.variables));
    const dp = new Array<number>(1 << n).fill(Number.NEGATIVE_INFINITY);
    const last = new Array<number>(1 << n).fill(-1);
    const emptyDpRow = (): string[] => dp.map((value) => (Number.isFinite(value) ? formatScore(value) : "·"));

    const frame = (
        line: number,
        entities: VisualEntity[],
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { variables: [...task.variables], ...meta },
    });

    const localRows = task.variables.map((_name, v) => local[v]!.map((value) => formatScore(value)));
    yield frame(
        0,
        makeCells(localRows, new Map([[`0,0`, "active"]])),
        `Score every variable against every parent set over ${task.samples.length} samples.`,
        { rows: n, columns: 1 << n },
    );

    const bestRows = task.variables.map((_name, v) => bestParent[v]!.map((value) => formatScore(value)));
    yield frame(
        1,
        makeCells(bestRows, new Map()),
        "For each parent mask, keep the best scoring parent subset and its mask.",
        { rows: n, columns: 1 << n },
    );

    dp[0] = 0;
    yield frame(
        2,
        makeCells([subsetRow, emptyDpRow(), last.map((v) => (v < 0 ? "·" : task.variables[v] ?? "?"))], new Map([["1,0", "sorted"]])),
        "Base case: the empty variable set scores zero and has no last variable.",
        { subset: 0, dp: 0 },
    );

    for (let size = 1; size <= n; size += 1) {
        for (let mask = 1; mask <= full; mask += 1) {
            if (maskMembers(mask).length !== size) continue;
            yield frame(
                3,
                makeCells([subsetRow, emptyDpRow(), last.map((v) => (v < 0 ? "·" : task.variables[v] ?? "?"))], new Map([[`1,${mask}`, "active"]])),
                `Solve the ${size}-variable subset {${subsetLabel(mask, task.variables)}}.`,
                { subset: mask, size },
            );
            for (let v = 0; v < n; v += 1) {
                if ((mask & (1 << v)) === 0) continue;
                const prev = mask ^ (1 << v);
                const candidate = (dp[prev] ?? Number.NEGATIVE_INFINITY) + (bestParent[v]![prev] ?? Number.NEGATIVE_INFINITY);
                const states = new Map<string, EntityState>([
                    [`1,${mask}`, "comparing"],
                    [`1,${prev}`, "highlight"],
                ]);
                yield frame(
                    4,
                    makeCells([subsetRow, emptyDpRow(), last.map((x) => (x < 0 ? "·" : task.variables[x] ?? "?"))], states),
                    `Put ${task.variables[v]} last: dp[{${subsetLabel(prev, task.variables)}}] + best = ${formatScore(candidate)}.`,
                    { subset: mask, variable: v, previous: prev, candidate },
                );
                if (candidate > (dp[mask] ?? Number.NEGATIVE_INFINITY) + 1e-12) {
                    dp[mask] = candidate;
                    last[mask] = v;
                }
            }
            yield frame(
                5,
                makeCells([subsetRow, emptyDpRow(), last.map((v) => (v < 0 ? "·" : task.variables[v] ?? "?"))], new Map([[`1,${mask}`, "sorted"]])),
                `Subset {${subsetLabel(mask, task.variables)}} finishes with dp = ${formatScore(dp[mask] ?? 0)} and last ${task.variables[last[mask] ?? 0]}.`,
                { subset: mask, dp: dp[mask] ?? 0, last: last[mask] ?? -1 },
            );
        }
    }

    const order: number[] = [];
    for (let mask = full; mask !== 0; mask ^= 1 << (last[mask] ?? 0)) order.unshift(last[mask] ?? 0);
    yield frame(
        6,
        makeCells([order.map((v) => task.variables[v] ?? "?"), order.map((_v, i) => i)], new Map()),
        `Peel the choices back to get the order ${order.map((v) => task.variables[v]).join(" -> ")}.`,
        { order: [...order] },
    );

    const parents: number[][] = Array.from({ length: n }, () => []);
    let earlier = 0;
    for (const v of order) {
        parents[v] = maskMembers(bestMask[v]![earlier] ?? 0);
        earlier |= 1 << v;
        const parentRow = parents.map((list, index) => {
            if (index === v) return list.map((p) => task.variables[p]).join(",") || "∅";
            return list.map((p) => task.variables[p]).join(",") || "·";
        });
        yield frame(
            7,
            makeCells(
                [task.variables, parentRow],
                new Map([[`0,${v}`, "pivot"], ...parents[v]!.map((p) => [`0,${p}`, "highlight"] as [string, EntityState])]),
            ),
            `${task.variables[v]} takes parents {${parents[v]!.map((p) => task.variables[p]).join(", ") || "none"}}.`,
            { variable: v, parents: [...parents[v]!] },
        );
    }

    const answer = dp[full] ?? 0;
    yield frame(
        8,
        makeCells(
            [task.variables, parents.map((list) => list.map((p) => task.variables[p]).join(",") || "∅")],
            new Map(task.variables.map((_name, v) => [`1,${v}`, "sorted"] as [string, EntityState])),
        ),
        `Done: best BIC score ${formatScore(answer)} with ${parents.reduce((total, list) => total + list.length, 0)} edges.`,
        { score: answer, parents, order: [...order] },
    );
}

/** The Bayesian network structure learning module. */
const module: AlgorithmModule = {
    id: "bayesian-network-structure-learning-dp",
    name: "Bayesian Network Structure Learning",
    category: "dynamic-programming",
    complexity: { time: "O(n² · 2^n + n · 2^n · m)", space: "O(n · 2^n)" },
    defaultInput: { variables: DEFAULT_VARIABLES, samples: DEFAULT_SAMPLES },
    visualType: "grid",
    run,
    pseudocode: [
        "set up local scores for every variable and candidate parent set",
        "best[v][P] <- max local score of v over parent subsets of P, with its argmax",
        "dp[empty] <- 0; no DAG edges yet",
        "for each variable set S in increasing size",
        "  for each v in S: candidate <- dp[S - {v}] + best[v][S - {v}]",
        "  dp[S] <- best candidate; last[S] <- the v that achieved it",
        "reconstruct a topological order by peeling last[full] back to the empty set",
        "for each variable v: parents[v] <- argmax parent set inside the earlier variables",
        "done: dp[all] is the best total score over every DAG",
    ],
    education: {
        intuition:
            "A Bayesian network score splits over variables: once a variable's parents are fixed, its contribution depends only on that local family. Any DAG can be written in a topological order, so the algorithm asks which variable is last and lets it choose parents from the variables before it. Memoizing the best score for every subset avoids repeating work across orders.",
        invariants: [
            "dp[S] is the best total score of a DAG whose variables are exactly S.",
            "last[S] is the final variable of an optimal order for S.",
            "best[v][P] is the largest local score of v using only parents from P.",
        ],
        correctness:
            "For any DAG on S, pick a sink v in a topological order. Removing v leaves a DAG on S-{v} whose score is at most dp[S-{v}], and v's family is one of the parent sets counted by best[v][S-{v}]. Hence every DAG is bounded by the recurrence. Conversely, an optimal predecessor DAG plus v's optimal family is itself a DAG, so every candidate is achievable. Induction on |S| proves the two sides are equal.",
        complexityRationale:
            "There are 2^n subsets, and each examines at most n last variables. Local scores cost O(m) per variable-parent pair, with n·2^n pairs. The best-parent table is filled by enumerating submasks, O(3^n) in the worst case, which is dominated by the subset loop for small n. Memory is O(n·2^n) for the tables.",
        uses: [
            "Learning causal or diagnostic models from observational data",
            "Feature dependency selection when interpretability matters",
            "Exact baseline for heuristic structure search in bioinformatics",
        ],
        references: [
            "Silander, T. and Myllymaki, P., 'A simple approach for finding the globally optimal Bayesian network structure', UAI 2006",
            "Ott, S. and Miyano, S., 'Finding optimal gene networks using biological constraints', Genome Informatics, 2003",
            "Schwarz, G., 'Estimating the dimension of a model', Annals of Statistics, 1978 (BIC)",
        ],
        workedExample:
            "With two binary variables and strong dependence, the parent set {A} for B beats the empty set because the log-likelihood gain exceeds the BIC penalty. The subset DP first solves {A} and {B}, then {A,B}, where it compares putting A last or B last and keeps the better order.",
    },
};

export default module;
