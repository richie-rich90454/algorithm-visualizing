/**
 * ghz-game.ts - The GHZ Nonlocal Game (exact small state-vector model)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Three players receive bits x, y, z with x ⊕ y ⊕ z = 0 and must answer a, b, c
 * with a ⊕ b ⊕ c = x ∨ y ∨ z. Any classical strategy with shared randomness
 * wins at most three of the four possible inputs. Sharing the GHZ state
 * (|000⟩ + |111⟩)/√2 and measuring X when the input bit is 0 and Y when it is 1
 * wins all four: the measurement outcomes always have parity equal to the
 * number of Y bases, which is exactly the OR of the bits for even-parity
 * inputs.
 *
 * This is an exact simulation of the three-qubit state vector. It is a
 * teaching model, not a physical quantum computer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n) for n qubits per setting
 *   Space: O(2^n) for the amplitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Bars show the probability of each three-bit outcome.
 *   - Outcomes compatible with the required parity are green, the rest dim.
 *   - The metadata reports the setting, the win probability, and the parity.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Amplitude = [number, number];

const INV_SQRT2 = Math.SQRT1_2;

/** Apply a Hadamard gate to one qubit. */
function hadamard(state: Amplitude[], qubit: number): void {
    const bit = 1 << qubit;
    for (let i = 0; i < state.length; i += 1) {
        if (i & bit) continue;
        const j = i | bit;
        const [a0, a1] = state[i]!;
        const [b0, b1] = state[j]!;
        state[i] = [(a0 + b0) * INV_SQRT2, (a1 + b1) * INV_SQRT2];
        state[j] = [(a0 - b0) * INV_SQRT2, (a1 - b1) * INV_SQRT2];
    }
}

/** Multiply by the phase -i on every basis state where the qubit is one. */
function phaseMinusI(state: Amplitude[], qubit: number): void {
    const bit = 1 << qubit;
    for (let i = 0; i < state.length; i += 1) {
        if (i & bit) {
            const [re, im] = state[i]!;
            state[i] = [im, -re];
        }
    }
}

/** Rotate one qubit into the X basis (bit 0) or the Y basis (bit 1). */
function rotateToBasis(state: Amplitude[], qubit: number, basisBit: number): void {
    if (basisBit === 1) phaseMinusI(state, qubit);
    hadamard(state, qubit);
}

/** Probability of each basis state. */
function probabilities(state: Amplitude[]): number[] {
    return state.map(([re, im]) => re * re + im * im);
}

function parity(value: number): number {
    let bits = value;
    let count = 0;
    while (bits > 0) {
        count ^= bits & 1;
        bits >>= 1;
    }
    return count;
}

/** Bars for the outcome distribution with the required parity highlighted. */
function makeBars(
    distribution: number[],
    requiredParity: number,
    measured: boolean,
): VisualEntity[] {
    return distribution.map((probability, index) => {
        let state: EntityState = "idle";
        if (measured) {
            state = parity(index) === requiredParity ? "sorted" : "unvisited";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: probability.toFixed(3),
            value: probability,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, basis: index.toString(2).padStart(3, "0"), parity: parity(index) },
        };
    });
}

/** The GHZ game generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { settings?: number[][] } | null) ?? {};
    const settings =
        Array.isArray(task.settings) && task.settings.length > 0
            ? task.settings
                  .map(
                      (entry) =>
                          [
                              Number(entry[0] ?? 0) & 1,
                              Number(entry[1] ?? 0) & 1,
                              Number(entry[2] ?? 0) & 1,
                          ] as [number, number, number],
                  )
                  .filter(([x, y, z]) => (x ^ y ^ z) === 0)
            : ([
                  [0, 0, 0],
                  [0, 1, 1],
                  [1, 0, 1],
                  [1, 1, 0],
              ] as Array<[number, number, number]>);

    const ghz: Amplitude[] = Array.from({ length: 8 }, () => [0, 0] as Amplitude);
    ghz[0] = [INV_SQRT2, 0];
    ghz[7] = [INV_SQRT2, 0];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(probabilities(ghz), -1, false),
        edges: [],
        description:
            "Prepare the GHZ state (|000⟩ + |111⟩)/√2: outcomes 000 and 111 each have probability one half.",
        codeLineNumber: 0,
        layout: "array",
        meta: { stage: "prepare", distribution: probabilities(ghz) },
    };
    step += 1;

    const results: Array<{ setting: [number, number, number]; winProbability: number }> = [];
    for (const setting of settings) {
        const [x, y, z] = setting;
        const k = x + y + z;
        const expectedParity = (k >> 1) & 1;
        const requiredParity = (x | y | z) & 1;

        yield {
            stepNumber: step,
            entities: makeBars(probabilities(ghz), requiredParity, false),
            edges: [],
            description: `Input (x, y, z) = (${x}, ${y}, ${z}) with x ⊕ y ⊕ z = 0; the players must output a ⊕ b ⊕ c = ${x | y | z}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { stage: "setting", setting, requiredParity, k },
        };
        step += 1;

        const state: Amplitude[] = ghz.map(([re, im]) => [re, im] as Amplitude);
        rotateToBasis(state, 0, x);
        rotateToBasis(state, 1, y);
        rotateToBasis(state, 2, z);
        const distribution = probabilities(state);
        yield {
            stepNumber: step,
            entities: makeBars(distribution, requiredParity, false),
            edges: [],
            description: `Rotate qubit 0 into the ${x === 0 ? "X" : "Y"} basis, qubit 1 into the ${y === 0 ? "X" : "Y"} basis, and qubit 2 into the ${z === 0 ? "X" : "Y"} basis.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { stage: "rotate", setting, distribution, expectedParity },
        };
        step += 1;

        const winProbability = distribution.reduce(
            (sum, probability, index) =>
                parity(index) === requiredParity ? sum + probability : sum,
            0,
        );
        results.push({ setting, winProbability });
        yield {
            stepNumber: step,
            entities: makeBars(distribution, requiredParity, true),
            meta: { stage: "test", setting, distribution, winProbability, requiredParity },
            edges: [],
            description: `Outcomes have parity ${expectedParity} with certainty, so the win condition ${requiredParity === expectedParity ? "holds" : "fails"}; win probability ${winProbability.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "array",
        };
        step += 1;
    }

    const average =
        results.reduce((sum, result) => sum + result.winProbability, 0) /
        Math.max(1, results.length);
    yield {
        stepNumber: step,
        entities: makeBars(probabilities(ghz), -1, false),
        edges: [],
        description: `Done: the quantum strategy averages ${average.toFixed(3)} over the four inputs; no classical strategy exceeds 0.75.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { stage: "done", averageWinProbability: average, rounds: results.length },
    };
}

/** The GHZ game module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The GHZ game turns a logical contradiction into a measurable one. If the players were classical, the winning conditions for the four possible inputs could not all hold at once, so at least one input must fail. A shared GHZ state lets the players correlate their answers so that the parity of their outputs equals the parity demanded by the input, which is exactly the OR for the even-parity inputs.",
        invariants: [
            "The three-qubit state has unit norm throughout, so probabilities sum to one.",
            "The GHZ state is invariant under the product X⊗X⊗X, which fixes the outcome parity.",
            "Each player measures exactly one qubit in a basis chosen by that player's input bit.",
        ],
        correctness:
            "For an input with k ones, rotating k qubits by S† before the final Hadamards multiplies the |111⟩ amplitude by (-i)^k, leaving a state whose outcomes all have parity k mod 2. For even-parity inputs x ∨ y ∨ z equals k mod 2, so the required parity is always met. A classical argument: multiplying the four winning equations together forces a ⊕ b ⊕ c to equal both 0 and 1 on some input, so no deterministic strategy wins all four, and the best wins three of four.",
        complexityRationale:
            "On real hardware each round uses three single-qubit measurements and two bits of classical communication. This exact simulation holds 2^3 amplitudes and applies three single-qubit rotations per setting, so each frame costs O(2^n) for n = 3 qubits.",
        uses: [
            "Proving quantum advantage in a communication game",
            "Teaching nonlocality and the GHZ paradox",
            "Benchmarking multi-qubit entanglement",
        ],
        references: [
            "Greenberger, Horne, and Zeilinger, Going Beyond Bell's Theorem, 1989",
            "Mermin, Extreme Quantum Entanglement in a Superposition of Three Spin States, 1990",
        ],
        workedExample:
            "For input (0, 1, 1) the players measure X, Y, Y. The outcomes always have odd parity, for example 001 or 110, and the required value x ∨ y ∨ z is one, so every outcome wins. For (0, 0, 0) the parity is even and the requirement is zero, which also wins. A classical team can satisfy only three of the four inputs.",
    },
    id: "ghz-game",
    name: "GHZ Game",
    category: "quantum",
    complexity: { time: "O(2^n) simulated", space: "O(2^n) simulated" },
    defaultInput: {
        settings: [
            [0, 0, 0],
            [0, 1, 1],
            [1, 0, 1],
            [1, 1, 0],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "prepare the GHZ state (|000⟩ + |111⟩)/√2",
        "for each input (x, y, z) with x ⊕ y ⊕ z = 0",
        "  rotate each qubit into the X basis if its bit is 0, else the Y basis",
        "  read the outcome distribution and test a ⊕ b ⊕ c = x ∨ y ∨ z",
        "done: the quantum strategy wins every round; the best classical strategy wins at most 3/4",
    ],
};

export default module;
