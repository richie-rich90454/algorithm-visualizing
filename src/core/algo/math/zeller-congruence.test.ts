/** Correctness against the Gregorian calendar, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./zeller-congruence";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function oracleWeekday(year: number, month: number, day: number): string {
    return NAMES[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? "";
}

function daysInMonth(year: number, month: number): number {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

describe("Zeller's Congruence", () => {
    it("matches the Gregorian calendar across four centuries", () => {
        for (let year = 1900; year <= 2100; year += 1) {
            for (let month = 1; month <= 12; month += 1) {
                for (const day of [1, 15, daysInMonth(year, month)]) {
                    const frames = [...mod.run({ year, month, day })];
                    checkFrames(frames);
                    expect(frames[frames.length - 1]?.meta["weekday"]).toBe(oracleWeekday(year, month, day));
                }
            }
        }
    });

    it("solves the default date and the leap-day boundary", () => {
        expect([...mod.run(mod.defaultInput)].at(-1)?.meta["weekday"]).toBe("Saturday");
        expect([...mod.run({ year: 2000, month: 2, day: 29 })].at(-1)?.meta["weekday"]).toBe("Tuesday");
        expect([...mod.run({ year: 2024, month: 12, day: 31 })].at(-1)?.meta["weekday"]).toBe("Tuesday");
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
