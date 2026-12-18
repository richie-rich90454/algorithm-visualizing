/**
 * strahler-number.test.ts – Property checks for Strahler Number.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import strahlerNumber from "./strahler-number";

const input = strahlerNumber.defaultInput as {
    parentMap: Record<string, string | null>;
    ids: string[];
};

function collect(): VisualFrame[] {
    return [...strahlerNumber.run(strahlerNumber.defaultInput)];
}

/** Independent recursive reference returning every node's Strahler value. */
function naiveStrahler(): Record<string, number> {
    const children = new Map<string, string[]>();
    for (const id of input.ids) {
        children.set(id, []);
    }
    let root = input.ids[0] ?? "";
    for (const [child, parent] of Object.entries(input.parentMap)) {
        if (parent === null) {
            root = child;
        } else {
            children.get(parent)?.push(child);
        }
    }
    const value = new Map<string, number>();
    const visit = (id: string): number => {
        const kids = children.get(id) ?? [];
        if (kids.length === 0) {
            value.set(id, 1);
            return 1;
        }
        const values = kids.map(visit);
        const max = Math.max(...values);
        const result = values.filter((v) => v === max).length >= 2 ? max + 1 : max;
        value.set(id, result);
        return result;
    };
    visit(root);
    return Object.fromEntries(value);
}

describe("StrahlerNumber", () => {
    it("matches the naive recursive reference for every node", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last).toBeDefined();
        expect(last?.meta.strahler).toEqual(naiveStrahler());
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            const entityIds = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(entityIds.has(edge.sourceId)).toBe(true);
                expect(entityIds.has(edge.targetId)).toBe(true);
            }
            for (const entity of frame.entities) {
                expect(entity.state).toBeTruthy();
                expect(entity.metadata).toBeTypeOf("object");
            }
        });
    });

    it("terminates after a finite number of frames", () => {
        let count = 0;
        for (const _frame of strahlerNumber.run(strahlerNumber.defaultInput)) {
            count += 1;
            expect(count).toBeLessThan(1000);
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("terminates on a cyclic parent map", () => {
        const frames = [...strahlerNumber.run({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"] })];
        expect(frames.length).toBeGreaterThan(0);
        expect(Number(frames[frames.length - 1]?.meta["rootStrahler"])).toBeGreaterThanOrEqual(1);
    });
});
