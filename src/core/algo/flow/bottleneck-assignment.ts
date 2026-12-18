/**
 * bottleneck-assignment.ts - Bottleneck Assignment.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given n workers and n jobs with a cost for every pair, a bottleneck
 * assignment is a perfect assignment that minimizes the largest cost used.
 * The algorithm binary-searches the sorted distinct costs: for a threshold t it
 * keeps only pairs costing at most t and asks whether a perfect matching
 * exists. The smallest feasible threshold is the optimal bottleneck, and the
 * matching at that threshold is the assignment.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log C * V E) with C distinct costs and augmenting-path matching
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Worker and job vertices are circles; an edge label is its cost.
 *   - Edges at or below the tested threshold are BLUE (active).
 *   - Matched edges are GREEN (sorted); the threshold edge being tested flashes.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Feasibility is monotone in the threshold, so binary search is valid.
 *   - The optimum equals some edge cost, never an intermediate value.
 *   - Any perfect assignment at the optimal threshold is optimal.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface BaInput {
    workers?: string[];
    jobs?: string[];
    cost?: number[][];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BaInput | null) ?? {};
    const workers = task.workers ?? ["A", "B", "C"];
    const jobs = task.jobs ?? ["1", "2", "3"];
    const cost = task.cost ?? [
        [4, 1, 3],
        [2, 0, 5],
        [3, 2, 2],
    ];
    const n = Math.min(workers.length, jobs.length);

    let step = 0;
    let threshold = Number.POSITIVE_INFINITY;
    let matching = new Map<number, number>();

    const matchAt = (limit: number): Map<number, number> => {
        const matchJob = new Map<number, number>();
        const tryAssign = (worker: number, seen: Set<number>): boolean => {
            for (let job = 0; job < jobs.length; job += 1) {
                const value = cost[worker]?.[job];
                if (value === undefined || value > limit || seen.has(job)) continue;
                seen.add(job);
                const other = matchJob.get(job);
                if (other === undefined || tryAssign(other, seen)) {
                    matchJob.set(job, worker);
                    return true;
                }
            }
            return false;
        };
        for (let worker = 0; worker < workers.length; worker += 1) tryAssign(worker, new Set());
        return matchJob;
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<string>,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [...workers, ...jobs].map((label) => {
            const isWorker = workers.includes(label);
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state: "unvisited" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { side: isWorker ? "worker" : "job" },
            };
        });
        const edges: VisualEdge[] = [];
        for (let worker = 0; worker < workers.length; worker += 1) {
            for (let job = 0; job < jobs.length; job += 1) {
                const value = cost[worker]?.[job];
                if (value === undefined) continue;
                const matched = matching.get(job) === worker;
                const id = `${workers[worker]}|${jobs[job]}`;
                edges.push({
                    id: `edge-${workers[worker]}-${jobs[job]}`,
                    sourceId: `node-${workers[worker]}`,
                    targetId: `node-${jobs[job]}`,
                    label: String(value),
                    state: matched
                        ? "sorted"
                        : highlight.has(id)
                          ? "comparing"
                          : value <= threshold
                            ? "active"
                            : "idle",
                    directed: false,
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                threshold: Number.isFinite(threshold) ? threshold : -1,
                matched: matching.size,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    const values = [...new Set(cost.flat().filter((value) => Number.isFinite(value)))].sort(
        (a, b) => a - b,
    );
    let lo = 0;
    let hi = values.length - 1;

    if (values.length === 0 || n === 0) {
        yield snap("No assignable worker-job pairs - nothing to match.", 6, new Set(), {
            bottleneck: 0,
            assignment: "",
            final: true,
        });
        return;
    }

    yield snap(
        "Bottleneck assignment: every worker can take any job at the listed cost.",
        0,
        new Set(),
        { pairs: workers.length * jobs.length },
    );
    yield snap(
        `Distinct costs sorted: ${values.join(", ")}; search the threshold between index ${lo} and ${hi}.`,
        1,
        new Set(),
        { lo, hi },
    );

    while (lo < hi) {
        yield snap(`Binary search: lowest index ${lo}, highest index ${hi}.`, 2, new Set(), {
            lo,
            hi,
        });
        const mid = (lo + hi) >> 1;
        threshold = values[mid] as number;
        yield snap(`Test threshold ${threshold} (cost index ${mid}).`, 3, new Set(), {
            lo,
            hi,
            mid,
        });
        matching = matchAt(threshold);
        const highlight = new Set<string>();
        for (let worker = 0; worker < workers.length; worker += 1) {
            for (let job = 0; job < jobs.length; job += 1) {
                if ((cost[worker]?.[job] ?? Infinity) === threshold) {
                    highlight.add(`${workers[worker]}|${jobs[job]}`);
                }
            }
        }
        yield snap(
            `Keep pairs with cost ≤ ${threshold}; maximum matching has size ${matching.size} of ${n}.`,
            4,
            highlight,
            { lo, hi, mid },
        );
        if (matching.size === n) {
            hi = mid;
            yield snap(
                `Threshold ${threshold} is feasible, so try smaller: hi ← ${hi}.`,
                5,
                new Set(),
                { lo, hi, feasible: true },
            );
        } else {
            lo = mid + 1;
            yield snap(
                `Threshold ${threshold} is infeasible, so try larger: lo ← ${lo}.`,
                5,
                new Set(),
                { lo, hi, feasible: false },
            );
        }
    }

    threshold = values[lo] as number;
    matching = matchAt(threshold);
    const assignment = [...matching]
        .map(([job, worker]) => `${workers[worker]}-${jobs[job]}`)
        .sort();
    yield snap(
        `Done: the minimum bottleneck is ${threshold}; assignment ${assignment.join(", ")}.`,
        6,
        new Set([...matching].map(([job, worker]) => `${workers[worker]}|${jobs[job]}`)),
        { bottleneck: threshold, assignment: assignment.join(","), final: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of minimizing the total cost, a bottleneck assignment minimizes the worst single pair. Because raising the threshold can only add allowed pairs, feasibility is monotone, so we can binary-search the smallest cost that still admits a perfect matching. At that threshold any perfect matching is optimal.",
        invariants: [
            "Every threshold below the optimum admits no perfect matching.",
            "Every threshold at or above the optimum admits one.",
            "The matching kept at each step uses only pairs within the tested threshold.",
        ],
        correctness:
            "Monotonicity holds because the graph at threshold t is a subgraph of the graph at any larger threshold, so a perfect matching never disappears as t grows. Binary search therefore lands on the smallest feasible edge cost. A perfect matching at that threshold has maximum pair cost exactly the threshold, and no assignment can do better because smaller thresholds are infeasible.",
        complexityRationale:
            "There are at most V*E distinct costs, and binary search performs O(log(VE)) feasibility tests. Each test runs an augmenting-path matching in O(V E), giving O(log(VE) * V E) time and O(V + E) space.",
        uses: [
            "Load balancing where the slowest machine dominates",
            "Assigning tasks with deadlines or worst-case budgets",
            "Minimizing maximum latency in parallel scheduling",
        ],
        references: [
            "Burkard, Dell'Amico, and Martello, Assignment Problems, SIAM 2009",
            "Gross, Shortest Path on a Graph with Applications to Bottleneck Problems, 1959",
        ],
        workedExample:
            "Costs [[4,1,3],[2,0,5],[3,2,2]]. Threshold 0 fails, 1 fails, 2 succeeds with A-2, B-1, C-3. Every perfect assignment has a pair costing at least 2, so the bottleneck is 2.",
    },
    id: "bottleneck-assignment",
    name: "Bottleneck Assignment",
    category: "flow",
    complexity: { time: "O(log(VE) * V E)", space: "O(V + E)" },
    defaultInput: {
        workers: ["A", "B", "C"],
        jobs: ["1", "2", "3"],
        cost: [
            [4, 1, 3],
            [2, 0, 5],
            [3, 2, 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the n by n cost matrix",
        "sort the distinct costs; lo ← 0, hi ← last index",
        "while lo < hi:",
        "  mid ← (lo + hi) / 2; test threshold t ← costs[mid]",
        "  build the graph of pairs with cost ≤ t and find a maximum matching",
        "  if a perfect matching exists: hi ← mid else lo ← mid + 1",
        "done: t = costs[lo] is the minimum bottleneck; report the assignment",
    ],
};

export default module;
