/**
 * wisckey.test.ts - Last-write-wins oracle, compaction and collection invariants,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wisckey";
import type { VisualFrame } from "@/types";

interface Put {
    key: string;
    value: string;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    mod.pseudocode?.forEach((_line, index) => expect(used.has(index)).toBe(true));
}

function oracle(puts: Put[], key: string): string | null {
    let value: string | null = null;
    for (const put of puts) if (put.key === key) value = put.value;
    return value;
}

describe("WiscKey", () => {
    it("returns the last value written for the key on the default input", () => {
        const input = mod.defaultInput as { puts: Put[]; get: string };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["value"]).toBe(oracle(input.puts, input.get));
    });

    it("keeps answers unchanged through compaction and removes only unreferenced values", () => {
        const puts: Put[] = [
            { key: "x", value: "one" },
            { key: "y", value: "two" },
            { key: "x", value: "three" },
            { key: "z", value: "four" },
            { key: "y", value: "five" },
        ];
        const frames = [...mod.run({ puts, get: "y" })];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["value"]).toBe("five");
        const vlog = meta?.["vlog"] as string[];
        expect(vlog).toHaveLength(3);
        for (const key of ["x", "y", "z"]) {
            expect(vlog.some((entry) => entry.includes(` ${key}=`))).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
