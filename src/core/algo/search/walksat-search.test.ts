/**
 * walksat-search.test.ts – Minimum viable test for WalkSAT Search.
 */

import { describe, expect, it } from "vitest";
import walksatSearch from "./walksat-search";

describe("WalksatSearch", () => {
    it("yields at least one frame", () => {
        const generator = walksatSearch.run(walksatSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("reports a SAT assignment only when it satisfies every clause", () => {
        const clauses = [
            [1, 2],
            [-1, 3],
            [-2, -3],
            [1, -3],
        ];
        const frames = [...walksatSearch.run(walksatSearch.defaultInput)];
        const last = frames[frames.length - 1]!;
        const solution = last.meta.solution as string[] | undefined;
        if (!solution) return;
        const assignment = new Map(
            solution.map((entry) => {
                const [name, value] = entry.split("=");
                return [name as string, value === "true"];
            }),
        );
        for (const clause of clauses) {
            const holds = clause.some((literal) => {
                const value = assignment.get(`x${Math.abs(literal)}`) ?? false;
                return literal > 0 ? value : !value;
            });
            expect(holds, `clause ${clause.join("∨")}`).toBe(true);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = walksatSearch.run(walksatSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
