import { describe, expect, it } from "vitest";
import treeColoringDp from "./tree-coloring-dp";

describe("TreeColoringDp", () => {
    it("yields at least one frame", () => {
        const generator = treeColoringDp.run(treeColoringDp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeColoringDp.run(treeColoringDp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches a brute-force minimum over all proper 3-colorings", () => {
        const input = treeColoringDp.defaultInput as {
            parentMap: Record<string, string | null>;
            ids: string[];
            costs: Record<string, number[]>;
        };
        const last = [...treeColoringDp.run(input)].at(-1)!;
        const ids = input.ids;
        const edges = Object.entries(input.parentMap).filter(([, p]) => p !== null) as Array<
            [string, string]
        >;
        const color = new Map<string, number>();
        let best = Infinity;
        const assign = (i: number): void => {
            if (i === ids.length) {
                let total = 0;
                for (const id of ids)
                    total += (input.costs[id] as number[])[color.get(id) as number] as number;
                best = Math.min(best, total);
                return;
            }
            const id = ids[i] as string;
            for (let c = 0; c < 3; c += 1) {
                color.set(id, c);
                if (
                    edges.every(
                        ([a, b]) =>
                            !(color.has(a) && color.has(b)) || color.get(a) !== color.get(b),
                    )
                ) {
                    assign(i + 1);
                }
                color.delete(id);
            }
        };
        assign(0);
        expect(last.meta["minCost"]).toBe(best);
    });
});
