/**
 * harris-michael-list.ts – Harris-Michael Lock-Free Linked List
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * This is the classic lock-free ordered linked list by Harris, refined by
 * Michael. Deletion is two-phase: a node is first marked (logical deletion),
 * then physically unlinked. Any thread that traverses past a marked node helps
 * unlink it, so a thread that stalls after marking cannot block progress.
 * Insertions and lookups retry when they observe a marked node or a changed
 * predecessor, which keeps the structure linearizable without locks.
 *
 * The simulation here runs one step at a time but keeps the exact protocol:
 * mark, help-unlink, retry, link.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Contains / insert / delete: O(n) worst case, O(1) expected contention-free
 *   Space:                      O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every node is a circle labeled `key` (or `key×` when marked).
 *   - Edges are next pointers; H and T are the sentinels.
 *   - The current predecessor is BLUE (active), the current node YELLOW.
 *   - Marked nodes are RED (error); a freshly linked node is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The physical list is always sorted by key.
 *   - Unmarked nodes are exactly the keys currently in the set.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type ListOp =
    | { op: "insert"; key: number; value?: number }
    | { op: "delete"; key: number }
    | { op: "contains"; key: number };

interface ListTask {
    ops?: ListOp[];
}

interface ListNode {
    id: number;
    key: number;
    value: number;
    next: ListNode | null;
    marked: boolean;
}

const DEFAULT_OPS: ListOp[] = [
    { op: "insert", key: 10 },
    { op: "insert", key: 20 },
    { op: "insert", key: 15 },
    { op: "insert", key: 5 },
    { op: "contains", key: 15 },
    { op: "delete", key: 20 },
    { op: "contains", key: 20 },
    { op: "insert", key: 25 },
    { op: "delete", key: 10 },
    { op: "contains", key: 10 },
    { op: "insert", key: 20 },
    { op: "contains", key: 20 },
];

/**
 * The Harris-Michael List generator.
 *
 * @param input `{ ops }` – ordered-set operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ListTask | null) ?? {};
    const ops = task.ops ?? DEFAULT_OPS;

    let idSeq = 0;
    const head: ListNode = { id: idSeq, key: -Infinity, value: 0, next: null, marked: false };
    idSeq += 1;
    const tail: ListNode = { id: idSeq, key: Infinity, value: 0, next: null, marked: false };
    idSeq += 1;
    head.next = tail;

    let step = 0;
    const frames: VisualFrame[] = [];

    const physical = (): ListNode[] => {
        const nodes: ListNode[] = [];
        let node: ListNode | null = head;
        while (node) {
            nodes.push(node);
            node = node.next;
        }
        return nodes;
    };

    const contents = (): number[] =>
        physical()
            .filter((node) => !node.marked && Number.isFinite(node.key))
            .map((node) => node.key)
            .sort((a, b) => a - b);

    const label = (node: ListNode): string => {
        if (node === head) {
            return "H";
        }
        if (node === tail) {
            return "T";
        }
        return `${node.key}${node.marked ? "×" : ""}`;
    };

    const record = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): void => {
        const nodes = physical();
        const entities: VisualEntity[] = nodes.map((node, index) => ({
            id: `node-${node.id}`,
            type: "node",
            label: label(node),
            value: Number.isFinite(node.key) ? node.key : 0,
            state: states.get(node.id) ?? (node.marked ? "error" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: index === 0 ? "root" : `node-${(nodes[index - 1] as ListNode).id}`,
            },
        }));
        const edges: VisualEdge[] = [];
        for (let i = 0; i + 1 < nodes.length; i += 1) {
            edges.push({
                id: `next-${i}`,
                sourceId: `node-${(nodes[i] as ListNode).id}`,
                targetId: `node-${(nodes[i + 1] as ListNode).id}`,
                label: "next",
                state: "idle",
                directed: true,
            });
        }
        frames.push({
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                contents: contents(),
                physical: nodes.filter((node) => Number.isFinite(node.key)).map((node) => node.key),
                marked: nodes
                    .filter((node) => node.marked && Number.isFinite(node.key))
                    .map((node) => node.key),
                ...extra,
            },
        });
        step += 1;
    };

    /** Unlink a marked node and narrate the helping protocol. */
    const helpUnlink = (pred: ListNode, marked: ListNode): void => {
        record(
            `Node ${marked.key} is marked – help unlink it instead of waiting.`,
            3,
            new Map([
                [pred.id, "active"],
                [marked.id, "error"],
            ]),
            { op: "help" },
        );
        if (pred.next === marked) {
            pred.next = marked.next;
        }
        record(
            `Unlinked ${marked.key}: any thread that passes a marked node may do this.`,
            3,
            new Map([[pred.id, "active"]]),
            { op: "help" },
        );
    };

    record("Head H and tail T sentinels with an empty list between them.", 0);

    for (const operation of ops) {
        let result: boolean | null = null;
        for (let attempt = 0; attempt < 10 && result === null; attempt += 1) {
            let pred: ListNode = head;
            let curr: ListNode = head.next as ListNode;
            let retry = false;

            while (curr.key < operation.key) {
                if (curr.marked) {
                    helpUnlink(pred, curr);
                    retry = true;
                    break;
                }
                record(
                    `Walk past ${curr.key}: ${curr.key} < ${operation.key}.`,
                    1,
                    new Map([
                        [pred.id, "active"],
                        [curr.id, "comparing"],
                    ]),
                    { op: operation.op, key: operation.key },
                );
                pred = curr;
                curr = curr.next as ListNode;
            }
            if (retry) {
                record("Retry the operation from the head.", 3, new Map(), {
                    op: operation.op,
                    key: operation.key,
                });
                continue;
            }
            record(
                `Stop at ${label(curr)} for ${operation.key}.`,
                1,
                new Map([
                    [pred.id, "active"],
                    [curr.id, "comparing"],
                ]),
                { op: operation.op, key: operation.key },
            );

            if (curr.marked) {
                helpUnlink(pred, curr);
                record("Retry the operation from the head.", 3, new Map(), {
                    op: operation.op,
                    key: operation.key,
                });
                continue;
            }

            if (operation.op === "contains") {
                result = curr.key === operation.key;
                record(
                    `Contains ${operation.key}: ${result}.`,
                    2,
                    new Map([[curr.id, result ? "sorted" : "unvisited"]]),
                    { op: operation.op, key: operation.key, found: result },
                );
            } else if (operation.op === "delete") {
                if (curr.key !== operation.key) {
                    result = false;
                    record(`Delete ${operation.key}: absent.`, 5, new Map(), {
                        op: operation.op,
                        key: operation.key,
                        found: false,
                    });
                } else {
                    curr.marked = true;
                    result = true;
                    record(
                        `Mark ${operation.key} as deleted – logical deletion first.`,
                        5,
                        new Map([
                            [curr.id, "error"],
                            [pred.id, "active"],
                        ]),
                        { op: operation.op, key: operation.key, found: true },
                    );
                }
            } else if (curr.key === operation.key) {
                result = false;
                record(
                    `Insert ${operation.key}: already present.`,
                    4,
                    new Map([[curr.id, "sorted"]]),
                    {
                        op: operation.op,
                        key: operation.key,
                    },
                );
            } else {
                const node: ListNode = {
                    id: idSeq,
                    key: operation.key,
                    value: operation.value ?? operation.key,
                    next: curr,
                    marked: false,
                };
                idSeq += 1;
                pred.next = node;
                result = true;
                record(
                    `Link ${operation.key} between ${pred === head ? "H" : pred.key} and ${curr === tail ? "T" : curr.key}.`,
                    4,
                    new Map([
                        [node.id, "sorted"],
                        [pred.id, "active"],
                    ]),
                    { op: operation.op, key: operation.key },
                );
            }
        }

        const last = frames[frames.length - 1];
        if (last) {
            last.meta.result = true;
            if (result !== null) {
                last.meta.found = result;
            }
        }
    }

    record(`Done – unmarked nodes form [${contents().join(", ")}].`, 6, new Map(), {
        op: "done",
        result: true,
    });

    for (const frame of frames) {
        yield frame;
    }
}

/** The Harris-Michael List module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A lock-free sorted list cannot simply splice nodes out, because another thread may be reading them. Harris and Michael solved this with two-phase deletion: mark a node as logically gone, then unlink it later. Anyone who walks past a marked node helps with the unlink, so no stalled thread can block the rest. Inserts and lookups retry when they see a marked node or a changed predecessor.",
        invariants: [
            "The physical list, including marked nodes, is sorted by key.",
            "A node is marked at most once and never unmarked.",
            "The unmarked nodes are exactly the keys currently in the set.",
        ],
        correctness:
            "A lookup returns true only for an unmarked node with the exact key, so it never reports a deleted key. Insertion links between a predecessor and successor that bracket the key, preserving sorted order; if either changed or is marked, the operation retries. Marking is the linearization point of a delete. Helping only removes nodes that are already marked, which cannot affect the set's logical contents, so progress is guaranteed even if the original deleter stalls.",
        complexityRationale:
            "A traversal is O(n) in the worst case and O(1) expected per operation without contention. Each node is unlinked once, so helping does amortized constant work per traversal. The list stores one node per live or pending key, O(n) space.",
        uses: [
            "Lock-free hash sets built on a lock-free list (split-ordered lists)",
            "Concurrent ordered maps and Memoization tables",
            "Real-time systems that cannot tolerate lock holders being preempted",
            "Garbage-collected runtimes with lock-free data structures",
        ],
        references: [
            "T. L. Harris, A Pragmatic Implementation of Non-Blocking Linked-Lists, DISC 2001",
            "M. M. Michael, High Performance Dynamic Lock-Free Hash Tables and List-Based Sets, SPAA 2002",
        ],
        workedExample:
            "Insert 10 and 20, then delete 20. The delete only marks the node. A later contains 20 walks to the marked node, helps unlink it, retries, and returns false. Inserting 20 again links a fresh node in sorted position.",
    },
    id: "harris-michael-list",
    name: "Harris-Michael Linked List",
    category: "data-structures",
    complexity: { time: "O(n) worst case, lock-free", space: "O(n)" },
    defaultInput: { ops: DEFAULT_OPS },
    visualType: "tree",
    run,
    pseudocode: [
        "start with head and tail sentinels",
        "search(k): walk curr while curr.key < k, keeping pred",
        "contains(k): report whether the stopped curr has key k and is unmarked",
        "if curr is marked: help unlink it and retry from the head",
        "insert(k): link a new node, or report it already present",
        "delete(k): mark curr, or report it absent",
        "done: the unmarked nodes form the sorted set",
    ],
};

export default module;
