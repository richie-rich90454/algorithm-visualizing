/** maximum-events-attended.test.ts - Bipartite matching oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./maximum-events-attended";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalAttended(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.attended ?? -1);
}

/**
 * Independent oracle: maximum bipartite matching between events and integer
 * days, where an event may be matched to any day inside its inclusive range.
 */
function oracle(events: number[][]): number {
    const pairs = events.filter((e) => Array.isArray(e) && e.length >= 2 && e[1] >= e[0]);
    if (pairs.length === 0) return 0;
    const minDay = Math.min(...pairs.map((e) => e[0] as number));
    const maxDay = Math.max(...pairs.map((e) => e[1] as number));
    const days: number[] = [];
    for (let d = minDay; d <= maxDay; d += 1) days.push(d);
    const dayToEvent = new Map<number, number>();
    const augment = (event: number, seen: Set<number>): boolean => {
        for (const day of days) {
            const [start, end] = pairs[event] as [number, number];
            if (day < start || day > end || seen.has(day)) continue;
            seen.add(day);
            const holder = dayToEvent.get(day);
            if (holder === undefined || augment(holder, seen)) {
                dayToEvent.set(day, event);
                return true;
            }
        }
        return false;
    };
    let matched = 0;
    for (let event = 0; event < pairs.length; event += 1) {
        if (augment(event, new Set())) matched += 1;
    }
    return matched;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("MaximumEventsAttended", () => {
    it("matches the bipartite matching oracle on random event sets", () => {
        const rnd = seeded(31415);
        for (let t = 0; t < 100; t += 1) {
            const n = Math.floor(rnd() * 7);
            const events = Array.from({ length: n }, () => {
                const start = Math.floor(rnd() * 8);
                const end = start + Math.floor(rnd() * 4);
                return [start, end];
            });
            expect(finalAttended(collect(events))).toBe(oracle(events));
        }
    });

    it("handles empty, single, and fully overlapping event sets", () => {
        expect(finalAttended(collect([]))).toBe(0);
        expect(finalAttended(collect([[3, 5]]))).toBe(1);
        expect(
            finalAttended(
                collect([
                    [1, 1],
                    [1, 1],
                    [1, 1],
                ]),
            ),
        ).toBe(1);
        expect(
            finalAttended(
                collect([
                    [1, 4],
                    [1, 4],
                    [1, 4],
                    [1, 4],
                ]),
            ),
        ).toBe(4);
    });

    it("emits well-formed frames and terminates on the default input", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("number");
                expect(typeof e.label).toBe("string");
            }
        });
        expect(finalAttended(frames)).toBe(3);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                values: f.entities.map((e) => e.value),
                states: f.entities.map((e) => e.state),
                attended: f.meta.attended,
                day: f.meta.day,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});
