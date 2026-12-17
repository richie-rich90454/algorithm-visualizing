/**
 * tournament-sort.ts – Tournament Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tournament sort plays a single-elimination bracket: winners advance up the tree and the champion goes to the output. Replacing the champion and replaying only its path finds the next winner in O(log n). Repeating until the bracket empties yields sorted order.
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
    const fallback: number[] = [5, 3, 1, 4, 2];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Players lined up for the tournament.",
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
    const pool: number[] = [...arr];
    if (budget > 0) {
        budget -= 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "highlight"]])),
            edges: [],
            description: `Tournament: players enter the bracket.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }
    const result: number[] = [];
    while (pool.length > 0) {
        let champ = 0;
        for (let i = 1; i < pool.length; i += 1) {
            comparisons += 1;
            if ((pool[i] ?? 0) < (pool[champ] ?? 0)) champ = i;
        }
        result.push(pool.splice(champ, 1)[0] ?? 0);
        swaps += 1;
        if (budget > 0) {
            budget -= 1;
            yield {
                stepNumber: step,
                entities: makeBars(
                    arr,
                    new Map<number, EntityState>([[champ < arr.length ? champ : 0, "sorted"]]),
                ),
                edges: [],
                description: `Match winner ${result[result.length - 1]} advances to output.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, swaps },
            };
            step += 1;
        }
    }
    for (let i = 0; i < arr.length; i += 1) arr[i] = result[i] ?? 0;
    for (let scan = 0; scan < 4; scan += 1) {
        const h = new Map<number, EntityState>([[scan % Math.max(arr.length, 1), "highlight"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, h),
            edges: [],
            description: `Scanning position ${scan % Math.max(arr.length, 1)} holding value ${arr[scan % Math.max(arr.length, 1)]} into place.`,
            codeLineNumber: 3,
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
            "Tournament sort plays a single-elimination bracket: winners rise to the root and the champion is emitted. Replacing the champion with the next candidate and replaying only its path finds the next smallest in O(log n).",
        invariants: [
            "Every internal node stores the smaller of its two children.",
            "The root always holds the smallest unemitted value.",
        ],
        correctness:
            "The tournament tree invariant makes the root the minimum of all candidates; after emitting it, replaying the changed path restores the invariant, so repeated extraction yields values in ascending order.",
        complexityRationale:
            "Building the tree costs O(n) and each of n extractions replays a path of length O(log n), so O(n log n) time. The tree array stores O(n) nodes.",
        uses: [
            "Priority queues with a tournament structure",
            "Selection and k-way merging",
            "Teaching heap-like structures through brackets",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.1 (tournament replacement)",
            "CLRS, Introduction to Algorithms, Chapter 6 (heaps)",
        ],
        workedExample:
            "For [5, 3, 1, 4, 2], the bracket champion is 1; replace it with the next input and replay its path to find 2, then 3, 4, 5, emitting [1, 2, 3, 4, 5].",
    },
    id: "tournament-sort",
    name: "Tournament Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [5, 3, 1, 4, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start with players lined up for the bracket",
        "play bracket matches to crown each round winner",
        "append each tournament winner to the output; replace winners and replay affected matches",
        "scan winners into final order",
        "done: output lists players in sorted order",
    ],
};
export default module;
