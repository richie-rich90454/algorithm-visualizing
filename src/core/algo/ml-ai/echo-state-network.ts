/**
 * echo-state-network.ts - Echo State Network (Reservoir Computing)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An echo state network is a recurrent neural network whose hidden layer, the
 * reservoir, is random and never trained. Only a linear readout on top of the
 * reservoir states is fitted, here by ridge regression. The reservoir is a
 * leaky integrator of tanh units:
 *
 *   x_t = (1 - a) x_{t-1} + a tanh(W x_{t-1} + W_in u_t)
 *
 * The recurrent matrix W is rescaled to a chosen spectral radius, which keeps
 * the dynamics contractive enough that the state depends on the recent input
 * history but forgets the distant past (the echo state property). Because the
 * reservoir is fixed, training reduces to one linear least-squares solve.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T N^2 + T N + (N+1)^3) for T steps and N units
 *   Space: O(T N + N^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Reservoir units sit on a circle as nodes; the input and readout are
 *     separate nodes on either side.
 *   - Strong recurrent connections, input links, and readout links are edges.
 *   - The most active unit at each step is highlighted.
 *
 * References: Jaeger, "The Echo State Approach to Analysing and Training
 * Recurrent Neural Networks", 2001; Lukoševičius and Jaeger, "Reservoir
 * Computing for Supervised Learning", 2009.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface EsnInput {
    sequence?: number[];
    units?: number;
    spectralRadius?: number;
    leakRate?: number;
    ridge?: number;
    washout?: number;
    seed?: number;
}

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Estimate the spectral radius by power iteration. */
function spectralRadius(matrix: number[][]): number {
    const n = matrix.length;
    let vector = Array.from({ length: n }, () => 1 / Math.sqrt(n || 1));
    let estimate = 0;
    for (let iteration = 0; iteration < 100; iteration += 1) {
        const next = matrix.map((row) =>
            row.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0),
        );
        const norm = Math.sqrt(next.reduce((sum, value) => sum + value * value, 0)) || 1;
        vector = next.map((value) => value / norm);
        estimate = norm;
    }
    return estimate;
}

/** Solve A x = b by Gauss-Jordan elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] {
    const n = a.length;
    const m = a.map((row, i) => [...row, b[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = row;
        }
        const temp = m[col]!;
        m[col] = m[pivot]!;
        m[pivot] = temp;
        const pivotValue = m[col]?.[col] || 1e-12;
        for (let j = col; j <= n; j += 1) m[col]![j] = (m[col]?.[j] ?? 0) / pivotValue;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = m[row]?.[col] ?? 0;
            for (let j = col; j <= n; j += 1)
                m[row]![j] = (m[row]?.[j] ?? 0) - factor * (m[col]?.[j] ?? 0);
        }
    }
    return m.map((row) => row[n] ?? 0);
}

/** Build the graph entities for one frame. */
function makeGraph(
    units: number,
    activations: number[],
    readout: number[] | null,
    inputWeights: number[],
    reservoir: number[][],
    activeUnit: number,
    done: boolean,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const cx = 160;
    const cy = 140;
    const radius = 100;
    const entities: VisualEntity[] = [
        {
            id: "input",
            type: "node",
            label: "u",
            value: 0,
            state: "pivot",
            x: 20,
            y: cy,
            width: 0,
            height: 0,
            metadata: { kind: "input" },
        },
        {
            id: "readout",
            type: "node",
            label: "y",
            value: 0,
            state: done ? "sorted" : "unvisited",
            x: 300,
            y: cy,
            width: 0,
            height: 0,
            metadata: { kind: "readout" },
        },
    ];
    const edges: VisualEdge[] = [];
    for (let i = 0; i < units; i += 1) {
        const angle = (2 * Math.PI * i) / units;
        const magnitude = Math.abs(activations[i] ?? 0);
        const state: EntityState =
            i === activeUnit ? "active" : magnitude > 0.25 ? "visited" : "idle";
        entities.push({
            id: `unit-${i}`,
            type: "node",
            label: (activations[i] ?? 0).toFixed(2),
            value: activations[i] ?? 0,
            state,
            x: cx + radius * Math.cos(angle),
            y: cy + radius * Math.sin(angle),
            width: 0,
            height: 0,
            metadata: { index: i },
        });
        edges.push({
            id: `in-${i}`,
            sourceId: "input",
            targetId: `unit-${i}`,
            label: (inputWeights[i] ?? 0).toFixed(2),
            state: "idle",
            directed: true,
        });
        if (readout) {
            edges.push({
                id: `out-${i}`,
                sourceId: `unit-${i}`,
                targetId: "readout",
                label: (readout[i] ?? 0).toFixed(2),
                state: "path",
                directed: true,
            });
        }
    }
    for (let i = 0; i < units; i += 1) {
        for (let j = 0; j < units; j += 1) {
            const weight = reservoir[i]?.[j] ?? 0;
            if (Math.abs(weight) > 0.25) {
                edges.push({
                    id: `res-${i}-${j}`,
                    sourceId: `unit-${i}`,
                    targetId: `unit-${j}`,
                    label: weight.toFixed(2),
                    state: "idle",
                    directed: true,
                });
            }
        }
    }
    return { entities, edges };
}

/** The echo state network generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EsnInput | null) ?? {};
    const units = Math.min(24, Math.max(4, Math.floor(Number(task.units ?? 10)) || 10));
    const spectralTarget = Math.min(1.5, Math.max(0.1, Number(task.spectralRadius ?? 0.9) || 0.9));
    const leakRate = Math.min(1, Math.max(0.05, Number(task.leakRate ?? 0.3) || 0.3));
    const ridge = Math.max(1e-9, Number(task.ridge ?? 1e-3) || 1e-3);
    const washoutValue = Number(task.washout ?? 10);
    const washout = Math.max(0, Math.floor(Number.isFinite(washoutValue) ? washoutValue : 10));
    const seed = Math.floor(Number(task.seed ?? 11)) || 11;
    const rng = makeRng(seed);

    const length = Math.max(24, Math.floor(Number(task.sequence?.length ?? 0)) || 60);
    const sequence: number[] = Array.isArray(task.sequence)
        ? task.sequence.map(Number)
        : Array.from(
              { length },
              (_unused, t) => 0.6 * Math.sin(0.5 * t) + 0.3 * Math.cos(0.23 * t),
          );

    const raw: number[][] = Array.from({ length: units }, () =>
        Array.from({ length: units }, () => (rng() * 2 - 1) * (rng() < 0.3 ? 1 : 0)),
    );
    const radius = spectralRadius(raw) || 1;
    const reservoir = raw.map((row) => row.map((value) => (value / radius) * spectralTarget));
    const inputWeights = Array.from({ length: units }, () => rng() * 2 - 1);

    let state = Array.from({ length: units }, () => 0);
    const states: number[][] = [];
    const targets: number[] = [];

    const base = {
        units,
        spectralRadius: spectralTarget,
        leakRate,
        ridge,
        washout,
        seed,
        length: sequence.length,
    };

    yield {
        stepNumber: 0,
        entities: makeGraph(units, state, null, inputWeights, reservoir, -1, false).entities,
        edges: makeGraph(units, state, null, inputWeights, reservoir, -1, false).edges,
        description: `Read a sequence of ${sequence.length} values and configure ${units} reservoir units.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { ...base, t: 0, state: state.slice(), measured: 0 },
    };

    yield {
        stepNumber: 1,
        entities: makeGraph(units, state, null, inputWeights, reservoir, -1, false).entities,
        edges: makeGraph(units, state, null, inputWeights, reservoir, -1, false).edges,
        description: `Built random recurrent and input weights and rescaled W to spectral radius ${spectralTarget.toFixed(2)}.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { ...base, t: 0, state: state.slice(), measured: 0 },
    };

    let step = 2;
    for (let t = 0; t < sequence.length; t += 1) {
        const inputValue = sequence[t] ?? 0;
        const drive = reservoir.map((row, i) => {
            const recurrent = row.reduce((sum, weight, j) => sum + weight * (state[j] ?? 0), 0);
            return recurrent + (inputWeights[i] ?? 0) * inputValue;
        });
        state = state.map(
            (value, i) => (1 - leakRate) * value + leakRate * Math.tanh(drive[i] ?? 0),
        );
        let active = 0;
        for (let i = 1; i < units; i += 1) {
            if (Math.abs(state[i] ?? 0) > Math.abs(state[active] ?? 0)) active = i;
        }
        if (t >= washout && t < sequence.length - 1) {
            states.push([...state, 1]);
            targets.push(sequence[t + 1] ?? 0);
        }
        const graph = makeGraph(units, state, null, inputWeights, reservoir, active, false);
        yield {
            stepNumber: step,
            entities: graph.entities,
            edges: graph.edges,
            description: `t = ${t}: u = ${inputValue.toFixed(3)}, updated x = (1 - a) x + a tanh(W x + W_in u).`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { ...base, t, state: state.slice(), measured: states.length, inputValue },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeGraph(units, state, null, inputWeights, reservoir, -1, false).entities,
        edges: makeGraph(units, state, null, inputWeights, reservoir, -1, false).edges,
        description: `Collected ${states.length} reservoir states after the ${washout}-step washout, each with a bias term.`,
        codeLineNumber: 3,
        layout: "graph",
        meta: { ...base, t: sequence.length, state: state.slice(), measured: states.length },
    };
    step += 1;

    const dim = units + 1;
    const xtx: number[][] = Array.from({ length: dim }, () => new Array(dim).fill(0) as number[]);
    const xty: number[] = new Array(dim).fill(0) as number[];
    for (let s = 0; s < states.length; s += 1) {
        const row = states[s] ?? [];
        const target = targets[s] ?? 0;
        for (let i = 0; i < dim; i += 1) {
            xty[i] = (xty[i] ?? 0) + (row[i] ?? 0) * target;
            for (let j = 0; j < dim; j += 1)
                xtx[i]![j] = (xtx[i]?.[j] ?? 0) + (row[i] ?? 0) * (row[j] ?? 0);
        }
    }
    const regularized = xtx.map((row, i) => row.map((value, j) => value + (i === j ? ridge : 0)));
    const readout = solveLinear(regularized, xty);

    yield {
        stepNumber: step,
        entities: makeGraph(units, state, readout, inputWeights, reservoir, -1, false).entities,
        edges: makeGraph(units, state, readout, inputWeights, reservoir, -1, false).edges,
        description: `Solved the ridge readout (X^T X + ${ridge} I) w = X^T y.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: {
            ...base,
            t: sequence.length,
            state: state.slice(),
            measured: states.length,
            readout: readout.slice(),
        },
    };
    step += 1;

    const predictions = states.map((row) =>
        row.reduce((sum, value, i) => sum + value * (readout[i] ?? 0), 0),
    );
    const mse =
        predictions.reduce((sum, value, i) => sum + (value - (targets[i] ?? 0)) ** 2, 0) /
        (predictions.length || 1);

    yield {
        stepNumber: step,
        entities: makeGraph(units, state, readout, inputWeights, reservoir, -1, false).entities,
        edges: makeGraph(units, state, readout, inputWeights, reservoir, -1, false).edges,
        description: `One-step prediction error on the collected states is ${mse.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            ...base,
            t: sequence.length,
            state: state.slice(),
            measured: states.length,
            readout: readout.slice(),
            mse,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeGraph(units, state, readout, inputWeights, reservoir, -1, true).entities,
        edges: makeGraph(units, state, readout, inputWeights, reservoir, -1, true).edges,
        description: `Done: trained ${dim} readout weights on ${states.length} states with mean squared error ${mse.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            ...base,
            t: sequence.length,
            state: state.slice(),
            measured: states.length,
            readout: readout.slice(),
            mse,
            states: states.map((row) => row.slice()),
            targets: targets.slice(),
            predictions,
        },
    };
}

/** The echo state network module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of training a recurrent network end to end, give it a large random recurrent web and only train a simple output layer. The random web stirs the input history into a rich high-dimensional pattern; a linear readout then picks out whatever combination of those patterns predicts the target. The spectral radius controls how long the web remembers: below one the state settles, above one it can blow up.",
        invariants: [
            "Every reservoir activation stays in the interval from minus one to one because it is a convex blend of the previous state and a tanh value.",
            "The recurrent matrix has spectral radius equal to the configured target after rescaling.",
            "Only the readout weights change during training; the reservoir is fixed.",
        ],
        correctness:
            "With a spectral radius below one the reservoir map is a contraction, so the state is a fading function of the input history: the echo state property. For a fixed reservoir the optimal readout is the solution of a linear least-squares problem, and the ridge normal equations give exactly its regularized minimizer. The test checks bounded dynamics, the spectral radius, the normal-equation residual, and that the prediction error beats the variance of the target.",
        complexityRationale:
            "Each time step multiplies the N by N reservoir by the state, costing O(N^2), so T steps cost O(T N^2). Forming X^T X costs O(T N^2) and solving the (N+1) by (N+1) system costs O(N^3). Storing the states is O(T N) and the reservoir O(N^2).",
        uses: [
            "Fast training of recurrent models on time series",
            "Chaotic system prediction and control",
            "Neuromorphic and physical reservoir computing hardware",
        ],
        references: [
            "Jaeger, The Echo State Approach to Analysing and Training Recurrent Neural Networks, 2001",
            "Lukoševičius and Jaeger, Reservoir Computing for Supervised Learning, 2009",
        ],
        workedExample:
            "A sum of two slow sinusoids drives a ten-unit reservoir with spectral radius 0.9 and leak rate 0.3. After ten warm-up steps the states are recorded and a ridge readout is fitted to predict the next value. The readout error is far below the variance of the signal, showing that the fixed reservoir already separates the relevant histories.",
    },
    id: "echo-state-network",
    name: "Echo State Network",
    category: "ml-ai",
    complexity: { time: "O(T N^2 + (N+1)^3)", space: "O(T N + N^2)" },
    defaultInput: {
        units: 10,
        spectralRadius: 0.9,
        leakRate: 0.3,
        ridge: 0.001,
        washout: 10,
        seed: 11,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the sequence, the reservoir size, the seed, and the ridge penalty",
        "build input and recurrent weights, then scale W to the target spectral radius",
        "for each time step: x = (1 - a) x + a tanh(W x + W_in u)",
        "collect the reservoir states after the washout period, with a bias term",
        "solve the ridge readout (X^T X + lambda I) w = X^T y",
        "predict the target from each state and compute the mean squared error",
        "done: report the readout weights and the error",
    ],
};

export default module;
