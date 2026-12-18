import { describe, expect, it } from "vitest";
import treeEdgeCoverDp from "./tree-edge-cover-dp";

describe("TreeEdgeCoverDp", () => {
    it("yields at least one frame", () => {
        const generator = treeEdgeCoverDp.run(treeEdgeCoverDp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treeEdgeCoverDp.run(treeEdgeCoverDp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the brute-force minimum edge cover with a valid cover", () => {
        const input = treeEdgeCoverDp.defaultInput as {
            parentMap: Record<string, string>;
            ids: string[];
        };
        const pairs: Array<[string, string]> = [];
        for (const id of input.ids) {
            const parent = input.parentMap[id];
            if (parent && input.ids.includes(parent)) pairs.push([parent, id]);
        }
        let best = Number.POSITIVE_INFINITY;
        for (let mask = 0; mask < 1 << pairs.length; mask += 1) {
            const covered = new Set<string>();
            let size = 0;
            pairs.forEach(([a, b], k) => {
                if ((mask >> k) & 1) {
                    size += 1;
                    covered.add(a);
                    covered.add(b);
                }
            });
            if (input.ids.every((id) => covered.has(id)) && size < best) best = size;
        }
        const last = [...treeEdgeCoverDp.run(input)].at(-1)!;
        expect(last.meta["minCover"]).toBe(best);
        const cover = last.meta["coverEdges"] as string[];
        expect(cover.length).toBe(best);
        const covered = new Set<string>();
        for (const edge of cover) {
            const [a, b] = edge.replace("edge-node-", "").split("-node-");
            covered.add(a as string);
            covered.add(b as string);
        }
        for (const id of input.ids) expect(covered.has(id)).toBe(true);
    });
});
