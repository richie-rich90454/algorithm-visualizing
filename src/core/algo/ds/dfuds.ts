/**
 * dfuds.ts – Depth-First Unary Degree Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DFUDS encodes an ordered rooted tree as a bit sequence: walk the nodes in
 * preorder and write each node's child count as that many 1s followed by a 0.
 * A single leading 1 makes the result balanced, so the sequence is 2n bits for
 * an n-node tree and can be navigated with rank/select indexes.
 *
 * This is the depth-first sibling of LOUDS (level-order degrees) and the
 * degree-sequence sibling of balanced parentheses (enter/exit events).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Encode / decode: O(n)
 *   Space:           O(n) bits, plus indexes for navigation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the bit sequence, one cell per bit.
 *   - Row 1 names the node whose unary degree block ends at each 0.
 *   - The block being written is YELLOW (comparing); finished blocks are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sequence has exactly n ones and n zeros.
 *   - Every prefix has at least as many ones as zeros.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface DfudsTask {
    parents?: number[];
}

function normalizeParents(input: number[] | undefined): number[] {
    const raw = Array.isArray(input) && input.length > 0 ? input : [-1, 0, 0, 1, 1, 2, 5];
    const parents = raw.slice(0, 12).map((value, index) =>
        index === 0 ? -1 : Math.trunc(value),
    );
    for (let i = 1; i < parents.length; i += 1) {
        const parent = parents[i] as number;
        if (parent < 0 || parent >= i) {
            parents[i] = i - 1;
        }
    }
    return parents;
}

function childrenOf(parents: number[]): number[][] {
    const children: number[][] = parents.map(() => []);
    for (let node = 1; node < parents.length; node += 1) {
        children[parents[node] as number]?.push(node);
    }
    return children;
}

function preorder(children: number[][]): number[] {
    const order: number[] = [];
    const stack: number[] = [0];
    while (stack.length > 0) {
        const node = stack.pop() as number;
        order.push(node);
        const kids = children[node] ?? [];
        for (let i = kids.length - 1; i >= 0; i -= 1) {
            stack.push(kids[i] as number);
        }
    }
    return order;
}

/** Read unary degrees from a DFUDS bit string, in preorder. */
function degreesFromBits(bits: number[]): number[] {
    const degrees: number[] = [];
    let ones = 0;
    for (let i = 1; i < bits.length; i += 1) {
        if (bits[i] === 1) {
            ones += 1;
        } else {
            degrees.push(ones);
            ones = 0;
        }
    }
    return degrees;
}

/**
 * Rebuild parent pointers from preorder degrees by recursive descent.
 *
 * The next `d` subtrees after a node are exactly its children, so the shape
 * is built in preorder-index space and then relabeled with the real node ids.
 */
function decodeParents(degrees: number[], order: number[]): number[] {
    if (degrees.length === 0) {
        return [];
    }
    const shape: number[] = [];
    const stack: Array<{ node: number; remaining: number }> = [];
    const create = (parent: number): void => {
        const node = shape.length;
        shape[node] = parent;
        stack.push({ node, remaining: degrees[node] ?? 0 });
    };
    create(-1);
    while (stack.length > 0) {
        const top = stack[stack.length - 1];
        if (!top || top.remaining === 0) {
            stack.pop();
            continue;
        }
        top.remaining -= 1;
        create(top.node);
    }
    const parents = new Array<number>(order.length).fill(-1);
    for (let index = 0; index < order.length; index += 1) {
        const parent = shape[index] ?? -1;
        parents[order[index] as number] = parent < 0 ? -1 : (order[parent] as number);
    }
    return parents;
}

function bitCells(
    bits: number[],
    highlight: Set<number> = new Set(),
    labels: Map<number, string> = new Map(),
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = bits.map((bit, position) => ({
        id: `bit-${position}`,
        type: "cell" as const,
        label: bit === 1 ? "1" : "0",
        value: bit,
        state: states.get(position) ?? (highlight.has(position) ? "comparing" : "unvisited"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: position },
    }));
    for (const [position, label] of labels) {
        cells.push({
            id: `label-${position}`,
            type: "cell" as const,
            label,
            value: label,
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: position },
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DfudsTask | null) ?? {};
    const parents = normalizeParents(task.parents);
    const nodeCount = parents.length;
    const children = childrenOf(parents);
    const order = preorder(children);

    const bits: number[] = [1];
    const labels = new Map<number, string>();
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        highlight: Set<number> = new Set(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: bitCells(bits, highlight, labels),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            nodes: nodeCount,
            length: bits.length,
            bits: bits.join(""),
            ...extra,
        },
    });

    yield frame(
        `DFUDS of ${nodeCount} nodes: start with the leading 1 that balances the sequence.`,
        0,
    );
    step += 1;

    yield frame(
        `Preorder is [${order.map((node) => `v${node}`).join(", ")}]; each node now writes its child count.`,
        1,
    );
    step += 1;

    for (const node of order) {
        const degree = (children[node] ?? []).length;
        const start = bits.length;
        for (let i = 0; i < degree; i += 1) {
            bits.push(1);
        }
        bits.push(0);
        labels.set(bits.length - 1, `v${node}:${degree}`);
        const block = new Set<number>();
        for (let i = start; i < bits.length; i += 1) {
            block.add(i);
        }
        yield frame(
            `v${node} has ${degree} child${degree === 1 ? "" : "ren"}: append ${"1".repeat(degree)}0.`,
            2,
            block,
            { node, degree },
        );
        step += 1;
    }

    const ones = bits.filter((bit) => bit === 1).length;
    const zeros = bits.length - ones;
    yield frame(
        `Encoding complete: ${ones} ones and ${zeros} zeros, balanced at every prefix.`,
        3,
        new Set(),
        { ones, zeros, balanced: ones === zeros },
    );
    step += 1;

    const degrees = degreesFromBits(bits);
    yield frame(
        `Decode: scan the bits and read each unary degree [${degrees.join(", ")}].`,
        4,
        new Set(),
        { degrees },
    );
    step += 1;

    yield frame(
        "Every 0 closes one degree list; the stack of open nodes tracks who is waiting for children.",
        5,
        new Set(bits.map((bit, position) => (bit === 0 ? position : -1)).filter((p) => p >= 0)),
        {},
    );
    step += 1;

    const decoded = decodeParents(degrees, order);
    yield frame(
        `Rebuilt parents [${decoded.map((parent) => (parent < 0 ? "root" : `v${parent}`)).join(", ")}].`,
        6,
        new Set(),
        { decodedParents: decoded, matches: decoded.join(",") === parents.join(",") },
    );
    step += 1;

    yield frame(
        `Done: ${nodeCount} nodes are stored in ${bits.length} bits and decode back to the same tree.`,
        7,
        new Set(),
        { decodedParents: decoded },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Write each node's child count in unary – d ones then a zero – while walking the tree depth first. A single leading 1 balances the result, so the tree becomes a bit vector that rank and select can navigate without pointers.",
        invariants: [
            "The sequence holds exactly one 1 per node and one 0 per node.",
            "Every prefix has at least as many 1s as 0s.",
            "Nodes appear in preorder, so each unary block belongs to one subtree range.",
        ],
        correctness:
            "Preorder visits a node before any of its descendants, so appending d ones and a zero records exactly its d children. The leading 1 supplies the missing open parenthesis for the root, making the sequence balanced. Decoding with a stack of remaining child slots consumes the degrees in the same preorder and reattaches each node to the top of the stack, which is its parent, so the original tree is recovered.",
        complexityRationale:
            "Encoding touches each node once and writes one bit per edge plus one per node, O(n) time and 2n bits. Decoding scans the bits once and performs one stack operation per node, also O(n). Rank/select indexes over the bit vector make navigation O(1).",
        uses: [
            "Succinct tree representations in compressed text indexes",
            "XML and JSON document stores that need pointer-free navigation",
            "Space-conscious embedded parsers and file-system metadata",
        ],
        references: [
            "Benoit, Demaine, Munro, Raman, Raman, Rao, \"Representing Trees of Higher Degree\", WADS 1999",
            "Navarro, Compact Data Structures: A Practical Approach, Cambridge University Press, 2016",
        ],
        workedExample:
            "For the tree with root children v1 and v2, v1 child v3, and v2 child v4, preorder degrees are 2, 1, 0, 1, 0. The unary blocks are 110, 10, 0, 10, 0; with the leading 1 the sequence is 1 110 10 0 10 0, which decodes back to the same five nodes.",
    },
    id: "dfuds",
    name: "DFUDS Tree Encoding",
    category: "data-structures",
    complexity: { time: "O(n)", space: "O(n) bits" },
    defaultInput: { parents: [-1, 0, 0, 1, 1, 2, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a leading 1 and an empty bit sequence",
        "visit the nodes in preorder and read each child count d",
        "append d ones followed by a single zero for that node",
        "after the last node the sequence has n ones and n zeros",
        "to decode, scan the bits left to right with a stack of open nodes",
        "each zero ends one node's degree list",
        "attach the finished node as the next child of the stack top",
        "done: the bit sequence rebuilds the original tree",
    ],
};

export default module;
