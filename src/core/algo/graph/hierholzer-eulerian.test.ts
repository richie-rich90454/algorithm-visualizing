/**
 * hierholzer-eulerian.test.ts – Minimum viable test for Hierholzer Eulerian.
 */

import { describe, expect, it } from "vitest";
import hierholzerEulerian from "./hierholzer-eulerian";

describe("HierholzerEulerian", () => {
    it("yields at least one frame", () => {
        const generator = hierholzerEulerian.run(hierholzerEulerian.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = hierholzerEulerian.run(hierholzerEulerian.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("consumes every edge and reports a closed circuit on the default graph", () => {
        const frames = [...hierholzerEulerian.run(hierholzerEulerian.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.description).toContain("Eulerian circuit");
        expect(last.edges.every((edge) => edge.state === "sorted")).toBe(true);
    });

    it("does not claim a circuit for an unbalanced graph", () => {
        const last = [...hierholzerEulerian.run({ graph: { A: ["B"] } })].at(-1)!;
        expect(last.description).not.toContain("Eulerian circuit");
    });

    it("reports a walk that really uses every edge once and closes", () => {
        const graph = (hierholzerEulerian.defaultInput as { graph: Record<string, string[]> })
            .graph;
        const last = [...hierholzerEulerian.run(hierholzerEulerian.defaultInput)].at(-1)!;
        const walk = last.description
            .replace("Eulerian circuit: ", "")
            .replace(/\.$/, "")
            .split(" → ");
        const remaining = new Map<string, number>();
        for (const [u, list] of Object.entries(graph)) {
            for (const v of list) remaining.set(`${u}>${v}`, (remaining.get(`${u}>${v}`) ?? 0) + 1);
        }
        expect(walk[0]).toBe(walk[walk.length - 1]);
        for (let i = 0; i + 1 < walk.length; i += 1) {
            const u = walk[i]!;
            const v = walk[i + 1]!;
            const key = `${u}>${v}`;
            expect(remaining.get(key) ?? 0).toBeGreaterThan(0);
            remaining.set(key, (remaining.get(key) ?? 0) - 1);
        }
        expect([...remaining.values()].every((count) => count === 0)).toBe(true);
    });
});
