/**
 * gerstner-waves.ts - Gerstner Waves
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sum of sines gives a wavy surface that only moves up and down. A Gerstner
 * wave also shifts each point sideways, toward the crest, which sharpens the
 * peaks and flattens the troughs like a real ocean. For wave i with amplitude
 * A, wavelength L, steepness s, direction d, and phase speed c:
 *
 *   k = 2 pi / L,  omega = k c,  Q = s / (k A n)
 *   phase = k (d . p) - omega t
 *   x' = x + sum Q A d.x cos(phase)
 *   z  = sum A sin(phase)
 *
 * Normalizing Q by the number of waves keeps the mean steepness at most one,
 * so the surface never folds over itself.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * samples * waves)
 *   Space: O(samples)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The surface is a polyline of nodes, one per sample, joined by edges.
 *   - The crest being reported is PINK (pivot); the rest of the surface is BLUE.
 *   - meta carries the surface points, the height range, and the steepness.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Wave {
    amplitude: number;
    wavelength: number;
    steepness: number;
    direction: [number, number];
    speed: number;
}

interface Task {
    waves: Wave[];
    samples: number;
    span: number;
    steps: number;
    dt: number;
}

const DEFAULT_WAVES: Wave[] = [
    { amplitude: 10, wavelength: 40, steepness: 0.6, direction: [1, 0], speed: 4 },
    { amplitude: 6, wavelength: 24, steepness: 0.5, direction: [0.8, 0.6], speed: 3 },
    { amplitude: 3, wavelength: 14, steepness: 0.4, direction: [0.5, -0.866], speed: 2.5 },
];

const DEFAULT_TASK: Task = { waves: DEFAULT_WAVES, samples: 24, span: 120, steps: 16, dt: 0.25 };

function normalizeWave(value: unknown): Wave | null {
    if (!value || typeof value !== "object") return null;
    const wave = value as Partial<Wave>;
    const amplitude = Number(wave.amplitude);
    const wavelength = Number(wave.wavelength);
    const steepness = Number(wave.steepness);
    const speed = Number(wave.speed);
    const direction = Array.isArray(wave.direction) ? wave.direction : [1, 0];
    const dx = Number(direction[0]);
    const dy = Number(direction[1]);
    const length = Math.hypot(dx, dy);
    if (![amplitude, wavelength, steepness, speed, dx, dy].every((n) => Number.isFinite(n)))
        return null;
    if (amplitude <= 0 || wavelength <= 0 || length === 0) return null;
    return {
        amplitude: Math.min(50, amplitude),
        wavelength: Math.max(1, wavelength),
        steepness: Math.max(0, Math.min(1, steepness)),
        direction: [dx / length, dy / length] as [number, number],
        speed,
    };
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const waves = Array.isArray(task.waves)
        ? task.waves
              .map(normalizeWave)
              .filter((wave): wave is Wave => wave !== null)
              .slice(0, 6)
        : [];
    const int = (value: unknown, fallback: number, low: number, high: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.max(low, Math.min(high, Math.trunc(value)))
            : fallback;
    const num = (value: unknown, fallback: number, low: number, high: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.max(low, Math.min(high, value))
            : fallback;
    return {
        waves: waves.length > 0 ? waves : DEFAULT_WAVES,
        samples: int(task.samples, DEFAULT_TASK.samples, 4, 40),
        span: num(task.span, DEFAULT_TASK.span, 10, 400),
        steps: int(task.steps, DEFAULT_TASK.steps, 1, 24),
        dt: num(task.dt, DEFAULT_TASK.dt, 0.01, 2),
    };
}

interface SurfacePoint {
    x: number;
    z: number;
    x0: number;
    jacobian: number;
}

/** Evaluate the displaced surface at one time. */
function evaluate(task: Task, time: number): SurfacePoint[] {
    const n = task.waves.length;
    const points: SurfacePoint[] = [];
    for (let s = 0; s < task.samples; s += 1) {
        const x0 = (s / (task.samples - 1)) * task.span;
        const y0 = 0;
        let horizontal = 0;
        let height = 0;
        let slope = 0;
        for (const wave of task.waves) {
            const k = (2 * Math.PI) / wave.wavelength;
            const omega = k * wave.speed;
            const phase = k * (wave.direction[0] * x0 + wave.direction[1] * y0) - omega * time;
            const q = wave.steepness / (k * wave.amplitude * n);
            horizontal += q * wave.amplitude * wave.direction[0] * Math.cos(phase);
            height += wave.amplitude * Math.sin(phase);
            slope +=
                q * wave.amplitude * k * wave.direction[0] * wave.direction[0] * Math.sin(phase);
        }
        points.push({ x: x0 + horizontal, z: height, x0, jacobian: 1 - slope });
    }
    return points;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const totalSteepness = task.waves.reduce((sum, wave) => sum + wave.steepness, 0);
    let time = 0;
    let stepNumber = 0;

    const frame = (
        surface: SurfacePoint[],
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const peak = surface.reduce(
            (best, point, index) => (point.z > (surface[best]?.z ?? -Infinity) ? index : best),
            0,
        );
        const entities: VisualEntity[] = surface.map((point, index) => ({
            id: `surface-${index}`,
            type: "node" as const,
            label: point.z.toFixed(1),
            value: [Number(point.x.toFixed(4)), Number(point.z.toFixed(4))],
            state: (index === peak ? "pivot" : "active") as EntityState,
            x: point.x,
            y: point.z,
            width: 0,
            height: 0,
            metadata: { index, x0: point.x0, x: point.x, z: point.z, jacobian: point.jacobian },
        }));
        const edges: VisualEdge[] = surface.slice(0, -1).map((_point, index) => ({
            id: `surface-edge-${index}`,
            sourceId: `surface-${index}`,
            targetId: `surface-${index + 1}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        }));
        const heights = surface.map((point) => point.z);
        return {
            stepNumber: stepNumber++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                time: Number(time.toFixed(6)),
                waves: task.waves.length,
                samples: task.samples,
                surface: surface.map((point) => [
                    Number(point.x.toFixed(6)),
                    Number(point.z.toFixed(6)),
                ]),
                heightMin: Number(Math.min(...heights).toFixed(6)),
                heightMax: Number(Math.max(...heights).toFixed(6)),
                jacobianMin: Number(Math.min(...surface.map((point) => point.jacobian)).toFixed(6)),
                steepnessMean: Number((totalSteepness / task.waves.length).toFixed(6)),
                ...extra,
            },
        };
    };

    yield frame(
        evaluate(task, time),
        `Read ${task.waves.length} wave(s), ${task.samples} sample(s), and ${task.steps} time step(s).`,
        0,
    );

    for (let t = 0; t < task.steps; t += 1) {
        const surface = evaluate(task, time);
        yield frame(surface, `Time step ${t}: time is ${time.toFixed(3)}.`, 1);
        if (t === 0) {
            yield frame(
                surface,
                `Loop over the ${task.samples} sample positions along the x axis.`,
                1,
            );
        }
        yield frame(
            surface,
            `For every sample, phase = k (d . p) - omega t; the steepest wave has the shortest wavelength.`,
            1,
        );
        yield frame(
            surface,
            `Accumulate the horizontal shift Q A d.x cos(phase); the minimum Jacobian is ${Math.min(...surface.map((p) => p.jacobian)).toFixed(4)}.`,
            1,
            { minJacobian: Number(Math.min(...surface.map((p) => p.jacobian)).toFixed(6)) },
        );
        yield frame(
            surface,
            `Accumulate the height A sin(phase); the surface spans ${Math.min(...surface.map((p) => p.z)).toFixed(2)} to ${Math.max(...surface.map((p) => p.z)).toFixed(2)}.`,
            2,
        );
        yield frame(
            surface,
            `Place each point at (x0 + shift, height) and join consecutive points.`,
            3,
        );
        time += task.dt;
        yield frame(evaluate(task, time), `Advance time by ${task.dt}.`, 4);
    }

    const finalSurface = evaluate(task, time);
    yield frame(
        finalSurface,
        `Done: the surface spans ${Math.min(...finalSurface.map((p) => p.z)).toFixed(2)} to ${Math.max(...finalSurface.map((p) => p.z)).toFixed(2)} in height and never folds while the steepness stays at most one.`,
        5,
        { finalTime: Number(time.toFixed(6)) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A real wave is not a pure up-and-down sine: water particles travel in circles, so the surface bunches up at a crest and stretches out in a trough. Gerstner waves model that by displacing each point horizontally toward the crest as well as vertically. Summing a few waves with different wavelengths and directions gives a convincing, cheap ocean surface.",
        invariants: [
            "The height at a sample is the sum over waves of A sin(phase).",
            "The horizontal displacement is the sum of Q A d.x cos(phase).",
            "With steepness zero the surface is an ordinary sum of sines.",
            "The height magnitude never exceeds the sum of the amplitudes.",
            "The horizontal map stays injective while every wave's steepness is at most one.",
        ],
        correctness:
            "Each wave is evaluated independently and its contributions are added, so the surface is exactly the sum of the per-wave displacements. Setting steepness to zero makes Q zero and leaves only the vertical sine terms, which is the standard sum-of-sines surface. The Jacobian of the horizontal map is 1 - sum Q A k d.x^2 sin(phase). Since Q A k equals the wave's steepness divided by the number of waves, the sum is bounded by the mean steepness, so steepness at most one keeps the Jacobian nonnegative and prevents the surface from folding.",
        complexityRationale:
            "Every sample evaluates each wave with a constant number of trigonometric and arithmetic operations, so one surface costs O(samples * waves) and all time steps cost O(steps * samples * waves). Only the current surface is stored.",
        uses: [
            "Real-time ocean and water rendering",
            "Procedural animation in games and film previsualization",
            "Teaching the difference between a height field and a displacement field",
        ],
        references: [
            "A. Fournier and W. Reeves, A Simple Model of Ocean Waves, SIGGRAPH 1986",
            "M. Finch, Effective Water Simulation from Physical Models, GPU Gems, 2004",
            "C. Gerstner, Theorie der Wellen, 1804",
        ],
        workedExample:
            "A single wave with amplitude 1, wavelength 2 pi, steepness 0.5, direction (1, 0), and speed 1 has k = 1 and Q = 0.5. At x0 = 0 and t = 0 the phase is 0, so the point moves right by 0.5 and sits at height 0. At x0 = pi/2 the phase is pi/2, so the point stays at x = pi/2 and rises to height 1. The crest is therefore both higher and sharper than a plain sine.",
    },
    id: "gerstner-waves",
    name: "Gerstner Waves",
    category: "computer-graphics",
    complexity: { time: "O(steps * samples * waves)", space: "O(samples)" },
    defaultInput: {
        waves: DEFAULT_WAVES.map((wave) => ({
            ...wave,
            direction: [...wave.direction] as [number, number],
        })),
        samples: DEFAULT_TASK.samples,
        span: DEFAULT_TASK.span,
        steps: DEFAULT_TASK.steps,
        dt: DEFAULT_TASK.dt,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the wave parameters, the sample count, and the time step",
        "for each time step t; for each sample position x0; phase <- k (d . p) - omega t; horizontal <- horizontal + Q A d.x cos(phase)",
        "height <- height + A sin(phase)",
        "place the point at (x0 + horizontal, height)",
        "advance time by dt",
        "done: report the surface and its bounds",
    ],
};

export default module;
