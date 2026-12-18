/**
 * miracle-sort.ts - Miracle Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Miracle sort checks whether the array is sorted. If it is not, it does
 * nothing and checks again, waiting for a miracle. The joke is that no amount
 * of waiting changes the arrangement, so the honest expected running time is
 * infinite. This visualization schedules a miracle after a fixed number of
 * failed checks so the animation terminates and the lesson is visible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(∞) expected - the real algorithm never finishes almost surely
 *   Space: O(n) for the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first out-of-order pair is YELLOW (comparing).
 *   - Frames that wait for a miracle keep the array IDLE.
 *   - The miracle turns every bar GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the miracle fires after a fixed number of failed checks.
 *   - The array is never touched before the miracle.
 *   - Useful only as a teaching joke about waiting instead of working.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MiracleInput {
    values?: number[];
    delay?: number;
}

/** Number of failed checks before the scheduled miracle. */
const DEFAULT_DELAY = 7;

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine to fill.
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

/** True when the array is nondecreasing. */
function isSorted(arr: number[]): boolean {
    return arr.every((value, index) => index === 0 || (arr[index - 1] as number) <= value);
}

/** Index of the first adjacent inversion, or -1 when sorted. */
function firstDisorder(arr: number[]): number {
    for (let i = 0; i + 1 < arr.length; i += 1) {
        if ((arr[i] as number) > (arr[i + 1] as number)) {
            return i;
        }
    }
    return -1;
}

/**
 * The Miracle Sort generator.
 *
 * @param input Either an array of numbers or a configuration object.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task: MiracleInput = Array.isArray(input)
        ? { values: input as number[] }
        : ((input as MiracleInput | null) ?? {});
    const arr = Array.isArray(task.values) ? [...task.values] : [5, 1, 4, 2, 3];
    const delay =
        typeof task.delay === "number" ? Math.max(1, Math.floor(task.delay)) : DEFAULT_DELAY;

    let step = 0;
    let checks = 0;
    let miracles = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { checks, miracles, delay, sorted: isSorted(arr) },
    });

    yield frame(
        new Map(),
        "Miracle sort: check the order, then wait for the universe to fix it.",
        0,
    );

    while (!isSorted(arr)) {
        const bad = firstDisorder(arr);
        const left = arr[bad] as number;
        const right = arr[bad + 1] as number;
        yield frame(
            new Map<number, EntityState>([
                [bad, "comparing"],
                [bad + 1, "comparing"],
            ]),
            `Check ${checks + 1}: A[${bad}] = ${left} exceeds A[${bad + 1}] = ${right}.`,
            1,
        );
        checks += 1;

        const untilMiracle = delay - (checks % delay);
        yield frame(
            new Map(),
            `No natural order yet - waiting for a miracle (${untilMiracle} more failed check(s)).`,
            2,
        );

        if (checks % delay === 0) {
            arr.sort((a, b) => a - b);
            miracles += 1;
            yield frame(
                new Map<number, EntityState>(arr.map((_, index) => [index, "highlight"])),
                `A miracle occurs: the array is now in nondecreasing order.`,
                3,
            );
        }
    }

    yield frame(
        new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
        `Done after ${checks} check(s) and ${miracles} miracle(s).`,
        4,
    );
}

/** The Miracle Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Check whether the array is sorted. If it is not, do nothing and check again. Eventually, maybe, a miracle sorts it. The algorithm is a joke about relying on luck or prayer instead of doing work.",
        invariants: [
            "The array is untouched until a miracle occurs.",
            "Every non-miracle check is followed by another check.",
            "Once the miracle fires, the array is sorted.",
        ],
        correctness:
            "The real algorithm has no correctness argument beyond 'a miracle happens': spontaneous sorting has probability zero, so it never terminates almost surely. For the visualization a miracle is scheduled after a fixed number of failed checks, so the modeled version terminates and returns the sorted arrangement. The module reports the scheduled miracle honestly instead of pretending the sort discovered the order.",
        complexityRationale:
            "Without the scheduled miracle the expected running time is infinite, because no finite amount of waiting makes a probability-zero event happen. In the finite model at most d checks of O(n) work are needed, so O(n·d) time and O(n) space. The displayed O(∞) is the honest bound for the joke.",
        uses: [
            "Teaching the difference between termination and almost-sure termination",
            "A parody of 'just wait and it will fix itself' debugging",
            "A deterministic testbed for scheduling a deus ex machina",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (sorting humor)",
            "Wikipedia, Bogosort (variants)",
        ],
        workedExample:
            "For [5, 1, 4, 2, 3] the first check finds 5 > 1 and fails. With a delay of seven checks, the seventh failure triggers the miracle, which rewrites the array as [1, 2, 3, 4, 5].",
    },
    id: "miracle-sort",
    name: "Miracle Sort",
    category: "sorting",
    complexity: { time: "O(∞) expected", space: "O(n)" },
    defaultInput: { values: [5, 1, 4, 2, 3], delay: DEFAULT_DELAY },
    visualType: "array",
    run,
    pseudocode: [
        "start: copy A and set checks ← 0, miracles ← 0",
        "while A is not sorted: find the first adjacent disorder",
        "record the failed check and wait for a miracle",
        "after a fixed delay, the miracle sorts A",
        "done: A is sorted by divine intervention",
    ],
};

export default module;
