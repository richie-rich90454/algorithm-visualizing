/**
 * gromov-hyperbolicity.ts – Gromov's Four-Point Delta
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A metric space is delta-hyperbolic when every four points look like a tree
 * up to an error delta. For points a, b, c, d, sort the three sums of opposite
 * pair distances; delta is half the gap between the largest and the second
 * largest. The hyperbolicity of a graph is the maximum delta over all
 * quadruples, using shortest-path distances.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * (V + E) + V^4)
 *   Space: O(V^2) for the distance table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The quadruple under examination is highlighted.
 *   - The pair realizing the current maximum is kept in meta.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface GraphTask {
    adjacency?: Record<string, string[]>;
}

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "H"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "G"],
    G: ["F", "H"],
    H: ["G", "A"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GraphTask | null) ?? {};
    const raw = task.adjacency ?? DEFAULT_ADJACENCY;
    const vertices = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const adjacency = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const [a, list] of Object.entries(raw)) {
        for (const b of list) {
            if (!adjacency.has(a) || !adjacency.has(b) || a === b) continue;
            if (!adjacency.get(a)?.includes(b)) adjacency.get(a)?.push(b);
            if (!adjacency.get(b)?.includes(a)) adjacency.get(b)?.push(a);
        }
    }
    for (const v of vertices) adjacency.get(v)?.sort();

    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edges = makeGraphEdges(
        Object.fromEntries(vertices.map((v) => [v, adjacency.get(v) ?? []])),
    );
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: string[],
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const activeSet = new Set(active);
        for (const node of nodes) {
            node.state = activeSet.has(String(node.value))
                ? "comparing"
                : node.state === "unvisited"
                  ? "unvisited"
                  : "visited";
        }
        for (const edge of edges) {
            edge.state =
                activeSet.has(edge.sourceId.replace("node-", "")) &&
                activeSet.has(edge.targetId.replace("node-", ""))
                    ? "highlight"
                    : "idle";
        }
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield snap(
        "Gromov hyperbolicity: how far the metric is from a tree, measured on quadruples.",
        0,
        [],
        { vertices: vertices.length },
    );
    step += 1;

    // All-pairs shortest paths by BFS from every vertex.
    const distance = new Map<string, Map<string, number>>();
    for (const source of vertices) {
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adjacency.get(u) ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) as number) + 1);
                    queue.push(v);
                }
            }
        }
        distance.set(source, dist);
    }
    for (const node of nodes) node.state = "visited";
    yield snap(`Shortest-path distances computed from all ${vertices.length} sources.`, 0, [], {
        sources: vertices.length,
    });
    step += 1;

    const d = (a: string, b: string): number => distance.get(a)?.get(b) ?? Infinity;

    let best = 0;
    let bestQuadruple: string[] = [];
    let first = true;
    let improvements = 0;

    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            for (let k = j + 1; k < vertices.length; k += 1) {
                for (let l = k + 1; l < vertices.length; l += 1) {
                    const a = vertices[i] as string;
                    const b = vertices[j] as string;
                    const c = vertices[k] as string;
                    const e = vertices[l] as string;
                    const pairSums = [d(a, b) + d(c, e), d(a, c) + d(b, e), d(a, e) + d(b, c)];
                    if (pairSums.some((value) => !Number.isFinite(value))) continue;

                    if (first) {
                        yield snap(`First quadruple: (${a}, ${b}, ${c}, ${e}).`, 1, [a, b, c, e]);
                        step += 1;
                    }
                    const sorted = [...pairSums].sort((x, y) => y - x);
                    const largest = sorted[0] as number;
                    const second = sorted[1] as number;
                    const delta = (largest - second) / 2;

                    if (first) {
                        yield snap(
                            `Opposite-pair sums: ${pairSums.join(", ")} (largest ${largest}, second ${second}).`,
                            2,
                            [a, b, c, e],
                            { largest, second },
                        );
                        step += 1;
                        yield snap(
                            `delta for this quadruple = (${largest} - ${second}) / 2 = ${delta}.`,
                            3,
                            [a, b, c, e],
                            { delta },
                        );
                        step += 1;
                    }

                    if (delta > best + 1e-12 || first) {
                        if (delta > best) {
                            best = delta;
                            bestQuadruple = [a, b, c, e];
                        }
                        if (improvements < 10) {
                            yield snap(
                                `New maximum delta = ${best}${bestQuadruple.length > 0 ? ` at (${bestQuadruple.join(", ")})` : ""}.`,
                                4,
                                [a, b, c, e],
                                { delta: best, quadruple: bestQuadruple },
                            );
                            step += 1;
                            improvements += 1;
                        }
                    }
                    first = false;
                }
            }
        }
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Hyperbolicity delta = ${best}${bestQuadruple.length > 0 ? `, realized by (${bestQuadruple.join(", ")})` : ""}.`,
        5,
        [],
        { delta: best, quadruple: bestQuadruple, vertexCount: vertices.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Tree metrics are perfectly hyperbolic: for any four points the two largest opposite-pair sums are equal. In a graph with cycles they can differ, and the worst gap over all quadruples measures how far the graph is from a tree.",
        invariants: [
            "Every quadruple contributes a non-negative delta.",
            "The running maximum never decreases.",
            "A tree always produces delta zero.",
        ],
        correctness:
            "The four-point condition states that a metric is tree-like exactly when, for every quadruple, the two largest of the three opposite-pair sums coincide. Taking half the difference between the two largest sums therefore measures the violation on that quadruple, and maximizing over all quadruples gives Gromov's delta by definition.",
        complexityRationale:
            "Breadth-first search from each vertex fills an O(V^2) distance table in O(V(V+E)) time. There are O(V^4) quadruples, each inspected in constant time, so the total is O(V^4) time and O(V^2) space.",
        uses: [
            "Measuring how tree-like a network or metric space is",
            "Bounding distortion when routing on a graph as if it were a tree",
            "Analyzing hyperbolic embeddings in machine learning",
        ],
        references: [
            "Gromov, Hyperbolic Groups, in Essays in Group Theory, 1987",
            "Bridson and Haefliger, Metric Spaces of Non-Positive Curvature",
        ],
        workedExample:
            "On C4 every quadruple has opposite sums 2, 4, 2, so delta = (4 - 2)/2 = 1. On a tree all three sums always have the same two largest values, so delta = 0.",
    },

    id: "gromov-hyperbolicity",
    name: "Gromov Hyperbolicity",
    category: "graph",
    complexity: { time: "O(V^4)", space: "O(V^2)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "compute all-pairs shortest-path distances",
        "for every 4 distinct vertices a, b, c, d",
        "form the three sums of opposite-pair distances",
        "let delta be half the gap between the two largest sums",
        "keep the maximum delta seen",
        "return maximum delta as hyperbolicity",
    ],
};

export default module;
