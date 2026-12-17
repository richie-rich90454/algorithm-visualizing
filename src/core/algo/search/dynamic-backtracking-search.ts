/**
 * dynamic-backtracking-search.ts – Dynamic Backtracking for CSPs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dynamic backtracking solves a constraint satisfaction problem while learning
 * nogoods. When a variable has no consistent color, the algorithm unions the
 * variables responsible for each failed color, records that partial assignment
 * as a nogood, and unassigns only the deepest variable in it. Assignments that
 * are not part of the nogood stay in place, so the search can change an early
 * decision without throwing away later work that is still valid.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^V) worst case, pruned by learned nogoods
 *   Space: O(V + nogoods) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Assigned variables are GREEN, the current variable is YELLOW.
 *   - Variables in the current conflict set are PINK.
 *   - An unassigned variable is gray; a failed one is RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each nogood is a partial assignment that cannot extend to a solution.
 *   - A reported coloring satisfies every edge.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function makeBars(
    count: number,
    assignment: number[],
    marks: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return Array.from({ length: count }, (_, index) => {
        const color = assignment[index] ?? -1;
        return {
            id: `var-${index}`,
            type: "bar" as const,
            label: `v${index}:${color < 0 ? "–" : color}`,
            value: color < 0 ? 0 : color + 1,
            state: marks.get(index) ?? (color < 0 ? "idle" : "sorted"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, color },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { edges?: Array<[number, number]>; colors?: number; vertices?: number } | null) ??
        {};
    const edges: Array<[number, number]> = Array.isArray(task.edges)
        ? task.edges.map((edge) => [Number(edge[0]), Number(edge[1])] as [number, number])
        : [
              [0, 1],
              [1, 2],
              [2, 3],
              [3, 4],
              [4, 0],
          ];
    const colors =
        Number.isInteger(task.colors) && (task.colors as number) > 0 ? (task.colors as number) : 3;
    const vertices =
        Number.isInteger(task.vertices) && (task.vertices as number) > 0
            ? (task.vertices as number)
            : Math.max(0, ...edges.flat()) + 1;

    const adjacency: number[][] = Array.from({ length: vertices }, () => []);
    for (const [u, v] of edges) {
        if (u >= 0 && u < vertices && v >= 0 && v < vertices) {
            adjacency[u]!.push(v);
            adjacency[v]!.push(u);
        }
    }

    const assignment: number[] = Array.from({ length: vertices }, () => -1);
    const nogoods: Array<Map<number, number>> = [];
    const nogoodKeys = new Set<string>();
    let step = 0;
    let iterations = 0;
    let solved = false;
    let exhausted = false;

    const nogoodKey = (nogood: Map<number, number>): string =>
        [...nogood.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([v, c]) => `${v}=${c}`)
            .join(";");

    const frame = (
        marks: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(vertices, assignment, marks),
        edges: edges.map(([u, v], index) => ({
            id: `edge-${index}`,
            sourceId: `var-${u}`,
            targetId: `var-${v}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        })),
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            colors,
            assignment: [...assignment],
            nogoods: nogoods.map((nogood) => [...nogood.entries()].map(([v, c]) => ({ v, c }))),
            iterations,
            ...extra,
        },
    });

    yield frame(
        new Map(),
        `Color ${vertices} vertices with ${colors} colors using dynamic backtracking.`,
        0,
    );

    for (;;) {
        iterations += 1;
        let variable = -1;
        for (let index = 0; index < vertices; index += 1) {
            if ((assignment[index] ?? -1) < 0) {
                variable = index;
                break;
            }
        }
        if (variable === -1) {
            solved = true;
            break;
        }

        yield frame(
            new Map([[variable, "comparing"]]),
            `Select unassigned variable v${variable}.`,
            1,
        );

        const causes: Array<Set<number>> = [];
        const blockedFlags: boolean[] = [];
        let chosen = -1;
        for (let color = 0; color < colors; color += 1) {
            const cause = new Set<number>();
            let blocked = false;
            for (const neighbor of adjacency[variable] ?? []) {
                if (assignment[neighbor] === color) {
                    cause.add(neighbor);
                    blocked = true;
                }
            }
            for (const nogood of nogoods) {
                const fixed = nogood.get(variable);
                if (fixed !== undefined && fixed !== color) continue;
                let all = true;
                for (const [u, c] of nogood) {
                    if (u === variable) continue;
                    if (assignment[u] !== c) {
                        all = false;
                        break;
                    }
                }
                if (all) {
                    blocked = true;
                    for (const u of nogood.keys()) if (u !== variable) cause.add(u);
                }
            }
            causes.push(cause);
            blockedFlags.push(blocked);
            if (!blocked) {
                chosen = color;
                break;
            }
        }

        const causeMarks = new Map<number, EntityState>();
        causeMarks.set(variable, chosen >= 0 ? "sorted" : "error");
        for (const cause of causes) for (const u of cause) causeMarks.set(u, "highlight");
        yield frame(
            causeMarks,
            `Test colors: ${causes
                .map(
                    (cause, color) =>
                        `c${color}${blockedFlags[color] ? ` blocked by [${[...cause].join(",")}]` : " free"}`,
                )
                .join("; ")}.`,
            2,
            { causes: causes.map((cause) => [...cause]) },
        );

        if (chosen >= 0) {
            assignment[variable] = chosen;
            const marks = new Map<number, EntityState>();
            for (let index = 0; index < vertices; index += 1)
                if ((assignment[index] ?? -1) >= 0) marks.set(index, "sorted");
            marks.set(variable, "active");
            yield frame(marks, `Assign v${variable} ← color ${chosen}.`, 3);
            continue;
        }

        const union = new Set<number>();
        for (const cause of causes) for (const u of cause) union.add(u);
        yield frame(
            new Map([...union].map((u) => [u, "highlight"] as [number, EntityState])),
            `Every color failed; responsible variables are [${[...union].sort((a, b) => a - b).join(",")}].`,
            4,
            { conflictSet: [...union] },
        );

        if (union.size === 0) {
            exhausted = true;
            yield frame(new Map(), "The union is empty: no coloring can exist.", 5);
            break;
        }

        yield frame(
            new Map([...union].map((u) => [u, "highlight"] as [number, EntityState])),
            `The union is nonempty (${union.size} variable(s)), so the search can backtrack instead of stopping.`,
            5,
            { conflictSet: [...union] },
        );

        const nogood = new Map<number, number>();
        for (const u of union) nogood.set(u, assignment[u] as number);
        const key = nogoodKey(nogood);
        if (!nogoodKeys.has(key)) {
            nogoodKeys.add(key);
            nogoods.push(nogood);
        }
        yield frame(
            new Map([...union].map((u) => [u, "pivot"] as [number, EntityState])),
            `Record nogood {${[...nogood.entries()]
                .sort((a, b) => a[0] - b[0])
                .map(([v, c]) => `v${v}=${c}`)
                .join(", ")}}.`,
            6,
            { addedNogood: [...nogood.entries()].map(([v, c]) => ({ v, c })) },
        );

        let deepest = -1;
        for (const u of union) if (u > deepest) deepest = u;
        assignment[deepest] = -1;
        yield frame(
            new Map([[deepest, "active"]]),
            `Unassign the deepest variable v${deepest}; the other assignments stay.`,
            7,
        );
    }

    yield frame(
        new Map(),
        solved
            ? `Done: valid ${colors}-coloring ${assignment.map((color, index) => `v${index}=${color}`).join(", ")}.`
            : exhausted
              ? "Done: the instance is unsatisfiable."
              : "Done: search finished.",
        8,
        { solved, exhausted, finalAssignment: [...assignment] },
    );
}

const module: AlgorithmModule = {
    id: "dynamic-backtracking-search",
    name: "Dynamic Backtracking (CSP)",
    category: "searching",
    complexity: { time: "O(k^V) worst case", space: "O(V + nogoods)" },
    defaultInput: {
        edges: [
            [0, 1],
            [1, 2],
            [2, 0],
            [3, 4],
            [4, 5],
            [5, 3],
            [0, 3],
            [1, 4],
            [2, 5],
        ],
        colors: 3,
        vertices: 6,
    },
    visualType: "array",
    run,
    pseudocode: [
        "given a graph, k colors, and an empty assignment",
        "select the next unassigned variable v",
        "for each color c, check assigned neighbors and recorded nogoods",
        "if c has no conflict, assign v ← c and continue",
        "if every color conflicts, union the responsible variables",
        "if that union is empty, the instance is unsatisfiable",
        "record the nogood: current values restricted to the union",
        "unassign the deepest variable in the nogood, keeping the rest",
        "done: report a valid coloring or prove none exists",
    ],
    education: {
        intuition:
            "Chronological backtracking undoes the most recent decision even when it had nothing to do with the failure. Dynamic backtracking instead learns why a variable failed: it records the small set of decisions that blocked every color. Only the deepest decision in that set is undone, so unrelated later assignments survive.",
        invariants: [
            "Every recorded nogood is a partial assignment that cannot extend to a full solution.",
            "The current assignment never fully contains a recorded nogood.",
            "Only one variable is unassigned per learned nogood.",
        ],
        correctness:
            "For each failed color the cause set contains assigned variables whose current values rule that color out. Fixing all variables in the union therefore rules out every color, so the restricted assignment is a genuine nogood. Undoing the deepest literal keeps the rest of the nogood true, forcing a different value for that variable. Since nogoods exclude no solution, the search remains complete, and a complete assignment that survives every nogood is a valid coloring.",
        complexityRationale:
            "Without learning, the search may enumerate all k^V colorings. Each failure derives a nogood over a subset of variables and removes one assignment, so learned clauses prune whole subtrees. Space holds the assignment, the adjacency lists, and the nogoods.",
        uses: [
            "Graph coloring and scheduling with many local constraints",
            "Constraint solvers that combine search with clause learning",
            "Teaching non-chronological backtracking with assignment retention",
        ],
        references: [
            "Ginsberg, M. L., Dynamic Backtracking, Journal of Artificial Intelligence Research 1 (1993)",
            "Dechter, R., Constraint Processing, Morgan Kaufmann",
        ],
        workedExample:
            "On the triangular prism (two triangles joined by three matching edges), greedy coloring assigns 0, 1, 2 to the first triangle and 1, 2, 0 to the second. A later conflict produces the nogood over the two variables that blocked every color; unassigning the deepest one lets the search repair the clash while keeping the other assignment.",
    },
};

export default module;
