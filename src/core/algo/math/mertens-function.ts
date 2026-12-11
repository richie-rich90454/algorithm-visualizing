/**
 * mertens-function.ts - Compute the Mobius values and the Mertens function.
 *
 * The Mobius function mu(k) is 0 when a square divides k, and otherwise
 * (-1)^r where r is the number of distinct prime factors. The Mertens
 * function M(n) is the prefix sum of mu:
 *
 *   M(n) = mu(1) + mu(2) + ... + mu(n)
 *
 * A sieve flips the sign of every multiple of each prime, zeroes the multiples
 * of each prime square, and then a running sum produces M. The sequence is
 * famously irregular, and the conjecture |M(n)| < sqrt(n) is known to fail.
 *
 *   Time:  O(n log log n)
 *   Space: O(n)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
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
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 20;
    const n = Math.max(1, Math.min(200, requested));

    const mu = new Array<number>(n + 1).fill(1);
    mu[0] = 0;
    const composite = new Array<boolean>(n + 1).fill(false);
    const prefix = new Array<number>(n + 1).fill(0);

    let step = 0;
    const frame = (
        visible: number,
        current: number,
        affected: Set<number>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let k = 1; k <= n; k += 1) {
            const state: EntityState =
                k === current ? "active" : affected.has(k) ? "comparing" : k < current ? "sorted" : "idle";
            entities.push(cell(0, k, `${k}`, state));
            entities.push(cell(1, k, `${mu[k]}`, state));
            entities.push(cell(2, k, k <= visible ? `${prefix[k]}` : "·", state));
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { n, ...meta },
        };
    };

    yield frame(0, 1, new Set(), "Start with mu(k) = 1 and every k unmarked.", 0);
    step += 1;

    for (let p = 2; p <= n; p += 1) {
        if (composite[p]) continue;
        yield frame(0, p, new Set(), `${p} is prime.`, 1, { p });
        step += 1;

        const multiples = new Set<number>();
        for (let m = p; m <= n; m += p) {
            multiples.add(m);
            mu[m] = mu[m] === 0 ? 0 : -(mu[m] as number);
        }
        yield frame(0, p, multiples, `Flip the sign of every multiple of ${p}.`, 2, { p, mu: mu.slice() });
        step += 1;

        if (p * p <= n) {
            const squares = new Set<number>();
            for (let m = p * p; m <= n; m += p * p) {
                squares.add(m);
                mu[m] = 0;
            }
            yield frame(0, p, squares, `Zero every multiple of ${p}².`, 3, { p, mu: mu.slice() });
            step += 1;
        }

        for (let m = p * p; m <= n; m += p) composite[m] = true;
    }

    for (let k = 1; k <= n; k += 1) {
        prefix[k] = (prefix[k - 1] as number) + (mu[k] as number);
        yield frame(k, k, new Set(), `prefix[${k}] = prefix[${k - 1}] + mu[${k}] = ${prefix[k]}.`, 4, {
            k,
            value: prefix[k],
        });
        step += 1;
        yield frame(k, k, new Set(), `Emit column ${k} of the table.`, 5, { k, value: prefix[k] });
        step += 1;
    }

    const zeros = mu.slice(1).filter((value) => value === 0).length;
    yield frame(
        n,
        n,
        new Set(),
        `Done: ${zeros} non-squarefree value(s); M(${n}) = ${prefix[n]}.`,
        6,
        { mu: mu.slice(1), mertens: prefix.slice(1), zeros },
    );
}

const module: AlgorithmModule = {
    id: "mertens-function",
    name: "Mertens Function",
    category: "math",
    complexity: { time: "O(n log log n)", space: "O(n)" },
    defaultInput: { n: 20 },
    visualType: "grid",
    run,
    pseudocode: [
        "mu[k] ← 1 for every k ≥ 1, and mark every k as a prime candidate",
        "for p = 2 to n: if p is unmarked it is prime",
        "for each multiple m of p: flip the sign of mu[m]",
        "for each multiple m of p²: set mu[m] ← 0",
        "prefix[k] ← prefix[k-1] + mu[k]",
        "emit prefix[k] as one column of the table",
        "done: return mu and the Mertens prefix sums",
    ],
    education: {
        intuition:
            "Mobius values are a parity code for prime factors: each prime flips the sign, but a repeated prime wipes the value to zero. Sieving primes and flipping their multiples fills the whole array at once, and the Mertens function is just the running total, so it wanders up and down as the signs cancel.",
        invariants: [
            "After processing every prime up to p, mu[k] is correct for all k whose prime factors are at most p.",
            "mu[k] is 0 exactly when some prime square divides k.",
            "prefix[k] equals the sum of mu[1..k] once column k is emitted.",
        ],
        correctness:
            "For a squarefree k with r distinct primes, the sign is flipped once per prime, giving (-1)^r. If a prime square divides k, the zeroing step sets the entry to 0 and later flips leave 0 unchanged. Marking composites from p² upward identifies every prime exactly. Summing the finished values gives M by definition.",
        complexityRationale:
            "The harmonic sum of n/p over primes is O(n log log n), and the prefix pass is linear. Each array is one entry per integer, so space is O(n).",
        uses: [
            "Studying the distribution of squarefree numbers",
            "Computational number theory experiments around the Riemann hypothesis",
            "Teaching sieve-based multiplicative functions",
        ],
        references: [
            "Mertens, Ueber eine zahlentheoretische Function, Sitzungsberichte der Kaiserlichen Akademie der Wissenschaften, 1897",
            "Odlyzko and te Riele, Disproof of the Mertens conjecture, Journal für die reine und angewandte Mathematik, 1985",
        ],
        workedExample:
            "For n = 10 the Mobius values are 1, -1, -1, 0, -1, 1, -1, 0, 0, 1, so M(10) = 1 - 1 - 1 + 0 - 1 + 1 - 1 + 0 + 0 + 1 = -1.",
    },
};

export default module;
