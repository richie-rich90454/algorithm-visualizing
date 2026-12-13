/** Epoch oracle against Date.UTC, validation, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./iso8601-date-parsing";
import type { VisualFrame } from "@/types";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function lastMeta(text: string): Record<string, unknown> {
    const frames = collect(mod.run({ text }));
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("ISO 8601 Date Parsing", () => {
    it("matches Date.UTC for dates without an offset", () => {
        const cases: Array<[string, number]> = [
            ["1970-01-01T00:00:00Z", Date.UTC(1970, 0, 1)],
            ["2024-02-29T12:34:56Z", Date.UTC(2024, 1, 29, 12, 34, 56)],
            ["2000-02-29T23:59:59.999Z", Date.UTC(2000, 1, 29, 23, 59, 59, 999)],
            ["1999-12-31T00:00:00Z", Date.UTC(1999, 11, 31)],
            ["2024-12-31", Date.UTC(2024, 11, 31)],
        ];
        for (const [text, expected] of cases) {
            const meta = lastMeta(text);
            expect(meta["valid"]).toBe(true);
            expect(meta["epochMillis"]).toBe(expected);
        }
    });

    it("applies positive and negative zone offsets", () => {
        const base = Date.UTC(2024, 1, 29, 12, 34, 56, 789);
        expect(lastMeta("2024-02-29T12:34:56.789+02:30")["epochMillis"]).toBe(base - 150 * 60000);
        expect(lastMeta("2024-02-29T12:34:56.789-05:00")["epochMillis"]).toBe(base + 300 * 60000);
        expect(lastMeta("2024-02-29T12:34:56.789+00:00")["epochMillis"]).toBe(base);
    });

    it("rejects impossible dates and times", () => {
        const invalid = [
            "2023-02-29",
            "2024-13-01",
            "2024-01-32",
            "2024-01-01T25:00",
            "2024-01-01T00:60",
            "2024-01-01T00:00:60",
            "2024-01-01T00:00+25:00",
            "2024-01-01T00:00+02:60",
            "2024-01-01junk",
            "2024-1-01",
        ];
        for (const text of invalid) {
            const meta = lastMeta(text);
            expect(meta["valid"]).toBe(false);
            expect(Number(meta["errorAt"])).toBeGreaterThanOrEqual(0);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        checkFrames(collect(mod.run(mod.defaultInput)), true);
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.run(mod.defaultInput));
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
