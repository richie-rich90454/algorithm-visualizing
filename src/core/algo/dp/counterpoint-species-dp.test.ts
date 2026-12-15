/**
 * counterpoint-species-dp.test.ts - Exhaustive melody search as an independent
 * oracle, plus frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./counterpoint-species-dp";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

const DISSONANCE = -100;

function intervalClass(a: number, b: number): number {
    const distance = Math.abs(a - b) % 12;
    return Math.min(distance, 12 - distance);
}

function isPerfect(a: number, b: number): boolean {
    const value = intervalClass(a, b);
    return value === 0 || value === 7;
}

function consonance(cf: number, cp: number): number {
    const value = intervalClass(cf, cp);
    if (value === 0 || value === 7) return 3;
    if (value === 3 || value === 4) return 5;
    return DISSONANCE;
}

function motion(previousCf: number, cf: number, previousCp: number, cp: number): number {
    const cfDirection = Math.sign(cf - previousCf);
    const cpDirection = Math.sign(cp - previousCp);
    if (cfDirection !== 0 && cfDirection === cpDirection) {
        if (isPerfect(previousCf, previousCp) && isPerfect(cf, cp)) return -25;
        if (isPerfect(cf, cp)) return -8;
        return 0;
    }
    if (cfDirection !== 0 && cpDirection !== 0) return 4;
    return 1;
}

function melodic(previous: number, current: number): number {
    const leap = Math.abs(current - previous);
    if (leap === 0) return -2;
    if (leap <= 2) return 3;
    if (leap <= 4) return 0;
    return -5;
}

/** Score one complete line exactly as the rules are written. */
function scoreLine(cantus: number[], line: number[]): number {
    let total = 2 * consonance(cantus[0] ?? 0, line[0] ?? 0);
    for (let i = 1; i < cantus.length; i += 1) {
        total += consonance(cantus[i] ?? 0, line[i] ?? 0);
        total += motion(cantus[i - 1] ?? 0, cantus[i] ?? 0, line[i - 1] ?? 0, line[i] ?? 0);
        total += melodic(line[i - 1] ?? 0, line[i] ?? 0);
    }
    return total;
}

/** Enumerate every counterpoint line and keep the best score. */
function brute(cantus: number[], range: number): number {
    let best = Number.NEGATIVE_INFINITY;
    const line = new Array<number>(cantus.length).fill(0);
    const walk = (index: number): void => {
        if (index === cantus.length) {
            best = Math.max(best, scoreLine(cantus, line));
            return;
        }
        for (let pitch = 0; pitch < range; pitch += 1) {
            line[index] = pitch;
            walk(index + 1);
        }
    };
    walk(0);
    return best;
}

describe("Species Counterpoint (DP)", () => {
    it("matches exhaustive melody search and returns a witness with that score", () => {
        const cases = [
            { cantus: [0, 2, 4, 2, 0], range: 8 },
            { cantus: [0, 3, 1], range: 5 },
            { cantus: [2, 2, 4, 4], range: 6 },
        ];
        for (const settings of cases) {
            const last = frames(settings).at(-1);
            const answer = Number(last?.meta.answer);
            expect(answer).toBeCloseTo(brute(settings.cantus, settings.range), 9);
            const line = last?.meta.counterpoint as number[];
            expect(line).toHaveLength(settings.cantus.length);
            expect(line.every((pitch) => pitch >= 0 && pitch < settings.range)).toBe(true);
            expect(scoreLine(settings.cantus, line)).toBeCloseTo(answer, 9);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
