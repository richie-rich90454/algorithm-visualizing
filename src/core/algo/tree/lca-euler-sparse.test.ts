/**
 * lca-euler-sparse.test.ts – Minimum viable test for LCA (Euler + Sparse Table).
 */

import { describe, expect, it } from "vitest";
import lcaEulerSparse from "./lca-euler-sparse";

/** Independent oracle: climb both ancestor chains and take the first common node. */
function bruteLca(parentMap: Record<string, string | null>, u: string, v: string): string {
    const up = new Set<string>();
    let cursor: string | null | undefined = u;
    while (cursor !== undefined && cursor !== null) {
        up.add(cursor);
        cursor = parentMap[cursor] ?? null;
    }
    cursor = v;
    while (cursor !== undefined && cursor !== null && !up.has(cursor)) {
        cursor = parentMap[cursor] ?? null;
    }
    return cursor ?? "";
}

describe("LcaEulerSparse", () => {
    it("yields at least one frame", () => {
        const generator = lcaEulerSparse.run(lcaEulerSparse.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = lcaEulerSparse.run(lcaEulerSparse.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the true LCA of the default query", () => {
        const input = lcaEulerSparse.defaultInput as {
            parentMap: Record<string, string | null>;
            query: [string, string];
        };
        const frames = [...lcaEulerSparse.run(input)];
        const final = frames[frames.length - 1]!;
        expect(final.meta["lca"]).toBe(bruteLca(input.parentMap, input.query[0], input.query[1]));
    });
});
