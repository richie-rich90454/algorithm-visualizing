/**
 * at-free-recognition.ts - Asteroidal Triple Detection (AT-free Recognition)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An asteroidal triple is three pairwise non-adjacent vertices such that any
 * two of them can be joined by a path avoiding the neighborhood of the third.
 * A graph is AT-free when it has no such triple. AT-free graphs generalize
 * interval, permutation, and cocomparability graphs and admit many efficient
 * algorithms.
 *
 * The recognition here enumerates triples and runs one breadth-first search
 * per pair inside G minus the closed neighborhood of the third vertex. It
 * stops at the first asteroidal triple it proves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3 * (V + E)) - one BFS per pair per triple
 *   Space: O(V + E) for the graph and the search queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three triple vertices are PURPLE (pivot).
 *   - The closed neighborhood of the excluded vertex is dimmed (visited).
 *   - A connecting path is BLUE (path); a failed pair turns RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;

function undirectedEdges(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of Object.keys(adjacency).sort()) {
        for (const b of [...(adjacency[a] ?? [])].sort()) {
            if (a === b) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(a < b ? [a, b] : [b, a]);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adj } | null) ?? {};
    const adjacency: Adj = task.graph ?? {
        A: ["B", "F"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "F"],
        F: ["E", "A"],
    };
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(vertices);
    const pairs = undirectedEdges(adjacency);
    const visualEdges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const neighbor = new Map(vertices.map((v) => [v, new Set<string>()]));
    for (const [a, b] of pairs) {
        neighbor.get(a)?.add(b);
        neighbor.get(b)?.add(a);
    }

    let step = 0;
    let triplesChecked = 0;
    let pairsTested = 0;
    let found = false;
    let atTriple = "";
    let highlight = new Map<string, EntityState>();

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            node.state = highlight.get(String(node.value)) ?? "idle";
        }
        for (const edge of visualEdges) {
            const a = edge.sourceId.slice("node-".length);
            const b = edge.targetId.slice("node-".length);
            edge.state =
                highlight.get(a) === "path" && highlight.get(b) === "path" ? "path" : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                triplesChecked,
                pairsTested,
                atFree: !found,
                asteroidalTriple: atTriple,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Enumerate triples of pairwise non-adjacent vertices in a graph with ${vertices.length} vertices.`,
        0,
    );

    const bfsPath = (source: string, target: string, blocked: Set<string>): string[] | null => {
        if (blocked.has(source) || blocked.has(target)) return null;
        const previous = new Map<string, string | null>([[source, null]]);
        const queue = [source];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            if (current === target) {
                const path: string[] = [];
                let cursor: string | null = target;
                while (cursor !== null) {
                    path.push(cursor);
                    cursor = previous.get(cursor) ?? null;
                }
                return path.reverse();
            }
            for (const next of [...(neighbor.get(current) ?? [])].sort()) {
                if (blocked.has(next) || previous.has(next)) continue;
                previous.set(next, current);
                queue.push(next);
            }
        }
        return null;
    };

    outer: for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            for (let k = j + 1; k < vertices.length; k += 1) {
                const x = vertices[i] as string;
                const y = vertices[j] as string;
                const z = vertices[k] as string;
                if (neighbor.get(x)?.has(y) || neighbor.get(y)?.has(z) || neighbor.get(x)?.has(z))
                    continue;
                triplesChecked += 1;
                highlight = new Map([
                    [x, "pivot"],
                    [y, "pivot"],
                    [z, "pivot"],
                ]);
                yield snap(`Consider the pairwise non-adjacent triple {${x}, ${y}, ${z}}.`, 0);

                let allConnected = true;
                const tests: Array<{ line: number; a: string; b: string; c: string }> = [
                    { line: 1, a: x, b: y, c: z },
                    { line: 2, a: y, b: z, c: x },
                    { line: 3, a: z, b: x, c: y },
                ];
                for (const test of tests) {
                    pairsTested += 1;
                    const blocked = new Set([test.c, ...(neighbor.get(test.c) ?? [])]);
                    const path = bfsPath(test.a, test.b, blocked);
                    highlight = new Map([
                        [test.a, "active"],
                        [test.b, "active"],
                    ]);
                    for (const v of blocked) highlight.set(v, "visited");
                    for (const v of path ?? []) highlight.set(v, "path");
                    if (!path) {
                        highlight.set(test.a, "error");
                        highlight.set(test.b, "error");
                        allConnected = false;
                    }
                    yield snap(
                        path
                            ? `${test.a} reaches ${test.b} avoiding N[${test.c}] via ${path.join("-")}.`
                            : `${test.a} cannot reach ${test.b} without touching N[${test.c}].`,
                        test.line,
                    );
                    if (!path) break;
                }

                if (allConnected) {
                    found = true;
                    atTriple = `${x},${y},${z}`;
                    yield snap(
                        `All three pairs stay connected: {${x}, ${y}, ${z}} is asteroidal.`,
                        4,
                    );
                    yield snap(`Stop at the first asteroidal triple.`, 5);
                    break outer;
                }
                yield snap(
                    `The triple {${x}, ${y}, ${z}} is not asteroidal because one pair was cut off.`,
                    4,
                );
            }
        }
    }

    highlight = new Map();
    yield snap(
        found
            ? `Done: the graph is not AT-free - {${atTriple}} is an asteroidal triple.`
            : `Done: the graph is AT-free - no triple survived all three pair tests.`,
        6,
        { atFree: !found },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Three vertices form an asteroidal triple when each pair can still communicate after the third vertex and all its neighbors are removed. Such a triple is an obstruction to many interval-like representations, so detecting one decides whether the graph is AT-free.",
        invariants: [
            "The three triple vertices are pairwise non-adjacent.",
            "A pair test only uses paths that avoid the closed neighborhood of the third vertex.",
            "Once a pair is disconnected the triple is discarded.",
        ],
        correctness:
            "The enumeration covers every triple of distinct vertices and skips exactly those with an internal edge. For each surviving triple the three BFS runs decide connectivity in G minus N[third], which is the definition of an asteroidal triple. A triple is accepted only when all three pairs are connected, and the graph is declared AT-free only when no triple is accepted, so both answers are exact.",
        complexityRationale:
            "There are O(V^3) triples and each performs at most three breadth-first searches at O(V + E) each, giving O(V^3 * (V + E)) time. The graph, queue, and parent map use O(V + E) space.",
        uses: [
            "Recognition of interval, permutation, and cocomparability graphs",
            "Efficient algorithms on AT-free graphs, such as domination and coloring",
            "Detecting obstructions in geometric intersection models",
        ],
        references: [
            "Corneil, Olariu, and Stewart, Asteroidal Triple-Free Graphs, 1997",
            "Lekkerkerker and Boland, Representation of a Finite Graph by a Set of Intervals on the Real Line, 1962",
        ],
        workedExample:
            "In a six-cycle the vertices 1, 3, 5 are pairwise non-adjacent. Removing the closed neighborhood of 5 leaves a path from 1 to 3, and the other two pairs behave the same way, so {1,3,5} is asteroidal and the cycle is not AT-free. In a claw, removing the center cuts every pair of leaves apart, so no triple survives.",
    },
    id: "at-free-recognition",
    name: "AT-free Recognition",
    category: "graph",
    complexity: { time: "O(V^3 * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "F"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F"],
            F: ["E", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "list triples of pairwise non-adjacent vertices",
        "for the triple {x,y,z}, test the pair x,y in G minus N[z]",
        "test y,z in G minus N[x]",
        "test z,x in G minus N[y]",
        "if all three pairs stay connected, the triple is asteroidal",
        "stop at the first asteroidal triple found",
        "done: the graph is AT-free exactly when no triple survives",
    ],
};

export default module;
