/**
 * recursive-conditioning.ts – Recursive Conditioning for Exact Model Counting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts the satisfying assignments of a CNF formula by branching on one
 * variable at a time. Each node simplifies the formula under the current
 * assignment: an empty clause prunes the branch, a formula with no clauses
 * contributes two to the power of the free variables, and otherwise the next
 * variable is split into a false and a true branch. Residual formulas repeat
 * across branches, so a cache of previously counted formulas turns the search
 * tree into a directed acyclic graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(number of distinct residual formulas · simplification cost)
 *   Space: O(number of cached residuals + tree depth)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - A pruned branch is RED (error); a satisfied leaf is GREEN (sorted).
 *   - A reused cached node is BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Exact, not an estimate.
 *   - The variable order is fixed, so frames are deterministic.
 *   - Caching preserves the count: equal residuals have equal counts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface NodeInfo {
    parent: string;
    label: string;
}

interface ConditioningTask {
    numVars: number;
    clauses: number[][];
}

function simplify(
    clauses: number[][],
    assignment: Map<number, boolean>,
): { clauses: number[][]; satisfied: boolean; conflict: boolean } {
    const residual: number[][] = [];
    for (const clause of clauses) {
        let isSatisfied = false;
        const pending: number[] = [];
        for (const literal of clause) {
            const value = assignment.get(Math.abs(literal));
            if (value === undefined) pending.push(literal);
            else if (literal > 0 === value) {
                isSatisfied = true;
                break;
            }
        }
        if (isSatisfied) continue;
        if (pending.length === 0) return { clauses: [], satisfied: false, conflict: true };
        residual.push(pending);
    }
    return { clauses: residual, satisfied: residual.length === 0, conflict: false };
}

function canonical(clauses: number[][]): string {
    return clauses
        .map((clause) => [...clause].sort((a, b) => a - b).join(","))
        .sort()
        .join(";");
}

function makeEntities(
    nodes: Map<string, NodeInfo>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    return [...nodes.entries()].map(([path, info]) => ({
        id: `node-${path}`,
        type: "node" as const,
        label: info.label,
        value: path,
        state: states.get(path) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: info.parent },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<ConditioningTask> | null) ?? {};
    const numVars =
        typeof task.numVars === "number" && task.numVars >= 0 ? Math.floor(task.numVars) : 4;
    const clauses: number[][] = Array.isArray(task.clauses)
        ? task.clauses.map((clause) => clause.map(Number))
        : [
              [1, 2],
              [-1, 2],
              [1, 3],
              [-1, 3],
          ];

    const assignment = new Map<number, boolean>();
    const nodes = new Map<string, NodeInfo>([["p", { parent: "root", label: "root" }]]);
    const states = new Map<string, EntityState>();
    const cache = new Map<string, number>();
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(nodes, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "tree",
        meta: {
            cacheSize: cache.size,
            assigned: assignment.size,
            depth: assignment.size,
            ...extra,
        },
    });

    yield frame("Recursive conditioning starts with the full formula and an empty cache.", 0);

    function* search(path: string): Generator<VisualFrame, number, unknown> {
        const { clauses: residual, satisfied, conflict } = simplify(clauses, assignment);
        const free = numVars - assignment.size;

        if (conflict) {
            states.set(path, "error");
            yield frame(
                `An empty clause appears at depth ${assignment.size}; this branch has 0 models.`,
                1,
            );
            return 0;
        }
        if (satisfied) {
            states.set(path, "sorted");
            yield frame(
                `Every clause is satisfied; the ${free} free variable(s) give ${2 ** free} models here.`,
                2,
            );
            return 2 ** free;
        }

        const key = `${canonical(residual)}#${free}`;
        const cached = cache.get(key);
        if (cached !== undefined) {
            states.set(path, "path");
            yield frame(`This residual formula was counted before; reuse ${cached}.`, 3, {
                hit: true,
            });
            return cached;
        }
        states.set(path, "comparing");
        yield frame(`New residual formula with ${residual.length} clause(s); count it.`, 3, {
            hit: false,
        });

        const appearing = new Set<number>();
        for (const clause of residual)
            for (const literal of clause) appearing.add(Math.abs(literal));
        const variable = [...appearing].sort((a, b) => a - b)[0] ?? 1;

        let total = 0;
        for (const value of [false, true]) {
            const child = `${path}${value ? 1 : 0}`;
            nodes.set(child, { parent: path, label: `x${variable}=${value ? 1 : 0}` });
            assignment.set(variable, value);
            states.set(child, "comparing");
            yield frame(`Branching on x${variable} = ${value ? 1 : 0}.`, 4, { variable });
            total += yield* search(child);
            assignment.delete(variable);
        }

        cache.set(key, total);
        states.set(path, "sorted");
        yield frame(`Both branches sum to ${total}; cache it and return.`, 5, { count: total });
        return total;
    }

    const count = yield* search("p");
    states.set("p", "sorted");
    yield frame(`Done: the formula has exactly ${count} satisfying assignment(s).`, 6, { count });
}

const module: AlgorithmModule = {
    id: "recursive-conditioning",
    name: "Recursive Conditioning",
    category: "searching",
    complexity: {
        time: "O(distinct residuals · simplification)",
        space: "O(cached residuals + depth)",
    },
    defaultInput: {
        numVars: 4,
        clauses: [
            [1, 2],
            [-1, 2],
            [1, 3],
            [-1, 3],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "set up clauses, variable order, and an empty cache",
        "simplify under the current assignment; if a clause is empty return 0",
        "if every clause is satisfied return 2 to the power of free variables",
        "if the residual formula is cached, reuse its count",
        "pick the next variable and recurse with x ← 0 then x ← 1",
        "store the sum of both branches in the cache and return it",
        "done: report the exact model count",
    ],
    education: {
        intuition:
            "Counting models is a divide-and-conquer over variables. Assigning one variable simplifies the formula, and the two branches are independent, so their counts add. Many branches simplify to the same residual formula; caching those results merges the repeated subtrees and saves most of the work.",
        invariants: [
            "The cache maps a residual formula (and its free-variable count) to its exact number of models.",
            "Every returned count is the sum of the counts of the two branches under one variable.",
            "A pruned branch contains an empty clause and therefore has no models.",
        ],
        correctness:
            "For a fixed assignment the remaining models split exactly into those with the next variable false and those with it true, so the sum is exact. The base cases are exact: zero for a contradiction, and 2^free when no clauses remain. Caching is sound because the count depends only on the residual formula and the number of free variables, which are part of the key. Induction on the number of unassigned variables gives the final count.",
        complexityRationale:
            "Without caching the search is a full binary tree with up to 2^n leaves. Caching makes each distinct residual formula cost one simplification pass plus the work of its two children, so the running time is proportional to the number of distinct residuals encountered. The cache and the recursion stack dominate memory.",
        uses: [
            "Exact inference and model counting in probabilistic reasoning",
            "#SAT solving and Bayesian network queries",
            "Reliability and configuration analysis where exact counts matter",
        ],
        references: [
            "Darwiche, Recursive Conditioning, Artificial Intelligence, 2001",
            "Darwiche and Marquis, A Knowledge Compilation Map, 2002",
            "Gomes, Sabharwal, and Selman, Model Counting, Handbook of Satisfiability",
        ],
        workedExample:
            "For clauses (1 ∨ 2), (¬1 ∨ 2), (1 ∨ 3), (¬1 ∨ 3), branching on x1 false leaves (2) ∧ (3). Branching on x1 true leaves exactly the same residual, so the second branch is served from the cache. Each residual has 2 models because x2 and x3 must be true and x4 is free, giving 4 models in total.",
    },
};

export default module;
