/**
 * tree-chromatic-symmetric-function.test.ts - Independent set-partition
 * oracle, chromatic-polynomial specialization, frame shape, pseudocode
 * coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-chromatic-symmetric-function";
import type { VisualFrame } from "@/types";

const PARENT: Record<string, string | null> = { B: "A", C: "B", D: "C", E: "D" };
const IDS = ["A", "B", "C", "D", "E"];

function adjacency(): Map<string, Set<string>> {
    const map = new Map<string, Set<string>>(IDS.map((id) => [id, new Set<string>()]));
    for (const [child, parent] of Object.entries(PARENT)) {
        if (parent) {
            map.get(child)!.add(parent);
            map.get(parent)!.add(child);
        }
    }
    return map;
}

function factorial(value: number): number {
    let result = 1;
    for (let i = 2; i <= value; i += 1) result *= i;
    return result;
}

/** Independent oracle: enumerate set partitions, keep independent blocks, weight by prod(m_s!). */
function oracleCoefficients(): Map<string, number> {
    const neighbors = adjacency();
    const blocks: string[][] = [];
    const result = new Map<string, number>();
    const visit = (index: number): void => {
        if (index === IDS.length) {
            for (const block of blocks) {
                for (let a = 0; a < block.length; a += 1) {
                    for (let b = a + 1; b < block.length; b += 1) {
                        if (neighbors.get(block[a]!)!.has(block[b]!)) return;
                    }
                }
            }
            const sizes = blocks.map((block) => block.length);
            const key = [...sizes].sort((a, b) => b - a).join("+");
            const multiplicity = new Map<number, number>();
            for (const size of sizes) multiplicity.set(size, (multiplicity.get(size) ?? 0) + 1);
            let weight = 1;
            for (const count of multiplicity.values()) weight *= factorial(count);
            result.set(key, (result.get(key) ?? 0) + weight);
            return;
        }
        for (const block of blocks) {
            block.push(IDS[index]!);
            visit(index + 1);
            block.pop();
        }
        blocks.push([IDS[index]!]);
        visit(index + 1);
        blocks.pop();
    };
    visit(0);
    return result;
}

function choose(n: number, k: number): number {
    return factorial(n) / (factorial(k) * factorial(n - k));
}

/** Number of monomials of shape lambda in n variables. */
function monomialCount(key: string, n: number): number {
    const parts = key.split("+").map(Number);
    const multiplicity = new Map<number, number>();
    for (const part of parts) multiplicity.set(part, (multiplicity.get(part) ?? 0) + 1);
    let denominator = 1;
    for (const count of multiplicity.values()) denominator *= factorial(count);
    return choose(n, parts.length) * (factorial(parts.length) / denominator);
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function coefficientsOf(frames: VisualFrame[]): Map<string, number> {
    const map = new Map<string, number>();
    for (const entry of frames.at(-1)!.meta["coefficients"] as string[]) {
        const [key, value] = entry.split(":");
        map.set(key!, Number(value));
    }
    return map;
}

describe("Tree Chromatic Symmetric Function", () => {
    it("matches an independent set-partition oracle", () => {
        expect(coefficientsOf(collect(mod.defaultInput))).toEqual(oracleCoefficients());
    });

    it("specializes to the chromatic polynomial at five colors", () => {
        const coefficients = coefficientsOf(collect(mod.defaultInput));
        let value = 0;
        for (const [key, coefficient] of coefficients) {
            value += coefficient * monomialCount(key, 5);
        }
        const expected = 5 * 4 ** (IDS.length - 1);
        expect(value).toBe(expected);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) expect(entity.type).toBe("node");
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
