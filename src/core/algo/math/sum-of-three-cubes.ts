/**
 * sum-of-three-cubes.ts - Search for x^3 + y^3 + z^3 = n.
 *
 * A cube is congruent to -1, 0, or 1 modulo 9, so a sum of three cubes can
 * never be 4 or 5 modulo 9. When n survives that filter, bounded enumeration
 * of x and y fixes the remainder n - x^3 - y^3, and a rounded cube root tests
 * whether it is itself a perfect cube.
 *
 *   Time:  O(limit^2) candidates
 *   Space: O(1)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: number | string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function readInput(input: unknown): { n: number; limit: number } {
    const task = (input as { n?: unknown; limit?: unknown } | null) ?? {};
    const n = typeof task.n === "number" ? Math.trunc(task.n) : 6;
    const limit = typeof task.limit === "number" ? Math.trunc(task.limit) : 3;
    return { n, limit: Math.min(12, Math.max(0, limit)) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { n, limit } = readInput(input);
    let step = 0;
    let x = 0;
    let y = 0;
    let z = 0;
    let rest = 0;
    let found = false;
    let solution: number[] = [];

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const cube = z * z * z;
        const entities: VisualEntity[] = [
            cell(0, 0, `x=${x}`, "comparing", x),
            cell(0, 1, `y=${y}`, "comparing", y),
            cell(0, 2, `z=${z}`, cube === rest ? "sorted" : "idle", z),
            cell(1, 0, `rest=${rest}`, "highlight", rest),
            cell(1, 1, `z³=${cube}`, cube === rest ? "sorted" : "idle", cube),
        ];
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { n, limit, x, y, z, rest, found, solution: solution.join(","), ...meta },
        };
    };

    const obstructed = ((n % 9) + 9) % 9 === 4 || ((n % 9) + 9) % 9 === 5;
    yield frame(obstructed ? `${n} is 4 or 5 mod 9, so no three cubes can sum to it.` : `${n} is not 4 or 5 mod 9, so search.`, 0, {
        obstructed,
    });
    step += 1;

    if (!obstructed) {
        outer: for (x = -limit; x <= limit && !found; x += 1) {
            yield frame(`Fix x = ${x}.`, 1);
            step += 1;
            for (y = -limit; y <= limit; y += 1) {
                rest = n - x * x * x - y * y * y;
                const rounded = Math.round(Math.cbrt(rest));
                z = rounded;
                yield frame(`With y = ${y}, the remainder is ${rest}.`, 2);
                step += 1;

                yield frame(`The nearest cube root is ${z}.`, 3);
                step += 1;

                if (z * z * z === rest) {
                    found = true;
                    solution = [x, y, z];
                    yield frame(`${z}³ = ${rest}, so (${x}, ${y}, ${z}) is a solution.`, 4);
                    step += 1;
                    break outer;
                }
                yield frame(`${z}³ = ${z * z * z} ≠ ${rest}, so keep searching.`, 4);
                step += 1;
            }
        }
    }

    yield frame(
        found ? `Done: ${solution.join("³ + ")}³ = ${n}.` : `Done: no solution for ${n} within limit ${limit}.`,
        5,
        { solution: solution.join(",") },
    );
}

const module: AlgorithmModule = {
    id: "sum-of-three-cubes",
    name: "Sum of Three Cubes",
    category: "math",
    complexity: { time: "O(limit²)", space: "O(1)" },
    defaultInput: { n: 6, limit: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "if n mod 9 is 4 or 5: stop, no solution",
        "for x ← −limit to limit:",
        "for y ← −limit to limit: rest ← n − x³ − y³",
        "z ← nearest integer to the cube root of rest",
        "if z³ = rest: report (x, y, z) and stop",
        "done: report the first solution or exhaust the search",
    ],
    education: {
        intuition:
            "We want three integers whose cubes add up to n. Cubes are sparse, so instead of trying all triples we try pairs: once x and y are fixed, z is forced to be the cube root of the remainder. Modular arithmetic prunes whole values of n in advance, because a cube is only -1, 0, or 1 modulo 9.",
        invariants: [
            "Every tested pair keeps rest = n - x^3 - y^3.",
            "A reported triple satisfies x^3 + y^3 + z^3 = n exactly.",
            "No solution can exist when n is 4 or 5 modulo 9.",
        ],
        correctness:
            "For a solution, z must satisfy z^3 = n - x^3 - y^3. The search tries every (x, y) in the box, so any solution inside the box is found, and the rounded cube root identifies it because integer cubes are distinct. The modular filter is sound since the cubes modulo 9 are exactly {-1, 0, 1}.",
        complexityRationale:
            "There are (2·limit + 1)^2 pairs, each with constant work, so the time is quadratic in the limit. Only a few scalars are stored.",
        uses: [
            "Recreational number theory and the open n = 33 and n = 42 questions solved in 2019",
            "Teaching modular pruning in search",
            "Benchmarks for integer root routines",
        ],
        references: [
            "Hardy and Wright, An Introduction to the Theory of Numbers, sums of powers",
            "Booker and Sutherland, On a question of Mordell, Proceedings of the National Academy of Sciences, 2021",
        ],
        workedExample:
            "For n = 6 and limit = 3, the pair (-1, -1) leaves rest = 8, whose cube root is 2, so 6 = (-1)^3 + (-1)^3 + 2^3.",
    },
};

export default module;
