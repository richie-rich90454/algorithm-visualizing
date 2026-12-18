import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const P = (1n << 130n) - 5n;
const MASK = (1n << 130n) - 1n;
const DEFAULT_HEX = "0x3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b";
const DEFAULT_X = BigInt(DEFAULT_HEX);

function toHex(value: bigint): string {
    return value < 0n ? `-0x${(-value).toString(16)}` : `0x${value.toString(16)}`;
}

function cell(
    row: number,
    col: number,
    label: string,
    value: string,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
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

/**
 * solinas-reduction – Fast reduction modulo a pseudo-Mersenne prime.
 *
 * For p = 2^130 - 5 we have 2^130 = 5 (mod p). Splitting x into 130-bit halves
 * and replacing it by lo + 5 * hi preserves the residue while shrinking the
 * number. Repeating until x < 2^130 and then adjusting by p finishes the job.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: string | number } | null) ?? {};
    let x = DEFAULT_X;
    const raw = task.x;
    if (typeof raw === "string" && raw.length > 0) {
        try {
            x = BigInt(raw.slice(0, 2048));
        } catch {
            x = DEFAULT_X;
        }
    } else if (typeof raw === "number" && Number.isFinite(raw)) {
        x = BigInt(Math.trunc(raw));
    }

    let step = 0;
    let result = x;

    const frame = (
        line: number,
        description: string,
        rows: Array<Array<[string, bigint]>>,
        meta: Record<string, string> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        rows.forEach((row, rowIndex) => {
            row.forEach(([name, value], colIndex) => {
                entities.push(
                    cell(
                        rowIndex,
                        colIndex,
                        `${name}=${toHex(value)}`,
                        value.toString(),
                        rowIndex === rows.length - 1 ? "sorted" : "idle",
                    ),
                );
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                p: P.toString(),
                x: x.toString(),
                result: result.toString(),
                ...meta,
            },
        };
    };

    yield frame(0, `Reduce ${toHex(x)} modulo p = 2^130 - 5, so 2^130 is congruent to 5.`, [
        [["x", x]],
    ]);
    step += 1;

    while (x >= 1n << 130n) {
        const hi = x >> 130n;
        const lo = x & MASK;
        yield frame(1, `Split x into hi = ${toHex(hi)} and lo = ${toHex(lo)}.`, [
            [
                ["hi", hi],
                ["lo", lo],
            ],
        ]);
        step += 1;

        x = lo + 5n * hi;
        yield frame(2, `Fold: lo + 5 * hi = ${toHex(x)}, congruent to the old value modulo p.`, [
            [["x", x]],
        ]);
        step += 1;
    }

    yield frame(3, `x now has fewer than 130 bits (${toHex(x)}), so folding stops.`, [[["x", x]]]);
    step += 1;

    while (x >= P) {
        x -= P;
        yield frame(4, `Subtract p: ${toHex(x)} is still a congruent representative.`, [
            [["x", x]],
        ]);
        step += 1;
    }
    if (x < 0n) {
        const k = (-x + P - 1n) / P;
        x += k * P;
        yield frame(4, `Add ${k} * p: ${toHex(x)} is the congruent representative in [0, p).`, [
            [["x", x]],
        ]);
        step += 1;
    }
    result = x;
    yield frame(4, `Adjusted into [0, p): ${toHex(result)}.`, [[["x", result]]]);
    step += 1;

    yield frame(5, `Done: the residue is ${toHex(result)}.`, [[["result", result]]]);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Reduction modulo a Mersenne or pseudo-Mersenne prime is just folding. If p = 2^130 - 5, then 2^130 behaves like 5, so the high half of a number can be multiplied by 5 and added to the low half without changing the residue. Repeating the fold shortens the number quickly; a final few subtractions land in the canonical range.",
        invariants: [
            "Every fold preserves x modulo p.",
            "The bit length of x strictly decreases while folding.",
            "After folding, x is below 2^130, which is less than 2p, so at most a few subtractions remain.",
        ],
        correctness:
            "Write x = hi * 2^130 + lo. Since 2^130 = 5 + p, we get x = lo + 5 hi + p hi, so lo + 5 hi is congruent to x modulo p. Each fold therefore keeps the residue class, and the loop ends when x < 2^130. Because p = 2^130 - 5, any value below 2^130 is below p + 5, so subtracting p at most five times (or adding it for negatives) yields the unique representative in [0, p).",
        complexityRationale:
            "One fold processes O(1) machine words per 130-bit limb and roughly halves the bit length, so a k-bit input needs O(k / 130) folds. Each fold is a constant number of BigInt operations on shrinking values, giving O(m) work for an m-bit input and O(m) space for the operands.",
        uses: [
            "Fast modular reduction in elliptic-curve cryptography (NIST primes)",
            "Field arithmetic in pairing-friendly curves",
            "High-performance big-integer libraries that special-case sparse primes",
            "Teaching why Mersenne primes make reduction cheap",
        ],
        references: [
            "Solinas, 'Generalized Mersenne Numbers', Technical Report CORR 99-39, University of Waterloo, 1999",
            "Hankerson, Menezes, and Vanstone, Guide to Elliptic Curve Cryptography, Springer, 2004",
            "Bos, Kleinjung, and Lenstra, 'Efficient Modular Reduction' notes on pseudo-Mersenne primes",
        ],
        workedExample:
            "Let x = (2^260 - 1). The first fold has hi = lo = 2^130 - 1, so x becomes 6 * (2^130 - 1). The second fold gives 2^130 + 19, and the third gives 24. Since 24 < p, the residue is 24. Indeed 2^260 = (2^130)^2 is congruent to 25, so 2^260 - 1 is congruent to 24.",
    },
    id: "solinas-reduction",
    name: "Solinas Reduction",
    category: "math",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: { x: DEFAULT_HEX },
    visualType: "grid",
    run,
    pseudocode: [
        "choose p = 2^130 - 5; modulo p, 2^130 is congruent to 5",
        "read x and split it into hi * 2^130 + lo",
        "replace x by lo + 5 * hi, which is congruent to the old x modulo p",
        "repeat the split and fold while x still has at least 130 bits",
        "adjust by multiples of p until 0 <= x < p",
        "the remaining value is x mod p",
    ],
};

export default module;
