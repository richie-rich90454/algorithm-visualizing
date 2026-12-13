/**
 * dendrogram-layout.test.ts - checks for the hierarchical merge layout.
 */

import { describe, expect, it } from "vitest";
import module from "./dendrogram-layout";

interface Entity {
    id: string;
    label: string;
    x: number;
    y: number;
    state: string;
    metadata: Record<string, string | number | boolean>;
}

interface Frame {
    stepNumber: number;
    entities: Entity[];
    edges: Array<{ id: string; state: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const LEAVES = ["A", "B", "C", "D", "E", "F"];
const MERGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["C", "D", 1.5],
    ["E", "F", 2],
    ["M1", "M2", 2.5],
    ["M4", "M3", 3.5],
];

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function lastFrame(): Frame {
    const all = frames();
    return all[all.length - 1] as Frame;
}

/** Independent oracle: replay the merge list and record members and heights. */
function replay(): Map<string, { members: string[]; height: number; x: number }> {
    const table = new Map<string, { members: string[]; height: number; x: number }>();
    LEAVES.forEach((leaf, index) => table.set(leaf, { members: [leaf], height: 0, x: index }));
    MERGES.forEach(([left, right, height], index) => {
        const a = table.get(left) as { members: string[]; height: number; x: number };
        const b = table.get(right) as { members: string[]; height: number; x: number };
        table.set(`M${index + 1}`, {
            members: [...a.members, ...b.members],
            height,
            x: (a.x + b.x) / 2,
        });
    });
    return table;
}

describe("DendrogramLayout", () => {
    it("matches the merge replay", () => {
        const last = lastFrame();
        const oracle = replay();
        const byLabel = new Map(last.entities.map((entity) => [entity.label, entity]));
        for (const [id, expected] of oracle) {
            const entity = byLabel.get(id);
            expect(entity).toBeDefined();
            expect(entity?.metadata.members).toBe(expected.members.join(","));
            expect(entity?.metadata.height).toBe(expected.height);
            expect(entity?.x).toBeCloseTo(expected.x, 6);
        }
    });

    it("is monotone and puts the root above the leaves", () => {
        const last = lastFrame();
        const byLabel = new Map(last.entities.map((entity) => [entity.label, entity]));
        for (let index = 0; index < MERGES.length; index += 1) {
            const [left, right, height] = MERGES[index] as [string, string, number];
            const parent = byLabel.get(`M${index + 1}`);
            expect(parent?.metadata.height).toBe(height);
            expect(height).toBeGreaterThanOrEqual(byLabel.get(left)?.metadata.height as number);
            expect(height).toBeGreaterThanOrEqual(byLabel.get(right)?.metadata.height as number);
        }
        const root = byLabel.get("M5");
        const leaf = byLabel.get("A");
        expect(root?.y).toBeLessThan(leaf?.y as number);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("point");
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
