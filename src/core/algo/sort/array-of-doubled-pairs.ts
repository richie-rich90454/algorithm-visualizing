/**
 * array-of-doubled-pairs.ts – Array of Doubled Pairs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Decide whether an array can be reordered so that every odd position holds
 * exactly twice the value at the previous even position. The classic greedy
 * processes values by increasing absolute value: the smallest remaining value
 * must pair with its double, because nothing smaller can be its partner.
 *
 * Counts make the greedy linear after sorting. For a positive or negative x
 * the partner is 2x; for zero the partner is another zero, so its count must
 * be even. If any step lacks enough copies of the partner, no reordering can
 * work.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – sorting the distinct values dominates
 *   Space: O(n) for the count table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value under consideration is YELLOW (comparing).
 *   - Its partner is PINK (highlight).
 *   - Paired values are RED (swapped) once their copies are matched.
 *   - The final frame is GREEN (sorted) when every value paired.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Zeros must come in an even number of copies.
 *   - The greedy is exact: a failure at x cannot be repaired by pairing x
 *     later, because 2x is the only possible partner.
 *   - An empty array succeeds vacuously.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [0, 0, 4, -2, 2, -4];

function readInput(input: unknown): number[] {
    if (Array.isArray(input)) {
        return (input as unknown[]).filter(
            (value): value is number => typeof value === "number" && Number.isFinite(value),
        );
    }
    return [...DEFAULT_INPUT];
}

interface Counted {
    value: number;
    count: number;
}

function makeBars(
    entries: Counted[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return entries.map((entry, index) => ({
        id: `pair-${entry.value}`,
        type: "bar" as const,
        label: String(entry.value),
        value: entry.value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { count: entry.count },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values = readInput(input);
    const counts = new Map<number, number>();
    for (const value of values) {
        counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const order = [...counts.keys()];
    const sorted = [...order].sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);

    let step = 0;
    let pairs = 0;
    let possible = true;

    const entries = (keys: number[]): Counted[] =>
        keys.map((value) => ({ value, count: counts.get(value) ?? 0 }));
    const frame = (
        description: string,
        line: number,
        keys: number[],
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(entries(keys), states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            pairs,
            possible,
            remaining: [...counts.values()].reduce((sum, count) => sum + count, 0),
        },
    });

    yield frame(
        `Start with ${values.length} number(s); count duplicates before pairing.`,
        0,
        order,
    );
    step += 1;

    yield frame(
        "Sort the distinct values by absolute value so the smallest partner comes first.",
        1,
        sorted,
    );
    step += 1;

    for (let index = 0; index < sorted.length; index += 1) {
        const value = sorted[index] as number;
        const count = counts.get(value) ?? 0;
        if (count === 0) {
            continue;
        }

        yield frame(
            `Take the smallest remaining value ${value} with ${count} copy/copies.`,
            2,
            sorted,
            new Map<number, EntityState>([[index, "comparing"]]),
        );
        step += 1;

        if (value === 0) {
            if (count % 2 !== 0) {
                possible = false;
                yield frame(
                    `Zero has ${count} copy/copies, which is odd, so they cannot pair up.`,
                    3,
                    sorted,
                    new Map<number, EntityState>([[index, "error"]]),
                );
                step += 1;
                break;
            }
            yield frame(
                `Zero has an even count, so all ${count} copies pair with each other.`,
                3,
                sorted,
                new Map<number, EntityState>([[index, "highlight"]]),
            );
            step += 1;
            counts.set(0, 0);
            pairs += count / 2;
            yield frame(
                `Remove the zero pairs; ${pairs} pair(s) placed.`,
                5,
                sorted,
                new Map<number, EntityState>([[index, "swapped"]]),
            );
            step += 1;
            continue;
        }

        const partner = value * 2;
        const partnerCount = counts.get(partner) ?? 0;
        const partnerIndex = sorted.indexOf(partner);
        if (partnerCount < count) {
            possible = false;
            yield frame(
                `Need ${count} copy/copies of ${partner} but only ${partnerCount} remain, so pairing fails.`,
                4,
                sorted,
                new Map<number, EntityState>([
                    [index, "error"],
                    [partnerIndex >= 0 ? partnerIndex : index, "error"],
                ]),
            );
            step += 1;
            break;
        }
        yield frame(
            `${partner} has ${partnerCount} copy/copies, enough for the ${count} copy/copies of ${value}.`,
            4,
            sorted,
            new Map<number, EntityState>([
                [index, "comparing"],
                [partnerIndex, "highlight"],
            ]),
        );
        step += 1;

        counts.set(partner, partnerCount - count);
        counts.set(value, 0);
        pairs += count;
        yield frame(
            `Pair ${count} copy/copies of ${value} with ${partner}; ${pairs} pair(s) placed.`,
            5,
            sorted,
            new Map<number, EntityState>([
                [index, "swapped"],
                [partnerIndex, "swapped"],
            ]),
        );
        step += 1;
    }

    yield frame(
        possible
            ? `Done: all ${pairs} pair(s) matched, so a valid reordering exists.`
            : "Done: no valid reordering exists.",
        6,
        sorted,
        new Map<number, EntityState>(
            sorted.map(
                (_, index) => [index, possible ? "sorted" : "error"] as [number, EntityState],
            ),
        ),
    );
}

const module: AlgorithmModule = {
    id: "array-of-doubled-pairs",
    name: "Array of Doubled Pairs",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the numbers and count duplicates",
        "sort the distinct values by absolute value",
        "take the smallest remaining value x",
        "if x = 0: its count must be even",
        "otherwise require at least count[x] copies of 2x",
        "remove the paired copies and continue",
        "done: report whether every value was paired",
    ],
    education: {
        intuition:
            "A pair is always (x, 2x). Look at the value with the smallest absolute value: nothing smaller can be its partner, so if it is ever going to pair, it must pair with its double. That makes the choice forced rather than greedy in the risky sense. Processing in this order and consuming copies from a count table settles every value exactly once.",
        invariants: [
            "All values with smaller absolute value have already been fully paired or reported impossible.",
            "The count table records how many unpaired copies of each value remain.",
            "pairs is the number of (x, 2x) pairs already removed.",
        ],
        correctness:
            "For a nonzero x with the smallest remaining absolute value, the only y with y = 2x or x = 2y and |y| ≥ |x| is y = 2x, so x must pair with 2x. If fewer than count[x] copies of 2x remain, no reordering can pair them all and failure is certain. Otherwise consuming the pairs preserves feasibility for the rest. Zero is special because its double is itself, so its copies pair among themselves and an odd count is impossible. By induction on the remaining multiset, the greedy answers exactly whether a full pairing exists.",
        complexityRationale:
            "Counting is one pass over n numbers. There are at most n distinct values; sorting them costs O(n log n), and each value is processed once with O(1) table work. The count table holds O(n) entries.",
        uses: [
            "Validating that a list can be arranged into doubled pairs",
            "Grouping items whose sizes follow a fixed ratio",
            "A warm-up for hashing plus ordering arguments",
        ],
        references: [
            "LeetCode 954, Array of Doubled Pairs",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 11 (hash tables)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
        ],
        workedExample:
            "For [4, -2, 2, -4, 0, 0], the sorted distinct values are 0, -2, 2, -4, 4. Zero has two copies, so it pairs. Then -2 pairs with -4, and 2 pairs with 4. Every value is consumed, so the answer is true; one valid order is [-2, -4, 0, 0, 2, 4].",
    },
};

export default module;
