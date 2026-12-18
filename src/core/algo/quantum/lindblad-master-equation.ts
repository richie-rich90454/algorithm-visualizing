/**
 * lindblad-master-equation.ts - Lindblad Master Equation Solver
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Lindblad equation describes how an open quantum system evolves when it
 * is coupled to an environment:
 *
 *   d(rho)/dt = -i [H, rho] + sum_j gamma_j ( L_j rho L_j^dagger
 *                - 1/2 { L_j^dagger L_j, rho } )
 *
 * The commutator is the reversible Schrodinger part; the dissipator models
 * decay and decoherence. This module integrates a driven qubit with one
 * amplitude-damping collapse operator using fourth-order Runge-Kutta, restoring
 * Hermiticity after each step. It reports the trace, purity, populations, and
 * coherence so the audience can watch a pure state become mixed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) for a fixed 2 by 2 system
 *   Space: O(steps) for the recorded frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Four cells hold the 2 by 2 density matrix, labeled by real and
 *     imaginary parts.
 *   - Diagonal populations are green when settled; the active step is yellow.
 *   - Metadata tracks trace, purity, populations, and coherence.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LindbladInput {
    omega?: number;
    drive?: number;
    gamma?: number;
    steps?: number;
    dt?: number;
    initial?: "excited" | "ground" | "plus";
}

interface C {
    re: number;
    im: number;
}

type Matrix = C[][];

const c = (re: number, im = 0): C => ({ re, im });
const addC = (a: C, b: C): C => ({ re: a.re + b.re, im: a.im + b.im });
const subC = (a: C, b: C): C => ({ re: a.re - b.re, im: a.im - b.im });
const mulC = (a: C, b: C): C => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const scaleC = (a: C, s: number): C => ({ re: a.re * s, im: a.im * s });
const dagger = (m: Matrix): Matrix =>
    m.map((row, i) =>
        row.map((_, j) => {
            const value = m[j]?.[i] ?? c(0);
            return c(value.re, -value.im);
        }),
    );
const zero = (): Matrix => [
    [c(0), c(0)],
    [c(0), c(0)],
];
const addM = (a: Matrix, b: Matrix): Matrix =>
    a.map((row, i) => row.map((value, j) => addC(value, b[i]?.[j] ?? c(0))));
const scaleM = (a: Matrix, s: number): Matrix =>
    a.map((row) => row.map((value) => scaleC(value, s)));
const mulM = (a: Matrix, b: Matrix): Matrix => {
    const out = zero();
    for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
            let sum = c(0);
            for (let k = 0; k < 2; k += 1) {
                sum = addC(sum, mulC(a[i]?.[k] ?? c(0), b[k]?.[j] ?? c(0)));
            }
            out[i]![j] = sum;
        }
    }
    return out;
};

/** Right-hand side of the Lindblad equation for a qubit with damping. */
function derivative(rho: Matrix, hamiltonian: Matrix, gamma: number): Matrix {
    const commutator = addM(mulM(hamiltonian, rho), scaleM(mulM(rho, hamiltonian), -1));
    // -i times a complex matrix swaps real and imaginary parts with a sign.
    const unitary = commutator.map((row) => row.map((value) => c(value.im, -value.re)));

    const lower = [
        [c(0), c(1)],
        [c(0), c(0)],
    ] as Matrix;
    const lowerDagger = dagger(lower);
    const ldl = mulM(lowerDagger, lower);
    const lrl = mulM(mulM(lower, rho), lowerDagger);
    const anti = addM(mulM(ldl, rho), mulM(rho, ldl));
    const dissipator = lrl.map((row, i) =>
        row.map((value, j) => {
            const half = scaleC(anti[i]?.[j] ?? c(0), 0.5);
            return scaleC(subC(value, half), gamma);
        }),
    );

    return addM(unitary, dissipator);
}

/** One classical Runge-Kutta fourth-order step. */
function rk4(rho: Matrix, hamiltonian: Matrix, gamma: number, dt: number): Matrix {
    const k1 = derivative(rho, hamiltonian, gamma);
    const k2 = derivative(addM(rho, scaleM(k1, dt / 2)), hamiltonian, gamma);
    const k3 = derivative(addM(rho, scaleM(k2, dt / 2)), hamiltonian, gamma);
    const k4 = derivative(addM(rho, scaleM(k3, dt)), hamiltonian, gamma);
    const weighted = addM(addM(k1, scaleM(k2, 2)), addM(scaleM(k3, 2), k4));
    return addM(rho, scaleM(weighted, dt / 6));
}

function hermitize(rho: Matrix): Matrix {
    const adjoint = dagger(rho);
    return rho.map((row, i) =>
        row.map((value, j) => scaleC(addC(value, adjoint[i]?.[j] ?? c(0)), 0.5)),
    );
}

function makeCells(rho: Matrix, active: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
            const value = rho[i]?.[j] ?? c(0);
            const state: EntityState = active ? "comparing" : i === j ? "sorted" : "idle";
            entities.push({
                id: `rho-${i}-${j}`,
                type: "cell",
                label: `${value.re.toFixed(3)}${value.im >= 0 ? "+" : ""}${value.im.toFixed(3)}i`,
                value: value.re,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, real: value.re, imaginary: value.im },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LindbladInput | null) ?? {};
    const omega = typeof task.omega === "number" && Number.isFinite(task.omega) ? task.omega : 1;
    const drive = typeof task.drive === "number" && Number.isFinite(task.drive) ? task.drive : 2;
    const gamma =
        typeof task.gamma === "number" && Number.isFinite(task.gamma)
            ? Math.max(0, task.gamma)
            : 0.4;
    const steps =
        typeof task.steps === "number" ? Math.max(1, Math.min(200, Math.floor(task.steps))) : 24;
    const dt = typeof task.dt === "number" && task.dt > 0 ? task.dt : 0.05;

    const hamiltonian: Matrix = [
        [c(omega / 2), c(drive / 2)],
        [c(drive / 2), c(-omega / 2)],
    ];

    let rho: Matrix;
    if (task.initial === "ground")
        rho = [
            [c(1), c(0)],
            [c(0), c(0)],
        ];
    else if (task.initial === "plus")
        rho = [
            [c(0.5), c(0.5)],
            [c(0.5), c(0.5)],
        ];
    else
        rho = [
            [c(0), c(0)],
            [c(0), c(1)],
        ];

    const record = (step: number, value: Matrix) => {
        const trace = addC(value[0]?.[0] ?? c(0), value[1]?.[1] ?? c(0));
        const square = mulM(value, value);
        const purity = addC(square[0]?.[0] ?? c(0), square[1]?.[1] ?? c(0)).re;
        const coherence = Math.hypot(value[0]?.[1]?.re ?? 0, value[0]?.[1]?.im ?? 0);
        return {
            step,
            time: step * dt,
            trace: trace.re,
            purity,
            populations: [value[0]?.[0]?.re ?? 0, value[1]?.[1]?.re ?? 0],
            coherence,
            real: value.flatMap((row) => row.map((entry) => entry.re)),
            imaginary: value.flatMap((row) => row.map((entry) => entry.im)),
        };
    };

    yield {
        stepNumber: 0,
        entities: makeCells(rho, false),
        edges: [],
        description: "Read the Hamiltonian, collapse rate, step size, and step count.",
        codeLineNumber: 0,
        layout: "grid",
        meta: record(0, rho),
    };
    yield {
        stepNumber: 1,
        entities: makeCells(rho, false),
        edges: [],
        description: `Start from the ${task.initial ?? "excited"} state with gamma ${gamma}, ${steps} step(s) of size ${dt}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: record(0, rho),
    };

    let step = 2;
    for (let index = 0; index < steps; index += 1) {
        const k1 = derivative(rho, hamiltonian, gamma);
        yield {
            stepNumber: step,
            entities: makeCells(k1, true),
            edges: [],
            description: `Step ${index + 1}: the commutator and the dissipator give the current derivative.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                ...record(index, rho),
                derivativeReal: k1.flatMap((row) => row.map((entry) => entry.re)),
            },
        };
        step += 1;

        rho = rk4(rho, hamiltonian, gamma, dt);
        yield {
            stepNumber: step,
            entities: makeCells(rho, true),
            edges: [],
            description: `Step ${index + 1}: one fourth-order Runge-Kutta step advances the density matrix.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: record(index + 1, rho),
        };
        step += 1;

        rho = hermitize(rho);
        yield {
            stepNumber: step,
            entities: makeCells(rho, false),
            edges: [],
            description: `Step ${index + 1}: Hermitized; trace ${record(index + 1, rho).trace.toFixed(6)}, purity ${record(index + 1, rho).purity.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: record(index + 1, rho),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(rho, false),
        edges: [],
        description:
            "Done: the final density matrix is reported with its populations and coherence.",
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...record(steps, rho), done: true },
    };
}

/** The Lindblad solver module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A closed quantum system evolves unitarily, but a real qubit leaks information to its environment. The Lindblad equation adds a dissipative term that pulls the state toward the environment's steady state while the Hamiltonian keeps rotating it. Watching the off-diagonal coherence shrink shows decoherence; watching the excited population fall shows energy decay.",
        invariants: [
            "The density matrix stays Hermitian and positive semidefinite.",
            "The trace stays equal to one, so probability is conserved.",
            "Purity can only decrease under the dissipator.",
        ],
        correctness:
            "The Hamiltonian term is anti-Hermitian in the sense that -i[H,rho] preserves Hermiticity and trace, and the dissipator is a completely positive trace-preserving map generator whose trace is zero because Tr(L rho L-dagger) equals Tr(L-dagger L rho). Runge-Kutta approximates the exact flow to fourth order in dt, and the Hermitize step removes the O(dt^4) asymmetry that rounding introduces. The numerical solution therefore tracks the true solution with error O(dt^4) per step.",
        complexityRationale:
            "Each step evaluates four derivatives, each a constant number of 2 by 2 matrix products, so the work is O(steps). Storing one frame per step gives O(steps) space.",
        uses: [
            "Modeling decoherence in quantum hardware",
            "Open-system benchmarks in quantum control",
            "Teaching the difference between unitary and dissipative evolution",
        ],
        references: [
            "Lindblad, On the generators of quantum dynamical semigroups, CMP 1976",
            "Gorini, Kossakowski, and Sudarshan, Completely positive dynamical semigroups of N-level systems, JMP 1976",
            "Breuer and Petruccione, The Theory of Open Quantum Systems",
        ],
        workedExample:
            "With no Hamiltonian, starting in the excited state, and a damping rate of 0.8, the excited population follows exp(-0.8 t). After two time units it is about 0.20 and the purity has dropped from one to about 0.68, showing that the state became mixed.",
    },
    id: "lindblad-master-equation",
    name: "Lindblad Master Equation",
    category: "quantum",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { omega: 1, drive: 2, gamma: 0.4, steps: 24, dt: 0.05, initial: "excited" },
    visualType: "grid",
    run,
    pseudocode: [
        "read the Hamiltonian, collapse rate, step size, and step count",
        "initialize the density matrix from the chosen state",
        "for each step, form the commutator and dissipator derivative",
        "advance rho by one fourth-order Runge-Kutta step",
        "restore Hermiticity and record trace, purity, populations, coherence",
        "done: report the final density matrix",
    ],
};

export default module;
