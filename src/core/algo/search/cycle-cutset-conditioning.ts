/**
 * cycle-cutset-conditioning.ts – Cycle Cutset Conditioning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Conditioning turns a cyclic constraint graph into a forest by fixing values
 * for a small set of variables, the cycle cutset. Once those variables are
 * assigned, every remaining component is a tree, and a tree CSP can be solved
 * by a single depth-first pass: each variable only has to agree with its parent.
 * The algorithm tries cutset assignments one by one and keeps the first one
 * whose tree components all extend consistently.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d^k · (n + e)) for cutset size k and domain size d
 *   Space: O(n + e) for the assignment and adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cutset variables are PINK (highlight).
 *   - The cutset value being tried is YELLOW (comparing).
 *   - Tree variables being assigned are also YELLOW.
 *   - A rejected assignment flashes RED; the final solution turns GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Complete: every cutset assignment is tried.
 *   - Correct: tree components are solved exactly, not heuristically.
 *   - The cost is exponential only in the cutset size, not in all variables.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface CutsetConstraint {
    a: string;
    b: string;
    allowed: Array<[number, number]>;
}

export interface CutsetEvent {
    kind: "start" | "cutset" | "condition" | "check" | "tree" | "reject" | "solution" | "fail";
    line: number;
    description: string;
    assignment: Record<string, number>;
    tried: number;
    trees: number;
}

function pairAllowed(c: CutsetConstraint, x: number, y: number): boolean {
    return c.allowed.some(([p, q]) => p === x && q === y);
}

function compatible(
    constraints: CutsetConstraint[],
    left: string,
    lv: number,
    right: string,
    rv: number,
): boolean {
    for (const c of constraints) {
        if (c.a === left && c.b === right) return pairAllowed(c, lv, rv);
        if (c.a === right && c.b === left) return pairAllowed(c, rv, lv);
    }
    return true;
}

function isForest(
    variables: string[],
    constraints: CutsetConstraint[],
    removed: Set<string>,
): boolean {
    const parent = new Map<string, string>();
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) root = parent.get(root) as string;
        while (parent.get(x) !== root) {
            const next = parent.get(x) as string;
            parent.set(x, root);
            x = next;
        }
        return root;
    };
    for (const v of variables) if (!removed.has(v)) parent.set(v, v);
    for (const c of constraints) {
        if (removed.has(c.a) || removed.has(c.b)) continue;
        const ra = find(c.a);
        const rb = find(c.b);
        if (ra === rb) return false;
        parent.set(ra, rb);
    }
    return true;
}

export function findCycleCutset(variables: string[], constraints: CutsetConstraint[]): string[] {
    const sorted = [...variables].sort();
    const choose = (start: number, size: number, picked: string[]): string[] | null => {
        if (picked.length === size) {
            return isForest(variables, constraints, new Set(picked)) ? [...picked] : null;
        }
        for (let i = start; i < sorted.length; i += 1) {
            picked.push(sorted[i] as string);
            const result = choose(i + 1, size, picked);
            picked.pop();
            if (result) return result;
        }
        return null;
    };
    for (let size = 0; size <= sorted.length; size += 1) {
        const result = choose(0, size, []);
        if (result) return result;
    }
    return [...sorted];
}

export function cycleCutsetSolve(
    variables: string[],
    domains: Record<string, number[]>,
    constraints: CutsetConstraint[],
): {
    solution: Record<string, number> | null;
    cutset: string[];
    tried: number;
    events: CutsetEvent[];
} {
    const events: CutsetEvent[] = [];
    const cutset = findCycleCutset(variables, constraints);
    const cutsetSet = new Set(cutset);
    const treeVars = variables.filter((v) => !cutsetSet.has(v));
    const assignment: Record<string, number> = {};
    let tried = 0;
    let trees = 0;
    let solution: Record<string, number> | null = null;

    const record = (kind: CutsetEvent["kind"], line: number, description: string): void => {
        events.push({
            kind,
            line,
            description,
            assignment: { ...assignment },
            tried,
            trees,
        });
    };

    record(
        "start",
        0,
        `Constraint graph on ${variables.length} variables; looking for a cycle cutset.`,
    );
    record(
        "cutset",
        1,
        `Cutset {${cutset.join(", ")}} leaves a forest on ${treeVars.length} variable(s).`,
    );

    const adjacency = new Map<string, string[]>();
    for (const v of treeVars) adjacency.set(v, []);
    for (const c of constraints) {
        if (cutsetSet.has(c.a) || cutsetSet.has(c.b)) continue;
        adjacency.get(c.a)?.push(c.b);
        adjacency.get(c.b)?.push(c.a);
    }
    const seen = new Set<string>();
    const components: string[][] = [];
    for (const v of treeVars) {
        if (seen.has(v)) continue;
        const component: string[] = [];
        const stack = [v];
        seen.add(v);
        while (stack.length > 0) {
            const x = stack.pop() as string;
            component.push(x);
            for (const y of adjacency.get(x) ?? []) {
                if (!seen.has(y)) {
                    seen.add(y);
                    stack.push(y);
                }
            }
        }
        components.push(component);
    }

    const solveTree = (component: string[]): boolean => {
        trees += 1;
        record(
            "tree",
            4,
            `Solve tree component [${component.join(", ")}] against the fixed cutset.`,
        );
        const local: Record<string, number> = {};
        const dfs = (index: number): boolean => {
            if (index === component.length) return true;
            const v = component[index] as string;
            for (const value of domains[v] ?? []) {
                let ok = true;
                for (const c of constraints) {
                    const other = c.a === v ? c.b : c.b === v ? c.a : null;
                    if (other === null) continue;
                    const ov = local[other] ?? assignment[other];
                    if (ov === undefined) continue;
                    const vv = value;
                    const good = c.a === v ? pairAllowed(c, vv, ov) : pairAllowed(c, ov, vv);
                    if (!good) {
                        ok = false;
                        break;
                    }
                }
                if (!ok) continue;
                local[v] = value;
                if (dfs(index + 1)) return true;
                delete local[v];
            }
            return false;
        };
        if (!dfs(0)) return false;
        Object.assign(assignment, local);
        return true;
    };

    const enumerate = (index: number): boolean => {
        if (index === cutset.length) {
            tried += 1;
            record("condition", 2, `Try cutset assignment #${tried}.`);
            record(
                "check",
                3,
                "Check the cutset assignment against every cutset-cutset constraint.",
            );
            for (const c of constraints) {
                const av = assignment[c.a];
                const bv = assignment[c.b];
                if (av === undefined || bv === undefined) continue;
                if (!pairAllowed(c, av, bv)) {
                    record(
                        "reject",
                        5,
                        `Cutset values ${c.a}=${av}, ${c.b}=${bv} violate a constraint.`,
                    );
                    for (const v of cutset) delete assignment[v];
                    return false;
                }
            }
            for (const component of components) {
                if (!solveTree(component)) {
                    record(
                        "reject",
                        5,
                        "A tree component has no consistent extension; discard this assignment.",
                    );
                    for (const v of treeVars) delete assignment[v];
                    for (const v of cutset) delete assignment[v];
                    return false;
                }
            }
            solution = { ...assignment };
            record(
                "solution",
                6,
                `Solution found: ${variables.map((v) => `${v}=${solution?.[v]}`).join(", ")}.`,
            );
            return true;
        }

        const v = cutset[index] as string;
        for (const value of domains[v] ?? []) {
            assignment[v] = value;
            if (enumerate(index + 1)) return true;
            delete assignment[v];
        }
        return false;
    };

    const found = enumerate(0);
    if (!found) record("fail", 6, "Every cutset assignment failed; the problem is unsatisfiable.");
    return { solution, cutset, tried, events };
}

function makeCells(
    variables: string[],
    assignment: Record<string, number>,
    cutset: Set<string>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return variables.map((v) => ({
        id: `cell-${v}`,
        type: "cell" as const,
        label: assignment[v] === undefined ? `${v}=?` : `${v}=${assignment[v]}`,
        value: assignment[v] ?? 0,
        state: states.get(v) ?? (cutset.has(v) ? "highlight" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { variable: v, value: assignment[v] ?? -1, cutset: cutset.has(v) },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    void input;
    const variables = ["A", "B", "C", "D", "E", "F"];
    const domains: Record<string, number[]> = {};
    for (const v of variables) domains[v] = [1, 2, 3];
    const constraints: CutsetConstraint[] = [];
    const addAllDifferent = (scope: string[]): void => {
        for (let i = 0; i < scope.length; i += 1) {
            for (let j = i + 1; j < scope.length; j += 1) {
                const allowed: Array<[number, number]> = [];
                for (let x = 1; x <= 3; x += 1) {
                    for (let y = 1; y <= 3; y += 1) if (x !== y) allowed.push([x, y]);
                }
                constraints.push({ a: scope[i] as string, b: scope[j] as string, allowed });
            }
        }
    };
    addAllDifferent(["A", "B", "C"]);
    addAllDifferent(["D", "E", "F"]);
    constraints.push({
        a: "A",
        b: "D",
        allowed: [
            [1, 2],
            [1, 3],
            [2, 1],
            [2, 3],
            [3, 1],
            [3, 2],
        ],
    });

    const { events, cutset } = cycleCutsetSolve(variables, domains, constraints);
    const cutsetSet = new Set(cutset);
    for (let step = 0; step < events.length; step += 1) {
        const event = events[step] as CutsetEvent;
        const states = new Map<string, EntityState>();
        if (event.kind === "condition") {
            for (const v of cutset)
                if (event.assignment[v] !== undefined) states.set(v, "comparing");
        }
        if (event.kind === "tree") {
            for (const v of variables) if (!cutsetSet.has(v)) states.set(v, "comparing");
        }
        if (event.kind === "reject") {
            for (const v of variables)
                if (event.assignment[v] !== undefined) states.set(v, "error");
        }
        if (event.kind === "solution") {
            for (const v of variables) states.set(v, "sorted");
        }
        yield {
            stepNumber: step,
            entities: makeCells(variables, event.assignment, cutsetSet, states),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "grid",
            meta: {
                cutsetSize: cutset.length,
                tried: event.tried,
                trees: event.trees,
                assigned: Object.keys(event.assignment).length,
            },
        };
    }
}

const module: AlgorithmModule = {
    id: "cycle-cutset-conditioning",
    name: "Cycle Cutset Conditioning",
    category: "searching",
    complexity: { time: "O(d^k·(n+e))", space: "O(n+e)" },
    defaultInput: { variables: ["A", "B", "C", "D", "E", "F"], domain: [1, 2, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "build the constraint graph from the constraints",
        "remove vertices until the rest is a forest; that set is the cutset",
        "enumerate one assignment of the cutset variables",
        "check the cutset assignment against every constraint",
        "solve each remaining tree component by choosing values down the tree",
        "if the cutset or a tree fails: discard the assignment and continue",
        "done: return the first full solution, or report unsatisfiable",
    ],
    education: {
        intuition:
            "Cycles are what make constraint graphs hard. Fix a few variables so that the graph that remains is a forest, and the rest is easy: on a tree each variable only needs to agree with its parent, so one depth-first pass can extend any consistent root value. The cutset is the price paid to buy that simplicity.",
        invariants: [
            "After removing the cutset, every connected component of the remaining graph is a tree.",
            "Cutset variables keep their values for the whole tree-solving phase.",
            "A tree assignment is kept only if every edge agrees with its parent value.",
        ],
        correctness:
            "Every complete solution restricts to some cutset assignment, and the enumeration tries all of them. For a fixed cutset, tree components are independent and the depth-first solver explores every value combination, so it finds an extension exactly when one exists. The first successful combination is therefore a full solution; exhausting all combinations proves unsatisfiability.",
        complexityRationale:
            "There are at most d^k cutset assignments, and each costs O(n+e) to check and solve the forest, giving O(d^k·(n+e)). The assignment, adjacency lists and recursion stack use O(n+e) space.",
        uses: [
            "Constraint problems with a small feedback vertex set",
            "Bayesian-network inference after conditioning",
            "Teaching the trade-off between conditioning and propagation",
        ],
        references: [
            "Dechter, Constraint Processing, 2003 (cycle-cutset conditioning)",
            "Pearl, Probabilistic Reasoning in Intelligent Systems, 1988",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 6",
        ],
        workedExample:
            "Two triangles joined by an edge have a minimum cutset of size two. Fixing those two values leaves two paths; each path is solved by walking from its fixed endpoint. If the first fixed pair violates the joining edge, the next pair is tried, and a consistent pair lets both paths extend.",
    },
};

export default module;
