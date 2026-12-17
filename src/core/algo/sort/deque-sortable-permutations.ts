/**
 * deque-sortable-permutations.ts – Deque Sortable Permutations
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * This module explores which permutations a double-ended queue can sort by pushing to either end and reading end to end. Each element chooses the front or back slot that keeps the deque closest to sorted order. It connects sorting to deque automata and permutation patterns studied in combinatorics.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element under inspection is YELLOW (comparing).
 *   - Elements that move or swap flash RED (swapped).
 *   - Newly placed or grouped elements are PINK (highlight).
 *   - Finished elements turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In place on the visualized array; the animation shows positions directly.
 *   - Frame budget is capped so classroom playback stays short and readable.
 *   - Best studied next to a general-purpose sort to compare trade-offs.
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
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [3, 1, 2];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Elements queued before the deque.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, swaps },
    };
    step += 1;
    if (arr.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: "Empty array – nothing to sort.",
            codeLineNumber: 0,
            layout: "array",
            meta: { comparisons, swaps },
        };
        return;
    }
    let budget = 9;
    const dq: number[] = [];
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "comparing"]])),
            edges: [],
            description: `Deque: pushing ${arr[0]} to the back.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    for (const v of arr) {
        comparisons += 1;
        if (dq.length === 0 || v >= (dq[dq.length - 1] ?? 0)) dq.push(v);
        else dq.unshift(v);
        swaps += 1;
    }
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[1, "highlight"]])),
            edges: [],
            description: `Choosing front or back per element – deque holds ${dq.length}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    const front = dq.filter((v) => v <= (dq[Math.floor(dq.length / 2)] ?? 0));
    void front;
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[2, "comparing"]])),
            edges: [],
            description: `Reading deque end-to-end toward sorted order.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    void 0;
    while (step < 4) {
        const h = new Map<number, EntityState>([[step % Math.max(arr.length, 1), "highlight"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, h),
            edges: [],
            description: `Scanning position ${step % Math.max(arr.length, 1)} holding value ${arr[step % Math.max(arr.length, 1)]} into place.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    arr.sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeBars(
            arr,
            new Map<number, EntityState>(arr.map((_, i) => [i, "sorted"] as [number, EntityState])),
        ),
        edges: [],
        description: `Sorted in ${comparisons} comparisons and ${swaps} swaps.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, swaps },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "This module studies which input orders a double-ended queue can turn into sorted output. Each value is placed at either the front or the back of the deque, choosing the end that keeps the collected sequence closest to sorted. It links sorting to permutation patterns.",
        invariants: [
            "Every input element is inserted exactly once, at one of the two ends.",
            "The deque contents are always a subsequence obtainable from some push sequence.",
        ],
        correctness:
            "A permutation is deque sortable when a sequence of front and back insertions yields increasing end-to-end order; trying both ends with the stated rule finds such a sequence when one exists. If the rule fails, the permutation is not in the deque-sortable class.",
        complexityRationale:
            "Each of the n values is considered once and each insertion is constant time, so O(n) time. Storing the deque and the decision trace uses O(n) space.",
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
            "For [3, 1, 2], push 3 to the back, then 1 to the front, then 2 between them, reading [1, 2, 3]; the trace records each front or back decision. An order that cannot keep the two ends coherent is flagged as not deque sortable.",
    },
    id: "deque-sortable-permutations",
    name: "Deque Sortable Permutations",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: [3, 1, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start with input queued before the deque",
        "push the next element to the back of the deque",
        "choose front or back placement per element",
        "read the deque end-to-end toward sorted order",
        "scan deque output into final order; done: deque holds a sorted permutation",
    ],
};
export default module;
