/**
 * non-backtracking-centrality.ts - Non-Backtracking Centrality
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Non-backtracking centrality scores a vertex by the flow that reaches it
 * along walks that never immediately reverse direction. The flow lives on
 * directed arcs: the message on u -> v is collected from every arc w -> u
 * whose source w is not v. Power iteration finds the dominant eigenvector of
 * this arc-to-arc transfer matrix, and a vertex score is the total message
 * entering it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * E * Delta) for R rounds and maximum degree Delta
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes brighten with their non-backtracking score.
 *   - Directed arcs carry the current message as their label.
 *   - The arcs holding the largest message are highlighted each round.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - It suppresses the echo a hub receives from its own neighbors, which
 *     keeps the score from collapsing onto one dense pocket of the graph.
 *   - On a d-regular graph every vertex receives the same score.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface Arc {
    from: string;
    to: string;
}

/** Normalize an undirected adjacency list into a deduplicated edge list. */
function undirectedEdges(adjacency: Record<string, string[]>): Array<[string, string]> {
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const known = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const raw of adjacency[a] ?? []) {
            const b = String(raw);
            if (!known.has(b) || a === b) {
                continue;
            }
            const key = [a, b].sort().join("|");
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            edges.push([a, b]);
        }
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { adjacency?: Record<string, string[]>; iterations?: number } | null) ?? {};
    const adjacency: Record<string, string[]> = task.adjacency ?? {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B", "E"],
        D: ["B"],
        E: ["C"],
    };
    const iterations = Math.max(1, Math.min(40, Math.floor(task.iterations ?? 20)));

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const known = new Set(vertices);
    const nodes = makeGraphNodes(vertices);
    const pairs = undirectedEdges(adjacency);
    const neighbors = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    for (const [a, b] of pairs) {
        neighbors.get(a)?.push(b);
        neighbors.get(b)?.push(a);
    }
    for (const list of neighbors.values()) list.sort();

    const arcs: Arc[] = [];
    for (const [a, b] of pairs) {
        arcs.push({ from: a, to: b });
        arcs.push({ from: b, to: a });
    }
    const arcIndex = new Map<string, number>();
    arcs.forEach((arc, index) => arcIndex.set(`${arc.from}|${arc.to}`, index));

    let messages = arcs.map(() => 1);
    let step = 0;

    const centrality = (): Map<string, number> => {
        const scores = new Map<string, number>();
        for (const vertex of vertices) {
            let total = 0;
            for (const source of neighbors.get(vertex) ?? []) {
                total += messages[arcIndex.get(`${source}|${vertex}`) ?? -1] ?? 0;
            }
            scores.set(vertex, total);
        }
        return scores;
    };

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const scores = centrality();
        const maxScore = Math.max(0, ...scores.values());
        for (const node of nodes) {
            const ratio = maxScore > 0 ? (scores.get(String(node.value)) ?? 0) / maxScore : 0;
            node.state = ratio > 0.66 ? "highlight" : ratio > 0.33 ? "visited" : "unvisited";
        }
        const maxMessage = Math.max(0, ...messages);
        const visualEdges: VisualEdge[] = arcs.map((arc, index) => {
            const value = messages[index] ?? 0;
            return {
                id: `arc-${arc.from}-${arc.to}`,
                sourceId: `node-${arc.from}`,
                targetId: `node-${arc.to}`,
                label: value.toFixed(3),
                state: value === maxMessage && maxMessage > 0 ? "active" : "idle",
                directed: true,
            };
        });
        const scoreObject: Record<string, number> = {};
        for (const [vertex, score] of scores) {
            scoreObject[vertex] = Number(score.toFixed(8));
        }
        const messageObject: Record<string, number> = {};
        arcs.forEach((arc, index) => {
            messageObject[`${arc.from}|${arc.to}`] = Number((messages[index] ?? 0).toFixed(10));
        });
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { ...meta, messages: messageObject, centrality: scoreObject },
        };
    };

    yield snapshot(
        0,
        `Built ${arcs.length} directed arcs from ${pairs.length} undirected edge(s).`,
        { vertices: vertices.length, edges: pairs.length },
    );

    if (arcs.length === 0) {
        yield snapshot(7, "No edges: every non-backtracking score is zero.");
        return;
    }

    const normalize = (): number => {
        const norm = Math.sqrt(messages.reduce((acc, value) => acc + value * value, 0)) || 1;
        messages = messages.map((value) => value / norm);
        return norm;
    };

    normalize();
    yield snapshot(1, "Initialized every arc message to 1 and normalized to unit length.");

    for (let round = 1; round <= iterations; round += 1) {
        yield snapshot(2, `Round ${round}: propagate messages along non-backtracking arcs.`, {
            round,
        });

        const next = arcs.map((arc) => {
            let total = 0;
            for (const source of neighbors.get(arc.from) ?? []) {
                if (source === arc.to) {
                    continue;
                }
                total += messages[arcIndex.get(`${source}|${arc.from}`) ?? -1] ?? 0;
            }
            return total;
        });
        const nextMax = Math.max(0, ...next);
        yield snapshot(
            3,
            `Computed the next message for every arc (largest ${nextMax.toFixed(4)}).`,
            { round },
        );

        messages = next;
        yield snapshot(4, "Replaced the old messages with the propagated values.", { round });

        const norm = normalize();
        yield snapshot(5, `Normalized messages by the Euclidean norm ${norm.toFixed(4)}.`, {
            round,
            norm: Number(norm.toFixed(8)),
        });
    }

    const finalScores = centrality();
    const ranking = [...finalScores.entries()].sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
    yield snapshot(
        6,
        `Summed incoming messages: ${ranking.map(([v, s]) => `${v}=${s.toFixed(3)}`).join(", ")}.`,
    );
    yield snapshot(
        7,
        `Most central vertex is ${ranking[0]?.[0] ?? "none"} by the non-backtracking score.`,
        { top: ranking[0]?.[0] ?? "" },
    );
}

const module: AlgorithmModule = {
    id: "non-backtracking-centrality",
    name: "Non-Backtracking Centrality",
    category: "graph",
    complexity: { time: "O(R * E * Delta)", space: "O(V + E)" },
    defaultInput: {
        adjacency: {
            A: ["B", "C"],
            B: ["A", "C", "D"],
            C: ["A", "B", "E"],
            D: ["B"],
            E: ["C"],
        },
        iterations: 20,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build one directed arc for each direction of every edge",
        "initialize every arc message to 1 and normalize",
        "repeat for a fixed number of rounds",
        "  for each arc u -> v: new[u -> v] <- sum of messages w -> u with w != v",
        "  replace the messages with the new values",
        "  normalize the messages by their Euclidean norm",
        "vertex score(v) <- sum of incoming messages u -> v",
        "report the vertices ranked by non-backtracking score",
    ],
    education: {
        intuition:
            "A random walk that is not allowed to reverse direction sees the graph differently from an ordinary walk. Messages travel along arcs, and a vertex only forwards a message to a neighbor that the message did not just come from. The stable pattern of this traffic is an eigenvector, and the traffic arriving at a vertex measures how deeply it sits in the non-backtracking core of the graph.",
        invariants: [
            "Every round multiplies the message vector by the same arc-to-arc transfer matrix.",
            "The Euclidean norm of the message vector stays 1 after normalization.",
            "A vertex score is the sum of the messages on arcs entering it.",
        ],
        correctness:
            "The transfer matrix is nonnegative, so the Perron-Frobenius theorem guarantees a positive dominant eigenvector. Power iteration from a positive vector converges to it whenever the dominant eigenvalue is simple, which holds for a connected nonempty graph. The normalized limit is the non-backtracking centrality, and summing incoming arcs projects it from arcs back onto vertices.",
        complexityRationale:
            "Updating one arc inspects the neighbors of its source except one, so a round costs O(E Delta) in the worst case and O(E) on bounded-degree graphs. Messages and arcs each take O(E) storage, and the vertex map takes O(V).",
        uses: [
            "Measuring node importance without the self-reinforcing hub effect",
            "Analyzing percolation and epidemic thresholds on networks",
            "Community detection on sparse graphs",
        ],
        references: [
            "Krzakala et al., Spectral redemption in clustering sparse networks, PNAS 2013",
            "Martin, Zhang and Newman, Localization and centrality in networks, Physical Review E 2014",
        ],
        workedExample:
            "On a star with three leaves, each leaf sends 1 to the center and the center sends 2 to each leaf (the sum of the other two leaves). After normalization the center has the largest vertex score, because all three leaf messages enter it while a leaf receives only the center's message.",
    },
};

export default module;
