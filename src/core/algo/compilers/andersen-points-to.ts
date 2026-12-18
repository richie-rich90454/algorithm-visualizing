/**
 * andersen-points-to.ts - Andersen Inclusion-Based Points-To Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Andersen's analysis is inclusion-based (subset-based): each variable owns a
 * set of possible targets, and constraints only ever add elements. An
 * assignment a = b turns into the subset edge points-to(b) is contained in
 * points-to(a); a load or store generates an edge for every target the pointer
 * may refer to. Solving is a worklist propagation over those subset edges. The
 * result is far more precise than unification-based analysis, at a higher cost.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) worst case for n variables with dense subset edges
 *   Space: O(n^2) for the points-to sets and edge relation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per variable shows its growing points-to set.
 *   - The variables of the current constraint are highlighted.
 *   - meta carries every points-to set.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type ConstraintKind = "addr" | "assign" | "load" | "store";

interface Constraint {
    kind: ConstraintKind;
    left: string;
    right: string;
}

const DEFAULT_CONSTRAINTS: Constraint[] = [
    { kind: "addr", left: "r", right: "z" },
    { kind: "addr", left: "p", right: "x" },
    { kind: "addr", left: "q", right: "y" },
    { kind: "assign", left: "q", right: "p" },
    { kind: "load", left: "r", right: "p" },
    { kind: "store", left: "q", right: "r" },
];

function normalize(input: unknown): Constraint[] {
    const task = (input as { constraints?: unknown } | null) ?? {};
    if (!Array.isArray(task.constraints) || task.constraints.length === 0) {
        return DEFAULT_CONSTRAINTS.map((c) => ({ ...c }));
    }
    return (task.constraints as Array<{ kind?: unknown; left?: unknown; right?: unknown }>)
        .filter(
            (c) =>
                typeof c.left === "string" &&
                typeof c.right === "string" &&
                (c.kind === "addr" ||
                    c.kind === "assign" ||
                    c.kind === "load" ||
                    c.kind === "store"),
        )
        .map((c) => ({
            kind: c.kind as ConstraintKind,
            left: c.left as string,
            right: c.right as string,
        }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const constraints = normalize(input);
    const names = [...new Set(constraints.flatMap((c) => [c.left, c.right]))].sort();
    const pts = new Map<string, Set<string>>();
    const succ = new Map<string, Set<string>>();
    const loadUsers = new Map<string, string[]>();
    const storeRight = new Map<string, string[]>();
    const work: Array<[string, string]> = [];
    let enqueued = 0;
    let active: string[] = [];
    let step = 0;

    const addEdge = (a: string, b: string): boolean => {
        if (a === b) return false;
        const set = succ.get(a) ?? new Set<string>();
        if (set.has(b)) return false;
        set.add(b);
        succ.set(a, set);
        work.push([a, b]);
        return true;
    };

    const addToPts = (name: string, target: string): boolean => {
        const set = pts.get(name) ?? new Set<string>();
        if (set.has(target)) return false;
        set.add(target);
        pts.set(name, set);
        for (const next of succ.get(name) ?? []) {
            work.push([name, next]);
            enqueued += 1;
        }
        for (const user of loadUsers.get(name) ?? []) addEdge(target, user);
        for (const right of storeRight.get(name) ?? []) addEdge(right, target);
        return true;
    };

    const snapshot = (): string[] =>
        [...pts.entries()]
            .filter(([, set]) => set.size > 0)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([name, set]) => `${name}={${[...set].sort().join(",")}}`);

    const frame = (
        description: string,
        line: number,
        current: string[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        active = current;
        const entities: VisualEntity[] = names.map((name, index) => {
            const set = pts.get(name) ?? new Set<string>();
            const state: EntityState = active.includes(name)
                ? "comparing"
                : set.size > 0
                  ? "visited"
                  : "idle";
            return {
                id: `var-${name}`,
                type: "cell" as const,
                label: `${name}:{${[...set].sort().join(",")}}`,
                value: set.size,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, size: set.size },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 1,
                cols: names.length,
                pointsTo: snapshot(),
                worklist: work.length,
                ...extra,
            },
        };
    };

    yield frame("Give every variable an empty points-to set.", 0, []);

    for (const c of constraints) {
        const ruleLine =
            c.kind === "addr" ? 1 : c.kind === "assign" ? 2 : c.kind === "load" ? 3 : 4;
        yield frame(`Process constraint ${c.left} ${c.kind} ${c.right}.`, ruleLine, [
            c.left,
            c.right,
        ]);
        if (c.kind === "addr") {
            addToPts(c.left, c.right);
            yield frame(`Add ${c.right} to the points-to set of ${c.left}.`, 1, [c.left, c.right]);
        } else if (c.kind === "assign") {
            addEdge(c.right, c.left);
            yield frame(`Add the subset edge ${c.right} -> ${c.left}.`, 2, [c.left, c.right]);
        } else if (c.kind === "load") {
            const users = loadUsers.get(c.right) ?? [];
            users.push(c.left);
            loadUsers.set(c.right, users);
            for (const target of pts.get(c.right) ?? []) addEdge(target, c.left);
            yield frame(`For each target of ${c.right}, add an edge into ${c.left}.`, 3, [
                c.left,
                c.right,
            ]);
        } else {
            const rights = storeRight.get(c.left) ?? [];
            rights.push(c.right);
            storeRight.set(c.left, rights);
            for (const target of pts.get(c.left) ?? []) addEdge(c.right, target);
            yield frame(`For each target of ${c.left}, add an edge from ${c.right}.`, 4, [
                c.left,
                c.right,
            ]);
        }
    }

    while (work.length > 0) {
        const [source, target] = work.shift() as [string, string];
        const before = new Set(pts.get(target) ?? []);
        for (const element of [...(pts.get(source) ?? [])]) {
            addToPts(target, element);
        }
        const added = [...(pts.get(target) ?? [])].filter((x) => !before.has(x));
        yield frame(
            added.length > 0
                ? `Copy ${source} into ${target}: added ${added.join(", ")}.`
                : `Copy ${source} into ${target}: nothing new.`,
            5,
            [source, target],
        );
        if (enqueued > 0) {
            yield frame(
                `${enqueued} dependent edge(s) re-enqueued after a set grew.`,
                6,
                [target],
                {
                    reenqueued: enqueued,
                },
            );
            enqueued = 0;
        }
    }

    yield frame("The worklist is empty; every subset edge has been propagated.", 7, []);
    yield frame("Done: report each variable's possible targets.", 8, [], {
        final: snapshot(),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of forcing every pointer to one target, let each variable keep the whole set of objects it might refer to. An assignment only says that one set is contained in another, so the solver simply pushes elements along those subset edges until nothing changes. Because sets never shrink, the answer keeps every real possibility, and separate objects stay separate unless a program actually connects them.",
        invariants: [
            "Points-to sets only grow during the analysis.",
            "Every subset edge is fully propagated at the fixed point.",
            "A load or store generates an edge for every target discovered so far.",
            "When a set grows, all edges leaving it are re-enqueued.",
        ],
        correctness:
            "The constraints are exactly the monotone subset rules for the four statement forms. The worklist invariant is that every edge not in the worklist has its source set fully contained in its target set. Adding an element to a source may violate that invariant for its outgoing edges, which are re-enqueued, and adding an element to a target may satisfy previously pending edges. Since the lattice of finite sets has finite height, the process reaches the least fixed point, which is the least solution containing the initial address facts.",
        complexityRationale:
            "Each of the n points-to sets holds at most n elements, so O(n^2) elements are propagated. Every propagation may scan the outgoing edges of a variable, and a dense edge relation has O(n^2) edges, giving O(n^3) worst-case time. Storing the sets and the subset edges takes O(n^2) space.",
        uses: [
            "Alias analysis for optimization and bug finding",
            "Escape analysis and devirtualization",
            "Pointer-aware program slicing and verification",
        ],
        references: [
            'L. Andersen, "Program Analysis and Specialization for the C Programming Language", PhD thesis 1994',
            'M. Fahndrich, J. Foster, Z. Su, A. Aiken, "Partial Online Cycle Elimination in Inclusion Constraint Graphs", PLDI 1998',
        ],
        workedExample:
            "From r = &z, p = &x, q = &y, and q = p, the subset edge p -> q gives q the set {x, y} while p keeps {x}. The load r = *p adds x -> r, and the store *q = r adds r -> x and r -> y, so x and y each receive z. Unlike a unification analysis, x and y never collapse into one variable.",
    },
    id: "andersen-points-to",
    name: "Andersen Points-To Analysis",
    category: "compilers",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { constraints: DEFAULT_CONSTRAINTS },
    visualType: "grid",
    run,
    pseudocode: [
        "give every variable an empty points-to set",
        "for a = &x, add x to the points-to set of a",
        "for a = b, add a subset edge from b to a",
        "for a = *b, add an edge from each target of b to a",
        "for *a = b, add an edge from b to each target of a",
        "propagate: copy the source set into the target set",
        "when a set grows, re-enqueue the edges that depend on it",
        "repeat until the worklist is empty",
        "done: report each variable's possible targets",
    ],
};

export default module;
