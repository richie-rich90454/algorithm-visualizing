/**
 * symmetry-breaking.test.ts – Companion test for Value-Precedence Symmetry Breaking.
 */
import { describe, expect, it } from "vitest";
import mod from "./symmetry-breaking";

function collect(input: unknown) {
    return [...mod.run(input)];
}

const VERTICES = 4;
const ADJACENCY = [
    [1, 3],
    [0, 2],
    [1, 3],
    [2, 0],
];
const COLORS = 3;

function orbitCount(): number {
    const canonical = new Set<string>();
    const total = COLORS ** VERTICES;
    for (let code = 0; code < total; code += 1) {
        const coloring: number[] = [];
        let rest = code;
        for (let vertex = 0; vertex < VERTICES; vertex += 1) {
            coloring.push(rest % COLORS);
            rest = Math.floor(rest / COLORS);
        }
        const proper = coloring.every((color, vertex) =>
            ADJACENCY[vertex]!.every((neighbor) => coloring[neighbor] !== color),
        );
        if (!proper) continue;
        const renamed = new Map<number, number>();
        const signature = coloring
            .map((color) => {
                if (!renamed.has(color)) renamed.set(color, renamed.size);
                return renamed.get(color)!;
            })
            .join("");
        canonical.add(signature);
    }
    return canonical.size;
}

describe("Symmetry Breaking (Value Precedence)", () => {
    it("finds exactly one representative per color orbit", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        expect(final.meta.solutions).toBe(orbitCount());
        expect(final.meta.solutions).toBe(3);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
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
