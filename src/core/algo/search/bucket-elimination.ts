/**
 * bucket-elimination.ts - Bucket Elimination for Graph Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bucket elimination is a variable-elimination framework for constraint
 * reasoning. Every constraint starts in the bucket of its smallest variable.
 * Processing variable v joins all relations in its bucket, projects v out
 * (keeping the tuples that extend to some value of v), and passes the result
 * to the next bucket. If a projected relation becomes empty, the instance is
 * unsatisfiable. When it survives, a solution is read back in reverse order.
 *
 * The example here is graph coloring: adjacent vertices must receive
 * different colors. Bucket elimination is a dynamic-programming search whose
 * cost is governed by the induced width of the elimination order, which makes
 * it a bridge between backtracking and treewidth-based algorithms.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d^(w+1)) where d is the domain size and w the induced width
 *   Space: O(n * d^w) for the stored relations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The variable being eliminated is YELLOW (comparing).
 *   - Its bucket and the projected relation are PINK (highlight).
 *   - An empty relation turns RED (error).
 *   - Assigned variables turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: it decides satisfiability and reconstructs a solution.
 *   - A good elimination order (small induced width) is the whole game.
 *   - Relations are sets of allowed tuples over a scope of variables.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Relation {
    scope: number[];
    tuples: number[][];
}

function makeCells(
    n: number,
    colors: number,
    assignment: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return Array.from({ length: n }, (_, variable) => {
        const value = assignment[variable] ?? -1;
        return {
            id: `var-${variable}`,
            type: "cell" as const,
            label:
                value >= 0
                    ? `v${variable}=${value}`
                    : `v${variable}: {${Array.from({ length: colors }, (_, c) => c).join(",")}}`,
            value,
            state: states.get(variable) ?? (value >= 0 ? "sorted" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { variable, assigned: value >= 0 },
        };
    });
}

function join(a: Relation, b: Relation): Relation {
    const scope = a.scope.slice();
    for (const variable of b.scope) if (!scope.includes(variable)) scope.push(variable);

    const tuples: number[][] = [];
    const seen = new Set<string>();
    for (const ta of a.tuples) {
        for (const tb of b.tuples) {
            let compatible = true;
            for (let i = 0; i < a.scope.length && compatible; i += 1) {
                const shared = b.scope.indexOf(a.scope[i] as number);
                if (shared >= 0 && ta[i] !== tb[shared]) compatible = false;
            }
            if (!compatible) continue;

            const merged = new Array<number>(scope.length).fill(-1);
            a.scope.forEach((variable, index) => {
                merged[scope.indexOf(variable)] = ta[index] as number;
            });
            b.scope.forEach((variable, index) => {
                merged[scope.indexOf(variable)] = tb[index] as number;
            });
            const key = merged.join(",");
            if (!seen.has(key)) {
                seen.add(key);
                tuples.push(merged);
            }
        }
    }
    return { scope, tuples };
}

function project(relation: Relation, variable: number): Relation {
    const position = relation.scope.indexOf(variable);
    const scope = relation.scope.filter((item) => item !== variable);
    const tuples: number[][] = [];
    const seen = new Set<string>();
    for (const tuple of relation.tuples) {
        const reduced = tuple.filter((_, index) => index !== position);
        const key = reduced.join(",");
        if (!seen.has(key)) {
            seen.add(key);
            tuples.push(reduced);
        }
    }
    return { scope, tuples };
}

/**
 * The Bucket Elimination generator.
 *
 * @param input The coloring instance: `{ numVariables, colors, edges }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            numVariables?: number;
            colors?: number;
            edges?: Array<[number, number]>;
        } | null) ?? {};
    const n = Math.max(
        0,
        Math.min(64, Math.floor(typeof task.numVariables === "number" ? task.numVariables : 4)),
    );
    const colors = typeof task.colors === "number" ? task.colors : 3;
    const edges = Array.isArray(task.edges)
        ? (task.edges as Array<[number, number]>)
        : [
              [0, 1],
              [1, 2],
              [2, 3],
              [0, 3],
              [0, 2],
          ];

    const buckets: Relation[][] = Array.from({ length: n }, () => []);
    for (const [u, v] of edges) {
        if (u === v) {
            buckets[Math.min(u, v)]?.push({ scope: [u], tuples: [] });
            continue;
        }
        const scope = [Math.min(u, v), Math.max(u, v)];
        const tuples: number[][] = [];
        for (let a = 0; a < colors; a += 1) {
            for (let b = 0; b < colors; b += 1) {
                if (a !== b) tuples.push([a, b]);
            }
        }
        buckets[scope[0] as number]?.push({ scope, tuples });
    }

    const assignment = new Array<number>(n).fill(-1);
    const saved = new Array<Relation | undefined>(n);
    let satisfiable = true;
    let joinedRelations = 0;
    let projectedTuples = 0;

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(n, colors, assignment),
        edges: [],
        description: `Graph coloring with ${n} vertices, ${colors} colors, ${edges.length} edge(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { variables: n, colors, edges: edges.length },
    };
    step += 1;

    for (let v = 0; v < n; v += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(n, colors, assignment, new Map([[v, "comparing"]])),
            edges: [],
            description: `Bucket ${v}: ${buckets[v]?.length ?? 0} relation(s) to combine.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { variable: v, relations: buckets[v]?.length ?? 0 },
        };
        step += 1;

        let joined: Relation | null = null;
        for (const relation of buckets[v] ?? []) {
            joined = joined === null ? relation : join(joined, relation);
            joinedRelations += 1;
            const states = new Map<number, EntityState>();
            for (const variable of joined.scope) states.set(variable, "highlight");
            states.set(v, "comparing");
            yield {
                stepNumber: step,
                entities: makeCells(n, colors, assignment, states),
                edges: [],
                description: `Join relations over {${joined.scope.join(",")}} - ${joined.tuples.length} tuple(s) remain.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { variable: v, scope: joined.scope, tuples: joined.tuples.length },
            };
            step += 1;
        }

        if (joined === null) continue;

        saved[v] = joined;
        const projected = project(joined, v);
        projectedTuples += projected.tuples.length;

        const projectStates = new Map<number, EntityState>();
        for (const variable of projected.scope) projectStates.set(variable, "highlight");
        projectStates.set(v, "active");
        yield {
            stepNumber: step,
            entities: makeCells(n, colors, assignment, projectStates),
            edges: [],
            description: `Project out v${v}: {${projected.scope.join(",")}} keeps ${projected.tuples.length} tuple(s).`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { variable: v, scope: projected.scope, tuples: projected.tuples.length },
        };
        step += 1;

        if (projected.tuples.length === 0) {
            satisfiable = false;
        }

        if (projected.scope.length > 0) {
            const next = Math.min(...projected.scope);
            buckets[next]?.push(projected);
        }

        if (!satisfiable) break;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            n,
            colors,
            assignment,
            satisfiable ? new Map() : new Map([[0, "error"]]),
        ),
        edges: [],
        description: satisfiable
            ? "No bucket projected to an empty relation - a solution exists."
            : "A bucket projected to an empty relation - no coloring exists.",
        codeLineNumber: 4,
        layout: "grid",
        meta: { satisfiable, joinedRelations, projectedTuples },
    };
    step += 1;

    if (satisfiable) {
        for (let v = n - 1; v >= 0; v -= 1) {
            const relation = saved[v];
            if (relation === undefined) {
                assignment[v] = 0;
            } else {
                const position = relation.scope.indexOf(v);
                let chosen = 0;
                for (const tuple of relation.tuples) {
                    let consistent = true;
                    relation.scope.forEach((variable, index) => {
                        if (
                            variable !== v &&
                            assignment[variable] !== -1 &&
                            assignment[variable] !== tuple[index]
                        ) {
                            consistent = false;
                        }
                    });
                    if (consistent) {
                        chosen = tuple[position] as number;
                        break;
                    }
                }
                assignment[v] = chosen;
            }
            yield {
                stepNumber: step,
                entities: makeCells(n, colors, assignment, new Map([[v, "sorted"]])),
                edges: [],
                description: `Reconstruct v${v} = ${assignment[v]} from its saved relation.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { variable: v, value: assignment[v] },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(n, colors, assignment),
        edges: [],
        description: satisfiable
            ? `Done: coloring ${assignment.join(",")} uses at most ${colors} colors.`
            : "Done: the instance is unsatisfiable.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { satisfiable, coloring: satisfiable ? assignment : null },
    };
}

/** The Bucket Elimination module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bucket-elimination",
    name: "Bucket Elimination",
    category: "searching",
    complexity: { time: "O(n d^(w+1))", space: "O(n d^w)" },
    defaultInput: {
        numVariables: 4,
        colors: 3,
        edges: [
            [0, 1],
            [1, 2],
            [2, 3],
            [0, 3],
            [0, 2],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: place each edge constraint in the bucket of its smallest variable",
        "for v <- 0 to n-1: gather the relations in bucket v",
        "join the relations over their combined scope",
        "project out v, keeping tuples that extend to some value of v",
        "if the projected relation is empty: stop, no solution exists",
        "move the result to the next bucket; assign variables in reverse order",
        "done: return the coloring or report unsatisfiable",
    ],
    education: {
        intuition:
            "Eliminate one variable at a time. All constraints that mention it are combined into a single relation, then the variable is removed by keeping only the combinations of the remaining variables that can be extended. What survives is a smaller problem with the same answers.",
        invariants: [
            "Every relation in a bucket has that bucket's variable as its smallest variable.",
            "The set of solutions of the remaining relations equals the set of solutions of the original instance extended by the eliminated variables.",
        ],
        correctness:
            "Joining relations intersects their constraints, and projecting a variable keeps exactly the tuples that have some supporting value for it. By induction over the elimination order the final relations are nonempty exactly when the instance is satisfiable. Reverse reconstruction picks a supported value for each variable from the saved relation, so the rebuilt assignment satisfies every original constraint.",
        complexityRationale:
            "A relation can grow to d^(w+1) tuples where w is the induced width of the elimination order, and there are n elimination steps, giving O(n d^(w+1)) time and O(n d^w) space. Dense graphs or bad orders make w large.",
        uses: [
            "Constraint satisfaction and probabilistic inference",
            "Variable elimination in Bayesian networks",
            "Treewidth-aware exact algorithms",
        ],
        references: [
            "Dechter, Bucket elimination: A unifying framework for reasoning, Artificial Intelligence, 1999",
            "Dechter, Constraint Processing, Morgan Kaufmann, 2003",
        ],
        workedExample:
            "Two vertices joined by an edge have the relation {(0,1),(0,2),(1,0),(1,2),(2,0),(2,1)}. Eliminating the first vertex leaves {0,1,2}, since each value has a partner; eliminating the second leaves one tuple, so a coloring exists.",
    },
};

export default module;
