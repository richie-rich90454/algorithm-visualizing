import { describe, expect, it } from "vitest";
import mod from "./aa-tree";

describe("AA Tree", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const first = g.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of g) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("maintains the AA level invariants after every insert", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const inserts = frames.filter((frame) => frame.codeLineNumber === 1);
        expect(inserts.length).toBeGreaterThan(0);
        for (const frame of inserts) {
            const nodes = frame.entities.map((entity, index) => ({
                index,
                key: entity.metadata.key as number,
                level: entity.metadata.level as number,
                parent: entity.metadata.parentId as number | "root",
                left: -1,
                right: -1,
            }));
            const byIndex = new Map(nodes.map((node) => [node.index, node]));
            expect(nodes.filter((node) => node.parent === "root").length).toBe(1);
            for (const node of nodes) {
                if (node.parent === "root") continue;
                const parent = byIndex.get(node.parent as number);
                expect(parent).toBeDefined();
                if (node.key < (parent as { key: number }).key) {
                    (parent as { left: number }).left = node.index;
                } else {
                    (parent as { right: number }).right = node.index;
                }
            }
            for (const node of nodes) {
                const left = node.left === -1 ? undefined : byIndex.get(node.left);
                const right = node.right === -1 ? undefined : byIndex.get(node.right);
                if (left) expect(left.level).toBe(node.level - 1);
                if (right) {
                    expect(right.level).toBeGreaterThanOrEqual(node.level - 1);
                    expect(right.level).toBeLessThanOrEqual(node.level);
                    if (right.level === node.level && right.right !== -1) {
                        expect((byIndex.get(right.right) as { level: number }).level).not.toBe(
                            node.level,
                        );
                    }
                }
            }
        }
    });
});
