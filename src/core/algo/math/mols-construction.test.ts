/** Independent Latin/orthogonality checks, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./mols-construction";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function isLatin(square: number[][]): boolean {
    const order = square.length;
    const expected = Array.from({ length: order }, (_, index) => index).join(",");
    for (let row = 0; row < order; row += 1) {
        const values = [...(square[row] ?? [])].sort((a, b) => a - b).join(",");
        if (values !== expected) return false;
    }
    for (let col = 0; col < order; col += 1) {
        const values = square.map((row) => row[col] as number).sort((a, b) => a - b).join(",");
        if (values !== expected) return false;
    }
    return true;
}

function orthogonal(first: number[][], second: number[][]): boolean {
    const order = first.length;
    const pairs = new Set<string>();
    for (let row = 0; row < order; row += 1) {
        for (let col = 0; col < order; col += 1) {
            pairs.add(`${first[row]?.[col]},${second[row]?.[col]}`);
        }
    }
    return pairs.size === order * order;
}

describe("Mutually Orthogonal Latin Squares", () => {
    it("produces well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("builds Latin squares that are pairwise orthogonal", () => {
        for (const order of [2, 3, 5, 7]) {
            const list = frames({ order });
            const final = list[list.length - 1];
            const squares = final?.meta["squaresData"] as number[][][];
            expect(squares.length).toBe(order - 1);
            squares.forEach((square) => expect(isLatin(square)).toBe(true));
            for (let a = 0; a < squares.length; a += 1) {
                for (let b = a + 1; b < squares.length; b += 1) {
                    expect(orthogonal(squares[a] as number[][], squares[b] as number[][])).toBe(true);
                }
            }
            expect(final?.meta["allOrthogonal"]).toBe(true);
        }
    });

    it("rounds a composite order down to a prime", () => {
        const final = frames({ order: 6 }).at(-1);
        expect(final?.meta["order"]).toBe(5);
        expect((final?.meta["squaresData"] as number[][][]).length).toBe(4);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
