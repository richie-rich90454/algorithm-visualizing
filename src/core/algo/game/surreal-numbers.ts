/**
 * surreal-numbers.ts - Conway's Simplest Number Rule
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A surreal number is written { L | R } where L and R are sets of earlier
 * numbers and every left option is smaller than every right option. Its value
 * is the simplest number strictly between the two sets, where simplest means
 * born earliest in Conway's day-by-day construction. This module applies the
 * simplicity rule to dyadic rationals: if the bounds straddle zero the answer
 * is zero, if an integer lies between them the one closest to zero wins, and
 * otherwise the interval is doubled and the answer found there is halved. One
 * doubling removes one factor of two from the denominator, so the process ends
 * at the dyadic with the smallest denominator inside the interval.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(depth), bounded by the denominator's power of two
 *   Space: O(1) working state plus O(options) for the displayed cells
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Row zero holds the left options and row one the right options.
 *   - Row two holds the current lower and upper bounds; row three the answer.
 *   - The bounds are yellow while narrowing and the answer turns green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SurrealInput {
    left?: number[];
    right?: number[];
}

function finiteSorted(values: number[] | undefined): number[] {
    return Array.from(new Set((values ?? []).filter((value) => Number.isFinite(value)))).sort(
        (a, b) => a - b,
    );
}

function boundLabel(value: number): string {
    if (value === -Infinity) return "-inf";
    if (value === Infinity) return "+inf";
    return value.toString();
}

function makeCells(
    left: number[],
    right: number[],
    lower: number,
    upper: number,
    depth: number,
    result: number | null,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    left.forEach((value, index) =>
        entities.push({
            id: `left-${index}`,
            type: "cell",
            label: value.toString(),
            value,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, side: "left", value },
        }),
    );
    right.forEach((value, index) =>
        entities.push({
            id: `right-${index}`,
            type: "cell",
            label: value.toString(),
            value,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, side: "right", value },
        }),
    );
    const bounds: Array<[string, number]> = [
        ["lower", lower],
        ["upper", upper],
    ];
    bounds.forEach(([name, value], index) => {
        const state: EntityState = result === null ? "comparing" : "visited";
        entities.push({
            id: name,
            type: "cell",
            label: boundLabel(value),
            value: Number.isFinite(value) ? value : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: index, depth, infinite: !Number.isFinite(value) },
        });
    });
    entities.push({
        id: "result",
        type: "cell",
        label: result === null ? "?" : result.toString(),
        value: result ?? 0,
        state: result === null ? "idle" : "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 3, col: 0, depth, solved: result !== null },
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SurrealInput | null) ?? {};
    const left = finiteSorted(task.left);
    const right = finiteSorted(task.right);

    let lower = left.length > 0 ? Math.max(...left) : -Infinity;
    let upper = right.length > 0 ? Math.min(...right) : Infinity;
    if (lower >= upper) {
        upper = lower + 1;
    }

    let depth = 0;
    let divisor = 1;
    let result: number | null = null;

    const meta = () => ({
        depth,
        lower,
        upper,
        divisor,
        result,
        left: [...left],
        right: [...right],
    });

    yield {
        stepNumber: 0,
        entities: makeCells(left, right, lower, upper, depth, null),
        edges: [],
        description: `Form { ${left.join(", ") || " "} | ${right.join(", ") || " "} } and find its simplest value.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(),
    };

    yield {
        stepNumber: 1,
        entities: makeCells(left, right, lower, upper, depth, null),
        edges: [],
        description: `Largest left option ${boundLabel(lower)} and smallest right option ${boundLabel(upper)} bound the value.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(),
    };

    let step = 2;
    // Each pass halves the interval, so 80 passes exceed double precision; the cap
    // keeps absurdly close bounds from looping forever.
    for (let guard = 0; guard < 80; guard += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(left, right, lower, upper, depth, null),
            edges: [],
            description: `Depth ${depth}: is there a simplest number in (${boundLabel(lower)}, ${boundLabel(upper)})?`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(),
        };
        step += 1;

        if (lower === -Infinity && upper === Infinity) {
            result = 0;
        } else if (lower === -Infinity) {
            result = upper > 0 ? 0 : Number.isInteger(upper) ? upper - 1 : Math.floor(upper);
        } else if (upper === Infinity) {
            result = lower < 0 ? 0 : Number.isInteger(lower) ? lower + 1 : Math.ceil(lower);
        } else if (lower < 0 && upper > 0) {
            result = 0;
        } else {
            const smallestInteger = Math.floor(lower) + 1;
            if (smallestInteger < upper) {
                const largestInteger = Math.ceil(upper) - 1;
                result =
                    smallestInteger > 0 ? smallestInteger : largestInteger < 0 ? largestInteger : 0;
            }
        }

        if (result !== null) {
            yield {
                stepNumber: step,
                entities: makeCells(left, right, lower, upper, depth, result / divisor),
                edges: [],
                description: `Found ${result} at depth ${depth}; dividing by ${divisor} gives ${result / divisor}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta(),
            };
            step += 1;
            break;
        }

        yield {
            stepNumber: step,
            entities: makeCells(left, right, lower, upper, depth, null),
            edges: [],
            description: `No integer between the bounds; double them to (${lower * 2}, ${upper * 2}) and halve the answer.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(),
        };
        step += 1;

        lower *= 2;
        upper *= 2;
        divisor *= 2;
        depth += 1;
    }

    const finalValue = (result ?? 0) / divisor;
    yield {
        stepNumber: step,
        entities: makeCells(left, right, lower, upper, depth, finalValue),
        edges: [],
        description: `The simplest number between the options is ${finalValue}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...meta(), result: finalValue, done: true },
    };
}

/** The surreal simplicity rule module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Conway builds numbers one day at a time. On each day you may place a new number between any two earlier ones, and the value you get is the earliest-born number in that gap. If the gap contains zero, zero is earliest. Otherwise look for an integer, and if none fits, squeeze the gap by a factor of two and try again.",
        invariants: [
            "Every left option stays strictly below every right option.",
            "The answer always lies strictly inside the current bounds.",
            "Doubling the bounds doubles the answer, so the final division restores the value.",
        ],
        correctness:
            "The dyadic rationals are dense and are exactly the surreal numbers with finite birthday. Among the integers in an interval the one closest to zero is born earliest, and if none exists the interval lies between consecutive integers, where halving the answer from the doubled interval gives the earliest-born dyadic. Repeating until an integer appears terminates because doubling eventually makes the interval longer than one. By induction each halving step removes one factor of two from the denominator, so the returned value is the unique earliest-born number in the original interval.",
        complexityRationale:
            "Each iteration doubles the interval, so after at most k iterations it is wider than one for an answer with denominator 2 to the k, giving O(k) time. The bounds, depth, and divisor are constant state; the displayed option cells use O(options) space.",
        uses: [
            "Foundations of combinatorial game theory",
            "Constructing dyadic rationals from a simplicity rule",
            "Teaching the relationship between games and numbers",
        ],
        references: [
            "Conway, On Numbers and Games, 1976",
            "Knuth, Surreal Numbers, 1974",
            "Gonshor, An Introduction to the Theory of Surreal Numbers, 1986",
        ],
        workedExample:
            "For { 0 | 1 } the bounds are 0 and 1. No integer lies strictly between them, so double to (0, 2): the integer 1 lies inside, so the answer at this depth is 1. Halving gives 1/2, and indeed 1/2 is born on day two before any other number strictly between 0 and 1.",
    },
    id: "surreal-numbers",
    name: "Surreal Numbers",
    category: "game",
    complexity: { time: "O(k) for denominator 2^k", space: "O(options)" },
    defaultInput: { left: [0], right: [1] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the left options and the right options",
        "set the lower bound to the largest left option and the upper bound to the smallest right option",
        "if the bounds straddle zero, the value is zero",
        "if an integer lies strictly between the bounds, choose the one closest to zero",
        "otherwise double both bounds and halve whatever answer they yield",
        "done: report the simplest number between the bounds",
    ],
};

export default module;
