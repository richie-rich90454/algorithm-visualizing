import { describe, expect, it } from "vitest";
import mod from "./denesting-radicals";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function valueLabeled(list: VisualFrame[], prefix: string): number | undefined {
    const last = list[list.length - 1];
    const entity = last?.entities.find((item) => item.label.startsWith(`${prefix} = `));
    return entity ? Number(entity.label.split(" = ")[1]) : undefined;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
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

describe("Denesting Radicals", () => {
    it("squares back to the original radical", () => {
        const cases: Array<[number, number, number]> = [
            [5, 24, 1],
            [7, 40, 1],
            [5, 24, -1],
            [4, 0, 1],
            [9, 80, 1],
        ];
        for (const [a, b, sign] of cases) {
            const list = frames({ a, b, sign });
            const last = list[list.length - 1];
            const squared = Number(last?.entities[last.entities.length - 1]?.value);
            expect(squared).toBeCloseTo(a + sign * Math.sqrt(b), 9);
        }
    });

    it("splits into p and q with p·q = √b / 2", () => {
        for (const [a, b] of [[5, 24], [7, 40], [9, 80]] as Array<[number, number]>) {
            const list = frames({ a, b, sign: 1 });
            const p = valueLabeled(list, "p") as number;
            const q = valueLabeled(list, "q") as number;
            expect(p * q).toBeCloseTo(Math.sqrt(b) / 2, 9);
            expect(p * p + q * q).toBeCloseTo(a, 9);
        }
    });

    it("stops cleanly when the radical does not denest", () => {
        const list = frames({ a: 5, b: 2, sign: 1 });
        const last = list[list.length - 1];
        expect(last?.codeLineNumber).toBe(2);
        expect(() => frames({ a: -1, b: 4 })).not.toThrow();
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames());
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
