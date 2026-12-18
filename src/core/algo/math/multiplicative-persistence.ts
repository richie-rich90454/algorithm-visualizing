/**
 * multiplicative-persistence.ts – Multiplicative Persistence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Multiply the decimal digits of a number, then repeat with the product until
 * a single digit remains. The number of multiplications is the multiplicative
 * persistence of the number, and the final digit is its multiplicative digital
 * root. For example, 39 → 27 → 14 → 4 takes three steps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k log n) – k steps, each over the digits of the current value
 *   Space: O(log n) for the digit list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The digits of the current value are bars.
 *   - The digits being multiplied are YELLOW (comparing).
 *   - The product is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A zero digit collapses the value to 0 in one step.
 *   - The persistence is small even for huge numbers; 11 is the largest known.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build bar entities for a list of digit values.
 *
 * @param values The values to display.
 * @param states Optional index → state overrides.
 * @returns Bar entities.
 */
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

/**
 * The multiplicative persistence generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    let value =
        typeof task.n === "number" && Number.isFinite(task.n) && task.n >= 0
            ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(task.n))
            : 277777788888899;

    let persistence = 0;
    let step = 0;
    const digitsOf = (x: number): number[] => [...String(x)].map(Number);

    yield {
        stepNumber: step,
        entities: makeBars(digitsOf(value)),
        edges: [],
        description: `Multiplicative persistence of ${value}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { persistence, value },
    };
    step += 1;

    while (true) {
        const digits = digitsOf(value);
        const comparing = new Map<number, EntityState>(
            digits.map((_, index) => [index, "comparing"]),
        );

        yield {
            stepNumber: step,
            entities: makeBars(digits, comparing),
            edges: [],
            description: `Digits of ${value}: ${digits.join(", ")}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { persistence, value, digits },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(digits, comparing),
            edges: [],
            description:
                digits.length === 1
                    ? `${value} is a single digit – stopping.`
                    : `${value} has ${digits.length} digits – multiply them.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { persistence, value },
        };
        step += 1;

        if (digits.length === 1) {
            break;
        }

        const product = digits.reduce((result, digit) => result * digit, 1);
        const productStates = new Map<number, EntityState>(
            digits.map((_, index) => [index, "comparing"]),
        );

        yield {
            stepNumber: step,
            entities: makeBars([...digits, product], productStates),
            edges: [],
            description: `${digits.join(" × ")} = ${product}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { persistence, product, digits },
        };
        step += 1;

        value = product;
        persistence += 1;

        yield {
            stepNumber: step,
            entities: makeBars(digitsOf(value)),
            edges: [],
            description: `Set n = ${value} after ${persistence} step(s).`,
            codeLineNumber: 4,
            layout: "array",
            meta: { persistence, value },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars([value]),
        edges: [],
        description: `Persistence ${persistence}; final digit ${value}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { persistence, finalDigit: value },
    };
}

/** The multiplicative persistence module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Replace a number by the product of its digits and repeat. The number shrinks quickly, and the count of replacements until a single digit remains is the persistence.",
        invariants: [
            "The current value is the product of the digits of the previous value.",
            "The counter equals the number of multiplications performed so far.",
        ],
        correctness:
            "Each iteration applies the digit-product function exactly once and increments the counter, so when the loop stops the counter is the number of applications needed to reach one digit – the definition of multiplicative persistence. The remaining value is the multiplicative digital root.",
        complexityRationale:
            "A value with d digits costs O(d) per iteration, and the value shrinks to at most 9^d, so the number of iterations is small; overall the work is O(k log n) for k iterations. Only the digit list is stored.",
        uses: [
            "Recreational number theory",
            "Digit-based identifiers and checksum experiments",
            "Teaching iteration and termination arguments",
        ],
        references: [
            "Sloane, OEIS A003001: Smallest number with multiplicative persistence n",
            "Guy, Unsolved Problems in Number Theory, digits section",
        ],
        workedExample:
            "For 39: 3 × 9 = 27, 2 × 7 = 14, 1 × 4 = 4. Three multiplications, so the persistence is 3 and the digital root is 4.",
    },
    id: "multiplicative-persistence",
    name: "Multiplicative Persistence",
    category: "math",
    complexity: { time: "O(k log n)", space: "O(log n)" },
    // A famous record-holder: persistence 11.
    defaultInput: { n: 277777788888899 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the number n and a step counter at zero",
        "write out the decimal digits of n",
        "if n has only one digit, stop",
        "multiply the digits together to get p",
        "set n to p, increment the counter, and repeat",
        "done: return the counter and the final digit",
    ],
};

export default module;
