/**
 * self-numbers-sieve.ts - Self Numbers by the Generator Sieve.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Define the generator d(n) = n + digitSum(n). A number with no generator is
 * called self (or Colombian). Instead of testing each number by searching for a
 * generator, one sweep marks every d(n) up to a limit, and the unmarked values
 * are exactly the self numbers. The sieve is the standard way to list them.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L log L) for limit L (digit sums cost O(log n))
 *   Space: O(L)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid shows one cell per number from 1 to L.
 *   - The current n is active and its generated value is comparing.
 *   - Already generated numbers are visited, and self numbers turn sorted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function digitSum(value: number): number {
    let total = 0;
    let n = Math.abs(value);
    while (n > 0) {
        total += n % 10;
        n = Math.floor(n / 10);
    }
    return total;
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const limit = Math.trunc(clamp(typeof task.limit === "number" ? task.limit : 50, 10, 200));

    const marked: boolean[] = new Array<boolean>(limit + 1).fill(false);
    let markedCount = 0;
    let step = 0;
    let current = 0;
    let generated = 0;
    let digitTotal = 0;
    const selfNumbers: number[] = [];
    const selfSet = new Set<number>();

    const board = (active: number, compare: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let m = 1; m <= limit; m += 1) {
            const state: EntityState = selfSet.has(m)
                ? "sorted"
                : m === active
                  ? "active"
                  : m === compare
                    ? "comparing"
                    : marked[m]
                      ? "visited"
                      : "idle";
            entities.push({
                id: `n-${m}`,
                type: "cell" as const,
                label: `${m}`,
                value: m,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { value: m, marked: marked[m] === true, self: selfSet.has(m) },
            });
        }
        return entities;
    };

    const emit = (line: number, description: string, active: number, compare: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: board(active, compare),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                limit,
                n: current,
                digitSum: digitTotal,
                generated,
                markedCount,
                selfCount: selfNumbers.length,
                selfNumbers: selfNumbers.slice(),
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Create a mark array for 1 through ${limit}, all unmarked.`, 0, 0);

    for (let n = 1; n <= limit; n += 1) {
        current = n;
        yield emit(1, `Sweep n = ${n}.`, n, 0);

        digitTotal = digitSum(n);
        yield emit(2, `digit sum of ${n} is ${digitTotal}.`, n, 0);

        generated = n + digitTotal;
        if (generated <= limit) {
            if (!marked[generated]) markedCount += 1;
            marked[generated] = true;
            yield emit(3, `d(${n}) = ${n} + ${digitTotal} = ${generated}, so mark it.`, n, generated);
        } else {
            yield emit(3, `d(${n}) = ${generated} exceeds ${limit}, so nothing is marked.`, n, 0);
        }
    }

    current = 0;
    yield emit(4, `Sweep complete with ${markedCount} marked values; scan for unmarked numbers.`, 0, 0);

    for (let m = 1; m <= limit; m += 1) {
        if (!marked[m]) {
            selfNumbers.push(m);
            selfSet.add(m);
            yield emit(5, `${m} has no generator, so it is self.`, 0, m);
        }
    }

    yield emit(6, `Done: found ${selfNumbers.length} self numbers up to ${limit}.`, 0, 0);
}

const module: AlgorithmModule = {
    id: "self-numbers-sieve",
    name: "Self Numbers (Generator Sieve)",
    category: "math",
    complexity: { time: "O(L log L)", space: "O(L)" },
    defaultInput: { limit: 50 },
    visualType: "grid",
    run,
    pseudocode: [
        "create a boolean array marked[0..L], all false",
        "for each n from 1 to L:",
        "compute d(n) = n + the sum of the decimal digits of n",
        "if d(n) <= L, set marked[d(n)] = true",
        "after the sweep, scan m from 1 to L",
        "if marked[m] is false, m is a self number",
        "done: report the count and the self numbers found",
    ],
    education: {
        intuition:
            "Every number casts a shadow at itself plus its digit sum. Numbers hit by some shadow have a generator and are not self; numbers nobody points at are self. Marking all shadows in one pass is much cheaper than asking each number to search for a generator, and the picture of the mark array makes the gaps obvious.",
        invariants: [
            "marked[m] is true exactly when some n <= L satisfies n + digitSum(n) = m.",
            "The self numbers found during the scan are precisely the unmarked values seen so far.",
            "The digit sum is nonnegative, so every generator is at most its generated value.",
        ],
        correctness:
            "The sweep applies the definition to every possible generator n in the range, so a value is marked if and only if it has a generator. A generator larger than the limit cannot produce a value within the limit because d(n) >= n. The final scan therefore lists exactly the unmarked values, which are exactly the self numbers.",
        complexityRationale:
            "There are L generators, and computing each digit sum costs the number of decimal digits, about log10(n). The array occupies L + 1 booleans, so space is linear.",
        uses: [
            "Recreational number theory and digit puzzles",
            "Benchmarking sieve-style marking",
            "Teaching the generator function and its inverse image",
            "Constructing OEIS A003052 test data",
        ],
        references: [
            "Kaprekar, The Mathematics of the New Self Numbers, 1963",
            "Gardy and Nivat, About Self Numbers, 1992",
            "Sloane, OEIS A003052",
        ],
        workedExample:
            "With L = 20: d(1) = 2, d(2) = 4, ..., d(9) = 18, d(10) = 11, and so on. The values 1, 3, 5, 7, 9, 20 are never hit, so they are self. Below 100 there are 13 self numbers: 1, 3, 5, 7, 9, 20, 31, 42, 53, 64, 75, 86, 97.",
    },
};

export default module;
