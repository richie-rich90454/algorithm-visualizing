/**
 * frontier-search.ts – Frontier Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Frontier search is best-first search that refuses to store the closed list.
 * It keeps only the open frontier plus a compact "solid" set of expanded
 * vertices. When the goal is reached, the solution path is recovered by
 * walking backward: from a vertex v, look for a closed predecessor u whose
 * stored distance plus the edge weight equals v's distance. That backward
 * reconstruction is what makes dropping the closed list safe, and it is the
 * key idea behind memory-efficient heuristic search.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E + V²) with the simple linear-scan open list (O(E log V) with a heap)
 *   Space: O(V) – frontier, distance table, and one closed bit per vertex
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Frontier vertices are PINK (highlight).
 *   - The vertex being expanded is YELLOW (comparing).
 *   - Expanded vertices are GRAY (visited).
 *   - The reconstructed path is GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Edges are treated as undirected; the input is an adjacency list.
 *   - The closed set is a bitset, never a map of full search nodes.
 *   - The final path is a shortest path when every weight is nonnegative.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

export type WeightedAdjacency = Record<string, Array<[string, number]>>;

const defaultGraph: WeightedAdjacency = {
    A: [
        ["B", 4],
        ["C", 2],
    ],
    B: [
        ["A", 4],
        ["C", 1],
        ["D", 5],
    ],
    C: [
        ["A", 2],
        ["B", 1],
        ["D", 8],
        ["E", 10],
    ],
    D: [
        ["B", 5],
        ["C", 8],
        ["E", 2],
        ["F", 6],
    ],
    E: [
        ["C", 10],
        ["D", 2],
        ["F", 3],
    ],
    F: [
        ["D", 6],
        ["E", 3],
    ],
};

interface WeightedGraph {
    adjacency: Map<string, Array<[string, number]>>;
    labels: string[];
}

function buildWeightedGraph(source: WeightedAdjacency): WeightedGraph {
    const adjacency = new Map<string, Array<[string, number]>>();
    const pairs = new Map<string, number>();
    const touch = (label: string): Array<[string, number]> => {
        const existing = adjacency.get(label);
        if (existing) return existing;
        const created: Array<[string, number]> = [];
        adjacency.set(label, created);
        return created;
    };
    for (const [from, neighbors] of Object.entries(source)) {
        touch(from);
        for (const [to, weight] of neighbors) {
            touch(to);
            const pair = from < to ? `${from}|${to}` : `${to}|${from}`;
            pairs.set(pair, Math.min(pairs.get(pair) ?? Infinity, weight));
        }
    }
    for (const [pair, weight] of pairs) {
        const [from, to] = pair.split("|") as [string, string];
        (adjacency.get(from) as Array<[string, number]>).push([to, weight]);
        (adjacency.get(to) as Array<[string, number]>).push([from, weight]);
    }
    return { adjacency, labels: [...adjacency.keys()].sort() };
}

export interface FrontierSearchResult {
    path: string[];
    cost: number;
    expansions: number;
    found: boolean;
}

/** Pure reference: Dijkstra-style frontier search with backward reconstruction. */
export function frontierSearch(
    source: WeightedAdjacency,
    start: string,
    goal: string,
): FrontierSearchResult {
    const graph = buildWeightedGraph(source);
    const g = new Map<string, number>([[start, 0]]);
    const open: Array<{ node: string; f: number }> = [{ node: start, f: 0 }];
    const closed = new Set<string>();
    let expansions = 0;

    while (open.length > 0) {
        let bestIndex = 0;
        for (let i = 1; i < open.length; i += 1) {
            const candidate = open[i] as { node: string; f: number };
            const best = open[bestIndex] as { node: string; f: number };
            if (candidate.f < best.f || (candidate.f === best.f && candidate.node < best.node)) {
                bestIndex = i;
            }
        }
        const current = open.splice(bestIndex, 1)[0] as { node: string; f: number };
        if (closed.has(current.node)) continue;
        if (current.f !== (g.get(current.node) ?? Infinity)) continue;

        if (current.node === goal) {
            const path = reconstruct(graph.adjacency, closed, g, start, goal);
            return { path, cost: g.get(goal) as number, expansions, found: true };
        }

        closed.add(current.node);
        expansions += 1;
        for (const [neighbor, weight] of graph.adjacency.get(current.node) ?? []) {
            if (closed.has(neighbor)) continue;
            const next = current.f + weight;
            if (next < (g.get(neighbor) ?? Infinity)) {
                g.set(neighbor, next);
                open.push({ node: neighbor, f: next });
            }
        }
    }
    return { path: [], cost: Infinity, expansions, found: false };
}

function reconstruct(
    adjacency: Map<string, Array<[string, number]>>,
    closed: Set<string>,
    g: Map<string, number>,
    start: string,
    goal: string,
): string[] {
    const path: string[] = [goal];
    let vertex = goal;
    while (vertex !== start) {
        let best: string | null = null;
        for (const [neighbor, weight] of adjacency.get(vertex) ?? []) {
            if (!closed.has(neighbor)) continue;
            if ((g.get(neighbor) ?? Infinity) + weight !== g.get(vertex)) continue;
            if (best === null || neighbor < best) best = neighbor;
        }
        if (best === null) break;
        path.unshift(best);
        vertex = best;
    }
    return path[0] === start ? path : [];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { graph?: WeightedAdjacency; start?: string; goal?: string } | null) ?? {};
    const source = task.graph ?? defaultGraph;
    const graph = buildWeightedGraph(source);
    const start = task.start ?? "A";
    const goal = task.goal ?? "F";
    const nodes: VisualEntity[] = makeGraphNodes(graph.labels);
    const edges = makeWeightedEdges(source);

    const g = new Map<string, number>([[start, 0]]);
    const open: Array<{ node: string; f: number }> = [{ node: start, f: 0 }];
    const closed = new Set<string>();
    const path: string[] = [];
    let current: string | null = null;
    let step = 0;
    let expansions = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => {
        const openSet = new Set(
            open
                .filter(
                    (entry) =>
                        !closed.has(entry.node) && entry.f === (g.get(entry.node) ?? Infinity),
                )
                .map((entry) => entry.node),
        );
        const pathSet = new Set(path);
        for (const node of nodes) {
            const label = node.label;
            if (pathSet.has(label)) node.state = label === goal ? "sorted" : "path";
            else if (label === current) node.state = "comparing";
            else if (closed.has(label)) node.state = "visited";
            else if (openSet.has(label)) node.state = "highlight";
            else node.state = "unvisited";
        }
        for (const edge of edges) {
            const sourceLabel = edge.sourceId.replace("node-", "");
            const targetLabel = edge.targetId.replace("node-", "");
            const onPath =
                pathSet.has(sourceLabel) &&
                pathSet.has(targetLabel) &&
                Math.abs(path.indexOf(sourceLabel) - path.indexOf(targetLabel)) === 1;
            edge.state = onPath ? "path" : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                cost: g.get(goal) ?? -1,
                frontier: openSet.size,
                closed: closed.size,
                expansions,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Frontier search from ${start} to ${goal}: keep the frontier, drop the closed list.`,
        0,
    );
    yield snap(`Push ${start} with distance 0.`, 1);
    let finalCost = -1;
    let found = false;

    while (open.length > 0) {
        let bestIndex = 0;
        for (let i = 1; i < open.length; i += 1) {
            const candidate = open[i] as { node: string; f: number };
            const best = open[bestIndex] as { node: string; f: number };
            if (candidate.f < best.f || (candidate.f === best.f && candidate.node < best.node)) {
                bestIndex = i;
            }
        }
        const entry = open.splice(bestIndex, 1)[0] as { node: string; f: number };
        if (closed.has(entry.node) || entry.f !== (g.get(entry.node) ?? Infinity)) continue;
        current = entry.node;
        yield snap(`Pop ${entry.node} with distance ${entry.f}.`, 2);

        if (entry.node === goal) {
            found = true;
            finalCost = entry.f;
            yield snap(`${goal} reached; reconstruct the path backward from stored distances.`, 3);

            path.push(goal);
            let vertex = goal;
            while (vertex !== start) {
                let best: string | null = null;
                for (const [neighbor, weight] of graph.adjacency.get(vertex) ?? []) {
                    if (!closed.has(neighbor)) continue;
                    if ((g.get(neighbor) ?? Infinity) + weight !== g.get(vertex)) continue;
                    if (best === null || neighbor < best) best = neighbor;
                }
                if (best === null) break;
                path.unshift(best);
                vertex = best;
                yield snap(
                    `Predecessor of ${path[1] ?? vertex} is ${vertex} at distance ${g.get(vertex)}.`,
                    3,
                );
            }
            break;
        }

        closed.add(entry.node);
        expansions += 1;
        yield snap(`Mark ${entry.node} solid and expand it.`, 4);

        yield snap(`Scan the neighbors of ${entry.node}.`, 4);
        for (const [neighbor, weight] of graph.adjacency.get(entry.node) ?? []) {
            if (closed.has(neighbor)) continue;
            const next = entry.f + weight;
            if (next < (g.get(neighbor) ?? Infinity)) {
                g.set(neighbor, next);
                open.push({ node: neighbor, f: next });
                yield snap(`Relax ${entry.node} → ${neighbor}: distance ${next}.`, 4, {
                    [`d:${neighbor}`]: next,
                });
            }
        }
    }

    current = null;
    if (found) {
        yield snap(`${start} → ${path.join(" → ")} costs ${finalCost}.`, 5, {
            found: true,
            best: finalCost,
        });
    } else {
        yield snap(`${goal} is unreachable from ${start}.`, 5, { found: false });
    }
}

const module: AlgorithmModule = {
    id: "frontier-search",
    name: "Frontier Search",
    category: "searching",
    complexity: { time: "O(E + V²)", space: "O(V)" },
    defaultInput: { graph: defaultGraph, start: "A", goal: "F" },
    visualType: "graph",
    run,
    pseudocode: [
        "start: distance g[start] ← 0, frontier ← {start}, closed bitset ← empty",
        "push the start vertex onto the frontier",
        "pop the frontier vertex u with the smallest distance",
        "if u is the goal: reconstruct the path backward to a solid predecessor and stop",
        "mark u solid (closed); for each non-solid neighbor v, relax g[v] and push v when improved",
        "done: report the shortest path and its cost, or that none exists",
    ],
    education: {
        intuition:
            "A best-first search normally remembers every expanded node so it can rebuild the path. Frontier search observes that the path can be rebuilt from the distance table and a single closed bit per vertex, so only the open frontier needs full storage.",
        invariants: [
            "Every vertex in the frontier has a stored tentative distance.",
            "A solid vertex has its final distance when all weights are nonnegative.",
            "The backward walk only follows edges that satisfy the distance equation.",
        ],
        correctness:
            "With nonnegative weights the popped frontier entry has the smallest tentative distance, so settling it is safe, exactly as in Dijkstra's algorithm. The goal is therefore reached at its optimal distance. Backward reconstruction finds, for each vertex on the path, a solid predecessor whose distance plus edge weight matches, which certifies the path's cost.",
        complexityRationale:
            "Each vertex is settled once and each edge scanned once per settled endpoint. The frontier and distance table hold O(V) entries and the closed set is one bit per vertex, giving O(V) space; the linear-scan frontier costs O(V²) extraction time, or O(E log V) with a heap.",
        uses: [
            "Memory-bounded shortest-path and puzzle search",
            "Large implicit graphs where a closed hash table would dominate",
            "Teaching path reconstruction without stored nodes",
        ],
        references: [
            "Korf, Frontier Search, Journal of the ACM, 2005",
            "Dijkstra, A Note on Two Problems in Connexion with Graphs, 1959",
        ],
        workedExample:
            "On the default graph, A settles at 0, C at 2, B at 3, D at 8, E at 10. When F pops at 13, the backward walk finds E (10 + 3), D (8 + 2), B (3 + 5), C (2 + 1), A (0 + 2), giving A → C → B → D → E → F.",
    },
};

export default module;
