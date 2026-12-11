/** largest-number.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./largest-number";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every ordering for small inputs. */
function bruteLargest(values: number[]): string {
    if (values.length === 0) return "";
    let best = "";
    const used = new Array(values.length).fill(false);
    const walk = (prefix: string): void => {
        if (prefix.length > 0 && prefix > best) best = prefix;
        for (let i = 0; i < values.length; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            walk(prefix + String(values[i]));
            used[i] = false;
        }
    };
    walk("");
    return values.length === 0 ? "" : /^0+$/.test(best) ? "0" : best;
}

function finalResult(frames: ReturnType<typeof collect>): string {
    return String(frames[frames.length - 1]!.meta.result ?? "");
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("LargestNumber", () => {
    it("matches the brute-force permutation oracle on small inputs", () => {
        const rnd = seeded(31337);
        for (let t = 0; t < 80; t += 1) {
            const n = Math.floor(rnd() * 7);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 100));
            expect(finalResult(collect(input))).toBe(bruteLargest(input));
        }
    });

    it("keeps every adjacent pair in comparator order for larger inputs", () => {
        const rnd = seeded(808);
        for (let t = 0; t < 40; t += 1) {
            const n = 8 + Math.floor(rnd() * 8);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 1000));
            const frames = collect(input);
            const values = frames[frames.length - 1]!.entities.map((e) => e.value as number);
            expect([...values].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
            for (let i = 0; i + 1 < values.length; i += 1) {
                const left = values[i] as number;
                const right = values[i + 1] as number;
                expect(`${left}${right}` >= `${right}${left}`).toBe(true);
            }
        }
    });

    it("handles empty, singleton, and all-zero inputs", () => {
        expect(finalResult(collect([]))).toBe("");
        expect(finalResult(collect([7]))).toBe("7");
        expect(finalResult(collect([0, 0, 0]))).toBe("0");
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("number");
            }
        });
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                values: f.entities.map((e) => e.value),
                states: f.entities.map((e) => e.state),
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
