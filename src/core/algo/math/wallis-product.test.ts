/**
 * wallis-product.test.ts
 * The final estimate is checked against an independent partial product, and
 * against the known value of pi. Frame shape, determinism, and termination are
 * checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./wallis-product";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(terms: number): number {
    let product = 1;
    for (let k = 1; k <= terms; k += 1) {
        const square = (2 * k) * (2 * k);
        product *= square / (square - 1);
    }
    return 2 * product;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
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

describe("Wallis Product", () => {
    for (const terms of [1, 2, 5, 12, 40]) {
        it(`matches the partial product for ${terms} terms`, () => {
            const list = frames({ terms });
            const final = list[list.length - 1]?.meta;
            const expected = reference(terms);
            expect(final?.["estimate"] as number).toBeCloseTo(expected, 12);
            expect(final?.["product"] as number).toBeCloseTo(expected / 2, 12);
            expect(final?.["terms"]).toBe(terms);
        });
    }

    it("approaches pi and the partial products increase", () => {
        const list = frames({ terms: 12 });
        const final = list[list.length - 1]?.meta;
        expect(Math.abs((final?.["estimate"] as number) - Math.PI)).toBeLessThan(0.1);
        const products = list
            .filter((frame) => frame.meta["product"] !== undefined)
            .map((frame) => frame.meta["product"] as number);
        for (let i = 1; i < products.length; i += 1) {
            expect(products[i] as number).toBeGreaterThanOrEqual((products[i - 1] as number) - 1e-12);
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
        for (const odd of [null, undefined, {}, { terms: "x" }, { terms: -5 }, { terms: 1e9 }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
