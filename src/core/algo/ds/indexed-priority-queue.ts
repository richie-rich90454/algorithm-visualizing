/**
 * indexed-priority-queue.ts – Indexed Priority Queue (Binary Heap + Position Map)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An indexed priority queue stores (key, priority) pairs in a binary heap and
 * keeps a position map from each key to its heap index. The map turns the
 * usual heap operations into O(1) lookups by key, so decrease-key can find the
 * entry and restore the heap property with a single bubble-up pass. Dijkstra
 * and Prim rely on exactly this operation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Push / pop / decrease-key: O(log n)
 *   Peek / lookup:             O(1)
 *   Space:                     O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the heap array as cells labeled key:priority.
 *   - Row 1 shows the position map as cells labeled key→index.
 *   - The touched entries are YELLOW (comparing); swapped entries are BLUE
 *     (active); a popped entry is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Invariant: positions.get(key) is the heap index of key.
 *   - Invariant: every parent priority is at most its children's priorities.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    key: string;
    priority: number;
}

type Operation =
    | { kind: "push"; key: string; priority: number }
    | { kind: "decrease"; key: string; priority: number }
    | { kind: "pop" };

function makeHeapCells(heap: Entry[], states: Map<number, EntityState>): VisualEntity[] {
    return heap.map((entry, index) => ({
        id: `heap-${index}`,
        type: "cell" as const,
        label: `${entry.key}:${entry.priority}`,
        value: entry.priority,
        state: states.get(index) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, key: entry.key },
    }));
}

function makePositionCells(positions: Map<string, number>, states: Map<string, EntityState>): VisualEntity[] {
    return [...positions.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, index], column) => ({
            id: `pos-${key}`,
            type: "cell" as const,
            label: `${key}→${index}`,
            value: index,
            state: states.get(key) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: column, key },
        }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            operations?: Operation[];
        } | null) ?? {};
    const operations: Operation[] = task.operations ?? [
        { kind: "push", key: "A", priority: 5 },
        { kind: "push", key: "B", priority: 3 },
        { kind: "push", key: "C", priority: 8 },
        { kind: "push", key: "D", priority: 1 },
        { kind: "push", key: "E", priority: 4 },
        { kind: "decrease", key: "C", priority: 0 },
        { kind: "pop" },
        { kind: "pop" },
    ];

    const heap: Entry[] = [];
    const positions = new Map<string, number>();
    const popped: string[] = [];
    let step = 0;

    const frame = (
        line: number,
        description: string,
        heapStates: Map<number, EntityState> = new Map(),
        positionStates: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [
            {
                id: "status",
                type: "cell",
                label: `size ${heap.length}`,
                value: heap.length,
                state: "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: 0 },
            },
            ...makeHeapCells(heap, heapStates),
            ...makePositionCells(positions, positionStates),
        ],
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            size: heap.length,
            minimum: heap[0]?.priority ?? null,
            sizeLabel: `${heap.length} entries`,
            ...extra,
        },
    });

    const swap = (i: number, j: number): void => {
        const a = heap[i];
        const b = heap[j];
        if (!a || !b) {
            return;
        }
        heap[i] = b;
        heap[j] = a;
        positions.set(b.key, i);
        positions.set(a.key, j);
    };

    const bubbleUp = (start: number): Array<{ frame: VisualFrame; index: number }> => {
        const emitted: Array<{ frame: VisualFrame; index: number }> = [];
        let index = start;
        while (index > 0) {
            const parent = Math.floor((index - 1) / 2);
            const child = heap[index];
            const above = heap[parent];
            if (!child || !above) {
                break;
            }
            if (above.priority <= child.priority) {
                emitted.push({
                    frame: frame(
                        2,
                        `Parent ${above.key}:${above.priority} is at most ${child.key}:${child.priority} – heap order holds.`,
                        new Map([
                            [parent, "comparing"],
                            [index, "comparing"],
                        ]),
                        new Map([
                            [above.key, "comparing"],
                            [child.key, "comparing"],
                        ]),
                    ),
                    index,
                });
                break;
            }
            swap(index, parent);
            emitted.push({
                frame: frame(
                    2,
                    `Swapped ${child.key}:${child.priority} above ${above.key}:${above.priority} to restore heap order.`,
                    new Map([
                        [parent, "active"],
                        [index, "comparing"],
                    ]),
                    new Map([
                        [child.key, "active"],
                        [above.key, "comparing"],
                    ]),
                ),
                index: parent,
            });
            index = parent;
        }
        return emitted;
    };

    const siftDown = (start: number): Array<{ frame: VisualFrame; index: number }> => {
        const emitted: Array<{ frame: VisualFrame; index: number }> = [];
        let index = start;
        for (;;) {
            const left = 2 * index + 1;
            const right = 2 * index + 2;
            let smallest = index;
            const current = heap[index];
            const leftEntry = heap[left];
            const rightEntry = heap[right];
            if (leftEntry && current && leftEntry.priority < (heap[smallest]?.priority ?? Infinity)) {
                smallest = left;
            }
            const smallestEntry = heap[smallest];
            if (rightEntry && smallestEntry && rightEntry.priority < smallestEntry.priority) {
                smallest = right;
            }
            if (smallest === index) {
                emitted.push({
                    frame: frame(
                        5,
                        `No child of ${current?.key ?? "?"} is smaller – the heap property holds.`,
                        new Map([[index, "comparing"]]),
                        current ? new Map([[current.key, "comparing"]]) : new Map(),
                    ),
                    index,
                });
                break;
            }
            const child = heap[smallest];
            swap(index, smallest);
            emitted.push({
                frame: frame(
                    5,
                    `Sifted ${child?.key ?? "?"} up past ${current?.key ?? "?"} during the down pass.`,
                    new Map([
                        [index, "comparing"],
                        [smallest, "active"],
                    ]),
                    child && current
                        ? new Map([
                              [child.key, "active"],
                              [current.key, "comparing"],
                          ])
                        : new Map(),
                ),
                index: smallest,
            });
            index = smallest;
        }
        return emitted;
    };

    yield frame(0, "Indexed priority queue ready – empty heap and empty position map.");
    for (const operation of operations) {
        if (operation.kind === "push") {
            const entry: Entry = { key: operation.key, priority: operation.priority };
            heap.push(entry);
            const index = heap.length - 1;
            positions.set(entry.key, index);
            yield frame(
                1,
                `Pushed ${entry.key} with priority ${entry.priority} at heap index ${index}.`,
                new Map([[index, "active"]]),
                new Map([[entry.key, "active"]]),
            );
            for (const swapFrame of bubbleUp(index)) {
                yield swapFrame.frame;
            }
        } else if (operation.kind === "decrease") {
            const index = positions.get(operation.key);
            const entry = index === undefined ? undefined : heap[index];
            if (index === undefined || !entry) {
                yield frame(3, `Key ${operation.key} is not in the heap – decrease skipped.`);
                continue;
            }
            entry.priority = Math.min(entry.priority, operation.priority);
            yield frame(
                3,
                `Lowered ${entry.key} to priority ${entry.priority}; bubbling it up from index ${index}.`,
                new Map([[index, "active"]]),
                new Map([[entry.key, "active"]]),
            );
            for (const swapFrame of bubbleUp(index)) {
                yield swapFrame.frame;
            }
        } else {
            const top = heap[0];
            if (!top) {
                yield frame(4, "Heap is empty – nothing to pop.");
                continue;
            }
            yield frame(
                4,
                `Popping the minimum ${top.key}:${top.priority} from the root.`,
                new Map([[0, "comparing"]]),
                new Map([[top.key, "comparing"]]),
            );
            const last = heap.pop();
            positions.delete(top.key);
            if (last && heap.length > 0) {
                heap[0] = last;
                positions.set(last.key, 0);
            }
            popped.push(top.key);
            for (const siftFrame of siftDown(0)) {
                yield siftFrame.frame;
            }
        }
    }

    yield frame(
        6,
        `Operations complete – popped ${popped.join(", ") || "nothing"}; minimum is ${heap[0]?.priority ?? "none"}.`,
        new Map(),
        new Map(),
        { popped: popped.join(",") },
    );
}

const module: AlgorithmModule = {
    id: "indexed-priority-queue",
    name: "Indexed Priority Queue",
    category: "data-structures",
    complexity: { time: "O(log n) push, pop, decrease-key", space: "O(n)" },
    defaultInput: {
        operations: [
            { kind: "push", key: "A", priority: 5 },
            { kind: "push", key: "B", priority: 3 },
            { kind: "push", key: "C", priority: 8 },
            { kind: "push", key: "D", priority: 1 },
            { kind: "push", key: "E", priority: 4 },
            { kind: "decrease", key: "C", priority: 0 },
            { kind: "pop" },
            { kind: "pop" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty heap array and an empty position map",
        "push (key, priority): append the entry and record its index",
        "bubble up while the parent priority is larger, swapping and updating positions",
        "decrease-key: lower the entry's priority, then bubble up",
        "pop-min: take the root entry and move the last entry to the root",
        "sift down while a child priority is smaller, updating positions",
        "done: return the removed entries and the final position map",
    ],
    education: {
        intuition:
            "A binary heap gives logarithmic push and pop, but it cannot find an arbitrary entry. The indexed variant adds a map from key to heap index, so an entry can be located instantly and its priority lowered in place. This is the operation Dijkstra and Prim need when a shorter distance is discovered.",
        invariants: [
            "positions.get(key) equals the index of key in the heap array.",
            "Every parent priority is less than or equal to the priorities of its children.",
            "The heap contains exactly the keys present in the position map.",
        ],
        correctness:
            "Appending an entry and bubbling it up restores the heap property because only the new entry can violate it, and each swap fixes one parent-child inversion. Lowering a priority can only violate order along the path to the root, which the same bubble-up repairs. Popping the root and sifting the last entry down restores order because every subtree was already a heap and only the new root can violate it.",
        complexityRationale:
            "A heap has height floor(log2 n), so bubble-up and sift-down perform at most that many swaps. Each swap updates two map entries in constant time. The map and heap together hold n entries, so space is linear.",
        uses: [
            "Decrease-key in Dijkstra and Prim implementations",
            "Event schedulers that reschedule a pending event",
            "A* open lists that update a state's best cost",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 6",
            "Sedgewick and Wayne, Algorithms, 4th edition, priority queues",
        ],
        workedExample:
            "Push A:5, B:3, C:8, D:1, E:4. The heap settles as D:1 at the root with children B:3 and C:8, and grandchildren A:5 and E:4. Lowering C to 0 swaps it with the root, so the minimum becomes C:0. Popping returns C, and D:1 is sifted back to the root.",
    },
};

export default module;
