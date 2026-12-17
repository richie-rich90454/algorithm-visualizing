/**
 * capture-point-lipm.ts - Capture Point for the Linear Inverted Pendulum
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Model a walking robot's center of mass as an inverted pendulum of fixed
 * height z0. Its horizontal motion obeys x'' = omega^2 (x - p) with
 * omega = sqrt(g / z0), where p is the foot (zero-moment) position. The
 * capture point xi = x + v / omega is the place the foot must go for the
 * robot to come to rest: it is the divergent part of the state. Between steps
 * the equations have a closed form, and whenever xi leaves the support polygon
 * the robot takes a step that places the foot at xi, which zeroes the
 * divergence.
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
 *   - One bar per time step, labeled with the center-of-mass position.
 *   - The current step is YELLOW; past steps are GREEN.
 *   - A bar where a step was taken is PURPLE (pivot).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    com?: number;
    velocity?: number;
    foot?: number;
    omega?: number;
    halfSupport?: number;
    dt?: number;
    steps?: number;
}

const DEFAULTS = {
    com: 0,
    velocity: 1.2,
    foot: 0,
    omega: 3.5,
    halfSupport: 0.25,
    dt: 0.05,
    steps: 12,
};

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const number = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(value) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    return {
        com: number(task.com, DEFAULTS.com, -10, 10),
        velocity: number(task.velocity, DEFAULTS.velocity, -10, 10),
        foot: number(task.foot, DEFAULTS.foot, -10, 10),
        omega: number(task.omega, DEFAULTS.omega, 0.1, 20),
        halfSupport: number(task.halfSupport, DEFAULTS.halfSupport, 0, 5),
        dt: number(task.dt, DEFAULTS.dt, 0.001, 0.5),
        steps: Math.max(1, Math.min(40, Math.floor(number(task.steps, DEFAULTS.steps, 1, 40)))),
    };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { com, velocity, foot, omega, halfSupport, dt, steps } = normalize(input);

    let x = com;
    let v = velocity;
    let p = foot;
    const comHistory: number[] = [x];
    const velocityHistory: number[] = [v];
    const captureHistory: number[] = [x + v / omega];
    const footHistory: number[] = [p];
    const stepMarks: number[] = [];
    let current = 0;
    let stepNumber = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: steps }, (_unused, index) => {
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = stepMarks.includes(index) ? "pivot" : "sorted";
            const value = comHistory[index] ?? 0;
            return {
                id: `step-${index}`,
                type: "bar" as const,
                label: index < comHistory.length ? value.toFixed(3) : "",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: {
                    index,
                    capture: captureHistory[index] ?? 0,
                    foot: footHistory[index] ?? 0,
                },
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
                omega,
                halfSupport,
                com: round6(x),
                velocity: round6(v),
                capture: round6(x + v / omega),
                foot: round6(p),
                comHistory: comHistory.map(round6),
                velocityHistory: velocityHistory.map(round6),
                captureHistory: captureHistory.map(round6),
                footHistory: footHistory.map(round6),
                stepMarks: [...stepMarks],
                ...extra,
            },
        };
    };

    yield frame(
        `Start at x = ${x}, v = ${v}, foot p = ${p}, omega = ${omega}, support half-width ${halfSupport}.`,
        0,
    );
    yield frame(`Initial capture point xi = x + v / omega = ${(x + v / omega).toFixed(4)}.`, 1);

    const dtSinh = Math.sinh(omega * dt);
    const dtCosh = Math.cosh(omega * dt);

    for (let index = 0; index < steps; index += 1) {
        current = index;
        yield frame(`Step ${index}: integrate the pendulum for dt = ${dt}.`, 2);

        const nextX = p + (x - p) * dtCosh + (v / omega) * dtSinh;
        yield frame(`x <- p + (x - p) cosh + (v / omega) sinh = ${nextX.toFixed(4)}.`, 2);

        const nextV = omega * (x - p) * dtSinh + v * dtCosh;
        yield frame(`v <- omega (x - p) sinh + v cosh = ${nextV.toFixed(4)}.`, 2);

        x = nextX;
        v = nextV;
        const capture = x + v / omega;
        yield frame(`Capture point xi <- x + v / omega = ${capture.toFixed(4)}.`, 3);

        const outside = Math.abs(capture - p) > halfSupport;
        const previousFoot = p;
        if (outside) {
            p = capture;
            stepMarks.push(index);
        }
        yield frame(
            outside
                ? `xi is outside [${(previousFoot - halfSupport).toFixed(3)}, ${(previousFoot + halfSupport).toFixed(3)}], so step the foot to ${p.toFixed(4)}.`
                : `xi stays inside the support polygon around p = ${p.toFixed(4)}; no step needed.`,
            4,
            { stepped: outside },
        );

        comHistory.push(x);
        velocityHistory.push(v);
        captureHistory.push(capture);
        footHistory.push(p);
        yield frame(
            `Record x = ${x.toFixed(4)}, v = ${v.toFixed(4)}, xi = ${capture.toFixed(4)}, p = ${p.toFixed(4)}.`,
            5,
        );
    }

    current = steps;
    const finalCapture = x + v / omega;
    yield frame(
        `Done: ${stepMarks.length} step(s) taken; final xi = ${finalCapture.toFixed(4)} and foot p = ${p.toFixed(4)}.`,
        6,
        { balanced: Math.abs(finalCapture - p) <= halfSupport + 1e-9 },
    );
}

const module: AlgorithmModule = {
    id: "capture-point-lipm",
    name: "Capture Point (LIPM)",
    category: "robotics",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "read CoM x, velocity v, foot p, omega = sqrt(g / z0), dt, and horizon",
        "capture point xi <- x + v / omega",
        "for each time step;   x <- p + (x - p) cosh(omega dt) + (v / omega) sinh(omega dt);   v <- omega (x - p) sinh(omega dt) + v cosh(omega dt)",
        "  xi <- x + v / omega",
        "  if xi lies outside the support polygon, step the foot to xi",
        "  record x, v, xi, and p",
        "done: report whether the robot balanced or stepped",
    ],
    education: {
        intuition:
            "An inverted pendulum falls faster the further it leans, so the center of mass has one stable part and one runaway part. The runaway part is the capture point: where you would drift if you never moved your foot again. Putting a foot exactly there cancels the runaway and the robot settles over it. That is why a walking robot steps to its capture point when pushed.",
        invariants: [
            "The capture point satisfies xi = x + v / omega at every step.",
            "With a fixed foot, xi - p grows by a factor e^(omega dt) each step.",
            "When the foot is placed at xi, the divergent component becomes zero.",
            "The center of mass converges to the foot after a capture step.",
        ],
        correctness:
            "The LIPM is a linear system with eigenvalues +omega and -omega. Its solution from (x, v) is the closed form used in the update, which is exact for constant p over the interval. The coordinate xi = x + v / omega isolates the unstable mode because d(xi)/dt = omega (xi - p). If p equals xi then the unstable mode is zero and the stable part decays, so the robot comes to rest over the foot; if xi is outside the support polygon the foot cannot stay put without the robot falling, so stepping to xi is the minimal correction. The update is exact and the decision rule keeps |xi - p| bounded, which is the balancing invariant.",
        complexityRationale:
            "Each step does a fixed number of hyperbolic evaluations and arithmetic, so the run is linear in the horizon. Keeping the trajectory for the frames takes one entry per step, so space is linear too.",
        uses: [
            "Push recovery and step placement in bipedal walking",
            "Humanoid balance controllers built on the LIPM",
            "Teaching the divergent component of hybrid dynamics",
            "Baseline model for capture-point-based trajectory generation",
        ],
        references: [
            "Kajita, S. et al., Biped Walking Pattern Generation by using Preview Control of the Zero-Moment Point, ICRA 2003",
            "Pratt, J. et al., Capture Point: A Step toward Humanoid Push Recovery, Humanoids 2006",
            "Hof, A., The Inverted Pendulum Applied to the Study of Human Balance, Journal of Motor Behavior, 2008",
        ],
        workedExample:
            "With x = 0, v = 1.2, omega = 3.5, the capture point is 0.343. If the support polygon is only plus or minus 0.25 around the foot at 0, the capture point is outside, so the robot steps to 0.343. From there the remaining motion is stable and the center of mass drifts toward the new foot instead of falling.",
    },
};

export default module;
