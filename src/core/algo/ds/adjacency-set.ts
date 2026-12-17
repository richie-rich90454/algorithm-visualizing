/**
 * adjacency-set.ts – Adjacency Set
 *
 * Adjacency lists upgraded to hash sets: neighbor iteration stays linear
 * but edge-existence tests drop to expected O(1).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const nonEmpty = (list: VisualEntity[]): VisualEntity[] =>
    list.length > 0
        ? list
        : [
              {
                  id: "empty-note",
                  type: "cell" as const,
                  label: "(empty)",
                  value: 0,
                  state: "idle" as EntityState,
                  x: 0,
                  y: 0,
                  width: 0,
                  height: 0,
                  metadata: { row: 0, col: 0 },
              },
          ];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { edges?: Array<[string, string]>; queries?: Array<[string, string]> } | null) ??
        {};
    const edges = task.edges ?? [
        ["A", "B"],
        ["B", "C"],
        ["A", "C"],
    ];
    const queries = task.queries ?? [
        ["A", "B"],
        ["A", "D"],
        ["B", "C"],
    ];
    let step = 0;
    let hits = 0;

    const adj = new Map<string, Set<string>>();
    const snap = (hot: Set<string>, message: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        let row = 0;
        for (const [v, set] of adj) {
            let col = 0;
            for (const w of set) {
                entities.push({
                    id: `as-${v}-${w}`,
                    type: "cell" as const,
                    label: `${v}>${w}`,
                    value: w,
                    state: (hot.has(`${v}>${w}`) ? "comparing" : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
                col += 1;
            }
            row += 1;
        }
        return {
            stepNumber: step,
            entities: nonEmpty(entities),
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { vertices: adj.size, edgeTests: hits },
        };
    };

    yield snap(new Set(), "Empty adjacency sets.", 0);
    step += 1;
    for (const [a, b] of edges) {
        if (!adj.has(a)) {
            adj.set(a, new Set());
        }
        if (!adj.has(b)) {
            adj.set(b, new Set());
        }
        adj.get(a)?.add(b);
        adj.get(b)?.add(a);
        yield snap(
            new Set([`${a}>${b}`, `${b}>${a}`]),
            `Linked ${a}–${b} in both endpoint sets.`,
            1,
        );
        step += 1;
    }
    let busiest = "";
    let busiestDegree = -1;
    for (const [v, set] of adj) {
        if (set.size > busiestDegree) {
            busiest = v;
            busiestDegree = set.size;
        }
    }
    yield snap(
        new Set(adj.get(busiest) ?? []),
        `Highest degree: ${busiest} with ${busiestDegree} neighbors.`,
        2,
    );
    step += 1;
    for (const [a, b] of queries) {
        const exists = adj.get(a)?.has(b) ?? false;
        if (exists) {
            hits += 1;
        }
        yield snap(
            new Set(exists ? [`${a}>${b}`] : []),
            exists ? `Edge ${a}–${b} exists (hash hit).` : `Edge ${a}–${b} absent (hash miss).`,
            3,
        );
        step += 1;
    }
    yield snap(new Set(), `${hits} of ${queries.length} edge tests hit.`, 4);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An adjacency set replaces each vertex's neighbor list with a hash set. Neighbor iteration still walks only the entries that exist, but testing whether a specific edge exists drops from linear in the degree to expected constant time. Duplicate edges collapse automatically because a set stores each neighbor once.",
        invariants: [
            "Each vertex owns a hash set of its neighbors.",
            "No neighbor appears twice in a vertex's set.",
            "Undirected edges appear in both endpoints' sets.",
        ],
        correctness:
            "Insertion adds the neighbor to the source vertex's set, so set membership is exactly edge existence. Hashing resolves collisions internally without changing which elements are stored, so membership returns true for stored neighbors and false otherwise. Deduplication follows because a set admits each value at most once.",
        complexityRationale:
            "With a well-distributed hash, insertion, deletion, and membership take expected O(1) per edge, and iterating neighbors takes O(degree). Memory is O(V + E) because each edge contributes one stored neighbor per endpoint.",
        uses: [
            "Fast edge-membership tests in dynamic graphs",
            "Deduplicating edges while building graphs from streams",
            "Representing sparse boolean matrices",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapters 11 and 22",
            "Robert Sedgewick and Kevin Wayne, Algorithms, Sections 3.4 and 4.1",
        ],
        workedExample:
            "For an undirected graph with edge A-B, the sets are A: {B} and B: {A}. Adding A-B again leaves both sets unchanged. Querying whether A connects to B checks membership in A's set and succeeds in expected constant time, while querying A to C fails.",
    },
    id: "adjacency-set",
    name: "Adjacency Set",
    category: "data-structures",
    complexity: { time: "O(1) edge test", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["A", "C"],
        ],
        queries: [
            ["A", "B"],
            ["A", "D"],
            ["B", "C"],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize empty adjacency sets with one hash set per vertex",
        "insert edge (u, v) by adding v to set of u and u to set of v",
        "compare set sizes to find highest degree vertex",
        "answer edge query by set membership test in O(1)",
        "done: adjacency sets store graph and membership answer",
    ],
};

export default module;
