/**
 * hypercube-routing.ts – E-cube (bit-fixing) routing on a hypercube.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A d-dimensional hypercube Q_d has one vertex per d-bit string and an edge
 * between strings that differ in exactly one bit. Routing a packet from a
 * source to a target is therefore simple: compare the current address with the
 * target, flip the first bit where they disagree, and repeat. Every flip moves
 * along a real edge and fixes one bit, so the walk ends after exactly the
 * Hamming distance between the two addresses.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^d) to materialize the cube, O(d) for the route itself
 *   Space: O(2^d) for the vertices and edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current address is YELLOW (active).
 *   - The destination is BLUE (highlight).
 *   - Vertices and edges already on the route are GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The route is the shortest possible path in Q_d.
 *   - The bit order is fixed, so the whole frame sequence is deterministic.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HypercubeInput {
    dimension?: number;
    source?: string;
    target?: string;
}

/** Render a nonnegative integer as a zero-padded bit string. */
function toBits(value: number, dimension: number): string {
    return value.toString(2).padStart(dimension, "0");
}

/** Flip one bit of a bit string. */
function flipBit(bits: string, position: number): string {
    const flipped = bits[position] === "1" ? "0" : "1";
    return bits.slice(0, position) + flipped + bits.slice(position + 1);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HypercubeInput | null) ?? {};
    const dimension = Math.max(1, Math.min(5, Math.trunc(task.dimension ?? 3)));
    const total = 1 << dimension;
    const labels = Array.from({ length: total }, (_, value) => toBits(value, dimension));
    const known = new Set(labels);

    const sourceCandidate = task.source;
    const targetCandidate = task.target;
    const source =
        typeof sourceCandidate === "string" && known.has(sourceCandidate)
            ? sourceCandidate
            : labels[0];
    const target =
        typeof targetCandidate === "string" && known.has(targetCandidate)
            ? targetCandidate
            : labels[total - 1];

    const nodes: VisualEntity[] = labels.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));

    const edges: VisualEdge[] = [];
    for (let value = 0; value < total; value += 1) {
        for (let bit = 0; bit < dimension; bit += 1) {
            const neighbor = value ^ (1 << bit);
            if (neighbor > value) {
                const from = labels[value];
                const to = labels[neighbor];
                edges.push({
                    id: `edge-${from}-${to}`,
                    sourceId: `node-${from}`,
                    targetId: `node-${to}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edgeByKey = new Map(
        edges.map((edge) => [[edge.sourceId, edge.targetId].sort().join("|"), edge]),
    );

    let step = 0;
    const frame = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    const sourceNode = nodeById.get(`node-${source}`);
    const targetNode = nodeById.get(`node-${target}`);
    if (sourceNode) {
        sourceNode.state = "active";
    }
    if (targetNode) {
        targetNode.state = "highlight";
    }

    const path: string[] = [source];
    yield frame(
        `Hypercube Q_${dimension} has ${total} vertices. Route ${source} to ${target}.`,
        0,
        { vertices: total, edges: edges.length, path: [...path] },
    );

    let current = source;
    yield frame(`Start at ${current}; every step flips one mismatching bit.`, 1, {
        current,
        target,
        path: [...path],
    });

    while (current !== target) {
        yield frame(`Compare ${current} with ${target}: they still differ.`, 2, {
            current,
            target,
            path: [...path],
        });

        let position = 0;
        while (position < dimension && current[position] === target[position]) {
            position += 1;
        }

        yield frame(`First mismatch is bit ${position}; flip it to match the target.`, 3, {
            current,
            target,
            bit: position,
            path: [...path],
        });

        const next = flipBit(current, position);
        yield frame(`Flipping bit ${position} turns ${current} into ${next}.`, 4, {
            current,
            target,
            bit: position,
            next,
            path: [...path],
        });

        const key = [`node-${current}`, `node-${next}`].sort().join("|");
        const edge = edgeByKey.get(key);
        if (edge) {
            edge.state = "path";
        }
        const nextNode = nodeById.get(`node-${next}`);
        if (nextNode) {
            nextNode.state = "active";
        }
        const currentNode = nodeById.get(`node-${current}`);
        if (currentNode) {
            currentNode.state = "path";
        }

        yield frame(`Traverse ${current} – ${next}, marking the edge as part of the route.`, 5, {
            current,
            target,
            next,
            path: [...path, next],
        });

        current = next;
        path.push(current);
        yield frame(`Arrive at ${current}; continue from the new address.`, 6, {
            current,
            target,
            path: [...path],
        });
    }

    yield frame(`No mismatch remains: ${current} equals ${target}.`, 2, {
        current,
        target,
        path: [...path],
    });

    yield frame(
        `Route complete after ${path.length - 1} step(s); that is the Hamming distance.`,
        7,
        { current, target, steps: path.length - 1, path: [...path] },
    );
}

const module: AlgorithmModule = {
    id: "hypercube-routing",
    name: "Hypercube Routing",
    category: "graph",
    complexity: { time: "O(2^d)", space: "O(2^d)" },
    defaultInput: { dimension: 3, source: "000", target: "101" },
    visualType: "graph",
    run,
    pseudocode: [
        "build Q_d: one vertex per d-bit string, edges between strings differing in one bit",
        "current ← source",
        "while current ≠ target",
        "b ← first bit position where current and target differ",
        "next ← current with bit b flipped",
        "highlight the edge current–next and move along it",
        "current ← next",
        "done: the route length equals the Hamming distance",
    ],
    education: {
        intuition:
            "Each address in a hypercube is a bit string, and each link changes exactly one bit. To reach a target, fix the mismatching bits one at a time: every flip follows a real link, removes one difference, and never disturbs the bits that already match.",
        invariants: [
            "Every vertex reached so far sits at a Hamming distance from the target equal to the number of bits still to fix.",
            "Bits fixed in earlier steps are never flipped again.",
            "Every traversed edge joins addresses that differ in exactly one bit.",
        ],
        correctness:
            "Let k be the Hamming distance from the current address to the target. Flipping one mismatching bit produces a neighbor at distance k - 1, so after at most k steps the distance is zero. No path can do better than k because a single link changes only one bit, so the walk is optimal.",
        complexityRationale:
            "Q_d has 2^d vertices and d·2^(d-1) edges, so writing the whole graph costs O(2^d) time and space. The route itself visits at most d vertices, one per bit, which is O(d).",
        uses: [
            "Interconnection networks for parallel computers",
            "Fault-tolerant message routing in data-center topologies",
            "Teaching distance and parity arguments on graphs",
        ],
        references: [
            "Leighton, Introduction to Parallel Algorithms and Architectures, 1992",
            "Hayes and Mudge, Hypercube Supercomputers, Proceedings of the IEEE, 1989",
        ],
        workedExample:
            "In Q_3, route 000 to 101. Bit 0 differs, so flip it: 001. Bit 2 differs, so flip it: 101. Two flips, which equals the Hamming distance between 000 and 101.",
    },
};

export default module;
