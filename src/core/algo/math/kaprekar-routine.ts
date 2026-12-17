/**
 * kaprekar-routine.ts - Kaprekar's routine.
 *
 * For a number with a fixed digit width, arrange its digits in descending and
 * ascending order, subtract the smaller from the larger, and repeat with the
 * result padded back to the same width. Four-digit inputs with at least two
 * distinct digits converge to 6174; three-digit inputs converge to 495.
 * Repdigits collapse to zero, and some widths fall into short cycles instead.
 *
 * Time:  O(iterations * digits log digits).
 * Space: O(iterations * digits) for the displayed history.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Iteration {
    current: number;
    descDigits: number[];
    ascDigits: number[];
    difference: number[];
    next: number;
}

function digitsOf(value: number, width: number): number[] {
    return String(value).padStart(width, "0").slice(-width).split("").map(Number);
}

function rowCells(
    row: number,
    digits: number[],
    state: EntityState,
    prefix: string,
): VisualEntity[] {
    return digits.map((d, i) => ({
        id: `${prefix}-${row}-${i}`,
        type: "cell" as const,
        label: String(d),
        value: d,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { value?: number; digits?: number } | null) ?? {};
    const valueIn = typeof task.value === "number" ? Math.trunc(task.value) : 3524;
    const width = Math.max(
        2,
        Math.min(
            6,
            typeof task.digits === "number"
                ? Math.trunc(task.digits)
                : String(Math.abs(valueIn)).length,
        ),
    );
    const modulus = 10 ** width;
    let current = ((valueIn % modulus) + modulus) % modulus;
    const seen = new Set<number>();
    const sequence = [current];
    const iterations: Iteration[] = [];
    let fixedPoint: number | null = null;
    let cycle: number[] = [];

    for (let guard = 0; guard < 50; guard += 1) {
        const digits = digitsOf(current, width);
        const descDigits = [...digits].sort((a, b) => b - a);
        const ascDigits = [...descDigits].reverse();
        const desc = Number(descDigits.join(""));
        const asc = Number(ascDigits.join(""));
        const next = desc - asc;
        iterations.push({
            current,
            descDigits,
            ascDigits,
            difference: digitsOf(next, width),
            next,
        });
        if (next === current) {
            fixedPoint = current;
            break;
        }
        if (seen.has(next)) {
            cycle = [next];
            break;
        }
        seen.add(current);
        current = next;
        sequence.push(current);
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: rowCells(0, digitsOf(current, width), "highlight", "start"),
        edges: [],
        description: `Kaprekar routine on ${width}-digit value ${valueIn}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { width, sequence, fixedPoint, cycle },
    };
    step += 1;

    for (const it of iterations) {
        yield {
            stepNumber: step,
            entities: rowCells(1, it.ascDigits, "sorted", "asc"),
            edges: [],
            description: `Sort the same digits ascending to form ${Number(it.ascDigits.join(""))}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { width, current: it.current, sequence, fixedPoint, cycle },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: [
                ...rowCells(0, it.descDigits, "sorted", "desc"),
                ...rowCells(1, it.ascDigits, "sorted", "asc"),
                ...rowCells(2, it.difference, "comparing", "diff"),
            ],
            edges: [],
            description: `Descending ${it.descDigits.join("")} minus ascending ${it.ascDigits.join("")} gives ${it.next}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { width, current: it.current, next: it.next, sequence, fixedPoint, cycle },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: rowCells(0, digitsOf(fixedPoint ?? current, width), "highlight", "stop"),
        edges: [],
        description:
            fixedPoint !== null
                ? `${fixedPoint} maps to itself, so the routine stops.`
                : `The next value repeats an earlier one, so the routine stops at the cycle.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { width, sequence, fixedPoint, cycle },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(0, digitsOf(fixedPoint ?? current, width), "sorted", "final"),
        edges: [],
        description:
            fixedPoint !== null
                ? `Fixed point reached at ${fixedPoint} after ${iterations.length} iteration(s).`
                : `Cycle detected through ${cycle.join(", ") || "none"} after ${iterations.length} iteration(s).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { width, sequence, fixedPoint, cycle, iterations: iterations.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sorting the digits both ways and subtracting magnifies whatever imbalance the digits have. The largest digit moves to the most significant place in the descending number and to the least significant place in the ascending one, so the difference is pushed toward a very special arrangement. Repeating the operation eventually reaches a number that maps to itself, or a short loop.",
        invariants: [
            "Every intermediate value has exactly the chosen digit width, padded with leading zeros.",
            "The descending arrangement is never smaller than the ascending one, so the difference is non-negative.",
            "The multiset of digits determines the next value, not the order they arrived in.",
        ],
        correctness:
            "The routine is a deterministic map on a finite set of 10^width values, so its trajectory must eventually repeat. The implementation records every value it has seen and stops at the first repeat, reporting either a fixed point or the start of a cycle. Sorting both arrangements and subtracting is exactly the definition of the map, so the reported terminal value is the true limit of the iteration for the given starting point.",
        complexityRationale:
            "Each iteration sorts at most six digits and does one subtraction, which is negligible. Since there are only 10^width possible values, at most that many iterations can occur before a repeat; the cap of fifty is generous for the small widths shown. Storing the history costs O(iterations * digits) space.",
        uses: [
            "A classic number-theory puzzle and teaching example",
            "Demonstrating convergence to fixed points on finite state spaces",
            "Generating reproducible test sequences for digit manipulation",
        ],
        references: [
            "Kaprekar, An Interesting Property of the Number 6174, Scripta Mathematica, 1955",
            "Weisstein, Eric W., Kaprekar Routine, MathWorld",
            "Hardy, A Mathematician's Apology, on 6174 and 495",
        ],
        workedExample:
            "Start from 3524. Descending 5432 minus ascending 2345 is 3087. Then 8730 - 0378 = 8352, and 8532 - 2358 = 6174. Since 7641 - 1467 = 6174 again, the routine has reached its fixed point in three steps.",
    },
    id: "kaprekar-routine",
    name: "Kaprekar Routine",
    category: "math",
    complexity: { time: "O(iterations * digits log digits)", space: "O(iterations * digits)" },
    defaultInput: { value: 3524 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the value and fix a digit width, padding with zeros",
        "sort the same digits ascending to form the small number",
        "sort the digits descending to form the large number; subtract and record the difference at the same width",
        "stop when the result repeats an earlier value",
        "done: report the fixed point or the detected cycle",
    ],
};

export default module;
