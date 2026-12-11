/**
 * digit-dp.ts – Digit DP (count numbers with a digit property)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Digit DP counts numbers in a range [0, N] satisfying a digit property by
 * walking the digits of N from most significant to least. The state is
 * (position, tight), where `tight` says whether the prefix already equals N's
 * prefix (forcing the next digit to stay ≤ N's digit). The classic example
 * problem: count the numbers from 0 to N that do not contain the digit 4.
 *
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(digits × states × 10)
 *   Space: O(digits)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The digit position being processed is YELLOW (comparing).
 *   - Accepted digits are GREEN (sorted).
 *   - Forbidden digits are RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The `tight` flag is the key state-transition idea.
 *   - Powers "count numbers with property P in [L, R]" problems.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a grid of cells showing the digits of N.
 *
 * @param digits The digits of N.
 * @param activeIndex The position being processed.
 * @returns Cell entities in a single row.
 */
function makeDigits(digits: string[], activeIndex = -1): VisualEntity[] {
    return digits.map((digit, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: digit,
        value: digit,
        state: (activeIndex === index ? "comparing" : "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/**
 * The Digit DP generator.
 *
 * @param input `{ n }` – the upper bound.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    // Only non-negative integers have a digit string; anything else falls
    // back to the default (a "-" or "." would poison the digit walk).
    const raw = typeof task.n === "number" ? task.n : 543;
    const n = Number.isInteger(raw) && raw >= 0 ? raw : 543;

    const digits = String(n).split("");
    let step = 0;

    // Frame 0: the digits of N.
    yield {
        stepNumber: step,
        entities: makeDigits(digits),
        edges: [],
        description: `Counting numbers from 0 to ${n} that do not contain digit 4.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;

    // Recursive DP: count valid completions from position `pos` with `tight`.
    const memo = new Map<string, number>();
    const trace: Array<{ line: number; text: string; pos: number }> = [];

    const solve = (pos: number, tight: boolean): number => {
        // All digits placed – this is one valid number.
        if (pos === digits.length) {
            return 1;
        }
        const memoKey = `${pos},${tight}`;
        if (memo.has(memoKey)) {
            return memo.get(memoKey) ?? 0;
        }

        const limit = tight ? Number(digits[pos]) : 9;
        trace.push({ line: 2, text: `pos ${pos}, tight ${tight ? "yes" : "no"}: digits 0..${limit}.`, pos });
        let total = 0;
        for (let d = 0; d <= limit; d += 1) {
            if (d === 4) {
                trace.push({ line: 3, text: `pos ${pos}: skip forbidden digit 4.`, pos });
                continue; // the forbidden digit
            }
            total += solve(pos + 1, tight && d === limit);
        }
        memo.set(memoKey, total);
        trace.push({ line: 4, text: `memo[${memoKey}] = ${total}.`, pos });
        return total;
    };

    const count = solve(0, true);

    for (const entry of trace) {
        yield {
            stepNumber: step,
            entities: makeDigits(digits, entry.pos),
            edges: [],
            description: entry.text,
            codeLineNumber: entry.line,
            layout: "grid",
            meta: { pos: entry.pos },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeDigits(digits, digits.length - 1),
        edges: [],
        description: `Digit DP states memoized – ${count} numbers from 0 to ${n} avoid digit 4.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { count },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeDigits(digits),
        edges: [],
        description: `Answer: ${count} valid numbers (0..${n} without the digit 4).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { count },
    };
}

/** The Digit DP module, registered with the engine. */
const module: AlgorithmModule = {

    education: {
        "intuition": "Digit DP counts numbers in a range with a property that depends on their digits, by building the number from most significant to least. A tight flag records whether the prefix still matches the bound, restricting the next digit; a started flag handles leading zeros. Memoizing on position and flags reuses the count of valid suffixes.",
        "invariants": [
            "A state (pos, tight, started) fully determines the number of valid completions.",
            "When tight is true the chosen digit cannot exceed the bound's digit at pos.",
            "Memoized states return identical counts because the remaining problem is the same."
        ],
        "correctness": "At each position the allowed digits are exactly those permitted by the tight constraint and the property, and each leads to a well-defined next state. Summing their completions counts every valid number once because each number corresponds to a unique sequence of digit choices. Memoization preserves correctness by caching identical subproblems.",
        "complexityRationale": "There are O(digits) positions, a constant number of flag combinations, and up to 10 digit choices each, giving O(digits * states * 10) time. The memo table uses O(digits) space here.",
        "uses": [
            "Counting numbers in a range avoiding certain digits",
            "Lucky number and digit-property queries up to large bounds",
            "Competitive programming range-counting problems"
        ],
        "references": [
            "Kleinberg and Tardos, Algorithm Design, Chapter 6",
            "Competitive Programming handbook, Digit DP chapter"
        ],
        "workedExample": "Count 0..543 without digit 4. Processing digits left to right, at the tens place a tight prefix permits 0..4 but 4 is forbidden, so only 0..3 are counted when tight; memoized suffix counts combine into the total."
    },
    id: "digit-dp",
    name: "Digit DP",
    category: "dynamic-programming",
    complexity: { time: "O(digits × states × 10)", space: "O(digits)" },
    // Count 0..543 avoiding the digit 4.
    defaultInput: { n: 543 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up digit array of n plus memo[pos][tight][started]",
        "state holds count of valid completions from this position; f(pos) <- sum over allowed digits d of f(pos+1 with flags)",
        "recurse positions left to right honoring the tight bound",
        "skip digit 4 transitions while propagating started flag",
        "memoize on (pos, tight, started) to reuse suffix counts; answer <- f(0) as count of numbers in 0..n avoiding 4",
    ],
};

export default module;
