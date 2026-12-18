/**
 * repeating-decimal-expansion.ts - Long division with a remainder table.
 *
 * Expanding n/d in base ten is ordinary long division: the integer part is
 * n div d, and each following digit is produced from the remainder. Because a
 * remainder is always smaller than d, at most d different remainders can
 * occur; once one repeats, the digits between the two occurrences repeat
 * forever. Tracking remainders in a table is therefore enough to detect the
 * repetend without any pattern matching on the digits themselves.
 *
 *   Time:  O(d)   at most d remainders before one repeats
 *   Space: O(d)   the remainder table plus the produced digits
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    id: string,
    label: string,
    state: EntityState,
): VisualEntity {
    return {
        id,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numerator?: number; denominator?: number } | null) ?? {};
    const rawNumerator =
        typeof task.numerator === "number" && Number.isFinite(task.numerator)
            ? Math.trunc(task.numerator)
            : 1;
    const rawDenominator =
        typeof task.denominator === "number" && Number.isFinite(task.denominator)
            ? Math.trunc(task.denominator)
            : 7;
    // Cap the denominator: the remainder table can hold up to d entries, each drawn in several frames.
    const denominator = Math.min(1000, Math.abs(rawDenominator) || 1);
    const sign = rawNumerator < 0 !== rawDenominator < 0 ? "-" : "";
    const numerator = Math.abs(rawNumerator);

    const integerPart = Math.floor(numerator / denominator);
    let remainder = numerator % denominator;
    const digits: string[] = [];
    const seen = new Map<number, number>();
    let cycleStart: number | null = null;
    let step = 0;

    const expansion = (): string => {
        if (digits.length === 0) return `${sign}${integerPart}`;
        const cut = cycleStart === null ? digits.length : cycleStart;
        const head = digits.slice(0, cut).join("");
        const tail = cycleStart === null ? "" : `(${digits.slice(cycleStart).join("")})`;
        return `${sign}${integerPart}.${head}${tail}`;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, string | number | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [
            cell(0, 0, "integer-part", `${sign}${integerPart}`, "sorted"),
        ];
        digits.forEach((digit, index) => {
            const inCycle = cycleStart !== null && index >= cycleStart;
            const state: EntityState =
                index === digits.length - 1 ? "comparing" : inCycle ? "highlight" : "sorted";
            entities.push(cell(0, index + 1, `digit-${index}`, digit, state));
        });
        let col = 0;
        for (const [value, position] of seen) {
            entities.push(cell(1, col, `seen-${value}`, `r=${value}@${position}`, "unvisited"));
            col += 1;
        }
        entities.push(cell(2, 0, "remainder", `r=${remainder}`, "active"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                remainder,
                digits: digits.join(""),
                cycleStart: cycleStart ?? -1,
                expansion: expansion(),
                ...extra,
            },
        };
    };

    yield frame(
        `Long division of ${sign}${numerator} by ${denominator}: integer part ${sign}${integerPart}, remainder ${remainder}.`,
        0,
    );
    step += 1;
    yield frame("Record every remainder so a repeated one exposes the repetend.", 1);
    step += 1;

    while (remainder !== 0 && !seen.has(remainder)) {
        yield frame(`Remainder ${remainder} has not been seen, so produce another digit.`, 2);
        step += 1;

        const position = digits.length;
        seen.set(remainder, position);
        const scaled = remainder * 10;
        yield frame(
            `Record r=${remainder} at digit position ${position}; multiply it by 10 to get ${scaled}.`,
            3,
        );
        step += 1;

        const digit = Math.floor(scaled / denominator);
        remainder = scaled % denominator;
        digits.push(String(digit));
        yield frame(
            `Digit ${digit} = floor(${scaled} / ${denominator}), and the new remainder is ${remainder}.`,
            4,
        );
        step += 1;
    }

    yield frame(
        remainder === 0
            ? "The remainder is 0, so the expansion stops here."
            : `Remainder ${remainder} already appeared, so the expansion repeats.`,
        5,
    );
    step += 1;

    if (remainder === 0) {
        yield frame("Nothing repeats: the decimal terminates exactly.", 6);
        step += 1;
    } else {
        cycleStart = seen.get(remainder) ?? 0;
        yield frame(
            `The digits from position ${cycleStart} repeat forever: ${digits.slice(cycleStart).join("")}.`,
            6,
        );
        step += 1;
    }

    yield frame(`Final expansion: ${expansion()}.`, 7, { numerator, denominator });
}

const module: AlgorithmModule = {
    id: "repeating-decimal-expansion",
    name: "Repeating Decimal Expansion",
    category: "math",
    complexity: { time: "O(d)", space: "O(d)" },
    defaultInput: { numerator: 1, denominator: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "let q be the integer part and r the remainder of n divided by d",
        "start an empty digit list and an empty table of seen remainders",
        "while r is not 0 and r has not been seen before",
        "record r's position, then multiply r by 10",
        "append floor(r / d) as the next digit and set r to r mod d",
        "after the loop, either r is 0 or r repeats an earlier value",
        "if r repeats, the digits from its first position form the repetend",
        "done: write q, then the digits with the repetend in parentheses",
    ],
    education: {
        intuition:
            "A fraction becomes a decimal through long division. Each step multiplies the current remainder by ten, takes one digit of the quotient, and keeps the new remainder. Since every remainder is smaller than the denominator there are only finitely many possible values, so a remainder must eventually repeat or reach zero. The first repeat marks exactly where the decimal starts cycling.",
        invariants: [
            "The integer part plus the produced digits and the current remainder always reconstruct the original fraction.",
            "Every recorded remainder is distinct until the loop stops.",
            "When a remainder repeats at position p, the digits from p onward repeat forever.",
        ],
        correctness:
            "Long division maintains the identity n/d = q + 0.d1d2... + r/(d times the current power of ten). Storing r together with its digit position lets the scan recognize the first repeated remainder. Once a remainder repeats, the subsequent digits are generated from the same state as before, so they repeat exactly, and the digits between the two occurrences are the repetend. If the remainder reaches zero the process has consumed the fraction exactly and the decimal terminates.",
        complexityRationale:
            "The remainder is always in the range 0 to d minus 1, so the table holds at most d entries before a value must repeat. Each loop iteration does constant work, giving O(d) time and O(d) space for the table and the digits.",
        uses: [
            "Teaching rational numbers and repeating decimals",
            "Finding repetend lengths for modular arithmetic",
            "Exact decimal output in calculators and spreadsheets",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 2, Section 4.4 on rational arithmetic",
            "Burton, Elementary Number Theory, decimal representation chapter",
        ],
        workedExample:
            "For 1/7: q = 0, r = 1. The remainders 1, 3, 2, 6, 4, 5 produce digits 1, 4, 2, 8, 5, 7, and the next remainder is 1 again, so 1/7 = 0.(142857).",
    },
};

export default module;
