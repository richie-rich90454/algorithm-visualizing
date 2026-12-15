/** Caverphone 2.0: independent rule-table oracle, known vectors, and frame shape. */
import { describe, expect, it } from "vitest";
import mod from "./caverphone";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = false): void {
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
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
        if (coverage) expect(lines.has(i)).toBe(true);
    }
}

// Independent expression of the published rule list.
function reference(raw: string): string {
    let s = raw.toLowerCase().replace(/[^a-z]/g, "").replace(/e$/, "");
    s = s
        .replace(/^cough/, "cou2f")
        .replace(/^rough/, "rou2f")
        .replace(/^tough/, "tou2f")
        .replace(/^enough/, "enou2f")
        .replace(/^trough/, "trou2f")
        .replace(/^gn/, "2n")
        .replace(/mb$/, "m2");
    const rules: Array<[RegExp, string]> = [
        [/cq/g, "2q"], [/ci/g, "si"], [/ce/g, "se"], [/cy/g, "sy"], [/tch/g, "2ch"],
        [/c/g, "k"], [/q/g, "k"], [/x/g, "k"], [/v/g, "f"], [/dg/g, "2g"],
        [/tio/g, "sio"], [/tia/g, "sia"], [/d/g, "t"], [/ph/g, "fh"], [/b/g, "p"],
        [/sh/g, "s2"], [/z/g, "s"],
        [/^[aeiou]/, "A"], [/[aeiou]/g, "3"],
        [/j/g, "y"], [/^y3/, "Y3"], [/^y/, "A"], [/y/g, "3"],
        [/3gh3/g, "3kh3"], [/gh/g, "22"], [/g/g, "k"],
        [/s+/g, "S"], [/t+/g, "T"], [/p+/g, "P"], [/k+/g, "K"], [/f+/g, "F"], [/m+/g, "M"], [/n+/g, "N"],
        [/w3/g, "W3"], [/wh3/g, "Wh3"], [/w$/, "3"], [/w/g, "2"], [/^h/, "A"], [/h/g, "2"],
        [/r3/g, "R3"], [/r$/, "3"], [/r/g, "2"], [/l3/g, "L3"], [/l$/, "3"], [/l/g, "2"],
    ];
    for (const [pattern, replacement] of rules) s = s.replace(pattern, replacement);
    s = s.replace(/2/g, "").replace(/3$/, "A").replace(/3/g, "");
    return (s + "1111111111").slice(0, 10);
}

function finalCode(frames: VisualFrame[]): string {
    return String(frames[frames.length - 1]?.meta["code"]);
}

describe("Caverphone 2.0", () => {
    it("matches the published example codes", () => {
        expect(finalCode([...mod.run({ word: "Phonetic" })])).toBe("FNTK111111");
        expect(finalCode([...mod.run({ word: "Matching" })])).toBe("MKNK111111");
    });

    it("agrees with an independent rule-table implementation", () => {
        const words = ["Phonetic", "Matching", "Thompson", "Lee", "Katherine", "O'Brien", "Smith", "Xavier", "Caverphone", "gnome", "enough", "trough", "dge", ""];
        for (const word of words) {
            const frames = [...mod.run({ word })];
            checkFrames(frames);
            expect(finalCode(frames)).toBe(reference(word));
        }
    });

    it("always returns ten uppercase or digit characters", () => {
        for (const word of ["a", "zzzz", "Stevenson", "1234", "!!!"]) {
            const code = finalCode([...mod.run({ word })]);
            expect(code).toHaveLength(10);
            expect(code).toMatch(/^[A-Z0-9]{10}$/);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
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
