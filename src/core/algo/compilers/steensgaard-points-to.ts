/**
 * steensgaard-points-to.ts - Steensgaard Points-To Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Steensgaard's analysis is a unification-based pointer analysis. Every
 * variable is a type variable with at most one pointee, and a constraint such
 * as p = q or p = &x unifies type variables rather than accumulating a set of
 * targets. Because unification is symmetric, two variables that ever point to
 * different objects end up sharing one target, which makes the analysis fast
 * (near linear with union-find) but deliberately imprecise: it over-approximates
 * aliasing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c * alpha(n)) for c constraints with path compression
 *   Space: O(v + h) for the union-find forest and pointee map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per program variable shows its current representative.
 *   - The constraint being processed is highlighted.
 *   - meta carries the equivalence classes and the pointee relation.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type ConstraintKind = "addr" | "assign" | "load" | "store";

interface Constraint {
    kind: ConstraintKind;
    left: string;
    right: string;
}

const DEFAULT_CONSTRAINTS: Constraint[] = [
    { kind: "addr", left: "p", right: "x" },
    { kind: "addr", left: "q", right: "y" },
    { kind: "assign", left: "p", right: "q" },
    { kind: "load", left: "r", right: "p" },
    { kind: "addr", left: "s", right: "z" },
    { kind: "store", left: "q", right: "s" },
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
    const names = new Set<string>();
    for (const c of constraints) {
        names.add(c.left);
        names.add(c.right);
    }
    const parent = new Map<string, string>();
    for (const name of names) parent.set(name, name);
    let heap = 0;

    const find = (a: string): string => {
        let root = a;
        while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
        let cur = a;
        while (cur !== root) {
            const next = parent.get(cur) ?? root;
            parent.set(cur, root);
            cur = next;
        }
        return root;
    };
    const fresh = (): string => {
        const name = `heap${heap}`;
        heap += 1;
        parent.set(name, name);
        return name;
    };

    const pointee = new Map<string, string>();
    let merges: string[] = [];
    const union = (a: string, b: string): string => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return ra;
        parent.set(rb, ra);
        merges.push(`${rb}~${ra}`);
        const pa = pointee.get(ra);
        const pb = pointee.get(rb);
        if (pa !== undefined && pb !== undefined) union(pa, pb);
        else if (pb !== undefined) pointee.set(ra, pb);
        pointee.delete(rb);
        return ra;
    };
    const setPointee = (a: string, b: string): void => {
        const ra = find(a);
        const rb = find(b);
        const existing = pointee.get(ra);
        if (existing === undefined) pointee.set(ra, rb);
        else union(existing, rb);
    };
    const targetOf = (a: string): string => {
        const ra = find(a);
        let target = pointee.get(ra);
        if (target === undefined) {
            target = fresh();
            pointee.set(ra, target);
        }
        return find(target);
    };

    const sortedNames = [...names].sort();
    let active: string[] = [];
    let step = 0;

    const classes = (): string[] => {
        const groups = new Map<string, string[]>();
        for (const name of [...parent.keys()].sort()) {
            const root = find(name);
            const list = groups.get(root) ?? [];
            list.push(name);
            groups.set(root, list);
        }
        return [...groups.values()].map((list) => [...new Set(list)].sort().join(",")).sort();
    };

    const frame = (
        description: string,
        line: number,
        current: string[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        active = current;
        const entities: VisualEntity[] = sortedNames.map((name, index) => {
            const root = find(name);
            const state: EntityState = active.includes(name)
                ? "comparing"
                : root !== name
                  ? "visited"
                  : "idle";
            return {
                id: `var-${name}`,
                type: "cell" as const,
                label: `${name}->${root}`,
                value: root,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, representative: root },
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
                cols: sortedNames.length,
                classes: classes(),
                pointee: [...pointee.entries()]
                    .filter(([key]) => find(key) === key)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([key, value]) => `${find(key)}->${find(value)}`),
                ...extra,
            },
        };
    };

    yield frame("Give every variable its own points-to cell.", 0, []);

    for (const c of constraints) {
        merges = [];
        yield frame(`Process constraint ${c.left} ${c.kind} ${c.right}.`, 3, [c.left, c.right]);
        if (c.kind === "addr") {
            setPointee(c.left, c.right);
            yield frame(`Point ${c.left} at the location of ${c.right}.`, 1, [c.left, c.right]);
        } else if (c.kind === "assign") {
            union(c.left, c.right);
            yield frame(`Unify the targets of ${c.left} and ${c.right}.`, 2, [c.left, c.right]);
        } else if (c.kind === "load") {
            union(c.left, targetOf(c.right));
            yield frame(`Unify ${c.left} with whatever ${c.right} points to.`, 4, [
                c.left,
                c.right,
            ]);
        } else {
            setPointee(c.left, c.right);
            yield frame(`Unify whatever ${c.left} points to with ${c.right}.`, 6, [
                c.left,
                c.right,
            ]);
        }
        if (merges.length > 0) {
            yield frame(
                `Unification merged ${merges.length} cell(s): ${merges.join(", ")}.`,
                5,
                [c.left, c.right],
                {
                    merges: [...merges],
                },
            );
        }
    }

    yield frame("Collapse every cell to its representative.", 7, [], {
        classes: classes(),
    });
    yield frame("Done: variables share a target exactly when they may alias.", 8, [], {
        aliasGroups: classes(),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A pointer is just a cell holding an address. Steensgaard treats each variable as having one address cell and merges cells whenever two variables must hold the same kind of address. Unification is symmetric, so once p and q are assigned, every object either ever points at becomes one shared cell. That is why the analysis is almost linear and why it says many things may alias.",
        invariants: [
            "Each equivalence class has at most one pointee class.",
            "Every variable's pointee is the pointee of its class representative.",
            "Merging two classes also merges their pointees, recursively.",
            "The forest is a set of trees with path compression and no cycles.",
        ],
        correctness:
            "Unification computes the least equivalence relation closed under the constraints: if a = b then a and b are equal, and if a points to c and a is equal to b then b points to c. Each union operation performs exactly that closure, including the recursive merge of pointees, so the final partition is the least solution. Because equality is symmetric, the solution contains every alias that the constraints imply, which makes it sound but imprecise.",
        complexityRationale:
            "Each constraint performs a constant number of finds and at most one union. With path compression the amortized cost per operation is inverse Ackermann, so the total is near linear in the number of constraints. The forest and pointee map use O(v + h) space for v variables and h abstract heap cells.",
        uses: [
            "Scalable alias analysis in optimizing compilers",
            "Escape analysis for heap allocation",
            "Points-to information for program understanding",
        ],
        references: [
            'B. Steensgaard, "Points-to Analysis in Almost Linear Time", POPL 1996',
            'L. Andersen, "Program Analysis and Specialization for the C Programming Language", 1994',
        ],
        workedExample:
            "From p = &x, q = &y, and p = q, unification makes p and q one cell and then merges x with y. A later r = *p makes r share the x, y cell, and s = &z followed by *q = s merges s into that same cell while z stays the object it points to. The final partition is {p, q} and {r, s, x, y} plus {z}, even though a subset-based analysis would keep x and y separate.",
    },
    id: "steensgaard-points-to",
    name: "Steensgaard Points-To Analysis",
    category: "compilers",
    complexity: { time: "O(c * alpha(n))", space: "O(v + h)" },
    defaultInput: { constraints: DEFAULT_CONSTRAINTS },
    visualType: "grid",
    run,
    pseudocode: [
        "give every variable its own points-to cell",
        "for a = &x, point a at x",
        "for a = b, unify the targets of a and b",
        "process every constraint in program order",
        "for a = *b, unify a with the target of b",
        "unify by linking one representative under the other",
        "for *a = b, unify the target of a with b",
        "collapse each cell to its representative",
        "done: variables share a target exactly when they may alias",
    ],
};

export default module;
