/**
 * trapezoidal-velocity-profile.test.ts - Independent kinematics, closed-form
 * total time, symmetry, limits, frame shape, pseudocode coverage, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./trapezoidal-velocity-profile";

interface Case {
    distance: number;
    maxVelocity: number;
    acceleration: number;
    dt: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function closedFormTotal(c: Case): number {
    const limitDistance = (c.maxVelocity * c.maxVelocity) / (2 * c.acceleration);
    return 2 * limitDistance <= c.distance
        ? c.distance / c.maxVelocity + c.maxVelocity / c.acceleration
        : 2 * Math.sqrt(c.distance / c.acceleration);
}

function shapes(frames: VisualFrame[]): Set<number> {
    const code = mod.pseudocode ?? [];
    expect(code.length).toBeGreaterThanOrEqual(5);
    expect(code.length).toBeLessThanOrEqual(12);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        expect(frame.codeLineNumber).toBeTypeOf("number");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    return used;
}

const cases: Case[] = [
    { distance: 500, maxVelocity: 100, acceleration: 100, dt: 0.1 },
    { distance: 50, maxVelocity: 100, acceleration: 100, dt: 0.05 },
    { distance: 120, maxVelocity: 30, acceleration: 40, dt: 0.07 },
];

describe("Trapezoidal Velocity Profile", () => {
    it("matches the closed-form total time and covers exactly D", () => {
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1]!;
            expect(last.meta["totalTime"] as number).toBeCloseTo(closedFormTotal(c), 9);
            const positions = last.meta["positions"] as number[];
            const velocities = last.meta["velocities"] as number[];
            expect(positions[positions.length - 1]).toBeCloseTo(c.distance, 6);
            expect(velocities[velocities.length - 1]).toBe(0);
        }
    });

    it("respects the velocity and acceleration limits and stays monotone", () => {
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1]!;
            const positions = last.meta["positions"] as number[];
            const velocities = last.meta["velocities"] as number[];
            const times = last.meta["times"] as number[];
            expect(Math.max(...velocities)).toBeLessThanOrEqual(c.maxVelocity + 1e-9);
            for (let i = 0; i + 1 < positions.length; i += 1) {
                expect(positions[i + 1]!).toBeGreaterThanOrEqual(positions[i]! - 1e-9);
                const dt = times[i + 1]! - times[i]!;
                if (dt > 1e-12) {
                    expect(Math.abs(velocities[i + 1]! - velocities[i]!)).toBeLessThanOrEqual(
                        c.acceleration * dt + 1e-6,
                    );
                }
            }
        }
    });

    it("integrates the velocity samples back to the distance", () => {
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1]!;
            const velocities = last.meta["velocities"] as number[];
            const times = last.meta["times"] as number[];
            let area = 0;
            for (let i = 0; i + 1 < velocities.length; i += 1) {
                area += ((velocities[i]! + velocities[i + 1]!) / 2) * (times[i + 1]! - times[i]!);
            }
            expect(Math.abs(area - c.distance)).toBeLessThan(c.acceleration * c.dt * c.dt + 0.01);
        }
    });

    it("follows the piecewise kinematics at every sample", () => {
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1]!;
            const velocities = last.meta["velocities"] as number[];
            const positions = last.meta["positions"] as number[];
            const times = last.meta["times"] as number[];
            const peak = last.meta["peakVelocity"] as number;
            const tAccel = last.meta["tAccel"] as number;
            const total = last.meta["totalTime"] as number;
            for (let i = 0; i < times.length; i += 1) {
                const t = times[i]!;
                const v = velocities[i]!;
                const s = positions[i]!;
                expect(v).toBeGreaterThanOrEqual(0);
                expect(v).toBeLessThanOrEqual(peak + 1e-9);
                if (t < tAccel - 1e-9) {
                    expect(v).toBeCloseTo(c.acceleration * t, 6);
                    expect(s).toBeCloseTo(0.5 * c.acceleration * t * t, 6);
                } else if (t > total - tAccel + 1e-9) {
                    expect(v).toBeCloseTo(c.acceleration * (total - t), 6);
                } else {
                    expect(v).toBeCloseTo(peak, 6);
                }
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const used = shapes(collect());
        const code = mod.pseudocode ?? [];
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
