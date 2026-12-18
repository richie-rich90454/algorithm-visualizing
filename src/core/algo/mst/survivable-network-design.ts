/**
 * survivable-network-design.ts – Survivable Network Design (Primal-Dual Augmentation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Survivable network design asks for the cheapest subgraph in which every
 * demand pair (u, v) has at least r(u,v) edge-disjoint paths. It generalizes
 * the minimum spanning tree (all requirements 1), the 2-edge-connected
 * spanning subgraph (all requirements 2), and Steiner connectivity problems.
 * The general problem is NP-hard, and its natural LP has integrality gaps.
 *
 * This module runs a primal-dual style augmentation:
 *
 *   1. Keep a chosen edge set F, initially empty.
 *   2. For each demand pair, compute lambda_F(u,v) with a max-flow check.
 *   3. While lambda_F(u,v) < r, find a maximum flow and its residual graph,
 *      then pick the cheapest augmenting path: residual arcs of chosen edges
 *      are free, unchosen edges cost their weight.
 *   4. Add every new edge on that path to F. The path is an augmenting path,
 *      so lambda_F(u,v) rises by at least one.
 *
 * The result is guaranteed feasible, not necessarily optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P·R·V·E²) – P pairs, at most R augmentations, max-flow checks
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Chosen edges are GREEN (sorted).
 *   - The current augmenting path is BLUE (path); newly added edges flash
 *     YELLOW (active).
 *   - The demand endpoints are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Always produces a feasible network when one exists.
 *   - No optimality guarantee; the LP gap can be large.
 *   - Chosen-edge count never decreases, so the procedure terminates.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Edge = [string, string, number];

interface Incidence {
    edge: number;
    other: string;
}

/** Build node entities with state overrides. */
function makeNodes(
    vertices: string[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: states.get(label) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
}

/** Build undirected edge entities with state overrides. */
function makeEdges(edges: Edge[], states: Map<number, EntityState> = new Map()): VisualEdge[] {
    return edges.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: states.get(index) ?? "idle",
        directed: false,
    }));
}

/**
 * Compute a maximum flow on the chosen edges and return the value together
 * with the net flow on each chosen edge (positive means a→b).
 */
function maxFlow(
    chosen: Set<number>,
    edges: Edge[],
    incidence: Map<string, Incidence[]>,
    source: string,
    sink: string,
): { value: number; flows: Map<number, number> } {
    const flows = new Map<number, number>();
    for (const index of chosen) {
        flows.set(index, 0);
    }
    let value = 0;
    if (source === sink) return { value, flows };

    const residualCap = (index: number, from: string): number => {
        const [a, b] = edges[index] ?? ["", ""];
        const f = flows.get(index) ?? 0;
        return from === a ? 1 - f : 1 + f;
    };

    for (;;) {
        const prev = new Map<string, { from: string; edge: number }>();
        const queue: string[] = [source];
        const seen = new Set<string>([source]);
        while (queue.length > 0) {
            const u = queue.shift() as string;
            if (u === sink) {
                break;
            }
            for (const { edge, other } of incidence.get(u) ?? []) {
                if (!chosen.has(edge) || seen.has(other)) {
                    continue;
                }
                if (residualCap(edge, u) <= 0) {
                    continue;
                }
                seen.add(other);
                prev.set(other, { from: u, edge });
                queue.push(other);
            }
        }
        if (!seen.has(sink)) {
            break;
        }
        let cursor = sink;
        while (cursor !== source) {
            const step = prev.get(cursor);
            if (!step) {
                break;
            }
            const [a, b] = edges[step.edge] ?? ["", ""];
            const f = flows.get(step.edge) ?? 0;
            flows.set(step.edge, step.from === a && cursor === b ? f + 1 : f - 1);
            cursor = step.from;
        }
        value += 1;
    }

    return { value, flows };
}

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Edge[];
            requirements?: Array<[string, string, number]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edges: Edge[] = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["C", "D", 1],
        ["D", "E", 2],
        ["A", "E", 3],
        ["A", "C", 4],
        ["B", "D", 3],
        ["C", "E", 5],
    ];
    const requirements = (task.requirements ?? [
        ["A", "C", 2],
        ["B", "E", 2],
        ["A", "E", 1],
    ]) as Array<[string, string, number]>;

    const incidence = new Map<string, Incidence[]>(vertices.map((v) => [v, []]));
    edges.forEach(([a, b], index) => {
        incidence.get(a)?.push({ edge: index, other: b });
        incidence.get(b)?.push({ edge: index, other: a });
    });

    const chosen = new Set<number>();
    let step = 0;
    let activePath = new Set<number>();
    let activeTerminals: [string, string] = ["", ""];

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodeStates = new Map<string, EntityState>();
        for (const v of vertices) {
            nodeStates.set(v, "unvisited");
        }
        for (const [u, v] of activeTerminals) {
            if (u) {
                nodeStates.set(u, "highlight");
                nodeStates.set(v, "highlight");
            }
        }
        const edgeStates = new Map<number, EntityState>();
        for (const index of chosen) {
            edgeStates.set(index, "sorted");
        }
        for (const index of activePath) {
            edgeStates.set(index, chosen.has(index) ? "path" : "active");
        }
        return {
            stepNumber: step,
            entities: makeNodes(vertices, nodeStates),
            edges: makeEdges(edges, edgeStates),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                chosen: chosen.size,
                cost: [...chosen].reduce((sum, index) => sum + (edges[index]?.[2] ?? 0), 0),
                ...meta,
            },
        };
    };

    yield snap("Start with no edges chosen and read the connectivity requirements.", 0, {
        requirements: requirements.map(([u, v, r]) => `${u}-${v}:${r}`),
    });
    step += 1;

    for (const [source, sink, need] of requirements) {
        activeTerminals = [source, sink];
        let check = maxFlow(chosen, edges, incidence, source, sink);
        yield snap(
            `Demand ${source}-${sink} needs ${need} edge-disjoint path(s); currently ${check.value}.`,
            1,
            { pair: `${source}-${sink}`, required: need, value: check.value },
        );
        step += 1;

        while (check.value < need) {
            yield snap(
                `Max flow on chosen edges is ${check.value}; build its residual network.`,
                2,
                { pair: `${source}-${sink}`, value: check.value },
            );
            step += 1;

            // Dijkstra for the cheapest augmenting path.
            const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
            const prev = new Map<string, { from: string; edge: number; isNew: boolean }>();
            const settled = new Set<string>();
            dist.set(source, 0);
            for (;;) {
                let u: string | null = null;
                let best = Infinity;
                for (const v of vertices) {
                    if (!settled.has(v) && (dist.get(v) ?? Infinity) < best) {
                        best = dist.get(v) ?? Infinity;
                        u = v;
                    }
                }
                if (u === null) {
                    break;
                }
                settled.add(u);
                for (const { edge, other } of incidence.get(u) ?? []) {
                    const [a, b] = edges[edge] ?? ["", ""];
                    const weight = edges[edge]?.[2] ?? 0;
                    let capacity: number;
                    let cost: number;
                    if (chosen.has(edge)) {
                        const f = check.flows.get(edge) ?? 0;
                        capacity = u === a ? 1 - f : 1 + f;
                        cost = 0;
                    } else {
                        capacity = 1;
                        cost = weight;
                    }
                    if (capacity <= 0) {
                        continue;
                    }
                    const candidate = best + cost;
                    if (candidate < (dist.get(other) ?? Infinity)) {
                        dist.set(other, candidate);
                        prev.set(other, { from: u, edge, isNew: !chosen.has(edge) });
                    }
                }
            }

            if (!Number.isFinite(dist.get(sink) ?? Infinity)) {
                yield snap(
                    `${sink} is unreachable from ${source}; the requirements cannot be met.`,
                    5,
                    { feasible: false },
                );
                return;
            }

            const path: number[] = [];
            let cursor = sink;
            while (cursor !== source) {
                const stepBack = prev.get(cursor);
                if (!stepBack) {
                    break;
                }
                path.push(stepBack.edge);
                cursor = stepBack.from;
            }
            path.reverse();
            activePath = new Set(path);

            yield snap(
                `Cheapest augmenting path found: ${source} → ${sink}, added cost ${dist.get(sink)}.`,
                3,
                { pair: `${source}-${sink}`, addedCost: dist.get(sink) ?? 0 },
            );
            step += 1;

            const added: number[] = [];
            for (const index of path) {
                if (!chosen.has(index)) {
                    chosen.add(index);
                    added.push(index);
                }
            }

            yield snap(
                `Added ${added.length} new edge(s); ${source}-${sink} connectivity rises.`,
                4,
                {
                    pair: `${source}-${sink}`,
                    added: added.map((index) => `${edges[index]?.[0]}-${edges[index]?.[1]}`),
                },
            );
            step += 1;

            activePath = new Set();
            check = maxFlow(chosen, edges, incidence, source, sink);
        }
    }

    activeTerminals = ["", ""];
    yield snap("Every demand pair now meets its requirement.", 5, { feasible: true });
    step += 1;

    const total = [...chosen].reduce((sum, index) => sum + (edges[index]?.[2] ?? 0), 0);
    yield snap(`Feasible survivable network: ${chosen.size} edge(s), total cost ${total}.`, 6, {
        feasible: true,
        cost: total,
        chosenEdges: [...chosen].map((index) => `${edges[index]?.[0]}-${edges[index]?.[1]}`),
        done: true,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Requirements are about how many disjoint paths exist, so the natural certificate is a flow. Start with nothing, notice which demand is short, and add the cheapest set of edges that increases its flow by one. The residual graph tells you which existing edges can be rerouted for free and which new edges you must pay for.",
        invariants: [
            "Every chosen edge is used by at least one augmentation or is available to later ones.",
            "After each augmentation the max flow for the current pair increases by at least one.",
            "Edge count only grows, so the loop terminates after at most E augmentations per pair.",
        ],
        correctness:
            "A max-flow computation certifies the current number of edge-disjoint paths by the max-flow min-cut theorem. When the value is below the requirement, the residual graph contains no source-sink path using chosen edges alone. Dijkstra finds the cheapest path that may also use new edges, so adding those edges creates an augmenting path and raises the value. Repeating until the value meets the requirement makes every pair feasible, and doing this for all pairs yields a survivable network.",
        complexityRationale:
            "Each max-flow check is Edmonds-Karp on unit capacities, O(V·E²). At most R augmentations per pair and P pairs are processed, each followed by a Dijkstra pass, giving the stated O(P·R·V·E²) bound. The graph, residual flows, and distances use O(V + E) space.",
        uses: [
            "Designing telecommunication backbones with redundancy targets",
            "Power distribution planning with n-1 or n-2 survivability",
            "Robust supply and transportation networks",
        ],
        references: [
            "Williamson, Goemans, Mihail, and Vazirani, A primal-dual approximation algorithm for generalized Steiner network problems (1995)",
            "Jain, A factor 2 approximation algorithm for the generalized Steiner network problem (2001)",
            "Kortsarz and Nutov, Approximating minimum-cost connectivity problems, in Approximation Algorithms",
        ],
        workedExample:
            "Two nodes joined by one edge of cost 5 satisfy requirement 1. If requirement 2 is asked, the residual has no second path, so another edge is needed; if a parallel edge costs 7, the cheapest augmenting path adds it and the pair now has two edge-disjoint paths at total cost 12.",
    },
    id: "survivable-network-design",
    name: "Survivable Network Design",
    category: "mst",
    complexity: { time: "O(P·R·V·E²)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 1],
            ["D", "E", 2],
            ["A", "E", 3],
            ["A", "C", 4],
            ["B", "D", 3],
            ["C", "E", 5],
        ],
        requirements: [
            ["A", "C", 2],
            ["B", "E", 2],
            ["A", "E", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the chosen edge set F ← ∅ and read the connectivity requirements",
        "for each demand pair (u,v) with requirement r: compute λ_F(u,v) by max flow",
        "while λ_F(u,v) < r: compute a max flow and its residual network",
        "find the minimum-cost augmenting path: chosen residual arcs cost 0, new edges cost w",
        "add every new edge on that path to F, raising λ_F(u,v) by one",
        "repeat for every demand pair until all requirements are satisfied",
        "return F, a feasible survivable network, and its total cost",
    ],
};

export default module;
