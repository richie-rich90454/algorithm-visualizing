/**
 * russian-doll-search.ts – Russian Doll Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Russian Doll Search (RDS) solves a weighted constraint problem by nesting
 * subproblems inside one another like a set of dolls. The variables are put in
 * a fixed order, and the suffix subproblem on variables i, i+1, ..., n-1 is
 * solved before the subproblem on i-1, ..., n-1.
 *
 * Each suffix is solved by depth-first branch and bound. The trick is the
 * bound: the optimal cost of the already solved inner suffix i+1 is a valid
 * lower bound for the remaining variables, so the outer search inherits a
 * strong, precomputed estimate instead of starting from scratch. The result of
 * the innermost doll is the optimum of the whole problem.
 *
 * This module uses a weighted graph coloring model: each variable takes a
 * color, each vertex has a unary cost per color, and each edge charges its
 * weight when both endpoints receive the same color.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case, O(d^n) for n variables and d colors,
 *          but the nested bounds prune many branches
 *   Space: O(n + d^n) for the recursion and the stored suffix solutions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per variable; its height is the assigned color (or zero when
 *     unassigned).
 *   - Assigned variables are BLUE (visited), the variable under choice is
 *     YELLOW (comparing), and the best suffix solution is GREEN (sorted).
 *   - Meta reports the suffix index, the incumbent, the bound, and the table
 *     of suffix optima computed so far.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: it returns the global optimum, not a heuristic solution.
 *   - Reuses work: every suffix optimum is computed once and reused as a bound.
 *   - Handles any additive cost model, including asymmetric edge weights.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Edge {
    u: number;
    v: number;
    w: number;
}

function makeBars(
    assignment: number[],
    suffix: number,
    current: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return assignment.map((color, index) => {
        const assigned = color >= 0;
        let state: EntityState = "idle";
        if (index === current) state = "comparing";
        else if (assigned) state = "visited";
        else if (index >= suffix) state = "unvisited";
        state = states.get(index) ?? state;
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: assigned ? `x${index}=${color}` : `x${index}=?`,
            value: assigned ? color + 1 : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { variable: index, color, suffix },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            n?: number;
            colors?: number;
            edges?: Array<[number, number, number]>;
            unary?: number[][];
        } | null) ?? {};

    const n = Math.max(1, Math.min(8, Math.floor(typeof task.n === "number" ? task.n : 5)));
    const colors = Math.max(
        1,
        Math.min(4, Math.floor(typeof task.colors === "number" ? task.colors : 3)),
    );
    const rawEdges = Array.isArray(task.edges)
        ? task.edges
        : ([
              [0, 1, 4],
              [1, 2, 3],
              [2, 3, 5],
              [3, 4, 2],
              [0, 4, 1],
              [1, 4, 6],
          ] as Array<[number, number, number]>);
    const edges: Edge[] = [];
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || entry.length < 2) continue;
        const u = Math.floor(Number(entry[0]));
        const v = Math.floor(Number(entry[1]));
        const w = Number(entry[2] ?? 1);
        if (u < 0 || v < 0 || u >= n || v >= n || u === v || !Number.isFinite(w) || w < 0) continue;
        edges.push({ u, v, w });
    }
    const weight: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const edge of edges) {
        weight[edge.u]![edge.v] = (weight[edge.u]![edge.v] ?? 0) + edge.w;
        weight[edge.v]![edge.u] = (weight[edge.v]![edge.u] ?? 0) + edge.w;
    }
    const unary: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const row = Array.isArray(task.unary?.[i]) ? (task.unary?.[i] as number[]) : [];
        unary.push(
            Array.from({ length: colors }, (_, c) =>
                Number.isFinite(row[c]) ? (row[c] as number) : (i * 7 + c * 3) % 5,
            ),
        );
    }

    let step = 0;
    let nodes = 0;
    let budget = 120;
    const assignment: number[] = new Array<number>(n).fill(-1);
    const suffixBest: number[] = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
    suffixBest[n] = 0;
    const suffixAssign: number[][] = Array.from({ length: n + 1 }, () => []);

    const snap = (
        description: string,
        codeLineNumber: number,
        suffix: number,
        current: number,
        states: Map<number, EntityState>,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(assignment, suffix, current, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                suffix,
                best: suffixBest[suffix] ?? Number.POSITIVE_INFINITY,
                suffixTable: suffixBest.map((value) => (Number.isFinite(value) ? value : -1)),
                assignment: [...assignment],
                nodes,
                colors,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        "Read the variables, the color domains, and the unary and edge costs.",
        0,
        n,
        -1,
        new Map(),
        {
            n,
            edges: edges.length,
        },
    );

    for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = i; j < n; j += 1) assignment[j] = -1;
        let incumbent = Number.POSITIVE_INFINITY;
        let bestAssign: number[] = [];

        yield snap(
            `Solve the suffix subproblem on variables ${i}..${n - 1}.`,
            1,
            i,
            -1,
            new Map(),
            {
                bound: suffixBest[i + 1],
            },
        );

        const search = function* (v: number, cost: number): Generator<VisualFrame, void, unknown> {
            if (v === n) {
                nodes += 1;
                if (cost < incumbent) {
                    incumbent = cost;
                    bestAssign = assignment.slice(i);
                    if (budget > 0) {
                        budget -= 1;
                        const states = new Map<number, EntityState>();
                        for (let j = i; j < n; j += 1) states.set(j, "sorted");
                        yield snap(
                            `Complete assignment with cost ${cost}; new suffix optimum.`,
                            4,
                            i,
                            -1,
                            states,
                            {
                                incumbent,
                                cost,
                            },
                        );
                    }
                }
                return;
            }

            if (v === i) {
                yield snap(
                    `Start the depth-first search at variable ${i} with bound ${suffixBest[i + 1]}.`,
                    2,
                    i,
                    i,
                    new Map(),
                    {
                        bound: suffixBest[i + 1],
                    },
                );
            }

            for (let c = 0; c < colors; c += 1) {
                assignment[v] = c;
                if (budget > 0) {
                    budget -= 1;
                    yield snap(`Try x${v} = ${c}.`, 3, i, v, new Map([[v, "comparing"]]), {
                        candidate: c,
                    });
                }

                let local = unary[v]?.[c] ?? 0;
                for (let u = i; u < v; u += 1) {
                    if (assignment[u] === c) local += weight[u]?.[v] ?? 0;
                }
                const nextCost = cost + local;
                if (budget > 0) {
                    budget -= 1;
                    yield snap(
                        `Add the unary cost and the edges to the assigned variables: local ${local}.`,
                        4,
                        i,
                        v,
                        new Map([[v, "active"]]),
                        {
                            local,
                            cost: nextCost,
                        },
                    );
                }

                const bound = nextCost + (suffixBest[v + 1] ?? 0);
                if (budget > 0) {
                    budget -= 1;
                    yield snap(
                        `Lower bound is ${bound} = ${nextCost} + suffix optimum ${suffixBest[v + 1]}.`,
                        4,
                        i,
                        v,
                        new Map(),
                        {
                            bound,
                            incumbent,
                        },
                    );
                }

                const prune = bound >= incumbent;
                if (budget > 0) {
                    budget -= 1;
                    yield snap(
                        prune
                            ? `Bound ${bound} is not better than incumbent ${incumbent}: prune.`
                            : `Bound ${bound} beats incumbent ${incumbent}: keep the branch.`,
                        4,
                        i,
                        v,
                        new Map([[v, prune ? "error" : "highlight"]]),
                        { bound, incumbent, pruned: prune },
                    );
                }

                if (!prune) {
                    yield* search(v + 1, nextCost);
                    if (budget > 0) {
                        budget -= 1;
                        yield snap(
                            `Return from x${v} = ${c} and keep the best completion.`,
                            4,
                            i,
                            v,
                            new Map(),
                            {
                                incumbent,
                            },
                        );
                    }
                }
                assignment[v] = -1;
            }
        };

        yield* search(i, 0);
        suffixBest[i] = incumbent;
        suffixAssign[i] = bestAssign;
        const doneStates = new Map<number, EntityState>();
        for (let j = i; j < n; j += 1) doneStates.set(j, "sorted");
        yield snap(
            `Suffix ${i} solved: optimum ${incumbent} with ${bestAssign.join(", ")}.`,
            1,
            i,
            -1,
            doneStates,
            {
                optimum: incumbent,
            },
        );
    }

    const finalStates = new Map<number, EntityState>();
    for (let j = 0; j < n; j += 1) finalStates.set(j, "sorted");
    yield snap(
        `Done: the global optimum is ${suffixBest[0]} with assignment ${suffixAssign[0]?.join(", ") ?? ""}.`,
        5,
        0,
        -1,
        finalStates,
        { optimum: suffixBest[0], solution: suffixAssign[0] ?? [] },
    );
}

const module: AlgorithmModule = {
    id: "russian-doll-search",
    name: "Russian Doll Search",
    category: "searching",
    complexity: { time: "O(d^n) worst case", space: "O(n + d^n)" },
    defaultInput: {
        n: 5,
        colors: 3,
        edges: [
            [0, 1, 4],
            [1, 2, 3],
            [2, 3, 5],
            [3, 4, 2],
            [0, 4, 1],
            [1, 4, 6],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the variables, domains, unary costs and edge weights",
        "for i ← n-1 down to 0: solve the suffix subproblem on variables i..n-1",
        "start a depth-first search at variable i with bound best[i+1]",
        "assign the next variable v a value c from its domain",
        "add the unary cost and the costs of edges to assigned variables; lowerBound ← cost + best[v+1]; prune if ≥ incumbent; if v is last record the cost, else recurse on v+1",
        "done: best[0] is the global optimum with its assignment",
    ],
    education: {
        intuition:
            "Instead of attacking the whole problem at once, RDS peels it like a nesting doll. It first solves the smallest suffix (the last variable), then the suffix with one more variable, and so on. When it searches a larger suffix, the optimum of the smaller one is already known and gives an admissible lower bound for the unexplored tail, so branch and bound starts with a much tighter estimate than infinity.",
        invariants: [
            "best[i] is the optimal cost of the subproblem on variables i..n-1.",
            "Every explored partial assignment has cost equal to its unary costs plus the costs of edges whose both endpoints are assigned.",
            "The bound cost + best[v+1] never overestimates the true completion cost because cross edges to the future are nonnegative.",
        ],
        correctness:
            "The search enumerates every assignment of the suffix exactly once unless it is pruned. A branch is pruned only when its lower bound is at least the incumbent, and the incumbent is the cost of a real complete assignment, so no strictly better solution can be discarded. Induction on the suffix index shows best[i] is the minimum over all completions: the base best[n] = 0 is empty, and the search for suffix i uses the already proven best[i+1] as a bound while charging every edge whose later endpoint is assigned. The final best[0] is therefore the global optimum.",
        complexityRationale:
            "A suffix with d choices per variable has at most O(d^(n-i)) leaves, so the worst case is O(d^n) time and O(n) recursion space. The stored suffix solutions take O(n) values, and the visualization keeps the assignment table. In practice the nested bounds cut the tree dramatically, which is why RDS is used on structured problems.",
        uses: [
            "Weighted constraint satisfaction and maximum probability explanations",
            "Codebook decoding and maximum likelihood sequence problems",
            "Frequency assignment and resource allocation with side constraints",
            "Nested dynamic programming where an exact suffix value is reusable",
        ],
        references: [
            "G. Verfaillie, M. Lemaître, and T. Schiex, Russian Doll Search for Solving Constraint Optimization Problems, AAAI, 1996",
            "R. Dechter, Constraint Processing, Morgan Kaufmann, 2003",
        ],
        workedExample:
            "With three colors and the default weighted coloring instance, the innermost doll is variable 4 alone: its best color is the cheapest unary one. The next doll searches variables 3 and 4, bounds each color of 3 by the optimum of variable 4, and prunes any branch that cannot beat the incumbent. By the time doll 0 is solved, its optimum is the exact global cost.",
    },
};

export default module;
