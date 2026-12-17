/**
 * harary-index.ts - Harary Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Harary index sums the reciprocals of all pairwise distances:
 *
 *     H(G) = sum over unordered pairs {u, v} of 1 / d(u, v)
 *
 * Close pairs contribute a lot, far pairs little, and unreachable pairs
 * nothing. It is a distance-based descriptor used in chemical graph theory and
 * network analysis, and it is closely related to the Wiener index but weights
 * near vertices much more heavily.
 *
 * A breadth-first search from each source yields all distances in O(V * (V + E)).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * (V + E)) for one BFS per source
 *   Space: O(V + E) for the graph and the distance queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current BFS source is YELLOW (comparing).
 *   - Reached vertices are BLUE (visited).
 *   - The pair being scored is GREEN (path).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_ADJACENCY: Adjacency = {
    A: ["B", "D"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "A"],
    E: [],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.adjacency ?? DEFAULT_ADJACENCY;
    const labels = [
        ...new Set([
            ...Object.keys(adjacency),
            ...Object.values(adjacency)
                .flat()
                .map((value) => String(value)),
        ]),
    ].sort();
    const neighbors = new Map<string, Set<string>>(
        labels.map((label) => [label, new Set<string>()]),
    );
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const target of targets) {
            if (from === target || !neighbors.has(from) || !neighbors.has(target)) continue;
            neighbors.get(from)?.add(target);
            neighbors.get(target)?.add(from);
        }
    }
    const nodes = makeGraphNodes(labels);

    let index = 0;
    let step = 0;
    let emitted = 0;
    let source: string | null = null;
    let scored: [string, string] | null = null;
    let distances = new Map<string, number>();

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const label = String(node.value);
            let state: EntityState = "unvisited";
            if (label === source) state = "comparing";
            else if (distances.has(label)) state = "visited";
            if (scored && (label === scored[0] || label === scored[1])) state = "path";
            return {
                ...node,
                label: distances.has(label) ? `${label}:${distances.get(label)}` : label,
                state,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: labels.flatMap((a) =>
                [...(neighbors.get(a) ?? [])]
                    .filter((b) => a < b)
                    .map((b) => ({
                        id: `edge-${a}-${b}`,
                        sourceId: `node-${a}`,
                        targetId: `node-${b}`,
                        label: "",
                        state:
                            scored &&
                            ((scored[0] === a && scored[1] === b) ||
                                (scored[0] === b && scored[1] === a))
                                ? "path"
                                : "idle",
                        directed: false,
                    })),
            ),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                hararyIndex: index,
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    const emit = function* (
        description: string,
        line: number,
        meta: MetaValue = {},
    ): Generator<VisualFrame, void, unknown> {
        if (emitted < 300) {
            emitted += 1;
            yield snap(description, line, meta);
        }
    };

    yield snap("Initialize the Harary index to 0.", 0);

    for (const start of labels) {
        source = start;
        scored = null;
        distances = new Map<string, number>([[start, 0]]);
        const queue: string[] = [start];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            const distance = distances.get(current) as number;
            for (const next of neighbors.get(current) ?? []) {
                if (!distances.has(next)) {
                    distances.set(next, distance + 1);
                    queue.push(next);
                }
            }
        }
        yield* emit(
            `BFS from ${start}: ${labels.map((label) => `${label}=${distances.get(label) ?? "inf"}`).join(", ")}.`,
            1,
            {
                source: start,
            },
        );

        for (const target of labels) {
            if (target <= start) continue;
            const distance = distances.get(target);
            scored = [start, target];
            yield* emit(
                distance === undefined
                    ? `Pair ${start}-${target} is unreachable.`
                    : `Pair ${start}-${target} has distance ${distance}.`,
                2,
                { pair: [start, target], distance: distance ?? null },
            );
            if (distance === undefined) {
                yield* emit(`Skip ${start}-${target}: no path, so its reciprocal is 0.`, 4, {
                    pair: [start, target],
                });
                continue;
            }
            const contribution = 1 / distance;
            index += contribution;
            yield* emit(
                `Add 1/${distance} = ${contribution.toFixed(4)} to the index, now ${index.toFixed(4)}.`,
                3,
                { pair: [start, target], contribution },
            );
        }
    }

    scored = null;
    yield {
        ...snap(`Done: the Harary index is ${index.toFixed(6)}.`, 5, { hararyIndex: index }),
        entities: nodes.map((node) => ({ ...node, state: "sorted" as EntityState })),
    };
}

const module: AlgorithmModule = {
    id: "harary-index",
    name: "Harary Index",
    category: "graph",
    complexity: { time: "O(V * (V + E))", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the Harary index to 0",
        "for each source vertex s, run BFS to get distances",
        "for each target t after s with distance d",
        "add 1/d to the index",
        "skip pairs with no path (distance infinite)",
        "done: report the Harary index",
    ],
    education: {
        intuition:
            "Two vertices one hop apart should count much more than two vertices ten hops apart. The Harary index captures that by summing 1/d over all pairs: it is a closeness score for the whole graph, and disconnected pairs simply contribute nothing.",
        invariants: [
            "BFS distances are the true shortest-path distances in an unweighted graph.",
            "The index only increases as pairs are processed.",
            "Each unordered pair is counted exactly once, because targets are taken after the source.",
        ],
        correctness:
            "BFS from a source visits vertices in nondecreasing distance, so the recorded distance is the shortest path length. Iterating sources and only targets larger than the source enumerates every unordered pair exactly once. Summing the reciprocals of the finite distances is precisely the definition of the Harary index, and unreachable pairs correctly contribute zero.",
        complexityRationale:
            "One BFS per source costs O(V + E), and there are V sources, for O(V * (V + E)). The adjacency, queue, and distance map use O(V + E) space; the pair loop itself is O(V^2).",
        uses: [
            "Molecular similarity and QSAR descriptors in chemistry",
            "Measuring closeness in social and transportation networks",
            "Comparing graph families alongside the Wiener index",
        ],
        references: [
            "Plavsic, Nikolic, Trinajstic, and Mihalic, On the Harary index for the characterization of chemical graphs, Journal of Mathematical Chemistry 1993",
            "Wiener, Structural determination of paraffin boiling points, Journal of the American Chemical Society 1947",
        ],
        workedExample:
            "On a 4-cycle the four edges contribute 4 and the two diagonals contribute 1/2 each, so H = 5. Adding an isolated vertex changes nothing because its distances are infinite, which illustrates why disconnected pairs are skipped.",
    },
};

export default module;
