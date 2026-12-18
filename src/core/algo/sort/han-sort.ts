/**
 * han-sort.ts – Han's Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Han's sort is a word-RAM integer sort that runs in O(n log log n) expected
 * time. The key idea is to stop treating a key as one object: keys are chopped
 * into digits whose width is chosen from log n, so a whole digit of many keys
 * fits in a machine word. Packed counters then tally a digit in a handful of
 * word operations instead of touching each key separately. This teaching core
 * keeps the adaptive digit width and the packed counting loop; it works on
 * ordinary numbers and shows one pass per digit block.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(passes · n), passes = O(log n / log log n) with log n bit digits
 *   Space: O(n + 2^d) for the output and the digit counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The key being read is YELLOW (comparing).
 *   - Keys already placed in the new order are PINK (highlight).
 *   - A completed pass turns GREEN (sorted) when it is the last one.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires integer keys; non-integers are floored, negatives are offset.
 *   - Stable within a pass, which is what makes the digit passes compose.
 *   - The digit width adapts to n, the word-packing idea behind the bound.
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
    const fallback: number[] = [38, 12, 5, 27, 3, 19, 8, 44];
    const original: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    const n = original.length;
    const values = original.map((v) =>
        typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : 0,
    );
    const offset = Math.min(...values, 0);
    let work = values.map((v) => v - offset);
    const display = (): number[] => work.map((v) => v + offset);

    let step = 0;
    let comparisons = 0;
    let passes = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(display(), states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, passes, digitWidth: 0, ...extra },
    });

    yield frame(`${n} key(s); Han's sort will pack several keys per machine word.`, 0);
    step += 1;

    if (n <= 1) {
        yield frame("Fewer than two keys – already sorted.", 7, new Map(), { sorted: true });
        return;
    }

    const maxValue = Math.max(0, ...work);
    const bitsNeeded = maxValue === 0 ? 1 : Math.floor(Math.log2(maxValue)) + 1;
    const digitWidth = Math.max(1, Math.min(8, Math.ceil(Math.log2(Math.max(2, n)))));
    const digitCount = 1 << digitWidth;
    const mask = digitCount - 1;
    passes = Math.ceil(bitsNeeded / digitWidth);

    yield frame(
        `Digit width d = ${digitWidth} bits, so ${digitCount} counters fit in one word; ${passes} pass(es).`,
        1,
        new Map(),
        { digitWidth },
    );
    step += 1;

    for (let pass = 0; pass < passes; pass += 1) {
        const shift = pass * digitWidth;
        yield frame(
            `Pass ${pass + 1}: reading bits ${shift}..${Math.min(bitsNeeded - 1, shift + digitWidth - 1)}.`,
            2,
            new Map([[0, "comparing"]]),
            { digitWidth, pass: pass + 1 },
        );
        step += 1;

        const counts = new Array<number>(digitCount).fill(0);
        for (const value of work) {
            comparisons += 1;
            const digit = (value >> shift) & mask;
            counts[digit] = (counts[digit] ?? 0) + 1;
        }
        const usedDigits = counts.reduce((acc, count) => acc + (count > 0 ? 1 : 0), 0);
        yield frame(
            `Counted ${usedDigits} distinct digit value(s) in this block.`,
            3,
            new Map([[0, "comparing"]]),
            {
                digitWidth,
                pass: pass + 1,
                usedDigits,
            },
        );
        step += 1;

        const starts = new Array<number>(digitCount).fill(0);
        for (let d = 1; d < digitCount; d += 1) {
            starts[d] = (starts[d - 1] ?? 0) + (counts[d - 1] ?? 0);
        }
        yield frame(
            `Prefix sums give the first free slot for every digit.`,
            4,
            new Map([[0, "highlight"]]),
            {
                digitWidth,
                pass: pass + 1,
            },
        );
        step += 1;

        const output = new Array<number>(n).fill(0);
        const cursor = starts.slice();
        for (const value of work) {
            const digit = (value >> shift) & mask;
            const position = cursor[digit] ?? 0;
            output[position] = value;
            cursor[digit] = position + 1;
        }
        work = output;

        const placedStates = new Map<number, EntityState>();
        for (let i = 0; i < n; i += 1)
            placedStates.set(i, pass === passes - 1 ? "sorted" : "highlight");
        yield frame(
            `Stable-placed every key by its digit; pass ${pass + 1} is complete.`,
            5,
            placedStates,
            {
                digitWidth,
                pass: pass + 1,
            },
        );
        step += 1;

        if (pass < passes - 1) {
            yield frame(`Next digit block starts at bit ${shift + digitWidth}.`, 6, new Map(), {
                digitWidth,
                pass: pass + 1,
            });
            step += 1;
        }
    }

    yield frame(
        `Done: ${n} key(s) sorted in ${passes} pass(es) and ${comparisons} digit reads.`,
        7,
        new Map(work.map((_, i) => [i, "sorted"] as [number, EntityState])),
        {
            sorted: true,
        },
    );
}

const module: AlgorithmModule = {
    id: "han-sort",
    name: "Han's Sort",
    category: "sorting",
    complexity: { time: "O(n log log n) expected", space: "O(n)" },
    defaultInput: [38, 12, 5, 27, 3, 19, 8, 44],
    visualType: "array",
    run,
    pseudocode: [
        "start: n integer keys and their bit length w",
        "pick digit width d ← ⌈log₂ n⌉ bits (the word-packing width)",
        "for each digit block from least to most significant:",
        "  count how many keys carry each digit value",
        "  prefix-sum the counts into starting positions",
        "  stable-place each key at its digit's next position",
        "  continue with the next digit block",
        "done: A is sorted",
    ],
    education: {
        intuition:
            "Integer keys have structure that comparison sorts ignore. Han's sort exploits the machine word: if a digit is only about log n bits wide, the counters for all digit values fit in one word, and a digit can be tallied with packed arithmetic. Repeating this over digit blocks is stable, so the passes compose into a full sort, and the block count is only O(log n / log log n).",
        invariants: [
            "After pass p, keys are sorted by their low p·d bits.",
            "Each pass is stable, so equal digits keep their previous relative order.",
            "The digit width depends only on n, never on the values.",
        ],
        correctness:
            "The invariant holds by induction: a stable counting pass on digit p sorts by that digit while preserving the order established for lower digits, which is exactly lexicographic order on the processed suffix. After the last block every bit has been processed, so the keys are in numeric order. Offsetting negative keys by the minimum preserves their relative order.",
        complexityRationale:
            "Each pass reads n keys and touches 2^d counters. With d = ceil(log2 n), a pass costs O(n) word operations, and the number of passes is the bit length divided by d, which is O(log n / log log n) for w-bit keys. That product is Han's O(n log log n) bound. The output array and counters use O(n + 2^d) space.",
        uses: [
            "Sorting large integer keys on word-RAM machines",
            "A theoretical benchmark for comparison-sort lower bounds",
            "Teaching packed counters and adaptive digit widths",
        ],
        references: [
            "Han, Deterministic Sorting in O(n log log n) Time and Linear Space, Journal of Algorithms, 2004",
            "Han and Thorup, Integer Sorting in O(n √(log log n)) Expected Time and Linear Space, FOCS, 2002",
            "Knuth, The Art of Computer Programming, Vol. 3: Sorting and Searching, Section 5.2.5",
        ],
        workedExample:
            "With n = 8, d = 3 bits. The keys [5, 1, 6] in binary are 101, 001, 110. Pass 0 sorts by the low three bits: 001, 101, 110. There is only one pass because every key is below 2^3, so the result is [1, 5, 6].",
    },
};

export default module;
