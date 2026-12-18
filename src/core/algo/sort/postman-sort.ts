/**
 * postman-sort.ts – Postman Sort (Mailbox MSD Radix Sort)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Postman sort is a most-significant-digit radix sort that treats ten
 * mailboxes as queues. For the current digit it counts how many values belong
 * to each mailbox, drops every value into its mailbox in input order, then
 * collects the mailboxes from 0 to 9 back into the segment. Each mailbox is
 * then sorted recursively on the next digit. Because the distribution is
 * stable, the finished segments are in sorted order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d · n) – d digits, each level touches every value once
 *   Space: O(n + 10 · d) – the mailbox buffer plus recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the working array; the active segment is PINK (highlight).
 *   - The value being mailed is YELLOW (comparing).
 *   - A collected segment turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable at every digit, so equal values keep their original order.
 *   - Works on integers; negative values are shifted by the minimum first.
 *   - A distribution sort: it never compares two values with each other.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/** Build the array of bar entities for a frame. */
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

/**
 * The Postman Sort generator.
 *
 * @param input The array of integers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const work = Array.isArray(input)
        ? [...(input as number[])]
        : [329, 457, 657, 839, 436, 720, 355];
    const n = work.length;
    const min = n > 0 ? Math.min(...work) : 0;
    const maxKey = n > 0 ? Math.max(...work) - min : 0;
    const maxDigits = String(Math.max(maxKey, 0)).length;
    let step = 0;
    let distributions = 0;
    let collections = 0;
    let recursions = 0;

    /** The digit of a value at a decimal position, after shifting out negatives. */
    const digitOf = (value: number, digit: number): number => {
        const key = value - min;
        return Math.floor(key / 10 ** digit) % 10;
    };

    const rangeStates = (lo: number, hi: number, active = -1): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = lo; i < hi; i += 1) {
            states.set(i, "highlight");
        }
        if (active >= 0) {
            states.set(active, "comparing");
        }
        return states;
    };

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(work, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            values: [...work],
            distributions,
            collections,
            recursions,
            ...extra,
        },
    });

    // Line 0: start from the most significant digit.
    yield frame(0, `Sort ${n} integer(s) by decimal digits, most significant first.`);

    function* msd(lo: number, hi: number, digit: number): Generator<VisualFrame, void, unknown> {
        if (hi - lo <= 0) {
            return;
        }
        if (hi - lo === 1 || digit < 0) {
            // Line 5: a single value, or no digits left, is already ordered.
            yield frame(5, `Segment [${lo}, ${hi}) needs no more work.`, rangeStates(lo, hi, lo), {
                lo,
                hi,
                digit,
            });
            return;
        }

        // Line 1: count mailbox sizes for this digit.
        const counts: number[] = new Array<number>(10).fill(0);
        for (let i = lo; i < hi; i += 1) {
            const bucket = digitOf(work[i] as number, digit);
            counts[bucket] = (counts[bucket] as number) + 1;
        }
        yield frame(
            1,
            `Digit ${digit}: mailbox counts are ${counts.join(", ")}.`,
            rangeStates(lo, hi),
            {
                lo,
                hi,
                digit,
                counts: [...counts],
            },
        );

        // Line 2: drop each value into its mailbox, preserving input order.
        const next: number[] = new Array<number>(10).fill(0);
        let offset = 0;
        for (let b = 0; b < 10; b += 1) {
            next[b] = offset;
            offset += counts[b] as number;
        }
        const temp: number[] = new Array<number>(hi - lo);
        for (let i = lo; i < hi; i += 1) {
            const value = work[i] as number;
            const bucket = digitOf(value, digit);
            const target = next[bucket] as number;
            next[bucket] = target + 1;
            temp[target] = value;
            distributions += 1;
            yield frame(2, `Drop ${value} into mailbox ${bucket}.`, rangeStates(lo, hi, i), {
                lo,
                hi,
                digit,
                bucket,
            });
        }

        // Line 3: collect mailboxes 0 through 9 back into the segment.
        for (let i = lo; i < hi; i += 1) {
            work[i] = temp[i - lo] as number;
        }
        collections += 1;
        yield frame(3, `Collect mailboxes back into [${lo}, ${hi}).`, rangeStates(lo, hi), {
            lo,
            hi,
            digit,
        });

        // Line 4: recurse into every non-empty mailbox on the next digit.
        let cursor = lo;
        for (let b = 0; b < 10; b += 1) {
            const count = counts[b] as number;
            if (count > 0) {
                recursions += 1;
                yield frame(
                    4,
                    `Recurse into mailbox ${b} over [${cursor}, ${cursor + count}).`,
                    rangeStates(cursor, cursor + count),
                    {
                        lo: cursor,
                        hi: cursor + count,
                        digit: digit - 1,
                        bucket: b,
                    },
                );
                yield* msd(cursor, cursor + count, digit - 1);
                cursor += count;
            }
        }
    }

    yield* msd(0, n, maxDigits - 1);

    // Line 6: every segment is ordered.
    yield frame(
        6,
        `Done: ${work.join(", ")} is sorted in ${distributions} distributions across ${collections} collections.`,
        new Map(work.map((_, index) => [index, "sorted" as EntityState])),
        { sorted: [...work] },
    );
}

/** The Postman Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sort numbers the way a post office routes mail: look at the first digit, drop each value into the matching mailbox, then collect the mailboxes in order. Repeat inside each mailbox with the next digit.",
        invariants: [
            "Values in mailboxes 0 through b-1 are smaller at the current digit than those in mailbox b or later.",
            "Distribution is stable, so the order established by earlier digits is preserved.",
        ],
        correctness:
            "After processing a digit, the segment is grouped by that digit in increasing order. Recursing into each group fixes the remaining digits without disturbing the group order, so by induction every value ends in sorted position once all digits are consumed.",
        complexityRationale:
            "Each digit level distributes and collects every value in its segment once, so the work is O(d times n) for d digits. The mailbox buffer is O(n) and the recursion adds O(10 times d) counters.",
        uses: [
            "Fixed-width integer keys such as identifiers or timestamps",
            "Teaching the difference between distribution and comparison sorts",
            "Situations where stable ordering of records matters",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.5",
            "Sedgewick and Wayne, Algorithms, Section 5.1",
        ],
        workedExample:
            "For [31, 12, 23], digit 1 (tens) puts 12 in mailbox 1 and 23 in mailbox 2 and 31 in mailbox 3, collecting [12, 23, 31]. Each mailbox is then a single value, so the array is already sorted.",
    },
    id: "postman-sort",
    name: "Postman Sort",
    category: "sorting",
    complexity: { time: "O(d · n)", space: "O(n + 10 · d)" },
    defaultInput: [329, 457, 657, 839, 436, 720, 355],
    visualType: "array",
    run,
    pseudocode: [
        "start with the array and its most significant decimal digit",
        "for the current digit: count how many keys fall in each mailbox 0..9",
        "walk the segment in order and drop each value into its mailbox",
        "collect mailboxes 0..9 back into the segment",
        "recurse into each mailbox with the next digit",
        "a segment of size one, or with no digits left, is already ordered",
        "done: every segment is ordered, so the array is sorted",
    ],
};

export default module;
