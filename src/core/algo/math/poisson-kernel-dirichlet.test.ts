/** Harmonic-reproduction oracle (cosine boundary gives r cos theta), plus frame shape and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./poisson-kernel-dirichlet";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function resultFrames(input: unknown = mod.defaultInput): VisualFrame[] {
    return frames(input).filter((frame) => frame.codeLineNumber === 5);
}

describe("Poisson Kernel (Dirichlet Problem)", () => {
    it("reproduces the harmonic r cos(theta) for a cosine boundary", () => {
        const list = resultFrames();
        expect(list.length).toBeGreaterThan(0);
        for (const frame of list) {
            const radius = frame.meta["radius"] as number;
            const theta = frame.meta["theta"] as number;
            const u = frame.meta["u"] as number;
            expect(Math.abs(u - radius * Math.cos(theta))).toBeLessThan(1e-3);
        }
    });

    it("obeys the maximum principle", () => {
        for (const frame of resultFrames()) {
            expect(Math.abs(frame.meta["u"] as number)).toBeLessThanOrEqual(1 + 1e-9);
        }
    });

    it("reproduces a constant boundary up to the sampling error", () => {
        const boundary = new Array<number>(16).fill(5);
        for (const frame of resultFrames({ boundary })) {
            expect(Math.abs((frame.meta["u"] as number) - 5)).toBeLessThan(1e-3);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = new Set<string>();
            frame.entities.forEach((entity) => {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
            });
            lines.add(frame.codeLineNumber as number);
        });
        (mod.pseudocode ?? []).forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
