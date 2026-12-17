/**
 * van-eck-sequence.ts - Van Eck's Sequence.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start at 0. Each new term asks a single question of the previous term: how
 * far back was it last seen? If the previous term appeared earlier, the next
 * term is that distance; if it is appearing for the first time, the next term
 * is 0. A hash map from value to most recent index answers the question in
 * constant time, so the sequence is generated in one linear pass.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) expected
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the terms generated so far.
 *   - The newest term is YELLOW (comparing).
 *   - Finished terms are GREEN (sorted) on the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sequence is unbounded: values grow without limit.
 *   - Zeros appear at positions that were never seen before.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One bar per term, with the newest term highlighted. */
function bars(terms: number[], done = false): VisualEntity[] {
    return terms.map((value, index) => {
        const state: EntityState = done
            ? "sorted"
            : index === terms.length - 1
              ? "comparing"
              : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

/**
 * The Van Eck generator.
 *
 * @param input `{ terms }` - how many terms to produce.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const count =
        typeof task.terms === "number" && Number.isFinite(task.terms)
            ? Math.max(1, Math.min(60, Math.trunc(task.terms)))
            : 20;

    const terms: number[] = [0];
    const lastSeen = new Map<number, number>([[0, 0]]);
    let step = 0;

    // Frame 0: the seed term.
    yield {
        stepNumber: step,
        entities: bars(terms),
        edges: [],
        description: `Van Eck's sequence starts at 0; aiming for ${count} terms.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { terms: [...terms], target: count, distinct: 1 },
    };
    step += 1;

    for (let position = 1; position < count; position += 1) {
        const previous = terms[position - 1] ?? 0;

        // Position being filled.
        yield {
            stepNumber: step,
            entities: bars(terms),
            edges: [],
            description: `Position ${position}: look at the previous term ${previous}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { terms: [...terms], position, previous },
        };
        step += 1;

        // Read the previous term.
        yield {
            stepNumber: step,
            entities: bars(terms),
            edges: [],
            description: `The previous term is ${previous}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { terms: [...terms], position, previous },
        };
        step += 1;

        const earlier = lastSeen.get(previous);
        const next = earlier === undefined ? 0 : position - 1 - earlier;

        if (earlier === undefined) {
            // First appearance: the answer is zero.
            yield {
                stepNumber: step,
                entities: bars(terms),
                edges: [],
                description: `${previous} has not appeared before, so the next term is 0.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { terms: [...terms], position, previous, next, earlier: null },
            };
        } else {
            // Repeated value: the answer is the distance.
            yield {
                stepNumber: step,
                entities: bars(terms),
                edges: [],
                description: `${previous} last appeared at index ${earlier}, a distance of ${next}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { terms: [...terms], position, previous, next, earlier },
            };
        }
        step += 1;

        lastSeen.set(previous, position - 1);
        terms.push(next);

        // The new term is appended.
        yield {
            stepNumber: step,
            entities: bars(terms),
            edges: [],
            description: `Append ${next}; the sequence now has ${terms.length} terms.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { terms: [...terms], position, value: next, distinct: lastSeen.size },
        };
        step += 1;
    }

    // Final summary.
    yield {
        stepNumber: step,
        entities: bars(terms, true),
        edges: [],
        description: `First ${count} terms: ${terms.join(", ")}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { terms: [...terms], count, distinct: lastSeen.size },
    };
}

/** The Van Eck module, registered with the engine. */
const module: AlgorithmModule = {
    id: "van-eck-sequence",
    name: "Van Eck's Sequence",
    category: "math",
    complexity: { time: "O(N) expected", space: "O(N)" },
    defaultInput: { terms: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "start with a ← [0] and a map holding the last index of 0",
        "for each new position n:",
        "prev ← a[n-1]",
        "if prev was seen earlier at index j: next ← n - 1 - j",
        "append next and record its index in the map",
        "otherwise next ← 0",
        "done: return the first N terms",
    ],
    education: {
        intuition:
            "The rule only remembers where things were. Each term is the gap since the previous term was last seen, or zero if it is brand new. That single lookup produces a sequence full of zeros, repeats and occasional large jumps.",
        invariants: [
            "The map holds, for every value seen so far, the index of its most recent occurrence.",
            "Each appended term equals the distance to the previous occurrence of the term before it, or 0.",
            "The terms array and the map always agree on the recorded indices.",
        ],
        correctness:
            "At position n the previous term is a[n-1]. The map was updated only for indices strictly below n-1, so it returns exactly the last earlier occurrence j, and n-1-j is the true distance. When the value is absent the distance is undefined and the rule sets 0. Updating the map afterward keeps the invariant for the next position.",
        complexityRationale:
            "Each position performs one map lookup, two map writes and one array append, all expected constant time, so the total is linear in the number of terms. The map and the terms array each store one entry per term.",
        uses: [
            "Recreational mathematics and OEIS sequence study",
            "Teaching hash maps with self-referential state",
            "Generating irregular but fully deterministic test data",
        ],
        references: [
            "Van Eck, as described in OEIS A181391",
            "Sloane, The On-Line Encyclopedia of Integer Sequences, entry A181391",
        ],
        workedExample:
            "Starting 0: the previous 0 was never seen before, so the next term is 0. Now 0 was seen one position back, so the next term is 1. Then 1 is new, giving 0. Then 0 appeared two positions back, giving 2.",
    },
};

export default module;
