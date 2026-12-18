/**
 * minimum-latency.ts – Minimum Latency Problem (traveling repairman)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A repairman starts at a depot and must visit every client once, without
 * returning home. Instead of minimizing the length of the tour, the minimum
 * latency problem minimizes the sum of arrival times: a client visited early
 * counts once, a client visited late counts with the whole time spent before
 * it. This makes it a scheduling problem on top of a routing one and is
 * usually harder than the traveling salesman problem on the same graph.
 *
 * The exact dynamic program stores dp[S][v], the least total latency for
 * having visited exactly the set S and stopped at v. Extending the tour by an
 * edge (v, w) adds that edge length once for every client still unvisited,
 * because all of them wait through the traversal:
 *
 *   dp[S ∪ {w}][w] = min(dp[S][v] + (n − |S|) · d(v, w)).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V · V^2)
 *   Space: O(2^V · V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The last visited vertex is YELLOW (comparing).
 *   - Vertices already in the subset are ORANGE (visited).
 *   - The optimal tour is CYAN (path) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With unit distances the objective is the sum of completion times.
 *   - The edge length is charged to every client that is still waiting.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, Array<[string, number]>> = {
    A: [
        ["B", 2],
        ["C", 6],
    ],
    B: [
        ["A", 2],
        ["C", 3],
        ["D", 4],
    ],
    C: [
        ["A", 6],
        ["B", 3],
        ["D", 1],
        ["E", 5],
    ],
    D: [
        ["B", 4],
        ["C", 1],
        ["E", 2],
    ],
    E: [
        ["C", 5],
        ["D", 2],
    ],
};

const INF = Number.POSITIVE_INFINITY;

function popcount(mask: number): number {
    let count = 0;
    let value = mask;
    while (value > 0) {
        value &= value - 1;
        count += 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { graph?: Record<string, Array<[string, number]>>; start?: string } | null) ?? {};
    const graph = task.graph ?? DEFAULT_GRAPH;
    const vertices = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph)
                .flat()
                .map(([v]) => v),
        ]),
    ].sort();
    const n = Math.min(vertices.length, 10);
    const active = vertices.slice(0, n);
    const indexOf = new Map(active.map((v, i) => [v, i]));
    const start = task.start && indexOf.has(task.start) ? task.start : (active[0] ?? "");

    const nodes = makeGraphNodes(active.length > 0 ? active : ["A"]);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const edgeMap = new Map<string, VisualEdge>();
    for (const [u, neighbors] of Object.entries(graph)) {
        if (!indexOf.has(u)) {
            continue;
        }
        for (const [v, weight] of neighbors) {
            if (!indexOf.has(v) || u === v) {
                continue;
            }
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!edgeMap.has(key)) {
                edgeMap.set(key, {
                    id: `edge-${key}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: String(weight),
                    state: "idle",
                    directed: false,
                });
            }
        }
    }
    const visualEdges = [...edgeMap.values()];

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: visualEdges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snap("Computing all-pairs distances and starting at the depot.", 0, {
        vertices: n,
        start,
    });
    step += 1;

    if (n === 0) {
        yield snap("Empty graph – there is no tour to find.", 8, { latency: 0 });
        return;
    }
    if (vertices.length > n) {
        yield snap(
            `Input has ${vertices.length} vertices; the exact latency dynamic program is capped at ${n}, so the minimum latency is undecided.`,
            8,
            { latency: "undecided", capped: true },
        );
        return;
    }

    const dist: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(INF));
    for (let i = 0; i < n; i += 1) {
        dist[i]![i] = 0;
    }
    for (const [u, neighbors] of Object.entries(graph)) {
        const i = indexOf.get(u);
        if (i === undefined) {
            continue;
        }
        for (const [v, weight] of neighbors) {
            const j = indexOf.get(v);
            if (j === undefined || i === j) {
                continue;
            }
            dist[i]![j] = Math.min(dist[i]?.[j] ?? INF, weight);
            dist[j]![i] = Math.min(dist[j]?.[i] ?? INF, weight);
        }
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const through = (dist[i]?.[k] ?? INF) + (dist[k]?.[j] ?? INF);
                if (through < (dist[i]?.[j] ?? INF)) {
                    dist[i]![j] = through;
                }
            }
        }
    }

    const size = 1 << n;
    const full = size - 1;
    const dp: number[][] = Array.from({ length: size }, () => new Array<number>(n).fill(INF));
    const parent: number[][] = Array.from({ length: size }, () => new Array<number>(n).fill(-1));

    yield snap("Initialized the dynamic-programming table with infinity.", 1, {
        states: size * n,
    });
    step += 1;

    const startIndex = indexOf.get(start) ?? 0;
    dp[1 << startIndex]![startIndex] = 0;
    const startNode = nodeById.get(`node-${start}`);
    if (startNode) {
        startNode.state = "visited";
    }
    yield snap(`dp[{${start}}][${start}] = 0.`, 2, { start });
    step += 1;

    for (let mask = 1; mask < size; mask += 1) {
        const count = popcount(mask);
        const members = active.filter((_, i) => (mask & (1 << i)) !== 0);
        const reachable = members.some((v) => (dp[mask]?.[indexOf.get(v) as number] ?? INF) < INF);
        if (!reachable) {
            continue;
        }
        for (const node of nodes) {
            const i = indexOf.get(String(node.value)) ?? -1;
            node.state = i >= 0 && (mask & (1 << i)) !== 0 ? "visited" : "unvisited";
        }
        yield snap(`Subset {${members.join(", ")}} has ${count} visited vertex/vertices.`, 3, {
            mask,
            visited: members,
        });
        step += 1;

        yield snap(
            `Relaxing every unvisited vertex from every last vertex in {${members.join(", ")}}.`,
            4,
            {
                mask,
            },
        );
        step += 1;

        let bestCandidate = INF;
        let bestFrom = -1;
        let bestTo = -1;
        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) === 0 || (dp[mask]?.[v] ?? INF) >= INF) {
                continue;
            }
            for (let w = 0; w < n; w += 1) {
                if ((mask & (1 << w)) !== 0 || (dist[v]?.[w] ?? INF) >= INF) {
                    continue;
                }
                const candidate =
                    (dp[mask]?.[v] as number) + (n - count) * (dist[v]?.[w] as number);
                const targetMask = mask | (1 << w);
                if (candidate < (dp[targetMask]?.[w] ?? INF) - 1e-12) {
                    dp[targetMask]![w] = candidate;
                    parent[targetMask]![w] = v;
                }
                if (candidate < bestCandidate - 1e-12) {
                    bestCandidate = candidate;
                    bestFrom = v;
                    bestTo = w;
                }
            }
        }

        if (bestFrom >= 0 && bestTo >= 0) {
            const fromLabel = active[bestFrom] as string;
            const toLabel = active[bestTo] as string;
            const fromNode = nodeById.get(`node-${fromLabel}`);
            if (fromNode) {
                fromNode.state = "comparing";
            }
            yield snap(
                `Best extension in this subset: ${fromLabel} → ${toLabel} with candidate ${Math.round(bestCandidate * 1000) / 1000}.`,
                5,
                {
                    from: fromLabel,
                    to: toLabel,
                    candidate: Math.round(bestCandidate * 1000) / 1000,
                },
            );
            step += 1;

            const targetMask = mask | (1 << bestTo);
            if (Math.abs((dp[targetMask]?.[bestTo] ?? INF) - bestCandidate) < 1e-12) {
                yield snap(
                    `dp[{${active.filter((_, i) => (targetMask & (1 << i)) !== 0).join(", ")}}][${toLabel}] improved to ${Math.round(bestCandidate * 1000) / 1000}.`,
                    6,
                    {
                        mask: targetMask,
                        last: toLabel,
                        value: Math.round(bestCandidate * 1000) / 1000,
                    },
                );
                step += 1;
            }
        }
    }

    let bestLast = -1;
    let bestLatency = INF;
    for (let v = 0; v < n; v += 1) {
        if ((dp[full]?.[v] ?? INF) < bestLatency) {
            bestLatency = dp[full]?.[v] as number;
            bestLast = v;
        }
    }

    if (bestLast < 0) {
        yield snap("No tour reaches every vertex – the graph is disconnected.", 8, {
            latency: "infinite",
        });
        return;
    }

    const tour: number[] = [];
    let mask = full;
    let cursor = bestLast;
    while (cursor >= 0) {
        tour.push(cursor);
        const previous = parent[mask]?.[cursor] ?? -1;
        mask &= ~(1 << cursor);
        cursor = previous;
    }
    tour.reverse();

    for (let i = 0; i < tour.length; i += 1) {
        const label = active[tour[i] as number] as string;
        const node = nodeById.get(`node-${label}`);
        if (node) {
            node.state = "path";
        }
        yield snap(`Reconstructed leg ${i + 1}: ${label}.`, 7, {
            leg: i + 1,
            vertex: label,
        });
        step += 1;
    }

    for (let i = 0; i + 1 < tour.length; i += 1) {
        const a = active[tour[i] as number] as string;
        const b = active[tour[i + 1] as number] as string;
        const edge = visualEdges.find(
            (candidate) =>
                (candidate.sourceId === `node-${a}` && candidate.targetId === `node-${b}`) ||
                (candidate.sourceId === `node-${b}` && candidate.targetId === `node-${a}`),
        );
        if (edge) {
            edge.state = "path";
        }
    }

    const tourLabels = tour.map((i) => active[i] as string);
    yield snap(`Done: tour ${tourLabels.join(" → ")} with total latency ${bestLatency}.`, 8, {
        latency: Math.round(bestLatency * 1000) / 1000,
        tour: tourLabels,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Visit everyone, but care about when each client is reached rather than how far the repairman travels. Each step of the tour delays every client who is still waiting, so the cost of an edge is its length multiplied by the number of unvisited vertices.",
        invariants: [
            "dp[S][v] is the least latency for visiting exactly S and ending at v.",
            "Every subset is processed before its supersets, so relaxations see final values.",
            "The number of waiting clients after visiting S is n − |S|.",
        ],
        correctness:
            "Any tour visiting S and ending at v can be extended by an edge to w, and every client outside S waits through that edge, adding (n − |S|) · d(v, w) to the total. Taking the minimum over all valid predecessors gives the optimal substructure, and induction on |S| proves each table entry is optimal for its state. The best entry of the full subset is therefore the optimal latency, and the stored parents reconstruct it.",
        complexityRationale:
            "There are 2^n subsets and n possible last vertices, and each state tries n extensions, giving O(2^n · n^2) time. The table and the parent pointers use O(2^n · n) space, while the all-pairs distances cost O(n^3) once.",
        uses: [
            "Delivery and repair routing where waiting time matters",
            "Machine scheduling with sequence-dependent setup times",
            "Tour design for service technicians and inspectors",
        ],
        references: [
            "Blum et al., The traveling salesman problem with neighborhoods (2012)",
            "Chaudhuri, Goddard, Rao, Talwar, Paths, trees, and minimum latency tours (2003)",
            "Held and Karp, A dynamic programming approach to sequencing problems (1962)",
        ],
        workedExample:
            "On a star with depot at the center, distance 1 to each of three leaves, visiting leaves in any order costs 1 + 2 + 3 = 6 because each unit of travel is charged to every waiting client. The dynamic program finds that same value by adding 3, then 2, then 1.",
    },
    id: "minimum-latency",
    name: "Minimum Latency Problem",
    category: "graph",
    complexity: { time: "O(2^V · V²)", space: "O(2^V · V)" },
    defaultInput: { graph: DEFAULT_GRAPH, start: "A" },
    visualType: "graph",
    run,
    pseudocode: [
        "compute all-pairs shortest distances and start at the depot",
        "initialize dp[visited][last] to infinity",
        "set dp[{depot}][depot] = 0",
        "for each subset in increasing order",
        "for each last vertex v in the subset and each unvisited vertex w",
        "candidate ← dp[subset][v] + (n − |subset|) · d(v, w)",
        "if candidate improves dp[subset ∪ {w}][w], keep it",
        "reconstruct the best tour from the full subset",
        "done: the minimum-latency tour and its total",
    ],
};

export default module;
