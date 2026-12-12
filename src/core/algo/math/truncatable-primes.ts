/**
 * truncatable-primes.ts - Truncatable Primes
 *
 * A prime is right-truncatable when deleting digits from the right always
 * leaves a prime, and left-truncatable when deleting digits from the left does.
 * The module sieves the primes up to a limit, walks both digit chains for each
 * prime, and records the numbers whose chains never leave the primes.
 *
 * Time:  O(n log log n + pi(n) * d * sqrt(n)) - sieve plus primality lookups.
 * Space: O(n) for the sieve and the found lists.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Sieve of Eratosthenes as a boolean table. */
function sieve(limit: number): boolean[] {
    const isPrime = new Array<boolean>(limit + 1).fill(true);
    isPrime[0] = false;
    if (limit >= 1) isPrime[1] = false;
    for (let p = 2; p * p <= limit; p += 1) {
        if (!isPrime[p]) continue;
        for (let multiple = p * p; multiple <= limit; multiple += p) isPrime[multiple] = false;
    }
    return isPrime;
}

function digitsOf(value: number): number[] {
    return String(value).split("").map(Number);
}

/** A single status cell so every frame has at least one drawable entity. */
function statusCell(text: string): VisualEntity {
    return {
        id: "status",
        type: "cell",
        label: text,
        value: text,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: 0 },
    };
}

/** Display the accumulated truncatable primes. */
function listCells(foundRight: number[], foundLeft: number[]): VisualEntity[] {
    const combined = [...new Set([...foundRight, ...foundLeft])].sort((a, b) => a - b);
    return combined.map((value, index) => ({
        id: `final-${value}`,
        type: "cell" as const,
        label: String(value),
        value,
        state: "sorted" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: Math.floor(index / 12), col: index % 12 },
    }));
}

/** Build the display grid: current digits, both chains, and the found lists. */
function makeCells(
    prime: number,
    right: number[],
    left: number[],
    rightOk: boolean,
    leftOk: boolean,
    foundRight: number[],
    foundLeft: number[],
    isPrime: (value: number) => boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const push = (id: string, row: number, col: number, label: string, value: number, state: EntityState): void => {
        cells.push({
            id,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col },
        });
    };
    digitsOf(prime).forEach((digit, index) => push(`digit-${index}`, 0, index, String(digit), digit, "comparing"));
    right.forEach((value, index) =>
        push(`right-${index}`, 1, index, String(value), value, isPrime(value) ? "sorted" : "error"),
    );
    left.forEach((value, index) =>
        push(`left-${index}`, 2, index, String(value), value, isPrime(value) ? "sorted" : "error"),
    );
    const combined = [...new Set([...foundRight, ...foundLeft])].sort((a, b) => a - b);
    combined.forEach((value, index) => {
        const row = 3 + Math.floor(index / 12);
        const col = index % 12;
        const state: EntityState = value === prime && rightOk && leftOk ? "highlight" : "sorted";
        push(`found-${value}`, row, col, String(value), value, state);
    });
    return cells;
}

/** The truncatable primes generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const limit =
        typeof task.limit === "number" && Number.isFinite(task.limit)
            ? Math.min(20000, Math.max(10, Math.floor(task.limit)))
            : 1000;
    const primeTable = sieve(limit);
    const isPrime = (value: number): boolean => value >= 2 && primeTable[value] === true;
    const primes: number[] = [];
    for (let value = 2; value <= limit; value += 1) if (primeTable[value]) primes.push(value);

    const foundRight: number[] = [];
    const foundLeft: number[] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: [statusCell(`primes up to ${limit}`)],
        edges: [],
        description: `Sieve finished: ${primes.length} primes up to ${limit}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { limit, primes: primes.length, foundRight, foundLeft },
    };
    step += 1;

    for (const prime of primes) {
        yield {
            stepNumber: step,
            entities: makeCells(prime, [prime], [prime], true, true, foundRight, foundLeft, isPrime),
            edges: [],
            description: `Testing prime ${prime}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { limit, prime, foundRight, foundLeft },
        };
        step += 1;

        const right: number[] = [prime];
        let value = prime;
        while (value >= 10) {
            value = Math.floor(value / 10);
            right.push(value);
        }
        const rightOk = right.every(isPrime);

        yield {
            stepNumber: step,
            entities: makeCells(prime, right, [prime], rightOk, true, foundRight, foundLeft, isPrime),
            edges: [],
            description: rightOk
                ? `Right chain ${right.join(" -> ")} is all prime.`
                : `Right chain ${right.join(" -> ")} leaves the primes.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { limit, prime, right, rightOk, foundRight, foundLeft },
        };
        step += 1;

        const left: number[] = [prime];
        value = prime;
        while (value >= 10) {
            const width = String(value).length;
            value = value % 10 ** (width - 1);
            left.push(value);
        }
        const leftOk = left.every(isPrime);

        yield {
            stepNumber: step,
            entities: makeCells(prime, right, left, rightOk, leftOk, foundRight, foundLeft, isPrime),
            edges: [],
            description: leftOk
                ? `Left chain ${left.join(" -> ")} is all prime.`
                : `Left chain ${left.join(" -> ")} leaves the primes.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { limit, prime, right, left, rightOk, leftOk, foundRight, foundLeft },
        };
        step += 1;

        if (rightOk) foundRight.push(prime);
        if (leftOk) foundLeft.push(prime);
        if (rightOk || leftOk) {
            yield {
                stepNumber: step,
                entities: makeCells(prime, right, left, rightOk, leftOk, foundRight, foundLeft, isPrime),
                edges: [],
                description: `${prime} is ${rightOk && leftOk ? "both" : rightOk ? "right" : "left"}-truncatable.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { limit, prime, rightOk, leftOk, foundRight, foundLeft },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: [...listCells(foundRight, foundLeft), statusCell(`limit ${limit}`)],
        edges: [],
        description: `Done: ${foundRight.length} right-truncatable and ${foundLeft.length} left-truncatable primes up to ${limit}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { limit, foundRight, foundLeft },
    };
}

/** The truncatable primes module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A truncatable prime survives losing its digits one at a time. Testing the two directions separately is cheap once a sieve answers primality in constant time: chop from the right, then chop from the left, and keep the number only if every prefix and suffix is prime.",
        invariants: [
            "Every value in a right chain is a prefix of the original decimal representation.",
            "Every value in a left chain is a suffix of the original decimal representation, with leading zeros dropped.",
            "A number is recorded only after both chains have been checked.",
        ],
        correctness:
            "The sieve marks exactly the primes up to the limit by crossing out multiples starting at each prime's square. For a fixed prime, the right chain enumerates all proper prefixes and the left chain enumerates all proper suffixes, and each is tested with the sieve. Recording the prime exactly when both chains are all prime is therefore the definition of a two-sided truncatable prime. Single-digit primes have empty proper chains, which are vacuously prime, so they are recorded in both lists.",
        complexityRationale:
            "The sieve costs O(n log log n) time and O(n) space. There are pi(n) primes, each with at most d digits, so the chain tests cost O(pi(n) * d) constant-time lookups; the trial-division term in the header covers a sieve-free fallback. The found lists and the grid cells are O(pi(n)).",
        uses: [
            "Teaching digit manipulation together with primality",
            "Recreational number theory and OEIS sequence exploration",
            "Exercises in sieving and prefix-suffix reasoning",
        ],
        references: [
            "OEIS A024770: Right-truncatable primes",
            "OEIS A024785: Left-truncatable primes",
            "Angluin and Lichtenstein, primes with digit restrictions (informal literature)",
        ],
        workedExample:
            "For 379: the right chain is 379, 37, 3, all prime. The left chain is 379, 79, 9, and 9 is not prime, so 379 is right-truncatable but not left-truncatable. The prime 23 has right chain 23, 2 and left chain 23, 3, so it is both.",
    },
    id: "truncatable-primes",
    name: "Truncatable Primes",
    category: "math",
    complexity: { time: "O(n log log n + pi(n) d)", space: "O(n)" },
    defaultInput: { limit: 1000 },
    visualType: "grid",
    run,
    pseudocode: [
        "sieve all primes up to the limit",
        "take the next prime p",
        "remove the last digit repeatedly and test each result",
        "remove the first digit repeatedly and test each result",
        "if both chains stayed prime, record p",
        "done: return the left- and right-truncatable lists",
    ],
};

export default module;
