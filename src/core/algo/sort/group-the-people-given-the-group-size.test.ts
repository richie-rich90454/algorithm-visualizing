/**
 * group-the-people-given-the-group-size.test.ts - Companion test.
 *
 * The oracle rebuilds the groups with a plain map of members and chunks, then
 * compares normalized groups. It also checks that the groups partition every
 * person exactly once.
 */

import { describe, expect, it } from "vitest";
import mod from "./group-the-people-given-the-group-size";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function oracle(sizes: number[]): number[][] {
    const buckets = new Map<number, number[]>();
    sizes.forEach((size, index) => {
        const bucket = buckets.get(size) ?? [];
        bucket.push(index);
        buckets.set(size, bucket);
    });
    const groups: number[][] = [];
    for (const [size, members] of buckets) {
        for (let start = 0; start < members.length; start += size) {
            groups.push(members.slice(start, start + size));
        }
    }
    return groups;
}

function normalize(groups: number[][]): string[] {
    return groups.map((group) => [...group].sort((a, b) => a - b).join(",")).sort();
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Group the People Given the Group Size", () => {
    it("matches the independent grouping oracle", () => {
        const random = seeded(31415);
        for (let trial = 0; trial < 100; trial += 1) {
            const n = Math.floor(random() * 15);
            const sizes = Array.from({ length: n }, () => 1 + Math.floor(random() * 4));
            const frames = collect(sizes);
            const last = frames[frames.length - 1];
            const groups = (last?.meta.groups ?? []) as number[][];
            expect(normalize(groups), JSON.stringify(sizes)).toEqual(normalize(oracle(sizes)));
        }
    });

    it("partitions every person exactly once", () => {
        const sizes = mod.defaultInput as number[];
        const frames = collect(sizes);
        const last = frames[frames.length - 1];
        const groups = (last?.meta.groups ?? []) as number[][];
        const flat = groups.flat().sort((a, b) => a - b);
        expect(flat).toEqual([...Array(sizes.length).keys()]);
        for (const group of groups) {
            const size = sizes[group[0] ?? 0] ?? 0;
            expect(group.length).toBe(size);
            for (const member of group) expect(sizes[member]).toBe(size);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^person-\d+$/);
                expect(typeof entity.metadata.groupSize).toBe("number");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty and single-person inputs", () => {
        for (const input of [[], [1], [2, 2, 2, 2], [5]]) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
