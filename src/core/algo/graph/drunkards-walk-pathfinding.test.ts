/** drunkards-walk-pathfinding.test.ts - Walk validity, determinism, budget, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./drunkards-walk-pathfinding";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Drunkard's Walk Pathfinding", () => {
    it("follows real edges and respects the step budget", () => {
        const task = mod.defaultInput as {
            graph: Record<string, string[]>;
            maxSteps: number;
            start: string;
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        const trail = String(finalMeta?.["trail"] ?? "")
            .split(" ")
            .filter(Boolean);
        expect(trail.length).toBeLessThanOrEqual(task.maxSteps);
        let at = task.start;
        for (const hop of trail) {
            const [from, to] = hop.split("->") as [string, string];
            expect(from).toBe(at);
            expect(task.graph[from] ?? []).toContain(to);
            at = to;
        }
        expect(finalMeta?.["current"]).toBe(at);
        const visits = Object.values(finalMeta?.["visits"] as Record<string, number>);
        expect(visits.reduce((sum, count) => sum + count, 0)).toBe(trail.length + 1);
    });

    it("never reaches a target in a disconnected component", () => {
        const input = {
            graph: { A: ["B"], B: ["A"], C: [] },
            start: "A",
            target: "C",
            seed: 7,
            maxSteps: 12,
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(finalMeta?.["reached"]).toBe(false);
        expect(finalMeta?.["steps"]).toBe(12);
    });

    it("is deterministic for a fixed seed", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
