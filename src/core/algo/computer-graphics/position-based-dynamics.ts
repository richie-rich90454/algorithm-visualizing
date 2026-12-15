/**
 * position-based-dynamics.ts - Position-Based Dynamics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Position-based dynamics (PBD) simulates particles by moving their positions
 * first and fixing the violated constraints afterward, instead of computing
 * forces and integrating them. One time step predicts each free particle with
 * an explicit velocity update, then a Gauss-Seidel sweep projects every
 * distance constraint back to its rest length:
 *
 *   delta     = p_j - p_i
 *   correction = (|delta| - rest) / |delta|
 *   p_i += correction * delta * w_i / (w_i + w_j)
 *   p_j -= correction * delta * w_j / (w_i + w_j)
 *
 * where w is the inverse mass, zero for pinned particles. Repeating the sweep
 * converges to a configuration that satisfies the constraints, and the final
 * displacement divided by the time step gives the new velocity. The method is
 * unconditionally stable for stiff cloth, rope, and soft-body models.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * iterations * constraints)
 *   Space: O(particles + constraints) for the state and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per particle at its current position; pinned nodes are PINK
 *     (pivot), the particle being moved is YELLOW (comparing).
 *   - One edge per constraint, labeled with its rest length; the constraint
 *     being projected is YELLOW (comparing).
 *   - meta carries every current constraint length and the rest lengths.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    points?: Array<[number, number]>;
    pinned?: number[];
    constraints?: Array<[number, number]>;
    iterations?: number;
    steps?: number;
    gravity?: number;
    dt?: number;
}

const DEFAULT_POINTS: Array<[number, number]> = [
    [120, 60],
    [200, 60],
    [280, 60],
    [360, 60],
];
const DEFAULT_CONSTRAINTS: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
];

function clampInteger(value: unknown, fallback: number, low: number, high: number): number {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(low, Math.min(high, Math.trunc(number)));
}

function normalize(input: unknown): {
    points: Array<[number, number]>;
    pinned: Set<number>;
    constraints: Array<[number, number]>;
    iterations: number;
    steps: number;
    gravity: number;
    dt: number;
} {
    const task = (input as Task | null) ?? {};
    const rawPoints = Array.isArray(task.points) ? task.points : [];
    const points: Array<[number, number]> = [];
    for (const entry of rawPoints) {
        if (!Array.isArray(entry)) continue;
        const x = Number(entry[0]);
        const y = Number(entry[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]);
        if (points.length >= 8) break;
    }
    const finalPoints = points.length >= 2 ? points : DEFAULT_POINTS.map((point) => [...point] as [number, number]);

    const pinned = new Set<number>();
    if (Array.isArray(task.pinned)) {
        for (const entry of task.pinned) {
            const index = Math.trunc(Number(entry));
            if (Number.isInteger(index) && index >= 0 && index < finalPoints.length) pinned.add(index);
        }
    }

    const rawConstraints = Array.isArray(task.constraints) ? task.constraints : [];
    const constraints: Array<[number, number]> = [];
    for (const entry of rawConstraints) {
        if (!Array.isArray(entry)) continue;
        const a = Math.trunc(Number(entry[0]));
        const b = Math.trunc(Number(entry[1]));
        if (a === b) continue;
        if (!Number.isInteger(a) || !Number.isInteger(b)) continue;
        if (a < 0 || b < 0 || a >= finalPoints.length || b >= finalPoints.length) continue;
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        if (constraints.some(([x, y]) => (x < y ? `${x}-${y}` : `${y}-${x}`) === key)) continue;
        constraints.push([a, b]);
        if (constraints.length >= 12) break;
    }
    const finalConstraints =
        constraints.length > 0
            ? constraints
            : DEFAULT_CONSTRAINTS.filter(([a, b]) => a < finalPoints.length && b < finalPoints.length);

    const gravity = Number.isFinite(task.gravity) ? Math.max(-1000, Math.min(1000, Number(task.gravity))) : 200;
    const dt = Number.isFinite(task.dt) ? Math.max(0.001, Math.min(0.1, Number(task.dt))) : 0.02;

    return {
        points: finalPoints,
        pinned,
        constraints: finalConstraints,
        iterations: clampInteger(task.iterations, 3, 1, 12),
        steps: clampInteger(task.steps, 4, 1, 6),
        gravity,
        dt,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { points, pinned, constraints, iterations, steps, gravity, dt } = normalize(input);
    const position = points.map(([x, y]) => ({ x, y }));
    const previous = points.map(([x, y]) => ({ x, y }));
    const velocity = points.map(() => ({ x: 0, y: 0 }));
    const inverseMass = points.map((_, index) => (pinned.has(index) ? 0 : 1));
    const rest = constraints.map(([a, b]) =>
        Math.hypot(position[b]!.x - position[a]!.x, position[b]!.y - position[a]!.y),
    );

    let stepNumber = 0;
    let activeParticle = -1;
    let activeConstraint = -1;
    let phase = "setup";
    let timeStep = 0;
    let iteration = 0;

    const length = (k: number): number => {
        const [a, b] = constraints[k]!;
        return Math.hypot(position[b]!.x - position[a]!.x, position[b]!.y - position[a]!.y);
    };

    const snap = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = position.map((point, index) => {
            let state: EntityState = "idle";
            if (index === activeParticle) state = "comparing";
            else if (pinned.has(index)) state = "pivot";
            return {
                id: `p-${index}`,
                type: "node",
                label: String(index),
                value: [point.x, point.y],
                state,
                x: point.x,
                y: point.y,
                width: 0,
                height: 0,
                metadata: { x: point.x, y: point.y, pinned: pinned.has(index), inverseMass: inverseMass[index]! },
            };
        });
        const edges: VisualEdge[] = constraints.map(([a, b], k) => ({
            id: `c-${k}`,
            sourceId: `p-${a}`,
            targetId: `p-${b}`,
            label: rest[k]!.toFixed(1),
            state: k === activeConstraint ? "comparing" : "idle",
            directed: false,
        }));
        return {
            stepNumber: stepNumber++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                phase,
                timeStep,
                iteration,
                steps,
                iterations,
                gravity,
                dt,
                lengths: constraints.map((_, k) => Number(length(k).toFixed(6))),
                restLengths: rest.map((value) => Number(value.toFixed(6))),
                pinned: [...pinned].sort((a, b) => a - b),
                positionSum: position.reduce(
                    (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
                    { x: 0, y: 0 },
                ),
                ...extra,
            },
        };
    };

    yield snap(`${points.length} particle(s), ${constraints.length} constraint(s), ${iterations} iteration(s), ${steps} step(s).`, 0);

    for (timeStep = 1; timeStep <= steps; timeStep += 1) {
        phase = "predict";
        yield snap(`Time step ${timeStep} of ${steps}.`, 1);
        for (let index = 0; index < points.length; index += 1) {
            previous[index] = { ...position[index]! };
            if (inverseMass[index] === 0) continue;
            velocity[index]!.y += gravity * dt;
            position[index]!.x += velocity[index]!.x * dt;
            position[index]!.y += velocity[index]!.y * dt;
        }
        yield snap(`Applied gravity and predicted every free particle by velocity times ${dt}.`, 2);

        for (iteration = 1; iteration <= iterations; iteration += 1) {
            phase = "solve";
            yield snap(`Solver iteration ${iteration} of ${iterations}.`, 3);
            for (let k = 0; k < constraints.length; k += 1) {
                activeConstraint = k;
                const [a, b] = constraints[k]!;
                yield snap(`Project constraint ${k} between particles ${a} and ${b}.`, 4);
                const dx = position[b]!.x - position[a]!.x;
                const dy = position[b]!.y - position[a]!.y;
                const distance = Math.hypot(dx, dy);
                if (distance < 1e-9) continue;
                const correction = (distance - rest[k]!) / distance;
                yield snap(
                    `Length ${distance.toFixed(4)} versus rest ${rest[k]!.toFixed(4)}: correction ${correction.toFixed(4)}.`,
                    5,
                    { constraint: k, distance: Number(distance.toFixed(6)), correction: Number(correction.toFixed(6)) },
                );
                const total = inverseMass[a]! + inverseMass[b]!;
                if (total === 0) continue;
                const wa = inverseMass[a]! / total;
                const wb = inverseMass[b]! / total;
                position[a]!.x += correction * dx * wa;
                position[a]!.y += correction * dy * wa;
                position[b]!.x -= correction * dx * wb;
                position[b]!.y -= correction * dy * wb;
                activeParticle = b;
                yield snap(`Moved ${a} and ${b} toward each other by the weighted correction.`, 6);
                activeParticle = -1;
            }
            activeConstraint = -1;
        }

        for (let index = 0; index < points.length; index += 1) {
            if (inverseMass[index] === 0) {
                velocity[index] = { x: 0, y: 0 };
            } else {
                velocity[index] = {
                    x: (position[index]!.x - previous[index]!.x) / dt,
                    y: (position[index]!.y - previous[index]!.y) / dt,
                };
            }
        }
        yield snap(`Derived the new velocities from the corrected positions over ${dt}.`, 7);
    }

    phase = "done";
    yield snap(
        `Done: the worst constraint residual is ${Math.max(0, ...constraints.map((_, k) => Math.abs(length(k) - rest[k]!))).toFixed(6)}.`,
        8,
    );
}

const module: AlgorithmModule = {
    id: "position-based-dynamics",
    name: "Position-Based Dynamics",
    category: "computer-graphics",
    complexity: { time: "O(steps · iterations · constraints)", space: "O(particles + constraints)" },
    defaultInput: {
        points: DEFAULT_POINTS,
        pinned: [0],
        constraints: DEFAULT_CONSTRAINTS,
        iterations: 3,
        steps: 4,
        gravity: 200,
        dt: 0.02,
    },
    visualType: "point",
    run,
    pseudocode: [
        "input: particles with positions, pinned flags, and distance constraints",
        "for each time step",
        "apply gravity to the velocity and predict every free particle",
        "for each solver iteration",
        "for each constraint (i, j) with rest length r",
        "delta <- p_j - p_i; correction <- (|delta| - r) / |delta|",
        "move p_i and p_j toward each other, weighted by inverse mass",
        "update the velocities from the corrected positions",
        "done: the positions satisfy the constraints up to the solver tolerance",
    ],
    education: {
        intuition:
            "Instead of pushing particles with forces and hoping the integration stays stable, PBD guesses new positions and then repairs them. Each repair pulls the endpoints of an overstretched constraint together and pushes the endpoints of a compressed one apart, sharing the move according to inverse mass so heavy and pinned particles barely budge. Sweeping the constraints repeatedly is a Gauss-Seidel solve of a nonlinear system, and it is stable even when the time step is large.",
        invariants: [
            "A pinned particle never moves because its inverse mass is zero.",
            "Total momentum is unchanged by a projection when all masses are equal and no external force acts.",
            "Each projection can only reduce the squared length error of the constraint it touches.",
            "Constraint lengths approach their rest lengths as the iteration count grows.",
        ],
        correctness:
            "A projection sets the constraint length exactly to the rest value: the correction is the relative length error, and the two endpoints move by fractions of it that sum to one, so the new separation is rest plus the part cancelled by the other endpoint's move, which is zero when both are free. Gauss-Seidel sweeps are a fixed-point iteration on the system of constraint equations; the squared error is non-increasing and, for a consistent chain, converges to zero. The velocity update is the backward difference of the corrected path, which is why the scheme is called position based. The test verifies the length invariant and the momentum invariant directly.",
        complexityRationale:
            "Each iteration touches every constraint once with constant work per constraint, and there are a fixed number of iterations per time step, so a step is linear in the number of constraints. The particle and constraint arrays are the only state that grows with the input, and every frame copies them, giving O(particles + constraints) live space.",
        uses: [
            "Cloth, rope, hair, and soft-body simulation in games",
            "Interactive character secondary motion and jiggle",
            "Medical and surgical simulators that need unconditional stability",
            "Particle-based fluids with density constraints (as in XPBD)",
        ],
        references: [
            "M. Muller, B. Heidelberger, M. Hennix, J. Ratcliff, Position Based Dynamics, Journal of Visual Communication and Image Representation, 2007",
            "M. Macklin, M. Muller, N. Chentanez, XPBD: Position-Based Simulation of Compliant Constrained Dynamics, MIG 2016",
            "T. Jakobsen, Advanced Character Physics, GDC 2001",
            "K. Bender, D. Koschier, T. Deul, M. Weiler, Turbulent Fluids with Position-Based Dynamics, 2017",
        ],
        workedExample:
            "Two particles 4 apart joined by a constraint of rest length 2: the length error is 4 - 2 = 2, the correction is 2/4 = 0.5, and with equal masses each endpoint moves 0.5 * 4 * 0.5 = 1 toward the other, ending exactly 2 apart. A pinned endpoint with inverse mass zero absorbs none of the motion, so the free endpoint moves the full 2.",
    },
};

export default module;
