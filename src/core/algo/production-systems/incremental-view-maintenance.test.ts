/**
 * incremental-view-maintenance.test.ts - Full-recomputation oracle, conservation
 * invariant, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./incremental-view-maintenance";
import type { VisualFrame } from "@/types";

interface Row {
    group: string;
    value: number;
}

interface Delta extends Row {
    sign: 1 | -1;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        const counts = frame.meta["counts"] as number[];
        const total = counts.reduce((sum, count) => sum + count, 0);
        const baseSize = frame.meta["baseSize"] as number;
        expect(total).toBeLessThanOrEqual(baseSize);
        const codeLine = frame.codeLineNumber ?? -1;
        if (codeLine >= 2) {
            expect(total).toBe(baseSize);
        }
    });
}

/** Independent oracle: maintain the multiset and rebuild the aggregate each time. */
function oracle(rows: Row[], deltas: Delta[]) {
    const live = rows.map((row) => ({ ...row }));
    let view = new Map<string, { count: number; sum: number }>();
    const rebuild = () => {
        view = new Map();
        for (const row of live) {
            const group = view.get(row.group) ?? { count: 0, sum: 0 };
            group.count += 1;
            group.sum += row.value;
            view.set(row.group, group);
        }
    };
    rebuild();
    for (const delta of deltas) {
        if (delta.sign > 0) {
            live.push({ group: delta.group, value: delta.value });
        } else {
            const at = live.findIndex(
                (row) => row.group === delta.group && row.value === delta.value,
            );
            if (at >= 0) live.splice(at, 1);
        }
        rebuild();
    }
    const keys = [...view.keys()].sort();
    return {
        groups: keys,
        counts: keys.map((key) => view.get(key)?.count ?? 0),
        sums: keys.map((key) => view.get(key)?.sum ?? 0),
    };
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return frames[frames.length - 1]?.meta as Record<string, unknown>;
}

describe("IncrementalViewMaintenance", () => {
    it("matches a full recomputation after every delta", () => {
        const input = mod.defaultInput as { rows: Row[]; deltas: Delta[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracle(input.rows, input.deltas);
        const meta = finalMeta(frames);
        expect(meta["groups"]).toEqual(expected.groups);
        expect(meta["counts"]).toEqual(expected.counts);
        expect(meta["sums"]).toEqual(expected.sums);
    });

    it("matches the oracle on a second delta stream that recreates a group", () => {
        const rows: Row[] = [
            { group: "x", value: 1 },
            { group: "y", value: 2 },
        ];
        const deltas: Delta[] = [
            { group: "x", value: 1, sign: -1 },
            { group: "x", value: 9, sign: 1 },
            { group: "y", value: 2, sign: -1 },
            { group: "x", value: 4, sign: 1 },
        ];
        const frames = [...mod.run({ rows, deltas })];
        checkFrames(frames);
        const expected = oracle(rows, deltas);
        const meta = finalMeta(frames);
        expect(meta["groups"]).toEqual(expected.groups);
        expect(meta["counts"]).toEqual(expected.counts);
        expect(meta["sums"]).toEqual(expected.sums);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
