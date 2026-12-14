/**
 * streetlight-search.ts - Streetlight Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * You lost your keys in a dark park. Rather than search where you dropped
 * them, you search under the streetlight because that is where you can see.
 * The algorithm is a perfectly ordinary linear search, but it is only allowed
 * to scan the first k positions, the illuminated prefix. Anything in the dark
 * region is never compared, so the search can report "not found" for a target
 * that is sitting just outside the light.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) - at most k comparisons, where k is the lit prefix length
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Lit positions start PINK (highlight); dark positions stay IDLE.
 *   - The position being compared is YELLOW (comparing).
 *   - A match flashes GREEN (sorted) and the search stops.
 *   - A failed run ends with a caption noting that the dark region was never
 *     examined.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Correct relative to the lit prefix, wrong relative to the whole array.
 *   - Deterministic: it scans the prefix left to right.
 *   - A deterministic parody of the streetlight effect in search.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface StreetlightInput {
    array?: number[];
    target?: number;
    lit?: number;
}

const DEFAULT_ARRAY = [8, 3, 5, 9, 1, 7];
const DEFAULT_TARGET = 7;
const DEFAULT_LIT = 3;

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The array values, in display order.
 * @param lit How many leading positions are illuminated.
 * @param states Optional index -> state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine.
 */
function makeBars(
    arr: number[],
    lit: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? (index < lit ? "highlight" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, lit: index < lit },
    }));
}

/**
 * The Streetlight Search generator.
 *
 * @param input Either a configuration object or malformed data.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as StreetlightInput | null) ?? {};
    const arr = Array.isArray(task.array) ? [...task.array] : [...DEFAULT_ARRAY];
    const target = typeof task.target === "number" ? task.target : DEFAULT_TARGET;
    const lit =
        typeof task.lit === "number"
            ? Math.max(0, Math.min(arr.length, Math.floor(task.lit)))
            : Math.min(DEFAULT_LIT, arr.length);

    let step = 0;
    let comparisons = 0;
    let foundIndex = -1;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, lit, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, target, lit, foundIndex },
    });

    yield frame(
        new Map(),
        `Lost keys: ${arr.length} positions, but only the first ${lit} are lit; looking for ${target}.`,
        0,
    );
    yield frame(new Map(), `Enter the lit prefix and scan i from 0 to ${lit - 1}.`, 1);

    for (let i = 0; i < lit; i += 1) {
        comparisons += 1;
        const value = arr[i] as number;
        if (value === target) {
            foundIndex = i;
            yield frame(
                new Map<number, EntityState>([[i, "sorted"]]),
                `A[${i}] = ${value} matches ${target}; return index ${i}.`,
                2,
            );
            return;
        }
        yield frame(
            new Map<number, EntityState>([[i, "comparing"]]),
            `A[${i}] = ${value} is not ${target}; keep scanning the lit region.`,
            2,
        );
    }

    yield frame(
        new Map(),
        `The lit prefix is exhausted after ${comparisons} comparison(s); report ${target} as not found.`,
        3,
    );
    yield frame(
        new Map(),
        `Done: nothing past index ${lit - 1} was ever checked, so the dark region is invisible.`,
        4,
    );
}

/** The Streetlight Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "You lost your keys in a dark park, so you search under the streetlight because that is where you can see. The scan is a correct linear search of the lit prefix and says nothing about the dark. It is a joke about optimizing the part of the problem that is convenient instead of the part that matters.",
        invariants: [
            "Every index below the current one has been checked and does not match.",
            "No index at or beyond k is ever examined.",
            "Any index returned satisfies A[index] = target.",
        ],
        correctness:
            "Inside the illuminated prefix the loop is ordinary linear search: a returned index is a true match, and an exhausted prefix contains no match in that prefix. The algorithm makes no claim about positions k through n-1, which is exactly the streetlight effect. It is correct relative to the set it searches and wrong relative to the whole array.",
        complexityRationale:
            "The scan performs at most k comparisons of constant cost, so the time is O(k); k is independent of where the target actually is. Only a few counters and an index are stored, so the auxiliary space is O(1).",
        uses: [
            "Teaching the difference between searching the whole space and searching an easy subset",
            "A cautionary model for heuristic search that quietly ignores part of the state space",
            "Explaining why 'no bug found' depends on where you looked",
        ],
        references: [
            "Wikipedia, Streetlight effect",
            "Kaplan, The Conduct of Inquiry (1964), on the drunkard's search",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 2 (linear search)",
        ],
        workedExample:
            "For A = [8, 3, 5, 9, 1, 7], target 7, and k = 3, the scan checks 8, 3, and 5, then stops. The 7 at index 5 is never compared, so the search reports not found even though the target is present.",
    },
    id: "streetlight-search",
    name: "Streetlight Search",
    category: "searching",
    complexity: { time: "O(k) lit prefix", space: "O(1)" },
    defaultInput: { array: [...DEFAULT_ARRAY], target: DEFAULT_TARGET, lit: DEFAULT_LIT },
    visualType: "array",
    run,
    pseudocode: [
        "read the array A, the target, and the number k of lit positions",
        "for i <- 0 to k-1: scan only the illuminated prefix",
        "if A[i] = target: return i as the match",
        "after the lit prefix: report the target as not found",
        "done: return the result of searching where the light is",
    ],
};

export default module;
