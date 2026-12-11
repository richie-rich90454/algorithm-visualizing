/**
 * combining-tree.ts - Combining Tree for a Shared Counter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When many threads increment one shared counter, the single memory location
 * becomes a bottleneck. A combining tree spreads the contention: operations
 * arrive at the leaves, each internal node merges the requests of its children
 * into one combined request, and only the root touches the shared counter.
 * The result then travels back down so every operation learns the value it
 * observed, exactly as a fetch-and-add would return it.
 *
 * This is a synchronous instructional model: every node at a level combines in
 * the same round, and children are ordered from left to right.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(operations + nodes) for one round of combining
 *   Space: O(nodes + operations)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per tree node, labeled with its local counter.
 *   - The current level is yellow during the upward phase and green on the way
 *     back down.
 *   - Metadata carries every local counter and the return values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CombiningInput {
    operations?: number;
    leaves?: number;
}

/** One combined request traveling between a node and its parent. */
interface Batch {
    child: number;
    total: number;
    offset: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CombiningInput | null) ?? {};
    const operations = Math.max(1, Math.min(16, Math.floor(Number(task.operations ?? 8)) || 8));
    const requested = Math.max(2, Math.min(8, Math.floor(Number(task.leaves ?? 4)) || 4));
    const leaves = 2 ** Math.floor(Math.log2(requested));
    const depth = Math.log2(leaves);
    const nodeCount = 2 * leaves - 1;
    const root = 0;

    const levelOf = (node: number): number => Math.floor(Math.log2(node + 1));
    const parentOf = (node: number): number => Math.floor((node - 1) / 2);

    const counter: number[] = new Array<number>(nodeCount).fill(0);
    const pre: number[] = new Array<number>(nodeCount).fill(0);
    const incoming: Batch[][] = Array.from({ length: nodeCount }, () => []);
    const groups: Batch[][] = Array.from({ length: nodeCount }, () => []);
    const leafOps: number[][] = Array.from({ length: nodeCount }, () => []);
    const returns: number[] = new Array<number>(operations).fill(-1);

    for (let op = 0; op < operations; op += 1) {
        leafOps[leaves - 1 + (op % leaves)]?.push(op);
    }
    for (let leaf = leaves - 1; leaf < nodeCount; leaf += 1) {
        const ops = leafOps[leaf] ?? [];
        if (ops.length > 0) incoming[leaf]?.push({ child: -1, total: ops.length, offset: 0 });
    }

    let step = 0;
    const makeNodes = (level: number, phase: "up" | "down" | "idle" | "done"): VisualEntity[] =>
        Array.from({ length: nodeCount }, (_, node) => {
            const nodeLevel = levelOf(node);
            let state: EntityState = "idle";
            if (phase === "done") state = "sorted";
            else if (phase === "up") state = nodeLevel === level ? "comparing" : nodeLevel > level ? "visited" : "idle";
            else if (phase === "down") state = nodeLevel === level ? "active" : nodeLevel < level ? "visited" : "idle";
            return {
                id: `node-${node}`,
                type: "node" as const,
                label: `#${node} c=${counter[node]}`,
                value: counter[node] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { level: nodeLevel, counter: counter[node] ?? 0, pending: incoming[node]?.length ?? 0 },
            };
        });
    const edges = Array.from({ length: nodeCount - 1 }, (_, index) => {
        const child = index + 1;
        return {
            id: `edge-${parentOf(child)}-${child}`,
            sourceId: `node-${parentOf(child)}`,
            targetId: `node-${child}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        };
    });
    const emit = (
        description: string,
        codeLineNumber: number,
        level: number,
        phase: "up" | "down" | "idle" | "done",
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(level, phase),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "tree",
        meta: {
            counter: [...counter],
            returns: [...returns],
            level,
            phase,
            rootTotal: counter[root] ?? 0,
        },
    });

    yield emit(`Build a binary tree with ${leaves} leaves and place ${operations} operation(s) at the leaves.`, 0, -1, "idle");
    yield emit("Each leaf holds the operations that arrived there; every node has a local counter starting at zero.", 1, -1, "idle");

    for (let level = depth; level >= 0; level -= 1) {
        const first = 2 ** level - 1;
        const last = 2 ** (level + 1) - 2;
        yield emit(`Upward phase at level ${level}: nodes ${first} through ${last} combine.`, 2, level, "up");
        for (let node = first; node <= last; node += 1) {
            const batches = incoming[node] ?? [];
            if (batches.length === 0) continue;
            pre[node] = counter[node] ?? 0;
            let offset = 0;
            for (const batch of batches) {
                batch.offset = offset;
                offset += batch.total;
            }
            groups[node] = batches;
            counter[node] = (counter[node] ?? 0) + offset;
        }
        yield emit(`Level ${level} combined ${counter[root] ?? 0} request(s) into the root so far.`, 3, level, "up");
        if (level > 0) {
            for (let node = first; node <= last; node += 1) {
                const total = groups[node]?.reduce((sum, batch) => sum + batch.total, 0) ?? 0;
                if (total > 0) incoming[parentOf(node)]?.push({ child: node, total, offset: 0 });
            }
            yield emit(`Each active node sent one combined request to its parent.`, 4, level, "up");
        }
    }
    yield emit(`The root counter is ${counter[root]}, the total of every operation.`, 5, 0, "up");

    const baseForNode: number[] = new Array<number>(nodeCount).fill(0);
    baseForNode[root] = pre[root] ?? 0;
    for (let level = 0; level <= depth; level += 1) {
        const first = 2 ** level - 1;
        const last = 2 ** (level + 1) - 2;
        for (let node = first; node <= last; node += 1) {
            for (const batch of groups[node] ?? []) {
                const base = (baseForNode[node] ?? 0) + batch.offset;
                if (batch.child === -1) {
                    (leafOps[node] ?? []).forEach((op, position) => {
                        returns[op] = base + position;
                    });
                } else {
                    baseForNode[batch.child] = base;
                }
            }
        }
        yield emit(`Downward phase at level ${level}: base values flow back to the children.`, 6, level, "down");
    }

    yield emit(`Done: the return values are [${returns.join(", ")}].`, 7, -1, "done");
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine eight threads all wanting to add one to the same counter. Instead of colliding at one address, they meet in pairs at the leaves of a tree, then the pairs meet again, until a single request reaches the root. On the way back the answer fans out again. The shared address is touched once per tree level instead of once per thread.",
        invariants: [
            "A node's counter equals the sum of every request combined beneath it.",
            "The root counter equals the total number of unit operations.",
            "Each operation receives a distinct return value between zero and the total minus one.",
            "A request is combined at exactly one node per level.",
        ],
        correctness:
            "By induction on the height, each node's batch covers a contiguous range of the linearized operations, its total is the size of that range, and its counter advances by exactly that total. Assigning offsets in child order makes the ranges of sibling batches adjacent and non-overlapping. Propagating the parent's base back down therefore gives every leaf operation the position of its slot in the global order, so the return values form a permutation of zero through the total minus one and the root counter equals the total.",
        complexityRationale:
            "Each node combines its incoming batches once on the way up and distributes them once on the way down, and the total number of batches is bounded by the nodes plus the operations. A round therefore costs linear time in that sum and linear space for the per-node counters, batches, and return values.",
        uses: [
            "Scaling hot counters and locks on multicore machines",
            "Reducing cache-line contention in concurrent data structures",
            "Teaching tree-based synchronization in parallel algorithms courses",
        ],
        references: [
            "Herlihy and Shavit, The Art of Multiprocessor Programming, Chapter 12",
            "Yew, Tzeng, and Lawrie, Distributing Hot-Spot Addressing in Large-Scale Multiprocessors, 1987",
        ],
        workedExample:
            "With four leaves and eight operations, leaves 0 and 2 receive two operations each while leaves 1 and 3 receive none. Combining at the lower level produces totals of two for the active pair, the root adds four, and the return values come back as eight distinct numbers from zero to seven.",
    },
    id: "combining-tree",
    name: "Combining Tree",
    category: "parallel-distributed",
    complexity: { time: "O(operations + nodes)", space: "O(nodes + operations)" },
    defaultInput: { operations: 8, leaves: 4 },
    visualType: "tree",
    run,
    pseudocode: [
        "place each operation at a leaf of the binary tree",
        "let every node keep a local counter",
        "repeat from the leaves up to the root",
        "combine the requests waiting at each node and add their total to its counter",
        "send one combined request from each node to its parent",
        "at the root the shared counter has advanced by all requests",
        "carry the base values back down so every request learns its return value",
        "done: report the return value of each operation",
    ],
};

export default module;
