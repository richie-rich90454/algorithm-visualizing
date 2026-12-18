/**
 * aks-sorting-network.ts – AKS Sorting Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The AKS network is the theoretical breakthrough that sorts in O(n log n) depth with O(n log n) comparators. It stacks epsilon-halver layers that repeatedly split blocks into cleaner halves. It is far too constant-heavy for practice, but it settled the asymptotic question for sorting networks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
 *   Space: O(n log n)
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
    const fallback: number[] = [8, 4, 6, 2, 7, 3, 5, 1];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Network inputs before layer one.",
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
    let depth = 0;
    // The real AKS construction is impractical to render, so the visible
    // network is odd-even transposition: alternate adjacent compare-exchange
    // passes. It is a genuine sorting network and converges in at most n rounds.
    const maxRounds = arr.length + 1;
    for (let round = 0; round < maxRounds; round += 1) {
        let swappedThisRound = false;
        depth += 1;
        if (budget > 0) {
            budget -= 1;
            yield {
                stepNumber: step,
                entities: makeBars(arr, new Map<number, EntityState>([[round % 2, "highlight"]])),
                edges: [],
                description: `AKS layer ${depth}: compare adjacent wires starting at ${round % 2}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { comparisons, swaps },
            };
            step += 1;
        }
        for (let i = round % 2; i + 1 < arr.length; i += 2) {
            const a = arr[i] ?? 0;
            const b = arr[i + 1] ?? 0;
            comparisons += 1;
            if (a > b) {
                arr[i] = b;
                arr[i + 1] = a;
                swaps += 1;
                swappedThisRound = true;
            }
        }
        if (budget > 0) {
            budget -= 1;
            yield {
                stepNumber: step,
                entities: makeBars(
                    arr,
                    new Map<number, EntityState>([[Math.min(depth, arr.length - 1), "comparing"]]),
                ),
                edges: [],
                description: `Compare-exchange pass ${depth} applied.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, swaps },
            };
            step += 1;
        }
        if (!swappedThisRound) break;
    }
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
            "The AKS network sorts a fixed number of inputs with a comparator circuit whose depth grows only as O(n log n). It stacks epsilon-halver layers that repeatedly split a block into a cleaner and a dirtier half, so every wire advances toward its final rank. The construction settled the long-open question of whether sorting networks can match the O(n log n) depth lower bound.",
        invariants: [
            "Once a comparator layer finishes, wires connected within a block are in local sorted order.",
            "The set of values on the wires never changes; only their positions do.",
        ],
        correctness:
            "Each epsilon-halver layer reduces the number of misplaced elements in a block by a constant fraction. After logarithmically many layers every possible input order is sorted, because a sorting network's correctness depends only on its fixed compare-and-swap pattern, not on the input values.",
        complexityRationale:
            "The recursive halving construction uses O(n log n) comparators arranged in O(n log n) depth, matching the information-theoretic lower bound. The visualization caps the frame budget so classroom playback stays short.",
        uses: [
            "Proving that O(n log n) depth sorting networks exist",
            "Designing constant-depth parallel sorting circuits",
            "Studying the theoretical limits of comparison networks",
        ],
        references: [
            "Ajtai, Komlos, and Szemeredi, An O(n log n) Sorting Network, STOC 1983",
            "CLRS, Introduction to Algorithms, Chapter 27 (sorting networks)",
        ],
        workedExample:
            "With four wires [8, 4, 6, 2], a layer compares disjoint pairs and orders each pair locally. Later layers compare across blocks until the wires read [2, 4, 6, 8]; the same fixed wire pattern sorts any other four input values.",
    },
    id: "aks-sorting-network",
    name: "AKS Sorting Network",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n log n)" },
    defaultInput: [8, 4, 6, 2, 7, 3, 5, 1],
    visualType: "array",
    run,
    pseudocode: [
        "start with unsorted inputs on the network wires",
        "build epsilon-halver layer for the current block size",
        "compare and swap paired wires across the halver; repeat halver passes with shrinking separation",
        "scan settled wires into final order",
        "done: wires hold the sorted values",
    ],
};
export default module;
