/**
 * achilles-numbers.ts – Achilles Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An Achilles number is powerful but not a perfect power. Powerful means every
 * prime in its factorization appears at least twice; not a perfect power means
 * the exponents do not all share a common factor. The first is 72 = 2^3 * 3^2:
 * both exponents are at least 2, but gcd(3, 2) = 1, so 72 cannot be written as
 * a single power. They are named after Achilles: strong in every factor, yet
 * not a perfect power.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n sqrt n) – each number is factored by trial division
 *   Space: O(n) for the result list and the display grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The number being factored is YELLOW (comparing).
 *   - The powerful test is PINK (highlight).
 *   - The perfect-power test is BLUE (active).
 *   - Confirmed Achilles numbers are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every Achilles number has at least two distinct prime factors.
 *   - Every Achilles number is powerful, so its radical divides it and its
 *     square root is an integer.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Factor n by trial division.
 *
 * @param n The number to factor, at least 2.
 * @returns Pairs of prime and exponent.
 */
function factorize(n: number): Array<[number, number]> {
    const factors: Array<[number, number]> = [];
    let rest = n;
    for (let prime = 2; prime * prime <= rest; prime += 1) {
        let exponent = 0;
        while (rest % prime === 0) {
            rest = Math.floor(rest / prime);
            exponent += 1;
        }
        if (exponent > 0) {
            factors.push([prime, exponent]);
        }
    }
    if (rest > 1) {
        factors.push([rest, 1]);
    }
    return factors;
}

/** Greatest common divisor of two non-negative integers. */
function gcd(a: number, b: number): number {
    let x = a;
    let y = b;
    while (y !== 0) {
        const next = x % y;
        x = y;
        y = next;
    }
    return x;
}

/**
 * Build the number grid.
 *
 * @param limit Largest number to display.
 * @param found Numbers already confirmed.
 * @param checked Numbers already tested.
 * @param states Optional per-number state overrides.
 * @returns Cell entities in a ten-column grid.
 */
function makeCells(
    limit: number,
    found: Set<number>,
    checked: Set<number>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 10;
    for (let value = 2; value <= limit; value += 1) {
        const row = Math.floor((value - 2) / cols);
        const col = (value - 2) % cols;
        const fallback: EntityState = found.has(value)
            ? "sorted"
            : checked.has(value)
              ? "visited"
              : "unvisited";
        cells.push({
            id: `cell-${value}`,
            type: "cell",
            label: String(value),
            value,
            state: states.get(value) ?? fallback,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col },
        });
    }
    return cells;
}

/**
 * The Achilles number scanner.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit = typeof task.n === "number" && task.n >= 2 ? Math.floor(task.n) : 100;

    const found = new Set<number>();
    const checked = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Scanning 2..${limit} for Achilles numbers.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { count: 0, limit },
    };
    step += 1;

    for (let value = 2; value <= limit; value += 1) {
        const factors = factorize(value);
        const shown = factors.map(([prime, exponent]) => `${prime}^${exponent}`).join(" * ");

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "comparing"]])),
            edges: [],
            description: `${value} = ${shown} (prime factorization).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { count: found.size, value, factors: shown },
        };
        step += 1;

        const powerful = factors.every(([, exponent]) => exponent >= 2);

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "highlight"]])),
            edges: [],
            description: powerful
                ? `Every exponent is at least 2, so ${value} is powerful.`
                : `Some exponent is 1, so ${value} is not powerful.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { count: found.size, value, powerful },
        };
        step += 1;

        const common = factors.reduce((acc, [, exponent]) => gcd(acc, exponent), 0);
        const perfectPower = common > 1;

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "active"]])),
            edges: [],
            description: perfectPower
                ? `The exponents share the factor ${common}, so ${value} is a perfect power.`
                : `The exponents share no factor, so ${value} is not a perfect power.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { count: found.size, value, common, perfectPower },
        };
        step += 1;

        if (powerful && !perfectPower) {
            found.add(value);
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked),
                edges: [],
                description: `${value} is powerful but not a perfect power: it is Achilles.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { count: found.size, value },
            };
            step += 1;
        } else {
            checked.add(value);
        }
    }

    const numbers = [...found].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Found ${numbers.length} Achilles numbers up to ${limit}: ${numbers.join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { count: numbers.length, limit, numbers },
    };
}

/** The Achilles number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "A powerful number has no prime factor appearing only once, so it looks 'strong' in every direction. Being a perfect power is a different kind of strength: all exponents line up. Achilles numbers are powerful without that alignment.",
        invariants: [
            "Every number before the current one has been classified.",
            "A number is a perfect power exactly when the gcd of its exponents exceeds 1.",
            "Every recorded number has at least two distinct prime factors.",
        ],
        correctness: "Unique factorization makes the exponent list well defined. If every exponent is at least 2, each prime divides the number at least twice, which is the definition of powerful. For n > 1, n is a perfect power exactly when its exponents have a common divisor greater than 1, since n = (product p^(e/g))^g. Testing both conditions therefore identifies exactly the Achilles numbers.",
        complexityRationale: "Trial division to sqrt(n) factors each number, so the scan is O(n sqrt n). The gcd over the exponent list touches at most log n entries. The grid and result list are O(n).",
        uses: [
            "Recreational number theory and OEIS sequence work",
            "Teaching unique factorization and perfect powers",
            "Constructing examples that separate two number-theoretic properties",
        ],
        references: [
            "OEIS A052486: Achilles numbers",
            "Hardy and Wright, An Introduction to the Theory of Numbers, 6th edition",
        ],
        workedExample: "72 = 2^3 * 3^2. Both exponents are at least 2, so 72 is powerful, but gcd(3, 2) = 1, so it is not a perfect power; 72 is Achilles. 36 = 2^2 * 3^2 is powerful and equals 6^2, so it is not.",
    },
    id: "achilles-numbers",
    name: "Achilles Numbers",
    category: "math",
    complexity: { time: "O(n sqrt n)", space: "O(n)" },
    // The first Achilles number, 72, is inside this range.
    defaultInput: { n: 100 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the limit and an empty list",
        "take the next number n and factor it into primes",
        "n is powerful when every prime exponent is at least 2",
        "n is a perfect power when its exponents share a common factor greater than 1",
        "if n is powerful but not a perfect power, record it as Achilles",
        "done: return the list",
    ],
};

export default module;
