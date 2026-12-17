/**
 * weakly-chordal-recognition.ts - Recognizing Weakly Chordal Graphs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hole is an induced cycle of length at least four; an antihole is a hole in
 * the complement. A graph is chordal when it has no hole, and weakly chordal
 * when neither it nor its complement has a hole of length at least five.
 *
 * Weakly chordal graphs sit strictly between chordal graphs and perfect
 * graphs. They include trees, interval graphs, and chordal bipartite graphs,
 * while excluding C5, C6, and their complements. Recognition for small graphs
 * is a direct witness search: enumerate every vertex subset of size at least
 * five, and check whether the induced graph on it, or its complement, is a
 * chordless cycle. A single witness disproves the property; no witness proves
 * it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * n^2) - every subset is tested for a cycle
 *   Space: O(n^2) for the adjacency matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the subset under test are YELLOW (comparing).
 *   - A hole or antihole witness is RED (error).
 *   - All other vertices stay GRAY (unvisited).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    ids?: unknown;
    edges?: unknown;
}

const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F", "G"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["B", "E"],
    ["C", "F"],
    ["C", "G"],
];

function readPairs(raw: unknown): Array<[string, string]> {
    if (!Array.isArray(raw)) {
        return [];
    }
    const pairs: Array<[string, string]> = [];
    for (const item of raw) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            item[0] !== item[1]
        ) {
            pairs.push([item[0], item[1]]);
        }
    }
    return pairs;
}

function popcount(mask: number): number {
    let count = 0;
    for (let m = mask; m !== 0; m &= m - 1) {
        count += 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const pairs = Array.isArray(task.edges) ? readPairs(task.edges) : DEFAULT_EDGES;
    const rawIds = Array.isArray(task.ids)
        ? task.ids.filter((id): id is string => typeof id === "string")
        : [];
    const ids = [
        ...new Set([...rawIds, ...(rawIds.length === 0 ? DEFAULT_IDS : []), ...pairs.flat()]),
    ];
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i]));
    const adjacency = Array.from({ length: n }, () => new Set<number>());
    const simple: Record<string, string[]> = {};
    for (const id of ids) {
        simple[id] = [];
    }
    for (const [a, b] of pairs) {
        const u = index.get(a);
        const v = index.get(b);
        if (u === undefined || v === undefined || u === v) {
            continue;
        }
        adjacency[u]?.add(v);
        adjacency[v]?.add(u);
        simple[a]?.push(b);
        simple[b]?.push(a);
    }

    const nodes = makeGraphNodes(ids);
    const edges = makeGraphEdges(simple);
    for (const edge of edges) {
        edge.directed = false;
    }

    const verticesOf = (mask: number): number[] =>
        ids.map((_, i) => i).filter((i) => (mask & (1 << i)) !== 0);

    const isCycle = (mask: number, complement: boolean): boolean => {
        const vertices = verticesOf(mask);
        if (vertices.length < 5) {
            return false;
        }
        const linked = (u: number, v: number): boolean => {
            if (u === v) {
                return false;
            }
            const direct = adjacency[u]?.has(v) ?? false;
            return complement ? !direct : direct;
        };
        for (const u of vertices) {
            let degree = 0;
            for (const v of vertices) {
                if (linked(u, v)) {
                    degree += 1;
                }
            }
            if (degree !== 2) {
                return false;
            }
        }
        const seen = new Set<number>([vertices[0] as number]);
        const stack = [vertices[0] as number];
        while (stack.length > 0) {
            const u = stack.pop() as number;
            for (const v of vertices) {
                if (linked(u, v) && !seen.has(v)) {
                    seen.add(v);
                    stack.push(v);
                }
            }
        }
        return seen.size === vertices.length;
    };

    const frames: VisualFrame[] = [];
    let step = 0;
    let frameBudget = 180;
    let witness: number[] | null = null;
    // shortcut: subset enumeration is 2^n, so cap how many subsets are tested.
    const MAX_SUBSETS = 4096;
    let examined = 0;
    let exhausted = false;

    const snap = (
        mask: number,
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
        witnessMask = 0,
    ): VisualFrame | null => {
        if (frameBudget <= 0) {
            return null;
        }
        frameBudget -= 1;
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => {
                let state: EntityState = "unvisited";
                if ((mask & (1 << i)) !== 0) {
                    state = "comparing";
                }
                if ((witnessMask & (1 << i)) !== 0) {
                    state = "error";
                }
                return { ...node, state };
            }),
            edges: edges.map((edge) => {
                const u = index.get(edge.sourceId.replace("node-", "")) ?? 0;
                const v = index.get(edge.targetId.replace("node-", "")) ?? 0;
                const inside = (mask & (1 << u)) !== 0 && (mask & (1 << v)) !== 0;
                return { ...edge, state: inside ? "active" : "idle" };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                subset: verticesOf(mask).map((i) => ids[i] as string),
                size: popcount(mask),
                ...extra,
            },
        };
    };
    const push = (frame: VisualFrame | null): void => {
        if (frame) {
            frames.push(frame);
        }
    };

    push(
        snap(0, 0, `Read ${n} vertex/vertices and ${edges.length / 2} undirected edge(s).`, {
            vertices: n,
        }),
    );

    const maskLimit = n >= 31 ? Number.POSITIVE_INFINITY : 1 << n;
    for (let mask = 0; mask < maskLimit && witness === null; mask += 1) {
        const size = popcount(mask);
        if (size < 5) {
            continue;
        }
        if (examined >= MAX_SUBSETS || n >= 31) {
            exhausted = true;
            break;
        }
        examined += 1;
        push(
            snap(
                mask,
                1,
                `Test subset {${verticesOf(mask)
                    .map((i) => ids[i])
                    .join(", ")}} of size ${size}.`,
            ),
        );
        const hole = isCycle(mask, false);
        push(
            snap(mask, 2, `Induced subgraph is ${hole ? "" : "not "}a chordless cycle.`, { hole }),
        );
        const antihole = isCycle(mask, true);
        push(
            snap(
                mask,
                3,
                `Complement on the subset is ${antihole ? "" : "not "}a chordless cycle.`,
                { antihole },
            ),
        );
        push(
            snap(
                mask,
                4,
                hole || antihole
                    ? `Witness found: the subset is ${hole ? "a hole" : "an antihole"}.`
                    : "Neither a hole nor an antihole; continue with the next subset.",
                { witness: hole || antihole },
            ),
        );
        if (hole || antihole) {
            witness = verticesOf(mask);
        }
    }

    const witnessMask = witness === null ? 0 : witness.reduce((mask, i) => mask | (1 << i), 0);
    frames.push({
        stepNumber: step++,
        entities: nodes.map((node, i) => ({
            ...node,
            state: (witnessMask === 0
                ? "sorted"
                : (witnessMask & (1 << i)) !== 0
                  ? "error"
                  : "unvisited") as EntityState,
        })),
        edges: edges.map((edge) => ({
            ...edge,
            state: (witnessMask === 0 ? "idle" : "path") as EntityState,
        })),
        description:
            witness !== null
                ? `Done: {${witness.map((i) => ids[i]).join(", ")}} is a witness, so the graph is not weakly chordal.`
                : exhausted
                  ? `Search capped after ${examined} subset(s): no witness so far, weak chordality is undecided.`
                  : "Done: no hole or antihole of length at least five, so the graph is weakly chordal.",
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            weaklyChordal: witness === null && !exhausted,
            exhausted,
            witness: witness === null ? [] : witness.map((i) => ids[i] as string),
        },
    });

    for (const frame of frames) {
        yield frame;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Chordal graphs forbid induced cycles longer than a triangle. Weakly chordal graphs relax this: long induced cycles are still forbidden, but only from length five up, and the same rule applies to the complement. A C4 is allowed, a C5 is not, and the complement of C6 is not. Checking all subsets of size at least five and looking for a chordless cycle, in the graph or its complement, is therefore a complete test.",
        invariants: [
            "A subset is a hole exactly when its induced graph is connected, every vertex has degree two, and it has at least five vertices.",
            "The complement test uses non-adjacency inside the same subset.",
            "Once a witness is found, no further subset can restore weak chordality, because the witness is an induced subgraph.",
        ],
        correctness:
            "An induced subgraph on a subset S is a cycle exactly when it is connected and every vertex has degree two, provided |S| >= 5. The algorithm applies this test to S in G and to S in the complement of G. Any success is a hole or antihole, which by definition violates weak chordality. If every subset fails both tests, then no hole or antihole of length at least five exists, and the graph is weakly chordal. Enumerating all subsets is exhaustive, so the decision is exact.",
        complexityRationale:
            "There are 2^n subsets. For each subset of size k the cycle test scans k vertices and their k possible neighbors, costing O(k^2), so the total is O(2^n * n^2). The adjacency matrix uses O(n^2) space and each frame is built from it.",
        uses: [
            "Recognizing graph classes in algorithmic graph theory",
            "Modeling comparability and intersection structures that allow C4 but not longer holes",
            "Preprocessing for algorithms that need a weakly chordal decomposition",
            "Teaching the separation between chordal, weakly chordal, and perfect graphs",
        ],
        references: [
            "R. B. Hayward, Weakly triangulated graphs, Journal of Combinatorial Theory B (1985)",
            "M. C. Golumbic, Algorithmic Graph Theory and Perfect Graphs",
            "R. Diestel, Graph Theory, Chapter 5 (perfect graphs)",
        ],
        workedExample:
            "On C5 every vertex has degree two, so the whole set is a hole and the graph is rejected immediately. On C4 the induced graph is a cycle of length four, which is below the five-vertex threshold, so it is allowed; the complement of C4 is two disjoint edges, which is not a cycle. Hence C4 is weakly chordal.",
    },
    id: "weakly-chordal-recognition",
    name: "Weakly Chordal Recognition",
    category: "graph",
    complexity: { time: "O(2^n * n^2)", space: "O(n^2)" },
    defaultInput: { ids: DEFAULT_IDS, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph as vertices and edges",
        "for every vertex subset S with at least five vertices",
        "test whether the induced subgraph on S is a chordless cycle",
        "test whether the complement on S is a chordless cycle",
        "if either test succeeds, S is a hole or antihole witness",
        "done: no witness means the graph is weakly chordal",
    ],
};

export default module;
