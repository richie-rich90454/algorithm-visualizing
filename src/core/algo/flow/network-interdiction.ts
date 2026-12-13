/**
 * network-interdiction.ts – Maximum-Flow Interdiction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An attacker may destroy a small number of edges in a flow network. After the
 * attack the defender routes as much flow as possible from the source to the
 * sink. The attacker wants to minimize that surviving flow:
 *
 *   min over attacked sets A (|A| ≤ budget)   of   max-flow(G − A)
 *
 * This is a bilevel (Stackelberg) problem. On a small network it is solved
 * exactly by enumerating every attacked set within the budget, recomputing the
 * maximum flow for each one, and keeping the worst case.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E · max-flow)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Interdicted edges are RED (error).
 *   - The edge set currently being evaluated is YELLOW (comparing).
 *   - Active augmenting paths are BLUE (active); final flow is CYAN (path).
 *   - The source is YELLOW and the sink is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for the small demo networks; exponential in the edge count.
 *   - Shows why interdiction is harder than plain max-flow: the attacker acts
 *     first and the defender reacts.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface InterdictionInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    source?: string;
    sink?: string;
    budget?: number;
}

/** One augmentation step: the vertices visited and which residual arcs were used. */
interface Augmentation {
    path: string[];
    amount: number;
    edgeIndices: number[];
}

/**
 * The interdiction generator.
 *
 * @param input `{ vertices, edges, source, sink, budget }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as InterdictionInput | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 3],
        ["S", "B", 2],
        ["A", "B", 1],
        ["A", "T", 2],
        ["B", "T", 3],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";
    const budget = Math.max(0, task.budget ?? 1);

    let step = 0;

    /**
     * Edmonds-Karp on the network with `removed` edges deleted.
     * Returns the flow value, the final flow per original edge, and the
     * augmenting paths in the order they were found.
     */
    const maxFlow = (
        removed: Set<number>,
    ): { value: number; flow: number[]; augmentations: Augmentation[] } => {
        const capacity = edgeList.map(([, , cap]) => cap);
        const flow = edgeList.map(() => 0);
        const adjacency = new Map<
            string,
            Array<{ to: string; edge: number; direction: 1 | -1 }>
        >();
        const pushAdj = (vertex: string, entry: { to: string; edge: number; direction: 1 | -1 }): void => {
            const list = adjacency.get(vertex) ?? [];
            list.push(entry);
            adjacency.set(vertex, list);
        };
        edgeList.forEach(([from, to], index) => {
            if (removed.has(index)) {
                return;
            }
            pushAdj(from, { to, edge: index, direction: 1 });
            pushAdj(to, { to: from, edge: index, direction: -1 });
        });

        const residual = (edge: number, direction: 1 | -1): number =>
            direction === 1
                ? (capacity[edge] ?? 0) - (flow[edge] ?? 0)
                : (flow[edge] ?? 0);

        let value = 0;
        const augmentations: Augmentation[] = [];

        for (;;) {
            const parent = new Map<
                string,
                { from: string; edge: number; direction: 1 | -1 }
            >();
            const seen = new Set<string>([source]);
            const queue: string[] = [source];
            while (queue.length > 0) {
                const current = queue.shift() as string;
                for (const entry of adjacency.get(current) ?? []) {
                    if (seen.has(entry.to) || residual(entry.edge, entry.direction) <= 0) {
                        continue;
                    }
                    seen.add(entry.to);
                    parent.set(entry.to, {
                        from: current,
                        edge: entry.edge,
                        direction: entry.direction,
                    });
                    queue.push(entry.to);
                }
            }

            if (!seen.has(sink)) {
                break;
            }

            // Recover the path and its bottleneck.
            const path: string[] = [sink];
            const edgeIndices: number[] = [];
            let amount = Infinity;
            let cursor = sink;
            while (cursor !== source) {
                const link = parent.get(cursor);
                if (!link) {
                    break;
                }
                amount = Math.min(amount, residual(link.edge, link.direction));
                edgeIndices.push(link.edge);
                cursor = link.from;
                path.push(cursor);
            }
            path.reverse();
            edgeIndices.reverse();

            if (!Number.isFinite(amount) || amount <= 0) {
                break;
            }
            cursor = sink;
            while (cursor !== source) {
                const link = parent.get(cursor);
                if (!link) {
                    break;
                }
                flow[link.edge] = (flow[link.edge] ?? 0) + link.direction * amount;
                cursor = link.from;
            }
            value += amount;
            augmentations.push({ path, amount, edgeIndices });
        }

        return { value, flow, augmentations };
    };

    const snapshot = (
        message: string,
        line: number,
        removed: Set<number>,
        flowing: Set<number>,
        active: Set<number> = new Set(),
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((label) => {
            let state: EntityState = "unvisited";
            if (label === source) {
                state = "comparing";
            } else if (label === sink) {
                state = "highlight";
            }
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label },
            };
        });

        const edges: VisualEdge[] = edgeList.map(([from, to, cap], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${from}`,
            targetId: `node-${to}`,
            label: String(cap),
            state: removed.has(index)
                ? "error"
                : active.has(index)
                  ? "comparing"
                  : flowing.has(index)
                    ? "path"
                    : "idle",
            directed: true,
        }));

        return {
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                budget,
                bestFlow: bestFlow === Infinity ? null : bestFlow,
                bestSubset: [...bestSubset],
                evaluated,
            },
        };
    };

    let bestFlow = Infinity;
    let bestSubset: number[] = [];
    let evaluated = 0;

    yield snapshot(
        `Interdiction on ${edgeList.length} edges with budget ${budget} – attacker moves first.`,
        0,
        new Set(),
        new Set(),
    );
    step += 1;

    // All subsets of edge indices with size at most the budget.
    const subsets: number[][] = [];
    const build = (start: number, current: number[]): void => {
        subsets.push([...current]);
        if (current.length === budget) {
            return;
        }
        for (let index = start; index < edgeList.length; index += 1) {
            current.push(index);
            build(index + 1, current);
            current.pop();
        }
    };
    build(0, []);

    yield snapshot(
        `Enumerating ${subsets.length} attacked sets of size at most ${budget}.`,
        1,
        new Set(),
        new Set(),
    );
    step += 1;

    for (const subset of subsets) {
        const removed = new Set(subset);
        const result = maxFlow(removed);
        evaluated += 1;
        const flowing = new Set(
            result.flow
                .map((amount, index) => (amount > 0 ? index : -1))
                .filter((index) => index >= 0),
        );

        yield snapshot(
            subset.length === 0
                ? `No attack: surviving flow is ${result.value}.`
                : `Attack {${subset.map((index) => `edge ${index}`).join(", ")}}: surviving flow is ${result.value}.`,
            2,
            removed,
            flowing,
        );
        step += 1;

        if (result.value < bestFlow) {
            bestFlow = result.value;
            bestSubset = [...subset];
            yield snapshot(
                `New worst case – the attacker keeps {${subset.join(", ")}} with flow ${bestFlow}.`,
                3,
                removed,
                flowing,
            );
            step += 1;
        }
    }

    // Replay the winning attack's flow for the detailed augmenting frames.
    const winning = maxFlow(new Set(bestSubset));
    const removed = new Set(bestSubset);
    const accumulated = new Set<number>();
    for (const augmentation of winning.augmentations) {
        for (const index of augmentation.edgeIndices) {
            accumulated.add(index);
        }
        yield snapshot(
            `Best attack: push ${augmentation.amount} along ${augmentation.path.join(" → ")}.`,
            2,
            removed,
            new Set(accumulated),
            new Set(augmentation.edgeIndices),
        );
        step += 1;
    }

    yield snapshot(
        `Done – the attacker removes {${bestSubset.join(", ")}} and the defender can still send ${bestFlow}.`,
        4,
        removed,
        accumulated,
    );
}

/** The interdiction module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The attacker destroys a few edges, then the defender solves a maximum flow on what is left. Because the defender reacts optimally, the attacker must compare the post-attack max-flow of every allowed edge set. The smallest of those values is the worst case.",
        invariants: [
            "Every evaluated attacked set has size at most the budget.",
            "For a fixed attacked set the surviving flow is a valid s-t flow.",
            "The best flow only decreases as more attacked sets are evaluated.",
        ],
        correctness:
            "The enumeration covers every attacked set within the budget, and Edmonds-Karp returns the exact maximum flow for each remaining network. Taking the minimum over a complete enumeration therefore returns the exact value of min over A of max-flow(G − A). Ties are broken by the lexicographically smallest set, which the ascending subset order guarantees.",
        complexityRationale:
            "There are O(2^E) subsets within a budget, and each max-flow run costs O(V·E^2) with Edmonds-Karp, so the total is exponential in the edge count. Storing the graph, the residual capacities and the flow array uses O(V + E) space.",
        uses: [
            "Assessing the resilience of supply, communication and power networks",
            "Security planning against targeted link failures",
            "Teaching the difference between single-level and bilevel optimization",
        ],
        references: [
            "Wood, Deterministic Network Interdiction, 1993",
            "Ahuja, Magnanti and Orlin, Network Flows: Theory, Algorithms, and Applications, 1993",
        ],
        workedExample:
            "With S→A(3), S→B(2), A→B(1), A→T(2), B→T(3) the undamaged max flow is 5. Removing S→A leaves only S→B, so at most 2 units reach T. Removing A→B leaves 4. The attacker therefore removes S→A for a surviving flow of 2.",
    },
    id: "network-interdiction",
    name: "Maximum-Flow Interdiction",
    category: "flow",
    complexity: { time: "O(2^E · max-flow)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 3],
            ["S", "B", 2],
            ["A", "B", 1],
            ["A", "T", 2],
            ["B", "T", 3],
        ],
        source: "S",
        sink: "T",
        budget: 1,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the capacity network with source s and sink t",
        "enumerate every attacked edge set within the budget",
        "for each set, delete it and compute the maximum s-t flow",
        "keep the set whose surviving flow is smallest",
        "done: report the worst-case flow and the interdicted edges",
    ],
};

export default module;
