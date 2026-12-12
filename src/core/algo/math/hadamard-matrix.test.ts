/**
 * hadamard-matrix.test.ts
 * The final matrix is compared with an independent Sylvester construction and
 * checked for orthogonality. Frame shape, determinism, and termination are
 * checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hadamard-matrix";

type Matrix = number[][];

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(order: number): Matrix {
    let H: Matrix = [[1]];
    while (H.length < order) {
        const n = H.length;
        const next: Matrix = Array.from({ length: 2 * n }, () => new Array<number>(2 * n).fill(0));
        for (let r = 0; r < n; r += 1) {
            for (let c = 0; c < n; c += 1) {
                const value = (H[r] as number[])[c] as number;
                (next[r] as number[])[c] = value;
                (next[r] as number[])[c + n] = value;
                (next[r + n] as number[])[c] = value;
                (next[r + n] as number[])[c + n] = -value;
            }
        }
        H = next;
    }
    return H;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Hadamard Matrix Construction", () => {
    for (const order of [1, 2, 4, 8, 16]) {
        it(`builds an orthogonal matrix of order ${order}`, () => {
            const list = frames({ order });
            const meta = list[list.length - 1]?.meta;
            const matrix = meta?.["matrix"] as Matrix;
            expect(matrix).toEqual(reference(order));
            expect(meta?.["orthogonal"]).toBe(true);
            for (let i = 0; i < order; i += 1) {
                for (let j = 0; j < order; j += 1) {
                    expect(Math.abs((matrix[i] as number[])[j] as number)).toBe(1);
                    let sum = 0;
                    for (let c = 0; c < order; c += 1) sum += ((matrix[i] as number[])[c] as number) * ((matrix[j] as number[])[c] as number);
                    expect(sum).toBe(i === j ? order : 0);
                }
            }
        });
    }

    it("handles non-power-of-two orders without throwing", () => {
        for (const order of [3, 5, 7, 0, -4]) {
            const list = frames({ order });
            expect(list.length).toBeGreaterThan(0);
            expect(list[0]?.entities.length).toBeGreaterThan(0);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { order: "x" }, { order: 3 }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
