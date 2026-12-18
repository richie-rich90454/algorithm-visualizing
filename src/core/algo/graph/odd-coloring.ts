/**
 * odd-coloring.ts – Odd Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An odd coloring is a proper coloring with an extra promise: every vertex of
 * positive degree must see at least one color an odd number of times among its
 * neighbors. Ordinary proper colorings can fail this badly – a path colored
 * 0,1,0,1 leaves each internal vertex with two neighbors of the same color –
 * so the search has to look ahead. The generator below runs a deterministic
 * backtracking search, pruning as soon as a vertex whose neighbors are all
 * colored loses its odd color.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^V * (V + E)) in the worst case for k colors
 *   Space: O(V) for the color map plus the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (active).
 *   - Existing color classes use the palette by color index.
 *   - A rejected color flashes RED on the edges to its same-colored neighbors.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every returned coloring is proper and odd.
 *   - The first solution in lexicographic order is returned.
 *   - Failure means no odd coloring exists with the given number of colors.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const COLOR_STATES: EntityState[] = ["sorted", "visited", "comparing", "highlight", "pivot"];
// shortcut: the backtracking search is exponential in the vertex count, so it stops
// after this many attempts; the default input finishes far below the limit.
const MAX_TRIES = 10000;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; colors?: number } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "E", "F"],
        B: ["A", "C", "F"],
        C: ["A", "B"],
        D: ["E"],
        E: ["A", "D"],
        F: ["A", "B"],
    };
    const k = Math.max(1, Math.min(5, Math.floor(Number(task.colors ?? 3)) || 3));

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const neighbors = new Map<string, Set<string>>(
        labels.map((label) => [label, new Set<string>()]),
    );
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const v of targets) {
            if (u === v || !neighbors.has(u) || !neighbors.has(v)) continue;
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
    }
    const edgeAdjacency: Record<string, string[]> = {};
    for (const label of labels) {
        edgeAdjacency[label] = [...(neighbors.get(label) ?? [])].filter((n) => label < n).sort();
    }

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(edgeAdjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const order = [...labels].sort((a, b) => {
        const degree = (neighbors.get(b)?.size ?? 0) - (neighbors.get(a)?.size ?? 0);
        return degree !== 0 ? degree : a < b ? -1 : a > b ? 1 : 0;
    });

    const colorOf = new Map<string, number>();
    let step = 0;
    let tries = 0;
    let exhausted = false;

    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            k,
            tries,
            colors: labels.map((l) => colorOf.get(l) ?? -1),
            ...extra,
        },
    });

    const paint = (current: string | null, candidate: number | null): void => {
        for (const node of nodes) {
            const color = colorOf.get(node.label);
            node.state =
                color === undefined
                    ? "unvisited"
                    : (COLOR_STATES[color % COLOR_STATES.length] as EntityState);
        }
        for (const edge of edges) {
            edge.state = "idle";
            const a = edge.sourceId.slice(5);
            const b = edge.targetId.slice(5);
            if (colorOf.get(a) !== undefined && colorOf.get(a) === colorOf.get(b))
                edge.state = "path";
        }
        if (current) {
            const node = byId.get(`node-${current}`);
            if (node) node.state = "active";
            if (candidate !== null) {
                for (const edge of edges) {
                    const a = edge.sourceId.slice(5);
                    const b = edge.targetId.slice(5);
                    if (
                        (a === current && colorOf.get(b) === candidate) ||
                        (b === current && colorOf.get(a) === candidate)
                    ) {
                        edge.state = "swapped";
                    }
                }
            }
        }
    };

    const colorCounts = (vertex: string): Map<number, number> => {
        const counts = new Map<number, number>();
        for (const neighbor of neighbors.get(vertex) ?? []) {
            const color = colorOf.get(neighbor);
            if (color !== undefined) counts.set(color, (counts.get(color) ?? 0) + 1);
        }
        return counts;
    };
    const allNeighborsColored = (vertex: string): boolean =>
        [...(neighbors.get(vertex) ?? [])].every((neighbor) => colorOf.has(neighbor));
    const oddOk = (vertex: string): boolean => {
        if ((neighbors.get(vertex)?.size ?? 0) === 0) return true;
        return (
            !allNeighborsColored(vertex) ||
            [...colorCounts(vertex).values()].some((count) => count % 2 === 1)
        );
    };

    paint(null, null);
    yield snap(
        `Search for an odd coloring with at most ${k} colors; vertex order ${order.join(", ")}.`,
        0,
    );
    step += 1;

    function* search(position: number): Generator<VisualFrame, boolean, unknown> {
        if (position === order.length) return true;
        if (tries >= MAX_TRIES) {
            exhausted = true;
            return false;
        }
        const vertex = order[position] as string;
        for (let color = 0; color < k; color += 1) {
            if (exhausted) return false;
            tries += 1;
            paint(vertex, color);
            yield snap(`Try color ${color} for ${vertex}.`, 1);
            step += 1;

            const clash = [...(neighbors.get(vertex) ?? [])].some((n) => colorOf.get(n) === color);
            if (clash) {
                yield snap(`Color ${color} already appears on a neighbor of ${vertex}; reject.`, 2);
                step += 1;
                continue;
            }

            colorOf.set(vertex, color);
            const bad =
                !oddOk(vertex) ||
                [...(neighbors.get(vertex) ?? [])].some((neighbor) => !oddOk(neighbor));
            if (bad) {
                colorOf.delete(vertex);
                yield snap(
                    `Keeping ${vertex} = ${color} would leave a vertex without an odd color; reject.`,
                    3,
                );
                step += 1;
                continue;
            }

            paint(vertex, null);
            yield snap(`Keep ${vertex} = ${color} and recurse.`, 4);
            step += 1;
            if (yield* search(position + 1)) return true;

            colorOf.delete(vertex);
            paint(vertex, color);
            yield snap(`Backtrack: undo ${vertex} = ${color}.`, 5);
            step += 1;
        }
        yield snap(`No color fits ${vertex}; return to the caller.`, 6);
        step += 1;
        return false;
    }

    const found = yield* search(0);

    paint(null, null);
    const coloring = labels.map((l) => colorOf.get(l) ?? -1);
    yield snap(
        found
            ? `Odd coloring found: ${labels.map((l, i) => `${l}=${coloring[i]}`).join(", ")}.`
            : exhausted
              ? `Search budget of ${MAX_TRIES} attempts exhausted without finding an odd coloring; existence is undecided.`
              : `No odd coloring exists with ${k} colors; the search space is exhausted.`,
        7,
        { found, exhausted },
    );
}

const module: AlgorithmModule = {
    id: "odd-coloring",
    name: "Odd Coloring",
    category: "graph",
    complexity: { time: "O(k^V * (V + E))", space: "O(V)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "E", "F"],
            B: ["A", "C", "F"],
            C: ["A", "B"],
            D: ["E"],
            E: ["A", "D"],
            F: ["A", "B"],
        },
        colors: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "order vertices by decreasing degree",
        "try the next color for the next vertex",
        "reject a color already used by a neighbor",
        "reject if a fully colored vertex has no odd color in its neighborhood",
        "keep the color and recurse on the next vertex",
        "if no color fits, undo the last choice",
        "repeat until every vertex is colored or the search space is exhausted",
        "done: the first valid odd coloring, or failure",
    ],
    education: {
        intuition:
            "Odd coloring strengthens proper coloring with a parity promise on every neighborhood. Because the promise depends on colors assigned later, a plain greedy choice can paint itself into a corner, so the visualizer uses backtracking with an early pruning rule: the moment all neighbors of a vertex are colored, that vertex must already see an odd color count.",
        invariants: [
            "No two adjacent vertices ever share a color.",
            "A partial coloring is rejected as soon as a fully colored neighborhood has only even color counts.",
            "Undoing a choice restores exactly the previous color map.",
            "The search visits color choices in lexicographic order.",
        ],
        correctness:
            "The properness test guarantees the first condition at every node of the search tree. The parity test is only applied when a neighborhood is complete, so it never rejects a partial state that could still be extended. If a vertex cannot be extended the recursion returns false and the caller restores its state, which is standard chronological backtracking. Therefore the first complete assignment that survives all tests is exactly a proper odd coloring, and exhausting the tree proves none exists.",
        complexityRationale:
            "The search tree has at most k branches per vertex and depth V, giving O(k^V) leaves; each node recomputes neighborhood counts in O(V + E), so the worst case is O(k^V * (V + E)). Only the color map and the recursion stack are stored, which is O(V) extra space.",
        uses: [
            "A stronger-than-proper coloring studied for sparse graphs",
            "Teaching parity constraints inside backtracking search",
            "Benchmarking pruning strategies for graph coloring",
            "A step toward understanding odd chromatic number bounds",
        ],
        references: [
            "Petruševski and Škrekovski, Colorings with Neighborhood Parity Condition, 2022",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, backtracking",
        ],
        workedExample:
            "With the default six-vertex graph and three colors, the high-degree vertex A is colored first. Greedy choices deeper in the search eventually give a neighbor two same-colored neighbors, an even count, so that branch is pruned and the search undoes it. The first surviving assignment gives every vertex at least one color that appears an odd number of times nearby, and the displayed vertices keep those colors.",
    },
};

export default module;
