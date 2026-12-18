/** rans-coding.test.ts - Round-trip, normalized table, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./rans-coding";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const pc = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pc);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("rANS entropy coding", () => {
    const cases = [
        "abracadabra",
        "mississippi",
        "a",
        "banana_bandana",
        "aaaaaaaaaaaa",
        "",
        "😀a😀",
    ];

    for (const text of cases) {
        it(`round-trips ${JSON.stringify(text)}`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames);
            const final = frames[frames.length - 1].meta;
            expect(String(final["decoded"])).toBe(text);
            const frequencies = final["frequencies"] as Record<string, number>;
            const sum = Object.values(frequencies).reduce((acc, value) => acc + value, 0);
            if (text.length > 0) {
                expect(sum).toBe(4096);
                for (const value of Object.values(frequencies)) expect(value).toBeGreaterThan(0);
            }
        });
    }

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
