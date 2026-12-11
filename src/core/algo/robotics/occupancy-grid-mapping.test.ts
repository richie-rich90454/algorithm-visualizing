/**
 * occupancy-grid-mapping.test.ts - Independent ray-sampling oracle for the
 * log-odds map, bounds, frame shape, pseudocode coverage, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./occupancy-grid-mapping";

interface Measurement {
    pose: [number, number];
    angle: number;
    range: number;
    hit: boolean;
}

interface Input {
    width: number;
    height: number;
    measurements: Measurement[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function clamp(value: number): number {
    return Math.max(-4, Math.min(4, value));
}

/** Independent oracle: densely sample each ray and tally per-cell evidence. */
function expectedGrid(input: Input): number[] {
    const lHit = Math.log(0.7 / 0.3);
    const lMiss = Math.log(0.3 / 0.7);
    const counts = new Map<string, number>();
    const bump = (key: string, delta: number): void => {
        counts.set(key, (counts.get(key) ?? 0) + delta);
    };
    for (const meas of input.measurements) {
        const [px, py] = meas.pose;
        const dx = Math.cos(meas.angle);
        const dy = Math.sin(meas.angle);
        const start = `${Math.floor(px)},${Math.floor(py)}`;
        let validEndpoint: string | null = null;
        if (meas.hit) {
            const ex = Math.floor(px + dx * meas.range);
            const ey = Math.floor(py + dy * meas.range);
            if (ex >= 0 && ey >= 0 && ex < input.width && ey < input.height) {
                validEndpoint = `${ex},${ey}`;
            }
        }
        const seen = new Set<string>();
        const step = 0.005;
        for (let t = 0; t <= meas.range + 1e-9; t += step) {
            const x = Math.floor(px + dx * t);
            const y = Math.floor(py + dy * t);
            if (x < 0 || y < 0 || x >= input.width || y >= input.height) continue;
            seen.add(`${x},${y}`);
        }
        for (const key of seen) {
            if (key === start) continue;
            if (validEndpoint && key === validEndpoint) continue;
            bump(key, lMiss);
        }
        if (validEndpoint) bump(validEndpoint, lHit);
    }
    const grid = new Array<number>(input.width * input.height).fill(0);
    for (const [key, total] of counts) {
        const [x, y] = key.split(",").map(Number);
        grid[(y as number) * input.width + (x as number)] = clamp(total);
    }
    return grid;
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

describe("Occupancy Grid Mapping", () => {
    it("matches the independent sampled-ray log-odds oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        const last = frames[frames.length - 1]!;
        const grid = last.meta["grid"] as number[];
        const expected = expectedGrid(input);
        expect(grid.length).toBe(expected.length);
        for (let i = 0; i < grid.length; i += 1) {
            expect(grid[i]).toBeCloseTo(expected[i]!, 9);
        }
    });

    it("accumulates both occupied and free evidence within the clamp", () => {
        const frames = collect();
        const last = frames[frames.length - 1]!;
        const grid = last.meta["grid"] as number[];
        expect(grid.every((v) => v >= -4 && v <= 4)).toBe(true);
        expect(grid.some((v) => v > 0)).toBe(true);
        expect(grid.some((v) => v < 0)).toBe(true);
        expect(last.meta["occupied"] as number).toBeGreaterThan(0);
        expect(last.meta["free"] as number).toBeGreaterThan(0);
    });

    it("handles a single clean hit and a single clean miss", () => {
        const hit: Input = {
            width: 8,
            height: 6,
            measurements: [{ pose: [0.5, 2.5], angle: 0, range: 5, hit: true }],
        };
        const hitFrames = collect(hit);
        const hitGrid = hitFrames[hitFrames.length - 1]!.meta["grid"] as number[];
        expect(hitGrid[2 * 8 + 5]).toBeCloseTo(Math.log(0.7 / 0.3), 9);
        expect(hitGrid[2 * 8 + 2]).toBeCloseTo(Math.log(0.3 / 0.7), 9);
        const miss: Input = {
            width: 8,
            height: 6,
            measurements: [{ pose: [0.5, 2.5], angle: 0, range: 5, hit: false }],
        };
        const missFrames = collect(miss);
        const missGrid = missFrames[missFrames.length - 1]!.meta["grid"] as number[];
        expect(missGrid.every((v) => v <= 0)).toBe(true);
        expect(missGrid[2 * 8 + 5]).toBeCloseTo(Math.log(0.3 / 0.7), 9);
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
