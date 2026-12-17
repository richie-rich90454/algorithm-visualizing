/**
 * dremel-record-shredding.test.ts - Hand-computed level oracle, structural checks, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./dremel-record-shredding";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Split a level column into records at repetition level zero. */
function groupByRecord(levels: number[][]): number[][] {
    const groups: number[][] = [];
    for (const [rep] of levels) {
        if (rep === 0 || groups.length === 0) {
            groups.push([]);
        }
        groups[groups.length - 1]!.push(rep);
    }
    return groups.map((group) => group.map(() => 1));
}

describe("Dremel record shredding", () => {
    it("produces the hand-computed levels for the default records", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["idLevels"]).toEqual([
            [0, 0],
            [0, 0],
            [0, 0],
        ]);
        expect(final?.["idValues"]).toEqual(["1", "2", "3"]);
        expect(final?.["langLevels"]).toEqual([
            [0, 2],
            [1, 1],
            [0, 0],
            [0, 2],
        ]);
        expect(final?.["langValues"]).toEqual(["en", "null", "null", "fr"]);
        expect(final?.["codeLevels"]).toEqual([
            [0, 2],
            [2, 2],
            [1, 2],
            [0, 0],
            [0, 1],
        ]);
        expect(final?.["codeValues"]).toEqual(["a", "b", "c", "null", "null"]);
    });

    it("keeps record boundaries and definition bounds consistent", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const columns: Array<{ levels: number[][]; maxRep: number; maxDef: number }> = [
            { levels: final?.["idLevels"] as number[][], maxRep: 0, maxDef: 0 },
            { levels: final?.["langLevels"] as number[][], maxRep: 1, maxDef: 2 },
            { levels: final?.["codeLevels"] as number[][], maxRep: 2, maxDef: 2 },
        ];
        for (const column of columns) {
            expect(column.levels[0]?.[0]).toBe(0);
            const groups = groupByRecord(column.levels);
            expect(groups.length).toBe(3);
            for (const [rep, def] of column.levels) {
                expect(rep).toBeGreaterThanOrEqual(0);
                expect(rep).toBeLessThanOrEqual(column.maxRep);
                expect(def).toBeGreaterThanOrEqual(0);
                expect(def).toBeLessThanOrEqual(column.maxDef);
            }
        }
        const codeGroups = groupByRecord(columns[2]!.levels);
        expect(codeGroups.map((group) => group.length)).toEqual([3, 1, 1]);
    });

    it("handles a custom record stream", () => {
        const frames = [
            ...mod.run({
                records: [
                    { id: 7, names: [{ lang: "de", codes: ["x"] }] },
                    { id: 8, names: [] },
                ],
            }),
        ];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["idLevels"]).toEqual([
            [0, 0],
            [0, 0],
        ]);
        expect(final?.["langLevels"]).toEqual([
            [0, 2],
            [0, 0],
        ]);
        expect(final?.["codeLevels"]).toEqual([
            [0, 2],
            [0, 0],
        ]);
    });

    it("references every pseudocode line on the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
