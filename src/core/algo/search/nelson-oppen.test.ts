/**
 * nelson-oppen.test.ts – Companion test for Nelson-Oppen Combination.
 */
import { describe, expect, it } from "vitest";
import mod from "./nelson-oppen";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Model = [number, number, number];

function evalTerm(term: string, [x, y, z]: Model): number {
    switch (term) {
        case "x":
            return x;
        case "y":
            return y;
        case "z":
            return z;
        case "f(x)":
            return x;
        case "f(y)":
            return y;
        case "f(z)":
            return z;
        default:
            return Number.NaN;
    }
}

describe("Nelson-Oppen Combination", () => {
    it("reports equalities and disequalities that hold in every model", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;

        const models: Model[] = [];
        for (let x = -6; x <= 6; x += 1) {
            for (let y = -6; y <= 6; y += 1) {
                for (let z = -6; z <= 6; z += 1) {
                    if (x === y + 1 && y === z) models.push([x, y, z]);
                }
            }
        }
        expect(models.length).toBeGreaterThan(0);
        expect(final.meta.satisfiable).toBe(true);

        const equalities = final.meta.equalities as string[][];
        const disequalities = final.meta.disequalities as string[][];
        expect(equalities.length).toBeGreaterThan(0);
        expect(disequalities.length).toBeGreaterThan(0);

        for (const [a, b] of equalities) {
            expect(models.every((model) => evalTerm(a!, model) === evalTerm(b!, model))).toBe(true);
        }
        for (const [a, b] of disequalities) {
            expect(models.every((model) => evalTerm(a!, model) !== evalTerm(b!, model))).toBe(true);
        }
    });

    it("emits well-formed frames with edges that reference present entities", () => {
        const frames = collect(mod.defaultInput);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates", () => {
        expect(collect(mod.defaultInput).length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
