/**
 * middle-square-method.ts – Middle-Square Pseudorandom Number Generator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The middle-square method keeps a seed of d decimal digits, squares it to at
 * most 2d digits, and takes the middle d digits as the next value. Repeating
 * the step produces a deterministic sequence. Short seeds and many seeds
 * quickly fall into a short cycle or collapse to zero, which is the method's
 * famous weakness.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) arithmetic operations
 *   Space: O(steps) for the generated values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current seed is YELLOW (comparing).
 *   - Its square is PINK (highlight).
 *   - The extracted middle digits are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every value has exactly d digits after zero padding.
 *   - The square is padded to 2d digits so the middle slice is well defined.
 *   - The sequence is deterministic: the same seed always gives the same run.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the digit grid for one moment.
 *
 * @param rows One string per displayed row.
 * @returns Cell entities in a row-major grid.
 */
function makeCells(rows: string[]): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const states: EntityState[] = ["comparing", "highlight", "sorted"];
    rows.forEach((row, r) => {
        row.split("").forEach((digit, c) => {
            cells.push({
                id: `digit-${r}-${c}`,
                type: "cell",
                label: digit,
                value: digit,
                state: states[Math.min(r, states.length - 1)] ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

/**
 * The middle-square generator.
 *
 * @param input `{ seed, digits, steps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { seed?: number; digits?: number; steps?: number } | null) ?? {};
    const digits =
        typeof task.digits === "number" && task.digits >= 2 && task.digits <= 6
            ? Math.trunc(task.digits)
            : 4;
    const modulus = 10 ** digits;
    const rawSeed =
        typeof task.seed === "number" && Number.isFinite(task.seed) ? Math.trunc(task.seed) : 1234;
    const steps =
        typeof task.steps === "number" && task.steps >= 1 && task.steps <= 40
            ? Math.trunc(task.steps)
            : 8;

    let seed = ((rawSeed % modulus) + modulus) % modulus;
    const sequence: number[] = [];
    const seen = new Map<number, number>();
    seen.set(seed, -1);
    let cycle = false;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells([String(seed).padStart(digits, "0")]),
        edges: [],
        description: `Starting from the ${digits}-digit seed ${String(seed).padStart(digits, "0")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { digits, seed, sequence: sequence.slice(), cycle },
    };
    step += 1;

    for (let s = 0; s < steps; s += 1) {
        const square = seed * seed;
        const squareText = String(square).padStart(2 * digits, "0");
        const offset = Math.floor(digits / 2);
        const nextText = squareText.slice(offset, offset + digits);
        const next = Number(nextText);

        yield {
            stepNumber: step,
            entities: makeCells([String(seed).padStart(digits, "0"), squareText]),
            edges: [],
            description: `${seed} squared is ${square}, padded to ${squareText}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { digits, seed, square, sequence: sequence.slice(), cycle },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells([String(seed).padStart(digits, "0"), squareText, nextText]),
            edges: [],
            description: `The middle ${digits} digits are ${nextText}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { digits, seed, square, next, sequence: sequence.slice(), cycle },
        };
        step += 1;

        sequence.push(next);

        yield {
            stepNumber: step,
            entities: makeCells([nextText]),
            edges: [],
            description: `Recorded ${nextText} as value ${sequence.length}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { digits, seed, next, sequence: sequence.slice(), cycle },
        };
        step += 1;

        if (seen.has(next)) {
            cycle = true;
            yield {
                stepNumber: step,
                entities: makeCells([nextText]),
                edges: [],
                description: `${nextText} already appeared; the sequence has entered a cycle.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { digits, seed, next, sequence: sequence.slice(), cycle },
            };
            step += 1;
            break;
        }
        seen.set(next, s);
        seed = next;

        yield {
            stepNumber: step,
            entities: makeCells([nextText]),
            edges: [],
            description: `Using ${nextText} as the next seed.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { digits, seed, next, sequence: sequence.slice(), cycle },
        };
        step += 1;
    }

    if (!cycle) {
        yield {
            stepNumber: step,
            entities: makeCells([String(seed).padStart(digits, "0")]),
            edges: [],
            description: `Stopped after the requested ${steps} steps with no repeat.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { digits, seed, sequence: sequence.slice(), cycle },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(sequence.map((value) => String(value).padStart(digits, "0"))),
        edges: [],
        description: `Done: ${sequence.length} values generated${cycle ? " before a cycle" : ""}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { digits, seed, sequence: sequence.slice(), cycle },
    };
}

/** The middle-square module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Squaring a number mixes its digits, and the middle digits depend on every part of the input. Taking that middle slice gives a new seed that looks unrelated to the old one. The catch is that the state space is small, so the sequence often repeats quickly.",
        invariants: [
            "Every stored value is an integer with exactly d digits after padding.",
            "The next value is floor(seed squared divided by 10^d) modulo 10^d.",
            "Once a value repeats, every later value repeats as well.",
        ],
        correctness:
            "For a d-digit seed, the square has at most 2d digits. Dividing by 10^d discards the low d digits and taking the remainder modulo 10^d discards the high digits, leaving exactly the middle block. Padding the square to 2d digits with leading zeros makes the slice well defined even when the square is short, so the extraction matches the definition in every step.",
        complexityRationale:
            "Each step performs one multiplication, one division, and one remainder on numbers of at most 2d digits, which is constant work for fixed d. Generating k values therefore takes O(k) time, and storing them takes O(k) space.",
        uses: [
            "Historical pseudorandom number generation (von Neumann, 1946)",
            "Teaching the limits of short-state generators",
            "Illustrating cycle detection in a deterministic sequence",
        ],
        references: [
            "von Neumann, Various Techniques Used in Connection with Random Digits, 1951",
            "Knuth, The Art of Computer Programming Volume 2, Section 3.2.1",
        ],
        workedExample:
            "With seed 1234, the square is 1522756, padded to 01522756, and the middle four digits are 5227. Squaring 5227 gives 27321529, whose middle digits are 3215, and the sequence continues from there.",
    },
    id: "middle-square-method",
    name: "Middle-Square Method",
    category: "math",
    complexity: { time: "O(steps)", space: "O(steps)" },
    // Four digits keep the middle slice easy to read.
    defaultInput: { seed: 1234, digits: 4, steps: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a d-digit seed",
        "square the seed, padding to 2d digits",
        "take the middle d digits as the next value",
        "record the next value",
        "repeat with the new value as the seed",
        "stop after the requested steps or when a value repeats",
        "done: return the generated sequence",
    ],
};

export default module;
