/** Zeller's congruence as an independent oracle, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./doomsday-rule";
import type { VisualFrame } from "@/types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Zeller's congruence, returning 0 = Sunday. */
function zeller(year: number, month: number, day: number): number {
    let y = year;
    let m = month;
    if (m < 3) {
        m += 12;
        y -= 1;
    }
    const k = y % 100;
    const j = Math.floor(y / 100);
    const h = (day + Math.floor((13 * (m + 1)) / 5) + k + Math.floor(k / 4) + Math.floor(j / 4) + 5 * j) % 7;
    return (h + 6) % 7;
}

function weekdayOf(year: number, month: number, day: number): number {
    const frames = [...mod.run({ year, month, day })];
    return Number(frames[frames.length - 1]?.meta["weekday"] ?? -1);
}

describe("Doomsday Rule", () => {
    it("matches Zeller's congruence on many dates", () => {
        const dates: Array<[number, number, number]> = [
            [2024, 7, 4],
            [2000, 1, 1],
            [1900, 3, 1],
            [2023, 12, 25],
            [2024, 2, 29],
            [1800, 1, 1],
            [2100, 1, 1],
            [1999, 12, 31],
            [2024, 3, 1],
            [2025, 1, 1],
        ];
        for (const [year, month, day] of dates) {
            expect(weekdayOf(year, month, day), `${year}-${month}-${day}`).toBe(zeller(year, month, day));
        }
    });

    it("names the weekday consistently", () => {
        const frames = [...mod.run({ year: 2024, month: 7, day: 4 })];
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["weekdayName"]).toBe("Thursday");
        expect(WEEKDAYS[Number(meta?.["weekday"])]).toBe("Thursday");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
