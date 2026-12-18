import { describe, expect, it } from "vitest";
import balloon from "./balloon-tree-layout";

const RING = 60;

const PARENT_MAP: Record<string, string | null> = {
    B: "A",
    C: "A",
    D: "A",
    E: "B",
    F: "B",
    G: "C",
    H: "C",
};
const IDS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function frames() {
    return [...balloon.run(balloon.defaultInput)];
}

describe("BalloonTreeLayout", () => {
    it("places every child exactly one radius step from its parent", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        const byId = new Map(last.entities.map((entity) => [entity.id, entity]));
        const root = byId.get("node-A")!;
        expect(root.x).toBeCloseTo(0, 6);
        expect(root.y).toBeCloseTo(0, 6);
        expect(byId.size).toBe(IDS.length);
        for (const entity of last.entities) {
            const parentId = String(entity.metadata.parentId);
            if (parentId === "root") continue;
            const parent = byId.get(parentId)!;
            const distance = Math.hypot(entity.x - parent.x, entity.y - parent.y);
            expect(distance).toBeCloseTo(RING, 6);
        }
        for (const [child, parent] of Object.entries(PARENT_MAP)) {
            if (parent) expect(byId.get(`node-${child}`)!.metadata.parentId).toBe(`node-${parent}`);
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const lines = balloon.pseudocode!.length;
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
        for (let line = 0; line < balloon.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates on a cyclic parent map", () => {
        const all = [...balloon.run({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"] })];
        expect(all.length).toBeGreaterThan(0);
        expect(all[all.length - 1]!.entities).toHaveLength(2);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
