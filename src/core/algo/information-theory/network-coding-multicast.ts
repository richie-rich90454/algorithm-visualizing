/**
 * network-coding-multicast.ts - Network Coding on a Shared Bottleneck
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A source holds two bits b1 and b2 that two receivers both want. One edge in
 * the middle of the network is shared by every multicast path, so plain
 * routing can deliver only one bit through it and one receiver always misses a
 * message. Network coding lets the middle node send the xor b1 + b2 instead:
 * each receiver already holds one of the bits on a direct path, so it recovers
 * the other by xoring again. This is the butterfly principle in its smallest
 * form, and it is what makes multicast achieve the min-cut bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for a fixed topology
 *   Space: O(V + E) for nodes and edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are laid out left to right: source, two relays, the coding node,
 *     a broadcast node, and two receivers.
 *   - Each edge is labeled with the symbol it carries in the current frame.
 *   - Receivers turn green once they reconstruct both source bits.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    b1?: number;
    b2?: number;
}

function node(id: string, label: string, x: number, y: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: label,
        state,
        x,
        y,
        width: 44,
        height: 44,
        metadata: {},
    };
}

function edge(
    id: string,
    sourceId: string,
    targetId: string,
    label: string,
    state: EntityState,
): VisualEdge {
    return { id, sourceId, targetId, label, state, directed: true };
}

const POSITIONS: Record<string, [number, number]> = {
    S: [40, 180],
    A: [170, 80],
    B: [170, 280],
    M: [320, 180],
    N: [450, 180],
    R1: [590, 80],
    R2: [590, 280],
};

function nodes(receiverStates: [EntityState, EntityState]): VisualEntity[] {
    const ids: Array<[string, string]> = [
        ["S", "S"],
        ["A", "A"],
        ["B", "B"],
        ["M", "M"],
        ["N", "N"],
        ["R1", "R1"],
        ["R2", "R2"],
    ];
    return ids.map(([id, label]) => {
        const [x, y] = POSITIONS[id] ?? [0, 0];
        const state: EntityState =
            id === "R1" ? receiverStates[0] : id === "R2" ? receiverStates[1] : "idle";
        return node(id, label, x, y, state);
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const b1 = Number(task.b1) ? 1 : 0;
    const b2 = Number(task.b2) ? 1 : 0;
    const xor = b1 ^ b2;

    const labels: Record<string, string> = {
        "S-A": "?",
        "S-B": "?",
        "A-R1": "?",
        "B-R2": "?",
        "A-M": "?",
        "B-M": "?",
        "M-N": "?",
        "N-R1": "?",
        "N-R2": "?",
    };
    const active = new Set<string>();
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        receiverStates: [EntityState, EntityState],
        extra: Record<string, number | boolean | string> = {},
    ): VisualFrame => {
        const edgeDefs: Array<[string, string, string]> = [
            ["S-A", "S", "A"],
            ["S-B", "S", "B"],
            ["A-R1", "A", "R1"],
            ["B-R2", "B", "R2"],
            ["A-M", "A", "M"],
            ["B-M", "B", "M"],
            ["M-N", "M", "N"],
            ["N-R1", "N", "R1"],
            ["N-R2", "N", "R2"],
        ];
        return {
            stepNumber: step++,
            entities: nodes(receiverStates),
            edges: edgeDefs.map(([id, from, to]) =>
                edge(id, from, to, labels[id] ?? "?", active.has(id) ? "active" : "idle"),
            ),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                family: "network-coding-multicast",
                b1,
                b2,
                xor,
                ...extra,
            },
        };
    };

    yield frame("Source S holds two bits; both receivers want both of them.", 0, ["idle", "idle"]);
    active.clear();
    labels["S-A"] = String(b1);
    labels["S-B"] = String(b2);
    active.add("S-A");
    active.add("S-B");
    yield frame(`Source sends b1 = ${b1} to A and b2 = ${b2} to B.`, 1, ["idle", "idle"]);

    active.clear();
    labels["A-R1"] = String(b1);
    labels["A-M"] = String(b1);
    labels["B-R2"] = String(b2);
    labels["B-M"] = String(b2);
    for (const id of ["A-R1", "A-M", "B-R2", "B-M"]) active.add(id);
    yield frame(`A forwards ${b1} to R1 and M; B forwards ${b2} to R2 and M.`, 2, ["idle", "idle"]);

    active.clear();
    labels["M-N"] = String(xor);
    active.add("M-N");
    yield frame(`M computes ${b1} xor ${b2} = ${xor} and sends it on the shared edge.`, 3, [
        "idle",
        "idle",
    ]);

    active.clear();
    labels["N-R1"] = String(xor);
    labels["N-R2"] = String(xor);
    active.add("N-R1");
    active.add("N-R2");
    yield frame(`The xor ${xor} reaches both R1 and R2.`, 4, ["visited", "visited"]);

    active.clear();
    const recovered1 = b1 ^ xor;
    const recovered2 = b2 ^ xor;
    yield frame(
        `R1 recovers ${b1} xor ${xor} = ${recovered1}; R2 recovers ${b2} xor ${xor} = ${recovered2}.`,
        5,
        ["sorted", "sorted"],
    );

    const success = recovered1 === b2 && recovered2 === b1;
    yield frame(
        `Done: R1 has (${b1}, ${recovered1}) and R2 has (${b2}, ${recovered2}); ${success ? "both received both bits" : "a bit was lost"}.`,
        6,
        success ? ["sorted", "sorted"] : ["error", "error"],
        { success, recovered: [recovered1, recovered2] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Routing treats edges as pipes that carry one message each, so a shared pipe becomes a bottleneck. Network coding treats an edge as a channel that may carry any function of the incoming messages. If the shared pipe carries the xor of the two bits, each receiver can undo the xor with the bit it already has, so a single wire serves both receivers at once.",
        invariants: [
            "Every receiver always holds at least one original bit on a direct path.",
            "The shared edge carries the xor of the two source bits.",
            "Xoring the shared symbol with a known bit recovers the other bit.",
        ],
        correctness:
            "R1 receives b1 directly and b1 xor b2 from the network, so b1 xor (b1 xor b2) = b2. R2 receives b2 directly and the same xor, so b2 xor (b1 xor b2) = b1. Both receivers therefore end with both source bits, matching the min-cut of two to each receiver, which no routing scheme can achieve on this topology.",
        complexityRationale:
            "The topology has a constant number of nodes and edges and each frame rewrites edge labels once, so every frame is O(V + E). The saved labels and the frame list use O(V + E) space per frame.",
        uses: [
            "Wireless multicast and device-to-device networks",
            "Content distribution across a shared bottleneck",
            "Teaching the min-cut max-flow view of network coding",
        ],
        references: [
            "Ahlswede, Cai, Li, and Yeung, Network information flow, IEEE Transactions on Information Theory, 2000",
            "Koetter and Medard, An algebraic approach to network coding, IEEE/ACM Transactions on Networking, 2003",
            "Fragouli and Soljanin, Network Coding Fundamentals, 2007",
        ],
        workedExample:
            "With b1 = 1 and b2 = 0 the shared edge carries 1. R1 knows b1 = 1 and computes 1 xor 1 = 0 = b2. R2 knows b2 = 0 and computes 0 xor 1 = 1 = b1. Both receivers finish with the pair (1, 0) even though the bottleneck sent a single bit.",
    },
    id: "network-coding-multicast",
    name: "Network Coding (XOR Bottleneck)",
    category: "information-theory",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { b1: 1, b2: 0 },
    visualType: "graph",
    run,
    pseudocode: [
        "input: source bits b1, b2 and the network topology",
        "source sends b1 to A and b2 to B",
        "A forwards b1 to R1 and M; B forwards b2 to R2 and M",
        "M computes the xor b1 ⊕ b2 and sends it on the shared edge",
        "the xor reaches both receivers R1 and R2",
        "R1 recovers b2 = b1 ⊕ (b1⊕b2); R2 recovers b1 = b2 ⊕ (b1⊕b2)",
        "done: both receivers obtain b1 and b2",
    ],
};

export default module;
