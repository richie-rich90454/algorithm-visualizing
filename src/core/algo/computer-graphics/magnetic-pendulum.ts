/**
 * magnetic-pendulum.ts - Magnetic Pendulum Painting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A pendulum bob swings over a sheet of paper with three magnets under it. A
 * spring pulls the bob back toward the pivot, each magnet pulls it with an
 * inverse-square force, and friction bleeds off energy. The bob traces a
 * curved path and finally comes to rest above whichever magnet wins. Which
 * magnet that is depends delicately on the release point, so the plane of
 * starting positions is carved into fractal basins of attraction.
 *
 * The motion is integrated with semi-implicit Euler at a fixed step:
 *
 *   a = -k·p + Σ s·(m - p) / (|m - p|² + eps)^{3/2}
 *   v ← (v + a·dt)·damping
 *   p ← p + v·dt
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * magnets)
 *   Space: O(trail) for the drawn path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bob's path is a chain of nodes; the three magnets are fixed nodes.
 *   - The current bob is YELLOW (active), the trail is PATH, magnets PIVOT.
 *   - meta carries position, velocity, and the nearest magnet.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Friction is monotone: damping < 1 strictly shrinks speed.
 *   - The step is deterministic given the release point.
 *   - The bob eventually settles above one magnet.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    strength: number;
    spring: number;
    damping: number;
    dt: number;
    steps: number;
    x0: number;
    y0: number;
    vx0: number;
    vy0: number;
}

const DEFAULT_TASK: Task = {
    strength: 0.8,
    spring: 1.2,
    damping: 0.99,
    dt: 0.02,
    steps: 400,
    x0: 0.35,
    y0: 0.25,
    vx0: 0,
    vy0: 0,
};

const MAGNETS: Array<[number, number]> = [
    [0, 1],
    [-Math.sqrt(3) / 2, -0.5],
    [Math.sqrt(3) / 2, -0.5],
];
const EPSILON = 1e-6;
const SCALE = 90;
const TRAIL_LIMIT = 150;
const SAMPLE_EVERY = 10;

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const num = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    return {
        strength: num(task.strength, DEFAULT_TASK.strength, 0, 3),
        spring: num(task.spring, DEFAULT_TASK.spring, 0, 3),
        damping: num(task.damping, DEFAULT_TASK.damping, 0.9, 0.999),
        dt: num(task.dt, DEFAULT_TASK.dt, 0.001, 0.05),
        steps: Math.trunc(num(task.steps, DEFAULT_TASK.steps, 50, 800)),
        x0: num(task.x0, DEFAULT_TASK.x0, -1.5, 1.5),
        y0: num(task.y0, DEFAULT_TASK.y0, -1.5, 1.5),
        vx0: num(task.vx0, DEFAULT_TASK.vx0, -2, 2),
        vy0: num(task.vy0, DEFAULT_TASK.vy0, -2, 2),
    };
}

const round4 = (value: number): number => Number(value.toFixed(4));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { strength, spring, damping, dt, steps, x0, y0, vx0, vy0 } = normalize(input);
    let x = x0;
    let y = y0;
    let vx = vx0;
    let vy = vy0;
    const trail: Array<[number, number]> = [[x, y]];
    let step = 0;
    let line = 1;

    const nearest = (): number => {
        let best = 0;
        let bestDistance = Infinity;
        MAGNETS.forEach(([mx, my], index) => {
            const distance = Math.hypot(mx - x, my - y);
            if (distance < bestDistance) {
                bestDistance = distance;
                best = index;
            }
        });
        return best;
    };

    const frame = (description: string, codeLine: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = MAGNETS.map(([mx, my], index) => ({
            id: `magnet-${index}`,
            type: "node",
            label: `M${index}`,
            value: [mx, my],
            state: "pivot",
            x: round4(mx * SCALE),
            y: round4(-my * SCALE),
            width: 14,
            height: 14,
            metadata: { magnet: index, x: round4(mx), y: round4(my) },
        }));
        trail.forEach(([tx, ty], index) => {
            entities.push({
                id: `trail-${index}`,
                type: "node",
                label: "",
                value: [round4(tx), round4(ty)],
                state: index === trail.length - 1 ? "active" : "path",
                x: round4(tx * SCALE),
                y: round4(-ty * SCALE),
                width: 3,
                height: 3,
                metadata: { index, x: round4(tx), y: round4(ty) },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "point",
            meta: {
                position: [round4(x), round4(y)],
                velocity: [round4(vx), round4(vy)],
                nearestMagnet: nearest(),
                magnets: MAGNETS.map(([mx, my]) => [round4(mx), round4(my)]),
                ...extra,
            },
        };
    };

    yield frame(`Release the bob at (${x0}, ${y0}) at rest over three magnets.`, 0);

    for (let s = 0; s < steps; s += 1) {
        let ax = -spring * x;
        let ay = -spring * y;
        for (const [mx, my] of MAGNETS) {
            const dx = mx - x;
            const dy = my - y;
            const d2 = dx * dx + dy * dy + EPSILON;
            const inv = strength / (d2 * Math.sqrt(d2));
            ax += dx * inv;
            ay += dy * inv;
        }
        vx = (vx + ax * dt) * damping;
        vy = (vy + ay * dt) * damping;
        x += vx * dt;
        y += vy * dt;
        trail.push([x, y]);
        if (trail.length > TRAIL_LIMIT) trail.shift();

        if ((s + 1) % SAMPLE_EVERY === 0) {
            const description =
                line === 1
                    ? `Sum the magnetic pull from all ${MAGNETS.length} magnets.`
                    : line === 2
                      ? `Add the spring restoring force toward the pivot.`
                      : line === 3
                        ? `Damp the velocity and integrate it forward by dt=${dt}.`
                        : `Move the bob and record the path.`;
            yield frame(description, line);
            line = line === 4 ? 1 : line + 1;
        }
    }

    yield frame(
        `Done: the bob settles nearest magnet ${nearest()} at (${round4(x)}, ${round4(y)}).`,
        5,
        { settled: nearest() },
    );
}

const module: AlgorithmModule = {
    id: "magnetic-pendulum",
    name: "Magnetic Pendulum Painting",
    category: "computer-graphics",
    complexity: { time: "O(steps * magnets)", space: "O(trail)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "point",
    run,
    pseudocode: [
        "place three magnets and release the bob at (x₀, y₀) at rest",
        "for each step: sum the magnetic pull from every magnet",
        "add the spring restoring force toward the pivot",
        "damp the velocity and integrate it forward",
        "move the bob by its velocity and record the path",
        "done: the path settles onto the basin of one magnet",
    ],
    education: {
        intuition:
            "Near a magnet the bob is pulled toward it, but the spring keeps tugging it back to the center, so the bob loops and spirals instead of falling straight in. Friction shrinks the loops until the bob stops over one magnet. Because tiny changes in the release point can send it to a different magnet, the map of final magnets is a fractal.",
        invariants: [
            "Speed decreases on every step because damping is strictly below 1.",
            "The acceleration is a pure function of position.",
            "The trail is a contiguous prefix of the sampled orbit.",
            "The nearest magnet is recomputed from the current position.",
        ],
        correctness:
            "Each step evaluates the exact force law at the current position, scales the velocity by damping, then advances the position by the new velocity. That is the semi-implicit Euler rule stated in the pseudocode, applied in the same order every step, so the simulated path is the unique numerical orbit of the release point. Since damping < 1 removes energy and the spring and magnets are bounded, the orbit converges to a rest point above one magnet.",
        complexityRationale:
            "A step touches each of the three magnets once, so the work is O(steps * magnets). The trail keeps at most a fixed number of points and each frame copies it, giving O(trail) space.",
        uses: [
            "Generative art and plotter drawings",
            "Illustrating basins of attraction and chaos",
            "Teaching numerical integration and damping",
            "Physics toys and museum exhibits",
        ],
        references: [
            "J. Gleick, Chaos: Making a New Science, Viking, 1987",
            "R. H. Abraham and C. D. Shaw, Dynamics: The Geometry of Behavior, Addison-Wesley, 1992",
            "H.-O. Peitgen, H. Jürgens, and D. Saupe, Chaos and Fractals, Springer, 2004",
        ],
        workedExample:
            "Start at (0.35, 0.25) at rest. The forces point roughly toward the top magnet but the spring pulls back to the origin, so the bob first swings outward, curls around, and with damping 0.99 loses about 1 percent of its speed per step. After 400 steps of dt = 0.02 it has nearly stopped and sits in one magnet's basin.",
    },
};

export default module;
