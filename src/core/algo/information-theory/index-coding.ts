/**
 * index-coding.ts - Index Coding by Clique Cover
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A server holds one message per receiver, and each receiver already knows a
 * subset of the others. A single broadcast must let every receiver recover its
 * own message. Modeling mutual knowledge as an undirected graph, one XOR
 * transmission per clique suffices: every member knows all the other members'
 * messages, so XORing the transmission with what it knows leaves its own
 * message. The module greedily covers the graph with cliques and checks that
 * every receiver decodes.
 *
 *   transmission for clique C = XOR of x_i for i in C
 *   receiver i decodes x_i = transmission XOR (XOR of known x_j, j in C)
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + V^3) for the greedy clique growth
 *   Space: O(V + E) for the graph and the cover
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per message; an edge joins two receivers that know each other.
 *   - The clique being grown is YELLOW (comparing); its members turn GREEN
 *     (sorted) once their transmission is emitted.
 *   - The candidate under test is PINK (highlight).
 *   - meta carries the adjacency lists, the cliques, the transmissions, and
 *     the decoding check for every receiver.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualEdge, VisualFrame } from "@/types";

interface Task {
    knows: number[][];
}

const DEFAULT_KNOWS: number[][] = [[1], [0, 2], [1, 3], [2]];

function normalize(input: unknown): number[][] {
    const task = (input as { knows?: unknown } | null) ?? {};
    if (!Array.isArray(task.knows) || task.knows.length === 0) {
        return DEFAULT_KNOWS.map((list) => [...list]);
    }
    const raw = task.knows as unknown[];
    const n = raw.length;
    return raw.map((entry, receiver) => {
        const list = Array.isArray(entry)
            ? (entry as unknown[])
                  .map(Number)
                  .filter((other) => Number.isInteger(other) && other >= 0 && other < n && other !== receiver)
            : [];
        return [...new Set(list)].sort((a, b) => a - b);
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const knows = normalize(input);
    const n = knows.length;
    const knowsSet = knows.map((list) => new Set(list));
    const adjacency: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => j).filter((j) => j !== i && (knowsSet[i]?.has(j) ?? false) && (knowsSet[j]?.has(i) ?? false)),
    );

    const remaining = new Set(Array.from({ length: n }, (_, i) => i));
    const cliques: number[][] = [];
    const transmissions: string[] = [];
    const decoded: string[] = [];
    let currentClique: number[] = [];
    let candidate = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const covered = new Set(cliques.flat());
        const entities: VisualEntity[] = Array.from({ length: n }, (_, index) => {
            let state: EntityState = "idle";
            if (index === candidate) state = "highlight";
            else if (currentClique.includes(index)) state = "comparing";
            else if (covered.has(index)) state = "sorted";
            return {
                id: `msg-${index}`,
                type: "node",
                label: `x${index}`,
                value: index,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    index,
                    knows: (knows[index] ?? []).join(","),
                    covered: covered.has(index),
                    clique: currentClique.includes(index),
                },
            };
        });
        const edges: VisualEdge[] = [];
        for (let i = 0; i < n; i += 1) {
            for (const j of adjacency[i] ?? []) {
                if (j > i) {
                    edges.push({
                        id: `know-${i}-${j}`,
                        sourceId: `msg-${i}`,
                        targetId: `msg-${j}`,
                        label: "",
                        state: covered.has(i) && covered.has(j) ? "visited" : "idle",
                        directed: false,
                    });
                }
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                adjacency: adjacency.map((list) => list.join(",")),
                cliques: cliques.map((clique) => [...clique]),
                transmissions: [...transmissions],
                decoded: [...decoded],
                remaining: [...remaining].sort((a, b) => a - b),
                cliqueCount: cliques.length,
                ...extra,
            },
        };
    };

    yield frame(`Server holds ${n} messages x0..x${n - 1}; each receiver announces what it knows.`, 0, {
        knows: knows.map((list) => list.join(",")),
    });

    for (let i = 0; i < n; i += 1) {
        for (const j of adjacency[i] ?? []) {
            if (j > i) {
                yield frame(`Receiver ${i} knows x${j} and receiver ${j} knows x${i}: add edge ${i}-${j}.`, 1, {
                    edge: `${i}-${j}`,
                });
            }
        }
    }
    yield frame(`Mutual-knowledge graph has ${adjacency.reduce((sum, list) => sum + list.length, 0) / 2} edge(s).`, 1);

    while (remaining.size > 0) {
        yield frame(`${remaining.size} message(s) still uncovered; open a new clique.`, 2);

        const first = [...remaining].sort((a, b) => a - b)[0] as number;
        currentClique = [first];
        remaining.delete(first);
        yield frame(`Start the clique with the smallest uncovered message x${first}.`, 3, { clique: [...currentClique] });

        let grew = true;
        while (grew) {
            grew = false;
            for (const vertex of [...remaining].sort((a, b) => a - b)) {
                candidate = vertex;
                const adjacentToAll = currentClique.every((member) => adjacency[member]?.includes(vertex));
                yield frame(
                    `Can x${vertex} join {${currentClique.map((m) => `x${m}`).join(", ")}}? ${adjacentToAll ? "yes" : "no"}.`,
                    4,
                    { candidate: vertex, adjacentToAll },
                );
                if (adjacentToAll) {
                    currentClique.push(vertex);
                    remaining.delete(vertex);
                    grew = true;
                }
            }
        }
        candidate = -1;
        const transmission = [...currentClique].sort((a, b) => a - b).map((m) => `x${m}`).join("^");
        transmissions.push(transmission);
        yield frame(`Emit transmission ${transmission || "0"}.`, 5, { transmission });

        for (const receiver of [...currentClique].sort((a, b) => a - b)) {
            const others = currentClique.filter((m) => m !== receiver);
            const knowsOthers = others.every((m) => knowsSet[receiver]?.has(m));
            decoded.push(`x${receiver}:${knowsOthers ? "ok" : "fail"}`);
            yield frame(
                `Receiver ${receiver} XORs the transmission with {${others.map((m) => `x${m}`).join(", ")}} to recover x${receiver}: ${knowsOthers ? "ok" : "fail"}.`,
                6,
                { receiver, knowsOthers },
            );
        }

        cliques.push([...currentClique]);
        yield frame(`Clique {${currentClique.map((m) => `x${m}`).join(", ")}} covered; ${cliques.length} transmission(s) so far.`, 7, {
            cliqueCount: cliques.length,
        });
        currentClique = [];
    }

    yield frame(`Done: ${cliques.length} transmission(s) let all ${n} receivers decode their messages.`, 8, {
        cliqueCount: cliques.length,
    });
}

const module: AlgorithmModule = {
    id: "index-coding",
    name: "Index Coding (Clique Cover)",
    category: "information-theory",
    complexity: { time: "O(V + E + V^3)", space: "O(V + E)" },
    defaultInput: { knows: DEFAULT_KNOWS },
    visualType: "graph",
    run,
    pseudocode: [
        "input: messages x0..x(n-1) and, for each receiver, the messages it already knows",
        "build an undirected edge i-j when i knows j and j knows i",
        "while some message is not covered",
        "start a clique with the smallest uncovered message",
        "add the smallest uncovered vertex adjacent to every clique member",
        "emit one XOR transmission of the clique's messages",
        "remove the clique: every member decodes its own message from the XOR and its known messages",
        "count the transmission",
        "done: broadcast length equals the number of cliques",
    ],
    education: {
        intuition:
            "When several receivers each want a different message but already know everyone else's in the group, one XOR of the whole group is enough: each receiver cancels the parts it knows and is left with its own message. So the broadcast problem becomes: cover the mutual-knowledge graph with as few cliques as possible. One clique, one transmission.",
        invariants: [
            "Every edge joins two receivers that know each other's message.",
            "The emitted cliques partition the set of messages.",
            "A receiver inside a clique knows every other message of that clique.",
            "The number of transmissions equals the number of cliques.",
        ],
        correctness:
            "For a clique C, the server sends t = XOR of x_i over C. A receiver i in C knows x_j for every other j in C because clique membership means mutual knowledge, so XORing t with those known values cancels them pairwise and leaves x_i. Since the cliques cover every message, every receiver belongs to exactly one and decodes. The greedy is not always optimal (minimum clique cover is NP-hard), but the decoding argument holds for any clique cover it produces.",
        complexityRationale:
            "Building the adjacency lists scans each receiver's knowledge list once, O(V + E). Growing one clique compares each remaining vertex against every member, which is O(V^2) per clique and O(V^3) over at most V cliques. The graph and the cover take O(V + E) space.",
        uses: [
            "Broadcast and caching with receiver side information",
            "Wireless retransmission where clients hold overlapping packets",
            "A combinatorial model for network coding gain",
        ],
        references: [
            "Y. Birk and T. Kol, 'Coding on Demand by an Informed Source', IEEE Transactions on Information Theory, 2006",
            "Z. Bar-Yossef, Y. Birk, T. S. Jayram, T. Kol, 'Index Coding with Side Information', IEEE Transactions on Information Theory, 2011",
            "El Rouayheb, Sprintson, Georghiades, 'On the Index Coding Problem and its Relation to Network Coding and Matroid Theory', 2010",
        ],
        workedExample:
            "For four receivers on a path 0-1-2-3, the greedy takes clique {0,1}, whose XOR x0^x1 lets both decode, then clique {2,3}. Two transmissions replace four separate sends. If receiver 0 knows x1 but receiver 1 does not know x0, no edge exists, and x0 must be sent on its own.",
    },
};

export default module;
