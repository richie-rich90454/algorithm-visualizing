/**
 * incremental-2d-linear-programming.ts – Seidel-style incremental 2D LP: add
 * constraints one at a time, re-solving in O(1) when the optimum violates one.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function node(id: string, x: number, y: number, label: string, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [x, y],
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { objective?: [number, number]; bounds?: { x: number; y: number } } | null) ?? {};
    const c: [number, number] = [task.objective?.[0] ?? 1, task.objective?.[1] ?? 1];
    const B = task.bounds ?? { x: 6, y: 3 };
    // Constraints a·p ≤ b: −x≤0, −y≤0, x+2y≤6. Feasible vertices: (0,0),(6,0),(0,3).
    const cons = [
        { a: [-1, 0] as [number, number], b: 0, label: "x≥0" },
        { a: [0, -1] as [number, number], b: 0, label: "y≥0" },
        { a: [1, 2] as [number, number], b: 6, label: "x+2y≤6" },
    ];
    const verts: Array<[number, number]> = [
        [0, 0],
        [B.x, 0],
        [0, B.y],
    ];
    const score = (p: [number, number]) => c[0] * p[0] + c[1] * p[1];
    let opt: [number, number] = [0, 0];
    for (const v of verts) if (score(v) > score(opt)) opt = v;
    let step = 0;
    const base = verts.map(([x, y], i) => node(`p-${i}`, x, y, `(${x},${y})`, "unvisited"));
    yield {
        stepNumber: step,
        entities: base.map((e) => ({ ...e })),
        edges: [],
        description: `Max (${c})·p over the triangle – best vertex so far is (${opt}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { objective: c },
    };
    step += 1;
    for (let k = 0; k < cons.length; k += 1) {
        yield {
            stepNumber: step,
            entities: [
                ...base.map((e) => ({ ...e })),
                node(`o-${k}`, opt[0], opt[1], "opt", "highlight"),
            ],
            edges: [],
            description: `Add constraint ${k + 1}: ${cons[k]!.label}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { constraint: k + 1, optimum: opt },
        };
        step += 1;
        const ok = cons[k]!.a[0] * opt[0] + cons[k]!.a[1] * opt[1] <= cons[k]!.b + 1e-9;
        yield {
            stepNumber: step,
            entities: [
                ...base.map((e) => ({ ...e })),
                node(`o-${k}`, opt[0], opt[1], "opt", "highlight"),
            ],
            edges: [],
            description: `Check constraint: ${ok ? "optimum still feasible" : "violated, slide along the boundary"}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { constraint: k + 1, optimum: opt },
        };
        step += 1;
        if (!ok) {
            let best: [number, number] = verts[0]!;
            for (const v of verts) {
                if (
                    cons[k]!.a[0] * v[0] + cons[k]!.a[1] * v[1] <= cons[k]!.b + 1e-9 &&
                    score(v) > score(best)
                )
                    best = v;
            }
            opt = best;
        }
        const ents = base.map((e, i) => ({
            ...e,
            state:
                verts[i]![0] === opt[0] && verts[i]![1] === opt[1]
                    ? ("comparing" as EntityState)
                    : e.state,
        }));
        yield {
            stepNumber: step,
            entities: [...ents, node(`o-${k}`, opt[0], opt[1], "opt", "highlight")],
            edges: [],
            description: `Constraint ${k + 1}/3 (${cons[k]!.label}): optimum (${opt}) value ${score(opt)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { constraint: k + 1, optimum: opt },
        };
        step += 1;
    }
    const loop = verts.map((_, i) => ({
        id: `f-${i}`,
        sourceId: `p-${i}`,
        targetId: `p-${(i + 1) % verts.length}`,
        label: "",
        state: "path" as EntityState,
        directed: false,
    }));
    yield {
        stepNumber: step,
        entities: [
            ...base.map((e, i) => ({
                ...e,
                state:
                    verts[i]![0] === opt[0] && verts[i]![1] === opt[1]
                        ? ("sorted" as EntityState)
                        : e.state,
            })),
            node("opt", opt[0], opt[1], "opt", "highlight"),
        ],
        edges: loop,
        description: `Optimum (${opt}) with value ${score(opt)} – on the feasible boundary.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { optimum: opt, value: score(opt) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Seidel's incremental linear program adds constraints one at a time and maintains a current optimum. When the optimum violates a newly added constraint, the true optimum must lie on that constraint's boundary, so the algorithm re-solves a smaller one-dimensional problem along that line instead of restarting from scratch.",
        invariants: [
            "After processing the first k constraints, the current point is optimal for that subproblem.",
            "A violated new constraint must be active at the optimum of the enlarged problem.",
            "The one-dimensional re-solve along the violating line stays within the earlier feasible region.",
        ],
        correctness:
            "If the old optimum satisfies the new constraint, it remains feasible and optimal for the larger set because adding a constraint cannot lower the objective optimum. If it violates the constraint, the new optimum must lie where the new constraint is tight, since the feasible set is the old one intersected with a half-plane and the old optimum is cut off. Restricting the objective to that boundary line reduces to a one-dimensional problem whose solution is found in constant time, restoring optimality.",
        complexityRationale:
            "With a random constraint order, the probability that the i-th constraint is violated is O(1/i), so the expected work is a geometric-like sum giving O(n) expected time. The algorithm keeps only a constant-sized candidate and the constraint list, using O(n) space.",
        uses: [
            "Solving small linear programs in computational geometry",
            "Low-dimensional optimization in robotics planning",
            "Teaching randomized incremental algorithm design",
        ],
        references: [
            "Seidel, Small-Dimensional Linear Programming and Convex Hulls Made Easy, Discrete & Computational Geometry 6 (1991)",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 4",
        ],
        workedExample:
            "Maximize y subject to y <= x + 1, y <= -x + 3, and y <= 2. After the first two constraints the candidate is their intersection (1,2). The third constraint y <= 2 passes through that point, so it is not violated and the optimum remains (1,2). Had a constraint y <= 1 been added instead, the violation test would move the candidate onto that new line.",
    },

    id: "incremental-2d-linear-programming",
    name: "Incremental 2D Linear Programming",
    category: "geometry",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: { objective: [1, 1], bounds: { x: 6, y: 3 } },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the best vertex of the feasible triangle",
        "add one linear constraint at a time",
        "when the optimum still satisfies it: keep going",
        "otherwise slide the optimum along the new boundary",
        "done: the optimum maximizes the objective over the triangle",
    ],
};

export default module;
