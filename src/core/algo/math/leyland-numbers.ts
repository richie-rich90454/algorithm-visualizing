/**
 * leyland-numbers.ts - Leyland Numbers.
 *
 * A Leyland number is any value of the form x^y + y^x with 1 < x <= y. Many
 * pairs can collide on the same value, so the interesting work is not the
 * exponentiation but the deduplication: a set is filled pair by pair, then
 * sorted. The first Leyland values are 8, 17, 32, 54, 145, 512.
 *
 *   Time:  O(P log P) for P pairs plus sorting the distinct values
 *   Space: O(P) for the set of values
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function clamp(value: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, Math.trunc(value)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const limit = clamp(typeof task.limit === "number" ? task.limit : 4, 2, 8);

    const seen = new Map<number, string>();
    const states = new Map<string, EntityState>();
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let x = 2; x <= limit; x += 1) {
            for (let y = x; y <= limit; y += 1) {
                const key = `${x},${y}`;
                const pairValue = pairValues.get(key);
                if (pairValue === undefined) continue;
                entities.push(cell(x, y, String(pairValue), pairValue, states.get(key) ?? "idle"));
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                values: [...new Set(seen.keys())].sort((a, b) => a - b),
                distinct: seen.size,
                ...meta,
            },
        };
    };

    const pairValues = new Map<string, number>();

    yield frame("Enumerate x^y + y^x over pairs 1 < x <= y and deduplicate the results.", 0);
    step += 1;

    for (let x = 2; x <= limit; x += 1) {
        for (let y = x; y <= limit; y += 1) {
            const key = `${x},${y}`;
            states.set(key, "comparing");
            yield frame(`Next pair (x=${x}, y=${y}).`, 1, { x, y });
            step += 1;

            const n = x ** y + y ** x;
            pairValues.set(key, n);
            yield frame(`Compute ${x}^${y} + ${y}^${x} = ${n}.`, 2, { x, y, n });
            step += 1;

            const duplicate = seen.has(n);
            if (!duplicate) seen.set(n, key);
            states.set(key, duplicate ? "highlight" : "sorted");
            yield frame(
                duplicate
                    ? `${n} already came from ${seen.get(n)}; keep one copy.`
                    : `${n} is new; insert it into the set (${seen.size} distinct).`,
                3,
                { x, y, n, duplicate },
            );
            step += 1;
        }
    }

    yield frame(`Every pair up to ${limit} has been processed.`, 4, { pairs: pairValues.size });
    step += 1;

    const sorted = [...seen.keys()].sort((a, b) => a - b);
    yield frame(`Done: ${sorted.length} distinct Leyland number(s): ${sorted.join(", ")}.`, 5, {
        sorted,
        count: sorted.length,
    });
}

const module: AlgorithmModule = {
    id: "leyland-numbers",
    name: "Leyland Numbers",
    category: "math",
    complexity: { time: "O(P log P)", space: "O(P)" },
    defaultInput: { limit: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty set of Leyland numbers",
        "enumerate pairs 1 < x <= y <= limit",
        "compute n = x^y + y^x",
        "insert n into the set, which drops duplicates",
        "repeat until every pair has been processed",
        "done: output the values in sorted order",
    ],
    education: {
        intuition:
            "Leyland numbers are the values x^y + y^x. Because different pairs can land on the same value, the algorithm is really an exponentiation loop wrapped around a set: compute each value, insert it, and let the set remove repeats before sorting.",
        invariants: [
            "Each grid cell holds the value produced by exactly its own (x, y) pair.",
            "The set contains one copy of every value seen so far.",
            "A duplicate pair still keeps its cell value even though the set does not grow.",
        ],
        correctness:
            "The double loop visits every pair with 1 < x <= y <= limit exactly once, and each visit computes x^y + y^x. Inserting into a set keeps exactly the distinct values, so after the loops the set equals the set of all Leyland numbers for that limit. Sorting the keys produces the canonical increasing list.",
        complexityRationale:
            "There are P = limit(limit + 1)/2 - 1 pairs, each costing one exponentiation pair and one set insertion. Collecting the distinct values and sorting them costs O(D log D) for D distinct values, and the set and pair map hold O(P) entries.",
        uses: [
            "Exploring sums of mutual powers in number theory",
            "Teaching set deduplication over generated values",
            "Generating test data with repeated values",
        ],
        references: [
            "Leyland, The Leyland numbers, OEIS A076980",
            "Sloane, The On-Line Encyclopedia of Integer Sequences, entry A076980",
        ],
        workedExample:
            "For limit 3 the pairs are (2,2), (2,3), (3,3), giving 8, 17, and 54. No value repeats, so the sorted result is 8, 17, 54.",
    },
};

export default module;
