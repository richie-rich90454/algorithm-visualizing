/**
 * damped-least-squares-ik.ts - Damped Least-Squares Inverse Kinematics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A planar two-link arm with joint angles q = (q1, q2) reaches
 *
 *   p(q) = ( l1 cos q1 + l2 cos(q1 + q2),  l1 sin q1 + l2 sin(q1 + q2) )
 *
 * Inverse kinematics asks for q that puts p on a target t. Near
 * singularities the Jacobian J = dp/dq loses rank and its plain inverse
 * explodes, so damped least squares solves the regularized problem
 *
 *   dq = J^T (J J^T + lambda^2 I)^-1 (t - p)
 *   q  <- wrap(q + alpha dq)
 *
 * The damping lambda trades a little accuracy for a bounded step, and the
 * warm-start iteration converges for reachable targets while staying finite
 * everywhere. The loop stops when the error is below the tolerance or the
 * iteration cap is reached.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) - a constant 2x2 solve per iteration
 *   Space: O(iterations) for the recorded trajectory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Joints are nodes and links are edges in the plane, with y pointing up.
 *   - The end effector is YELLOW (comparing) and the target is PURPLE (pivot).
 *   - A dashed edge from the end effector to the target shows the error.
 *   - meta carries the angles in degrees, the error, the step dq, and the
 *     iteration number.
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
    lengths: number[];
    target: [number, number];
    initial: number[];
    damping: number;
    step: number;
    iterations: number;
    tolerance: number;
}

const DEFAULT_TASK: Task = {
    lengths: [100, 80],
    target: [120, 60],
    initial: [90, -90],
    damping: 1,
    step: 0.5,
    iterations: 20,
    tolerance: 0.5,
};

const BASE = { x: 220, y: 320 };

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const lengths = Array.isArray(task.lengths)
        ? task.lengths
              .map(Number)
              .filter((value) => Number.isFinite(value) && value > 0)
              .slice(0, 2)
        : [...DEFAULT_TASK.lengths];
    while (lengths.length < 2) lengths.push(DEFAULT_TASK.lengths[lengths.length] as number);
    const target =
        Array.isArray(task.target) && task.target.length >= 2
            ? ([Number(task.target[0]) || 0, Number(task.target[1]) || 0] as [number, number])
            : ([...DEFAULT_TASK.target] as [number, number]);
    const initial = Array.isArray(task.initial)
        ? Array.from({ length: 2 }, (_entry, i) => {
              const value = Number(task.initial?.[i]);
              return Number.isFinite(value) ? value : (DEFAULT_TASK.initial[i] as number);
          })
        : [...DEFAULT_TASK.initial];
    const number = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(value) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    return {
        lengths,
        target,
        initial,
        damping: number(task.damping, DEFAULT_TASK.damping, 0.01, 100),
        step: number(task.step, DEFAULT_TASK.step, 0.05, 1),
        iterations: Math.max(
            1,
            Math.min(40, Math.floor(number(task.iterations, DEFAULT_TASK.iterations, 1, 40))),
        ),
        tolerance: number(task.tolerance, DEFAULT_TASK.tolerance, 0.001, 50),
    };
}

function wrap(angle: number): number {
    let value = angle;
    while (value > Math.PI) value -= 2 * Math.PI;
    while (value < -Math.PI) value += 2 * Math.PI;
    return value;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const {
        lengths,
        target,
        initial,
        damping,
        step: alpha,
        iterations,
        tolerance,
    } = normalize(input);
    const [l1, l2] = lengths as [number, number];
    const q: number[] = initial.map((degrees) => wrap((degrees * Math.PI) / 180));
    const trajectory: Array<{ q: number[]; error: number }> = [];
    let iteration = 0;
    let step = 0;
    let dq: number[] = [0, 0];
    let errorVector: [number, number] = [0, 0];

    const forward = (): [number, number] => [
        l1 * Math.cos(q[0] as number) + l2 * Math.cos((q[0] as number) + (q[1] as number)),
        l1 * Math.sin(q[0] as number) + l2 * Math.sin((q[0] as number) + (q[1] as number)),
    ];
    const degrees = (): number[] => q.map((angle) => Number(((angle * 180) / Math.PI).toFixed(4)));
    const screen = (x: number, y: number): { x: number; y: number } => ({
        x: BASE.x + x,
        y: BASE.y - y,
    });

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const [ex, ey] = forward();
        const joint1 = screen(l1 * Math.cos(q[0] as number), l1 * Math.sin(q[0] as number));
        const end = screen(ex, ey);
        const goal = screen(target[0], target[1]);
        const entities: VisualEntity[] = [
            {
                id: "base",
                type: "node",
                label: "base",
                value: [0, 0],
                state: "idle",
                x: BASE.x,
                y: BASE.y,
                width: 0,
                height: 0,
                metadata: { kind: "base" },
            },
            {
                id: "joint-1",
                type: "node",
                label: "j1",
                value: [joint1.x, joint1.y],
                state: "sorted",
                x: joint1.x,
                y: joint1.y,
                width: 0,
                height: 0,
                metadata: { kind: "joint", index: 0 },
            },
            {
                id: "end",
                type: "node",
                label: "end",
                value: [end.x, end.y],
                state: "comparing",
                x: end.x,
                y: end.y,
                width: 0,
                height: 0,
                metadata: { kind: "end-effector" },
            },
            {
                id: "target",
                type: "node",
                label: "target",
                value: [goal.x, goal.y],
                state: "pivot",
                x: goal.x,
                y: goal.y,
                width: 0,
                height: 0,
                metadata: { kind: "target" },
            },
        ];
        const errorNorm = Math.hypot(target[0] - ex, target[1] - ey);
        const edges: VisualEdge[] = [
            {
                id: "link-1",
                sourceId: "base",
                targetId: "joint-1",
                label: String(l1),
                state: "path",
                directed: true,
            },
            {
                id: "link-2",
                sourceId: "joint-1",
                targetId: "end",
                label: String(l2),
                state: "path",
                directed: true,
            },
            {
                id: "error",
                sourceId: "end",
                targetId: "target",
                label: errorNorm.toFixed(2),
                state: "comparing",
                directed: false,
            },
        ];
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                iteration,
                angles: degrees(),
                endEffector: [Number(ex.toFixed(6)), Number(ey.toFixed(6))],
                target: [target[0], target[1]],
                error: [Number(errorVector[0].toFixed(6)), Number(errorVector[1].toFixed(6))],
                errorNorm: Number(errorNorm.toFixed(6)),
                dq: dq.map((value) => Number(((value * 180) / Math.PI).toFixed(6))),
                damping,
                step: alpha,
                tolerance,
                trajectory: trajectory.map((entry) => Number(entry.error.toFixed(6))),
                ...extra,
            },
        };
    };

    yield frame(
        `Read links ${l1}, ${l2}, target (${target[0]}, ${target[1]}), initial angles (${initial.join(", ")}) degrees.`,
        0,
    );
    yield frame(
        `Use damping ${damping}, step ${alpha}, at most ${iterations} iteration(s), tolerance ${tolerance}.`,
        1,
    );

    let converged = false;
    for (let t = 0; t < iterations; t += 1) {
        iteration = t;
        const [ex, ey] = forward();
        errorVector = [target[0] - ex, target[1] - ey];
        const errorNorm = Math.hypot(errorVector[0], errorVector[1]);
        if (errorNorm <= tolerance) {
            converged = true;
            yield frame(
                `Error ${errorNorm.toFixed(3)} is within the tolerance ${tolerance}; stop.`,
                2,
            );
            break;
        }
        yield frame(
            `Iteration ${t}: error ${errorNorm.toFixed(3)} is above the tolerance; continue.`,
            2,
        );

        yield frame(
            `Forward kinematics gives the end effector (${ex.toFixed(3)}, ${ey.toFixed(3)}).`,
            2,
        );
        yield frame(`Error e = (${errorVector[0].toFixed(3)}, ${errorVector[1].toFixed(3)}).`, 2);

        const s1 = Math.sin(q[0] as number);
        const c1 = Math.cos(q[0] as number);
        const s12 = Math.sin((q[0] as number) + (q[1] as number));
        const c12 = Math.cos((q[0] as number) + (q[1] as number));
        const J = [
            [-l1 * s1 - l2 * s12, -l2 * s12],
            [l1 * c1 + l2 * c12, l2 * c12],
        ];
        yield frame(
            `Jacobian J = [${J[0]!.map((v) => v.toFixed(3)).join(", ")}; ${J[1]!.map((v) => v.toFixed(3)).join(", ")}].`,
            3,
        );

        const a = J[0]![0]! * J[0]![0]! + J[0]![1]! * J[0]![1]! + damping * damping;
        const b = J[0]![0]! * J[1]![0]! + J[0]![1]! * J[1]![1]!;
        const d = J[1]![0]! * J[1]![0]! + J[1]![1]! * J[1]![1]! + damping * damping;
        const det = a * d - b * b;
        const w: [number, number] = [
            (d * errorVector[0] - b * errorVector[1]) / det,
            (-b * errorVector[0] + a * errorVector[1]) / det,
        ];
        dq = [J[0]![0]! * w[0] + J[1]![0]! * w[1], J[0]![1]! * w[0] + J[1]![1]! * w[1]];
        yield frame(
            `Solve (J J^T + ${(damping * damping).toFixed(3)} I) w = e and set dq = J^T w = (${((dq[0] * 180) / Math.PI).toFixed(3)}, ${((dq[1] * 180) / Math.PI).toFixed(3)}) degrees.`,
            4,
        );

        q[0] = wrap((q[0] as number) + alpha * (dq[0] as number));
        q[1] = wrap((q[1] as number) + alpha * (dq[1] as number));
        const [nx, ny] = forward();
        const nextError = Math.hypot(target[0] - nx, target[1] - ny);
        trajectory.push({ q: [...q], error: nextError });
        yield frame(
            `Update q to (${degrees().join(", ")}) degrees; the error is now ${nextError.toFixed(3)}.`,
            5,
            { nextError: Number(nextError.toFixed(6)) },
        );
        converged = nextError <= tolerance;
        if (converged) break;
    }

    const [ex, ey] = forward();
    const finalError = Math.hypot(target[0] - ex, target[1] - ey);
    yield frame(
        `Done: q = (${degrees().join(", ")}) degrees, end effector (${ex.toFixed(3)}, ${ey.toFixed(3)}), final error ${finalError.toFixed(3)}.`,
        6,
        { converged, finalError: Number(finalError.toFixed(6)) },
    );
}

const module: AlgorithmModule = {
    id: "damped-least-squares-ik",
    name: "Damped Least-Squares IK",
    category: "robotics",
    complexity: { time: "O(iterations)", space: "O(iterations)" },
    defaultInput: {
        lengths: [...DEFAULT_TASK.lengths],
        target: [...DEFAULT_TASK.target],
        initial: [...DEFAULT_TASK.initial],
        damping: DEFAULT_TASK.damping,
        step: DEFAULT_TASK.step,
        iterations: DEFAULT_TASK.iterations,
        tolerance: DEFAULT_TASK.tolerance,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the link lengths, the target, and the initial joint angles",
        "set the damping, the step size, the iteration cap, and the tolerance",
        "repeat until the error is small or the cap is reached;   compute the end-effector position by forward kinematics;   error <- target - position",
        "  build the Jacobian J of the end effector",
        "  dq <- J^T (J J^T + lambda^2 I)^-1 error",
        "  q <- wrap(q + alpha dq) and record the new error",
        "done: report the joint angles and the final error",
    ],
    education: {
        intuition:
            "Forward kinematics maps angles to a position; inverse kinematics needs the reverse, and the reverse is generally not a function. Newton's method would use the inverse Jacobian, but a nearly straight arm has a Jacobian that is almost singular, so the inverse sends tiny position errors into enormous angle jumps. Damping adds a small multiple of the identity before inverting, which caps the step and points it downhill on the regularized error, so the arm creeps toward the target instead of flailing.",
        invariants: [
            "Every joint angle stays wrapped in [-pi, pi].",
            "The damped system J J^T + lambda^2 I is positive definite, so it is always solvable.",
            "Each update changes the angles by at most alpha times the damped step.",
            "The reported error is the Euclidean distance from the end effector to the target.",
        ],
        correctness:
            "The error is e(q) = t - p(q), and a first-order step is e(q + dq) ≈ e - J dq. Minimizing ||e - J dq||² + lambda² ||dq||² gives the normal equation (J^T J + lambda² I) dq = J^T e, and the identity J^T (J J^T + lambda² I)^-1 = (J^T J + lambda² I)^-1 J^T rewrites the same solution in the 2x2 form used here. When lambda is zero this is the Gauss-Newton step; for positive lambda the matrix is positive definite, so dq is well defined even at a singularity. For a reachable target the error is driven toward zero by the descent property of the step, and the tolerance check certifies when it is close enough.",
        complexityRationale:
            "Every iteration evaluates a fixed number of trigonometric functions and solves one 2x2 linear system, so it costs constant work. Storing the trajectory for the frames takes one entry per iteration, giving O(iterations) time and space.",
        uses: [
            "Moving a manipulator's tool to a Cartesian pose",
            "Stable tracking through kinematic singularities",
            "Animation of character limbs from hand or foot targets",
            "Base routine inside operational-space controllers",
        ],
        references: [
            "S. Chiaverini, B. Siciliano, O. Egeland, Review of the damped least-squares inverse kinematics with experiments on an industrial robot manipulator, IEEE Transactions on Control Systems Technology 2 (1994)",
            "Y. Nakamura, Advanced Robotics: Redundancy and Optimization, Addison-Wesley",
            "B. Siciliano et al., Robotics: modeling, Planning and Control, Springer",
        ],
        workedExample:
            "With links 100 and 80, target (120, 60), and initial angles (90, -90) degrees, the arm starts at (80, 100), about 57 units from the target. The Jacobian at that pose is well conditioned, so a damped step of half the Gauss-Newton direction moves the end effector toward (120, 60). After a handful of iterations the error falls below the 0.5 tolerance, and the angles stay far from the singular fully stretched pose.",
    },
};

export default module;
