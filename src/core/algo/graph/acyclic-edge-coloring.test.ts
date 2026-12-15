/**
 * acyclic-edge-coloring.test.ts – Structural checks plus an independent
 * brute-force oracle for the minimum number of colors on K4.
 */

import { describe, expect, it } from "vitest";
import mod from "./acyclic-edge-coloring";

const PAIRS: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["A", "D"],
    ["B", "C"],
    ["B", "D"],
    ["C", "D"],
];

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function isProper(colors: number[]): boolean {
    for (let i = 0; i < PAIRS.length; i += 1) {
        for (let j = i + 1; j < PAIRS.length; j += 1) {
            const [a, b] = PAIRS[i] as [string, string];
            const [c, d] = PAIRS[j] as [string, string];
            const shares = a === c || a === d || b === c || b === d;
            if (shares && colors[i] === colors[j]) return false;
        }
    }
    return true;
}

function isAcyclic(colors: number[]): boolean {
    const used = new Set(colors);
    for (const first of used) {
        for (const second of used) {
            if (second <= first) continue;
            const parent = new Map<string, string>();
            const find = (x: string): string => {
                parent.set(x, parent.get(x) ?? x);
                let root = x;
                while (parent.get(root) !== root) root = parent.get(root) as string;
                while (parent.get(x) !== root) {
                    const next = parent.get(x) as string;
                    parent.set(x, root);
                    x = next;
                }
                return root;
            };
            for (let i = 0; i < PAIRS.length; i += 1) {
                if (colors[i] !== first && colors[i] !== second) continue;
                const [a, b] = PAIRS[i] as [string, string];
                const ra = find(a);
                const rb = find(b);
                if (ra === rb) return false;
                parent.set(ra, rb);
            }
        }
    }
    return true;
}

/** Independent oracle: smallest k found by exhaustive enumeration. */
function minimumColors(): number {
    const colors = new Array<number>(PAIRS.length).fill(1);
    for (let k = 3; k <= PAIRS.length + 1; k += 1) {
        const total = k ** PAIRS.length;
        for (let code = 0; code < total; code += 1) {
            let value = code;
            for (let i = 0; i < PAIRS.length; i += 1) {
                colors[i] = (value % k) + 1;
                value = Math.floor(value / k);
            }
            if (isProper(colors) && isAcyclic(colors)) return k;
        }
    }
    return PAIRS.length + 1;
}

describe("Acyclic Edge Coloring", () => {
    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(4);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("produces a proper, acyclic coloring with the oracle-optimal color count", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const entries = String(final.meta.colors)
            .split(",")
            .filter(Boolean)
            .map((entry) => entry.split(":"));
        const byKey = new Map(entries.map(([key, color]) => [key, Number(color)]));
        const colors = PAIRS.map(([a, b]) => {
            const key = [a, b].sort().join("-");
            return byKey.get(key) as number;
        });
        expect(colors.every((color) => color > 0)).toBe(true);
        expect(isProper(colors)).toBe(true);
        expect(isAcyclic(colors)).toBe(true);
        expect(new Set(colors).size).toBe(minimumColors());
        expect(final.meta.k).toBe(minimumColors());
    });

    it("terminates and is deterministic", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
