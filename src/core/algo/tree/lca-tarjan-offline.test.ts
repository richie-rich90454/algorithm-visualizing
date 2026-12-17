/**
 * lca-tarjan-offline.test.ts – Minimum viable test for LCA (Tarjan Offline).
 */

import { describe, expect, it } from "vitest";
import lcaTarjanOffline from "./lca-tarjan-offline";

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

describe("LcaTarjanOffline", () => {
    it("yields at least one frame", () => {
        const generator = lcaTarjanOffline.run(lcaTarjanOffline.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = lcaTarjanOffline.run(lcaTarjanOffline.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("answers every default query with the true LCA", () => {
        const input = lcaTarjanOffline.defaultInput as {
            parentMap: Record<string, string | null>;
            queries: Array<[string, string]>;
        };
        const frames = [...lcaTarjanOffline.run(input)];
        const final = frames[frames.length - 1]!;
        const answers = new Map(
            (final.meta["answers"] as string[]).map((entry) => {
                const [key, value] = entry.split("=");
                return [key, value] as const;
            }),
        );
        input.queries.forEach(([u, v], index) => {
            expect(answers.get(`Q${index}`)).toBe(bruteLca(input.parentMap, u, v));
        });
    });
});
