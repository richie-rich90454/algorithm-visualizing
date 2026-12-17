/**
 * impedance-control.ts - Cartesian Impedance Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Impedance control does not try to follow a trajectory rigidly. It makes the
 * tool behave like a spring-damper with a chosen stiffness K and damping D, so
 * it yields when it meets a force instead of fighting it. The commanded wrench
 * is a function of the pose error e = x_d - x and the tool velocity v:
 *
 *   F = K · e - D · v
 *   a = (F + F_ext - b · v) / m
 *
 * Adding a constant external force F_ext settles the tool where the spring
 * balances it, x = x_d + F_ext / K, so the steady-state offset is exactly the
 * compliance 1/K. A stiff K tracks well but pushes hard on contact; a soft K
 * gives way. That trade-off is the whole point of impedance control.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) - constant work per simulated step
 *   Space: O(steps) for the recorded trajectory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per time step, labeled with the tool position at that step.
 *   - The current step is YELLOW (comparing); earlier steps are GREEN (sorted).
 *   - meta carries the error, control force, velocity, and contact force.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    desired?: number;
    stiffness?: number;
    damping?: number;
    mass?: number;
    plantDamping?: number;
    externalForce?: number;
    initialPosition?: number;
    initialVelocity?: number;
    dt?: number;
    steps?: number;
}

const DEFAULTS = {
    desired: 1,
    stiffness: 20,
    damping: 6,
    mass: 1,
    plantDamping: 1,
    externalForce: 2,
    initialPosition: 0,
    initialVelocity: 0,
    dt: 0.1,
    steps: 16,
};

function number(value: unknown, fallback: number, min: number, max: number): number {
    return typeof value === "number" && Number.isFinite(value)
        ? Math.max(min, Math.min(max, value))
        : fallback;
}

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    return {
        desired: number(task.desired, DEFAULTS.desired, -1000, 1000),
        stiffness: number(task.stiffness, DEFAULTS.stiffness, 0.1, 1000),
        damping: number(task.damping, DEFAULTS.damping, 0, 200),
        mass: number(task.mass, DEFAULTS.mass, 0.1, 100),
        plantDamping: number(task.plantDamping, DEFAULTS.plantDamping, 0, 100),
        externalForce: number(task.externalForce, DEFAULTS.externalForce, -1000, 1000),
        initialPosition: number(task.initialPosition, DEFAULTS.initialPosition, -1000, 1000),
        initialVelocity: number(task.initialVelocity, DEFAULTS.initialVelocity, -1000, 1000),
        dt: number(task.dt, DEFAULTS.dt, 0.001, 1),
        steps: Math.max(1, Math.min(80, Math.floor(number(task.steps, DEFAULTS.steps, 1, 80)))),
    };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const {
        desired,
        stiffness,
        damping,
        mass,
        plantDamping,
        externalForce,
        initialPosition,
        initialVelocity,
        dt,
        steps,
    } = normalize(input);

    let position = initialPosition;
    let velocity = initialVelocity;
    const history: number[] = [];
    const forceHistory: number[] = [];
    let contact = 0;
    let current = -1;
    let stepNumber = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const error = desired - position;
        const entities: VisualEntity[] = Array.from({ length: steps }, (_unused, index) => {
            const value = history[index] ?? 0;
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "sorted";
            return {
                id: `step-${index}`,
                type: "bar" as const,
                label: history[index] === undefined ? "" : value.toFixed(3),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index },
            };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                desired,
                position: round6(position),
                velocity: round6(velocity),
                error: round6(error),
                contact: round6(contact),
                stiffness,
                damping,
                history: history.map(round6),
                forceHistory: forceHistory.map(round6),
                ...extra,
            },
        };
    };

    yield frame(
        `Read the desired position ${desired}, stiffness ${stiffness}, damping ${damping}, external force ${externalForce}, dt ${dt}, ${steps} step(s).`,
        0,
    );
    yield frame(`Initialize position ${position} and velocity ${velocity}.`, 1);

    for (let t = 0; t < steps; t += 1) {
        current = t;

        const error = desired - position;
        yield frame(
            `Step ${t}: pose error = ${desired} - ${position.toFixed(4)} = ${error.toFixed(4)}.`,
            2,
            {
                step: t,
                error: round6(error),
            },
        );

        const control = stiffness * error - damping * velocity;
        yield frame(
            `Control force = ${stiffness}·${error.toFixed(4)} - ${damping}·${velocity.toFixed(4)} = ${control.toFixed(4)}.`,
            2,
            { step: t, control: round6(control) },
        );

        const acceleration = (control + externalForce - plantDamping * velocity) / mass;
        yield frame(
            `Acceleration = (${control.toFixed(4)} + ${externalForce} - ${plantDamping}·${velocity.toFixed(4)}) / ${mass} = ${acceleration.toFixed(4)}.`,
            2,
            { step: t, acceleration: round6(acceleration) },
        );

        velocity += acceleration * dt;
        yield frame(`Velocity becomes ${velocity.toFixed(4)}.`, 3, {
            step: t,
            velocity: round6(velocity),
        });

        position += velocity * dt;
        yield frame(`Position becomes ${position.toFixed(4)}.`, 4, {
            step: t,
            position: round6(position),
        });

        contact = stiffness * (desired - position);
        history.push(position);
        forceHistory.push(contact);
        yield frame(
            `Record position ${position.toFixed(4)}; the spring force is ${contact.toFixed(4)}.`,
            5,
            {
                step: t,
                contact: round6(contact),
            },
        );
    }

    current = -1;
    const finalError = desired - position;
    yield frame(
        `Done: position ${position.toFixed(4)}, error ${finalError.toFixed(4)}, steady offset tends to F_ext / K = ${(externalForce / stiffness).toFixed(4)}.`,
        6,
        { finalError: round6(finalError), compliance: round6(1 / stiffness) },
    );
}

const module: AlgorithmModule = {
    id: "impedance-control",
    name: "Cartesian Impedance Control",
    category: "robotics",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "read the desired pose, stiffness K, damping D, plant, external force, dt, and steps",
        "for each time step t",
        "error <- desired position - position; control force <- K · error - D · velocity; acceleration <- (control force + external force - plant damping · velocity) / plant mass",
        "velocity <- velocity + acceleration · dt",
        "position <- position + velocity · dt",
        "record the position and the spring force",
        "done: report the final error and the steady-state offset",
    ],
    education: {
        intuition:
            "A position controller that is too stiff shatters what it touches; one that is too soft never gets there. Impedance control picks the middle ground by prescribing how the tool should push back: a spring toward the target plus a damper that bleeds off speed. When a force appears, the tool settles where the spring and the force balance, so the offset is a designed compliance rather than an accident.",
        invariants: [
            "The control force is exactly K·e - D·v at every step.",
            "With no external force and positive gains, the error decreases toward zero.",
            "With a constant external force, the equilibrium offset is F_ext / K.",
            "The velocity is integrated before the position, so the position update uses the new velocity.",
        ],
        correctness:
            "The closed loop is a second-order linear system, m·x'' + (b + D)·x' + K·x = K·x_d + F_ext. Its equilibrium solves K·(x_d - x) + F_ext = 0, giving x = x_d + F_ext/K, and positive stiffness and damping place both characteristic roots in the left half-plane, so the equilibrium is stable and the tool converges to it. The discrete update is forward Euler of that system, and the recorded history is exactly its trajectory.",
        complexityRationale:
            "Each step evaluates a fixed number of arithmetic operations independent of the horizon, so the time is linear in the steps. The trajectory stores one value per step.",
        uses: [
            "Compliant manipulation and peg-in-hole assembly",
            "Safe human-robot interaction with force limits",
            "Legged and aerial robots that must absorb impacts",
            "Teaching the stiffness, damping, and inertia trade-off",
        ],
        references: [
            "N. Hogan, Impedance Control: An Approach to Manipulation, Journal of Dynamic Systems, Measurement, and Control, 1985",
            "B. Siciliano and O. Khatib, Springer Handbook of Robotics, Chapter on force control",
            "K. J. Astrom and R. M. Murray, Feedback Systems: An Introduction for Scientists and Engineers",
        ],
        workedExample:
            "With K = 20, D = 6, a unit mass, and an external force of 2, the tool converges to x = 1 + 2/20 = 1.1, an offset of 0.1. Doubling K to 40 halves the offset to 0.05 but doubles the initial control force, while doubling D only changes how fast it settles. The final recorded error approaches the predicted value as the steps grow.",
    },
};

export default module;
