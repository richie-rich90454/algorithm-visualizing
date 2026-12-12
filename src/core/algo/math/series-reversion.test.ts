import { describe, expect, it } from "vitest";
import mod from "./series-reversion";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: truncated composition f(g) with no shared code. */
function compose(f: number[], g: number[], limit: number): number[] {
    const out = new Array<number>(limit).fill(0);
    let power: number[] = [1];
    for (const coefficient of f) {
        for (let i = 0; i < power.length && i < limit; i += 1) {
            out[i] = (out[i] ?? 0) + coefficient * (power[i] as number);
        }
        const next = new Array<number>(Math.min(power.length + g.length - 1, limit)).fill(0);
        for (let i = 0; i < power.length; i += 1) {
            for (let j = 0; j < g.length && i + j < limit; j += 1) {
                next[i + j] = (next[i + j] ?? 0) + (power[i] as number) * (g[j] as number);
            }
        }
        power = next;
    }
    return out;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Power Series Reversion", () => {
    it("reverts x + x^2 to the alternating Catalan series", () => {
        const list = frames({ f: [0, 1, 1], order: 6 });
        checkShape(list);
        const g = list[list.length - 1]?.meta["inverse"] as number[];
        const expected = [0, 1, -1, 2, -5, 14, -42];
        expected.forEach((value, index) => expect(g[index]).toBeCloseTo(value, 9));
    });

    it("produces a composition equal to x modulo the requested order", () => {
        for (const f of [
            [0, 1, 1],
            [0, 2, -1, 3],
            [0, -1, 0, 0.5],
        ]) {
            const order = 7;
            const list = frames({ f, order });
            const g = list[list.length - 1]?.meta["inverse"] as number[];
            const h = compose(f, g, order + 1);
            expect(h[1]).toBeCloseTo(1, 9);
            for (let n = 2; n <= order; n += 1) expect(h[n]).toBeCloseTo(0, 9);
        }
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
