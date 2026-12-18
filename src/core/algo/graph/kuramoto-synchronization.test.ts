import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kuramoto-synchronization";

const TAU = 2 * Math.PI;
const normalize = (angle: number): number => ((angle % TAU) + TAU) % TAU;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function recomputeOrder(phases: Record<string, number>): number {
    const values = Object.values(phases);
    const x = values.reduce((sum, value) => sum + Math.cos(value), 0) / values.length;
    const y = values.reduce((sum, value) => sum + Math.sin(value), 0) / values.length;
    return Math.hypot(x, y);
}

describe("Kuramoto Synchronization", () => {
    it("reports the order parameter implied by the phases on every frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames) {
            const phases = frame.meta["phases"] as Record<string, number>;
            expect(frame.meta["orderParameter"] as number).toBeCloseTo(recomputeOrder(phases), 12);
            const r = frame.meta["orderParameter"] as number;
            expect(r).toBeGreaterThanOrEqual(0);
            expect(r).toBeLessThanOrEqual(1 + 1e-12);
        }
    });

    it("free phases advance exactly at their natural frequencies when coupling is zero", () => {
        const input = {
            oscillators: 6,
            coupling: 0,
            steps: 10,
            dt: 0.1,
            frequencySpread: 0.5,
            seed: 4,
        };
        const frames = [...mod.run(input)];
        const first = frames[0]!;
        const last = frames.at(-1)!;
        const initial = first.meta["phases"] as Record<string, number>;
        const frequencies = first.meta["frequencies"] as Record<string, number>;
        const final = last.meta["phases"] as Record<string, number>;
        for (const label of Object.keys(initial)) {
            expect(final[label] as number).toBeCloseTo(
                normalize(
                    (initial[label] as number) +
                        input.steps * input.dt * (frequencies[label] as number),
                ),
                9,
            );
        }
    });

    it("does not decrease the order parameter for identical frequencies with small steps", () => {
        const frames = [
            ...mod.run({
                oscillators: 6,
                coupling: 2,
                steps: 40,
                dt: 0.02,
                frequencySpread: 0,
                seed: 2,
            }),
        ];
        let previous = -1;
        for (const frame of frames) {
            const r = frame.meta["orderParameter"] as number;
            expect(r).toBeGreaterThanOrEqual(previous - 1e-6);
            previous = r;
        }
        expect(previous).toBeGreaterThan((frames[0]!.meta["orderParameter"] as number) - 1e-9);
    });

    it("references every pseudocode line", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(a.length);
        expect(generator.next().done).toBe(true);
    });
});
