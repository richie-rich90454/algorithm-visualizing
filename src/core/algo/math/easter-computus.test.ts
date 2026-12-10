/** Known-date oracle, Sunday and range properties, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./easter-computus";
import type { VisualFrame } from "@/types";

/** Authoritative Gregorian Easter Sundays for a spread of years. */
const KNOWN: Array<[number, number, number]> = [
    [1900, 4, 15],
    [1985, 4, 7],
    [2000, 4, 23],
    [2023, 4, 9],
    [2024, 3, 31],
    [2025, 4, 20],
    [2026, 4, 5],
    [2038, 4, 25],
];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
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

function lastDate(frames: VisualFrame[]): { month: number; day: number } {
    const meta = frames[frames.length - 1]?.meta;
    return { month: Number(meta?.["month"]), day: Number(meta?.["day"]) };
}

describe("Easter Computus (Gregorian)", () => {
    it("matches authoritative dates", () => {
        for (const [year, month, day] of KNOWN) {
            const frames = [...mod.run({ year })];
            checkFrames(frames);
            expect(lastDate(frames)).toEqual({ month, day });
        }
    });

    it("always lands on a Sunday between March 22 and April 25", () => {
        for (let year = 1583; year <= 2200; year += 1) {
            const { month, day } = lastDate([...mod.run({ year })]);
            const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
            expect(weekday).toBe(0);
            const ordinal = (month - 3) * 31 + day;
            expect(ordinal).toBeGreaterThanOrEqual(22);
            expect(ordinal).toBeLessThanOrEqual(56);
        }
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
