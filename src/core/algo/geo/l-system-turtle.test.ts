/**
 * l-system-turtle.test.ts – Independent rewriting and turtle oracle, closure,
 * segment counts, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./l-system-turtle";

type Pt = [number, number];

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 5000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(5000);
    return frames;
}

/** Independent expansion: replace one character at a time. */
function expandReference(axiom: string, rules: Record<string, string>, generations: number): string {
    let current = axiom;
    for (let g = 0; g < generations; g += 1) {
        current = [...current].map((ch) => rules[ch] ?? ch).join("");
    }
    return current;
}

/** Independent turtle that only reports the endpoint and segment count. */
function turtleOracle(str: string, angleDeg: number, step: number): { end: Pt; segments: number } {
    const rad = (angleDeg * Math.PI) / 180;
    let x = 0;
    let y = 0;
    let heading = 0;
    let segments = 0;
    const stack: Array<[number, number, number]> = [];
    for (const ch of str) {
        if (ch === "F") {
            x += step * Math.cos(heading);
            y += step * Math.sin(heading);
            segments += 1;
        } else if (ch === "+") {
            heading += rad;
        } else if (ch === "-") {
            heading -= rad;
        } else if (ch === "[") {
            stack.push([x, y, heading]);
        } else if (ch === "]") {
            const saved = stack.pop();
            if (saved) [x, y, heading] = saved;
        }
    }
    return { end: [x, y], segments };
}

describe("L-System Turtle Graphics", () => {
    it("matches an independent rewriting and turtle oracle", () => {
        for (const generations of [1, 2, 3]) {
            const input = { axiom: "F--F--F", rules: { F: "F+F--F+F" }, generations, angle: 60 };
            const frames = framesFor(input);
            const final = frames[frames.length - 1]!;
            const reference = expandReference("F--F--F", { F: "F+F--F+F" }, generations);
            expect(final.meta.ruleString).toBe(reference);
            const oracle = turtleOracle(reference, 60, 1 / 3 ** generations);
            expect(final.meta.segments).toBe(oracle.segments);
            expect(oracle.segments).toBe(3 * 4 ** generations);
            expect(Math.hypot(oracle.end[0], oracle.end[1])).toBeLessThan(1e-9);
        }
    });

    it("keeps the perimeter equal to the 4/3 growth law", () => {
        for (const generations of [1, 2, 3]) {
            const frames = framesFor({ axiom: "F--F--F", rules: { F: "F+F--F+F" }, generations, angle: 60 });
            const final = frames[frames.length - 1]!;
            const segments = final.meta.segments as number;
            const step = 1 / 3 ** generations;
            const perimeter = segments * step;
            expect(perimeter).toBeCloseTo(3 * (4 / 3) ** generations, 9);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(10);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("point");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(200);
    });
});
