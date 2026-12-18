/**
 * lca-binary-lifting.test.ts – Minimum viable test for LCA (Binary Lifting).
 */

import { describe, expect, it } from "vitest";
import lcaBinaryLifting from "./lca-binary-lifting";

interface Input {
    parentMap: Record<string, string | null>;
    ids: string[];
    query: [string, string];
}

/** Independent naive LCA: climb from v until an ancestor of u is met. */
function naiveLca(parentMap: Record<string, string | null>, u: string, v: string): string {
    const ancestors = new Set<string>();
    let cursor: string | null = u;
    while (cursor !== null) {
        ancestors.add(cursor);
        cursor = parentMap[cursor] ?? null;
    }
    cursor = v;
    while (cursor !== null && !ancestors.has(cursor)) {
        cursor = parentMap[cursor] ?? null;
    }
    return cursor ?? "";
}

function lastLca(input: Input): string {
    const frames = [...lcaBinaryLifting.run(input)];
    return String(frames[frames.length - 1]?.meta["lca"] ?? "");
}

describe("LcaBinaryLifting", () => {
    it("yields at least one frame", () => {
        const generator = lcaBinaryLifting.run(lcaBinaryLifting.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = lcaBinaryLifting.run(lcaBinaryLifting.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the naive LCA on the default query and on a deep pair", () => {
        const input = lcaBinaryLifting.defaultInput as Input;
        expect(lastLca(input)).toBe(naiveLca(input.parentMap, input.query[0], input.query[1]));

        const parentMap: Record<string, string | null> = { R: null };
        const ids = ["R"];
        for (const side of ["a", "b"]) {
            let parent = "R";
            for (let i = 1; i <= 20; i += 1) {
                const id = `${side}${i}`;
                parentMap[id] = parent;
                ids.push(id);
                parent = id;
            }
        }
        const deep: Input = { parentMap, ids, query: ["a20", "b20"] };
        expect(lastLca(deep)).toBe(naiveLca(parentMap, "a20", "b20"));
        expect(lastLca(deep)).toBe("R");
    });
});
