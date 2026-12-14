/**
 * cuban-primes.ts - Enumerate Cuban primes below a limit.
 *
 * A Cuban prime is a prime of the form x^2 + xy + y^2 with x > y >= 1, which
 * is exactly the value of (x^3 - y^3) / (x - y). The search walks y upward and
 * x from y+1 while the value still fits under the limit, testing each value
 * against a sieve.
 *
 *   Time:  O(L log log L) for the sieve plus O(L) candidate pairs
 *   Space: O(L) for the sieve
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Candidate {
    x: number;
    y: number;
    value: number;
}

function sieve(limit: number): boolean[] {
    const prime = new Array<boolean>(limit + 1).fill(true);
    if (limit >= 0) prime[0] = false;
    if (limit >= 1) prime[1] = false;
    for (let p = 2; p * p <= limit; p += 1) {
        if (!prime[p]) continue;
        for (let multiple = p * p; multiple <= limit; multiple += p) prime[multiple] = false;
    }
    return prime;
}

function candidates(limit: number): Candidate[] {
    const list: Candidate[] = [];
    for (let y = 1; (y + 1) * (y + 1) + (y + 1) * y + y * y <= limit; y += 1) {
        for (let x = y + 1; ; x += 1) {
            const value = x * x + x * y + y * y;
            if (value > limit) break;
            list.push({ x, y, value });
        }
    }
    return list;
}

function cell(row: number, col: number, label: string, state: EntityState, meta: Record<string, number | string | boolean> = {}): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col, ...meta },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const requested = typeof task.limit === "number" && Number.isFinite(task.limit) ? Math.trunc(task.limit) : 500;
    const limit = Math.max(10, Math.min(5000, requested));
    const prime = sieve(limit);
    const pairs = candidates(limit);
    const found = new Map<number, Candidate>();
    let current: Candidate | null = null;
    let step = 0;

    const frame = (description: string, line: number, extra: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (const pair of pairs) {
            const row = pair.y - 1;
            const col = pair.x - pair.y - 1;
            let state: EntityState = "unvisited";
            if (found.has(pair.value)) state = "sorted";
            if (current && pair.x === current.x && pair.y === current.y) state = "active";
            entities.push(cell(row, col, String(pair.value), state, { x: pair.x, y: pair.y }));
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { limit, count: found.size, primes: [...found.keys()].sort((a, b) => a - b), ...extra },
        };
    };

    yield frame(`Build a sieve up to ${limit} and list the pairs whose value fits.`, 0);
    step += 1;

    let rowStart = 0;
    for (const pair of pairs) {
        if (pair.y !== rowStart) {
            rowStart = pair.y;
            yield frame(`Start the row y = ${rowStart}.`, 1, { y: rowStart });
            step += 1;
        }
        current = pair;
        yield frame(`Test x = ${pair.x}, y = ${pair.y}.`, 2, { x: pair.x, y: pair.y });
        step += 1;
        yield frame(`${pair.x}^2 + ${pair.x}*${pair.y} + ${pair.y}^2 = ${pair.value}.`, 3, { x: pair.x, y: pair.y, value: pair.value });
        step += 1;
        if (prime[pair.value] && !found.has(pair.value)) {
            found.set(pair.value, pair);
            yield frame(`${pair.value} is prime, so record it as a Cuban prime.`, 4, { value: pair.value });
            step += 1;
        }
    }

    current = null;
    yield frame(`Done: ${found.size} Cuban prime(s) below ${limit}.`, 5);
}

const module: AlgorithmModule = {
    id: "cuban-primes",
    name: "Cuban Primes",
    category: "math",
    complexity: { time: "O(L log log L)", space: "O(L)" },
    defaultInput: { limit: 500 },
    visualType: "grid",
    run,
    pseudocode: [
        "build a sieve up to the limit",
        "for y = 1 while x = y + 1 still fits",
        "for x = y + 1 while x^2 + xy + y^2 <= limit",
        "value = x^2 + xy + y^2",
        "if the sieve says value is prime, record it",
        "done: report the recorded Cuban primes",
    ],
    education: {
        intuition:
            "The difference of two cubes factors as (x^3 - y^3)/(x - y) = x^2 + xy + y^2, so each pair x > y >= 1 names a whole number. When that number is prime it is called a Cuban prime, a name that comes from the original puzzle about differences of consecutive cubes rather than from the country. Walking the pairs in a grid and checking a sieve finds them all.",
        invariants: [
            "Every candidate is x^2 + xy + y^2 for the current x > y >= 1.",
            "A value is recorded at most once, even if several pairs produce it.",
            "The sieve marks precisely the primes up to the limit.",
        ],
        correctness:
            "The loops enumerate every pair whose value is at most the limit, because y stops as soon as the smallest x fails and x stops at the first value over the limit. The sieve is correct by the standard Eratosthenes argument: a composite up to L has a factor at most its square root, so it is crossed out. Recording exactly the prime values therefore yields exactly the Cuban primes below the limit.",
        complexityRationale:
            "The sieve touches each multiple of each prime, which sums to O(L log log L). Each pair is visited once and does constant work, and the number of pairs is bounded by the number of grid cells below the limit, itself O(L). The sieve is the dominant memory term.",
        uses: [
            "Exploring prime values of quadratic forms",
            "Teaching the factorization of a difference of cubes",
            "Benchmarking sieves on structured candidate sets",
        ],
        references: [
            "OEIS Foundation, sequence A002407, Cuban primes",
            "Caldwell, C. The Prime Glossary, entry on Cuban primes",
            "Hardy, G. H. and Wright, E. M. An Introduction to the Theory of Numbers, Oxford, 2008",
        ],
        workedExample:
            "With x = 2 and y = 1 the value is 4 + 2 + 1 = 7, which is prime, so 7 is the first Cuban prime. Next x = 3, y = 1 gives 13, and x = 3, y = 2 gives 19. The pair x = 4, y = 1 gives 21, which is composite and is skipped.",
    },
};

export default module;
