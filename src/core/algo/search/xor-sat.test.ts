import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./xor-sat";

interface Equation {
    coefficients: number[];
    rhs: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function satisfies(solution: number[], equations: Equation[], n: number): boolean {
    for (const equation of equations) {
        let parity = 0;
        for (let c = 0; c < n; c += 1) {
            if (((equation.coefficients[c] ?? 0) & 1) === 1 && solution[c] === 1) parity ^= 1;
        }
        if (parity !== (equation.rhs & 1)) return false;
    }
    return true;
}

function bruteSatisfiable(equations: Equation[], n: number): boolean {
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const assignment = Array.from({ length: n }, (_, c) => (mask >> c) & 1);
        if (satisfies(assignment, equations, n)) return true;
    }
    return false;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
    });
}

describe("XOR-SAT", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.length).toBeLessThan(400);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("returns a solution that satisfies the default system", () => {
        const { variables, equations } = mod.defaultInput as {
            variables: number;
            equations: Equation[];
        };
        const last = collect(mod.defaultInput).pop() as VisualFrame;
        expect(Boolean(last.meta.satisfiable)).toBe(bruteSatisfiable(equations, variables));
        const solution = last.meta.solution as number[];
        expect(satisfies(solution, equations, variables)).toBe(true);
    });

    it("matches brute force across random systems", () => {
        let seed = 97531;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 150; trial += 1) {
            const n = next() % 7;
            const m = next() % 7;
            const equations: Equation[] = Array.from({ length: m }, () => ({
                coefficients: Array.from({ length: n }, () => next() & 1),
                rhs: next() & 1,
            }));
            const frames = collect({ variables: n, equations });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = bruteSatisfiable(equations, n);
            expect(Boolean(last.meta.satisfiable)).toBe(expected);
            if (expected) {
                expect(satisfies(last.meta.solution as number[], equations, n)).toBe(true);
            } else {
                expect(last.meta.solution).toBe(null);
            }
        }
    });

    it("detects a direct contradiction", () => {
        const last = collect({
            variables: 1,
            equations: [
                { coefficients: [1], rhs: 0 },
                { coefficients: [1], rhs: 1 },
            ],
        }).pop() as VisualFrame;
        expect(Boolean(last.meta.satisfiable)).toBe(false);
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });
});
