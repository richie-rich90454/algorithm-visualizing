/**
 * open-shop-scheduling.ts - Preemptive Open Shop Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In an open shop each job must run on every machine that has work for it,
 * in any order, and a machine handles one job at a time. With preemption the
 * problem is exactly a bipartite edge coloring: machines and jobs are the two
 * sides, and each unit of processing is one edge. A lower bound is
 * Delta = max(largest machine load, largest job load). Adding dummy edges makes
 * the multigraph Delta-regular, and repeated perfect matchings color its edges
 * with Delta colors. Each color is one time slot, so the makespan is Delta and
 * the schedule is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(Delta * N * E) with augmenting-path matchings
 *   Space: O(N + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid holds one cell per machine-job pair showing remaining units.
 *   - Matched operations in the current slot are BLUE (active).
 *   - Fully processed cells turn GREEN (sorted); dummy cells stay neutral.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The matching-per-slot loop is a constructive proof of König's
 *     line-coloring theorem for bipartite multigraphs.
 *   - Preemption is what makes the lower bound achievable; without it the
 *     problem is NP-hard for three or more machines.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Task {
    machines?: number;
    jobs?: number;
    processing?: number[][];
}

interface EdgeInstance {
    id: number;
    machine: number;
    job: number;
    real: boolean;
}

/**
 * The open shop generator.
 *
 * @param input `{ machines, jobs, processing }` with `processing[m][j]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const machines = Math.max(1, Math.min(10, Math.floor(task.machines ?? 2)));
    const jobs = Math.max(1, Math.min(10, Math.floor(task.jobs ?? 3)));
    const processing: number[][] = task.processing ?? [
        [2, 1, 1],
        [1, 2, 1],
    ];
    const size = Math.max(machines, jobs);

    const p = (machine: number, job: number): number =>
        Math.max(0, Math.floor(processing[machine]?.[job] ?? 0));

    const edges: EdgeInstance[] = [];
    for (let m = 0; m < machines; m += 1) {
        for (let j = 0; j < jobs; j += 1) {
            for (let unit = 0; unit < p(m, j); unit += 1) {
                edges.push({ id: edges.length, machine: m, job: j, real: true });
            }
        }
    }

    const machineDegree = Array<number>(size).fill(0);
    const jobDegree = Array<number>(size).fill(0);
    for (const edge of edges) {
        machineDegree[edge.machine] = (machineDegree[edge.machine] ?? 0) + 1;
        jobDegree[edge.job] = (jobDegree[edge.job] ?? 0) + 1;
    }

    let delta = 0;
    for (let i = 0; i < size; i += 1) {
        delta = Math.max(delta, machineDegree[i] ?? 0, jobDegree[i] ?? 0);
    }

    let step = 0;
    let remaining = edges.map(() => true);

    const counts = (): number[][] => {
        const table = Array.from({ length: size }, () => Array<number>(size).fill(0));
        edges.forEach((edge, index) => {
            if (remaining[index]) {
                const row = table[edge.machine];
                if (row) {
                    row[edge.job] = (row[edge.job] ?? 0) + 1;
                }
            }
        });
        return table;
    };

    const frame = (
        description: string,
        line: number,
        options: { slot?: number; matched?: Set<number>; pairs?: number[][] } = {},
    ): VisualFrame => {
        const table = counts();
        const matched = options.matched ?? new Set<number>();
        const matchedCells = new Set<string>();
        for (const edgeId of matched) {
            const edge = edges[edgeId];
            if (edge) {
                matchedCells.add(`${edge.machine}-${edge.job}`);
            }
        }
        const entities: VisualEntity[] = [];
        for (let m = 0; m < size; m += 1) {
            for (let j = 0; j < size; j += 1) {
                const count = table[m]?.[j] ?? 0;
                const isMatched = matchedCells.has(`${m}-${j}`);
                const real = m < machines && j < jobs;
                entities.push({
                    id: `cell-${m}-${j}`,
                    type: "cell" as const,
                    label: count > 0 ? String(count) : real ? "0" : "·",
                    value: count,
                    state: isMatched
                        ? "active"
                        : count === 0
                          ? "sorted"
                          : real
                            ? "unvisited"
                            : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: m, col: j, remaining: count },
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: size,
                cols: size,
                delta,
                slot: options.slot ?? 0,
                ...(options.pairs ? { pairs: options.pairs } : {}),
            },
        };
    };

    yield frame("Build a bipartite multigraph: one edge per unit of processing.", 0);
    step += 1;

    yield frame(`Lower bound Delta = max(machine load, job load) = ${delta}.`, 1);
    step += 1;

    // Balance the multigraph by adding dummy edges between idle machine and
    // job nodes until every node has degree Delta.
    let machineCursor = 0;
    for (;;) {
        while (machineCursor < size && (machineDegree[machineCursor] ?? 0) >= delta) {
            machineCursor += 1;
        }
        if (machineCursor >= size) {
            break;
        }
        let jobCursor = 0;
        while (jobCursor < size && (jobDegree[jobCursor] ?? 0) >= delta) {
            jobCursor += 1;
        }
        if (jobCursor >= size) {
            break;
        }
        edges.push({
            id: edges.length,
            machine: machineCursor,
            job: jobCursor,
            real: false,
        });
        machineDegree[machineCursor] = (machineDegree[machineCursor] ?? 0) + 1;
        jobDegree[jobCursor] = (jobDegree[jobCursor] ?? 0) + 1;
    }
    remaining = edges.map(() => true);

    yield frame(`Added dummy edges: every machine and job node now has degree ${delta}.`, 2);
    step += 1;

    for (let slot = 1; slot <= delta; slot += 1) {
        yield frame(`Time slot ${slot} of ${delta}: color one perfect matching.`, 3, { slot });
        step += 1;

        // Kuhn's algorithm for a perfect matching in a regular bipartite
        // multigraph.
        const jobEdge = Array<number>(size).fill(-1);
        const dfs = (machine: number, seen: boolean[]): boolean => {
            for (let index = 0; index < edges.length; index += 1) {
                if (!remaining[index]) {
                    continue;
                }
                const edge = edges[index];
                if (!edge || edge.machine !== machine) {
                    continue;
                }
                const job = edge.job;
                if (seen[job]) {
                    continue;
                }
                seen[job] = true;
                const current = jobEdge[job] ?? -1;
                const currentEdge = current >= 0 ? edges[current] : undefined;
                if (current === -1 || (currentEdge && dfs(currentEdge.machine, seen))) {
                    jobEdge[job] = index;
                    return true;
                }
            }
            return false;
        };
        for (let machine = 0; machine < size; machine += 1) {
            dfs(machine, Array<boolean>(size).fill(false));
        }

        const matched = new Set<number>(jobEdge.filter((edge) => edge >= 0));
        yield frame(`Perfect matching found with ${matched.size} edges.`, 4, {
            slot,
            matched,
        });
        step += 1;

        const pairs: number[][] = [];
        for (const edgeId of matched) {
            const edge = edges[edgeId];
            if (edge?.real) {
                pairs.push([edge.machine, edge.job]);
            }
        }
        yield frame(
            `Run ${pairs.length} real operation(s) during slot ${slot}: ${pairs.map(([m, j]) => `M${m}-J${j}`).join(", ") || "idle"}.`,
            5,
            { slot, matched, pairs },
        );
        step += 1;

        for (const edgeId of matched) {
            remaining[edgeId] = false;
        }
        yield frame(`Remove the matching edges; the remaining graph is still regular.`, 6, {
            slot,
        });
        step += 1;
    }

    yield frame("Every edge is scheduled: the coloring is complete.", 7);
    step += 1;

    yield frame(`Done: makespan ${delta} equals the lower bound, so the schedule is optimal.`, 8);
}

/** The open shop scheduling module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A schedule assigns each unit of work to a time slot. Two units conflict if they share a machine or a job, so a slot is an independent set in the conflict graph, which is a bipartite graph between machines and jobs. A perfect matching is the largest possible slot. Coloring the multigraph with Delta matchings fills Delta slots, and Delta is forced by the busiest machine or job.",
        invariants: [
            "Every machine and job node of the multigraph has degree exactly Delta before the coloring loop.",
            "Each matching uses every node exactly once, so a slot never double-books a machine or a job.",
            "After removing a matching the remaining graph stays regular, so the next matching exists.",
        ],
        correctness:
            "Any schedule needs at least the largest machine load and the largest job load, hence makespan at least Delta. König's line-coloring theorem for bipartite multigraphs says a Delta-regular bipartite multigraph decomposes into Delta perfect matchings; the algorithm constructs them one by one. Scheduling the real edges of matching c in slot c processes every unit exactly once and respects all conflicts, so the makespan Delta is both achievable and optimal.",
        complexityRationale:
            "The multigraph has N nodes per side and E = N Delta edges. Each slot runs Kuhn's algorithm in O(N E), and there are Delta slots, for O(Delta N E). The edge list and matching arrays use O(N + E) space.",
        uses: [
            "Preemptive open shop and classroom timetabling",
            "Round-robin tournament scheduling as a bipartite edge coloring",
            "Register allocation and frequency assignment with unit slots",
        ],
        references: [
            "Gonzalez and Sahni, Open Shop Scheduling to Minimize Finish Time, Journal of the ACM, 1976",
            "König, Graphok és alkalmazásuk a determinánsok és a halmazok elméletére, 1916",
            "Bondy and Murty, Graph Theory with Applications, Chapter 6",
        ],
        workedExample:
            "Two machines and three jobs with processing [[2,1,1],[1,2,1]] give machine loads 4 and 4 and job loads 3, 3, 2, so Delta = 4. Adding one dummy machine node balances the two sides, and four perfect matchings schedule all 8 real units in 4 slots: no machine or job is used twice in a slot, and no schedule can beat the lower bound 4.",
    },
    id: "open-shop-scheduling",
    name: "Open Shop Scheduling",
    category: "flow",
    complexity: { time: "O(Δ·N·E)", space: "O(N + E)" },
    defaultInput: {
        machines: 2,
        jobs: 3,
        processing: [
            [2, 1, 1],
            [1, 2, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build a bipartite multigraph with one edge per unit of processing",
        "Delta = max(largest machine load, largest job load)",
        "add dummy edges until every machine and job node has degree Delta",
        "for slot = 1 to Delta:",
        "  find a perfect matching of the remaining multigraph",
        "  schedule the matched real operations in this slot",
        "  remove the matching edges from the multigraph",
        "repeat until every edge has been scheduled",
        "done: makespan Delta meets the lower bound, so it is optimal",
    ],
};

export default module;
