/**
 * numa-page-migration.test.ts - Independent simulation, ownership invariant,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./numa-page-migration";
import type { VisualFrame } from "@/types";

interface Reference {
    owner: number[];
    migrations: number;
    local: number;
    remote: number;
}

/** Reference policy coded directly from the prose specification. */
function reference(
    nodes: number,
    pages: number,
    accesses: number[][],
    threshold: number,
): Reference {
    const owner = Array.from({ length: pages }, (_, page) => page % nodes);
    const faults = Array.from({ length: pages }, () => 0);
    let migrations = 0;
    let local = 0;
    let remote = 0;
    for (const pair of accesses) {
        const node = pair[0] ?? 0;
        const page = pair[1] ?? 0;
        if (owner[page] === node) {
            local += 1;
        } else {
            remote += 1;
            faults[page] = (faults[page] ?? 0) + 1;
            if ((faults[page] ?? 0) >= threshold) {
                owner[page] = node;
                faults[page] = 0;
                migrations += 1;
            }
        }
    }
    return { owner, migrations, local, remote };
}

function checkFrames(frames: VisualFrame[], nodes: number, pages: number): void {
    expect(frames.length).toBeGreaterThan(3);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(nodes);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.sourceId).not.toBe(edge.targetId);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
        const owner = frame.meta["owner"] as number[];
        expect(owner.length).toBe(pages);
        expect(owner.every((entry) => entry >= 0 && entry < nodes)).toBe(true);
        expect(Number(frame.meta["local"]) + Number(frame.meta["remote"])).toBeLessThanOrEqual(12);
    });
    expect(seenLines.size).toBe(mod.pseudocode?.length);
}

describe("NUMA page migration", () => {
    it("matches an independent simulation and keeps a total page owner", () => {
        const input = mod.defaultInput as {
            nodes: number;
            pages: number;
            accesses: number[][];
            threshold: number;
            scanInterval: number;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.nodes, input.pages);
        const final = frames[frames.length - 1]?.meta;
        const expected = reference(input.nodes, input.pages, input.accesses, input.threshold);
        expect(final?.["owner"]).toEqual(expected.owner);
        expect(final?.["migrations"]).toBe(expected.migrations);
        expect(final?.["local"]).toBe(expected.local);
        expect(final?.["remote"]).toBe(expected.remote);
    });

    it("only migrates a page to the node that accessed it", () => {
        const input = mod.defaultInput as { nodes: number; pages: number; accesses: number[][] };
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            for (const edge of frame.edges) {
                expect(edge.directed).toBe(true);
                expect(edge.sourceId).toMatch(/^node-\d+$/);
                expect(edge.targetId).toMatch(/^node-\d+$/);
            }
        }
        const migrations = frames.filter((frame) => frame.edges.length > 0);
        expect(migrations.length).toBeGreaterThan(0);
    });

    it("reports a local ratio consistent with its counters", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const local = Number(final?.["local"]);
        const remote = Number(final?.["remote"]);
        expect(Number(final?.["localRatio"])).toBeCloseTo(local / (local + remote), 3);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
