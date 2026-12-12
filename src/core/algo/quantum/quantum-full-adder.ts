/**
 * quantum-full-adder.ts - Reversible Quantum Full Adder
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A full adder adds two bits plus a carry-in and produces a sum bit and a
 * carry-out. This module builds the circuit from reversible primitives: two
 * CNOTs form the parity a xor b, two Toffolis accumulate the carry, and three
 * CNOTs write the sum. The temporary parity qubit is uncomputed so the
 * ancilla returns to zero. Chaining one stage per bit gives the ripple-carry
 * adder used inside quantum arithmetic.
 *
 * With the default superposition input, a and b are prepared with Hadamard
 * gates and the whole six-qubit state vector is displayed, so the adder runs
 * on all inputs at once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^q) per gate for q qubits
 *   Space: O(2^q) amplitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per computational basis state of the six qubits.
 *   - Nonzero amplitudes are green, zeros gray, and the current gate's qubits
 *     appear in the frame metadata.
 *   - The final frame reports the classical truth table.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const QUBITS = 6;
const SIZE = 1 << QUBITS;
const A = 0;
const B = 1;
const CIN = 2;
const TMP = 3;
const COUT = 4;
const SUM = 5;

/** Classical full-adder result. */
export function fullAdder(a: number, b: number, cin: number): { sum: number; cout: number } {
    const total = (a & 1) + (b & 1) + (cin & 1);
    return { sum: total & 1, cout: total >> 1 };
}

function applyH(state: number[], target: number): void {
    const bit = 1 << target;
    for (let i = 0; i < SIZE; i += 1) {
        if ((i & bit) === 0) {
            const j = i | bit;
            const x = state[i]!;
            const y = state[j]!;
            state[i] = (x + y) * Math.SQRT1_2;
            state[j] = (x - y) * Math.SQRT1_2;
        }
    }
}

function applyCNOT(state: number[], control: number, target: number): void {
    const cb = 1 << control;
    const tb = 1 << target;
    for (let i = 0; i < SIZE; i += 1) {
        if ((i & cb) !== 0 && (i & tb) === 0) {
            const j = i | tb;
            [state[i], state[j]] = [state[j]!, state[i]!];
        }
    }
}

function applyToffoli(state: number[], first: number, second: number, target: number): void {
    const cb = (1 << first) | (1 << second);
    const tb = 1 << target;
    for (let i = 0; i < SIZE; i += 1) {
        if ((i & cb) === cb && (i & tb) === 0) {
            const j = i | tb;
            [state[i], state[j]] = [state[j]!, state[i]!];
        }
    }
}

/** Bars for every basis-state amplitude. */
function makeBars(state: number[], gateQubits: number[]): VisualEntity[] {
    return Array.from({ length: SIZE }, (_, index) => {
        const amplitude = state[index]!;
        let stateName: EntityState = Math.abs(amplitude) > 1e-12 ? "sorted" : "unvisited";
        if (gateQubits.some((qubit) => ((index >> qubit) & 1) === 1)) stateName = "comparing";
        return {
            id: `amplitude-${index}`,
            type: "bar" as const,
            label: Math.abs(amplitude) > 1e-12 ? amplitude.toFixed(3) : "",
            value: amplitude,
            state: stateName,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                bits: index.toString(2).padStart(QUBITS, "0"),
                probability: amplitude * amplitude,
            },
        };
    });
}

/** The quantum full-adder generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { superpose?: boolean; a?: number; b?: number; cin?: number } | null) ?? {};
    const superpose = task.superpose !== false;
    const a = task.a === 1 ? 1 : 0;
    const b = task.b === 1 ? 1 : 0;
    const cin = task.cin === 1 ? 1 : 0;

    const state = new Array<number>(SIZE).fill(0);
    if (superpose) {
        state[0] = 1;
    } else {
        state[a | (b << 1) | (cin << 2)] = 1;
    }

    const truthTable = Array.from({ length: 8 }, (_, index) => {
        const bits = { a: index & 1, b: (index >> 1) & 1, cin: (index >> 2) & 1 };
        return { ...bits, ...fullAdder(bits.a, bits.b, bits.cin) };
    });

    const metaFor = (gate: string, gateCount: number, qubits: number[]) => ({
        qubits: QUBITS,
        amplitudes: [...state],
        probabilities: state.map((amplitude) => amplitude * amplitude),
        norm: state.reduce((total, amplitude) => total + amplitude * amplitude, 0),
        gate,
        gateCount,
        gateQubits: qubits,
        truthTable,
    });

    let step = 0;
    let gateCount = 0;
    yield {
        stepNumber: step,
        entities: makeBars(state, []),
        edges: [],
        description: superpose
            ? "Six qubits start in |000000>; the input registers will be put into superposition."
            : `Six qubits start in the basis state for a=${a}, b=${b}, carry-in=${cin}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: metaFor("initialize", gateCount, []),
    };
    step += 1;

    if (superpose) {
        applyH(state, A);
        gateCount += 1;
        yield {
            stepNumber: step,
            entities: makeBars(state, [A]),
            edges: [],
            description: "A Hadamard on the first input bit splits it into equal amplitudes.",
            codeLineNumber: 1,
            layout: "array",
            meta: metaFor("H(a)", gateCount, [A]),
        };
        step += 1;
        applyH(state, B);
        gateCount += 1;
        yield {
            stepNumber: step,
            entities: makeBars(state, [B]),
            edges: [],
            description: "A second Hadamard puts both input bits into a uniform superposition.",
            codeLineNumber: 1,
            layout: "array",
            meta: metaFor("H(b)", gateCount, [B]),
        };
        step += 1;
    } else {
        yield {
            stepNumber: step,
            entities: makeBars(state, []),
            edges: [],
            description: "The input registers are already definite, so no Hadamard is applied.",
            codeLineNumber: 1,
            layout: "array",
            meta: metaFor("basis", gateCount, []),
        };
        step += 1;
    }

    applyCNOT(state, A, TMP);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [A, TMP]),
        edges: [],
        description: "The first CNOT copies a into the temporary parity qubit.",
        codeLineNumber: 2,
        layout: "array",
        meta: metaFor("CNOT(a,tmp)", gateCount, [A, TMP]),
    };
    step += 1;

    applyCNOT(state, B, TMP);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [B, TMP]),
        edges: [],
        description: "The second CNOT turns the temporary into a xor b.",
        codeLineNumber: 2,
        layout: "array",
        meta: metaFor("CNOT(b,tmp)", gateCount, [B, TMP]),
    };
    step += 1;

    applyToffoli(state, A, B, COUT);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [A, B, COUT]),
        edges: [],
        description: "A Toffoli adds the a and b carry term into carry-out.",
        codeLineNumber: 2,
        layout: "array",
        meta: metaFor("Toffoli(a,b,cout)", gateCount, [A, B, COUT]),
    };
    step += 1;

    applyToffoli(state, CIN, TMP, COUT);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [CIN, TMP, COUT]),
        edges: [],
        description: "The second Toffoli adds the carry-in term, completing majority(a,b,cin).",
        codeLineNumber: 2,
        layout: "array",
        meta: metaFor("Toffoli(cin,tmp,cout)", gateCount, [CIN, TMP, COUT]),
    };
    step += 1;

    applyCNOT(state, A, TMP);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [A, TMP]),
        edges: [],
        description: "Uncomputing starts: the first CNOT peels a back out of the temporary.",
        codeLineNumber: 4,
        layout: "array",
        meta: metaFor("CNOT(a,tmp)", gateCount, [A, TMP]),
    };
    step += 1;

    applyCNOT(state, B, TMP);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [B, TMP]),
        edges: [],
        description: "The second uncompute CNOT returns the temporary qubit to zero.",
        codeLineNumber: 4,
        layout: "array",
        meta: metaFor("CNOT(b,tmp)", gateCount, [B, TMP]),
    };
    step += 1;

    applyCNOT(state, A, SUM);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [A, SUM]),
        edges: [],
        description: "The sum register picks up a.",
        codeLineNumber: 3,
        layout: "array",
        meta: metaFor("CNOT(a,sum)", gateCount, [A, SUM]),
    };
    step += 1;

    applyCNOT(state, B, SUM);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [B, SUM]),
        edges: [],
        description: "The sum register picks up b, so it now holds a xor b.",
        codeLineNumber: 3,
        layout: "array",
        meta: metaFor("CNOT(b,sum)", gateCount, [B, SUM]),
    };
    step += 1;

    applyCNOT(state, CIN, SUM);
    gateCount += 1;
    yield {
        stepNumber: step,
        entities: makeBars(state, [CIN, SUM]),
        edges: [],
        description: "The last CNOT adds the carry-in, giving sum = a xor b xor cin.",
        codeLineNumber: 3,
        layout: "array",
        meta: metaFor("CNOT(cin,sum)", gateCount, [CIN, SUM]),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(state, [COUT, SUM]),
        edges: [],
        description: `The output registers hold carry-out and sum; the state has norm ${state.reduce((total, amplitude) => total + amplitude * amplitude, 0).toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: metaFor("read", gateCount, [COUT, SUM]),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(state, []),
        edges: [],
        description: `Done: the ${gateCount}-gate circuit maps |a,b,cin,0,0,0> to |a,b,cin,0,carry-out,sum> for every basis input.`,
        codeLineNumber: 6,
        layout: "array",
        meta: metaFor("done", gateCount, []),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A classical full adder is a small tangle of AND, OR, and XOR gates. To make it reversible, keep every input, write the answer into fresh output qubits, and clean up any temporary work space. The carry-out is the majority of the three input bits, and the sum is their parity. Running the same circuit on a superposition computes all eight input cases at once.",
        invariants: [
            "The state vector keeps unit norm after every gate.",
            "The circuit is a permutation of basis states, so amplitudes are only moved or mixed by Hadamards.",
            "The temporary parity qubit returns to zero, so no garbage is left entangled with the answer.",
        ],
        correctness:
            "The two CNOTs set the temporary to a xor b. The Toffoli on a and b writes a AND b into carry-out, and the Toffoli controlled by carry-in and the temporary adds carry-in AND (a xor b), which makes carry-out the majority of the three inputs. The two CNOTs then undo the temporary, and the three sum CNOTs write the parity a xor b xor carry-in. Because every step is reversible and the ancilla is restored, the mapping on basis states is exactly the classical full adder, and linearity extends it to superpositions.",
        complexityRationale:
            "A gate on q qubits touches all 2^q amplitudes once, so each gate is O(2^q) and the ten gates of the circuit are O(2^q) overall. The state vector itself needs 2^q amplitudes, which is the space bound.",
        uses: [
            "The carry stage inside quantum ripple-carry and modular adders",
            "Teaching reversible arithmetic and ancilla cleanup",
            "A building block for arithmetic in Shor's algorithm and Grover-based search",
        ],
        references: [
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 4",
            "Cuccaro et al., A New Quantum Ripple-Carry Addition Circuit, 2004",
            "Vedral, Barenco, and Ekert, Quantum Networks for Elementary Arithmetic Operations, 1996",
        ],
        workedExample:
            "For a=1, b=1, and carry-in=0 the majority is 1 and the parity is 0, so carry-out=1 and sum=0. For a=1, b=0, carry-in=1 the majority is 1 and the parity is 0 as well, which shows that sum alone cannot distinguish the two cases but sum together with carry-out can.",
    },
    id: "quantum-full-adder",
    name: "Quantum Full Adder",
    category: "quantum",
    complexity: { time: "O(2^q)", space: "O(2^q)" },
    defaultInput: { superpose: true, a: 0, b: 0, cin: 0 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the input, carry, and sum qubits",
        "put the input registers into a uniform superposition",
        "compute the carry-out with two Toffoli gates",
        "write the sum bit with three controlled flips",
        "uncompute the temporary parity qubit",
        "read the sum and carry-out registers",
        "done: report the amplitudes and the classical truth table",
    ],
};

export default module;
