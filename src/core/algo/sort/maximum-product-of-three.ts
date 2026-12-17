/**
 * maximum-product-of-three.ts – Maximum Product of Three Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Return the largest product of any three numbers in the array. Sorting
 * solves it in O(n log n), but the answer only ever comes from two candidate
 * triples: the three largest values, or the two smallest (most negative)
 * values together with the largest. Tracking those five values in one pass
 * gives an O(n) solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – a single pass maintaining five running extremes
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value being folded into the trackers is YELLOW (comparing).
 *   - The positions contributing to the winning triple are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With fewer than three values the answer is reported as 0.
 *   - Negative values are handled: two negatives make a positive product.
 *   - Duplicates are allowed and update the trackers by strict comparison.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [-10, -10, 5, 2];

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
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

/** Keep Infinity out of frame metadata so frames stay serializable. */
function safe(value: number): number {
    return Number.isFinite(value) ? value : 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values: number[] = Array.isArray(input)
        ? (input as unknown[]).filter(
              (value): value is number => typeof value === "number" && Number.isFinite(value),
          )
        : [...DEFAULT_INPUT];

    let step = 0;
    let max1 = -Infinity;
    let max2 = -Infinity;
    let max3 = -Infinity;
    let min1 = Infinity;
    let min2 = Infinity;
    let candidateA = 0;
    let candidateB = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            max1: safe(max1),
            max2: safe(max2),
            max3: safe(max3),
            min1: safe(min1),
            min2: safe(min2),
            candidateA,
            candidateB,
            answer: Math.max(candidateA, candidateB),
        },
    });

    yield frame("Start with the array.", 0);
    step += 1;

    if (values.length < 3) {
        yield frame("Fewer than three values, so there is no triple to multiply.", 6);
        return;
    }

    yield frame("Track the three largest and the two smallest values seen so far.", 1);
    step += 1;

    for (let index = 0; index < values.length; index += 1) {
        const value = values[index] as number;

        if (value > max1) {
            max3 = max2;
            max2 = max1;
            max1 = value;
        } else if (value > max2) {
            max3 = max2;
            max2 = value;
        } else if (value > max3) {
            max3 = value;
        }
        yield frame(
            `${value} folded into the largest trackers.`,
            2,
            new Map<number, EntityState>([[index, "comparing"]]),
        );
        step += 1;

        if (value < min1) {
            min2 = min1;
            min1 = value;
        } else if (value < min2) {
            min2 = value;
        }
        yield frame(
            `${value} folded into the smallest trackers.`,
            3,
            new Map<number, EntityState>([[index, "highlight"]]),
        );
        step += 1;
    }

    candidateA = max1 * max2 * max3;
    yield frame(`Candidate A from the three largest: ${candidateA}.`, 4);
    step += 1;

    candidateB = min1 * min2 * max1;
    yield frame(`Candidate B from the two smallest and the largest: ${candidateB}.`, 5);
    step += 1;

    const winning = new Set<number>();
    const answer = Math.max(candidateA, candidateB);
    for (let index = 0; index < values.length; index += 1) {
        const value = values[index] as number;
        if (
            value === max1 ||
            value === max2 ||
            value === max3 ||
            value === min1 ||
            value === min2
        ) {
            winning.add(index);
        }
    }
    yield frame(
        `Done: the maximum product of three is ${answer}.`,
        6,
        new Map<number, EntityState>(
            [...winning].map((index) => [index, "sorted"] as [number, EntityState]),
        ),
    );
}

const module: AlgorithmModule = {
    id: "maximum-product-of-three",
    name: "Maximum Product of Three",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the array",
        "track the three largest and the two smallest values seen so far",
        "for each value, insert it into the largest trackers",
        "insert it into the smallest trackers",
        "candidate A is the product of the three largest",
        "candidate B is the product of the two smallest and the largest",
        "done: report the larger candidate",
    ],
    education: {
        intuition:
            "The best triple is either three big positive numbers or two big negative numbers and the biggest positive one. Any other choice replaces one factor with something no larger in magnitude, so only these five extreme values matter.",
        invariants: [
            "max1 >= max2 >= max3 are the three largest values processed so far.",
            "min1 <= min2 are the two smallest values processed so far.",
            "Every processed value is accounted for in the trackers or is dominated by them.",
        ],
        correctness:
            "For any triple, its product is maximized by making each factor as extreme as possible in the needed direction. If the triple has zero or one negative factor, the three largest values dominate it. If it has two or three negative factors, replacing the positive factor by max1 and the negatives by min1 and min2 never decreases the product. Hence one of the two candidates is optimal.",
        complexityRationale:
            "Each value triggers a constant number of comparisons against five trackers, so the pass is O(n). Only five scalars are stored, so auxiliary space is O(1).",
        uses: [
            "Revenue or score maximization over triples",
            "Detecting the extreme triple in sensor readings",
            "Teaching the sign analysis behind greedy extremes",
        ],
        references: [
            "LeetCode 628, Maximum Product of Three Numbers",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 9 (selection)",
            "Bentley, Programming Pearls, Column 11 (sorting)",
        ],
        workedExample:
            "For [-10, -10, 5, 2] the three largest are 5, 2, -10, giving candidate A = -100. The two smallest are -10, -10, so candidate B = (-10)(-10)(5) = 500. The larger is 500.",
    },
};

export default module;
