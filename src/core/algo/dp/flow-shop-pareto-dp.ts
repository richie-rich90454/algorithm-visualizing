/**
 * flow-shop-pareto-dp.ts - Flow-Shop Scheduling with Pareto Frontiers.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each job visits every machine in the same order, and the machines run one
 * job at a time. A permutation of the jobs fixes the schedule, and the
 * completion vector (c0, ..., c_{m-1}) of a prefix determines how any next job
 * behaves:
 *
 *   t0 = c0 + p[j][0]
 *   tk = max(c_{k-1}, tk-1) + p[j][k]   for k >= 1
 *
 * The DP keeps, for every subset of jobs, the set of completion vectors that
 * are not dominated component by component. If u <= v everywhere, any job
 * appended to u finishes no later than the same job appended to v, so pruning
 * v is safe. The answer is the smallest final-machine completion time over the
 * full subset.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * n * F * m) - F vectors per subset on the Pareto frontier
 *   Space: O(2^n * F * m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the job pool, colored BLUE once a job is in the current subset.
 *   - Row 1 is the Pareto frontier of that subset.
 *   - Row 2 is the candidate vector being inserted (YELLOW).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Vector {
    times: number[];
}

/** Number of set bits. */
function popcount(mask: number): number {
    let count = 0;
    for (let bits = mask; bits > 0; bits &= bits - 1) count += 1;
    return count;
}

/** True when a dominates b and is strictly better somewhere. */
function dominates(a: number[], b: number[]): boolean {
    let strictly = false;
    for (let k = 0; k < Math.max(a.length, b.length); k += 1) {
        const x = a[k] ?? 0;
        const y = b[k] ?? 0;
        if (x > y) return false;
        if (x < y) strictly = true;
    }
    return strictly;
}

function same(a: number[], b: number[]): boolean {
    return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** Drop duplicates and every vector dominated by another one. */
function prune(vectors: Vector[]): Vector[] {
    const unique: Vector[] = [];
    for (const vector of vectors) {
        if (!unique.some((other) => same(other.times, vector.times))) unique.push(vector);
    }
    return unique.filter(
        (vector, index) =>
            !unique.some(
                (other, otherIndex) => otherIndex !== index && dominates(other.times, vector.times),
            ),
    );
}

/**
 * Build the display cells.
 *
 * @param jobs Processing times per job.
 * @param mask Jobs in the current subset.
 * @param frontier Nondominated completion vectors.
 * @param candidate Best new vector, if any.
 * @param states Optional id -> state overrides.
 */
function makeCells(
    jobs: number[][],
    mask: number,
    frontier: Vector[],
    candidate: Vector | null,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    jobs.forEach((times, job) => {
        cells.push({
            id: `job-${job}`,
            type: "cell" as const,
            label: `J${job} ${times.join(",")}`,
            value: times.join(","),
            state: states.get(`job-${job}`) ?? (mask & (1 << job) ? "sorted" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: job },
        });
    });
    frontier.forEach((vector, index) => {
        cells.push({
            id: `front-${index}`,
            type: "cell" as const,
            label: `(${vector.times.join(",")})`,
            value: vector.times.join(","),
            state: states.get(`front-${index}`) ?? "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index },
        });
    });
    if (candidate) {
        cells.push({
            id: "candidate",
            type: "cell" as const,
            label: `new (${candidate.times.join(",")})`,
            value: candidate.times.join(","),
            state: states.get("candidate") ?? "comparing",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: 0 },
        });
    }
    return cells;
}

/**
 * The flow-shop Pareto DP generator.
 *
 * @param input `{ jobs }` - each job is a list of machine processing times.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { jobs?: number[][] } | null) ?? {};
    const raw = Array.isArray(task.jobs) && task.jobs.length > 0 ? task.jobs : [];
    // shortcut: subset enumeration is exponential, cap the job count
    const jobs: number[][] = (
        raw.length > 0
            ? raw.slice(0, 7)
            : [
                  [2, 3, 2],
                  [3, 1, 4],
                  [1, 4, 2],
                  [4, 2, 1],
              ]
    ).map((times) =>
        (Array.isArray(times) ? times : []).map((value) =>
            Math.max(0, Math.floor(Number(value) || 0)),
        ),
    );
    const n = jobs.length;
    const m = Math.max(1, ...jobs.map((times) => times.length));
    const full = (1 << n) - 1;
    const frontiers: Vector[][] = Array.from({ length: 1 << n }, () => []);
    frontiers[0] = [{ times: new Array<number>(m).fill(0) }];
    let step = 0;

    const frame = (
        line: number,
        mask: number,
        frontier: Vector[],
        candidate: Vector | null,
        description: string,
        meta: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(jobs, mask, frontier, candidate, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { n, m, mask, frontierSize: frontier.length, ...meta },
    });

    yield frame(
        0,
        0,
        [],
        null,
        `${n} jobs over ${m} machines; each job visits the machines in the same order.`,
    );

    yield frame(
        1,
        0,
        frontiers[0] ?? [],
        null,
        "Empty subset: the only completion vector is all zeros.",
    );

    for (let size = 1; size <= n; size += 1) {
        for (let mask = 0; mask <= full; mask += 1) {
            if (popcount(mask) !== size) continue;
            yield frame(
                2,
                mask,
                frontiers[mask] ?? [],
                null,
                `Extend the ${size}-job subset ${mask.toString(2).padStart(n, "0")}.`,
            );

            for (let job = 0; job < n; job += 1) {
                if ((mask & (1 << job)) === 0) continue;
                const previousMask = mask ^ (1 << job);
                const previous = frontiers[previousMask] ?? [];
                const times = jobs[job] ?? [];
                const generated: Vector[] = previous.map((vector) => {
                    const next = new Array<number>(m).fill(0);
                    let last = 0;
                    for (let k = 0; k < m; k += 1) {
                        last = Math.max(last, vector.times[k] ?? 0) + (times[k] ?? 0);
                        next[k] = last;
                    }
                    return { times: next };
                });
                const best = generated.reduce<Vector | null>(
                    (winner, vector) =>
                        winner === null ||
                        (vector.times[m - 1] ?? 0) < (winner.times[m - 1] ?? 0) ||
                        ((vector.times[m - 1] ?? 0) === (winner.times[m - 1] ?? 0) &&
                            vector.times.join(",") < winner.times.join(","))
                            ? vector
                            : winner,
                    null,
                );
                yield frame(
                    3,
                    previousMask,
                    previous,
                    best,
                    `Append job ${job} to every frontier vector of subset ${previousMask.toString(2).padStart(n, "0")}.`,
                    { appended: job },
                    new Map([[`job-${job}`, "highlight" as EntityState]]),
                );

                frontiers[mask]!.push(...generated);
                yield frame(
                    4,
                    mask,
                    frontiers[mask] ?? [],
                    best,
                    `Insert ${generated.length} new vector(s); the frontier now holds ${(frontiers[mask] ?? []).length}.`,
                    { inserted: generated.length },
                );
            }

            const before = (frontiers[mask] ?? []).length;
            frontiers[mask] = prune(frontiers[mask] ?? []);
            yield frame(
                5,
                mask,
                frontiers[mask] ?? [],
                null,
                `Prune dominated vectors: ${before} becomes ${(frontiers[mask] ?? []).length}.`,
                { pruned: before - (frontiers[mask] ?? []).length },
            );
        }
    }

    const makespan = Math.min(...(frontiers[full] ?? []).map((vector) => vector.times[m - 1] ?? 0));
    yield frame(
        6,
        full,
        frontiers[full] ?? [],
        null,
        `Optimal makespan ${makespan} over all ${n} jobs.`,
        { makespan },
    );
}

/** The flow-shop Pareto DP module, registered with the engine. */
const module: AlgorithmModule = {
    id: "flow-shop-pareto-dp",
    name: "Flow-Shop Scheduling (Pareto DP)",
    category: "dynamic-programming",
    complexity: { time: "O(2^n * n * F * m)", space: "O(2^n * F * m)" },
    defaultInput: {
        jobs: [
            [2, 3, 2],
            [3, 1, 4],
            [1, 4, 2],
            [4, 2, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read n jobs and m machines; job j needs p[j][k] time on machine k",
        "frontier[empty subset] <- { (0, ..., 0) }",
        "for subsets S in increasing size: for each job j in S",
        "for each vector v in frontier[S without j]: t[k] <- max(t[k-1], v[k]) + p[j][k]",
        "insert the resulting vector into frontier[S]",
        "remove every vector dominated component by component by another vector",
        "done: the smallest last component over frontier[all jobs] is the optimal makespan",
    ],
    education: {
        intuition:
            "A single number cannot summarize a partial schedule, because finishing machine 0 early can matter even when machine 2 is late. Keeping the whole completion vector is enough, and among vectors one that is no later on every machine can never be worse, so only the nondominated frontier needs to survive.",
        invariants: [
            "Every vector in frontier[S] is the completion vector of some ordering of exactly the jobs in S.",
            "No vector in frontier[S] is dominated by another vector in frontier[S].",
            "Discarding a dominated vector never loses an optimal completion of the full schedule.",
        ],
        correctness:
            "Appending a job transforms a vector monotonically: each component is a max with the previous component plus a nonnegative processing time, so if u <= v componentwise then append(u) <= append(v). Hence a dominated vector can never lead to a better final makespan and pruning is safe. Conversely every ordering of S is built by removing its last job and appending it to an ordering of S minus that job, so induction on the subset size shows the frontier contains the image of every ordering, up to domination. The minimum last component over the full subset is therefore the optimal makespan.",
        complexityRationale:
            "There are 2^n subsets. For each subset every incoming vector is generated at most once per job, and each generated vector costs O(m) to build and is compared against at most F frontier vectors during pruning. Space stores at most F vectors of m numbers for each subset.",
        uses: [
            "Exact small-instance flow-shop and assembly-line sequencing",
            "Teaching multi-objective dynamic programming with dominance pruning",
            "A baseline for heuristics such as Johnson's rule and NEH",
        ],
        references: [
            "Garey, Johnson, and Sethi, The complexity of flowshop and jobshop scheduling, Mathematics of Operations Research, 1976",
            "Pinedo, Scheduling: Theory, Algorithms, and Systems, Springer",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "For three jobs on two machines the frontier of the first job is a single vector. Appending the second job gives two vectors, and the one that finishes both machines no later dominates the other. After the third job one vector remains on the full frontier, and its last component is the optimal makespan, which matches the best of the six permutations.",
    },
};

export default module;
