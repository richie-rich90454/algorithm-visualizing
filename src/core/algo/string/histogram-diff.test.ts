/** Edit-script replay oracle, frame shape, determinism, and termination for histogram diff. */
import { describe, expect, it } from "vitest";
import mod from "./histogram-diff";
import type { VisualFrame } from "@/types";

interface ScriptOp {
    kind: string;
    aStart: number;
    bStart: number;
    length: number;
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function verifyScript(a: string, b: string, script: ScriptOp[]): void {
    let ai = 0;
    let bi = 0;
    for (const op of script) {
        expect(op.length).toBeGreaterThan(0);
        if (op.kind === "match") {
            expect(op.aStart).toBe(ai);
            expect(op.bStart).toBe(bi);
            expect(a.slice(ai, ai + op.length)).toBe(b.slice(bi, bi + op.length));
            ai += op.length;
            bi += op.length;
        } else if (op.kind === "delete") {
            expect(op.aStart).toBe(ai);
            ai += op.length;
        } else {
            expect(op.kind).toBe("insert");
            expect(op.bStart).toBe(bi);
            bi += op.length;
        }
    }
    expect(ai).toBe(a.length);
    expect(bi).toBe(b.length);
}

describe("Histogram Diff", () => {
    const cases = [
        { a: "the cat sat", b: "the dog sat" },
        { a: "abcabcabc", b: "abcabcabc" },
        { a: "aaaa", b: "bbbb" },
        { a: "", b: "xyz" },
        { a: "xyz", b: "" },
        { a: "the quick brown fox", b: "the slow brown dog" },
        { a: "banana", b: "ananas" },
    ];

    for (const { a, b } of cases) {
        it(`produces a valid edit script for "${a}" -> "${b}"`, () => {
            const frames = [...mod.run({ a, b })];
            checkFrames(frames, a === "the cat sat" && b === "the dog sat");
            const final = frames[frames.length - 1]?.meta;
            const script = final?.["script"] as unknown as ScriptOp[];
            verifyScript(a, b, script);
            const matched = script.filter((op) => op.kind === "match").reduce((sum, op) => sum + op.length, 0);
            expect(final?.["matches"]).toBe(matched);
        });
    }

    it("matches every common character when the texts are identical", () => {
        const text = "repeat me repeat me";
        const frames = [...mod.run({ a: text, b: text })];
        const script = frames[frames.length - 1]?.meta["script"] as unknown as ScriptOp[];
        expect(script.every((op) => op.kind === "match")).toBe(true);
        expect(script.reduce((sum, op) => sum + op.length, 0)).toBe(text.length);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
