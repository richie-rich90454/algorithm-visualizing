/**
 * time-optimal-path-parameterization.ts - Time-Optimal Path Parameterization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a geometric path and limits on speed, tangential acceleration, and
 * lateral acceleration, find the fastest speed profile along the path. The
 * path is sampled into vertices with arc length ds and curvature k. The
 * curvature caps the speed by the lateral limit,
 *
 *   v_limit = min(v_max, sqrt(a_lat / |k|)),
 *
 * and the acceleration limit couples neighboring speeds in both directions:
 *
 *   v_{i+1}^2 <= v_i^2 + 2 a ds_i     (forward: how fast can we speed up)
 *   v_i^2     <= v_{i+1}^2 + 2 a ds_i (backward: how fast must we slow down)
 *
 * Alternating a forward and a backward pass propagates the start and end
 * constraints until nothing changes. The traversal time of a segment under
 * constant acceleration is 2 ds / (v_i + v_{i+1}), so the total time is their
 * sum. This is the classic double-integration TOPP of Bobrow, Dubowsky, and
 * Gibson, in its discrete form.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(passes * n) for n path vertices and a small number of passes
 *   Space: O(n) for the profile and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per vertex, labeled with its speed and scaled to the limit.
 *   - The segment being relaxed is YELLOW (comparing) at both endpoints;
 *     vertices already visited in this pass are BLUE (visited).
 *   - meta carries the speeds, limits, curvatures, segment lengths, and the
 *     total time.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    path?: Array<[number, number]>;
    vmax?: number;
    amax?: number;
    latmax?: number;
}

const DEFAULT_PATH: Array<[number, number]> = [
    [40, 240],
    [140, 240],
    [240, 200],
    [320, 120],
    [400, 120],
];

function normalize(input: unknown): {
    path: Array<[number, number]>;
    vmax: number;
    amax: number;
    latmax: number;
} {
    const task = (input as Task | null) ?? {};
    const path: Array<[number, number]> = [];
    if (Array.isArray(task.path)) {
        for (const entry of task.path) {
            if (!Array.isArray(entry)) continue;
            const x = Number(entry[0]);
            const y = Number(entry[1]);
            if (Number.isFinite(x) && Number.isFinite(y)) path.push([x, y]);
            if (path.length >= 12) break;
        }
    }
    const finalPath = path.length >= 2 ? path : DEFAULT_PATH.map((point) => [...point] as [number, number]);
    const clamp = (value: unknown, fallback: number, low: number, high: number): number => {
        const number = Number(value);
        return Number.isFinite(number) ? Math.max(low, Math.min(high, number)) : fallback;
    };
    return {
        path: finalPath,
        vmax: clamp(task.vmax, 120, 1, 1000),
        amax: clamp(task.amax, 80, 1, 1000),
        latmax: clamp(task.latmax, 150, 1, 1000),
    };
}

function mengerCurvature(a: [number, number], b: [number, number], c: [number, number]): number {
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ca = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    const denominator = ab * bc * ca;
    return denominator < 1e-12 ? 0 : (2 * cross) / denominator;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { path, vmax, amax, latmax } = normalize(input);
    const n = path.length;
    const ds = path.slice(0, -1).map((point, i) => Math.hypot(path[i + 1]![0] - point[0], path[i + 1]![1] - point[1]));
    const curvature = path.map((point, i) =>
        i === 0 || i === n - 1 ? 0 : mengerCurvature(path[i - 1]!, point, path[i + 1]!),
    );
    const limit = curvature.map((value) => Math.min(vmax, Math.sqrt(latmax / Math.max(value, 1e-9))));
    const speed = limit.map((value, i) => (i === 0 || i === n - 1 ? 0 : value));

    let activeSegment = -1;
    let pass = 0;
    let direction = "setup";
    let step = 0;

    const snap = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = speed.map((value, index) => {
            let state: EntityState = "idle";
            if (index === activeSegment || index === activeSegment + 1) state = "comparing";
            else if (direction === "forward" && index < activeSegment) state = "visited";
            else if (direction === "backward" && index > activeSegment + 1) state = "visited";
            return {
                id: `v-${index}`,
                type: "bar",
                label: value.toFixed(1),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: value,
                metadata: { index, speed: value, limit: limit[index]!, curvature: curvature[index]! },
            };
        });
        const totalTime = ds.reduce((sum, length, i) => {
            const denominator = speed[i]! + speed[i + 1]!;
            return sum + (denominator > 1e-12 ? (2 * length) / denominator : 0);
        }, 0);
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                vertices: n,
                pass,
                direction,
                activeSegment,
                speeds: speed.map((value) => Number(value.toFixed(9))),
                limits: limit.map((value) => Number(value.toFixed(9))),
                curvature: curvature.map((value) => Number(value.toFixed(9))),
                ds: ds.map((value) => Number(value.toFixed(9))),
                vmax,
                amax,
                latmax,
                totalTime: Number(totalTime.toFixed(9)),
                ...extra,
            },
        };
    };

    yield snap(`Read ${n} path vertices with vmax ${vmax}, amax ${amax}, and lateral limit ${latmax}.`, 0);

    for (let i = 0; i < n; i += 1) {
        activeSegment = i < n - 1 ? i : n - 2;
        yield snap(
            `Vertex ${i}: curvature ${curvature[i]!.toFixed(6)}; segment length ${i < ds.length ? ds[i]!.toFixed(3) : "none"}.`,
            1,
            { vertex: i },
        );
    }

    for (let i = 0; i < n; i += 1) {
        activeSegment = i < n - 1 ? i : n - 2;
        yield snap(
            `Vertex ${i}: speed limit min(${vmax}, sqrt(${latmax} / ${Math.max(curvature[i]!, 1e-9).toFixed(6)})) = ${limit[i]!.toFixed(3)}.`,
            2,
            { vertex: i },
        );
    }
    activeSegment = -1;

    let changed = true;
    while (changed && pass < 20) {
        pass += 1;
        changed = false;
        direction = "pass";
        yield snap(`Pass ${pass}: propagate the limits until no speed changes.`, 3, { pass });

        direction = "forward";
        for (let i = 0; i < n - 1; i += 1) {
            activeSegment = i;
            const allowed = Math.sqrt(speed[i]! ** 2 + 2 * amax * ds[i]!);
            const before = speed[i + 1]!;
            if (allowed < before - 1e-12) {
                speed[i + 1] = allowed;
                changed = true;
            }
            yield snap(
                `Forward segment ${i}: v${i + 1} = min(${before.toFixed(6)}, sqrt(${speed[i]!.toFixed(6)}^2 + 2 · ${amax} · ${ds[i]!.toFixed(3)})) = ${speed[i + 1]!.toFixed(6)}.`,
                4,
                { segment: i, before, allowed: Number(allowed.toFixed(9)) },
            );
        }

        direction = "backward";
        for (let i = n - 1; i >= 1; i -= 1) {
            activeSegment = i - 1;
            const allowed = Math.sqrt(speed[i]! ** 2 + 2 * amax * ds[i - 1]!);
            const before = speed[i - 1]!;
            if (allowed < before - 1e-12) {
                speed[i - 1] = allowed;
                changed = true;
            }
            yield snap(
                `Backward segment ${i - 1}: v${i - 1} = min(${before.toFixed(6)}, sqrt(${speed[i]!.toFixed(6)}^2 + 2 · ${amax} · ${ds[i - 1]!.toFixed(3)})) = ${speed[i - 1]!.toFixed(6)}.`,
                5,
                { segment: i - 1, before, allowed: Number(allowed.toFixed(9)) },
            );
        }
        direction = "check";
    }

    activeSegment = -1;
    direction = "time";
    for (let i = 0; i < n - 1; i += 1) {
        activeSegment = i;
        const denominator = speed[i]! + speed[i + 1]!;
        const segmentTime = denominator > 1e-12 ? (2 * ds[i]!) / denominator : 0;
        yield snap(
            `Segment ${i}: time 2 · ${ds[i]!.toFixed(3)} / (${speed[i]!.toFixed(3)} + ${speed[i + 1]!.toFixed(3)}) = ${segmentTime.toFixed(6)}.`,
            6,
            { segment: i, segmentTime: Number(segmentTime.toFixed(9)) },
        );
    }
    activeSegment = -1;

    const totalTime = ds.reduce((sum, length, i) => {
        const denominator = speed[i]! + speed[i + 1]!;
        return sum + (denominator > 1e-12 ? (2 * length) / denominator : 0);
    }, 0);
    yield snap(`Done: converged after ${pass} pass(es) with total time ${totalTime.toFixed(6)}.`, 7, {
        totalTime: Number(totalTime.toFixed(9)),
        passes: pass,
    });
}

const module: AlgorithmModule = {
    id: "time-optimal-path-parameterization",
    name: "Time-Optimal Path Parameterization",
    category: "robotics",
    complexity: { time: "O(passes · n)", space: "O(n)" },
    defaultInput: { path: DEFAULT_PATH, vmax: 120, amax: 80, latmax: 150 },
    visualType: "array",
    run,
    pseudocode: [
        "input: path vertices, vmax, amax, and lateral acceleration limit",
        "arc length ds_i and curvature k_i for each segment and vertex",
        "v_limit_i <- min(vmax, sqrt(a_lat / |k_i|)); v_0 <- 0",
        "repeat until no velocity changes",
        "forward pass: v_{i+1} <- min(v_{i+1}, sqrt(v_i^2 + 2 a ds_i))",
        "backward pass: v_i <- min(v_i, sqrt(v_{i+1}^2 + 2 a ds_i))",
        "time <- sum of 2 ds_i / (v_i + v_{i+1})",
        "done: report the velocity profile and the total time",
    ],
    education: {
        intuition:
            "A robot following a path must slow down before a tight turn and can only speed up as fast as its acceleration allows. The forward pass answers how fast it could go if speeding up from the start, and the backward pass answers how fast it may go if it still has to brake for the end or for a sharp corner. Taking the smaller value at every vertex, and repeating until stable, yields the fastest profile that respects every limit.",
        invariants: [
            "The first and last speeds stay zero, so the motion starts and ends at rest.",
            "Every speed is at most its curvature limit and at most v_max.",
            "Across each segment, the squared speed changes by at most 2 a ds in either direction.",
            "Each pass can only decrease speeds, so the loop terminates.",
        ],
        correctness:
            "Consider the final profile. The forward inequality holds because the last forward pass set it, and the backward inequality holds because the last backward pass set it; the limit inequalities hold by initialization and the fact that passes only decrease values. Any feasible profile must satisfy exactly these inequalities, so it is pointwise at most the final profile: the result is the pointwise maximum, hence the minimum-time profile for the sampled path. The segment time is exact for constant acceleration because ds = (v_i + v_{i+1}) t / 2. The test checks the inequalities, the boundary conditions, and the closed-form time on a straight path.",
        complexityRationale:
            "Each pass visits the n vertices twice, once per direction, with constant work per segment. Speeds are real numbers but each pass either decreases some speed by a finite amount or stops; in practice a handful of passes suffice, and the cap keeps the worst case bounded. Storage is one number per vertex for each of the speed, limit, and curvature arrays.",
        uses: [
            "Trajectory generation for robot manipulators and CNC machines",
            "Velocity planning for autonomous vehicles along a reference path",
            "Feed-rate optimization in motion controllers",
            "Precomputing time laws for sampled paths before tracking",
        ],
        references: [
            "J. E. Bobrow, S. Dubowsky, J. S. Gibson, Time-Optimal Control of Robotic Manipulators Along Specified Paths, International Journal of Robotics Research, 1985",
            "Q.-C. Pham and Y. Nakamura, A New Approach to Time-Optimal Path Parameterization Based on Reachability Analysis, IEEE Transactions on Robotics, 2018",
            "S. M. LaValle, Planning Algorithms, Chapter 12",
        ],
        workedExample:
            "A straight 100-unit path sampled at its midpoint with amax = 100 and a huge vmax: the midpoint speed rises to sqrt(2 · 100 · 50) = 100, and both segment times are 2 · 50 / 100 = 1, for a total of 2. The exact triangular profile accelerates for 50 units and decelerates for 50, which takes the same 2 time units.",
    },
};

export default module;
