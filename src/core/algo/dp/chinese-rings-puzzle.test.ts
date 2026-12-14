import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./chinese-rings-puzzle";

function isLegal(state: number, ring: number): boolean {
    if (ring === 0) return true;
    const previous = (state >> (ring - 1)) & 1;
    const earlier = state & ((1 << (ring - 1)) - 1);
    return previous === 1 && earlier === 0;
}

/** Independent oracle: breadth-first search over all 2^n ring states. */
function oracle(n: number): number {
    const start = (1 << n) - 1;
    const goal = 0;
    const distance = new Map<number, number>([[start, 0]]);
    const queue = [start];
    while (queue.length > 0) {
        const state = queue.shift() as number;
        if (state === goal) return distance.get(state) ?? -1;
        for (let ring = 0; ring < n; ring += 1) {
            if (!isLegal(state, ring)) continue;
            const next = state ^ (1 << ring);
            if (!distance.has(next)) {
                distance.set(next, (distance.get(state) ?? 0) + 1);
                queue.push(next);
            }
        }
    }
    return -1;
}

function collect(rings = 4): VisualFrame[] {
    return Array.from(mod.run({ rings }));
}

describe("ChineseRingsPuzzle", () => {
    it("matches the breadth-first shortest path oracle", () => {
        for (let n = 1; n <= 6; n += 1) {
            const frames = Array.from(mod.run({ rings: n }));
            const last = frames[frames.length - 1];
            expect(last?.meta["moves"]).toBe(oracle(n));
            expect(last?.meta["generated"]).toBe(oracle(n));
        }
    });

    it("replays only legal single-ring moves and ends with every ring off", () => {
        const n = 4;
        const frames = collect(n);
        let state = (1 << n) - 1;
        for (const frame of frames) {
            if (frame.meta["ring"] === undefined) continue;
            const ring = Number(frame.meta["ring"]);
            expect(isLegal(state, ring)).toBe(true);
            state ^= 1 << ring;
            const shown = frame.entities.map((entity) => Boolean(entity.metadata["on"]));
            for (let i = 0; i < n; i += 1) {
                expect(shown[i]).toBe(((state >> i) & 1) === 1);
            }
        }
        expect(state).toBe(0);
        const last = frames[frames.length - 1];
        expect(last?.entities.every((entity) => entity.metadata["on"] === false)).toBe(true);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
            referenced.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
