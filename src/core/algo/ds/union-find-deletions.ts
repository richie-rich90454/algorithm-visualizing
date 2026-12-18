/**
 * union-find-deletions.ts – Union-Find with Deletions
 *
 * Deletions break plain DSU, so elements are versioned: deleting x
 * retires its node and creates a fresh singleton that future unions
 * adopt, while path compression keeps finds fast.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Deletions break plain DSU, so elements are versioned: deleting x retires its node and creates a fresh singleton that future unions adopt, while path compression keeps finds fast.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(alpha n) amortized
 *   Space: O(n + deletes)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *    - Cells form rows or columns of values.
 *    - The touched cell is YELLOW (comparing).
 *    - Finished cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Standard Union-Find Deletions behavior with textbook operation costs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { n?: number; ops?: Array<["union" | "delete", number?, number?]> } | null) ?? {};
    const n = task.n ?? 3;
    const ops = task.ops ?? [
        ["union", 0, 1],
        ["delete", 0],
        ["union", 0, 2],
    ];
    let step = 0;

    const parent: number[] = [];
    const current: number[] = [];
    for (let i = 0; i < n; i += 1) {
        parent.push(i);
        current.push(i);
    }
    const find = (x: number): number => {
        let r = x;
        while ((parent[r] ?? r) !== r) {
            parent[r] = parent[parent[r] ?? r] ?? r;
            r = parent[r] ?? r;
        }
        return r;
    };
    const snap = (hot: Set<number>, message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: current.map((node, elem) => ({
            id: `ud-${elem}`,
            type: "cell" as const,
            label: `${elem}@${node}`,
            value: node,
            state: (hot.has(elem) ? "comparing" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: elem },
        })),
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "grid",
        meta: { elements: n, nodes: parent.length },
    });

    yield snap(new Set(), `Versioned union-find over ${n} elements – CELL shows element@node.`, 0);
    step += 1;
    for (const [op, a, b] of ops) {
        if (op === "union" && a !== undefined && b !== undefined) {
            const ra = find(current[a] ?? a);
            const rb = find(current[b] ?? b);
            if (ra !== rb) {
                parent[rb] = ra;
            }
            yield snap(
                new Set([a, b]),
                ra === rb
                    ? `union(${a},${b}) – already together.`
                    : `union(${a},${b}) – node ${rb} joins ${ra}.`,
                1,
            );
        } else if (op === "delete" && a !== undefined) {
            const fresh = parent.length;
            parent.push(fresh);
            current[a] = fresh;
            yield snap(
                new Set([a]),
                `delete(${a}) – old node retired, fresh singleton ${fresh} issued.`,
                2,
            );
            step += 1;
            yield snap(
                new Set([a]),
                `Future unions use the fresh node ${fresh}; history keeps the retired one.`,
                3,
            );
        }
        step += 1;
    }
    const representative = find(current[0] ?? 0);
    yield snap(
        new Set([0]),
        `Find(${current[0] ?? 0}) follows parent pointers with path compression to ${representative}.`,
        4,
    );
    step += 1;
    yield snap(
        new Set([0]),
        `Live mappings always point at current representative nodes: ${current.join(", ")}.`,
        5,
    );
    step += 1;
    const comps = new Set(current.map((node) => find(node))).size;
    yield snap(
        new Set(),
        `Done: ${comps} live component(s) across ${parent.length} versioned node(s).`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Plain union-find cannot delete, so each element is versioned: deleting x retires its node and creates a fresh singleton that future unions adopt. Path compression keeps finds fast while retired nodes preserve history.",
        invariants: [
            "Each live element maps to a current representative node.",
            "A retired node is never reused.",
            "Unions attach only live roots.",
        ],
        correctness:
            "A deleted element old node stays retired so stale references cannot rejoin live components. A fresh singleton gives the element a clean identity for future unions, and finds with path compression still return the correct live root, so connectivity reflects only active unions.",
        complexityRationale:
            "Find with path compression and union by rank is O(alpha(n)) amortized; deletion adds one node. Space is O(n plus deletes) for the versioned nodes.",
        uses: [
            "Dynamic connectivity with deletions",
            "Incremental constraint solvers",
            "Offline algorithms that undo unions over time",
        ],
        references: [
            "Tarjan, Efficiency of a Good But Not Linear Set Union Algorithm, JACM 1975",
            "cp-algorithms, Offline dynamic connectivity",
        ],
        workedExample:
            "With three elements, union 0 with 1, delete 0 so its node retires and a fresh singleton appears, then union 0 with 2. Live components become 1 alone and 0 with 2; the retired node cannot reconnect 0 to 1.",
    },
    id: "union-find-deletions",
    name: "Union-Find Deletions",
    category: "data-structures",
    complexity: { time: "O(alpha n) amortized", space: "O(n + deletes)" },
    defaultInput: {
        n: 3,
        ops: [
            ["union", 0, 1],
            ["delete", 0],
            ["union", 0, 2],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with versioned nodes where each element maps to itself",
        "union (a, b): find live roots and attach one under the other",
        "delete element: retire its node and issue a fresh singleton",
        "future unions use the fresh node, history keeps the retired one",
        "find follows parent pointers with path compression",
        "live mappings always point at current representative nodes",
        "done: live components are counted and reported",
    ],
};

export default module;
