/**
 * draper-quantum-adder.ts - Draper Quantum Fourier Adder
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Adding a constant into a quantum register is easiest in the Fourier basis.
 * The quantum Fourier transform turns the register |a> into phases
 * exp(2*pi*i*a*k/N). Adding b just multiplies basis state k by
 * exp(2*pi*i*b*k/N), a product of single-qubit phase rotations because k is
 * binary. The inverse transform turns the accumulated phases back into the
 * computational basis, leaving |(a+b) mod N>. The register is never measured in
 * the middle, so the adder is reversible and can be used in superposition.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) gates (the Fourier transforms dominate)
 *   Space: O(n) qubits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per basis state shows its measurement probability.
 *   - After the Fourier transform the magnitudes are uniform; the phases carry a.
 *   - The final frame is a single spike at (a + b) mod 2^n.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface C {
    re: number;
    im: number;
}

function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

function dft(vec: C[], inverse: boolean): C[] {
    const N = vec.length;
    const sign = inverse ? -1 : 1;
    const out: C[] = [];
    for (let m = 0; m < N; m += 1) {
        let re = 0;
        let im = 0;
        for (let k = 0; k < N; k += 1) {
            const angle = (sign * 2 * Math.PI * m * k) / N;
            const c = Math.cos(angle);
            const s = Math.sin(angle);
            const z = vec[k]!;
            re += z.re * c - z.im * s;
            im += z.re * s + z.im * c;
        }
        out.push({ re: re / Math.sqrt(N), im: im / Math.sqrt(N) });
    }
    return out;
}

function probability(z: C): number {
    return z.re * z.re + z.im * z.im;
}

function makeBars(vec: C[], best: number, final: boolean, nQ: number): VisualEntity[] {
    const width = Math.max(1, nQ);
    return vec.map((z, i) => {
        const p = probability(z);
        const state: EntityState = final
            ? i === best
                ? "sorted"
                : "idle"
            : i === best
              ? "active"
              : p > 0
                ? "comparing"
                : "idle";
        return {
            id: `bar-${i}`,
            type: "bar" as const,
            label: `${i.toString(2).padStart(width, "0")}:${p.toFixed(3)}`,
            value: p,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i, probability: p, phase: Math.atan2(z.im, z.re) },
        };
    });
}

/** Draper's Fourier-basis adder. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number; qubits?: number } | null) ?? {};
    const nQ = clampInt(task.qubits ?? 3, 2, 5, 3);
    const N = 1 << nQ;
    const wrap = (value: unknown, fallback: number): number => {
        const integer = Math.floor(Number(value));
        return Number.isFinite(integer) ? ((integer % N) + N) % N : fallback;
    };
    const a = wrap(task.a, 2);
    const b = wrap(task.b, 3);
    const expected = (a + b) % N;

    let vec: C[] = Array.from({ length: N }, (_, i) =>
        i === a ? { re: 1, im: 0 } : { re: 0, im: 0 },
    );

    let step = 0;
    const bestIndex = (): number =>
        vec.reduce((best, z, i) => (probability(z) > probability(vec[best]!) ? i : best), 0);
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
        final = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(vec, bestIndex(), final, nQ),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                qubits: nQ,
                a,
                b,
                expected,
                probabilities: vec.map(probability),
                magnitudes: vec.map((z) => Math.sqrt(probability(z))),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Register prepared in |${a}> (${nQ} qubits, N = ${N}).`, 0, { phase: "init" });

    vec = dft(vec, false);
    yield emit(
        `After the Fourier transform every basis state has magnitude 1/sqrt(N) and phase encoding ${a}.`,
        1,
        { phase: "qft" },
    );

    for (let j = 0; j < nQ; j += 1) {
        const theta = 2 * Math.PI * b * Math.pow(2, j - nQ);
        vec = vec.map((z, k) => {
            if (((k >> j) & 1) === 0) return z;
            const c = Math.cos(theta);
            const s = Math.sin(theta);
            return { re: z.re * c - z.im * s, im: z.re * s + z.im * c };
        });
        yield emit(
            `Rotate qubit ${j} by phase ${theta.toFixed(4)} rad where its bit is 1, accumulating +${b}.`,
            2,
            {
                qubit: j,
                phase: theta,
            },
        );
    }

    vec = dft(vec, true);
    yield emit(`Inverse Fourier transform converts the accumulated phases back to bit values.`, 3, {
        phase: "inverse-qft",
    });

    yield emit(
        `Done: the register holds (${a} + ${b}) mod ${N} = ${expected} with probability ${probability(vec[expected]!).toFixed(6)}.`,
        4,
        { phase: "done", result: expected },
        true,
    );
}

const module: AlgorithmModule = {
    id: "draper-quantum-adder",
    name: "Draper Quantum Adder",
    category: "quantum",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { a: 2, b: 3, qubits: 3 },
    visualType: "array",
    run,
    education: {
        intuition:
            "In the Fourier basis a number is stored as a set of phases, and adding b simply rotates every phase by an amount proportional to b. Because the basis index is binary, that rotation factors into one small rotation per qubit. So addition becomes a handful of phase gates sandwiched between a Fourier transform and its inverse.",
        invariants: ["The state vector stays normalized throughout."],
        correctness:
            "The Fourier transform is unitary and satisfies F|a> = (1/sqrt(N)) sum_k exp(2*pi*i*a*k/N) |k>. Multiplying |k> by exp(2*pi*i*b*k/N) gives F|a+b>. Applying F inverse returns |a+b mod N> exactly, so the final distribution is a single spike at (a+b) mod N.",
        complexityRationale:
            "The exact Fourier transform costs O(n^2) gates when decomposed into Hadamards and controlled phase rotations, and the addition itself is n phase gates. The state vector needs 2^n amplitudes, O(n) qubits.",
        uses: [
            "Arithmetic inside Shor's factoring algorithm",
            "Reversible circuit building blocks",
            "Phase-encoded data processing in quantum machine learning",
        ],
        references: [
            "Draper, Addition on a Quantum Computer, 2000",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, section 5.1",
        ],
        workedExample:
            "With a = 2 and b = 3 on three qubits, the Fourier transform spreads |010> into phases, the rotations add the phase pattern of 3, and the inverse transform collapses everything onto |101> = 5.",
    },
    pseudocode: [
        "prepare the register in the basis state |a>",
        "apply the quantum Fourier transform",
        "for each qubit j: rotate by phase 2*pi*b*2^(j-n) where its bit is 1",
        "apply the inverse Fourier transform",
        "done: the register holds (a + b) mod 2^n",
    ],
};

export default module;
