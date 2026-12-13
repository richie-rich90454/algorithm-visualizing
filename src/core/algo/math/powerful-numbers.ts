/**
 * powerful-numbers.ts – Powerful Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A positive integer is powerful when every prime that divides it does so at
 * least twice, so n = 1 or n = p1^e1 * ... with every exponent ei >= 2. Such a
 * number always factors as a^2 * b^3, so enumerating a up to sqrt(N) and b up
 * to the cube root of N produces every powerful number up to N. A set removes
 * the duplicate representations that different (a, b) pairs create.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sqrt(N) * cbrt(N)) – one product per (a, b) pair
 *   Space: O(K) for the set, K = number of powerful numbers up to N
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows index a, columns index b; each cell holds a^2 * b^3.
 *   - The cell being computed is YELLOW (comparing).
 *   - A value inserted for the first time is PINK (highlight).
 *   - A value already present is BLUE (active).
 *   - Values above the bound are RED (error) and skipped.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every powerful number has at least one representation a^2 * b^3.
 *   - 1 is powerful because it has no prime divisors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the a-by-b grid of products.
 *
 * @param aMax Number of rows.
 * @param bMax Number of columns.
 * @param values "row,col" → product.
 * @param states "row,col" → state.
 * @returns Cell entities.
 */
function makeCells(
    aMax: number,
    bMax: number,
    values: Map<string, number>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < aMax; row += 1) {
        for (let col = 0; col < bMax; col += 1) {
            const key = `${row},${col}`;
            const value = values.get(key);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === undefined ? "." : String(value),
                value: value ?? 0,
                state: states.get(key) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The powerful-number generator.
 *
 * @param input `{ limit }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const requested = typeof task.limit === "number" ? Math.floor(task.limit) : 150;
    const limit = requested >= 10 && requested <= 2000 ? requested : 150;
    const aMax = Math.floor(Math.sqrt(limit));
    const bMax = Math.floor(Math.cbrt(limit));

    const values = new Map<string, number>();
    for (let a = 1; a <= aMax; a += 1) {
        for (let b = 1; b <= bMax; b += 1) {
            values.set(`${a - 1},${b - 1}`, a * a * b * b * b);
        }
    }

    const powerful = new Set<number>();
    let step = 0;

    const sorted = (): number[] => [...powerful].sort((x, y) => x - y);

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(aMax, bMax, values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            limit,
            aMax,
            bMax,
            count: powerful.size,
            found: sorted().join(", "),
            ...extra,
        },
    });

    yield frame(new Map(), `Collect the powerful numbers up to ${limit} using n = a^2 * b^3.`, 0);
    step += 1;

    for (let a = 1; a <= aMax; a += 1) {
        yield frame(new Map(), `Outer loop: a = ${a}.`, 1, { a });
        step += 1;

        for (let b = 1; b <= bMax; b += 1) {
            const key = `${a - 1},${b - 1}`;
            yield frame(new Map([[key, "comparing"]]), `Inner loop: b = ${b}.`, 2, { a, b });
            step += 1;

            const value = a * a * b * b * b;
            yield frame(new Map([[key, "comparing"]]), `Compute ${a}^2 * ${b}^3 = ${value}.`, 3, { a, b, value });
            step += 1;

            if (value <= limit) {
                const duplicate = powerful.has(value);
                powerful.add(value);
                yield frame(
                    new Map([[key, duplicate ? "active" : "highlight"]]),
                    duplicate
                        ? `${value} <= ${limit} but it is already in the set.`
                        : `${value} <= ${limit}, so insert it into the set.`,
                    4,
                    { a, b, value, inserted: !duplicate },
                );
            } else {
                yield frame(new Map([[key, "error"]]), `${value} exceeds ${limit}, so skip it.`, 4, {
                    a,
                    b,
                    value,
                    inserted: false,
                });
            }
            step += 1;
        }
    }

    const ordered = sorted();
    yield frame(
        new Map(),
        `Sort the set: ${ordered.join(", ")}.`,
        5,
        { sorted: ordered.join(", ") },
    );
    step += 1;

    const finalStates = new Map<string, EntityState>();
    for (const [key, value] of values) {
        if (value <= limit) {
            finalStates.set(key, "sorted");
        }
    }
    yield frame(
        finalStates,
        `Done: ${ordered.length} powerful numbers up to ${limit}.`,
        6,
        { powerful: ordered.join(", ") },
    );
}

/** The Powerful Numbers module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A prime that divides a powerful number must divide it twice. That extra square factor lets every powerful number be written as a square times a cube, so a double loop over the square and cube parts enumerates them all.",
        invariants: [
            "Every value in the set has the form a^2 * b^3 for some pair already processed.",
            "Whenever p divides a value in the set, p^2 also divides it.",
            "The set contains no duplicates because it is keyed by value.",
        ],
        correctness:
            "If n is powerful, write its prime factorization with exponents ei >= 2. If every ei is even, n is a square with b = 1; otherwise split each exponent as 2*floor(ei/2) plus an odd remainder, collecting the odd remainders into a cube part b^3 and the rest into a^2. This gives n = a^2 b^3. Conversely, any a^2 b^3 has every prime exponent at least 2, so it is powerful. The loops cover every a <= sqrt(N) and b <= cbrt(N), so the set is exactly the powerful numbers up to N.",
        complexityRationale:
            "There are floor(sqrt(N)) * floor(cbrt(N)) pairs, each doing constant arithmetic and one set operation, so time is O(sqrt(N) * cbrt(N)). The set holds at most N values, so space is O(K) with K the number of powerful numbers up to N.",
        uses: [
            "Enumerating integers with square divisibility structure",
            "Teaching the a^2 b^3 characterization of powerful numbers",
            "Generating test cases for divisor and factorization code",
        ],
        references: [
            "Golomb, Powerful Numbers, American Mathematical Monthly, 1970",
            "OEIS A001694, powerful numbers",
        ],
        workedExample:
            "For N = 150 the pairs give 1, 4, 8, 9, 16, 25, 27, 32, 36, 49, 64, 72, 81, 100, 108, 121, 125, 128, 144. Check 72 = 2^3 * 3^2, so every prime exponent is at least 2.",
    },
    id: "powerful-numbers",
    name: "Powerful Numbers",
    category: "math",
    complexity: { time: "O(sqrt(N) * cbrt(N))", space: "O(K)" },
    defaultInput: { limit: 150 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the bound N and an empty set of powerful numbers",
        "for each a from 1 to floor(sqrt(N))",
        "for each b from 1 to floor(cuberoot(N))",
        "compute v = a^2 * b^3",
        "if v is at most N, insert it into the set, otherwise skip it",
        "sort the set",
        "done: the set holds every powerful number up to N",
    ],
};

export default module;
