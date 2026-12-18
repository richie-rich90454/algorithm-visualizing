/**
 * superoptimizer.ts – Enumerative Superoptimizer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a target truth table over 3-bit inputs, the superoptimizer enumerates
 * every straight-line program over a tiny instruction set, shortest first,
 * simulates it on all eight inputs, and records the first program whose outputs
 * match the target exactly. It is a brute-force search over the space of
 * programs rather than a rewrite of an existing one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(op^L × 2^bits × L) up to program length L
 *   Space: O(L) for the current program plus the target table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current instruction sequence is PINK (highlight).
 *   - Inputs that already match are GREEN (sorted).
 *   - The first mismatching input is YELLOW (comparing).
 *   - An equivalent program flashes GREEN and becomes the best candidate.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Deterministic: the enumeration order is fixed.
 *   - The first match found is a shortest equivalent program.
 *   - Exhaustive up to the configured length, so a miss is a real bound.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const BITS = 3;
const MASK = (1 << BITS) - 1;

const OPERATIONS = ["xor x", "and x", "or x", "add x", "shl", "shr", "not"] as const;

/** Execute a straight-line program from input `x`. */
function simulate(program: readonly string[], x: number): number {
    let accumulator = x;
    for (const operation of program) {
        if (operation === "xor x") {
            accumulator ^= x;
        } else if (operation === "and x") {
            accumulator &= x;
        } else if (operation === "or x") {
            accumulator |= x;
        } else if (operation === "add x") {
            accumulator += x;
        } else if (operation === "shl") {
            accumulator <<= 1;
        } else if (operation === "shr") {
            accumulator >>= 1;
        } else {
            accumulator = ~accumulator;
        }
        accumulator &= MASK;
    }
    return accumulator;
}

/** Enumerate instruction sequences of an exact length, lexicographically. */
function* sequences(length: number): Generator<string[], void, unknown> {
    const indices = new Array<number>(length).fill(0);
    for (;;) {
        yield indices.map((index) => OPERATIONS[index] as string);
        let position = length - 1;
        while (position >= 0) {
            indices[position] = (indices[position] as number) + 1;
            if ((indices[position] as number) < OPERATIONS.length) {
                break;
            }
            indices[position] = 0;
            position -= 1;
        }
        if (position < 0) {
            return;
        }
    }
}

/** Target function: x XOR (x shifted left by one), masked to 3 bits. */
function targetOf(x: number): number {
    return (x ^ (x << 1)) & MASK;
}

/**
 * The Enumerative Superoptimizer generator.
 *
 * @param input `{ maxLength: number }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxLength?: number } | null) ?? {};
    const maxLength =
        typeof task.maxLength === "number" && task.maxLength >= 1 && task.maxLength <= 4
            ? Math.floor(task.maxLength)
            : 3;

    const target = Array.from({ length: 1 << BITS }, (_, x) => targetOf(x));
    let step = 0;
    let candidates = 0;
    let best: string[] | null = null;

    const programEntity = (program: string[], state: EntityState): VisualEntity[] =>
        program.map((operation, index) => ({
            id: `op-${index}`,
            type: "cell" as const,
            label: operation,
            value: operation,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        }));

    const resultEntities = (program: string[]): VisualEntity[] => {
        const results = Array.from({ length: 1 << BITS }, (_, x) => simulate(program, x));
        const firstMismatch = results.findIndex((value, x) => value !== target[x]);
        return results.map((value, x) => ({
            id: `input-${x}`,
            type: "cell" as const,
            label: `x${x}: ${value}/${target[x]}`,
            value,
            state: value === target[x] ? "sorted" : x === firstMismatch ? "comparing" : "error",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { input: x, got: value, expected: target[x] as number },
        }));
    };

    const frame = (
        program: string[],
        results: VisualEntity[],
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...programEntity(program, "highlight"), ...results],
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            candidates,
            length: program.length,
            program: program.join("; "),
            best: best ? best.join("; ") : "none",
            ...extra,
        },
    });

    yield frame([], [], `Start: search for a program computing ${target.join(",")}.`, 0);

    for (let length = 1; length <= maxLength; length += 1) {
        yield frame([], [], `Try every program of length ${length}.`, 1, { length });
        yield frame(
            [],
            [],
            `Enumerate the ${OPERATIONS.length ** length} sequences of length ${length}.`,
            2,
            { length },
        );

        for (const program of sequences(length)) {
            candidates += 1;
            const results = Array.from({ length: 1 << BITS }, (_, x) => simulate(program, x));
            const matches = results.every((value, x) => value === target[x]);

            yield frame(
                program,
                resultEntities(program),
                `Simulate [${program.join("; ")}] on all ${1 << BITS} inputs.`,
                3,
            );

            if (matches) {
                if (!best) {
                    best = [...program];
                }
                yield frame(
                    program,
                    resultEntities(program),
                    `Every input matches: [${program.join("; ")}] is equivalent.`,
                    5,
                    { match: true, matched: program.join("; ") },
                );
            } else {
                const firstMismatch = results.findIndex((value, x) => value !== target[x]);
                yield frame(
                    program,
                    resultEntities(program),
                    `Mismatch at x=${firstMismatch}: got ${results[firstMismatch]}, expected ${target[firstMismatch]}.`,
                    4,
                    { match: false, firstMismatch },
                );
            }
        }
    }

    yield frame(
        best ?? [],
        [],
        best
            ? `Done: the shortest equivalent program is [${best.join("; ")}] after ${candidates} candidates.`
            : `Done: no equivalent program exists up to length ${maxLength} (${candidates} candidates).`,
        6,
        { found: best !== null, best: best ? best.join("; ") : "none" },
    );
}

/** The Enumerative Superoptimizer module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of improving a compiler's output, search all tiny programs and keep the first one that behaves exactly like the target. Shortest-first enumeration means the first hit is optimal for the given instruction set and bound.",
        invariants: [
            "Every recorded program matches the target on all inputs.",
            "Programs are visited in nondecreasing length.",
            "The best program never gets longer.",
        ],
        correctness:
            "The simulation is exact for the instruction semantics, so a program is recorded only when all 2^3 outputs agree with the target. Because lengths are enumerated in order, no shorter program can exist once the first match is found; the search still continues to the bound to show the complete space.",
        complexityRationale:
            "There are op^L sequences of length L. Each is simulated on 2^bits inputs with L instructions, so the total work is the sum over lengths, dominated by op^maxLength × 2^bits × maxLength. Only the current program and the target table are stored.",
        uses: [
            "Finding optimal peephole sequences for tiny kernels",
            "Teaching the difference between rewriting and search-based optimization",
            "Bounding what a small instruction set can compute",
        ],
        references: [
            "Massalin, Superoptimizer: a look at the smallest program, ASPLOS, 1987",
            "Bansal and Aiken, Automatic generation of peephole superoptimizers, ASPLOS, 2006",
            "Schkufza, Sharma, and Aiken, Stochastic superoptimization, ASPLOS, 2013",
        ],
        workedExample:
            "The default target is x XOR (x << 1). Doubling the accumulator (add x, or shl) and then xoring the original input reproduces it for every 3-bit x, so the enumeration finds [add x; xor x] at length 2 before it reaches [shl; xor x].",
    },
    id: "superoptimizer",
    name: "Enumerative Superoptimizer",
    category: "searching",
    complexity: { time: "O(op^L × 2^bits × L)", space: "O(L)" },
    defaultInput: { maxLength: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: the target is a truth table; no program is known",
        "for length = 1 to maxLength:",
        "for each instruction sequence of that length:",
        "simulate the program on every input",
        "compare the outputs with the target; note the first mismatch",
        "if every input matches: record the program if it is the shortest so far",
        "done: report the shortest equivalent program, or none within the bound",
    ],
};

export default module;
