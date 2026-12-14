/**
 * minimum-exposure-path.test.ts - Checks against Bellman-Ford on the grid.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import exposure from "./minimum-exposure-path";

const INPUT = exposure.defaultInput as {
    rows: number;
    cols: number;
    start: [number, number];
    goal: [number, number];
    sensor: [number, number];
};

const intensity = (r: number, c: number): number =>
    Math.round(100 / (1 + (r - INPUT.sensor[0]) ** 2 + (c - INPUT.sensor[1]) ** 2));

/** Independent Bellman-Ford relaxation to a fixed point. */
function oracle(): number {
    const { rows, cols } = INPUT;
    const key = (r: number, c: number): number => r * cols + c;
    const dist = new Array<number>(rows * cols).fill(Infinity);
    dist[key(INPUT.start[0], INPUT.start[1])] = intensity(INPUT.start[0], INPUT.start[1]);
    for (let pass = 0; pass < rows * cols; pass += 1) {
        let changed = false;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const u = key(r, c);
                if (!Number.isFinite(dist[u])) continue;
                for (const [dr, dc] of [
                    [-1, 0],
                    [0, 1],
                    [1, 0],
                    [0, -1],
                ] as Array<[number, number]>) {
                    const vr = r + dr;
                    const vc = c + dc;
                    if (vr < 0 || vr >= rows || vc < 0 || vc >= cols) continue;
                    const v = key(vr, vc);
                    const candidate = (dist[u] as number) + intensity(vr, vc);
                    if (candidate < (dist[v] ?? Infinity) - 1e-12) {
                        dist[v] = candidate;
                        changed = true;
                    }
                }
            }
        }
        if (!changed) break;
    }
    return Number((dist[key(INPUT.goal[0], INPUT.goal[1])] as number).toFixed(1));
}

function allFrames(): VisualFrame[] {
    return [...exposure.run(exposure.defaultInput)];
}

describe("Minimum Exposure Path", () => {
    it("matches the Bellman-Ford oracle and returns a valid path", () => {
        const frames = allFrames();
        const last = frames[frames.length - 1]!;
        const cost = last.meta["cost"] as number;
        expect(cost).toBe(oracle());
        const path = last.meta["path"] as number[];
        const { cols } = INPUT;
        expect(path[0]).toBe(INPUT.start[0] * cols + INPUT.start[1]);
        expect(path[path.length - 1]).toBe(INPUT.goal[0] * cols + INPUT.goal[1]);
        let sum = 0;
        for (let i = 0; i < path.length; i += 1) {
            const r = Math.floor((path[i] as number) / cols);
            const c = (path[i] as number) % cols;
            sum += intensity(r, c);
            if (i > 0) {
                const pr = Math.floor((path[i - 1] as number) / cols);
                const pc = (path[i - 1] as number) % cols;
                expect(Math.abs(r - pr) + Math.abs(c - pc)).toBe(1);
            }
        }
        expect(sum).toBe(cost);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = allFrames();
        const lineCount = (exposure.pseudocode ?? []).length;
        const seen = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            seen.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(seen.has(line)).toBe(true);
    });

    it("terminates with a finite number of frames", () => {
        let count = 0;
        for (const _ of exposure.run(exposure.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(5000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(allFrames())).toBe(JSON.stringify(allFrames()));
    });
});
