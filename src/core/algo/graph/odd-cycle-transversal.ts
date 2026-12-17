/**
 * odd-cycle-transversal.ts - Odd Cycle Transversal by Branch and Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is bipartite exactly when it has no odd cycle. An odd cycle
 * transversal is a smallest set of vertices whose deletion leaves a bipartite
 * graph. The search repeatedly two-colors the remaining graph, and whenever a
 * conflict edge appears it reconstructs the odd cycle through that edge.
 * Every valid solution must delete at least one vertex of that cycle, so the
 * search branches on those vertices and prunes branches that cannot beat the
 * best set found so far.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^(n/3) * (V + E)) worst case, exponential but pruned in practice
 *   Space: O(V + E) plus the recursion depth
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the current odd cycle are YELLOW (comparing).
 *   - Deleted vertices fade to GRAY (unvisited).
 *   - The best deletion set found is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Task = { adjacency?: Record<string, string[]> };

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C"],
    C: ["A", "B", "D", "E"],
    D: ["C", "E"],
    E: ["C", "D"],
};

interface Normalized {
    vertices: string[];
    adjacency: Record<string, string[]>;
}

/** Read an undirected graph, dropping self-loops and duplicate edges. */
function normalize(raw: unknown): Normalized {
    const source =
        raw && typeof raw === "object" ? (raw as Record<string, string[]>) : DEFAULT_ADJACENCY;
    const neighbors = new Map<string, Set<string>>();
    for (const [a, list] of Object.entries(source)) {
        if (!neighbors.has(a)) neighbors.set(a, new Set());
        for (const rawNeighbor of list ?? []) {
            const b = String(rawNeighbor);
            if (a === b) continue;
            if (!neighbors.has(b)) neighbors.set(b, new Set());
            neighbors.get(a)?.add(b);
            neighbors.get(b)?.add(a);
        }
    }
    const vertices = [...neighbors.keys()].sort();
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) {
        adjacency[vertex] = [...(neighbors.get(vertex) ?? [])].sort();
    }
    return { vertices, adjacency };
}

/** Canonical key for an undirected edge. */
function edgeKey(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const { vertices, adjacency } = normalize(task.adjacency);
    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = makeGraphEdges(adjacency);
    for (const edge of edges) edge.directed = false;

    let step = 0;
    let best: string[] = [];
    let bestSize = Number.POSITIVE_INFINITY;
    // shortcut: branch and bound is exponential, so cap the number of search nodes;
    // the default input finishes far below the cap.
    let budget = 2000;
    let exhausted = false;

    const snapshot = (
        deleted: string[],
        cycle: string[],
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const deletedSet = new Set(deleted);
        const cycleSet = new Set(cycle);
        const bestSet = new Set(best);
        const cycleEdges = new Set<string>();
        for (let index = 0; index < cycle.length; index += 1) {
            const a = cycle[index] ?? "";
            const b = cycle[(index + 1) % cycle.length] ?? "";
            cycleEdges.add(edgeKey(a, b));
        }
        for (const node of nodes) {
            const label = node.id.slice("node-".length);
            if (deletedSet.has(label)) node.state = "unvisited";
            else if (cycleSet.has(label)) node.state = "comparing";
            else if (bestSet.has(label)) node.state = "sorted";
            else node.state = "visited";
        }
        for (const edge of edges) {
            const a = edge.sourceId.slice("node-".length);
            const b = edge.targetId.slice("node-".length);
            edge.state = cycleEdges.has(edgeKey(a, b)) ? "active" : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                deleted: [...deleted],
                deletedCount: deleted.length,
                bestSize: Number.isFinite(bestSize) ? bestSize : -1,
                cycleLength: cycle.length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snapshot([], [], `Odd cycle transversal on ${vertices.length} vertices.`, 0);

    const buildCycle = (u: string, v: string, parent: Map<string, string | null>): string[] => {
        const seen = new Map<string, number>();
        let cursor: string | null = u;
        let index = 0;
        while (cursor !== null) {
            seen.set(cursor, index);
            index += 1;
            cursor = parent.get(cursor) ?? null;
        }
        const tail: string[] = [v];
        let upward = v;
        while (!seen.has(upward)) {
            const next = parent.get(upward);
            if (next === undefined || next === null) break;
            upward = next;
            tail.push(upward);
        }
        const joinIndex = seen.get(upward) ?? 0;
        const head: string[] = [];
        let down: string | null = u;
        for (let i = 0; i <= joinIndex; i += 1) {
            if (down === null) break;
            head.push(down);
            down = parent.get(down) ?? null;
        }
        const back = tail.slice(0, -1).reverse();
        return [...head, ...back];
    };

    const colorOddCycle = (active: Set<string>): string[] => {
        const color = new Map<string, number>();
        const parent = new Map<string, string | null>();
        for (const start of vertices) {
            if (!active.has(start) || color.has(start)) continue;
            color.set(start, 0);
            parent.set(start, null);
            const queue: string[] = [start];
            while (queue.length > 0) {
                const current = queue.shift();
                if (current === undefined) continue;
                for (const neighbor of adjacency[current] ?? []) {
                    if (!active.has(neighbor)) continue;
                    if (!color.has(neighbor)) {
                        color.set(neighbor, 1 - (color.get(current) ?? 0));
                        parent.set(neighbor, current);
                        queue.push(neighbor);
                    } else if (color.get(neighbor) === color.get(current)) {
                        return buildCycle(current, neighbor, parent);
                    }
                }
            }
        }
        return [];
    };

    function* search(deleted: string[]): Generator<VisualFrame, void, unknown> {
        if (budget <= 0) {
            exhausted = true;
            return;
        }
        budget -= 1;
        const deletedSet = new Set(deleted);
        const active = new Set(vertices.filter((vertex) => !deletedSet.has(vertex)));
        const cycle = colorOddCycle(active);

        if (deleted.length === 0) {
            yield snapshot(
                deleted,
                cycle,
                cycle.length > 0
                    ? "Two-coloring found a conflict, so the graph has an odd cycle."
                    : "Two-coloring succeeded, so the graph is bipartite.",
                1,
            );
        }

        if (cycle.length === 0) {
            if (deleted.length < bestSize) {
                bestSize = deleted.length;
                best = [...deleted];
                yield snapshot(
                    deleted,
                    [],
                    `Bipartite after deleting ${deleted.length} vertex(es): [${deleted.join(", ")}].`,
                    2,
                    { improved: true },
                );
            }
            return;
        }

        if (deleted.length + 1 >= bestSize) {
            yield snapshot(
                deleted,
                cycle,
                `Prune: ${deleted.length} deletions plus one more cannot beat ${bestSize}.`,
                5,
            );
            return;
        }

        yield snapshot(
            deleted,
            cycle,
            `Odd cycle ${[...cycle, cycle[0] ?? ""].join(" - ")} must lose a vertex.`,
            3,
        );

        for (const victim of cycle) {
            if (deletedSet.has(victim)) continue;
            yield snapshot(
                [...deleted, victim],
                cycle,
                `Branch: delete ${victim} and search again.`,
                4,
            );
            yield* search([...deleted, victim]);
        }
    }

    yield* search([]);

    const finalStates = new Map<string, EntityState>();
    for (const vertex of vertices) {
        finalStates.set(`node-${vertex}`, best.includes(vertex) ? "sorted" : "visited");
    }
    for (const node of nodes) {
        node.state = finalStates.get(node.id) ?? "visited";
    }
    const size = bestSize === Number.POSITIVE_INFINITY ? 0 : bestSize;
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: exhausted
            ? `Search budget exhausted: best odd cycle transversal found has size ${size}: [${best.join(", ")}] (not proven optimal).`
            : `Minimum odd cycle transversal has size ${size}: [${best.join(", ")}].`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            deletions: [...best],
            bestSize: size,
            proven: !exhausted,
            bipartite: Number.isFinite(bestSize),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Odd cycles are the only obstruction to bipartiteness. Find any odd cycle, guess that at least one of its vertices must be deleted, and recurse. Keeping the smallest deletion set found so far turns the guess into a pruned search.",
        invariants: [
            "The active graph is bipartite exactly when two-coloring finds no conflict.",
            "Every odd cycle in the active graph must contain a deleted vertex in any valid solution.",
            "The best set is always a valid odd cycle transversal.",
        ],
        correctness:
            "If two-coloring succeeds the active graph is bipartite and the current deletion set is feasible. If it fails, the reconstructed walk is an odd cycle, so any transversal must delete one of its vertices. Branching on every vertex of that cycle therefore covers every possible solution, and pruning only removes branches whose minimum possible size cannot beat the incumbent.",
        complexityRationale:
            "Each odd cycle has odd length at least three, so the branching factor is at most the cycle length and the depth is bounded by the answer size. In the worst case this gives an exponential bound around 3^(n/3) leaves, while each node spends O(V + E) on the two-coloring. The recursion and the graph copies use linear space.",
        uses: [
            "Testing whether a graph is close to bipartite",
            "Conflict resolution in signed networks and register allocation",
            "Kernelization front-end for parameterized algorithms",
        ],
        references: [
            "Reed, Smith, and Vetta, Finding odd cycle transversals, Operations Research Letters, 2004",
            "Cygan et al., Parameterized Algorithms, Chapter 3",
        ],
        workedExample:
            "For two triangles sharing vertex C, deleting C makes the graph bipartite with one deletion. Deleting any other single vertex leaves the opposite triangle intact, so the search branches and prunes until C is confirmed optimal.",
    },
    id: "odd-cycle-transversal",
    name: "Odd Cycle Transversal",
    category: "graph",
    complexity: { time: "O(3^(n/3) * (V + E)) worst case", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "build the undirected adjacency and an empty deletion set",
        "two-color the active graph to look for a conflict edge",
        "if no conflict, the active graph is bipartite: record the deletion set",
        "otherwise pick an odd cycle around the conflict edge",
        "branch by deleting each vertex of that cycle in turn",
        "prune a branch once it cannot beat the best set",
        "done: return the smallest deletion set that kills every odd cycle",
    ],
};

export default module;
