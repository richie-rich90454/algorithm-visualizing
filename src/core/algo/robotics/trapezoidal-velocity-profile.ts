/**
 * trapezoidal-velocity-profile.ts - Trapezoidal Velocity Profile
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Generates the fastest rest-to-rest motion for a move of distance D under a
 * maximum velocity V and acceleration A. When the move is long enough the
 * profile accelerates, cruises, then decelerates; otherwise it is triangular
 * and peaks at sqrt(A D). Sampling the piecewise kinematics produces the
 * velocity and position at every time step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N time samples
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are velocity and position; columns are time samples.
 *   - The current sample is highlighted; earlier samples stay filled.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The profile travels exactly D and ends at rest.
 *   - Velocity never exceeds V and the acceleration magnitude never exceeds A.
 *   - Position is nondecreasing and the velocity profile is symmetric in time.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    distance?: number;
    maxVelocity?: number;
    acceleration?: number;
    dt?: number;
}

const ROWS = ["velocity", "position"];

interface Sample {
    t: number;
    phase: "accelerate" | "cruise" | "decelerate";
    velocity: number;
    position: number;
}

interface Profile {
    tAccel: number;
    tCruise: number;
    totalTime: number;
    peak: number;
    accelDistance: number;
    cruiseDistance: number;
    samples: Sample[];
}

function buildProfile(D: number, V: number, A: number, dt: number): Profile {
    const limitDistance = (V * V) / (2 * A);
    const hasCruise = 2 * limitDistance <= D;
    const peak = hasCruise ? V : Math.sqrt(A * D);
    const accelDistance = (peak * peak) / (2 * A);
    const tAccel = peak / A;
    const cruiseDistance = hasCruise ? D - 2 * accelDistance : 0;
    const tCruise = hasCruise ? cruiseDistance / V : 0;
    const totalTime = 2 * tAccel + tCruise;
    const samples: Sample[] = [];
    const steps = Math.max(1, Math.ceil(totalTime / dt));
    for (let i = 0; i <= steps; i += 1) {
        const t = Math.min(totalTime, i * dt);
        let phase: Sample["phase"];
        let velocity: number;
        let position: number;
        if (t <= tAccel) {
            phase = t >= totalTime ? "decelerate" : "accelerate";
            velocity = A * t;
            position = 0.5 * A * t * t;
        } else if (t <= tAccel + tCruise) {
            phase = "cruise";
            velocity = peak;
            position = accelDistance + peak * (t - tAccel);
        } else {
            phase = "decelerate";
            const td = Math.min(tAccel, t - tAccel - tCruise);
            velocity = Math.max(0, peak - A * td);
            position = accelDistance + cruiseDistance + peak * td - 0.5 * A * td * td;
        }
        samples.push({
            t,
            phase,
            velocity: Math.max(0, velocity),
            position: Math.min(D, Math.max(0, position)),
        });
    }
    const last = samples[samples.length - 1]!;
    last.t = totalTime;
    last.velocity = 0;
    last.position = D;
    last.phase = "decelerate";
    return { tAccel, tCruise, totalTime, peak, accelDistance, cruiseDistance, samples };
}

function buildCells(profile: Profile, index: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < ROWS.length; row += 1) {
        for (let col = 0; col <= index; col += 1) {
            const sample = profile.samples[col]!;
            const value = row === 0 ? sample.velocity : sample.position;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: value.toFixed(2),
                value,
                state: col === index ? "comparing" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, rowLabel: ROWS[row] ?? "", phase: sample.phase },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const D = Math.max(1, Number.isFinite(task.distance) ? Number(task.distance) : 500);
    const V = Math.max(1, Number.isFinite(task.maxVelocity) ? Number(task.maxVelocity) : 100);
    const A = Math.max(1, Number.isFinite(task.acceleration) ? Number(task.acceleration) : 100);
    const dt = Math.max(0.01, Number.isFinite(task.dt) ? Number(task.dt) : 0.1);
    const profile = buildProfile(D, V, A, dt);
    let step = 0;

    const snap = (
        description: string,
        line: number,
        index: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const sample = profile.samples[index] ?? profile.samples[0]!;
        return {
            stepNumber: step,
            entities: buildCells(profile, index),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                distance: D,
                maxVelocity: V,
                acceleration: A,
                dt,
                totalTime: profile.totalTime,
                peakVelocity: profile.peak,
                tAccel: profile.tAccel,
                tCruise: profile.tCruise,
                accelDistance: profile.accelDistance,
                cruiseDistance: profile.cruiseDistance,
                time: sample.t,
                phase: sample.phase,
                velocity: sample.velocity,
                position: sample.position,
                ...extra,
            },
        };
    };

    yield snap(`Set up a move of ${D} with max velocity ${V}, acceleration ${A}, and step ${dt}.`, 0, 0);
    step += 1;

    const hasCruise = profile.tCruise > 0;
    yield snap(
        hasCruise
            ? `Acceleration distance ${profile.accelDistance.toFixed(2)} fits twice in ${D}, so a cruise phase exists.`
            : `Acceleration distance ${profile.accelDistance.toFixed(2)} does not fit twice in ${D}, so there is no cruise.`,
        1,
        0,
        { hasCruise },
    );
    step += 1;

    yield snap(
        hasCruise
            ? `The peak velocity is the limit ${profile.peak.toFixed(2)}.`
            : `The triangular peak is sqrt(A D) = ${profile.peak.toFixed(2)}.`,
        2,
        0,
        { hasCruise },
    );
    step += 1;

    for (let i = 0; i < profile.samples.length; i += 1) {
        const sample = profile.samples[i]!;
        yield snap(
            `t = ${sample.t.toFixed(2)}: phase is ${sample.phase}.`,
            3,
            i,
            { sampleIndex: i },
        );
        step += 1;
        yield snap(
            `Kinematics give velocity ${sample.velocity.toFixed(2)} and position ${sample.position.toFixed(2)}.`,
            4,
            i,
            { sampleIndex: i },
        );
        step += 1;
    }

    const final = profile.samples[profile.samples.length - 1]!;
    yield snap(
        `Done: ${final.position.toFixed(2)} traveled in ${profile.totalTime.toFixed(2)} time, ending at rest.`,
        5,
        profile.samples.length - 1,
        {
            velocities: profile.samples.map((s) => s.velocity),
            positions: profile.samples.map((s) => s.position),
            times: profile.samples.map((s) => s.t),
        },
    );
}

const module: AlgorithmModule = {
    id: "trapezoidal-velocity-profile",
    name: "Trapezoidal Velocity Profile",
    category: "robotics",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { distance: 500, maxVelocity: 100, acceleration: 100, dt: 0.1 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up distance D, max velocity V, acceleration A, and time step dt",
        "dA <- V^2 / (2A); if 2 dA <= D the profile has a cruise phase",
        "otherwise the profile is triangular with peak sqrt(A D)",
        "for each time sample, pick the phase: accelerate, cruise, or decelerate",
        "velocity and position follow the phase kinematics",
        "done: the profile covers exactly D and ends at rest",
    ],
    education: {
        intuition:
            "To move as fast as possible under a speed limit and an acceleration limit, spend the shortest possible time speeding up, hold the top speed while it helps, and start braking early enough to stop exactly on target. The result is a trapezoid of velocity over time, or a triangle when the move is too short to reach the limit.",
        invariants: [
            "Acceleration is +A, 0, or -A except at the phase boundaries.",
            "Velocity never exceeds V and position is nondecreasing.",
            "The accelerate and decelerate distances are equal, so the profile is symmetric in time.",
        ],
        correctness:
            "With constant acceleration the position is the integral of velocity, so each phase has a closed-form quadratic. The accelerate distance V^2/(2A) equals the decelerate distance, and the cruise covers whatever remains, so the total is exactly D. If twice the accelerate distance exceeds D, the peak sqrt(A D) makes accelerate and decelerate distances each D/2, again summing to D. Ending the deceleration at zero velocity gives a rest-to-rest move.",
        complexityRationale:
            "The profile has ceil(T/dt)+1 samples and each is computed in constant time, for O(N) time. Storing the samples and the per-frame table takes O(N) space.",
        uses: [
            "Industrial robot and CNC axis motion",
            "Elevator and conveyor speed commands",
            "Teaching kinematic motion constraints before jerk-limited profiles",
        ],
        references: [
            "Biagiotti and Melchiorri, Trajectory Planning for Automatic Machines and Robots, 2008",
            "Siciliano and Khatib, Springer Handbook of Robotics, motion planning chapters",
        ],
        workedExample:
            "For D = 500, V = 100, A = 100, the acceleration distance is 50, so the robot accelerates for 1 time unit, cruises 400 at 100, and decelerates for 1 time unit, for a total of 6 time units.",
    },
};

export default module;
