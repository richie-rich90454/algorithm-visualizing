/**
 * quantum-fingerprinting.ts - Quantum Fingerprinting with the Hadamard Code
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A quantum fingerprint maps a classical string x to a short quantum state
 * |h_x> whose pairwise inner products are small for different strings and one
 * for equal strings. This teaching model uses the Hadamard code: for a k-bit
 * string x the codeword has length m = 2^k and its i-th sign is the parity of
 * x AND i. The normalized sign vector is |h_x>, and a swap test on |h_x> and
 * |h_y> returns outcome 0 with probability (1 + |<h_x|h_y>|^2) / 2. Repeating
 * the test drives the error down exponentially. A practical construction
 * replaces the Hadamard code with a constant-rate, constant-distance code so
 * that m stays linear in k.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^k) to build both fingerprints in this model, O(1) per test
 *   Space: O(2^k) amplitudes for each fingerprint
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the amplitudes of |h_x> followed by |h_y>.
 *   - COMPARING marks the x state, ACTIVE the y state, SORTED the verdict.
 *   - meta reports the bit strings, inner product, swap-test probability,
 *     repetition count, and failure probability.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Keep only 0/1 characters, then pad both strings to the same length. */
function bitVectors(x: string, y: string): { bitsX: number[]; bitsY: number[]; k: number } {
    const clean = (text: string): number[] =>
        [...text].filter((character) => character === "0" || character === "1").map(Number);
    let bitsX = clean(x);
    let bitsY = clean(y);
    const k = Math.max(1, Math.min(6, Math.max(bitsX.length, bitsY.length)));
    bitsX = [...bitsX, ...Array<number>(k).fill(0)].slice(0, k);
    bitsY = [...bitsY, ...Array<number>(k).fill(0)].slice(0, k);
    return { bitsX, bitsY, k };
}

function toInteger(bits: number[]): number {
    return bits.reduce((value, bit) => (value << 1) | bit, 0);
}

function parity(value: number): number {
    let x = value;
    let result = 0;
    while (x !== 0) {
        result ^= x & 1;
        x >>>= 1;
    }
    return result;
}

/** Hadamard-code fingerprint amplitudes, one per codeword position. */
function fingerprint(bits: number[]): number[] {
    const size = 1 << bits.length;
    const scale = 1 / Math.sqrt(size);
    const value = toInteger(bits);
    return Array.from({ length: size }, (_, position) =>
        parity(value & position) ? -scale : scale,
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: string; y?: string; rounds?: number } | null) ?? {};
    const x = typeof task.x === "string" ? task.x : "1011";
    const y = typeof task.y === "string" ? task.y : "1010";
    const rounds =
        typeof task.rounds === "number" && Number.isInteger(task.rounds) && task.rounds > 0
            ? Math.min(task.rounds, 20)
            : 4;

    const { bitsX, bitsY, k } = bitVectors(x, y);
    const size = 1 << k;
    const amplitudesX = fingerprint(bitsX);
    const amplitudesY = fingerprint(bitsY);
    const innerProduct = amplitudesX.reduce(
        (sum, amplitude, index) => sum + amplitude * (amplitudesY[index] ?? 0),
        0,
    );
    const cleanInner = Math.abs(innerProduct) < 1e-9 ? 0 : innerProduct;
    const swapTestZero = (1 + cleanInner * cleanInner) / 2;
    const equal = bitsX.every((bit, index) => bit === bitsY[index]);
    const errorProbability = equal ? 0 : Math.pow(2, -rounds);

    let step = 0;
    let active: "x" | "y" | "both" | "none" = "none";
    let verdict = false;

    const bars = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        const push = (amplitudes: number[], source: "x" | "y"): void => {
            amplitudes.forEach((amplitude, index) => {
                let state: EntityState = "idle";
                if (source === "x" && (active === "x" || active === "both")) state = "comparing";
                if (source === "y" && (active === "y" || active === "both")) state = "active";
                if (verdict) state = "sorted";
                entities.push({
                    id: `bar-${source}-${index}`,
                    type: "bar",
                    label: amplitude.toFixed(3),
                    value: amplitude,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { index, source, basis: index, sign: amplitude >= 0 ? 1 : -1 },
                });
            });
        };
        push(amplitudesX, "x");
        push(amplitudesY, "y");
        return entities;
    };

    const meta = (line: number) => ({
        k,
        m: size,
        bitsX,
        bitsY,
        amplitudesX,
        amplitudesY,
        innerProduct: cleanInner,
        swapTestZero,
        rounds,
        errorProbability,
        equal,
        line,
    });

    const emit = (description: string, codeLineNumber: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: bars(),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: meta(codeLineNumber),
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Read x = ${bitsX.join("")} and y = ${bitsY.join("")}; pad the shorter string to ${k} bit(s).`,
        0,
    );
    yield emit(`Use the Hadamard code: codeword length m = 2^${k} = ${size}.`, 1);

    active = "x";
    yield emit(`Encode x as the sign vector (-1)^(x dot i) for i = 0..${size - 1}.`, 2);
    active = "y";
    yield emit(`Encode y the same way.`, 3);

    active = "both";
    yield emit(
        `Normalize both sign vectors by 1 over the square root of ${size} to get unit states.`,
        4,
    );

    yield emit(
        `Swap test: the inner product is ${cleanInner.toFixed(6)}, so outcome 0 has probability ${swapTestZero.toFixed(6)}.`,
        5,
    );

    yield emit(
        `Repeat the swap test ${rounds} time(s): a different pair survives with probability 2^-${rounds} = ${Math.pow(2, -rounds).toFixed(6)}.`,
        6,
    );

    active = "none";
    verdict = true;
    yield emit(
        equal
            ? `Done: x and y are equal, and every swap test returns 0 with certainty.`
            : `Done: x and y differ, the tests pass with probability at most ${errorProbability.toFixed(6)}.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Comparing two long strings classically can cost as many bits as the strings. A quantum fingerprint squeezes each string into a quantum state whose direction depends on every bit. Equal strings produce the same state, so they always interfere constructively in a swap test. Different strings produce nearly orthogonal states, so the test fails with probability one half, and repeating it makes a mistake exponentially unlikely.",
        invariants: [
            "Both fingerprints are unit vectors because each has m entries of magnitude 1 over the square root of m.",
            "Equal bit strings produce identical fingerprints and inner product one.",
            "Hadamard codewords for different strings are orthogonal, so their inner product is zero.",
            "The swap test returns outcome 0 with probability (1 + inner product squared) / 2.",
        ],
        correctness:
            "The Hadamard codeword at position i is the character (-1) to the power x dot i. For x not equal y, the sum over i of (-1) to the power (x xor y) dot i is zero because some position of x xor y is one and the signs cancel in pairs. For x equal y every term is one, so the inner product is one. Substituting into the swap-test probability gives one for equal strings and one half for different ones, and r independent repetitions reduce the latter to 2^-r.",
        complexityRationale:
            "The Hadamard code has one amplitude per codeword position, so building a fingerprint costs O(2^k) time and space in this teaching model. The swap test itself is a constant-size circuit on the two states. A practical fingerprint uses an error-correcting code with constant rate and distance, which brings the state down to O(k) qubits.",
        uses: [
            "Quantum communication complexity with exponentially shorter messages",
            "Equality testing in distributed quantum protocols",
            "Teaching the swap test and quantum state distinguishability",
        ],
        references: [
            "Buhrman, Cleve, Watrous, and de Wolf, Quantum Fingerprinting, STOC 2001",
            "Buhrman, Cleve, Watrous, and de Wolf, Quantum Fingerprinting, Physical Review Letters 87, 2001",
        ],
        workedExample:
            "For x = 10 and y = 11 over k = 2 bits, the codeword length is 4. The x signs are the parities of 2 AND i for i = 0..3, namely +, +, -, -. The y signs use 3, namely +, -, -, +. The inner product is (1 - 1 + 1 - 1)/4 = 0, so the swap test returns 0 with probability 1/2 and a few repetitions identify the strings as different with high confidence.",
    },
    id: "quantum-fingerprinting",
    name: "Quantum Fingerprinting",
    category: "quantum",
    complexity: { time: "O(2^k)", space: "O(2^k)" },
    defaultInput: { x: "1011", y: "1010", rounds: 4 },
    visualType: "array",
    run,
    pseudocode: [
        "read two bit strings x and y and pad the shorter one",
        "choose the Hadamard code with codeword length m = 2^k",
        "encode x as the sign vector of the parity of x dot i",
        "encode y the same way",
        "normalize both sign vectors into quantum states",
        "run a swap test: outcome 0 has probability (1 + inner product squared) / 2",
        "repeat the swap test to drive the error probability down",
        "done: equal strings always pass, different strings pass with probability 2 to the minus rounds",
    ],
};

export default module;
