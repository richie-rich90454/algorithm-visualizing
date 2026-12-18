import { describe, expect, it } from "vitest";
import threadedBinaryTree from "./threaded-binary-tree";

describe("ThreadedBinaryTree", () => {
    it("yields at least one frame", () => {
        const generator = threadedBinaryTree.run(threadedBinaryTree.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = threadedBinaryTree.run(threadedBinaryTree.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("threads exactly the null links along the inorder sequence", () => {
        const values = ["4", "2", "6", "1", "3", "5", "7"];
        const last = [...threadedBinaryTree.run({ values })].at(-1)!;
        const order = last.meta["inorder"] as string[];
        expect(order).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
        // A complete binary tree on 7 nodes has 8 null child links.
        expect(last.meta["threads"]).toBe(8);
        const threadEdges = last.edges.filter((edge) => edge.id.startsWith("thread-"));
        for (const edge of threadEdges) {
            const from = edge.sourceId.replace("node-", "");
            const to = edge.targetId.replace("node-", "");
            const index = order.indexOf(from);
            expect([order[index - 1], order[index + 1]]).toContain(to);
        }
    });
});
