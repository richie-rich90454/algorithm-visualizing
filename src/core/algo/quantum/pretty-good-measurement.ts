/**
 * pretty-good-measurement.ts - The Pretty-Good Measurement for Qubit State Discrimination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a family of quantum states with prior probabilities, the pretty-good
 * measurement is the standard near-optimal way to guess which state was
 * prepared. It forms the prior-weighted mixture rho, takes its inverse square
 * root, and assigns state i the operator p_i * rho^(-1/2) |i><i| rho^(-1/2).
 * The success probability is the sum over i of p_i times the overlap of that
 * operator with state i. For two states it is exactly the Helstrom-optimal
 * measurement, and for more states it is within a small factor of optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k qubit states, each a constant-size 2x2 operation
 *   Space: O(k) for the per-state operators and probabilities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per state, its height the success contribution computed so far.
 *   - The state being processed is highlighted; the final probabilities are
 *     green.
 *   - The metadata carries the mixture, its inverse square root, and the
 *     pretty-good operators.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vec2 = [number, number];
type Mat2 = [[number, number], [number, number]];

/** Unit vector at an angle in radians. */
function direction(angle: number): Vec2 {
    return [Math.cos(angle), Math.sin(angle)];
}

/** Outer product of a vector with itself. */
function projector(v: Vec2): Mat2 {
    return [
        [v[0] * v[0], v[0] * v[1]],
        [v[1] * v[0], v[1] * v[1]],
    ];
}

/** Add two matrices entrywise. */
function add(a: Mat2, b: Mat2): Mat2 {
    return [
        [a[0][0] + b[0][0], a[0][1] + b[0][1]],
        [a[1][0] + b[1][0], a[1][1] + b[1][1]],
    ];
}

/** Scale a matrix by a scalar. */
function scale(m: Mat2, s: number): Mat2 {
    return [
        [m[0][0] * s, m[0][1] * s],
        [m[1][0] * s, m[1][1] * s],
    ];
}

/** Multiply two matrices. */
function multiply(a: Mat2, b: Mat2): Mat2 {
    return [
        [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
        [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
    ];
}

/** The quadratic form v^T m v. */
function quadratic(m: Mat2, v: Vec2): number {
    return v[0] * (m[0][0] * v[0] + m[0][1] * v[1]) + v[1] * (m[1][0] * v[0] + m[1][1] * v[1]);
}

/** Inverse square root of a 2x2 positive semidefinite matrix. */
function inverseSquareRoot(m: Mat2): Mat2 {
    const a = m[0][0];
    const b = m[0][1];
    const d = m[1][1];
    const middle = (a + d) / 2;
    const radius = Math.hypot((a - d) / 2, b);
    const high = middle + radius;
    const low = middle - radius;
    if (radius < 1e-12) {
        const single = 1 / Math.sqrt(Math.max(high, 1e-12));
        return [
            [single, 0],
            [0, single],
        ];
    }
    const raw: Vec2 = [b, high - a];
    const length = Math.hypot(raw[0], raw[1]);
    const first: Vec2 =
        length > 1e-12 ? [raw[0] / length, raw[1] / length] : a >= d ? [1, 0] : [0, 1];
    const second: Vec2 = [-first[1], first[0]];
    const one = scale(projector(first), 1 / Math.sqrt(Math.max(high, 1e-12)));
    const two =
        low > 1e-12
            ? scale(projector(second), 1 / Math.sqrt(low))
            : ([
                  [0, 0],
                  [0, 0],
              ] as Mat2);
    return add(one, two);
}

/** Parse the angles and priors, falling back to three evenly spread states. */
function parseInput(input: unknown): { angles: number[]; priors: number[] } {
    const task = (input as { angles?: unknown; priors?: unknown } | null) ?? {};
    const angles = Array.isArray(task.angles)
        ? task.angles.map((a) => (Number(a) * Math.PI) / 180)
        : [0, Math.PI / 3, (2 * Math.PI) / 3];
    const rawPriors = Array.isArray(task.priors)
        ? task.priors.map((p) => Math.max(0, Number(p) || 0))
        : angles.map(() => 1 / Math.max(1, angles.length));
    const total = rawPriors.reduce((sum, p) => sum + p, 0) || 1;
    const priors =
        rawPriors.length === angles.length
            ? rawPriors.map((p) => p / total)
            : angles.map(() => 1 / angles.length);
    const finalAngles = angles.length > 0 ? angles : [0];
    const finalPriors =
        priors.length === finalAngles.length
            ? priors
            : finalAngles.map(() => 1 / finalAngles.length);
    return { angles: finalAngles, priors: finalPriors };
}

/** Bars for the per-state success contributions. */
function makeBars(
    contributions: number[],
    active: number,
    state: EntityState = "idle",
): VisualEntity[] {
    return contributions.map((value, index) => ({
        id: `state-${index}`,
        type: "bar" as const,
        label: `${index}:${value.toFixed(4)}`,
        value,
        state: index === active ? (state === "idle" ? "comparing" : state) : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The pretty-good measurement generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { angles, priors } = parseInput(input);
    const vectors = angles.map(direction);
    const count = vectors.length;
    const contributions = Array.from({ length: count }, () => 0);
    let mixture: Mat2 = [
        [0, 0],
        [0, 0],
    ];
    let root: Mat2 = [
        [0, 0],
        [0, 0],
    ];
    const operators: Mat2[] = [];
    let step = 0;

    const frame = (
        active: number,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[] | number[][]>,
        state: EntityState = "idle",
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(contributions, active, state),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            angles: angles.map((a) => Math.round(((a * 180) / Math.PI) * 1e6) / 1e6),
            priors,
            mixture: [mixture[0][0], mixture[0][1], mixture[1][0], mixture[1][1]],
            root: [root[0][0], root[0][1], root[1][0], root[1][1]],
            contributions: [...contributions],
            total: contributions.reduce((sum, value) => sum + value, 0),
            baseline: Math.max(...priors),
            ...meta,
        },
    });

    yield frame(
        -1,
        `Starting with a zero mixture over ${count} states with priors ${priors.map((p) => p.toFixed(3)).join(", ")}.`,
        0,
        {
            phase: "setup",
        },
    );
    step += 1;

    for (let i = 0; i < count; i += 1) {
        mixture = add(mixture, scale(projector(vectors[i]!), priors[i]!));
        yield frame(
            i,
            `Adding prior ${priors[i]!.toFixed(4)} times the projector of state ${i} to the mixture.`,
            1,
            {
                phase: "mixture",
                state: i,
            },
        );
        step += 1;
    }

    root = inverseSquareRoot(mixture);
    yield frame(
        -1,
        `The inverse square root of the mixture has diagonal ${root[0][0].toFixed(4)} and ${root[1][1].toFixed(4)}.`,
        2,
        {
            phase: "root",
        },
    );
    step += 1;

    for (let i = 0; i < count; i += 1) {
        const operator = scale(multiply(multiply(root, projector(vectors[i]!)), root), priors[i]!);
        operators.push(operator);
        yield frame(i, `Forming the pretty-good operator for state ${i} from the root.`, 3, {
            phase: "operator",
            state: i,
            operator: [operator[0][0], operator[0][1], operator[1][0], operator[1][1]],
        });
        step += 1;

        contributions[i] = priors[i]! * quadratic(operator, vectors[i]!);
        yield frame(
            i,
            `Weighting by the prior and overlapping with state ${i} gives ${contributions[i]!.toFixed(6)}.`,
            4,
            {
                phase: "weight",
                state: i,
            },
        );
        step += 1;
    }

    const total = contributions.reduce((sum, value) => sum + value, 0);
    yield frame(
        -1,
        `Summing the contributions gives a success probability of ${total.toFixed(6)}.`,
        5,
        {
            phase: "total",
            total,
            operators: operators.map((m) => [m[0][0], m[0][1], m[1][0], m[1][1]]),
        },
    );
    step += 1;

    const baseline = Math.max(...priors);
    yield frame(
        -1,
        `Done: the pretty-good measurement succeeds with probability ${total.toFixed(6)}, versus ${baseline.toFixed(6)} for always guessing the most likely state.`,
        6,
        { phase: "done", total, baseline },
        "sorted",
    );
}

/** The pretty-good measurement module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When several quantum states could have produced the system, a good measurement should give the most likely state the largest share of its outcome while still leaving room for the others. The pretty-good measurement does exactly that by rescaling the whole space so that the average state becomes uniform, then projecting onto each state in that rescaled space and weighting by its prior.",
        invariants: [
            "The mixture is the prior-weighted sum of the state projectors and has trace one.",
            "Each pretty-good operator is positive semidefinite and proportional to a prior.",
            "The success probability never exceeds one and is at least the best single-guess prior for two states.",
        ],
        correctness:
            "Write rho for the mixture and G for its inverse square root. The operator for state i is Lambda_i = p_i G |i><i| G, so Lambda_i is positive and its overlap with state i is p_i times the square of <i|G|i>. Summing p_i times that overlap counts each state's prior-weighted chance of being identified. For two states the operators reduce to the Helstrom measurement, which maximizes the average success probability, so the sum is exactly optimal there; for more states the same construction is the standard closed-form approximation.",
        complexityRationale:
            "Every state needs a constant number of 2x2 matrix products, and the inverse square root costs a constant amount of arithmetic, so the work and storage are linear in the number of states.",
        uses: [
            "Quantum state discrimination in communication receivers",
            "Benchmarking near-optimal measurements for qubit experiments",
            "A building block for semidefinite relaxations in quantum information",
        ],
        references: [
            "Holevo, Statistical Decision Theory for Quantum Systems, 1973",
            "Hausladen and Wootters, A Pretty Good Measurement for Distinguishing Quantum States, 1994",
            "Watrous, The Theory of Quantum Information, Chapter 3",
        ],
        workedExample:
            "Three equally likely states at 0, 60, and 120 degrees have a mixture of half the identity, so the inverse square root is sqrt(2) times the identity. Each operator is then (1/3)*2 times its projector, and each state contributes 2/9, for a total of 2/3. Always guessing one state would succeed only 1/3 of the time.",
    },
    id: "pretty-good-measurement",
    name: "Pretty-Good Measurement",
    category: "quantum",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: { angles: [0, 60, 120], priors: [1 / 3, 1 / 3, 1 / 3] },
    visualType: "array",
    run,
    pseudocode: [
        "start with a zero mixture matrix",
        "for each state, add its prior times the outer product of the state",
        "compute the inverse square root of the mixture",
        "for each state, form its pretty-good operator from that root",
        "weight the operator by the prior and the state",
        "sum the success probabilities over all states",
        "done: report the total success probability",
    ],
};

export default module;
