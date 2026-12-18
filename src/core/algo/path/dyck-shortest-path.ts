/**
 * dyck-shortest-path.ts – Shortest Balanced-Parentheses Path
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Some edges of a graph are labeled "(", some are labeled ")", and the rest are
 * neutral. A route is valid only when its labels form a Dyck word: every
 * prefix has at least as many "(" as ")", and the whole word is balanced. This
 * is the language of correctly nested brackets, which a finite automaton
 * cannot recognize because the required memory is unbounded.
 *
 * For one bracket type the stack contents are fully described by its depth, so
 * the search runs over states (vertex, depth). Opening an edge raises the
 * depth, closing lowers it and is allowed only above zero, and neutral edges
 * leave it unchanged. Dijkstra over those states returns the cheapest balanced
 * route to the target.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · (V + E) log(n · V)) for a depth cap of n
 *   Space: O(n · V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are circles; the extracted state's vertex is YELLOW.
 *   - A closing edge is drawn BLUE while it is relaxed.
 *   - The final balanced route is CYAN; settled vertices are GREEN.
 *   - meta.stackDepth and meta.stackLetters expose the bracket stack.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A closing edge is never followed at depth 0, so no prefix goes negative.
 *   - The target is accepted only at depth 0, so the word is balanced.
 *   - Capping the depth at the vertex count loses no simple shortest path.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type Label = "(" | ")" | ".";
type DyckEdge = [string, Label, number];

interface DyckInput {
    graph?: Record<string, DyckEdge[]>;
    start?: string;
    target?: string;
}

const DEFAULT_GRAPH: Record<string, DyckEdge[]> = {
    A: [
        ["B", "(", 2],
        ["C", ".", 1],
    ],
    B: [
        ["C", ")", 1],
        ["D", "(", 2],
    ],
    C: [["D", ".", 1]],
    D: [
        ["E", ")", 1],
        ["F", "(", 3],
    ],
    E: [["F", ")", 1]],
    F: [],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DyckInput | null) ?? {};
    const graph = task.graph ?? DEFAULT_GRAPH;
    const start = task.start ?? "A";
    const target = task.target ?? "F";

    const vertices = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((neighbors) => neighbors.map(([v]) => v)),
            start,
            target,
        ]),
    ];
    const cap = vertices.length;
    const nodes = makeGraphNodes(vertices);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const edges: VisualEdge[] = [];
    for (const [from, neighbors] of Object.entries(graph)) {
        neighbors.forEach(([to, label, weight], index) => {
            edges.push({
                id: `edge-${from}-${to}-${index}`,
                sourceId: `node-${from}`,
                targetId: `node-${to}`,
                label: `${label} ${weight}`,
                state: "idle",
                directed: true,
            });
        });
    }

    const key = (vertex: string, depth: number): string => `${vertex}|${depth}`;
    const dist = new Map<string, number>();
    const previous = new Map<
        string,
        { from: string; label: Label; weight: number; edgeId: string }
    >();
    for (const vertex of vertices) {
        for (let depth = 0; depth <= cap; depth += 1) dist.set(key(vertex, depth), Infinity);
    }
    dist.set(key(start, 0), 0);
    const open = new Set<string>([key(start, 0)]);
    const settled = new Set<string>();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { settled: settled.size, ...meta },
    });

    const resetEdges = (): void => {
        for (const edge of edges) edge.state = "idle";
    };

    yield snap(
        `Shortest balanced path from ${start} to ${target}: state (${start}, depth 0) costs 0, all other (vertex, depth) states are infinite.`,
        0,
        { depthCap: cap },
    );
    step += 1;

    let bestTarget: string | undefined;

    while (open.size > 0) {
        let current = "";
        let best = Infinity;
        for (const state of open) {
            const value = dist.get(state) ?? Infinity;
            if (value < best) {
                best = value;
                current = state;
            }
        }
        if (current === "") break;
        open.delete(current);
        settled.add(current);
        const [vertex = "", depthText = "0"] = current.split("|");
        const depth = Number(depthText);

        resetEdges();
        const active = nodeById.get(`node-${vertex}`);
        if (active) active.state = "comparing";

        yield snap(`Extract (${vertex}, depth ${depth}) at cost ${best}.`, 1, {
            state: current,
            distance: best,
            stackDepth: depth,
            stackLetters: "(".repeat(depth),
        });
        step += 1;

        const neighbors = graph[vertex] ?? [];
        for (let index = 0; index < neighbors.length; index += 1) {
            const [neighbor, label, weight] = neighbors[index] as DyckEdge;
            const nextDepth = label === "(" ? depth + 1 : label === ")" ? depth - 1 : depth;
            if (nextDepth < 0 || nextDepth > cap) continue;
            const nextKey = key(neighbor, nextDepth);
            const cost = best + weight;
            if (cost >= (dist.get(nextKey) ?? Infinity)) continue;
            dist.set(nextKey, cost);
            const edgeId = `edge-${vertex}-${neighbor}-${index}`;
            previous.set(nextKey, { from: current, label, weight, edgeId });
            open.add(nextKey);

            resetEdges();
            const edge = edges.find((candidate) => candidate.id === edgeId);
            if (edge) edge.state = "active";
            const node = nodeById.get(`node-${neighbor}`);
            if (node) node.state = "visited";

            const line = label === "(" ? 2 : label === ")" ? 3 : 4;
            const action =
                label === "("
                    ? "open a bracket"
                    : label === ")"
                      ? "close a bracket"
                      : "keep the stack";
            yield snap(
                `${action}: ${vertex} → ${neighbor} (${label}, weight ${weight}) gives (${neighbor}, depth ${nextDepth}) = ${cost}.`,
                line,
                {
                    from: current,
                    to: nextKey,
                    distance: cost,
                    stackDepth: nextDepth,
                    stackLetters: "(".repeat(nextDepth),
                },
            );
            step += 1;
        }

        yield snap(
            `(${vertex}, depth ${depth}) is settled; ${depth === 0 ? "the stack is balanced here." : `${depth} bracket(s) are still open.`}`,
            4,
            { state: current, stackDepth: depth, stackLetters: "(".repeat(depth) },
        );
        step += 1;

        if (vertex === target && depth === 0) {
            bestTarget = current;
            break;
        }
    }

    const pathStates: string[] = [];
    const pathVertices: string[] = [];
    const pathLabels: string[] = [];
    const pathEdgeIds: string[] = [];
    if (bestTarget !== undefined) {
        let cursor: string | undefined = bestTarget;
        while (cursor !== undefined) {
            pathStates.push(cursor);
            const [vertex = ""] = cursor.split("|");
            pathVertices.push(vertex);
            const parent = previous.get(cursor);
            if (parent !== undefined) {
                pathLabels.push(parent.label);
                pathEdgeIds.push(parent.edgeId);
            }
            cursor = parent?.from;
        }
        pathVertices.reverse();
        pathStates.reverse();
        pathLabels.reverse();
    }

    for (const edge of edges) edge.state = pathEdgeIds.includes(edge.id) ? "path" : "idle";
    for (const node of nodes) node.state = pathVertices.includes(node.label) ? "sorted" : "idle";

    const finalCost = bestTarget === undefined ? Infinity : (dist.get(bestTarget) ?? Infinity);

    yield snap(
        bestTarget === undefined
            ? `No balanced route from ${start} to ${target} exists within depth ${cap}.`
            : `Done: balanced route ${pathVertices.join(" → ")} with labels ${pathLabels.join("")} costs ${finalCost}.`,
        5,
        {
            distance: finalCost,
            path: pathVertices.join("→"),
            pathLabels: pathLabels.join(""),
            states: pathStates,
        },
    );
}

const module: AlgorithmModule = {
    id: "dyck-shortest-path",
    name: "Dyck Shortest Path",
    category: "shortest-path",
    complexity: { time: "O(n(V+E) log(nV))", space: "O(nV)" },
    defaultInput: { graph: DEFAULT_GRAPH, start: "A", target: "F" },
    visualType: "graph",
    run,
    pseudocode: [
        "state (start, 0) costs 0; every other (vertex, stack depth) state is ∞",
        "repeat: extract the unsettled state (v, d) with the smallest cost",
        "on an edge labeled '(': relax (u, d+1)",
        "on ')': relax (u, d−1) only when d > 0",
        "on a neutral edge relax (u, d); settle (v, d) – balanced only at depth 0",
        "done: the cheapest state (target, 0) is the shortest balanced path",
    ],
    education: {
        intuition:
            "Matching brackets need a stack, and a stack can hold an unbounded amount, which is exactly what a finite-state search cannot represent. For a single bracket type the stack is just a counter, so the search state is the vertex plus the current nesting depth. Closing an edge below depth zero is forbidden, and the target only counts at depth zero, which is precisely the definition of a Dyck word.",
        invariants: [
            "Every reached state (v, d) has d ≥ 0, so no prefix has more closings than openings.",
            "dist[v][d] is the cheapest cost of a route to v whose label word has depth d and never went negative.",
            "Settled states keep their final distance.",
        ],
        correctness:
            "Any valid balanced route is a walk whose prefix depths stay nonnegative and whose final depth is zero, so it appears as a path to (target, 0) in the product graph. Conversely every product-graph path to (target, 0) has a nonnegative prefix depth and a balanced end, hence is a Dyck word. Edge weights are nonnegative, so Dijkstra returns the exact minimum in the product graph. A shortest simple route uses at most V−1 edges, so its depth never exceeds V and the cap removes only non-simple detours.",
        complexityRationale:
            "The product graph has at most (V+1)·(n+1) states, one per vertex and depth, and each original edge yields at most one transition per depth, so O(n·E) edges. A heap gives O(n(V+E) log(nV)) time. Distances, predecessors, and the frontier take O(nV) space.",
        uses: [
            "Program analysis with matched calls and returns (Dyck reachability)",
            "Nested-lock or nested-transaction protocols where the order must be well bracketed",
            "A teaching bridge from regular-language search to pushdown reachability",
        ],
        references: [
            "Reps, Horwitz, and Sagiv, Precise Interprocedural Dataflow Analysis via Graph Reachability, POPL 1995",
            "Esparza and Schwoon, A BDD-Based Model Checker for Recursive Programs, CAV 2001",
        ],
        workedExample:
            'With edges A→B "(", B→D "(", D→E ")", E→F ")" the label word is "(())", which stays nonnegative and ends at zero, so the route is accepted with depth sequence 1, 2, 1, 0. A route that closes at depth zero, like A→B "(" then B→C ")" then C→D ")", is rejected at the last step.',
    },
};

export default module;
