/**
 * deque-sortable-permutations.ts – Deque Sortable Permutations
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * This module decides whether a double-ended queue can sort the input when
 * every value is pushed to either the front or the back and the deque is then
 * read from its two ends. A deque can be read to sorted output exactly when it
 * is a mountain – an increasing prefix followed by a decreasing suffix – so
 * the search tries both ends for each value and remembers only distinct deque
 * states. It connects sorting to deque automata and permutation patterns.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n) worst case, capped by a state limit
 *   Space: O(number of distinct deque states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current deque is shown as bars, front on the left.
 *   - The value just pushed is YELLOW (comparing).
 *   - The final sorted readout is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every input element is inserted exactly once, at one of the two ends.
 *   - A deque can be read to sorted output iff it is increasing then decreasing.
 *   - Duplicate deque contents are merged, so the search is exact up to the state cap.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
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

const STATE_CAP = 200000;

export interface DequeTrace {
    sortable: boolean;
    capped: boolean;
    witness: number[] | null;
    deque: number[];
    assignment: number[];
    output: number[];
}

/** Read a deque from both ends, always popping the smaller end. */
export function readDeque(deque: number[]): number[] {
    const out: number[] = [];
    let left = 0;
    let right = deque.length - 1;
    while (left <= right) {
        const front = deque[left] as number;
        const back = deque[right] as number;
        if (left === right || front <= back) {
            out.push(front);
            left += 1;
        } else {
            out.push(back);
            right -= 1;
        }
    }
    return out;
}

/** Exact search over both end choices, capped by the number of distinct states. */
export function dequeSortTrace(values: number[]): DequeTrace {
    let states = new Map<string, { deque: number[]; assignment: number[] }>();
    states.set("", { deque: [], assignment: [] });
    let capped = false;
    for (const v of values) {
        const next = new Map<string, { deque: number[]; assignment: number[] }>();
        for (const entry of states.values()) {
            const front = { deque: [v, ...entry.deque], assignment: [...entry.assignment, 0] };
            const back = { deque: [...entry.deque, v], assignment: [...entry.assignment, 1] };
            next.set(front.deque.join(","), front);
            next.set(back.deque.join(","), back);
            if (next.size > STATE_CAP) {
                capped = true;
                break;
            }
        }
        states = next;
        if (capped) break;
    }
    const target = [...values].sort((a, b) => a - b);
    let best: { deque: number[]; assignment: number[] } | null = null;
    let bestSorted = -1;
    for (const entry of states.values()) {
        const read = readDeque(entry.deque);
        let k = 0;
        while (k < read.length && read[k] === target[k]) k += 1;
        if (k > bestSorted) {
            bestSorted = k;
            best = entry;
        }
        if (k === target.length) break;
    }
    const chosen = best ?? { deque: [], assignment: [] };
    const output = readDeque(chosen.deque);
    const sortable = output.length === target.length && output.every((v, i) => v === target[i]);
    return {
        sortable,
        capped,
        witness: sortable ? chosen.deque : null,
        deque: chosen.deque,
        assignment: chosen.assignment,
        output,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [3, 1, 2];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    const trace = dequeSortTrace(arr);
    let step = 0;
    const emit = (
        shown: number[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(shown, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { sortable: trace.sortable, ...extra },
    });

    yield emit(arr, new Map(), "Elements queued before the deque.", 0);
    if (arr.length === 0) {
        yield emit(arr, new Map(), "Empty array – nothing to sort.", 0, { sortable: true });
        return;
    }
    const budget = 24;
    const replay: number[] = [];
    for (let i = 0; i < Math.min(arr.length, budget); i += 1) {
        const v = arr[i] as number;
        const side = trace.assignment[i] ?? 0;
        if (side === 0) replay.unshift(v);
        else replay.push(v);
        yield emit(
            [...replay],
            new Map<number, EntityState>([[side === 0 ? 0 : replay.length - 1, "comparing"]]),
            side === 0
                ? `Push ${v} to the front of the deque.`
                : `Push ${v} to the back of the deque.`,
            side === 0 ? 1 : 2,
            { dequeLength: replay.length },
        );
    }
    if (trace.sortable) {
        yield emit(
            trace.witness ?? [],
            new Map<number, EntityState>(
                (trace.witness ?? []).map((_, i) => [i, "highlight" as EntityState]),
            ),
            "Deque built: it is a mountain, so both ends pop in increasing order.",
            3,
            { dequeLength: (trace.witness ?? []).length },
        );
        yield emit(
            trace.output,
            new Map<number, EntityState>(trace.output.map((_, i) => [i, "sorted" as EntityState])),
            `Deque sortable: output ${trace.output.join(", ")}.`,
            4,
            { output: trace.output.length },
        );
    } else {
        yield emit(
            trace.deque,
            new Map<number, EntityState>(),
            trace.capped
                ? `Search capped after ${STATE_CAP} states; best read was ${trace.output.join(", ")} – no full sorted read found.`
                : `Not deque sortable: the best two-ended read is ${trace.output.join(", ")}, never the sorted order.`,
            3,
            { dequeLength: trace.deque.length },
        );
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "This module studies which input orders a double-ended queue can turn into sorted output. Each value is placed at either the front or the back of the deque, then the deque is read from its two ends. A deque reads out sorted exactly when it is a mountain – increasing up to a peak, then decreasing – because the increasing prefix pops from the front and the decreasing suffix pops from the back. The search tries both ends for every value and merges duplicate states.",
        invariants: [
            "Every input element is inserted exactly once, at one of the two ends.",
            "The two-ended read pops the smaller end first, so it is sorted iff the deque is a mountain.",
            "Merging equal deque states does not change which final deques are reachable.",
        ],
        correctness:
            "Any reachable final deque is a valid outcome of some front/back push schedule, so finding one whose two-ended read is sorted proves sortability. Conversely, if a sorted read exists, its deque is reachable by the schedule that builds it, and the search enumerates all reachable deques (up to a state cap), so it finds it. The search is exact while the number of distinct states stays below the cap.",
        complexityRationale:
            "There are at most 2^n push schedules, so the search is exponential in the worst case; a cap keeps it bounded. Distinct deque states are merged, which is much smaller in practice. Each state stores one deque and its assignment, O(n) space per state.",
        uses: [
            "Characterizing deque-sortable permutation classes",
            "Teaching the link between data structures and sorting",
            "Combinatorics of stack and deque automata",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 1, Section 2.2.1 (stacks and queues)",
            "Bona, Combinatorics of Permutations, chapter on sortable permutations",
        ],
        workedExample:
            "For [3, 1, 2]: push 3 to the back, 1 to the front, 2 to the back – the deque [1, 3, 2] is a mountain, and reading the ends gives [1, 2, 3]. For [2, 3, 1]: 2 back, 3 back, 1 front gives [1, 2, 3], sorted. For [2, 4, 1, 3] every push schedule leaves a deque whose two-ended read is not sorted, so it is not deque sortable.",
    },
    id: "deque-sortable-permutations",
    name: "Deque Sortable Permutations",
    category: "sorting",
    complexity: { time: "O(2^n) worst case", space: "O(states)" },
    defaultInput: [3, 1, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start with input queued before the deque",
        "push the next element to the front of the deque",
        "push the next element to the back of the deque",
        "read the smaller end repeatedly until the deque is empty",
        "done: report whether the readout is fully sorted",
    ],
};
export default module;
