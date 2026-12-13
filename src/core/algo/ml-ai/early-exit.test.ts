/**
 * early-exit.test.ts - Independent routing oracle, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./early-exit";
import type { VisualFrame } from "@/types";

interface Input {
    confidences: number[][];
    exitCosts: number[];
    threshold: number;
}

function reference(input: Input): { routes: number[]; totalCost: number } {
    const routes = input.confidences.map((row) => {
        const first = row.findIndex((value) => value >= input.threshold);
        return first >= 0 ? first : row.length - 1;
    });
    const totalCost = routes.reduce((sum, route) => sum + input.exitCosts[route]!, 0);
    return { routes, totalCost };
}

function checkFrames(frames: VisualFrame[], exits: number, samples: number): void {
    expect(frames.length).toBe(1 + samples * 4 + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(exits);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Early Exit Inference", () => {
    it("matches an independent routing scan", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.confidences[0]!.length, input.confidences.length);
        const expected = reference(input);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["routes"]).toEqual(expected.routes);
        expect(Number(meta?.["totalCost"])).toBe(expected.totalCost);
        expect(Number(meta?.["averageCost"])).toBeCloseTo(expected.totalCost / input.confidences.length, 12);
    });

    it("always picks the first passing exit", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const routeFrames = frames.filter((frame) => frame.codeLineNumber === 3);
        routeFrames.forEach((frame, s) => {
            const route = Number(frame.meta["route"]);
            const row = input.confidences[s]!;
            if (row.some((value) => value >= input.threshold)) {
                expect(row[route]!).toBeGreaterThanOrEqual(input.threshold);
                for (let earlier = 0; earlier < route; earlier += 1) {
                    expect(row[earlier]!).toBeLessThan(input.threshold);
                }
            } else {
                expect(route).toBe(row.length - 1);
            }
        });
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a[a.length - 1]?.meta).toEqual(b[b.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(23);
        expect(generator.next().done).toBe(true);
    });
});
