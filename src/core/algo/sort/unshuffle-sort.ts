/**
 * unshuffle-sort.ts – UnShuffle Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * UnShuffle sort deals the input into a row of doubly-ended queues and keeps
 * every queue sorted. A value joins an existing queue only when it fits at one
 * of the two ends (at most the front, at least the back); otherwise it opens a
 * new queue. Because each insertion respects the ends, no queue ever needs to
 * be re-sorted. A final drain repeatedly takes the smallest front across all
 * queues, which is exactly a k-way merge. The name comes from the two phases:
 * "shuffle" the values into ordered queues, then merge them back.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) worst case, O(n) on already sorted input
 *   Space: O(n) for the queues
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value being dealt is YELLOW (comparing).
 *   - Values already dealt are PINK (highlight).
 *   - The front chosen during the merge is YELLOW; the merged prefix is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic tie-breaking: equal fronts are drained in queue order.
 *   - Adaptive: nearly sorted input creates few long queues.
 *   - Every frame is derived from the input alone, so playback is repeatable.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = [7, 2, 9, 4, 1, 8, 3, 6, 5];

/** Build one bar entity per displayed value. */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Mark every index below `count` with one state. */
function prefixStates(count: number, state: EntityState): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = 0; i < count; i += 1) {
        states.set(i, state);
    }
    return states;
}

/**
 * The UnShuffle generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...DEFAULT_INPUT];
    const n = arr.length;

    const deques: number[][] = [];
    let step = 0;
    let comparisons = 0;
    let moves = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves, queues: deques.length },
    });

    yield frame(new Map(), "Initial array – deal values into sorted queues.", 0);

    if (n === 0) {
        yield frame(new Map(), "Empty array – nothing to sort.", 0);
        yield frame(new Map(), "Done: the array is empty.", 5);
        return;
    }

    // Phase 1: deal every value into a sorted doubly-ended queue.
    for (let i = 0; i < n; i += 1) {
        const value = arr[i] as number;
        const scan = prefixStates(i, "highlight");
        scan.set(i, "comparing");
        yield frame(scan, `Deal ${value}: search the queues for a matching end.`, 1);

        let target = -1;
        let atFront = false;
        for (let d = 0; d < deques.length; d += 1) {
            const queue = deques[d] as number[];
            const front = queue[0] ?? 0;
            const back = queue[queue.length - 1] ?? 0;
            comparisons += 1;
            if (value <= front) {
                target = d;
                atFront = true;
                break;
            }
            if (value >= back) {
                target = d;
                atFront = false;
                break;
            }
        }

        if (target === -1) {
            deques.push([value]);
        } else if (atFront) {
            (deques[target] as number[]).unshift(value);
        } else {
            (deques[target] as number[]).push(value);
        }
        moves += 1;

        const placed = prefixStates(i + 1, "highlight");
        yield frame(
            placed,
            target === -1
                ? `${value} fits no queue end; open queue ${deques.length - 1}.`
                : `${value} extends the ${atFront ? "front" : "back"} of queue ${target}.`,
            2,
        );
    }

    // Phase 2: drain the queues, always taking the smallest front.
    let written = 0;
    while (written < n) {
        let best = -1;
        for (let d = 0; d < deques.length; d += 1) {
            const queue = deques[d] as number[];
            if (queue.length === 0) continue;
            comparisons += 1;
            if (best === -1 || (queue[0] ?? 0) < ((deques[best] as number[])[0] ?? 0)) {
                best = d;
            }
        }

        const pickStates = prefixStates(written, "sorted");
        if (best !== -1) pickStates.set(written, "comparing");
        yield frame(pickStates, `Smallest front is in queue ${best}.`, 3);

        const next = (deques[best] as number[]).shift() ?? 0;
        arr[written] = next;
        written += 1;
        moves += 1;

        const writeStates = prefixStates(written, "sorted");
        yield frame(writeStates, `Write ${next} into position ${written - 1}.`, 4);
    }

    yield frame(prefixStates(n, "sorted"), `Done: sorted after ${moves} moves.`, 5);
}

const module: AlgorithmModule = {
    id: "unshuffle-sort",
    name: "UnShuffle Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: copy the input into a working array",
        "for each value x: search the queues for one whose front or back can hold x",
        "insert x at that end, or open a new queue when no end fits",
        "while queues remain: pick the queue with the smallest front",
        "move that front value into the next output position",
        "done: the array is sorted",
    ],
    education: {
        intuition:
            "UnShuffle sort keeps a row of queues, each already sorted. A new value is slipped onto the front of a queue if it is no larger than that queue's front, or onto the back if it is no smaller than the back, so the queue stays sorted for free. Values that fit nowhere start a fresh queue. At the end, repeatedly taking the smallest front across all queues merges them into one sorted array.",
        invariants: [
            "Every queue is sorted from front to back at all times.",
            "Each dealt value appears in exactly one queue, so the queues hold a permutation of the input.",
        ],
        correctness:
            "Inserting a value only at an end that keeps the queue ordered preserves the sortedness invariant. During the drain, the smallest front among all non-empty queues is the smallest remaining value overall, because every other value sits behind a front that is at least as large. Writing that minimum next therefore extends a sorted prefix; when all values are written the whole array is sorted.",
        complexityRationale:
            "A value may be compared against every queue, so distribution costs O(n·q) where q is the queue count and is O(n²) in the worst case. The drain is a k-way merge costing O(n·q) comparisons with linear selection, or O(n log q) with a heap. Space is O(n) for the queues. Already sorted input forms a single queue, so both phases are O(n).",
        uses: [
            "Sorting partially ordered data where long sorted stretches appear",
            "Teaching distribution sorts and k-way merging together",
            "Situations where values arrive incrementally and must stay grouped",
        ],
        references: [
            "Dictionary of Algorithms and Data Structures, NIST, entry 'UnShuffle sort'",
            "McLaren, UnShuffle Sort and Ideal Merge, ACM SIGPLAN/SIGACT technical report, 1986",
        ],
        workedExample:
            "Deal [7, 2, 9, 4, 1, 8, 3, 6, 5]. 7 opens queue A=[7]; 2 goes to A's front, A=[2, 7]; 9 extends A's back, A=[2, 7, 9]; 4 fits neither end, so queue B=[4]; 1 and 8 extend A into [1, 2, 7, 8, 9] while 3 and 6 join B into [3, 4, 6]. Draining the fronts gives 1, 2, 3, 4, 5, ... and finishes at [1, 2, 3, 4, 5, 6, 7, 8, 9].",
    },
};

export default module;
