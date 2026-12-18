/**
 * sliding-mode-control.ts - Sliding Mode Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sliding mode control first steers the error onto a surface and then keeps it
 * there. For a double integrator with position x and velocity v, the error is
 * e = setpoint - x and its derivative is edot = -v. The sliding surface
 *
 *   s = edot + lambda·e
 *
 * is zero exactly when the error decays like exp(-lambda·t). The control
 *
 *   u = lambda·edot + k·sat(s / phi)
 *
 * combines the equivalent term lambda·edot with a reaching term that switches
 * sign with s. The saturation function sat replaces the discontinuous sign so
 * the state does not chatter across the surface: inside the boundary layer
 * |s| <= phi the control is linear in s, outside it is the constant k.
 *
 * The plant is the unit-mass double integrator a = u, integrated explicitly:
 * v <- v + u·dt and x <- x + v·dt.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) - constant work per step
 *   Space: O(steps) for the recorded trajectory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per time step, labeled with the position reached at that step.
 *   - The current step is YELLOW (comparing); earlier steps are GREEN (sorted).
 *   - meta carries the error, surface value, control, and full history.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Inside the boundary layer the control is continuous in the state.
 *   - The control magnitude is at most lambda·|edot| + k.
 *   - Once |s| <= phi the surface value stays small for a stable gain choice.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    setpoint: number;
    lambda: number;
    gain: number;
    boundary: number;
    dt: number;
    steps: number;
    initialPosition: number;
    initialVelocity: number;
}

const DEFAULTS: Task = {
    setpoint: 10,
    lambda: 1.5,
    gain: 4,
    boundary: 1.5,
    dt: 0.05,
    steps: 24,
    initialPosition: 0,
    initialVelocity: 0,
};

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const number = (value: unknown, fallback: number, low: number, high: number): number =>
        typeof value === "number" && Number.isFinite(value) ? clamp(value, low, high) : fallback;
    return {
        setpoint: number(task.setpoint, DEFAULTS.setpoint, -100, 100),
        lambda: number(task.lambda, DEFAULTS.lambda, 0.01, 10),
        gain: number(task.gain, DEFAULTS.gain, 0, 50),
        boundary: number(task.boundary, DEFAULTS.boundary, 0.01, 5),
        dt: number(task.dt, DEFAULTS.dt, 0.001, 0.5),
        steps: Math.round(number(task.steps, DEFAULTS.steps, 1, 40)),
        initialPosition: number(task.initialPosition, DEFAULTS.initialPosition, -100, 100),
        initialVelocity: number(task.initialVelocity, DEFAULTS.initialVelocity, -100, 100),
    };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { setpoint, lambda, gain, boundary, dt, steps, initialPosition, initialVelocity } =
        normalize(input);
    let position = initialPosition;
    let velocity = initialVelocity;
    const history: number[] = [];
    const errors: number[] = [];
    const surfaces: number[] = [];
    const controls: number[] = [];
    let reachingStep = -1;
    let current = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: steps }, (_, index) => {
            const value = history[index];
            const known = value !== undefined;
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (known) state = "sorted";
            return {
                id: `step-${index}`,
                type: "bar",
                label: known ? value!.toFixed(2) : "",
                value: known ? value! : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: known ? Math.abs(value!) : 0,
                metadata: { index, position: known ? round6(value!) : 0 },
            };
        });
        const error = setpoint - position;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                setpoint,
                lambda,
                gain,
                boundary,
                dt,
                position: round6(position),
                velocity: round6(velocity),
                error: round6(error),
                history: history.map(round6),
                errors: errors.map(round6),
                surfaces: surfaces.map(round6),
                controls: controls.map(round6),
                reachingStep,
                ...extra,
            },
        };
    };

    yield frame(
        `Read setpoint ${setpoint}, lambda ${lambda}, gain ${gain}, boundary ${boundary}, dt ${dt}, ${steps} step(s).`,
        0,
    );
    yield frame(
        `Initialize position ${position}, velocity ${velocity}, so the error is ${(setpoint - position).toFixed(3)}.`,
        1,
    );

    for (let t = 0; t < steps; t += 1) {
        current = t;
        yield frame(`Step ${t}: begin the control update.`, 2);

        const error = setpoint - position;
        const errorDot = -velocity;
        errors.push(error);
        yield frame(
            `Error e = ${setpoint} - ${position.toFixed(4)} = ${error.toFixed(4)} and edot = -v = ${errorDot.toFixed(4)}.`,
            2,
            {
                step: t,
                error: round6(error),
            },
        );

        const surface = errorDot + lambda * error;
        surfaces.push(surface);
        yield frame(`Surface s = edot + ${lambda}·e = ${surface.toFixed(4)}.`, 2, {
            step: t,
            surface: round6(surface),
        });

        const saturated = clamp(surface / boundary, -1, 1);
        yield frame(
            `Saturation sat(s/phi) = sat(${surface.toFixed(4)} / ${boundary}) = ${saturated.toFixed(4)}.`,
            3,
            {
                step: t,
                saturated: round6(saturated),
            },
        );

        const control = lambda * errorDot + gain * saturated;
        controls.push(control);
        yield frame(
            `Control u = ${lambda}·${errorDot.toFixed(4)} + ${gain}·${saturated.toFixed(4)} = ${control.toFixed(4)}.`,
            4,
            {
                step: t,
                control: round6(control),
            },
        );

        velocity += control * dt;
        position += velocity * dt;
        history.push(position);
        if (reachingStep < 0 && Math.abs(surface) <= boundary) reachingStep = t;
        yield frame(
            `Plant: v = ${velocity.toFixed(4)}, x = ${position.toFixed(4)} after dt ${dt}.`,
            5,
            {
                step: t,
                position: round6(position),
                velocity: round6(velocity),
            },
        );
    }

    current = -1;
    const settledError = Math.abs(setpoint - position);
    yield frame(
        `Done: position ${position.toFixed(4)}, settled error ${settledError.toFixed(4)}, reaching step ${reachingStep < 0 ? "none" : reachingStep}.`,
        6,
        { settledError: round6(settledError) },
    );
    yield frame(
        `The sliding surface kept |s| below ${boundary} after step ${reachingStep < 0 ? "never" : reachingStep}.`,
        7,
        {
            inBoundary: reachingStep >= 0,
            settledError: round6(settledError),
            reachingStep,
        },
    );
}

const module: AlgorithmModule = {
    id: "sliding-mode-control",
    name: "Sliding Mode Control",
    category: "robotics",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "read setpoint, lambda, gain k, boundary phi, dt, and the number of steps",
        "initialize position x and velocity v",
        "for each time step t;   error e <- setpoint - x; edot <- -v;   surface s <- edot + lambda·e",
        "  saturated <- clamp(s / phi, -1, 1)",
        "  control u <- lambda·edot + k·saturated",
        "  v <- v + u·dt; x <- x + v·dt; record the step",
        "done: report the settled error and the reaching step",
        "a step reaches when |s| is at most phi",
    ],
    education: {
        intuition:
            "Instead of fighting the whole state space at once, sliding mode control picks a curve where the error decays nicely and pushes the state toward it. Once on the curve the dynamics are first order and stable, so the error shrinks on its own. The switching term is what makes the approach robust to the plant's exact parameters, and the boundary layer is what keeps it from vibrating around the target.",
        invariants: [
            "On the surface s = 0 the error satisfies edot = -lambda·e.",
            "The control magnitude is at most lambda·|edot| + k.",
            "Inside the boundary layer the control is linear in s.",
            "The recorded surface value equals edot + lambda·e at every step.",
        ],
        correctness:
            "Consider the candidate function V = s²/2. Outside the boundary layer, s·sdot = s·(lambda·edot + u - ... ) reduces with the chosen u to s·(-k·sign(s)) = -k·|s|, so V decreases at rate k·|s| and the state reaches |s| <= phi in finite time. Inside the layer, sat(s/phi) = s/phi makes the closed loop linear with eigenvalues of the error dynamics from lambda and the effective gain, which is stable for the gains used here. The explicit Euler integration is exact for the piecewise-constant control applied over each step.",
        complexityRationale:
            "Each step evaluates the error, the surface, a clamp, and the control using a fixed number of arithmetic operations, so the run is linear in the number of steps. The history, errors, surfaces, and controls each hold one entry per step.",
        uses: [
            "Robust control of robot arms and mobile robots",
            "Motor drives where the load is uncertain",
            "Quadrotor attitude control with disturbance rejection",
            "Teaching chattering and the boundary-layer remedy",
        ],
        references: [
            "V. Utkin, 'Variable Structure Systems with Sliding Modes', IEEE Transactions on Automatic Control 22 (1977)",
            "J.-J. E. Slotine and W. Li, Applied Nonlinear Control, Prentice Hall, Chapter 7",
            "H. K. Khalil, Nonlinear Systems, Chapter 14",
        ],
        workedExample:
            "Starting at position 0 with the target 10, the error is 10 and the surface is 1.5·10 = 15, far outside the boundary 0.5. The reaching term saturates to 1, so the control is about 8 and the velocity grows. As the state approaches the target the error falls, s crosses inside the layer, the control becomes proportional to s, and the approach turns smooth instead of chattering. The position history shows a fast rise followed by a gentle settle.",
    },
};

export default module;
