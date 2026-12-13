import { describe, expect, it } from "vitest";
import mod from "./hyperbolic-tree-layout";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

const H_STEP = 1.1;
const DISK = 260;

describe("Hyperbolic Tree Layout", () => {
    it("projects every node with radius tanh(depth · d / 2) inside the disk", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const depth = new Map<string, number>([["A", 0]]);
        const parentMap = (mod.defaultInput as { parentMap: Record<string, string | null> }).parentMap;
        const children = new Map<string, string[]>();
        for (const id of Object.keys(parentMap)) children.set(id, []);
        children.set("A", []);
        for (const [child, parent] of Object.entries(parentMap)) {
            if (parent) children.get(parent)!.push(child);
        }
        const queue = ["A"];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head]!;
            for (const child of children.get(u) ?? []) {
                depth.set(child, (depth.get(u) ?? 0) + 1);
                queue.push(child);
            }
        }
        for (const entity of final.entities) {
            const id = entity.id.replace("node-", "");
            const d = (depth.get(id) ?? 0) * H_STEP;
            const radius = Math.hypot(entity.x, entity.y);
            expect(radius).toBeCloseTo(Math.tanh(d / 2) * DISK, 6);
            expect(radius).toBeLessThan(DISK);
        }
    });

    it("splits a star into equal disjoint wedges", () => {
        const frames = [
            ...mod.run({ parentMap: { B: "A", C: "A", D: "A" }, ids: ["A", "B", "C", "D"] }),
        ];
        const final = frames[frames.length - 1]!;
        const angle = new Map(final.entities.map((entity) => [entity.id.replace("node-", ""), Math.atan2(entity.y, entity.x)]));
        const normalize = (value: number): number => (value < 0 ? value + Math.PI * 2 : value);
        expect(normalize(angle.get("B")!)).toBeCloseTo(Math.PI / 3, 6);
        expect(normalize(angle.get("C")!)).toBeCloseTo(Math.PI, 6);
        expect(normalize(angle.get("D")!)).toBeCloseTo((5 * Math.PI) / 3, 6);
    });

    it("gives deeper nodes larger radii and keeps sibling wedges disjoint", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const radius = new Map(final.entities.map((entity) => [entity.id.replace("node-", ""), Math.hypot(entity.x, entity.y)]));
        expect(radius.get("D")!).toBeGreaterThan(radius.get("B")!);
        expect(radius.get("H")!).toBeGreaterThan(radius.get("G")!);
        const angle = (id: string): number => {
            const entity = final.entities.find((e) => e.id === `node-${id}`)!;
            const value = Math.atan2(entity.y, entity.x);
            return value < 0 ? value + Math.PI * 2 : value;
        };
        expect(Math.abs(angle("B") - angle("C"))).toBeGreaterThan(1e-6);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
