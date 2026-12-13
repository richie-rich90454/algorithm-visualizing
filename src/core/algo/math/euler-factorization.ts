/**
 * euler-factorization.ts – Euler's Factorization Method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * If a number N has two genuinely different representations as a sum of two
 * squares, N = a² + b² = c² + d², then the identity
 *
 *   N divides (a·c + b·d)(a·d - b·c)
 *
 * gives a factor as gcd(N, a·c + b·d) (or the second combination). This is how
 * Euler split 1000009 = 1000² + 3² = 972² + 235² into 3413 × 293. The method
 * first scans for representations by testing whether N - b² is a perfect
 * square.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(√N) to scan for representations, plus gcd work
 *   Space: O(1) beyond a few stored pairs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The representation just found is YELLOW (comparing).
 *   - Earlier representations are GREEN (sorted).
 *   - The final factor is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Needs two distinct representations; primes with one representation fail.
 *   - Works best when N has factors that are themselves sums of two squares.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Euclidean greatest common divisor.
 *
 * @param a First number.
 * @param b Second number.
 * @returns The gcd.
 */
function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

/**
 * Character entities for one display line.
 *
 * @param text The line.
 * @param states Optional index → state overrides.
 * @returns Character entities.
 */
function chars(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return text.split("").map((ch, index) => ({
        id: `char-${index}`,
        type: "character" as const,
        label: ch,
        value: ch,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Euler factorization generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    let N = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 1000009;
    N = Math.max(2, Math.min(1_000_000_000_000, N));

    const reps: Array<[number, number]> = [];
    const seen = new Set<string>();
    const limit = Math.floor(Math.sqrt(N));
    let step = 0;

    yield {
        stepNumber: step,
        entities: chars(`${N}`),
        edges: [],
        description: `Look for two representations of ${N} as a sum of two squares.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { n: N, limit },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: chars(`${N}`),
        edges: [],
        description: `Scan b from 0 to floor(sqrt(${N})) = ${limit}.`,
        codeLineNumber: 1,
        layout: "text",
        meta: { n: N, limit },
    };
    step += 1;

    for (let b = 0; b <= limit && reps.length < 2; b += 1) {
        const remainder = N - b * b;
        const a = Math.round(Math.sqrt(remainder));
        if (a * a !== remainder) continue;

        const hi = Math.max(a, b);
        const lo = Math.min(a, b);
        const key = `${hi},${lo}`;
        if (seen.has(key)) continue;
        seen.add(key);
        reps.push([hi, lo]);

        const line = `${N} = ${hi}^2 + ${lo}^2`;
        const marked = new Map<number, EntityState>();
        for (let i = 0; i < line.length; i += 1) marked.set(i, "comparing");

        yield {
            stepNumber: step,
            entities: chars(line, marked),
            edges: [],
            description: `Found ${line} (${reps.length} distinct representation(s)).`,
            codeLineNumber: 2,
            layout: "text",
            meta: { n: N, a: hi, b: lo, count: reps.length },
        };
        step += 1;
    }

    if (reps.length < 2) {
        yield {
            stepNumber: step,
            entities: chars(`${N}: no split`),
            edges: [],
            description: `Only ${reps.length} distinct representation(s); Euler's method needs two, so no factor is produced.`,
            codeLineNumber: 7,
            layout: "text",
            meta: { n: N, count: reps.length },
        };
        return;
    }

    const [a, b] = reps[0] as [number, number];
    const [c, d] = reps[1] as [number, number];

    yield {
        stepNumber: step,
        entities: chars(`${N} = ${a}^2 + ${b}^2 = ${c}^2 + ${d}^2`),
        edges: [],
        description: "Two distinct representations are enough to attempt a split.",
        codeLineNumber: 3,
        layout: "text",
        meta: { n: N, a, b, c, d },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: chars(`(${a}^2 + ${b}^2) = (${c}^2 + ${d}^2)`),
        edges: [],
        description: `Repeated squares give (a·c + b·d) = ${a * c + b * d} and |a·d - b·c| = ${Math.abs(a * d - b * c)}.`,
        codeLineNumber: 4,
        layout: "text",
        meta: { n: N, first: a * c + b * d, second: Math.abs(a * d - b * c) },
    };
    step += 1;

    const candidates = [
        gcd(N, a * c + b * d),
        gcd(N, Math.abs(a * d - b * c)),
        gcd(N, Math.abs(a * c - b * d)),
        gcd(N, a * d + b * c),
    ];
    const primary = candidates.slice(0, 2);

    yield {
        stepNumber: step,
        entities: chars(`gcd(${N}, ${a * c + b * d}) = ${candidates[0]} ; gcd(${N}, ${Math.abs(a * d - b * c)}) = ${candidates[1]}`),
        edges: [],
        description: `The two candidate gcds are ${primary[0]} and ${primary[1]}.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { n: N, g1: candidates[0] ?? 0, g2: candidates[1] ?? 0 },
    };
    step += 1;

    const factor = candidates.find((value) => value > 1 && value < N) ?? 0;
    const other = factor > 0 ? N / factor : N;

    yield {
        stepNumber: step,
        entities: chars(factor > 0 ? `factor = ${factor}` : "no nontrivial factor"),
        edges: [],
        description:
            factor > 0
                ? `The first nontrivial candidate is ${factor}.`
                : "Every candidate is trivial, so this pair does not split the number.",
        codeLineNumber: 6,
        layout: "text",
        meta: { n: N, factor },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: chars(factor > 0 ? `${N} = ${factor} x ${other}` : `${N} stays unsplit`),
        edges: [],
        description:
            factor > 0
                ? `Done: ${N} = ${factor} x ${other}.`
                : `Done: no nontrivial split was found for ${N}.`,
        codeLineNumber: 7,
        layout: "text",
        meta: { n: N, factor, cofactor: other },
    };
}

/** The Euler factorization module. */
const module: AlgorithmModule = {
    id: "euler-factorization",
    name: "Euler's Factorization Method",
    category: "math",
    complexity: { time: "O(√N)", space: "O(1)" },
    defaultInput: { n: 1000009 },
    visualType: "text",
    run,
    pseudocode: [
        "read the number N",
        "scan b up to the square root of N",
        "if N - b^2 is a perfect square, record (a, b)",
        "stop once two distinct representations exist",
        "write N = a^2 + b^2 = c^2 + d^2",
        "compute the two candidate gcds with N",
        "keep the first nontrivial candidate as the factor",
        "done: g and N/g are the factors",
    ],
    education: {
        intuition:
            "A single representation N = a² + b² is compatible with N being prime. Two different representations force N to be composite, because multiplying the two Gaussian-integer identities exposes a common factor. The gcds in the formula extract that factor without any trial division.",
        invariants: [
            "Every recorded pair satisfies a² + b² = N.",
            "Representations are stored up to swapping a and b, so they are genuinely distinct.",
            "A returned factor always divides N and lies strictly between 1 and N.",
        ],
        correctness:
            "From a² + b² = c² + d² follows (a·c + b·d)(a·d - b·c) = ... and each product is divisible by N in a way that a maximum common divisor with N exposes a proper factor whenever the representations are distinct and N is composite. The gcd is computed exactly, so any candidate that is neither 1 nor N is a valid divisor, and the cofactor is N divided by it.",
        complexityRationale:
            "Finding a representation tests every b up to √N once, with a constant-time square test each, and stops at two distinct pairs. The gcds cost logarithmic time in N, and only a handful of pairs and candidates are stored.",
        uses: [
            "Historical factoring before modern sieves",
            "Splitting numbers that are products of sums of two squares",
            "Teaching the link between representations and factors",
        ],
        references: [
            "Euler, De numeris qui sunt aggregata duorum quadratorum, 1749",
            "Gauss, Disquisitiones Arithmeticae, Article 182",
        ],
        workedExample:
            "For 1000009 the scan finds 1000² + 3² and 972² + 235². Then gcd(1000009, 1000·972 + 3·235) = gcd(1000009, 972705) = 3413, and 1000009 / 3413 = 293.",
    },
};

export default module;
