import { describe, expect, it } from "vitest";
import mod from "./kronecker-product";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function last(input: unknown = mod.defaultInput): VisualFrame {
    const list = frames(input);
    return list[list.length - 1] as VisualFrame;
}

/** Independent oracle: the four nested loops written out directly. */
function oracle(a: number[][], b: number[][]): number[][] {
    const rows = a.length * b.length;
    const cols = (a[0] as number[]).length * (b[0] as number[]).length;
    const out: number[][] = [];
    for (let r = 0; r < rows; r += 1) {
        const row: number[] = [];
        for (let c = 0; c < cols; c += 1) {
            const i = Math.floor(r / b.length);
            const j = Math.floor(c / (b[0] as number[]).length);
            row.push((a[i] as number[])[j] as number * ((b[r % b.length] as number[])[c % (b[0] as number[]).length] as number));
        }
        out.push(row);
    }
    return out;
}

describe("Kronecker Product", () => {
    it("matches the direct block construction", () => {
        const { a, b } = mod.defaultInput as { a: number[][]; b: number[][] };
        const final = last();
        expect(final.meta["result"]).toEqual(oracle(a, b));
        expect(final.meta["rows"]).toBe(a.length * b.length);
        expect(final.meta["cols"]).toBe((a[0] as number[]).length * (b[0] as number[]).length);
    });

    it("preserves the trace for square factors", () => {
        const a = [
            [1, 2],
            [3, 4],
        ];
        const b = [
            [0, 5],
            [6, 7],
        ];
        const result = last({ a, b }).meta["result"] as number[][];
        const trace = result.reduce((total, row, index) => total + (row[index] as number), 0);
        const traceA = (a[0] as number[])[0] as number + ((a[1] as number[])[1] as number);
        const traceB = (b[0] as number[])[0] as number + ((b[1] as number[])[1] as number);
        expect(trace).toBe(traceA * traceB);
    });

    it("obeys the mixed-product rule (A tensor B)(C tensor D) = AC tensor BD", () => {
        const a = [
            [1, 2],
            [3, 4],
        ];
        const b = [
            [0, 5],
            [6, 7],
        ];
        const c = [
            [1, 0],
            [2, 1],
        ];
        const d = [
            [2, 1],
            [0, 1],
        ];
        const multiply = (x: number[][], y: number[][]): number[][] =>
            x.map((row, i) =>
                y[0]!.map((_, j) => row.reduce((total, value, k) => total + value * (y[k]![j] as number), 0)),
            );
        const left = multiply(oracle(a, b), oracle(c, d));
        const right = oracle(multiply(a, c), multiply(b, d));
        expect(left).toEqual(right);
    });

    it("falls back safely on malformed matrices", () => {
        const final = last({ a: "nonsense", b: [] });
        expect((final.meta["result"] as number[][]).length).toBeGreaterThan(0);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        const used = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
