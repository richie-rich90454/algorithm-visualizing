/**
 * schwartzian-transform-sort.ts - Schwartzian Transform Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Also called decorate-sort-undecorate. Expensive keys are computed once per
 * record, attached to the record, and then the records are sorted by the
 * cached key. The keys are stripped at the end. For a plain array the key can
 * be anything derived from the value; here it is the absolute value, so the
 * output is ordered by magnitude while preserving the original values.
 *
 * The point of the technique is that a key function which is costly (parsing,
 * hashing, normalizing) runs exactly n times instead of once per comparison.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) with a comparison sort on the cached keys, plus O(n)
 *          key computations
 *   Space: O(n) for the decorated records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Records are bars labeled with their value and cached key.
 *   - The two records being compared are YELLOW (comparing).
 *   - A shifted record flashes RED (swapped).
 *   - The decorated order that is final is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Decorated {
    value: number;
    key: number;
    origin: number;
}

function makeBars(
    records: Decorated[],
    decorate: boolean,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return records.map((record, index) => {
        const metadata: Record<string, number> = decorate
            ? { index, key: record.key, origin: record.origin }
            : { index };
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: decorate ? `${record.value} (${record.key})` : String(record.value),
            value: record.value,
            state: states.get(index) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata,
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [-3, 1, -5, 2, 4, -1];
    const records: Decorated[] = arr.map((value, origin) => ({
        value,
        key: Math.abs(value),
        origin,
    }));
    const order: Decorated[] = records.map((record) => ({ ...record }));

    let step = 0;
    let comparisons = 0;
    let moves = 0;

    const frame = (
        decorate: boolean,
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(order, decorate, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves, ...extra },
    });

    yield frame(false, new Map(), "Start with the raw records and no cached keys.", 0);
    step += 1;

    yield frame(
        true,
        new Map(order.map((_, index) => [index, "highlight"] as [number, EntityState])),
        `Decorate: every record gets its key |value|, computed once (${order.map((r) => r.key).join(", ")}).`,
        1,
    );
    step += 1;

    for (let i = 1; i < order.length; i += 1) {
        const item = order[i] as Decorated;
        let j = i - 1;
        while (j >= 0) {
            comparisons += 1;
            yield frame(
                true,
                new Map<number, EntityState>([
                    [j, "comparing"],
                    [j + 1, "highlight"],
                ]),
                `Compare cached keys ${(order[j] as Decorated).key} and ${item.key}.`,
                2,
                { leftKey: (order[j] as Decorated).key, rightKey: item.key },
            );
            step += 1;

            if ((order[j] as Decorated).key <= item.key) {
                break;
            }

            order[j + 1] = order[j] as Decorated;
            moves += 1;
            yield frame(
                true,
                new Map<number, EntityState>([
                    [j, "swapped"],
                    [j + 1, "swapped"],
                ]),
                `Shift key ${(order[j] as Decorated).key} right; no key is recomputed.`,
                3,
            );
            step += 1;
            j -= 1;
        }
        order[j + 1] = item;
    }

    yield frame(
        false,
        new Map(order.map((_, index) => [index, "sorted"] as [number, EntityState])),
        "Undecorate: drop the cached keys and keep the original values.",
        4,
    );
    step += 1;

    yield frame(
        false,
        new Map(order.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Done after ${comparisons} key comparisons and ${moves} moves.`,
        5,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a sort key is expensive to compute, compute it once per item and carry it along. Attach the key to each record (decorate), sort the records by the cached key, then throw the keys away (undecorate). Each comparison then reads a number instead of redoing the expensive work.",
        invariants: [
            "Every record keeps exactly one cached key for the whole run.",
            "The key function is evaluated exactly n times, once per record.",
            "Sorting by cached keys is stable because equal keys are never shifted past each other.",
        ],
        correctness:
            "The decorated sort orders records by the same key that the original comparator would compute, so the final order is the order the key defines. Undecorating only removes auxiliary fields and cannot change the order of the values. Stability follows from shifting only on a strictly greater key.",
        complexityRationale:
            "Decoration costs O(n) key evaluations and O(n) space. The comparison sort on cached keys costs O(n log n) comparisons with an O(1) key lookup each, and undecoration is O(n). The total is O(n log n) time plus the cost of n key computations.",
        uses: [
            "Sorting records by a parsed or normalized field",
            "Case-insensitive or locale-aware string sorting",
            "Sorting by a distance or hash that is expensive to recompute",
        ],
        references: [
            "Schwartz, Randal L., the Schwartzian Transform idiom in Perl, 1994",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, on key-indexed sorting",
        ],
        workedExample:
            "For [-3, 1, -5, 2] the keys are [3, 1, 5, 2]. Sorting the decorated records by key gives (1,1), (2,2), (-3,3), (-5,5), and stripping the keys returns [1, 2, -3, -5], ordered by magnitude.",
    },
    id: "schwartzian-transform-sort",
    name: "Schwartzian Transform Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [-3, 1, -5, 2, 4, -1],
    visualType: "array",
    run,
    pseudocode: [
        "start with the raw records",
        "decorate each record with its computed key",
        "compare two decorated records by their cached keys",
        "shift the record when its key is out of order",
        "undecorate by dropping the keys",
        "done: records are ordered by key",
    ],
};

export default module;
