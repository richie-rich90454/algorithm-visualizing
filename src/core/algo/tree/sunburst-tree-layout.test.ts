import { describe, expect, it } from "vitest";
import sunburst from "./sunburst-tree-layout";

const RING = 55;
const PARENT_MAP: Record<string, string | null> = {
    B: "A", C: "A", D: "B", E: "B", F: "C", G: "C",
};

function frames() {
    return [...sunburst.run(sunburst.defaultInput)];
}

describe("SunburstTreeLayout", () => {
    it("nests child wedges inside their parents and assigns radii by depth", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        const byId = new Map(last.entities.map((entity) => [entity.id, entity]));
        for (const entity of last.entities) {
            const depth = Number(entity.metadata.depth);
            expect(Number(entity.metadata.innerRadius)).toBeCloseTo(depth * RING, 6);
            expect(Number(entity.metadata.outerRadius)).toBeCloseTo((depth + 1) * RING, 6);
            const start = Number(entity.metadata.startAngle);
            const end = Number(entity.metadata.endAngle);
            expect(end).toBeGreaterThan(start);
            const parentId = String(entity.metadata.parentId);
            if (parentId === "root") continue;
            const parent = byId.get(parentId)!;
            expect(start).toBeGreaterThanOrEqual(Number(parent.metadata.startAngle) - 1e-9);
            expect(end).toBeLessThanOrEqual(Number(parent.metadata.endAngle) + 1e-9);
        }
        for (const [child, parent] of Object.entries(PARENT_MAP)) {
            if (parent) expect(byId.get(`node-${child}`)!.metadata.parentId).toBe(`node-${parent}`);
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const lines = sunburst.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < sunburst.pseudocode!.length; line += 1) {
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
