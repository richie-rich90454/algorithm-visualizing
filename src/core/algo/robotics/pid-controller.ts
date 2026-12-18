/**
 * pid-controller.ts - Proportional-Integral-Derivative Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A PID controller drives a plant toward a setpoint by combining three views
 * of the error e(t) = setpoint - position(t):
 *
 *   P  = kp · e                 reacts to the present error
 *   I  = ki · ∫ e dt            removes steady-state offset
 *   D  = kd · de/dt             damps the approach
 *   u  = P + I + D
 *
 * The control u is the force applied to a mass-spring-like plant with mass m
 * and viscous damping b:
 *
 *   a = (u - b · v) / m,   v <- v + a · dt,   p <- p + v · dt
 *
 * The integral is accumulated and the derivative is taken from the previous
 * error, both scaled by the time step dt.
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
 *   - One bar per time step, labeled with the position reached at that step.
 *   - The current step is YELLOW (comparing); earlier steps are GREEN.
 *   - meta carries the error, integral, derivative, and control input.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    setpoint?: number;
    kp?: number;
    ki?: number;
    kd?: number;
    mass?: number;
    damping?: number;
    initialPosition?: number;
    initialVelocity?: number;
    dt?: number;
    steps?: number;
}

const DEFAULTS = {
    setpoint: 10,
    kp: 2,
    ki: 0.5,
    kd: 0.8,
    mass: 1,
    damping: 0.5,
    initialPosition: 0,
    initialVelocity: 0,
    dt: 0.1,
    steps: 12,
};

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const number = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(value) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    return {
        setpoint: number(task.setpoint, DEFAULTS.setpoint, -1000, 1000),
        kp: number(task.kp, DEFAULTS.kp, 0, 100),
        ki: number(task.ki, DEFAULTS.ki, 0, 100),
        kd: number(task.kd, DEFAULTS.kd, 0, 100),
        mass: number(task.mass, DEFAULTS.mass, 0.1, 100),
        damping: number(task.damping, DEFAULTS.damping, 0, 100),
        initialPosition: number(task.initialPosition, DEFAULTS.initialPosition, -1000, 1000),
        initialVelocity: number(task.initialVelocity, DEFAULTS.initialVelocity, -1000, 1000),
        dt: number(task.dt, DEFAULTS.dt, 0.001, 1),
        steps: Math.max(1, Math.min(60, Math.floor(number(task.steps, DEFAULTS.steps, 1, 60)))),
    };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { setpoint, kp, ki, kd, mass, damping, initialPosition, initialVelocity, dt, steps } =
        normalize(input);

    let position = initialPosition;
    let velocity = initialVelocity;
    let integral = 0;
    let derivativeValue = 0;
    let previousError = setpoint - position;
    const history: number[] = [];
    let current = -1;
    let stepNumber = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const error = setpoint - position;
        const entities: VisualEntity[] = Array.from({ length: steps }, (_unused, index) => {
            const value = history[index] ?? 0;
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "sorted";
            return {
                id: `step-${index}`,
                type: "bar" as const,
                label: history[index] === undefined ? "" : value.toFixed(2),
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
                setpoint,
                time: round6(Math.max(0, current) * dt),
                position: round6(position),
                velocity: round6(velocity),
                error: round6(error),
                integral: round6(integral),
                derivative: round6(derivativeValue),
                history: history.map(round6),
                ...extra,
            },
        };
    };

    yield frame(
        `Read setpoint ${setpoint}, gains (${kp}, ${ki}, ${kd}), mass ${mass}, damping ${damping}, dt ${dt}, ${steps} step(s).`,
        0,
    );

    yield frame(
        `Initialize position ${position}, velocity ${velocity}, integral 0, and previous error ${previousError}.`,
        1,
    );

    for (let t = 0; t < steps; t += 1) {
        current = t;
        yield frame(`Step ${t}: begin the control update.`, 2, { step: t });

        const error = setpoint - position;
        yield frame(`Error = ${setpoint} - ${position.toFixed(4)} = ${error.toFixed(4)}.`, 2, {
            step: t,
            error,
        });

        integral += error * dt;
        yield frame(
            `Integral = ${integral.toFixed(4)} after adding ${error.toFixed(4)} · ${dt}.`,
            2,
            {
                step: t,
                integral,
            },
        );

        const derivative = (error - previousError) / dt;
        derivativeValue = derivative;
        yield frame(
            `Derivative = (${error.toFixed(4)} - ${previousError.toFixed(4)}) / ${dt} = ${derivative.toFixed(4)}.`,
            2,
            {
                step: t,
                derivative,
            },
        );

        const control = kp * error + ki * integral + kd * derivative;
        yield frame(
            `Control = ${kp}·${error.toFixed(4)} + ${ki}·${integral.toFixed(4)} + ${kd}·${derivative.toFixed(4)} = ${control.toFixed(4)}.`,
            3,
            { step: t, control },
        );

        const acceleration = (control - damping * velocity) / mass;
        velocity += acceleration * dt;
        position += velocity * dt;
        yield frame(
            `Plant: a = (${control.toFixed(4)} - ${damping}·v) / ${mass} = ${acceleration.toFixed(4)}; v = ${velocity.toFixed(4)}, p = ${position.toFixed(4)}.`,
            4,
            { step: t, acceleration },
        );

        previousError = error;
        history.push(position);
        yield frame(`Record position ${position.toFixed(4)} at step ${t}.`, 5, { step: t });
    }

    const settledError = Math.abs(setpoint - position);
    yield frame(
        `Done: position ${position.toFixed(4)}, settled error ${settledError.toFixed(4)} after ${steps} step(s).`,
        6,
        { settledError: round6(settledError) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The proportional term pushes harder the farther you are from the target, the integral term keeps pushing while any error persists, and the derivative term brakes when the error is shrinking fast. Together they turn a dumb plant into a system that converges quickly without overshooting wildly. Too much P oscillates, too much I overshoots and winds up, too much D is sluggish and amplifies noise.",
        invariants: [
            "The control is exactly kp·e + ki·∫e + kd·de/dt at every step.",
            "The integral equals dt times the running sum of past errors.",
            "The derivative uses the previous step's error, so it is zero on the first step.",
            "With all gains zero the plant stays at its initial state.",
        ],
        correctness:
            "The update is a fixed-point iteration of the discrete closed-loop dynamics. For each step the error is computed from the current position, the three terms are combined into the control, and the plant integrates the resulting acceleration. A stable gain choice contracts the error: the proportional and derivative terms behave like a damped spring, while the integral term drives the steady-state error to zero. The recorded trajectory is exactly this iteration, so replaying it reproduces the simulated position at every step.",
        complexityRationale:
            "Each step performs a handful of arithmetic operations regardless of the horizon, so the run is linear in the number of steps. Storing the trajectory for the frames takes one entry per step.",
        uses: [
            "Motor speed and position control on robots",
            "Temperature and pressure regulation in process plants",
            "Quadrotor attitude stabilization",
            "Baseline controller compared against LQR and MPC",
        ],
        references: [
            "N. Minorsky, Directional stability of automatically steered bodies, Journal of the American Society of Naval Engineers, 1922",
            "K. J. Astrom and R. M. Murray, Feedback Systems: An Introduction for Scientists and Engineers, Chapter 11",
            "K. Ogata, Modern Control Engineering, Chapter on PID control",
        ],
        workedExample:
            "With setpoint 10, kp = 2, ki = 0.5, kd = 0.8 and a unit mass, the first step has error 10, integral 1, derivative 0, and control 20.5. The plant accelerates by 20.5, so the velocity becomes about 2.05 and the position about 0.205. The next error is smaller and the cycle repeats, converging toward the setpoint.",
    },
    id: "pid-controller",
    name: "PID Controller",
    category: "robotics",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "read the gains kp, ki, kd, the setpoint, the plant, dt, and the number of steps",
        "position <- p0; velocity <- v0; integral <- 0; previous error <- setpoint - position",
        "for each step t;   error <- setpoint - position;   integral <- integral + error · dt;   derivative <- (error - previous error) / dt",
        "  control <- kp·error + ki·integral + kd·derivative",
        "  velocity <- velocity + (control - damping · velocity) / mass · dt; position <- position + velocity · dt",
        "  previous error <- error; record the step",
        "done: report the final position and the settled error",
    ],
};

export default module;
