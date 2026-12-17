/**
 * simon-algorithm.ts - Simon's Period-Finding Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Simon's problem asks for the hidden period s of a function f that is
 * two-to-one with f(x) = f(x xor s). A quantum circuit prepares a uniform
 * superposition of x, queries the oracle, and applies Hadamard gates again.
 * Measuring the input register then always yields a z orthogonal to s, that
 * is, z dot s = 0 mod 2. Repeating until the collected z vectors span the
 * orthogonal space leaves a one-dimensional null space whose nonzero vector is
 * s. This module simulates the circuit with real amplitudes and picks
 * measurement outcomes deterministically so every run is reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * n * 2^n * 2^m) for the simulated state vector
 *   Space: O(2^n * 2^m) for the amplitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Eight bars show the probabilities of the 2^n possible input strings.
 *   - The measured z is yellow, earlier equations are marked visited.
 *   - The final frame turns green once s is recovered.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const N = 3;
const SIZE = 1 << N;
/** Hidden period: 0b101. */
const SECRET = 5;

/** Build a two-to-one function whose only period is the secret. */
function buildFunction(s: number): number[] {
    const f = new Array<number>(SIZE).fill(-1);
    let pair = 0;
    for (let x = 0; x < SIZE; x += 1) {
        if (f[x] >= 0) continue;
        const y = x ^ s;
        f[x] = pair;
        f[y] = pair;
        pair += 1;
    }
    return f;
}

/** Parity of the number of shared set bits. */
function parity(a: number, b: number): number {
    let value = a & b;
    let count = 0;
    while (value > 0) {
        count ^= value & 1;
        value >>= 1;
    }
    return count;
}

/** Apply Hadamard gates to the input register. */
function hadamard(amp: number[][]): number[][] {
    const scale = 1 / Math.sqrt(SIZE);
    const next = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));
    for (let z = 0; z < SIZE; z += 1) {
        for (let x = 0; x < SIZE; x += 1) {
            const sign = parity(z, x) === 1 ? -1 : 1;
            for (let y = 0; y < SIZE; y += 1) next[z][y] += sign * amp[x][y] * scale;
        }
    }
    return next;
}

/** Apply the oracle |x>|y> -> |x>|y xor f(x)>. */
function queryOracle(amp: number[][], f: number[]): number[][] {
    const next = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));
    for (let x = 0; x < SIZE; x += 1) {
        for (let y = 0; y < SIZE; y += 1) {
            next[x][(y ^ (f[x] ?? 0)) % SIZE] += amp[x][y];
        }
    }
    return next;
}

/** Marginal probabilities of the input register. */
function marginalX(amp: number[][]): number[] {
    return amp.map((row) => row.reduce((total, value) => total + value * value, 0));
}

function makeBars(
    probabilities: number[],
    active: number,
    solved: boolean,
    secret: number = SECRET,
): VisualEntity[] {
    return probabilities.map((probability, index) => {
        const state: EntityState =
            index === active
                ? "active"
                : solved && index === secret
                  ? "sorted"
                  : probability > 1e-9
                    ? "visited"
                    : "idle";
        return {
            id: `basis-${index}`,
            type: "bar" as const,
            label: `${index.toString(2).padStart(N, "0")}:${probability.toFixed(3)}`,
            value: probability,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { basis: index, probability },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { secret?: number } | null) ?? {};
    const secret = (task.secret ?? SECRET) & (SIZE - 1) || SECRET;
    const f = buildFunction(secret);

    let amp: number[][] = Array.from({ length: SIZE }, (_, x) =>
        Array.from({ length: SIZE }, (_, y) => (x === 0 && y === 0 ? 1 : 0)),
    );
    const equations: number[] = [];
    let step = 0;
    let round = 0;

    yield {
        stepNumber: step,
        entities: makeBars(marginalX(amp), -1, false, secret),
        edges: [],
        description: `Start in |0>|0>; the hidden period is a ${N}-bit string.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { round, equations: [], f: [...f], probabilities: marginalX(amp) },
    };
    step += 1;

    let solved = -1;
    while (solved < 0 && round < 4) {
        round += 1;
        amp = Array.from({ length: SIZE }, (_, x) =>
            Array.from({ length: SIZE }, (_, y) => (x === 0 && y === 0 ? 1 : 0)),
        );
        if (round > 1) {
            yield {
                stepNumber: step,
                entities: makeBars(marginalX(amp), -1, false, secret),
                edges: [],
                description: `Collected ${equations.length} equation(s); run the circuit again for another z.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { round, equations: [...equations], probabilities: marginalX(amp) },
            };
            step += 1;
        }

        amp = hadamard(amp);
        yield {
            stepNumber: step,
            entities: makeBars(marginalX(amp), -1, false, secret),
            edges: [],
            description: "Hadamard gates put the input register into a uniform superposition.",
            codeLineNumber: 0,
            layout: "array",
            meta: { round, equations: [...equations], probabilities: marginalX(amp) },
        };
        step += 1;

        amp = queryOracle(amp, f);
        yield {
            stepNumber: step,
            entities: makeBars(marginalX(amp), -1, false, secret),
            edges: [],
            description: "The oracle entangles each x with f(x) in the second register.",
            codeLineNumber: 1,
            layout: "array",
            meta: { round, equations: [...equations], probabilities: marginalX(amp) },
        };
        step += 1;

        amp = hadamard(amp);
        const probabilities = marginalX(amp);
        yield {
            stepNumber: step,
            entities: makeBars(probabilities, -1, false, secret),
            edges: [],
            description:
                "A second Hadamard layer leaves only strings z orthogonal to the hidden period.",
            codeLineNumber: 2,
            layout: "array",
            meta: { round, equations: [...equations], probabilities },
        };
        step += 1;

        let measured = -1;
        for (let z = 1; z < SIZE && measured < 0; z += 1) {
            if ((probabilities[z] ?? 0) > 1e-9 && !equations.includes(z)) measured = z;
        }
        if (measured < 0) {
            for (let z = 1; z < SIZE && measured < 0; z += 1) {
                if ((probabilities[z] ?? 0) > 1e-9) measured = z;
            }
        }
        if (measured < 0) measured = 0;
        equations.push(measured);
        yield {
            stepNumber: step,
            entities: makeBars(probabilities, measured, false, secret),
            edges: [],
            description: `Measure z=${measured.toString(2).padStart(N, "0")}, which satisfies z dot s = 0.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { round, equations: [...equations], measured, probabilities },
        };
        step += 1;

        const candidates: number[] = [];
        for (let s = 1; s < SIZE; s += 1) {
            if (equations.every((z) => parity(z, s) === 0)) candidates.push(s);
        }
        if (candidates.length === 1) solved = candidates[0] ?? -1;
    }

    const finalSecret = solved >= 0 ? solved : 0;
    yield {
        stepNumber: step,
        entities: makeBars(marginalX(amp), -1, false, secret),
        edges: [],
        description: `Solving the bit equations leaves the nonzero secret s=${finalSecret.toString(2).padStart(N, "0")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { round, equations: [...equations], secret: finalSecret },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(marginalX(amp), -1, true, secret),
        edges: [],
        description: `Done: f(x) equals f(x xor ${finalSecret.toString(2).padStart(N, "0")}) for every x.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { round, equations: [...equations], secret: finalSecret },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The oracle hides the period in the second register. After the final Hadamards, the first register can only produce strings whose dot product with the period is even, because contributions from x and x xor s interfere. Each run gives one such linear equation, and a few independent equations pin down the period.",
        invariants: [
            "Every measured z satisfies z dot s = 0 modulo 2.",
            "The distribution after the final Hadamards is supported only on those z.",
            "The set of candidate secrets only shrinks as equations are added.",
        ],
        correctness:
            "Write the state after the oracle as (1/sqrt(N)) sum over x of |x>|f(x)>. Applying Hadamards gives amplitudes proportional to sum over x of (-1)^(z dot x)|f(x)>. For z with z dot s = 1 the terms x and x xor s cancel, so that z has zero probability. For z with z dot s = 0 they add. Hence every outcome is orthogonal to s, and once the equations have rank n-1 the null space is exactly the span of s, which is nonzero.",
        complexityRationale:
            "The simulated state has 2^n times 2^m amplitudes, and each Hadamard layer touches every amplitude once per input basis state, so a round costs O(n 2^n 2^m). A few rounds of O(n) equations suffice for the linear solve.",
        uses: [
            "Exponential speedup for period finding over XOR",
            "Template for the quantum part of Shor's algorithm",
            "Teaching hidden-subgroup algorithms",
        ],
        references: [
            "Simon, On the Power of Quantum Computation, 1994",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Section 5.4.3",
            "Wikipedia, Simon's problem",
        ],
        workedExample:
            "For n=3 and s=101, only z in {000,010,101,111} appear. The first two nonzero outcomes 010 and 101 give s1=0 and s0+s2=0, leaving 101 as the only nonzero solution.",
    },
    id: "simon-algorithm",
    name: "Simon's Algorithm",
    category: "quantum",
    complexity: { time: "O(rounds * n * 2^n * 2^m)", space: "O(2^n * 2^m)" },
    defaultInput: { secret: SECRET },
    visualType: "array",
    run,
    pseudocode: [
        "prepare the input register in a uniform superposition",
        "query the oracle that maps |x>|y> to |x>|y xor f(x)>",
        "apply Hadamard gates to the input register again",
        "measure the input register to get z with z dot s equal to zero",
        "repeat until the collected z vectors span the orthogonal space",
        "solve the linear system over bits for the nonzero secret s",
        "done: return s, the hidden period of f",
    ],
};

export default module;
