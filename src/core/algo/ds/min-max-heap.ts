/**
 * min-max-heap.ts – Min-Max Heap
 *
 * One array serves both ends: even levels are min levels, odd levels max
 * levels. extract-min and extract-max both run in logarithmic time.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const nonEmpty = (list: VisualEntity[]): VisualEntity[] =>
    list.length > 0
        ? list
        : [
              {
                  id: "empty-note",
                  type: "cell" as const,
                  label: "(empty)",
                  value: 0,
                  state: "idle" as EntityState,
                  x: 0,
                  y: 0,
                  width: 0,
                  height: 0,
                  metadata: { row: 0, col: 0 },
              },
          ];

const isMinLevel = (index: number): boolean => Math.floor(Math.log2(index + 1)) % 2 === 0;

const grandparent = (index: number): number => Math.floor((Math.floor((index - 1) / 2) - 1) / 2);

function heapPush(heap: number[], value: number): number {
    const swap = (a: number, b: number): void => {
        const tmp = heap[a] as number;
        heap[a] = heap[b] as number;
        heap[b] = tmp;
    };
    const bubbleUpMin = (start: number): number => {
        let i = start;
        while (i > 2) {
            const gp = grandparent(i);
            if ((heap[i] ?? 0) < (heap[gp] ?? 0)) {
                swap(i, gp);
                i = gp;
            } else {
                break;
            }
        }
        return i;
    };
    const bubbleUpMax = (start: number): number => {
        let i = start;
        while (i > 2) {
            const gp = grandparent(i);
            if ((heap[i] ?? 0) > (heap[gp] ?? 0)) {
                swap(i, gp);
                i = gp;
            } else {
                break;
            }
        }
        return i;
    };
    heap.push(value);
    let i = heap.length - 1;
    if (i === 0) {
        return 0;
    }
    const parent = Math.floor((i - 1) / 2);
    if (isMinLevel(i)) {
        if ((heap[i] ?? 0) > (heap[parent] ?? 0)) {
            swap(i, parent);
            return bubbleUpMax(parent);
        }
        return bubbleUpMin(i);
    }
    if ((heap[i] ?? 0) < (heap[parent] ?? 0)) {
        swap(i, parent);
        return bubbleUpMin(parent);
    }
    return bubbleUpMax(i);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: number[] } | null) ?? {};
    const keys = task.keys ?? [5, 2, 8, 1, 9];
    let step = 0;

    const heap: number[] = [];
    const snap = (hot: Set<number>, message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nonEmpty(
            heap.map((k, i) => ({
                id: `mm-${i}`,
                type: "cell" as const,
                label: String(k),
                value: k,
                state: (hot.has(i) ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: i },
            })),
        ),
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "grid",
        meta: { stored: heap.length },
    });

    yield snap(new Set(), "Empty min-max heap – even levels min, odd levels max.", 0);
    step += 1;
    for (const k of keys) {
        const at = heapPush(heap, k);
        yield snap(new Set([at]), `Inserted ${k}: [${heap.join(",")}].`, 1);
        step += 1;
    }
    const mn = heap[0] ?? 0;
    yield snap(new Set([0]), `Minimum sits at the root: ${mn}.`, 2);
    step += 1;
    const n = heap.length;
    const candidates = n > 1 ? [heap[1] ?? -Infinity, heap[2] ?? -Infinity] : [mn];
    const mx = Math.max(...candidates);
    yield snap(new Set([heap.indexOf(mx)]), `Maximum sits among the root children: ${mx}.`, 3);
    step += 1;
    yield snap(
        new Set(),
        `Done: ${heap.length} keys stored; min ${mn} and max ${mx} available.`,
        4,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A min-max heap alternates levels: on even depths a node is no larger than its children, and on odd depths no smaller. This lets you peek and remove both the smallest and largest key in logarithmic time from a single array. Think of it as two heaps interleaved by depth.",
        invariants: [
            "Every node at an even depth is less than or equal to all of its descendants.",
            "Every node at an odd depth is greater than or equal to all of its descendants.",
            "The backing array is a complete tree filled level by level.",
        ],
        correctness:
            "The smallest key must sit at the root, which is a min level, and the largest must sit among the root children, which are max levels. Bubble-up compares against parents or grandparents according to level parity, restoring the alternating order on the changed path; all other paths were already valid and remain so.",
        complexityRationale:
            "Bubble and trickle operations climb or descend the heap height, which is O(log n) for a complete tree. The array stores one value per key, so auxiliary space is O(1) beyond the n slots.",
        uses: [
            "Double-ended priority queues",
            "Event simulation needing both earliest and latest deadlines",
            "Scheduling that repeatedly removes both extremes",
        ],
        references: [
            "Atkinson, Sack, Santoro, and Strothotte, Min-Max Heaps and Generalized Priority Queues, CACM 1986",
            "CLRS, Introduction to Algorithms, Chapter 6",
        ],
        workedExample:
            "Insert 5, 2, 8, 1, 9. Root 5 sits at min level 0 while children 2 and 8 occupy max level 1. Key 1 bubbles up to the root as the minimum, and key 9 ends up among the max-level children.",
    },
    id: "min-max-heap",
    name: "Min-Max Heap",
    category: "data-structures",
    complexity: { time: "O(log n)", space: "O(n)" },
    defaultInput: { keys: [5, 2, 8, 1, 9] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize empty min-max heap array",
        "insert key at end alternating levels, bubble up against parent/grandparent by parity",
        "the minimum sits at the root (min level)",
        "the maximum sits among the root children (max level)",
        "done: heap holds all keys with both extremes available",
    ],
};

export default module;
