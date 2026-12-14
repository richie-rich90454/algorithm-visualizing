/**
 * phased-lstm.ts - Phased LSTM
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Phased LSTM adds a time gate to the usual LSTM cell. A periodically oscillating
 * phase phi drives a triangular gate k that is open only during a short window
 * of each period. When k is one the cell behaves like a normal LSTM; when k is
 * zero the cell state is carried forward untouched and the hidden state freezes.
 * This lets the network decide at which rhythm to sample long sequences.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * d) for T steps and hidden width d
 *   Space: O(T * d) to store the cell and hidden states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid with one column per time step and four rows: phase, time gate,
 *     cell state, and hidden state.
 *   - The current column is active; finished columns are sorted.
 *   - The gate values are reported in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LstmWeights {
    wi: number;
    ui: number;
    bi: number;
    wf: number;
    uf: number;
    bf: number;
    wo: number;
    uo: number;
    bo: number;
    wg: number;
    ug: number;
    bg: number;
}

function sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
}

/** Triangular time gate of width rOn, peaking at rOn / 2 within the phase. */
function timeGate(phi: number, rOn: number): number {
    if (rOn <= 0) return 0;
    if (phi < rOn / 2) return (2 * phi) / rOn;
    if (phi < rOn) return 2 - (2 * phi) / rOn;
    return 0;
}

function makeCells(
    phase: Array<number | null>,
    gate: Array<number | null>,
    cell: Array<number | null>,
    hidden: Array<number | null>,
    current: number,
): VisualEntity[] {
    const rows: Array<Array<number | null>> = [phase, gate, cell, hidden];
    const names = ["phi", "k", "c", "h"];
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        for (let col = 0; col < phase.length; col += 1) {
            const value = rows[row]![col] ?? null;
            let state: EntityState = "idle";
            if (col < current) state = "sorted";
            if (col === current) state = "active";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === null ? "-" : `${names[row]} ${value.toFixed(3)}`,
                value: value ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

/** The Phased LSTM generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { xs?: number[]; tau?: number; shift?: number; rOn?: number; weights?: LstmWeights } | null
    ) ?? {};
    const xs: number[] = task.xs ?? [0.4, -0.7, 0.9, 0.2, -0.5, 0.8, -0.1, 0.6];
    const tau = typeof task.tau === "number" && task.tau > 0 ? task.tau : 4;
    const shift = typeof task.shift === "number" ? task.shift : 0.5;
    const rOn = typeof task.rOn === "number" ? Math.min(1, Math.max(0, task.rOn)) : 0.5;
    const w: LstmWeights = task.weights ?? {
        wi: 0.6, ui: -0.4, bi: 0.1,
        wf: 0.3, uf: 0.5, bf: 0.2,
        wo: -0.2, uo: 0.7, bo: 0.0,
        wg: 0.8, ug: 0.2, bg: -0.1,
    };
    const count = xs.length;
    const phase: Array<number | null> = xs.map(() => null);
    const gate: Array<number | null> = xs.map(() => null);
    const cell: Array<number | null> = xs.map(() => null);
    const hidden: Array<number | null> = xs.map(() => null);
    let c = 0;
    let h = 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(phase, gate, cell, hidden, -1),
        edges: [],
        description: `Read ${count} inputs with period ${tau}, shift ${shift}, and on ratio ${rOn}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 4, cols: count, t: -1, c, h },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(phase, gate, cell, hidden, 0),
        edges: [],
        description: "Initialize the cell state and hidden state to zero.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: 4, cols: count, t: -1, c, h },
    };
    step += 1;

    for (let t = 0; t < count; t += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(phase, gate, cell, hidden, t),
            edges: [],
            description: `Time step ${t}: advance the phase and the cell.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: 4, cols: count, t, c, h },
        };
        step += 1;

        const raw = ((t - shift) % tau + tau) % tau;
        phase[t] = raw / tau;
        yield {
            stepNumber: step,
            entities: makeCells(phase, gate, cell, hidden, t),
            edges: [],
            description: `Phase phi = ((${t} - ${shift}) mod ${tau}) / ${tau} = ${(phase[t] as number).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: 4, cols: count, t, phi: phase[t], c, h },
        };
        step += 1;

        gate[t] = timeGate(phase[t] as number, rOn);
        yield {
            stepNumber: step,
            entities: makeCells(phase, gate, cell, hidden, t),
            edges: [],
            description: `Time gate k = ${(gate[t] as number).toFixed(4)} from the triangular pulse of width ${rOn}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: 4, cols: count, t, phi: phase[t], k: gate[t], c, h },
        };
        step += 1;

        const x = xs[t] as number;
        const iGate = sigmoid(w.wi * x + w.ui * h + w.bi);
        const fGate = sigmoid(w.wf * x + w.uf * h + w.bf);
        const oGate = sigmoid(w.wo * x + w.uo * h + w.bo);
        const candidate = Math.tanh(w.wg * x + w.ug * h + w.bg);
        yield {
            stepNumber: step,
            entities: makeCells(phase, gate, cell, hidden, t),
            edges: [],
            description: `Gates: input ${iGate.toFixed(3)}, forget ${fGate.toFixed(3)}, output ${oGate.toFixed(3)}, candidate ${candidate.toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { rows: 4, cols: count, t, i: iGate, f: fGate, o: oGate, g: candidate, c, h },
        };
        step += 1;

        const k = gate[t] as number;
        c = k * (fGate * c + iGate * candidate) + (1 - k) * c;
        cell[t] = c;
        yield {
            stepNumber: step,
            entities: makeCells(phase, gate, cell, hidden, t),
            edges: [],
            description: `Cell c = k * (f * c + i * g) + (1 - k) * c = ${c.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { rows: 4, cols: count, t, k, c, h },
        };
        step += 1;

        h = oGate * Math.tanh(c);
        hidden[t] = h;
        yield {
            stepNumber: step,
            entities: makeCells(phase, gate, cell, hidden, t),
            edges: [],
            description: `Hidden h = o * tanh(c) = ${h.toFixed(4)}.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: { rows: 4, cols: count, t, c, h },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(phase, gate, cell, hidden, count),
        edges: [],
        description: `Done: hidden states [${hidden.map((value) => (value as number).toFixed(3)).join(", ")}].`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { rows: 4, cols: count, hidden: hidden.map((value) => value ?? 0), final: true },
    };
}

/** The Phased LSTM module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A long sequence does not need the same update rate everywhere. Phased LSTM gives each unit a clock: a phase sweeps around a period, and a triangular gate opens briefly each cycle. While the gate is shut the cell state is preserved, so information can survive long gaps; while it is open the unit updates like an ordinary LSTM.",
        invariants: [
            "The phase always lies in [0, 1) and advances by 1 / tau per step.",
            "The time gate lies in [0, 1] and equals zero outside the on window.",
            "When the time gate is zero the cell state is unchanged.",
        ],
        correctness:
            "The cell update is a convex combination of the ordinary LSTM candidate f*c + i*g and the previous state c, with the time gate as the mixing weight. For k = 1 it reduces to the standard LSTM recurrence; for k = 0 it reduces to the identity, so both special cases follow directly from the formula.",
        complexityRationale:
            "Each time step evaluates four affine gates and two elementwise updates, which is O(d) work for hidden width d, so the whole sequence costs O(T * d). Keeping the cell and hidden state at every step uses O(T * d) space.",
        uses: [
            "Modeling long sequences with irregular sampling rates",
            "Sensor and event streams where updates should be sparse in time",
            "Speech and physiological signals with periodic structure",
        ],
        references: [
            "Neil, Pfeiffer, and Liu, Phased LSTM: Accelerating Recurrent Network Training for Long or Event-based Sequences, 2016",
            "Hochreiter and Schmidhuber, Long Short-Term Memory, 1997",
        ],
        workedExample:
            "With period four, shift zero, and on ratio 0.5, the phase at t = 0 is 0, so the gate is 0; at t = 1 the phase is 0.25 and the gate peaks at 1. The cell updates fully at t = 1 and is carried unchanged at t = 0.",
    },
    id: "phased-lstm",
    name: "Phased LSTM",
    category: "ml-ai",
    complexity: { time: "O(T * d)", space: "O(T * d)" },
    defaultInput: {
        xs: [0.4, -0.7, 0.9, 0.2, -0.5, 0.8, -0.1, 0.6],
        tau: 4,
        shift: 0.5,
        rOn: 0.5,
        weights: {
            wi: 0.6, ui: -0.4, bi: 0.1,
            wf: 0.3, uf: 0.5, bf: 0.2,
            wo: -0.2, uo: 0.7, bo: 0.0,
            wg: 0.8, ug: 0.2, bg: -0.1,
        },
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the input sequence x, period tau, phase shift s, on ratio r, and LSTM weights",
        "initialize cell c = 0 and hidden h = 0",
        "for each time step t",
        "  phase phi = ((t - s) mod tau) / tau",
        "  time gate k = triangular pulse of width r starting at phi = 0",
        "  compute gates i, f, o, and candidate g from x[t] and h",
        "  cell c = k * (f * c + i * g) + (1 - k) * c",
        "  hidden h = o * tanh(c)",
        "report the hidden state sequence",
    ],
};

export default module;
