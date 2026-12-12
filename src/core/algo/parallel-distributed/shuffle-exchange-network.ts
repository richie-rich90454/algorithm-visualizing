/**
 * shuffle-exchange-network.ts - Routing on a Shuffle-Exchange Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The shuffle-exchange network connects n = 2^k nodes with two operations.
 * The shuffle link rotates a node's bits, moving the lowest bit to the top.
 * The exchange link flips the lowest bit. Together they can route any packet
 * from any source to any destination by setting one destination bit at a time:
 * whenever the packet's lowest bit differs from the next destination bit, take
 * the exchange link, then shuffle to bring the following bit into position.
 * This teaching model assumes unlimited buffers, so packets never block.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for routing a full permutation in the model
 *   Space: O(n) for the packet table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Nodes are circles labeled with their index and the packets they hold.
 *   - Shuffle edges and exchange edges are drawn as directed connections.
 *   - A node that just received a packet is CYAN; completed packets are green.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface NetworkInput {
    bits?: number;
    permutation?: number[];
}

interface Packet {
    source: number;
    dest: number;
    node: number;
    round: number;
    done: boolean;
    path: number[];
}

/** Rotate the bits of a node index one position to the right. */
function rotateRight(value: number, bits: number): number {
    return ((value >>> 1) | ((value & 1) << (bits - 1))) >>> 0;
}

function makeNodes(packets: Packet[], movedTo: Set<number>, nodes: number): VisualEntity[] {
    const holding = new Map<number, Packet[]>();
    for (const packet of packets) {
        const list = holding.get(packet.node) ?? [];
        list.push(packet);
        holding.set(packet.node, list);
    }
    return Array.from({ length: nodes }, (_, index) => {
        const here = holding.get(index) ?? [];
        const state: EntityState = movedTo.has(index)
            ? "active"
            : here.some((packet) => packet.done)
              ? "sorted"
              : here.length > 0
                ? "visited"
                : "idle";
        const label = here.length === 0
            ? String(index)
            : `${index}:${here.map((packet) => packet.source).join(",")}`;
        return {
            id: `node-${index}`,
            type: "node" as const,
            label,
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, holding: here.length, done: here.filter((packet) => packet.done).length },
        };
    });
}

function makeEdges(nodes: number, bits: number): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 0; i < nodes; i += 1) {
        edges.push({
            id: `shuffle-${i}`,
            sourceId: `node-${i}`,
            targetId: `node-${rotateRight(i, bits)}`,
            label: "shuffle",
            state: "idle",
            directed: true,
        });
        edges.push({
            id: `exchange-${i}`,
            sourceId: `node-${i}`,
            targetId: `node-${i ^ 1}`,
            label: "exchange",
            state: "idle",
            directed: true,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NetworkInput | null) ?? {};
    const bits = Math.max(2, Math.min(4, Math.floor(Number(task.bits ?? 3)) || 3));
    const nodes = 1 << bits;
    const raw = Array.isArray(task.permutation) ? task.permutation.map((v) => Math.floor(Number(v))) : [];
    const valid =
        raw.length === nodes &&
        [...raw].sort((a, b) => a - b).every((value, index) => value === index);
    const permutation = valid
        ? raw
        : Array.from({ length: nodes }, (_, index) => (index * 5 + 3) % nodes);

    const packets: Packet[] = permutation.map((dest, source) => ({
        source,
        dest,
        node: source,
        round: 0,
        done: source === dest,
        path: [source],
    }));

    const edges = makeEdges(nodes, bits);
    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        movedTo: Set<number>,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(packets, movedTo, nodes),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            nodes,
            bits,
            permutation: permutation.join(","),
            positions: packets.map((packet) => packet.node),
            paths: packets.map((packet) => packet.path.join("-")).join(" | "),
            rounds: Math.max(...packets.map((packet) => packet.round)),
            done: packets.filter((packet) => packet.done).length,
            ...extra,
        },
    });

    yield emit(`Shuffle-exchange network on ${nodes} nodes with ${bits} bits each.`, 0, new Set());
    yield emit(
        `Place one packet at every source; destinations are the permutation [${permutation.join(", ")}].`,
        1,
        new Set(),
    );

    const limit = 2 * bits - 1;
    for (let round = 0; round < limit; round += 1) {
        const pending = packets.filter((packet) => !packet.done);
        if (pending.length === 0) break;

        yield emit(`Round ${round + 1} of at most ${limit}: each pending packet compares its bits.`, 2, new Set());
        yield emit(
            `Compare every packet's lowest bit with the next destination bit (round index modulo ${bits}).`,
            3,
            new Set(),
        );

        const exchanged: number[] = [];
        const shuffled: number[] = [];
        const completed: number[] = [];
        const movedTo = new Set<number>();

        for (const packet of packets) {
            if (packet.done) continue;
            const target = (packet.dest >> (packet.round % bits)) & 1;
            if ((packet.node & 1) !== target) {
                packet.node ^= 1;
                exchanged.push(packet.source);
            }
            if (packet.node !== packet.dest) {
                packet.node = rotateRight(packet.node, bits);
                shuffled.push(packet.source);
            }
            packet.round += 1;
            packet.path.push(packet.node);
            movedTo.add(packet.node);
            if (packet.node === packet.dest) {
                packet.done = true;
                completed.push(packet.source);
            }
        }

        yield emit(
            exchanged.length > 0
                ? `Packets ${exchanged.join(", ")} took the exchange link to flip their lowest bit.`
                : "No packet needed the exchange link this round.",
            4,
            movedTo,
            { exchanged: exchanged.join(",") },
        );
        yield emit(
            shuffled.length > 0
                ? `Packets ${shuffled.join(", ")} took the shuffle link to rotate their bits.`
                : "No packet needed the shuffle link this round.",
            5,
            movedTo,
            { shuffled: shuffled.join(",") },
        );
        if (completed.length > 0) {
            yield emit(
                `Packets ${completed.join(", ")} reached their destinations and stop moving.`,
                6,
                movedTo,
                { completed: completed.join(",") },
            );
        }
    }

    const unrouted = packets.filter((packet) => !packet.done).map((packet) => packet.source);
    yield emit(
        unrouted.length === 0
            ? `Done: all ${nodes} packets routed in at most ${Math.max(...packets.map((packet) => packet.round))} round(s).`
            : `Done with ${unrouted.length} unrouted packet(s): ${unrouted.join(", ")}.`,
        7,
        new Set(),
        { unrouted: unrouted.join(",") },
    );
}

const module: AlgorithmModule = {
    id: "shuffle-exchange-network",
    name: "Shuffle-Exchange Network Routing",
    category: "parallel-distributed",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { bits: 3, permutation: [3, 7, 0, 6, 1, 5, 2, 4] },
    visualType: "graph",
    run,
    education: {
        intuition:
            "Imagine eight chairs in a circle wired so that two cheap moves are always available: rotate everyone one seat, or swap a pair of neighbors. Those two moves generate enough connectivity to send any token anywhere. The routing rule is greedy: look at the next bit the destination wants, flip the token's low bit when it disagrees, then rotate so the next bit becomes the low bit. Repeating this sets the destination bits one by one.",
        invariants: [
            "The shuffle link is a permutation of the node set, so no two packets merge under it.",
            "The exchange link only changes the lowest bit of a node index.",
            "After r rounds a packet's low r destination bits have been set in cyclic order.",
        ],
        correctness:
            "At each round the packet compares its lowest bit with the destination bit at position round modulo k and exchanges when they differ, so that bit becomes correct. The shuffle then rotates the index, moving the corrected bit upward and bringing the next destination bit into the lowest position. After k rounds every destination bit has been set once and the rotations have returned each bit to its original position, so the packet sits exactly at its destination. The routing loop stops a packet as soon as its index equals the destination, so it never moves again.",
        complexityRationale:
            "Each packet needs at most k rounds to match all k bits, and a permutation has n packets, so the model performs O(n log n) link traversals in total. The packet table and the node-edge structure take linear space.",
        uses: [
            "Interconnection networks in parallel machines",
            "Fast Fourier transform data permutations",
            "Teaching bit-fixing routing and network topologies",
        ],
        references: [
            "Stone, Parallel Processing with the Perfect Shuffle, IEEE Transactions on Computers, 1971",
            "Leighton, Introduction to Parallel Algorithms and Architectures, chapter on interconnection networks",
        ],
        workedExample:
            "Route a packet from node 5 (101) to node 2 (010) with three bits. Round one compares low bit 1 with destination bit 0, exchanges to 100, then shuffles to 010, which is already the destination. The packet arrives in two rounds.",
    },
    pseudocode: [
        "start with n nodes and a permutation of destinations",
        "place one packet at every source node",
        "repeat for at most two n minus one rounds",
        "compare each packet's low bit with the next destination bit",
        "if they differ, take the exchange link that flips the low bit",
        "then take the shuffle link that rotates the bits",
        "stop a packet once its node equals its destination",
        "done: report the round count and any packets still unrouted",
    ],
};

export default module;
