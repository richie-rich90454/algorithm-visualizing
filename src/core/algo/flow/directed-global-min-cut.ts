/**
 * directed-global-min-cut.ts - Global Minimum Cut of a Directed Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A global minimum cut is the cheapest set of directed edges whose removal
 * disconnects the graph. Fix one pivot vertex s. Any cut has s on one side and
 * some vertex t on the other, so the global minimum equals the minimum over
 * all t of the s-t minimum cut. Each s-t value is computed with augmenting
 * paths, and the residual reachable set from s gives the corresponding cut.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * V * E^2) with Edmonds-Karp for each of the V-1 targets
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pivot is YELLOW (comparing) and the current target PURPLE (pivot).
 *   - Residual-reachable vertices on the s-side are BLUE (highlight).
 *   - Augmenting-path edges are CYAN (path).
 *   - The best cut so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works on directed graphs, unlike the undirected Stoer-Wagner family.
 *   - The fixed pivot is the whole trick: no cut can avoid separating it
 *     from something.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

/**
 * The directed global minimum cut generator.
 *
 * @param input `{ vertices, edges }` with directed `[from, to, capacity]` arcs.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 3],
        ["B", "D", 2],
        ["C", "D", 5],
        ["C", "E", 1],
        ["D", "E", 2],
        ["D", "A", 1],
        ["E", "A", 3],
        ["E", "B", 1],
    ];

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, w], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: true,
    }));

    const neighbors = new Map<string, Set<string>>();
    for (const vertex of vertices) {
        neighbors.set(vertex, new Set());
    }
    for (const [u, v] of edgeList) {
        neighbors.get(u)?.add(v);
        neighbors.get(v)?.add(u);
    }

    let step = 0;
    let best = Infinity;
    let bestCut: string[] = [];

    const buildFrame = (
        description: string,
        line: number,
        context: {
            pivot?: string;
            target?: string;
            reachable?: Set<string>;
            flow?: number;
            cut?: number;
        } = {},
    ): VisualFrame => {
        const bestSet = new Set(bestCut);
        const entities: VisualEntity[] = nodes.map((node) => {
            const label = String(node.label);
            let state: VisualEntity["state"] = "unvisited";
            if (bestSet.has(label)) {
                state = "sorted";
            } else if (context.reachable?.has(label)) {
                state = "highlight";
            } else if (label === context.target) {
                state = "pivot";
            } else if (label === context.pivot) {
                state = "comparing";
            }
            return { ...node, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                best: best === Infinity ? -1 : best,
                target: context.target ?? "",
                flow: context.flow ?? 0,
                cut: context.cut ?? 0,
            },
        };
    };

    yield buildFrame("Start: no cut has been examined yet.", 0, {});
    step += 1;

    const pivot = vertices[0] ?? "A";
    yield buildFrame(`Pivot on ${pivot}: every cut separates it from some vertex.`, 1, {
        pivot,
    });
    step += 1;

    // Every global cut has the pivot on one side or the other, so examine both
    // orientations of each pivot-target pair.
    const directions: Array<[string, string]> = [];
    for (const vertex of vertices) {
        if (vertex === pivot) continue;
        directions.push([pivot, vertex], [vertex, pivot]);
    }

    for (const [from, to] of directions) {
        const pivot = from;
        const target = to;

        for (const edge of edges) {
            edge.state = "idle";
        }

        yield buildFrame(`Target ${target}: find a minimum ${pivot}-${target} cut.`, 2, {
            pivot,
            target,
        });
        step += 1;

        // Fresh residual network for this target.
        const cap = new Map<string, number>();
        for (const [u, v, w] of edgeList) {
            const key = `${u}→${v}`;
            cap.set(key, (cap.get(key) ?? 0) + w);
        }
        for (const [u, v] of edgeList) {
            const reverse = `${v}→${u}`;
            if (!cap.has(reverse)) {
                cap.set(reverse, 0);
            }
        }

        yield buildFrame(
            `Residual graph reset for ${pivot}-${target}; reverse arcs start at zero.`,
            3,
            { pivot, target },
        );
        step += 1;

        let flow = 0;

        for (;;) {
            // BFS for an augmenting path in the residual network.
            const parent = new Map<string, string>();
            const queue: string[] = [pivot];
            const seen = new Set<string>([pivot]);
            while (queue.length > 0 && !seen.has(target)) {
                const current = queue.shift();
                if (!current) {
                    continue;
                }
                for (const next of neighbors.get(current) ?? []) {
                    if (!seen.has(next) && (cap.get(`${current}→${next}`) ?? 0) > 0) {
                        seen.add(next);
                        parent.set(next, current);
                        queue.push(next);
                    }
                }
            }

            yield buildFrame(
                seen.has(target)
                    ? `BFS found an augmenting path from ${pivot} to ${target}.`
                    : `BFS cannot reach ${target}: the flow is maximum.`,
                4,
                { pivot, target, flow },
            );
            step += 1;

            if (!seen.has(target)) {
                break;
            }

            const path: string[] = [];
            let cursor = target;
            while (cursor !== pivot) {
                path.push(cursor);
                cursor = parent.get(cursor) ?? pivot;
            }
            path.push(pivot);
            path.reverse();

            let bottleneck = Infinity;
            for (let i = 0; i < path.length - 1; i += 1) {
                const u = path[i] as string;
                const v = path[i + 1] as string;
                bottleneck = Math.min(bottleneck, cap.get(`${u}→${v}`) ?? 0);
            }

            for (const edge of edges) {
                edge.state = "idle";
            }
            for (let i = 0; i < path.length - 1; i += 1) {
                const u = path[i] as string;
                const v = path[i + 1] as string;
                cap.set(`${u}→${v}`, (cap.get(`${u}→${v}`) ?? 0) - bottleneck);
                cap.set(`${v}→${u}`, (cap.get(`${v}→${u}`) ?? 0) + bottleneck);
                const forward = edges.find(
                    (edge) => edge.sourceId === `node-${u}` && edge.targetId === `node-${v}`,
                );
                const backward = edges.find(
                    (edge) => edge.sourceId === `node-${v}` && edge.targetId === `node-${u}`,
                );
                if (forward) {
                    forward.state = "path";
                } else if (backward) {
                    backward.state = "active";
                }
            }
            flow += bottleneck;

            yield buildFrame(
                `Push ${bottleneck} along ${path.join(" → ")}; flow is now ${flow}.`,
                5,
                { pivot, target, flow },
            );
            step += 1;
        }

        // Reachable set in the final residual graph defines the cut.
        const reachable = new Set<string>([pivot]);
        const stack: string[] = [pivot];
        while (stack.length > 0) {
            const current = stack.pop();
            if (!current) {
                continue;
            }
            for (const next of neighbors.get(current) ?? []) {
                if (!reachable.has(next) && (cap.get(`${current}→${next}`) ?? 0) > 0) {
                    reachable.add(next);
                    stack.push(next);
                }
            }
        }

        let cutCapacity = 0;
        for (const [u, v, w] of edgeList) {
            if (reachable.has(u) && !reachable.has(v)) {
                cutCapacity += w;
            }
        }

        yield buildFrame(
            `Residual reachability gives cut {${[...reachable].join(", ")}} of capacity ${cutCapacity}.`,
            6,
            { pivot, target, reachable, flow, cut: cutCapacity },
        );
        step += 1;

        const improved = cutCapacity < best;
        if (improved) {
            best = cutCapacity;
            bestCut = [...reachable];
            for (const edge of edges) {
                if (
                    reachable.has(edge.sourceId.replace("node-", "")) &&
                    !reachable.has(edge.targetId.replace("node-", ""))
                ) {
                    edge.state = "sorted";
                }
            }
        }
        yield buildFrame(
            improved
                ? `New best cut: capacity ${cutCapacity} with S = {${bestCut.join(", ")}}.`
                : `Cut capacity ${cutCapacity} is not better than the best ${best}.`,
            7,
            { pivot, target, reachable, flow, cut: cutCapacity },
        );
        step += 1;
    }

    yield buildFrame(
        `Done: the global minimum directed cut has capacity ${best} with S = {${bestCut.join(", ")}}.`,
        8,
        {},
    );
}

/** The directed global minimum cut module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Global cuts are hard because there are exponentially many ways to split the vertices. Fixing one pivot removes most of the choice: every cut puts the pivot on one side and at least one vertex on the other, so it is an s-t cut for that pair. Running an ordinary max-flow for every possible t and keeping the smallest cut therefore finds the global optimum.",
        invariants: [
            "Every examined s-t cut is a valid cut of the whole graph, so the best value never drops below the true global minimum.",
            "The residual reachable set from s after a maximum flow defines an s-t cut whose capacity equals the flow value.",
            "For any cut, choosing t on the far side makes that cut an s-t cut, so no cut is missed.",
        ],
        correctness:
            "By the max-flow min-cut theorem, each per-target computation returns the minimum s-t cut for that t. Taking the minimum over all targets cannot be smaller than the global minimum, because each s-t cut is a global cut. Conversely, an optimal global cut separates the pivot from some vertex t, and the minimum s-t cut is no larger than it. The two inequalities meet at the global minimum.",
        complexityRationale:
            "Each of the V-1 targets runs Edmonds-Karp: at most O(V E) augmentations of O(E) BFS work, so O(V E^2) per target and O(V^2 E^2) overall. The residual capacities, queue, and parent map use O(V + E) space.",
        uses: [
            "Reliability and failure analysis of directed networks",
            "Finding weakly connected clusters in citation and web graphs",
            "Preprocessing for network interdiction and robustness studies",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 26",
            "Hao and Orlin, A Faster Algorithm for Finding the Minimum Cut in a Directed Graph, 1994",
        ],
        workedExample:
            "On the default five-vertex graph, pivot A is separated from D by the cut {D} with outgoing arcs D→E (2) and D→A (1), capacity 3. Every other partition costs at least 3, so the reported best is 3 with S = {D}.",
    },
    id: "directed-global-min-cut",
    name: "Directed Global Min Cut",
    category: "flow",
    complexity: { time: "O(V²·E²)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 3],
            ["B", "D", 2],
            ["C", "D", 5],
            ["C", "E", 1],
            ["D", "E", 2],
            ["D", "A", 1],
            ["E", "A", 3],
            ["E", "B", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize best cut capacity to infinity",
        "choose one pivot vertex s",
        "for each target vertex t different from s:",
        "  build the residual network from the directed capacities",
        "  while BFS finds an augmenting path from s to t:",
        "    push the bottleneck along that path",
        "  reachable set from s in the residual graph defines an s-t cut",
        "  if its capacity is smaller, remember it as the best cut",
        "done: the best s-t cut over all t is a global minimum cut",
    ],
};

export default module;
