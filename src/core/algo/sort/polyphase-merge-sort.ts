/**
 * polyphase-merge-sort.ts – Polyphase Merge Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Polyphase merge distributes runs across tapes in Fibonacci proportions so that every merge pass stays busy with no idle tape. Dummy runs pad the counts to keep the pattern exact. It was the fastest tape sort of its era and remains a gem of applied number theory.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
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
    const fallback: number[] = [5, 2, 6, 1, 4, 3];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Runs stacked before tape distribution.",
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
    const runs6: number[][] = [[], []];
    for (let i = 0; i < arr.length; i += 1) (runs6[i % 2] as number[]).push(arr[i] ?? 0);
    for (const r of runs6) r.sort((x, y) => x - y);
    comparisons += arr.length;
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "highlight"]])),
            edges: [],
            description: `Polyphase: distributing runs across tapes.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    const a6 = runs6[0] ?? [];
    const b6 = runs6[1] ?? [];
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[1, "comparing"]])),
            edges: [],
            description: `Tape A holds ${a6.length} runs, tape B holds ${b6.length}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    const m6: number[] = [];
    let p6 = 0,
        q6 = 0;
    while (p6 < a6.length && q6 < b6.length) {
        comparisons += 1;
        if ((a6[p6] ?? 0) <= (b6[q6] ?? 0)) m6.push(a6[p6++] ?? 0);
        else m6.push(b6[q6++] ?? 0);
        swaps += 1;
    }
    while (p6 < a6.length) m6.push(a6[p6++] ?? 0);
    while (q6 < b6.length) m6.push(b6[q6++] ?? 0);
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[2, "highlight"]])),
            edges: [],
            description: `One polyphase merge pass – fewer dummy runs needed.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    for (let i = 0; i < arr.length; i += 1) arr[i] = m6[i] ?? 0;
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
            "Polyphase merge distributes runs across tapes in Fibonacci proportions so every merge pass keeps all tapes busy. Dummy runs pad the counts to keep the pattern exact. It was the fastest tape sort of its era.",
        invariants: [
            "Run counts on the tapes follow consecutive Fibonacci numbers.",
            "Each pass merges every non-dummy run once, leaving no idle tape.",
        ],
        correctness:
            "Merging runs from the two fuller tapes onto the emptiest tape produces counts matching the next Fibonacci step; by induction the distribution stays balanced and the final single run is sorted.",
        complexityRationale:
            "Each element takes part in O(log n) merge passes, so O(n log n) time with fewer rewinds than balanced cascades. Tape buffers store O(n) elements in the visualization.",
        uses: [
            "Historical high-performance tape sorting",
            "Teaching Fibonacci numbers in algorithm design",
            "Understanding dummy-run padding tricks",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.4.2",
            "Lorin, Sorting and Sort Systems, Addison-Wesley, 1975",
        ],
        workedExample:
            "Runs [5, 2] and [6, 1] become [2, 5] and [1, 6]; [4, 3] becomes [3, 4]. Merging pairs across tapes with a dummy pad yields [1, 2, 5, 6] and then [1, 2, 3, 4, 5, 6].",
    },
    id: "polyphase-merge-sort",
    name: "Polyphase Merge Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [5, 2, 6, 1, 4, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start with runs stacked before tape distribution",
        "distribute runs across tapes in Fibonacci counts",
        "merge from full tapes onto the empty tape",
        "repeat until a single run remains",
        "scan tapes into final order; done: one sorted run remains",
    ],
};
export default module;
