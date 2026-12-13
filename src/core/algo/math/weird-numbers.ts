/**
 * weird-numbers.ts – Classify a number as abundant, semiperfect, or weird.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A number is abundant when its proper divisors sum to more than the number
 * itself. It is semiperfect when some subset of those divisors adds up to
 * exactly the number, and weird when it is abundant but not semiperfect. The
 * first weird number is 70. This module lists the proper divisors, runs the
 * classic subset-sum table, and reports the classification.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sqrt(n) + d * n) for d proper divisors
 *   Space: O(n) for the reachability table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per proper divisor, labeled with its value.
 *   - The divisor being folded into the table is YELLOW (comparing).
 *   - If n becomes reachable, n is shown GREEN (sorted) as semiperfect.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function properDivisors(n: number): number[] {
    const divisors: number[] = [];
    for (let d = 1; d * d <= n; d += 1) {
        if (n % d !== 0) continue;
        divisors.push(d);
        const other = n / d;
        if (other !== d && other !== n) divisors.push(other);
    }
    return divisors.sort((a, b) => a - b);
}

function bars(
    divisors: number[],
    active: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return divisors.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? (index === active ? "comparing" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, divisor: value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" ? Math.trunc(task.n) : 70;
    const n = requested >= 2 && requested <= 5000 ? requested : 70;

    const divisors = properDivisors(n);
    const reachable = new Array<boolean>(n + 1).fill(false);
    reachable[0] = true;
    let step = 0;
    let sum = 0;

    yield {
        stepNumber: step,
        entities: bars(divisors, -1),
        edges: [],
        description: `Classify ${n}: find its proper divisors, then test abundance and subset sums.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, divisorCount: divisors.length },
    };
    step += 1;

    for (let index = 0; index < divisors.length; index += 1) {
        const divisor = divisors[index]!;
        sum += divisor;
        yield {
            stepNumber: step,
            entities: bars(divisors, index),
            edges: [],
            description: `${divisor} divides ${n}, so include it; the divisor sum is now ${sum}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { n, divisor, sum, index, divisors: divisors.slice() },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(divisors, -1),
        edges: [],
        description: `The proper divisors sum to ${sum}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n, divisorSum: sum, divisors: divisors.slice() },
    };
    step += 1;

    const abundant = sum > n;
    yield {
        stepNumber: step,
        entities: bars(divisors, -1),
        edges: [],
        description: abundant
            ? `${sum} > ${n}, so ${n} is abundant; now test subset sums.`
            : `${sum} <= ${n}, so ${n} is not abundant.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { n, divisorSum: sum, abundant },
    };
    step += 1;

    if (abundant) {
        yield {
            stepNumber: step,
            entities: bars(divisors, -1),
            edges: [],
            description: "Mark 0 as reachable; every other subset sum starts unreachable.",
            codeLineNumber: 4,
            layout: "array",
            meta: { n, reachableCount: 1, reachesN: false },
        };
        step += 1;

        let reachableCount = 1;
        for (let index = 0; index < divisors.length; index += 1) {
            const divisor = divisors[index]!;
            for (let total = n; total >= divisor; total -= 1) {
                if (!reachable[total - divisor]) continue;
                if (!reachable[total]) reachableCount += 1;
                reachable[total] = true;
            }
            yield {
                stepNumber: step,
                entities: bars(divisors, index),
                edges: [],
                description: `Fold ${divisor} into the subset-sum table: ${reachableCount} sums reachable.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { n, divisor, reachableCount, reachesN: reachable[n] === true },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: bars(divisors, -1),
            edges: [],
            description: reachable[n]
                ? `${n} is reachable, so some subset of the divisors sums to ${n}.`
                : `${n} is not reachable from the proper divisors.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { n, reachableN: reachable[n] === true, reachableCount },
        };
        step += 1;

        const semiperfect = reachable[n] === true;
        const weird = abundant && !semiperfect;
        yield {
            stepNumber: step,
            entities: bars(
                divisors,
                -1,
                new Map(divisors.map((_, index) => [index, semiperfect ? "sorted" : "pivot"])),
            ),
            edges: [],
            description: weird
                ? `${n} is abundant but not semiperfect, so it is weird.`
                : `${n} is abundant and semiperfect.`,
            codeLineNumber: 7,
            layout: "array",
            meta: { n, weird, semiperfect, abundant },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: bars(divisors, -1),
            edges: [],
            description: `Done: ${n} is ${weird ? "weird" : "abundant and semiperfect"}.`,
            codeLineNumber: 8,
            layout: "array",
            meta: {
                n,
                weird,
                semiperfect,
                abundant,
                divisorSum: sum,
                reachableCount,
                divisors: divisors.slice(),
            },
        };
    } else {
        yield {
            stepNumber: step,
            entities: bars(divisors, -1),
            edges: [],
            description: `Done: ${n} is not weird because it is not abundant.`,
            codeLineNumber: 8,
            layout: "array",
            meta: {
                n,
                weird: false,
                semiperfect: false,
                abundant,
                divisorSum: sum,
                divisors: divisors.slice(),
            },
        };
    }
}

const module: AlgorithmModule = {
    id: "weird-numbers",
    name: "Weird Numbers",
    category: "math",
    complexity: { time: "O(sqrt(n) + d * n)", space: "O(n)" },
    defaultInput: { n: 70 },
    visualType: "array",
    run,
    pseudocode: [
        "start with n and an empty list of proper divisors",
        "for each d up to sqrt(n), add d and n/d when d divides n",
        "sum the proper divisors",
        "if the sum is not greater than n, n is not abundant, so stop",
        "otherwise mark subset sums of the divisors reachable",
        "for each divisor, add it to every sum already reachable",
        "if n itself becomes reachable, n is semiperfect",
        "otherwise n is abundant but not semiperfect, so n is weird",
        "done: report the divisor sum, reachability, and the classification",
    ],
    education: {
        intuition:
            "Abundant numbers have more divisor value than they need. Most of them are also semiperfect: you can pick a few divisors that add up exactly to the number. Weird numbers are the exceptions – rich in divisors, yet no subset makes the target. They are rare and always even in every known case, which makes them a nice playground for subset-sum reasoning.",
        invariants: [
            "Every listed proper divisor is positive and less than n.",
            "After folding a divisor, the reachable table is exactly the subset sums of the divisors processed so far.",
            "The table never marks a sum greater than n, because larger sums cannot help reach n.",
            "A number is weird exactly when it is abundant and n is unreachable.",
        ],
        correctness:
            "The divisor loop visits every factor pair exactly once, so the list is complete and duplicate-free. The subset-sum fold is the standard descending 0/1 knapsack update: each divisor is added at most once, and descending totals prevent a divisor from being reused within the same fold. Induction over the folds shows the table contains exactly the achievable sums, so the final test of n decides semiperfectness correctly.",
        complexityRationale:
            "Finding divisors by trial up to sqrt(n) costs O(sqrt(n)). Each of the d divisors scans at most n totals, giving O(d * n), and the reachability table is the only large allocation.",
        uses: [
            "Teaching subset-sum dynamic programming",
            "Exploring divisor functions in number theory",
            "Constructing adversarial inputs for knapsack solvers",
            "Recreational mathematics and OEIS sequence A006037",
        ],
        references: [
            "OEIS A006037, Weird numbers",
            "Benkoski and Erdős, On Weird and Pseudoperfect Numbers, Mathematics of Computation, 1974",
            "Kravitz, A Search for Large Weird Numbers, Mathematics of Computation, 1976",
        ],
        workedExample:
            "For 70 the proper divisors are 1, 2, 5, 7, 10, 14, 35. They sum to 74, so 70 is abundant. Every subset avoids 70 (the closest sums are 69 and 71), so 70 is not semiperfect and is therefore weird.",
    },
};

export default module;
