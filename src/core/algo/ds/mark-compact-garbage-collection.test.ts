/**
 * mark-compact-garbage-collection.test.ts – Reachability oracle, frame shape,
 * termination, and determinism checks for the mark-compact collector.
 */

import { describe, expect, it } from "vitest";
import markCompact from "./mark-compact-garbage-collection";

interface HeapBlock {
    id: string;
    size: number;
    refs: string[];
}

function collect(input: unknown) {
    return [...markCompact.run(input)];
}

/** Independent breadth-first reachability from the roots. */
function reachable(heap: HeapBlock[], roots: string[]): Set<string> {
    const byId = new Map(heap.map((block) => [block.id, block]));
    const seen = new Set<string>();
    const queue = roots.filter((root) => byId.has(root));
    while (queue.length > 0) {
        const id = queue.shift() as string;
        if (seen.has(id)) {
            continue;
        }
        seen.add(id);
        for (const ref of byId.get(id)?.refs ?? []) {
            if (byId.has(ref) && !seen.has(ref)) {
                queue.push(ref);
            }
        }
    }
    return seen;
}

describe("MarkCompactGarbageCollection", () => {
    it("reclaims exactly the unreachable bytes", () => {
        const input = markCompact.defaultInput as { heap: HeapBlock[]; roots: string[] };
        const live = reachable(input.heap, input.roots);
        const total = input.heap.reduce((sum, block) => sum + block.size, 0);
        const expectedLive = input.heap
            .filter((block) => live.has(block.id))
            .reduce((sum, block) => sum + block.size, 0);

        const last = collect(markCompact.defaultInput).at(-1);
        expect(last?.meta.live).toBe(live.size);
        expect(last?.meta.liveBytes).toBe(expectedLive);
        expect(last?.meta.reclaimedBytes).toBe(total - expectedLive);
    });

    it("compacts survivors in allocation order at contiguous addresses", () => {
        const input = markCompact.defaultInput as { heap: HeapBlock[]; roots: string[] };
        const live = reachable(input.heap, input.roots);
        const expectedIds = input.heap.filter((block) => live.has(block.id)).map((block) => `block-${block.id}`);

        const last = collect(markCompact.defaultInput).at(-1);
        const ids = (last?.entities ?? []).map((entity) => entity.id);
        expect(ids).toEqual(expectedIds);

        let address = 0;
        for (const entity of last?.entities ?? []) {
            expect(entity.metadata.address).toBe(address);
            address += Number(entity.metadata.size);
        }
    });

    it("keeps only references between survivors", () => {
        const input = markCompact.defaultInput as { heap: HeapBlock[]; roots: string[] };
        const live = reachable(input.heap, input.roots);
        const frames = collect(markCompact.defaultInput);
        const rewrite = frames.find((frame) => frame.codeLineNumber === 3);
        const links = (rewrite?.meta.links ?? []) as Array<{ from: string; to: string }>;
        expect(links.length).toBeGreaterThan(0);
        for (const link of links) {
            expect(live.has(link.from)).toBe(true);
            expect(live.has(link.to)).toBe(true);
        }
        const expectedLinks = input.heap
            .filter((block) => live.has(block.id))
            .reduce((sum, block) => sum + block.refs.filter((ref) => live.has(ref)).length, 0);
        expect(links.length).toBe(expectedLinks);
    });

    it("emits well-formed frames that cover the pseudocode", () => {
        const frames = collect(markCompact.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lineCount = markCompact.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(markCompact.defaultInput);
        const second = collect(markCompact.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.at(-1)?.description).toContain("Done");
    });
});
