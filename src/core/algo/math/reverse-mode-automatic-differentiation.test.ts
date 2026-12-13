import { describe, expect, it } from "vitest";
import mod from "./reverse-mode-automatic-differentiation";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Reverse-Mode Automatic Differentiation", () => {
    it("matches the analytic gradient of x*y + sin(x)", () => {
        for (const [x, y] of [
            [2, 3],
            [1, 1],
            [-2, 0.5],
            [0.25, -4],
        ] as const) {
            const list = frames({ x, y });
            checkShape(list);
            const gradient = list[list.length - 1]?.meta["gradient"] as number[];
            expect(gradient).toHaveLength(2);
            expect(gradient[0]).toBeCloseTo(y + Math.cos(x), 9);
            expect(gradient[1]).toBeCloseTo(x, 9);
        }
    });

    it("starts every adjoint at zero and ends with the output adjoint consumed", () => {
        const list = frames({ x: 2, y: 3 });
        const first = list[0]?.meta["adjoints"] as number[];
        expect(first.every((value) => value === 0)).toBe(true);
        const last = list[list.length - 1]?.meta["adjoints"] as number[];
        expect(last).toHaveLength(5);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
