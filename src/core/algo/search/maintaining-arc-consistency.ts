/**
 * maintaining-arc-consistency.ts – MAC for N-Queens
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Maintaining arc consistency (MAC) is backtracking search that restores full
 * arc consistency after every assignment instead of only checking the assigned
 * variable's neighbors. This run solves N-Queens: each variable is a column and
 * its value is a row, with constraints for distinct rows and diagonals. After a
 * column is fixed, AC-3 revises every affected domain, pruning values with no
 * support. Empty domains trigger backtracking, and a complete assignment is a
 * solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d^n) worst case – exponential search with polynomial propagation
 *   Space: O(n²) – the domains plus the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid has one row per column and one cell per candidate row.
 *   - In-domain cells are light; pruned cells are gray (unvisited).
 *   - The assigned cell is GREEN, the value being tried YELLOW, and a pruned
 *     value flashes RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Complete: it reports a solution exactly when one exists.
 *   - Propagation is stronger than forward checking, so the search tree is
 *     smaller, at the cost of more work per node.
 *   - The minimum-remaining-values rule keeps the branching factor small.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * The MAC generator.
 *
 * @param input The task: `{ variables? }`, the board size.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { variables?: number } | null) ?? {};
    const n =
        typeof task.variables === "number" && task.variables > 0 ? Math.min(task.variables, 8) : 4;

    let domains: number[][] = Array.from({ length: n }, () =>
        Array.from({ length: n }, (_, value) => value),
    );
    const assignment: number[] = new Array<number>(n).fill(-1);
    let solution: number[] | null = null;
    let step = 0;
    let revisions = 0;
    let backtracks = 0;
    let assignments = 0;

    /** Two queens in columns i and j conflict on a row or diagonal. */
    const compatible = (i: number, a: number, j: number, b: number): boolean => {
        if (i === j) {
            return a === b;
        }
        if (a === b) {
            return false;
        }
        return Math.abs(a - b) !== Math.abs(i - j);
    };

    const makeCells = (states: Map<string, EntityState> = new Map()): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < n; i += 1) {
            const domain = domains[i] ?? [];
            for (let value = 0; value < n; value += 1) {
                const key = `${i}-${value}`;
                const inDomain = domain.includes(value);
                const assigned = assignment[i] === value;
                entities.push({
                    id: `cell-${key}`,
                    type: "cell" as const,
                    label: String(value),
                    value,
                    state:
                        states.get(key) ??
                        (assigned
                            ? ("sorted" as EntityState)
                            : inDomain
                              ? ("idle" as EntityState)
                              : ("unvisited" as EntityState)),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: value, variable: i, value, domain: inDomain },
                });
            }
        }
        return entities;
    };

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            variables: n,
            revisions,
            backtracks,
            assignments,
            domains: domains.map((domain) => domain.join(",")),
            assignment: [...assignment],
            ...extra,
        },
    });

    /** AC-3 over a queue of directed arcs; returns false when a domain empties. */
    function* ac3(queue: Array<[number, number]>): Generator<VisualFrame, boolean, unknown> {
        while (queue.length > 0) {
            const arc = queue.shift() as [number, number];
            const [xi, xj] = arc;
            const di = domains[xi] as number[];
            const dj = domains[xj] as number[];
            const keep = di.filter((value) => dj.some((other) => compatible(xi, value, xj, other)));
            const removed = di.filter((value) => !keep.includes(value));

            if (removed.length > 0) {
                domains[xi] = keep;
                revisions += 1;
                const states = new Map<string, EntityState>();
                if (removed[0] !== undefined) {
                    states.set(`${xi}-${removed[0]}`, "swapped");
                }
                for (const value of keep) {
                    states.set(`${xi}-${value}`, "comparing");
                }
                // Line 3: a revision that prunes values.
                yield frame(
                    3,
                    `Revise X${xi} against X${xj}: drop {${removed.join(",")}}.`,
                    states,
                    {
                        phase: "revise",
                        xi,
                        xj,
                        removed: removed.join(","),
                    },
                );
                if (keep.length === 0) {
                    return false;
                }
                for (let xk = 0; xk < n; xk += 1) {
                    if (xk !== xi && xk !== xj) {
                        queue.push([xk, xi]);
                    }
                }
            }
        }
        return true;
    }

    function* solve(): Generator<VisualFrame, boolean, unknown> {
        if (assignment.every((value) => value >= 0)) {
            solution = [...assignment];
            // Line 5: a complete consistent assignment.
            yield frame(
                5,
                `Every column is assigned: ${solution.join(", ")} is a solution.`,
                new Map(solution.map((value, i) => [`${i}-${value}`, "sorted" as EntityState])),
                { phase: "solution" },
            );
            return true;
        }

        // Line 1: choose the variable with the smallest remaining domain.
        let variable = -1;
        let best = Infinity;
        for (let i = 0; i < n; i += 1) {
            if (assignment[i] === -1) {
                const length = (domains[i] ?? []).length;
                if (length < best) {
                    best = length;
                    variable = i;
                }
            }
        }
        if (variable < 0 || best === 0) {
            // Line 4: an empty domain forces a backtrack.
            backtracks += 1;
            yield frame(4, "A domain is empty; backtrack.", new Map(), { phase: "backtrack" });
            return false;
        }
        const first = (domains[variable] as number[])[0];
        yield frame(
            1,
            `Pick X${variable} with the smallest domain {${(domains[variable] ?? []).join(",")}}.`,
            new Map([[`${variable}-${first}`, "highlight"]]),
            {
                phase: "pick",
                variable,
            },
        );

        const savedDomains = domains.map((domain) => [...domain]);
        const values = [...(domains[variable] as number[])];

        for (const value of values) {
            assignment[variable] = value;
            domains[variable] = [value];
            assignments += 1;
            // Line 2: try one value.
            yield frame(
                2,
                `Try X${variable} = ${value}.`,
                new Map([[`${variable}-${value}`, "sorted"]]),
                {
                    phase: "assign",
                    variable,
                    value,
                },
            );

            const queue: Array<[number, number]> = [];
            for (let xk = 0; xk < n; xk += 1) {
                if (xk !== variable) {
                    queue.push([xk, variable]);
                }
            }
            const consistent = yield* ac3(queue);
            if (consistent) {
                const solved = yield* solve();
                if (solved) {
                    return true;
                }
            }

            // Line 4: undo the assignment and restore the pruned domains.
            backtracks += 1;
            domains = savedDomains.map((domain) => [...domain]);
            assignment[variable] = -1;
            yield frame(
                4,
                `Undo X${variable} = ${value} and restore the domains.`,
                new Map([[`${variable}-${value}`, "swapped"]]),
                {
                    phase: "backtrack",
                    variable,
                    value,
                },
            );
        }

        return false;
    }

    // Line 0: full domains and no assignment.
    yield frame(0, `Start ${n}-Queens with ${n} variables, each domain {0..${n - 1}}.`, new Map(), {
        phase: "init",
    });
    yield* solve();

    // Line 6: final verdict.
    // TypeScript cannot see assignments made inside the nested solve()
    // generator, so it narrows solution to null here without the assertion.
    const finalSolution = solution as number[] | null;
    yield frame(
        6,
        finalSolution
            ? `Done: solution ${finalSolution.join(", ")} after ${backtracks} backtrack(s).`
            : `Done: no solution exists for ${n}-Queens.`,
        finalSolution
            ? new Map(finalSolution.map((value, i) => [`${i}-${value}`, "sorted" as EntityState]))
            : new Map(),
        {
            phase: "done",
            solved: finalSolution !== null,
            solution: finalSolution ? [...finalSolution] : null,
        },
    );
}

/** The MAC module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Search column by column, but after each choice run full arc consistency so every remaining value has a partner in every other domain. That prunes far more than checking only the chosen column's neighbors.",
        invariants: [
            "Every assigned column has a distinct row and no two queens share a diagonal.",
            "After propagation, every value left in a domain has support in every other domain.",
            "Pruned values are never restored except by backtracking.",
        ],
        correctness:
            "Arc consistency removes only values that cannot participate in any consistent extension, so it never removes a value belonging to a solution. The search tries every value of the chosen variable, and a complete assignment is checked by the same compatibility relation, so it reports a solution exactly when one exists.",
        complexityRationale:
            "Propagation costs a polynomial amount per node, but the number of nodes is exponential in the worst case, O(d^n) for domain size d. Domains hold n values for each of n variables, plus the recursion stack, giving O(n squared) space.",
        uses: [
            "Constraint satisfaction in scheduling and configuration",
            "Puzzle solvers such as N-Queens and Sudoku",
            "Teaching propagation strength versus search cost",
        ],
        references: [
            "Sabin and Freuder, Contradicting Conventional Wisdom in Constraint Satisfaction, 1994",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 6",
        ],
        workedExample:
            "For 4-Queens, assigning column 0 to row 0 removes row 0 and both diagonals from the other columns. Trying column 1 = 2 then empties column 2's domain, so MAC backtracks and tries another row, eventually reaching the solution 1, 3, 0, 2.",
    },
    id: "maintaining-arc-consistency",
    name: "Maintaining Arc Consistency (MAC)",
    category: "searching",
    complexity: { time: "O(d^n) worst case", space: "O(n²)" },
    defaultInput: { variables: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with every variable's domain {0..n-1} and no assignment",
        "pick an unassigned variable with the smallest remaining domain",
        "try a value from its domain and assign the variable",
        "propagate: for each arc (Xi, Xj), remove Xi values with no support in Xj",
        "if a domain empties or all values fail: undo the assignment and try the next value",
        "if every variable is assigned: report the assignment as a solution",
        "done: report a solution or unsatisfiable",
    ],
};

export default module;
