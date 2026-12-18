/**
 * radix-join.test.ts - Independent nested-loop oracle, partition invariants,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, {
    joinPartition,
    nestedLoopJoin,
    partition,
    type Joined,
    type Record,
} from "./radix-join";
import type { VisualFrame } from "@/types";

const BUILD: Record[] = [
    { key: 5, payload: "r5a" },
    { key: 1, payload: "r1" },
    { key: 5, payload: "r5b" },
    { key: 2, payload: "r2" },
    { key: 1, payload: "r1b" },
];

const PROBE: Record[] = [
    { key: 1, payload: "s1" },
    { key: 5, payload: "s5" },
    { key: 3, payload: "s3" },
    { key: 5, payload: "s5b" },
    { key: 2, payload: "s2" },
];

const signature = (tuples: Joined[]): string[] => tuples.map((tuple) => tuple.join("|")).sort();

const asOutput = (tuples: Joined[]): string[] =>
    tuples.map((tuple) => `${tuple[0]}:${tuple[1]}+${tuple[2]}`).sort();

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("RadixJoin", () => {
    it("scatters records by the low key bits without loss", () => {
        for (const bits of [1, 2, 3]) {
            const parts = partition(BUILD, bits);
            expect(parts.length).toBe(1 << bits);
            expect(parts.flat().length).toBe(BUILD.length);
            parts.forEach((part, index) => {
                for (const record of part) {
                    expect(((record.key % (1 << bits)) + (1 << bits)) % (1 << bits)).toBe(index);
                }
            });
            expect(
                parts
                    .flat()
                    .map((record) => record.payload)
                    .sort(),
            ).toEqual(BUILD.map((record) => record.payload).sort());
        }
    });

    it("matches the nested-loop oracle for every partition", () => {
        const bits = 2;
        const buildParts = partition(BUILD, bits);
        const probeParts = partition(PROBE, bits);
        const joined: Joined[] = [];
        for (let part = 0; part < buildParts.length; part += 1) {
            const local = joinPartition(buildParts[part] ?? [], probeParts[part] ?? []);
            joined.push(...local);
            expect(signature(local)).toEqual(
                signature(nestedLoopJoin(buildParts[part] ?? [], probeParts[part] ?? [])),
            );
        }
        expect(signature(joined)).toEqual(signature(nestedLoopJoin(BUILD, PROBE)));
    });

    it("reports the complete join through its frames", () => {
        const frames = [...mod.run({ build: BUILD, probe: PROBE, bits: 2 })];
        checkFrames(frames, 8, 4);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["done"]).toBe(true);
        expect([...(last?.["output"] as string[])].sort()).toEqual(
            asOutput(nestedLoopJoin(BUILD, PROBE)),
        );
    });

    it("handles an empty matching partition and negative keys", () => {
        const build: Record[] = [{ key: -3, payload: "neg" }];
        const probe: Record[] = [
            { key: 1, payload: "pos" },
            { key: -3, payload: "neg2" },
        ];
        const frames = [...mod.run({ build, probe, bits: 2 })];
        const last = frames[frames.length - 1]?.meta;
        expect([...(last?.["output"] as string[])].sort()).toEqual(
            asOutput(nestedLoopJoin(build, probe)),
        );
    });

    it("produces identical frames on every run", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
