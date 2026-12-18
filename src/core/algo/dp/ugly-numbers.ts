/**
 * ugly-numbers.ts – Ugly (Hamming) Numbers by Multi-Pointer Merge
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A number is ugly when every prime factor is 2, 3, or 5. The sequence starts
 * 1, 2, 3, 4, 5, 6, 8, 9, 10, 12, ... and is exactly the sorted merge of three
 * streams:
 *
 *   stream 2: ugly[i2] · 2
 *   stream 3: ugly[i3] · 3
 *   stream 5: ugly[i5] · 5
 *
 * Each pointer walks its own stream. The next ugly number is the smallest of
 * the three heads, and every pointer whose head equals it advances so no value
 * is emitted twice. This is the same idea as merging k sorted lists without
 * materializing the lists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) for the sequence
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The entry being written is YELLOW (comparing).
 *   - The three pointer positions are PINK (highlight).
 *   - Already emitted entries are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sequence is strictly increasing.
 *   - Every entry has only the prime factors 2, 3, and 5.
 *   - Ties advance several pointers at once, which is what keeps it duplicate
 *     free (for example 6 = 2·3 = 3·2).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array cells for one frame.
 *
 * @param ugly The sequence built so far (zeros are unfilled slots).
 * @param active The slot currently being written, or -1.
 * @param pointers Current positions of the 2, 3, and 5 pointers.
 * @param computed How many slots already hold final values.
 * @returns Cell entities with index metadata (grid layout).
 */
function makeCells(
    ugly: number[],
    active: number,
    pointers: Record<string, number>,
    computed: number,
): VisualEntity[] {
    const pointerAt = new Map<number, string[]>();
    for (const [name, index] of Object.entries(pointers)) {
        const list = pointerAt.get(index) ?? [];
        list.push(name);
        pointerAt.set(index, list);
    }

    return ugly.map((value, index) => {
        let state: EntityState = "unvisited";
        if (index === active) {
            state = "comparing";
        } else if (pointerAt.has(index)) {
            state = "highlight";
        } else if (index < computed) {
            state = "sorted";
        }
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: value > 0 ? `${index}: ${value}` : `${index}: –`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 0,
                col: index,
                index,
                value,
                pointers: (pointerAt.get(index) ?? []).join(","),
            },
        };
    });
}

/**
 * The ugly-numbers generator.
 *
 * @param input `{ count }` – how many terms to produce.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const count = Number.isFinite(task.count)
        ? Math.max(1, Math.min(50, Math.floor(Number(task.count))))
        : 12;

    const ugly = new Array<number>(count).fill(0);
    ugly[0] = 1;
    let i2 = 0;
    let i3 = 0;
    let i5 = 0;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        active: number,
        computed: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const last = ugly[Math.max(0, computed - 1)] ?? 1;
        return {
            stepNumber: step++,
            entities: makeCells(ugly, active, { i2, i3, i5 }, computed),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { count, active, i2, i3, i5, value: last, ...extra },
        };
    };

    yield emit(0, "Start with ugly[0] = 1 and all three stream pointers at 0.", -1, 1);

    for (let k = 1; k < count; k += 1) {
        yield emit(1, `Produce ugly[${k}].`, k, k);

        const candidate2 = (ugly[i2] ?? 1) * 2;
        const candidate3 = (ugly[i3] ?? 1) * 3;
        const candidate5 = (ugly[i5] ?? 1) * 5;
        yield emit(
            2,
            `Stream heads: 2·ugly[${i2}] = ${candidate2}, 3·ugly[${i3}] = ${candidate3}, 5·ugly[${i5}] = ${candidate5}.`,
            k,
            k,
            { candidate2, candidate3, candidate5 },
        );

        const next = Math.min(candidate2, candidate3, candidate5);
        yield emit(3, `Smallest head is ${next}.`, k, k, { next });

        ugly[k] = next;
        yield emit(4, `Write ugly[${k}] = ${next}.`, k, k + 1, { next });

        if (next === candidate2) {
            i2 += 1;
        }
        if (next === candidate3) {
            i3 += 1;
        }
        if (next === candidate5) {
            i5 += 1;
        }
        yield emit(
            1,
            `Advance every pointer whose head equaled ${next}: now (${i2}, ${i3}, ${i5}).`,
            k,
            k + 1,
            { next },
        );
    }

    yield emit(
        5,
        `The ${count}th ugly number is ${ugly[count - 1] ?? 1}; all factors are 2, 3, or 5.`,
        -1,
        count,
        { answer: ugly[count - 1] ?? 1 },
    );
}

/** The ugly-numbers module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ugly-numbers",
    name: "Ugly Numbers (Multi-Pointer Merge)",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { count: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "set ugly[0] <- 1 and pointers i2, i3, i5 <- 0",
        "for k from 1 to count-1: advance every pointer whose candidate equals next",
        "candidate2 <- 2*ugly[i2], candidate3 <- 3*ugly[i3], candidate5 <- 5*ugly[i5]",
        "next <- min(candidate2, candidate3, candidate5)",
        "ugly[k] <- next",
        "answer <- ugly[count-1], the count-th number with only factors 2, 3, 5",
    ],
    education: {
        intuition:
            "Every ugly number beyond 1 is an earlier ugly number multiplied by 2, 3, or 5. Imagine three sorted streams, one per multiplier, each read through its own pointer. The next value overall is the smallest of the three stream heads, and advancing all pointers that share that head merges the streams without duplicates.",
        invariants: [
            "ugly[0..k-1] is sorted and contains exactly the first k ugly numbers.",
            "Each pointer i is the smallest index whose ugly value has not yet been consumed by its stream.",
            "Every stream head 2·ugly[i2], 3·ugly[i3], 5·ugly[i5] is at least the last emitted value.",
        ],
        correctness:
            "Every number with only factors 2, 3, and 5 is either 1 or a smaller such number times one of those primes, so it appears in at least one stream. The streams are sorted because ugly is increasing and the multipliers are positive. Taking the minimum head therefore yields the smallest not-yet-emitted value, and advancing every tied pointer prevents the same value from being emitted again. Induction over k shows the array holds the ugly numbers in order.",
        complexityRationale:
            "Each iteration performs a constant number of multiplications and comparisons, and each pointer advances at most count times, so the total work is O(n). The sequence itself is the only growing storage, O(n).",
        uses: [
            "Generating smooth numbers for hashing and number theory",
            "Building the 2-3-5 lattice used in mesh and sampling schemes",
            "A compact example of merging sorted streams with pointers",
        ],
        references: [
            "Hamming, R. W., 'On the distribution of numbers', Bell System Technical Journal 49, 1970",
            "Dijkstra, E. W., A Discipline of Programming, Prentice Hall, 1976 (exercise on the sequence)",
            "Knuth, D. E., The Art of Computer Programming, Volume 4A, Addison-Wesley",
        ],
        workedExample:
            "Start ugly = [1], pointers (0,0,0). Heads are 2, 3, 5, so 2 is written and i2 becomes 1. Heads are now 4, 3, 5, so 3 is written and i3 becomes 1. Heads are 4, 6, 5, so 4 is written and i2 becomes 2. Heads are 6, 6, 5: 5 is written and i5 advances. Next the heads are 6, 6, 10, and 6 is written while both i2 and i3 advance, which is exactly why 6 appears once.",
    },
};

export default module;
