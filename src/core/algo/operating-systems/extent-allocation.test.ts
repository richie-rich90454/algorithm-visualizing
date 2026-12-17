/**
 * extent-allocation.test.ts - Independent first-fit oracle over a bitmap,
 * disjointness of the extent table, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./extent-allocation";
import type { VisualFrame } from "@/types";

interface Input {
    blocks: number;
    operations: string[];
}

const input = mod.defaultInput as Input;

interface Extent {
    start: number;
    length: number;
}

function oracle(blocks: number, operations: string[]): { disk: boolean[]; table: string[] } {
    const disk = new Array<boolean>(blocks).fill(false);
    const extents: Array<Extent | null> = [];
    for (const operation of operations) {
        const [head, tail = ""] = operation.split(":");
        const amount = Math.floor(Number(tail));
        if (head === "alloc") {
            let found = -1;
            for (let start = 0; start + amount <= blocks && found < 0; start += 1) {
                let fits = true;
                for (let offset = 0; offset < amount; offset += 1) {
                    if (disk[start + offset]) {
                        fits = false;
                        break;
                    }
                }
                if (fits) found = start;
            }
            if (found >= 0) {
                for (let offset = 0; offset < amount; offset += 1) disk[found + offset] = true;
                extents.push({ start: found, length: amount });
            }
        } else {
            const extent = extents[amount];
            if (extent) {
                for (let offset = 0; offset < extent.length; offset += 1)
                    disk[extent.start + offset] = false;
                extents[amount] = null;
            }
        }
    }
    return {
        disk,
        table: extents
            .filter((extent): extent is Extent => extent !== null)
            .map((e) => `${e.start}+${e.length}`),
    };
}

function collect(value: unknown): VisualFrame[] {
    return [...mod.run(value)];
}

describe("Extent allocation", () => {
    it("matches an independent first-fit allocator", () => {
        const expected = oracle(input.blocks, input.operations);
        const last = collect(input).at(-1)!;
        expect(last.meta["extentTable"]).toEqual(expected.table);
        const used = last.entities.map((entity) => Boolean(entity.metadata["used"]));
        expect(used).toEqual(expected.disk);
    });

    it("keeps extents disjoint and the counts consistent", () => {
        const last = collect(input).at(-1)!;
        const table = (last.meta["extentTable"] as string[]).map((entry) => {
            const [start, length] = entry.split("+").map(Number);
            return { start: start!, length: length! };
        });
        const occupied = new Set<number>();
        for (const extent of table) {
            for (let index = extent.start; index < extent.start + extent.length; index += 1) {
                expect(occupied.has(index)).toBe(false);
                occupied.add(index);
            }
        }
        expect(occupied.size).toBe(last.meta["usedBlocks"]);
        expect((last.meta["usedBlocks"] as number) + (last.meta["freeBlocks"] as number)).toBe(
            input.blocks,
        );
    });

    it("reports a failed allocation under fragmentation", () => {
        const frames = collect(input);
        expect(frames.some((frame) => frame.meta["failed"] === true)).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.blocks);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
