/**
 * mirsky-antichain-cover.ts - Mirsky's Theorem: Covering a Poset by Antichains
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A chain is a set of pairwise comparable elements; an antichain is a set of
 * pairwise incomparable ones. Mirsky's theorem says the minimum number of
 * antichains needed to cover a finite poset equals the size of its longest
 * chain.
 *
 * The proof is the algorithm. Give every element its height: the length of the
 * longest chain ending at it. Elements of equal height are incomparable, so
 * the heights partition the poset into antichains, and the longest chain
 * supplies one element of every height, which proves that no cover could use
 * fewer.
 *
 * The input is a directed acyclic graph of the order, edge u -> v meaning
 * u < v. Heights are computed in one pass over a topological order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m) - topological sort plus one relaxation per edge
 *   Space: O(n + m) for the order, height table, and adjacency list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element being processed is YELLOW (comparing).
 *   - Finished elements are GREEN (sorted); unprocessed ones are GRAY.
 *   - Edges to the successors currently relaxed are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The number of antichains equals the longest chain, by definition here.
 *   - A chain has one element per antichain in any antichain cover.
 *   - The dual statement, Dilworth's theorem, covers chains instead.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        "1": ["2", "3"],
        "2": ["4", "6"],
        "3": ["6"],
        "4": ["12"],
        "6": ["12"],
        "12": [],
    };

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const successors = new Map<string, string[]>(
        vertices.map((vertex) => [vertex, [...new Set(adjacency[vertex] ?? [])]]),
    );
    const indegree = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
    for (const list of successors.values()) {
        for (const next of list) {
            indegree.set(next, (indegree.get(next) ?? 0) + 1);
        }
    }

    // Kahn's topological order, ties broken by the input order.
    const queue = vertices.filter((vertex) => (indegree.get(vertex) ?? 0) === 0);
    const order: string[] = [];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        order.push(current);
        for (const next of successors.get(current) ?? []) {
            const remaining = (indegree.get(next) ?? 0) - 1;
            indegree.set(next, remaining);
            if (remaining === 0) {
                queue.push(next);
            }
        }
    }
    for (const vertex of vertices) {
        if (!order.includes(vertex)) {
            order.push(vertex);
        }
    }

    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(
        Object.fromEntries([...successors].map(([vertex, list]) => [vertex, list])),
    );

    const level = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
    const processed = new Set<string>();
    let step = 0;

    const snap = (
        description: string,
        line: number,
        current: string | null,
        activeEdge: string | null,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = node.id.slice("node-".length);
            if (current !== null && id === current) {
                node.state = "comparing";
            } else if (processed.has(id)) {
                node.state = "sorted";
            } else {
                node.state = "unvisited";
            }
            node.metadata = { ...node.metadata, level: level.get(id) ?? 0 };
        }
        const height = Math.max(0, ...[...level.values()].map((value) => value + 1));
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({
                ...edge,
                state:
                    activeEdge !== null &&
                    edge.sourceId === `node-${activeEdge.split("|")[0]}` &&
                    edge.targetId === `node-${activeEdge.split("|")[1]}`
                        ? "active"
                        : "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { height, antichains: height, ...meta },
        };
    };

    yield snap(`Topological order of the poset: ${order.join(" < ")}.`, 0, null, null, {
        elements: vertices.length,
    });
    yield snap("Every element starts at level 0.", 1, null, null);

    for (const vertex of order) {
        yield snap(`Process ${vertex}.`, 2, vertex, null, { vertex });
        for (const next of successors.get(vertex) ?? []) {
            const candidate = (level.get(vertex) ?? 0) + 1;
            const changed = candidate > (level.get(next) ?? 0);
            if (changed) {
                level.set(next, candidate);
            }
            yield snap(
                changed
                    ? `Relax ${vertex} -> ${next}: level[${next}] becomes ${candidate}.`
                    : `Relax ${vertex} -> ${next}: level[${next}] stays ${level.get(next)}.`,
                3,
                vertex,
                `${vertex}|${next}`,
                { vertex, successor: next, level: level.get(next) ?? 0 },
            );
        }
        yield snap(`${vertex} belongs to antichain ${level.get(vertex) ?? 0}.`, 4, vertex, null, {
            vertex,
            antichain: level.get(vertex) ?? 0,
        });
        processed.add(vertex);
    }

    const height = Math.max(0, ...[...level.values()].map((value) => value + 1));
    const groups: string[][] = Array.from({ length: height }, () => []);
    for (const vertex of vertices) {
        groups[level.get(vertex) ?? 0]?.push(vertex);
    }
    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(
        `Done: ${height} antichain(s) ${groups.map((group) => `{${group.join(",")}}`).join(" ")} cover the poset.`,
        5,
        null,
        null,
        { groups: groups.map((group) => group.join(",")), final: height },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Lay the poset out by height: the height of an element is one more than the tallest chain below it. Elements at the same height cannot be comparable, because a comparable pair would force different heights. The heights therefore paint the poset into antichains, and a longest chain visits every height once.",
        invariants: [
            "After processing v, level[w] is at least level[v] + 1 for every edge v -> w already relaxed.",
            "The level of an element equals the longest chain ending at it.",
            "Elements at the same level are pairwise incomparable.",
        ],
        correctness:
            "In a topological order every predecessor of v is processed before v, so by the time v is processed its level is final, equal to the longest chain ending at v. If two elements x, y shared a level and x < y, the chain ending at y through x would give level[y] >= level[x] + 1, a contradiction, so each level is an antichain. A longest chain has one element at each level from 0 to the maximum, so the number of antichains is at most and at least the longest chain; the cover is optimal.",
        complexityRationale:
            "Kahn's algorithm touches each vertex and edge once, and the height relaxation touches each edge once more, so the total is linear. The indegree table, level table, and adjacency lists are all O(n + m).",
        uses: [
            "Layered drawing of Hasse diagrams",
            "Scheduling tasks by dependency depth",
            "Proving the dual of Dilworth's theorem",
            "Teaching antichain and chain decompositions in order theory",
        ],
        references: [
            "L. Mirsky, A dual of Dilworth's decomposition theorem, American Mathematical Monthly 78 (1971)",
            "B. A. Davey and H. A. Priestley, Introduction to Lattices and Order, 2nd ed., Cambridge University Press, 2002",
            "R. P. Stanley, Enumerative Combinatorics, Vol. 1, 2nd ed., Cambridge University Press, 2011",
        ],
        workedExample:
            "On the divisibility poset of 12 with elements 1, 2, 3, 4, 6, 12: 1 has level 0, 2 and 3 have level 1, 4 and 6 have level 2, and 12 has level 3. The antichains are {1}, {2,3}, {4,6}, {12}, four of them, matching the chain 1 < 2 < 4 < 12.",
    },
    id: "mirsky-antichain-cover",
    name: "Mirsky Antichain Cover",
    category: "graph",
    complexity: { time: "O(n + m)", space: "O(n + m)" },
    defaultInput: {
        graph: {
            "1": ["2", "3"],
            "2": ["4", "6"],
            "3": ["6"],
            "4": ["12"],
            "6": ["12"],
            "12": [],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute a topological order of the poset",
        "level[v] <- 0 for every element",
        "for v in topological order:",
        "  for each successor w of v: level[w] <- max(level[w], level[v] + 1)",
        "put v in antichain number level[v]",
        "return the antichains; their number equals the longest chain",
    ],
};

export default module;
