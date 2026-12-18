/**
 * bucket-brigade-qram.ts - Bucket-Brigade Quantum RAM Routing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bucket-brigade QRAM stores classical data at the leaves of a binary tree and
 * uses address qubits to route a query down the tree. At every level the next
 * address bit sends the control to the left or right child, so the control
 * activates exactly the path to the addressed leaf. The stored datum is then
 * swapped onto that path and carried back up to the root, after which the
 * routers are uncomputed. This is a structural simulation of the routing and
 * data movement; it does not model amplitudes or superposition.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(depth) routing steps per query
 *   Space: O(2^depth) for the tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per tree node in heap order.
 *   - The active path is highlighted and the addressed leaf is green.
 *   - The moving datum is shown on the node that currently carries it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    depth?: number;
    address?: number;
    data?: number[];
}

/** Build node bars for the tree with the carrier and path marked. */
function makeNodes(
    depth: number,
    path: number[],
    carrierNode: number,
    carrierValue: number,
): VisualEntity[] {
    const nodes = (1 << (depth + 1)) - 1;
    const pathSet = new Set(path);
    return Array.from({ length: nodes }, (_, index) => {
        let state: EntityState = "idle";
        if (index === carrierNode) state = "comparing";
        else if (pathSet.has(index)) state = "visited";
        const carrying = index === carrierNode;
        return {
            id: `node-${index}`,
            type: "bar" as const,
            label: carrying ? `n${index}=${carrierValue}` : `n${index}`,
            value: carrying ? carrierValue : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                depth: Math.floor(Math.log2(index + 1)),
                onPath: pathSet.has(index),
            },
        };
    });
}

/** The bucket-brigade QRAM generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const depth = Math.max(1, Math.min(4, Math.floor(task.depth ?? 3)));
    const size = 1 << depth;
    const data = Array.from({ length: size }, (_, i) =>
        Array.isArray(task.data) && typeof task.data[i] === "number"
            ? Math.floor(task.data[i]!)
            : (i + 1) * 10,
    );
    const address = ((Math.floor(task.address ?? 5) % size) + size) % size;

    const path: number[] = [0];
    let node = 0;
    let carrierNode = -1;
    let carrierValue = 0;
    let step = 0;

    const meta = (extra: Record<string, number | string | boolean | number[]> = {}) => ({
        depth,
        address,
        size,
        data: [...data],
        path: [...path],
        carrierNode,
        carrierValue,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeNodes(depth, path, carrierNode, carrierValue),
        edges: [],
        description: `Bucket-brigade QRAM with depth ${depth}: ${size} data leaves initialized.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(depth, path, carrierNode, carrierValue),
        edges: [],
        description: `Load address ${address.toString(2).padStart(depth, "0")} and a zero data qubit at the root.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta({ addressBits: address.toString(2).padStart(depth, "0") }),
    };
    step += 1;

    for (let bitIndex = depth - 1; bitIndex >= 0; bitIndex -= 1) {
        const bit = (address >> bitIndex) & 1;
        yield {
            stepNumber: step,
            entities: makeNodes(depth, path, carrierNode, carrierValue),
            edges: [],
            description: `Address bit ${depth - bitIndex} is ${bit}; route toward the ${bit === 0 ? "left" : "right"} child.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta({ bitIndex, bit }),
        };
        step += 1;

        node = 2 * node + 1 + bit;
        path.push(node);
        yield {
            stepNumber: step,
            entities: makeNodes(depth, path, carrierNode, carrierValue),
            edges: [],
            description: `Control reaches node ${node} at depth ${path.length - 1}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta({ bitIndex, bit, node }),
        };
        step += 1;
    }

    carrierNode = node;
    carrierValue = data[address] ?? 0;
    yield {
        stepNumber: step,
        entities: makeNodes(depth, path, carrierNode, carrierValue),
        edges: [],
        description: `At leaf ${node} swap datum ${carrierValue} onto the path.`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta({ leaf: node, datum: carrierValue }),
    };
    step += 1;

    for (let level = path.length - 1; level > 0; level -= 1) {
        const child = path[level]!;
        const parent = path[level - 1]!;
        carrierNode = parent;
        yield {
            stepNumber: step,
            entities: makeNodes(depth, path, carrierNode, carrierValue),
            edges: [],
            description: `Carry datum ${carrierValue} from node ${child} up to node ${parent}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta({ from: child, to: parent, datum: carrierValue }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(depth, [0], carrierNode, carrierValue),
        edges: [],
        description: "Uncompute the routers; only the root keeps the retrieved datum.",
        codeLineNumber: 6,
        layout: "array",
        meta: meta({ node: 0, datum: carrierValue }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(depth, [0], carrierNode, carrierValue),
        edges: [],
        description: `Done: address ${address} returns datum ${carrierValue} at the root.`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta({ retrieved: carrierValue }),
    };
}

/** The bucket-brigade QRAM module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a binary tree of switches where each address bit says go left or go right. A single control travels down the chosen path and stops at one leaf, so only that leaf's datum is touched. The datum then rides back up the same path to the root. Bucket brigade means the control is passed node by node rather than broadcast everywhere, which keeps the number of active operations proportional to the depth.",
        invariants: [
            "The active path starts at the root and grows by one child per address bit.",
            "The final path node is the leaf whose index equals the address.",
            "Exactly one datum is carried, and it moves only along the active path.",
        ],
        correctness:
            "Processing bits from most significant to least, each step appends the child selected by that bit. After d bits the heap index is 2^d - 1 + address, which is precisely the leaf holding that address's datum. Carrying the value up the same path visits every ancestor once and ends at the root, so the root receives exactly the addressed datum. Uncomputing restores the routers because each routing step was its own inverse.",
        complexityRationale:
            "A query touches one node per level on the way down and one per level on the way up, so routing is O(depth) while the tree itself stores 2^(depth+1) - 1 nodes, giving O(2^depth) space.",
        uses: [
            "Quantum random-access memory for amplitude-encoded data",
            "Subroutines in quantum search and linear-system algorithms",
            "Teaching quantum routing and uncomputation",
            "Architectures for fault-tolerant data lookup",
        ],
        references: [
            "Giovannetti, Lloyd, and Maccone, Quantum Random Access Memory, PRL 2008",
            "Giovannetti, Lloyd, and Maccone, Architectures for a Quantum Random Access Memory, PRA 2008",
        ],
        workedExample:
            "With depth 3 and address 5 (binary 101), the control goes right, then left, then right, ending at leaf 12. If that leaf stores 60, the value 60 is swapped out and carried up through nodes 5, 2, and 0, so the root ends holding 60.",
    },
    id: "bucket-brigade-qram",
    name: "Bucket-Brigade QRAM",
    category: "quantum",
    complexity: { time: "O(depth)", space: "O(2^depth)" },
    defaultInput: { depth: 3, address: 5, data: [10, 20, 30, 40, 50, 60, 70, 80] },
    visualType: "array",
    run,
    pseudocode: [
        "prepare a binary tree of router qubits with data at the leaves",
        "load the address bits and a zero data qubit at the root",
        "for each address bit from most to least significant",
        "route the control down the matching child",
        "at the selected leaf swap the stored datum onto the path",
        "propagate the data qubit back up to the root",
        "uncompute the routers to restore the tree",
        "done: the root holds the addressed datum",
    ],
};

export default module;
