/**
 * strong-bridges.ts – Strong Bridges in a Directed Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A strong bridge is a directed edge whose removal increases the number of
 * strongly connected components. Such an edge carries traffic that no other
 * route can replace, so it is a single point of failure for mutual
 * reachability. The module tests every edge directly: drop it, recount the
 * components, and keep it only if the count strictly grew.
 *
 * The direct test is quadratic per edge, which is plenty for the small
 * teaching graphs shown here. Production tools use dominator trees to find
 * every strong bridge in linear time, but the definition-based version makes
 * the property that is being tested completely transparent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · (V + E))
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under test is YELLOW (comparing).
 *   - Vertices are tinted by their current component id.
 *   - A confirmed strong bridge is GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Removing an edge can only split components, never merge them, so the
 *     component count never decreases.
 *   - An edge between two different components is never a strong bridge: it
 *     already connects distinct components.
 *   - Every strong bridge lies inside a single strongly connected component.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

interface DirectedEdge {
    from: string;
    to: string;
}

/**
 * Assign a strongly connected component id to every vertex with Kosaraju's
 * two-pass method. The edge `skip` is ignored in both passes, which models its
 * removal without mutating the adjacency list.
 */
function computeSccs(
    vertices: string[],
    adjacency: Adjacency,
    skip: DirectedEdge | null,
): Map<string, number> {
    const hasEdge = (from: string, to: string): boolean =>
        !(skip && skip.from === from && skip.to === to);

    const visited = new Set<string>();
    const finishOrder: string[] = [];

    for (const start of vertices) {
        if (visited.has(start)) {
            continue;
        }
        visited.add(start);
        const stack: Array<{ vertex: string; index: number }> = [{ vertex: start, index: 0 }];
        while (stack.length > 0) {
            const top = stack[stack.length - 1] as { vertex: string; index: number };
            const neighbors = adjacency[top.vertex] ?? [];
            if (top.index < neighbors.length) {
                const next = neighbors[top.index] as string;
                top.index += 1;
                if (hasEdge(top.vertex, next) && !visited.has(next)) {
                    visited.add(next);
                    stack.push({ vertex: next, index: 0 });
                }
            } else {
                finishOrder.push(top.vertex);
                stack.pop();
            }
        }
    }

    const reverse = new Map<string, string[]>();
    for (const vertex of vertices) {
        reverse.set(vertex, []);
    }
    for (const [from, neighbors] of Object.entries(adjacency)) {
        for (const to of neighbors) {
            reverse.get(to)?.push(from);
        }
    }

    const component = new Map<string, number>();
    let count = 0;
    for (let i = finishOrder.length - 1; i >= 0; i -= 1) {
        const start = finishOrder[i] as string;
        if (component.has(start)) {
            continue;
        }
        component.set(start, count);
        const stack: string[] = [start];
        while (stack.length > 0) {
            const vertex = stack.pop() as string;
            for (const neighbor of reverse.get(vertex) ?? []) {
                if (!hasEdge(neighbor, vertex) || component.has(neighbor)) {
                    continue;
                }
                component.set(neighbor, count);
                stack.push(neighbor);
            }
        }
        count += 1;
    }
    return component;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const raw: Adjacency = task.graph ?? {
        A: ["B", "D"],
        B: ["C"],
        C: ["A", "D"],
        D: ["E"],
        E: ["A"],
    };

    const clean: Adjacency = {};
    for (const [from, targets] of Object.entries(raw)) {
        clean[from] = [...new Set(targets)];
    }
    const vertices = [...new Set([...Object.keys(clean), ...Object.values(clean).flat()])].sort();
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(clean);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const directed: DirectedEdge[] = [];
    for (const [from, targets] of Object.entries(clean)) {
        for (const to of targets) {
            directed.push({ from, to });
        }
    }

    const palette: EntityState[] = [
        "visited",
        "sorted",
        "highlight",
        "comparing",
        "active",
        "pivot",
    ];
    const tint = (ids: Map<string, number>): void => {
        for (const node of nodes) {
            const id = ids.get(String(node.value)) ?? 0;
            node.state = palette[id % palette.length] as EntityState;
        }
    };
    const resetNodes = (): void => {
        for (const node of nodes) {
            node.state = "unvisited";
        }
    };
    const resetEdges = (): void => {
        for (const edge of edges) {
            edge.state = "idle";
        }
    };
    const edgeOf = (from: string, to: string) =>
        edges.find((edge) => edge.sourceId === `node-${from}` && edge.targetId === `node-${to}`);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield snap(`Directed graph with ${vertices.length} vertices and ${directed.length} edges.`, 0);
    step += 1;

    const baseSccs = computeSccs(vertices, clean, null);
    const baseCount = new Set(baseSccs.values()).size;
    tint(baseSccs);
    yield snap(`Baseline: ${baseCount} strongly connected component(s).`, 1, {
        sccCount: baseCount,
    });
    step += 1;

    const strong: string[] = [];

    for (const edge of directed) {
        const id = `edge-${edge.from}-${edge.to}`;
        const visual = edgeOf(edge.from, edge.to);
        if (visual) visual.state = "comparing";
        for (const endpoint of [edge.from, edge.to]) {
            const node = byId.get(`node-${endpoint}`);
            if (node) node.state = "comparing";
        }
        yield snap(`Test candidate ${edge.from} → ${edge.to}.`, 2, {
            edge: id,
            sccCount: baseCount,
        });
        step += 1;

        if (visual) visual.state = "error";
        yield snap(`Remove ${edge.from} → ${edge.to} from the graph.`, 3, {
            edge: id,
            sccCount: baseCount,
        });
        step += 1;

        const afterSccs = computeSccs(vertices, clean, edge);
        const after = new Set(afterSccs.values()).size;
        tint(afterSccs);
        yield snap(`Recount components without ${edge.from} → ${edge.to}: ${after}.`, 4, {
            edge: id,
            sccCount: after,
        });
        step += 1;

        const isStrong = after > baseCount;
        if (isStrong) {
            strong.push(id);
            if (visual) visual.state = "path";
            yield snap(
                `${after} > ${baseCount}: ${edge.from} → ${edge.to} is a strong bridge.`,
                5,
                { edge: id, strongBridge: true, strongCount: strong.length },
            );
        } else {
            if (visual) visual.state = "idle";
            yield snap(
                `${after} = ${baseCount}: ${edge.from} → ${edge.to} is not a strong bridge.`,
                5,
                { edge: id, strongBridge: false, strongCount: strong.length },
            );
        }
        step += 1;

        resetNodes();
        resetEdges();
        yield snap(`Restore ${edge.from} → ${edge.to}; continue with the next edge.`, 6, {
            edge: id,
            sccCount: baseCount,
        });
        step += 1;
    }

    for (const id of strong) {
        const edge = edges.find((candidate) => candidate.id === id);
        if (edge) edge.state = "path";
    }
    yield snap(
        strong.length === 0
            ? "Done: no strong bridges – every edge has a replacement route."
            : `Done: ${strong.length} strong bridge(s) – ${strong.join(", ")}.`,
        7,
        { strongCount: strong.length, strongBridges: strong, sccCount: baseCount },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Mutual reachability is what makes a directed graph feel connected. Remove one edge and recount the strongly connected components: if the count rises, that edge was the only way to keep some region mutually reachable. Testing every edge this way turns the definition into a procedure.",
        invariants: [
            "Removing an edge never merges two components, so the component count is nondecreasing.",
            "An edge is a strong bridge exactly when the component count strictly increases after its removal.",
            "Edges joining two different components cannot be strong bridges.",
        ],
        correctness:
            "An edge is reported exactly when the recount is larger than the baseline. By definition that means its removal splits at least one strongly connected component, which is precisely the strong-bridge condition. Edges that leave the count unchanged have an alternative route for every pair that they used to connect, so they are correctly rejected.",
        complexityRationale:
            "There are E edges and each trial runs a linear-time SCC pass over V vertices and E edges, giving O(E · (V + E)) time. The adjacency lists, component map, and DFS stacks all use O(V + E) space.",
        uses: [
            "Finding single points of failure in directed networks",
            "Planning strong-connectivity augmentation",
            "Assessing reachability resilience in road and communication networks",
            "Teaching the gap between undirected bridges and directed strong bridges",
        ],
        references: [
            "Italiano, Laura, and Santaroni, Finding strong bridges and strong articulation points in linear time (2012)",
            "Tarjan, Depth-first search and linear graph algorithms (1972)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 22",
        ],
        workedExample:
            "Take two directed cycles that share vertex A: A → B → C → A and A → D → E → A. Every edge is a strong bridge. Removing A → D leaves A, B, C in one component and D and E isolated from each other, so the count jumps from one to three.",
    },
    id: "strong-bridges",
    name: "Strong Bridges",
    category: "graph",
    complexity: { time: "O(E · (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "D"],
            B: ["C"],
            C: ["A", "D"],
            D: ["E"],
            E: ["A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the directed graph G and list its vertices and edges",
        "compute the strongly connected components of G",
        "for each edge e = (u, v) of G",
        "remove e from G",
        "recompute the strongly connected components",
        "if their number increased, mark e as a strong bridge",
        "restore e before testing the next edge",
        "done: report every edge whose loss breaks strong connectivity",
    ],
};

export default module;
