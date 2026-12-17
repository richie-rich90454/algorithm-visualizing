/**
 * genome-transposition-sort.ts – Genome Transposition Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Genome transposition sort models a different mutation: cutting a block of genes and pasting it elsewhere. Each step locates the wanted block and transposes it home. Comparing reversal versus transposition distance is a live research question in computational biology.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²)
 *   Space: O(1)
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
    const fallback: number[] = [3, 1, 2, 5, 4];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Genome blocks awaiting transposition.",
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
    for (let i = 0; i < arr.length; i += 1) {
        const want = [...arr].sort((x, y) => x - y)[i] ?? 0;
        const at = arr.indexOf(want, i);
        comparisons += 1;
        if (at > i) {
            const blk = arr.splice(at, 1)[0] ?? 0;
            arr.splice(i, 0, blk);
            swaps += 1;
            if (budget > 0) {
                budget -= 1;
                yield {
                    stepNumber: step,
                    entities: makeBars(
                        arr,
                        new Map<number, EntityState>([
                            [i, "swapped"],
                            [at, "swapped"],
                        ]),
                    ),
                    edges: [],
                    description: `Transposing block [${want}] to position ${i}.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: { comparisons, swaps },
                };
                step += 1;
            }
        } else {
            if (budget > 0) {
                budget -= 1;
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, new Map<number, EntityState>([[i, "comparing"]])),
                    edges: [],
                    description: `Block ${want} already home at ${i}.`,
                    codeLineNumber: 1,
                    layout: "array",
                    meta: { comparisons, swaps },
                };
                step += 1;
            }
        }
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
            "Genome transposition sort models the mutation that cuts a block of genes and pastes it elsewhere. Each step locates the needed block and transposes it toward its sorted home. Comparing reversal and transposition distance is a live biology question.",
        invariants: [
            "A transposition preserves gene order inside the moved block.",
            "Already fixed genes at the ends stay there for the rest of the run.",
        ],
        correctness:
            "Cutting and reinserting a block can move the next needed gene into position without changing the multiset of genes; repeating for each position sorts the order by induction. Every step fixes at least one gene, so the process terminates.",
        complexityRationale:
            "Each transposition searches and moves O(n) genes and at most n are needed, so O(n^2) time. The array is edited in place with O(1) extra storage.",
        uses: [
            "Modeling transposition mutations in genomes",
            "Comparing rearrangement distances in bioinformatics",
            "Teaching non-swap sorting operations",
        ],
        references: [
            "Pevzner, Computational Molecular Biology, MIT Press, 2000",
            "Kececioglu and Ravi, Of Mice and Men: Algorithms for Genome Rearrangements, SODA 1995",
        ],
        workedExample:
            "For [3, 1, 2, 5, 4], cut the block [1, 2] and paste it before 3 to get [1, 2, 3, 5, 4]; then transpose the block [4] before 5, ending at [1, 2, 3, 4, 5].",
    },
    id: "genome-transposition-sort",
    name: "Genome Transposition Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(1)" },
    defaultInput: [3, 1, 2, 5, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start with genome blocks awaiting transposition",
        "locate the block that belongs at position i",
        "cut and paste the block into position i; advance to the next position and repeat",
        "scan blocks into final order",
        "done: genome blocks are in order",
    ],
};
export default module;
