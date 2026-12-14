/**
 * weighted-reservoir-sampling.ts – Weighted Reservoir Sampling (A-Res)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A weighted reservoir keeps a fixed-size random sample of a stream where an
 * item's chance of being sampled is proportional to its weight. The A-Res
 * algorithm (Efraimidis and Spirakis) gives each item the priority key
 *
 *   key = u^(1/weight),   u uniform in (0, 1),
 *
 * and keeps the k items with the largest keys in a min-heap. A new item enters
 * while the heap is not full; afterward it replaces the current minimum only
 * when its key is larger. The heap is the reservoir, so each decision is
 * O(log k) instead of rescanning the sample.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log k) per item
 *   Space: O(k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The heap array is drawn left to right; index 0 is the root and holds the
 *     current minimum key.
 *   - The arriving item is YELLOW (comparing), an inserted or promoted item is
 *     GREEN (sorted), and a discarded item is RED (error).
 *   - The root is always marked as the current minimum.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The heap holds at most k items and satisfies the min-heap property.
 *   - Each sampled item is distinct.
 *   - The sample is a weighted random sample: P(item i is kept) is proportional
 *     to its weight in expectation over the random draws.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A weighted stream item. */
interface WeightedItem {
    id: string;
    weight: number;
}

/** A heap entry: an item plus its priority key. */
interface Entry {
    id: string;
    weight: number;
    key: number;
}

/** A task for the weighted reservoir generator. */
interface WeightedTask {
    items?: WeightedItem[];
    k?: number;
}

/** A deterministic 32-bit string hash. */
function hashString(text: string, seed: number): number {
    let h = (seed ^ 0x9e3779b9) >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        h = Math.imul(h ^ text.charCodeAt(i), 0x85ebca6b) >>> 0;
        h ^= h >>> 13;
    }
    h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
}

/** Uniform draw in (0, 1) from an item id. */
function uniform(id: string): number {
    return (hashString(id, 7) + 1) / 4294967297;
}

/** Priority key that makes inclusion proportional to weight. */
function priority(id: string, weight: number): number {
    return Math.pow(uniform(id), 1 / Math.max(weight, 0.0001));
}

/** Compare two entries by key, breaking ties by id for determinism. */
function less(a: Entry, b: Entry): boolean {
    return a.key < b.key || (a.key === b.key && a.id < b.id);
}

/**
 * The weighted reservoir generator.
 *
 * @param input `{ items, k }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WeightedTask | null) ?? {};
    const items: WeightedItem[] = Array.isArray(task.items)
        ? task.items.slice(0, 40).map((item) => ({
              id: String(item.id),
              weight: Math.max(0.0001, Number(item.weight) || 0.0001),
          }))
        : [
              { id: "a", weight: 1 },
              { id: "b", weight: 3 },
              { id: "c", weight: 2 },
              { id: "d", weight: 5 },
              { id: "e", weight: 1 },
              { id: "f", weight: 4 },
          ];
    const k = Math.max(1, Math.min(Math.trunc(task.k ?? 3), 12));

    const heap: Entry[] = [];
    let step = 0;

    const siftUp = (index: number): void => {
        let child = index;
        while (child > 0) {
            const parent = Math.floor((child - 1) / 2);
            if (!less(heap[child] as Entry, heap[parent] as Entry)) {
                break;
            }
            [heap[child], heap[parent]] = [heap[parent] as Entry, heap[child] as Entry];
            child = parent;
        }
    };

    const siftDown = (index: number): void => {
        let parent = index;
        for (;;) {
            const left = parent * 2 + 1;
            const right = left + 1;
            let smallest = parent;
            if (left < heap.length && less(heap[left] as Entry, heap[smallest] as Entry)) {
                smallest = left;
            }
            if (right < heap.length && less(heap[right] as Entry, heap[smallest] as Entry)) {
                smallest = right;
            }
            if (smallest === parent) {
                return;
            }
            [heap[parent], heap[smallest]] = [heap[smallest] as Entry, heap[parent] as Entry];
            parent = smallest;
        }
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = heap.map((entry, index) => ({
            id: `heap-${index}`,
            type: "cell" as const,
            label: `${entry.id}:${entry.key.toFixed(3)}`,
            value: entry.key,
            state: states.get(index) ?? (index === 0 ? "sorted" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, id: entry.id, weight: entry.weight, key: entry.key },
        }));
        if (entities.length === 0) {
            entities.push({
                id: "heap-empty",
                type: "cell",
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                k,
                size: heap.length,
                heap: heap.map((entry) => entry.id),
                keys: heap.map((entry) => entry.key),
                minimum: heap[0]?.key ?? null,
                sample: [...heap].sort((a, b) => b.key - a.key || a.id.localeCompare(b.id)).map((entry) => entry.id),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Weighted reservoir of size ${k} – the min-heap starts empty.`, 0, new Map(), {
        items: items.length,
    });

    for (const item of items) {
        const u = uniform(item.id);
        yield emit(
            `Item ${item.id}: hash draw u = ${u.toFixed(4)}.`,
            1,
            new Map(),
            { item: item.id, u, weight: item.weight },
        );
        const key = priority(item.id, item.weight);
        yield emit(
            `Priority key = u^(1/${item.weight}) = ${key.toFixed(4)}.`,
            2,
            new Map(),
            { item: item.id, u, key, weight: item.weight },
        );

        if (heap.length < k) {
            heap.push({ id: item.id, weight: item.weight, key });
            siftUp(heap.length - 1);
            const position = heap.findIndex((entry) => entry.id === item.id);
            yield emit(
                `Heap has room – insert ${item.id} and sift up to index ${position}.`,
                3,
                new Map([[position, "sorted"]]),
                { item: item.id, key, inserted: true },
            );
            continue;
        }

        const minimum = heap[0] as Entry;
        if (key > minimum.key) {
            heap[0] = { id: item.id, weight: item.weight, key };
            siftDown(0);
            const position = heap.findIndex((entry) => entry.id === item.id);
            yield emit(
                `${key.toFixed(4)} beats the minimum ${minimum.key.toFixed(4)} – replace ${minimum.id} and sift down to index ${position}.`,
                4,
                new Map([[position, "active"]]),
                { item: item.id, key, evicted: minimum.id, inserted: true },
            );
        } else {
            yield emit(
                `${key.toFixed(4)} does not beat the minimum ${minimum.key.toFixed(4)} – discard ${item.id}.`,
                4,
                new Map(),
                { item: item.id, key, inserted: false },
            );
        }
    }

    const sample = [...heap].sort((a, b) => b.key - a.key || a.id.localeCompare(b.id)).map((entry) => entry.id);
    yield emit(`The heap is a weighted sample: [${sample.join(", ")}].`, 5, new Map(), {
        sample,
    });
    yield emit(`Done – ${sample.length} item${sample.length === 1 ? "" : "s"} kept from ${items.length}.`, 6, new Map(), {
        sample,
        items: items.length,
    });
}

/** The weighted reservoir module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Uniform reservoir sampling gives every item the same chance, but many streams are weighted: a large request should be sampled more often than a tiny one. A-Res solves this by giving each item a random priority whose distribution is stretched by its weight, u to the power 1/w. Comparing priorities then simulates weighted selection, and a size-k min-heap keeps the k largest priorities without ever storing the stream.",
        invariants: [
            "The heap holds at most k entries.",
            "The heap satisfies the min-heap property: every parent key is no larger than its children.",
            "Every retained item is distinct.",
            "The root is the smallest priority currently in the reservoir.",
        ],
        correctness:
            "For an item with weight w, the key u^(1/w) has P(key ≤ t) = t^w for t in [0, 1]. The probability that item i is among the k largest keys is therefore proportional to w_i, by the standard exponential-race argument applied to −ln(u)/w. The heap always contains exactly the k largest keys seen so far: an insertion while there is room keeps everything, and afterward only a key larger than the root can enter, evicting the unique minimum. By induction over the stream, the final heap is the set of k largest keys, which is the weighted sample.",
        complexityRationale:
            "Each item costs one hash and one power for its key, then at most one sift-up or sift-down of height O(log k). Memory is the heap of k entries. The stream itself is never stored.",
        uses: [
            "Weighted sampling in data pipelines and audits",
            "Sampling queries or logs in proportion to cost or size",
            "Approximate aggregation over sketches with per-item weights",
        ],
        references: [
            "P. S. Efraimidis and P. G. Spirakis, Weighted Random Sampling with a Reservoir, Information Processing Letters, 2006",
            "J. S. Vitter, Random Sampling with a Reservoir, ACM Transactions on Mathematical Software, 1985",
            "M. T. Chao, A General Purpose Unequal Probability Sampling Plan, Biometrika, 1982",
        ],
        workedExample:
            "With k = 2 and items a (weight 1), b (weight 4), and c (weight 1), suppose the draws are u_a = 0.8, u_b = 0.5, u_c = 0.9. The keys are 0.8, 0.5^(1/4) ≈ 0.84, and 0.9. The heap first holds a and b; c arrives with key 0.9, beats the minimum 0.8, and evicts a. The final sample is b and c. Repeating the experiment many times keeps b much more often than a or c because its key distribution is concentrated near 1.",
    },
    id: "weighted-reservoir-sampling",
    name: "Weighted Reservoir Sampling",
    category: "data-structures",
    complexity: { time: "O(log k) per item", space: "O(k)" },
    defaultInput: {
        items: [
            { id: "a", weight: 1 },
            { id: "b", weight: 3 },
            { id: "c", weight: 2 },
            { id: "d", weight: 5 },
            { id: "e", weight: 1 },
            { id: "f", weight: 4 },
        ],
        k: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "fix the sample size k and start with an empty min-heap",
        "for each item, draw u from a hash of its id",
        "compute the priority key = u^(1/weight)",
        "while the heap has fewer than k items, insert the item",
        "otherwise replace the minimum when the new key is larger",
        "the heap now holds a sample proportional to weight",
        "done: report the sampled ids and their keys",
    ],
};

export default module;
