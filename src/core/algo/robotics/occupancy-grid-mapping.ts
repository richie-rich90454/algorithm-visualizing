/**
 * occupancy-grid-mapping.ts - Occupancy Grid Mapping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Builds a 2D occupancy map from range measurements with log-odds updates.
 * Each ray is traced through the grid: every cell before the endpoint gets
 * evidence of being free, and the endpoint cell gets evidence of being
 * occupied. Log odds add the inverse sensor model term and clamp, so repeated
 * observations accumulate into a stable belief.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(M * R + M * W * H) for M measurements of length R over a grid
 *   Space: O(W * H)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per grid square, labeled with its log odds.
 *   - The traced ray is highlighted; occupied cells turn active, free cells
 *     turn sorted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A cell's log odds equals the clamped sum of its hit and miss evidence.
 *   - Cells crossed before a hit are pushed toward free.
 *   - The same measurements always produce the same map.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Measurement {
    pose: [number, number];
    angle: number;
    range: number;
    hit: boolean;
}

interface Task {
    width?: number;
    height?: number;
    measurements?: Measurement[];
}

const P_HIT = 0.7;
const P_MISS = 0.3;
const L_HIT = Math.log(P_HIT / (1 - P_HIT));
const L_MISS = Math.log(P_MISS / (1 - P_MISS));
const CLAMP = 4;

type Cell = [number, number];

/** Amanatides-Woo grid traversal, excluding the starting cell. */
function trace(x0: number, y0: number, angle: number, range: number, width: number, height: number): Cell[] {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let cx = Math.floor(x0);
    let cy = Math.floor(y0);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    let tMaxX = dx === 0 ? Infinity : (dx > 0 ? cx + 1 - x0 : x0 - cx) / Math.abs(dx);
    let tMaxY = dy === 0 ? Infinity : (dy > 0 ? cy + 1 - y0 : y0 - cy) / Math.abs(dy);
    const cells: Cell[] = [];
    for (let guard = 0; guard < width * height * 4; guard += 1) {
        let t: number;
        if (tMaxX < tMaxY) {
            cx += stepX;
            t = tMaxX;
            tMaxX += tDeltaX;
        } else {
            cy += stepY;
            t = tMaxY;
            tMaxY += tDeltaY;
        }
        if (t > range + 1e-9) break;
        if (cx < 0 || cy < 0 || cx >= width || cy >= height) break;
        cells.push([cx, cy]);
    }
    return cells;
}

function clamp(value: number): number {
    return Math.max(-CLAMP, Math.min(CLAMP, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const width = Math.max(3, Math.min(30, Math.floor(task.width ?? 14)));
    const height = Math.max(3, Math.min(30, Math.floor(task.height ?? 9)));
    const measurements: Measurement[] = task.measurements ?? [
        { pose: [1.5, 4.5], angle: 0.0, range: 9.0, hit: true },
        { pose: [1.5, 4.5], angle: 0.35, range: 8.0, hit: false },
        { pose: [1.5, 4.5], angle: -0.4, range: 7.0, hit: true },
        { pose: [5.5, 2.5], angle: 1.1, range: 8.0, hit: true },
        { pose: [5.5, 2.5], angle: 0.2, range: 9.0, hit: false },
        { pose: [9.5, 6.5], angle: 2.6, range: 7.0, hit: true },
        { pose: [9.5, 6.5], angle: -2.2, range: 6.0, hit: true },
        { pose: [9.5, 6.5], angle: -1.6, range: 8.0, hit: false },
    ];
    const logOdds = new Float64Array(width * height);
    let step = 0;

    const cells = (active: Set<string>, ray: Set<string>): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const key = `${x},${y}`;
                const value = logOdds[y * width + x] ?? 0;
                let state: EntityState = "idle";
                if (active.has(key)) state = "comparing";
                else if (ray.has(key)) state = "highlight";
                else if (value > 1e-9) state = "active";
                else if (value < -1e-9) state = "sorted";
                out.push({
                    id: `cell-${x}-${y}`,
                    type: "cell",
                    label: value.toFixed(1),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x, logOdds: value },
                });
            }
        }
        return out;
    };

    const snap = (
        description: string,
        line: number,
        active: Set<string>,
        ray: Set<string>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(active, ray),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            width,
            height,
            lHit: L_HIT,
            lMiss: L_MISS,
            clamp: CLAMP,
            grid: Array.from(logOdds),
            ...extra,
        },
    });

    yield snap(
        `Set up a ${width}x${height} grid with zero prior log odds and ${measurements.length} measurements.`,
        0,
        new Set(),
        new Set(),
    );
    step += 1;

    for (let m = 0; m < measurements.length; m += 1) {
        const meas = measurements[m]!;
        const [px, py] = meas.pose;
        const traced = trace(px, py, meas.angle, meas.range, width, height);
        const rayKeys = new Set(traced.map(([x, y]) => `${x},${y}`));
        yield snap(
            `Measurement ${m}: trace the ray from (${px}, ${py}) at ${meas.angle.toFixed(2)} rad through ${traced.length} cells.`,
            1,
            new Set(),
            rayKeys,
            { measurement: m, pose: [px, py], angle: meas.angle, range: meas.range, hit: meas.hit },
        );
        step += 1;

        const endpointWorld: Cell = [
            Math.floor(px + Math.cos(meas.angle) * meas.range),
            Math.floor(py + Math.sin(meas.angle) * meas.range),
        ];
        const inBounds =
            endpointWorld[0] >= 0 &&
            endpointWorld[1] >= 0 &&
            endpointWorld[0] < width &&
            endpointWorld[1] < height;
        const endpoint = meas.hit && inBounds ? endpointWorld : undefined;
        const free = endpoint
            ? traced.filter(([x, y]) => x !== endpoint[0] || y !== endpoint[1])
            : traced;
        const freeKeys = new Set(free.map(([x, y]) => `${x},${y}`));
        for (const [x, y] of free) {
            logOdds[y * width + x] = clamp((logOdds[y * width + x] ?? 0) + L_MISS);
        }
        yield snap(
            `Mark the ${free.length} cells before the endpoint as free (log odds ${L_MISS.toFixed(3)} each).`,
            2,
            freeKeys,
            rayKeys,
            { measurement: m },
        );
        step += 1;

        const endKey = endpoint ? `${endpoint[0]},${endpoint[1]}` : null;
        if (endpoint) {
            logOdds[endpoint[1] * width + endpoint[0]] = clamp(
                (logOdds[endpoint[1] * width + endpoint[0]] ?? 0) + L_HIT,
            );
        }
        yield snap(
            endpoint
                ? `Mark endpoint cell (${endpoint[0]}, ${endpoint[1]}) as occupied (log odds ${L_HIT.toFixed(3)}).`
                : `The ray missed: no cell is marked occupied.`,
            3,
            endKey ? new Set([endKey]) : new Set(),
            rayKeys,
            { measurement: m, endpoint: endpoint ? [endpoint[0], endpoint[1]] : null },
        );
        step += 1;

        yield snap(
            `Clamp every updated cell to [${-CLAMP}, ${CLAMP}] and store the map.`,
            4,
            new Set(),
            rayKeys,
            { measurement: m },
        );
        step += 1;
    }

    const occupied = Array.from(logOdds).filter((v) => v > 1e-9).length;
    const freeCount = Array.from(logOdds).filter((v) => v < -1e-9).length;
    yield snap(
        `Done: ${occupied} cells lean occupied and ${freeCount} lean free.`,
        5,
        new Set(),
        new Set(),
        { occupied, free: freeCount, measurements: measurements.length },
    );
}

const module: AlgorithmModule = {
    id: "occupancy-grid-mapping",
    name: "Occupancy Grid Mapping",
    category: "robotics",
    complexity: { time: "O(M (R + W H))", space: "O(W H)" },
    defaultInput: {
        width: 14,
        height: 9,
        measurements: [
            { pose: [1.5, 4.5], angle: 0.0, range: 9.0, hit: true },
            { pose: [1.5, 4.5], angle: 0.35, range: 8.0, hit: false },
            { pose: [1.5, 4.5], angle: -0.4, range: 7.0, hit: true },
            { pose: [5.5, 2.5], angle: 1.1, range: 8.0, hit: true },
            { pose: [5.5, 2.5], angle: 0.2, range: 9.0, hit: false },
            { pose: [9.5, 6.5], angle: 2.6, range: 7.0, hit: true },
            { pose: [9.5, 6.5], angle: -2.2, range: 6.0, hit: true },
            { pose: [9.5, 6.5], angle: -1.6, range: 8.0, hit: false },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the grid, the zero log-odds prior, and the range measurements",
        "trace each sensor ray through the grid cells it crosses",
        "mark the cells before the endpoint as free",
        "mark the endpoint cell as occupied when the ray hits",
        "log odds <- clamp(log odds + log(p / (1 - p))) for each cell",
        "done: report the mapped occupancy belief",
    ],
    education: {
        intuition:
            "A range sensor tells us two things at once: something blocked the beam at its endpoint, and the space between the sensor and that endpoint was empty. Storing each cell as log odds lets independent observations add up: a hit adds a positive term, a pass-through adds a negative one, and clamping keeps one noisy reading from dominating.",
        invariants: [
            "A cell's log odds is the clamped sum of L_HIT for endpoints and L_MISS for pass-throughs.",
            "Cells crossed by a ray before its endpoint receive only free evidence from that ray.",
            "The map is a deterministic function of the measurements.",
        ],
        correctness:
            "For a cell with n hits and m misses, independence of the measurements makes the posterior log odds the prior plus n log(p_hit/(1-p_hit)) + m log(p_miss/(1-p_miss)). The ray traversal assigns each measurement's evidence to exactly the cells it crossed, so the update reproduces that sum exactly, up to the clamp that bounds the influence of any single cell.",
        complexityRationale:
            "Tracing a ray of length R visits O(R) cells and rebuilding the W x H grid for each frame costs O(W H). With M measurements the total is O(M (R + W H)) time, and the grid itself needs O(W H) space.",
        uses: [
            "Mobile robot mapping and exploration",
            "Autonomous driving free-space estimation",
            "Teaching probabilistic sensor fusion before SLAM",
        ],
        references: [
            "Thrun, Burgard, and Fox, Probabilistic Robotics, Chapter 9 on occupancy grid mapping",
            "Moravec and Elfes, High Resolution Maps from Wide Angle Sonar, 1985",
        ],
        workedExample:
            "A cell crossed as free by three rays and hit once has log odds 0 + 3(-0.847) + 0.847 = -1.69, so it leans free. A cell hit twice and never crossed has +1.69, so it leans occupied.",
    },
};

export default module;
