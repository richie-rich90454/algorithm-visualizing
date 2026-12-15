/**
 * viete-pi-formula.test.ts
 * The final estimate is compared with an independent nested-radical product
 * and with the known value of pi. Frame shape, determinism, and termination
 * are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./viete-pi-formula";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(terms: number): { estimate: number; product: number } {
    let radical = 0;
    let product = 1;
    for (let k = 0; k < terms; k += 1) {
        radical = Math.sqrt(2 + radical);
        product *= radical / 2;
    }
    return { estimate: 2 / product, product };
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

describe("Viete's Formula for Pi", () => {
    for (const terms of [1, 2, 5, 10, 20]) {
        it(`matches the reference product for ${terms} terms`, () => {
            const list = frames({ terms });
            const final = list[list.length - 1]?.meta;
            const expected = reference(terms);
            expect(final?.["estimate"] as number).toBeCloseTo(expected.estimate, 12);
            expect(final?.["product"] as number).toBeCloseTo(expected.product, 12);
            expect(final?.["terms"]).toBe(terms);
        });
    }

    it("approaches pi from below and improves with more factors", () => {
        const few = frames({ terms: 4 });
        const many = frames({ terms: 12 });
        const fewError = few[few.length - 1]?.meta["error"] as number;
        const manyError = many[many.length - 1]?.meta["error"] as number;
        expect(manyError).toBeLessThan(fewError);
        expect(manyError).toBeLessThan(1e-3);
        expect(many[many.length - 1]?.meta["estimate"] as number).toBeLessThan(Math.PI);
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
