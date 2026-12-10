/** Known A006720 prefix, recurrence cross-check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./somos-4-sequence";
import type { VisualFrame } from "@/types";

/** OEIS A006720: 1, 1, 1, 1, 2, 3, 7, 23, 59, 314, 1529, 8209, 83313. */
const KNOWN = ["1", "1", "1", "1", "2", "3", "7", "23", "59", "314", "1529", "8209", "83313"];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
        expect(lines.has(i)).toBe(true);
    }
}

describe("Somos-4 Sequence", () => {
    it("matches the known sequence prefix", () => {
        const frames = [...mod.run({ terms: KNOWN.length })];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["sequence"]).toEqual(KNOWN);
    });

    it("satisfies the defining recurrence by cross-multiplication", () => {
        const frames = [...mod.run({ terms: 14 })];
        const sequence = (frames[frames.length - 1]?.meta["sequence"] as string[]).map((value) => BigInt(value));
        for (let n = 4; n < sequence.length; n += 1) {
            const left = (sequence[n] as bigint) * (sequence[n - 4] as bigint);
            const right =
                (sequence[n - 1] as bigint) * (sequence[n - 3] as bigint) +
                (sequence[n - 2] as bigint) * (sequence[n - 2] as bigint);
            expect(left).toBe(right);
        }
    });

    it("keeps every term a positive integer", () => {
        const frames = [...mod.run({ terms: 12 })];
        const sequence = frames[frames.length - 1]?.meta["sequence"] as string[];
        sequence.forEach((value) => {
            expect(value).toMatch(/^\d+$/);
            expect(BigInt(value)).toBeGreaterThan(0n);
        });
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
