/**
 * interpolation-search.ts – Interpolation Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Interpolation search is binary search with a better guess. Where binary
 * search always probes the middle of the interval, interpolation search
 * estimates the probe position using a linear formula that assumes the values
 * are roughly uniformly distributed: the closer the target is to the low end,
 * the closer the probe lands to the low end.
 *
 *   probe = low + ⌊((target − arr[low]) × (high − low)) / (arr[high] − arr[low])⌋
 *
 * On uniformly distributed data this converges to O(log log n) comparisons –
 * extraordinarily fast. On adversarial distributions it degrades to O(n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log log n) average, O(n) worst
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The interpolated probe position is YELLOW (comparing).
 *   - The surviving interval is PINK (highlight).
 *   - A hit turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires a sorted array *and* assumes roughly uniform values.
 *   - Perfect example of an algorithm whose constant factors matter and whose
 *     worst case hides a surprising cost.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with placeholder positions.
 */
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
 * The Interpolation Search generator.
 *
 * @param input The search task: `{ array, target }` with a sorted array.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Normalize the input; fall back to a fixed example when malformed.
    const task = (input as { array?: number[]; target?: number } | null) ?? {};
    const arr = Array.isArray(task.array)
        ? [...(task.array as number[])]
        : [10, 20, 30, 40, 50, 60, 70, 80];
    const target = typeof task.target === "number" ? task.target : 60;

    let step = 0;
    let comparisons = 0;

    // Frame 0: the untouched initial state.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Searching for ${target} – interpolation search guesses the probe position.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, target },
    };
    step += 1;

    let low = 0;
    let high = arr.length - 1;

    // Search while the interval is valid and the target is within its values.
    while (low <= high) {
        const lowVal = arr[low];
        const highVal = arr[high];
        if (lowVal === undefined || highVal === undefined) {
            break;
        }

        // Bail out when the interval is degenerate (division by zero).
        // Every value in [low..high] is identical then, so check it once.
        if (highVal === lowVal) {
            comparisons += 1;
            if (lowVal === target) {
                const foundStates = new Map<number, EntityState>([[low, "sorted"]]);
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, foundStates),
                    edges: [],
                    description: `Found ${target} at index ${low} after ${comparisons} comparisons.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { comparisons, target, foundIndex: low },
                };
                return;
            }
            break;
        }

        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: `Interval [${low}..${high}] is valid – interpolating a probe.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, target, low, high },
        };
        step += 1;

        // The heart of the algorithm: interpolate the probe position between
        // the two endpoints, scaled by how far the target sits between them.
        const pos = low + Math.floor(((target - lowVal) * (high - low)) / (highVal - lowVal));

        // Clamp the probe into the current interval.
        const mid = Math.min(Math.max(pos, low), high);
        const midValue = arr[mid];
        if (midValue === undefined) {
            break;
        }
        comparisons += 1;

        const states = new Map<number, EntityState>();
        for (let i = low; i <= high; i += 1) {
            states.set(i, "highlight");
        }
        states.set(mid, "comparing");

        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description: `Interpolated probe at index ${mid} – value is ${midValue}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { comparisons, target, low, high, mid },
        };
        step += 1;

        if (midValue === target) {
            const foundStates = new Map<number, EntityState>([[mid, "sorted"]]);
            yield {
                stepNumber: step,
                entities: makeBars(arr, foundStates),
                edges: [],
                description: `Found ${target} at index ${mid} after ${comparisons} comparisons.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { comparisons, target, foundIndex: mid },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeBars(arr, foundStates),
                edges: [],
                description: `Done: ${target} located at index ${mid}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { comparisons, target, foundIndex: mid },
            };
            return;
        }

        if (midValue < target) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
        yield {
            stepNumber: step,
            entities: makeBars(
                arr,
                new Map<number, EntityState>([
                    [low, "highlight"],
                    [high, "highlight"],
                ]),
            ),
            edges: [],
            description: `Shrunk to [${low}..${high}] on the ${midValue < target ? "right" : "left"} of ${midValue}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, target, low, high },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `${target} is not in the array after ${comparisons} comparisons.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, target },
    };
}

/** The Interpolation Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Interpolation search estimates the probe position from the target's value assuming keys are roughly uniformly distributed. A target near the low end probes near the low end, unlike binary search which always probes the middle.",
        invariants: [
            "If the target is present, it lies within the current value-bounded interval.",
            "The probe position is between low and high by the interpolation formula.",
        ],
        correctness:
            "With sorted keys, if the probe value is below the target the search moves right and if above it moves left; the interpolated point is a valid position in the interval, so the search region always shrinks consistently with binary search.",
        complexityRationale:
            "Under a uniform distribution each probe removes a fraction of the range, giving O(log log n) expected comparisons; on skewed data it degrades to O(n). Only index variables are stored, O(1) space.",
        uses: [
            "Searching large uniformly distributed sorted arrays",
            "Phone-book style lookups",
            "Teaching distribution-aware searching",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.2.1 (interpolation search)",
            "Pearson, Interpolation Search: An Iterative Development, Communications of the ACM, 1990",
        ],
        workedExample:
            "In [10,20,30,40,50,60,70,80] for target 60, the linear estimate points close to index 5, which holds 60, so the answer is found immediately instead of starting at the middle.",
    },
    id: "interpolation-search",
    name: "Interpolation Search",
    category: "searching",
    complexity: { time: "O(log log n)", space: "O(1)" },
    // An arithmetic progression (uniform distribution) plays to its strengths.
    defaultInput: { array: [10, 20, 30, 40, 50, 60, 70, 80], target: 60 },
    visualType: "array",
    run,
    pseudocode: [
        "set lo ← 0 and hi ← n-1 over the sorted uniform array",
        "while lo ≤ hi and target is inside A[lo]..A[hi]",
        "pos ← lo+⌊((target-A[lo])×(hi-lo))/(A[hi]-A[lo])⌋; compare A[pos]",
        "if A[pos] = target: return pos; else shrink lo ← pos+1 or hi ← pos-1",
        "done: report the found index or that the target is absent",
    ],
};

export default module;
