/**
 * bertrands-paradox.test.ts - Independent chord-length formula, analytic
 * probabilities, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bertrands-paradox";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.meta["r"] === "number") {
            expect(frame.entities.length).toBe(4);
            expect(frame.edges.length).toBe(1);
        } else {
            expect(frame.entities.length).toBe(1);
            expect(frame.edges.length).toBe(0);
        }
    });
}

describe("BertrandsParadox", () => {
    it("uses the chord-length formula and keeps midpoints inside the circle", () => {
        const frames = [...mod.run({ samples: 50, seed: 3 })];
        checkFrames(frames);
        for (const frame of frames) {
            if (typeof frame.meta["r"] !== "number") continue;
            const r = Number(frame.meta["r"]);
            expect(r).toBeLessThanOrEqual(1 + 1e-9);
            expect(Number(frame.meta["length"])).toBeCloseTo(2 * Math.sqrt(Math.max(0, 1 - r * r)), 9);
        }
    });

    it("approaches one third, one half, and one quarter for the three rules", () => {
        const frames = [...mod.run({ samples: 800, seed: 5 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const estimates = final?.["estimates"] as Array<{ method: string; estimate: number }>;
        const byMethod = new Map(estimates.map((e) => [e.method, e.estimate]));
        expect(byMethod.get("endpoints")).toBeCloseTo(1 / 3, 1);
        expect(byMethod.get("radial")).toBeCloseTo(1 / 2, 1);
        expect(byMethod.get("midpoint")).toBeCloseTo(1 / 4, 1);
        expect(Math.abs((byMethod.get("endpoints") ?? 0) - 1 / 3)).toBeLessThan(0.07);
        expect(Math.abs((byMethod.get("radial") ?? 0) - 1 / 2)).toBeLessThan(0.07);
        expect(Math.abs((byMethod.get("midpoint") ?? 0) - 1 / 4)).toBeLessThan(0.07);
    });

    it("is deterministic for the same seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
