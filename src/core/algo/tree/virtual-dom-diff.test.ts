/**
 * virtual-dom-diff.test.ts - checks for keyed element-tree reconciliation.
 */

import { describe, expect, it } from "vitest";
import module from "./virtual-dom-diff";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string }>;
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const NEW_IDS = ["n1", "n2", "n3", "n4", "n5"];

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

describe("VirtualDomDiff", () => {
    it("matches an independent patch count for the default trees", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.replaced).toBe(1);
        expect(last.meta.updated).toBe(1);
        expect(last.meta.inserted).toBe(1);
        expect(last.meta.removed).toBe(1);
        expect(last.meta.total).toBe(4);
        expect((last.meta.patches as string[]).slice().sort()).toEqual(
            ["insert root/f", "remove root/d", "replace root/e", "update root/b"].sort(),
        );
    });

    it("only draws nodes of the new tree", () => {
        for (const frame of frames()) {
            expect(frame.entities.map((entity) => entity.id).sort()).toEqual(
                NEW_IDS.map((id) => `node-${id}`).sort(),
            );
        }
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
