/** Independent divisor-count record scan, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./highly-composite-numbers";
import type { VisualFrame } from "@/types";

function divisorCount(n: number): number {
    let count = 0;
    for (let d = 1; d <= n; d += 1) if (n % d === 0) count += 1;
    return count;
}

/** First k records of the divisor-count maximum, by direct scan. */
function oracleRecords(k: number): number[] {
    const records: number[] = [];
    let best = 0;
    for (let n = 1; records.length < k; n += 1) {
        const count = divisorCount(n);
        if (count > best) {
            best = count;
            records.push(n);
        }
    }
    return records;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Highly Composite Numbers", () => {
    for (const k of [1, 2, 5, 8, 10]) {
        it(`matches the record scan for the first ${k}`, () => {
            const frames = [...mod.run({ count: k })];
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["result"]).toEqual(oracleRecords(k));
            expect(meta?.["records"]).toEqual(oracleRecords(k));
        });
    }

    it("has strictly increasing divisor counts", () => {
        const records = oracleRecords(10);
        for (let i = 1; i < records.length; i += 1) {
            expect(divisorCount(records[i] as number)).toBeGreaterThan(
                divisorCount(records[i - 1] as number),
            );
        }
    });

    it("keeps frames well shaped", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
