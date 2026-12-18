import { describe, expect, it } from "vitest";
import mod from "./hits-hubs-authorities";

describe("HITS Hubs and Authorities", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("ranks C as the top authority and A as the top hub", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.meta.topAuthority).toBe("C");
        expect(last.meta.topHub).toBe("A");
    });

    it("matches an independent unrounded power iteration", () => {
        const graph: Record<string, string[]> = { A: ["B", "C"], B: ["C"], C: [] };
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
        let auth = new Map(labels.map((v) => [v, 1]));
        let hub = new Map(labels.map((v) => [v, 1]));
        for (let round = 0; round < 200; round += 1) {
            const na = new Map(
                labels.map((v) => [
                    v,
                    labels.reduce(
                        (sum, u) =>
                            sum + ((graph[u] ?? []).includes(v) ? (hub.get(u) as number) : 0),
                        0,
                    ),
                ]),
            );
            const nh = new Map(
                labels.map((v) => [
                    v,
                    labels.reduce(
                        (sum, u) =>
                            sum + ((graph[v] ?? []).includes(u) ? (auth.get(u) as number) : 0),
                        0,
                    ),
                ]),
            );
            const norm = (m: Map<string, number>): Map<string, number> => {
                const s = Math.sqrt([...m.values()].reduce((x, y) => x + y * y, 0)) || 1;
                return new Map([...m].map(([v, x]) => [v, x / s]));
            };
            auth = norm(na);
            hub = norm(nh);
        }
        const argmax = (m: Map<string, number>): string =>
            [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.meta.topAuthority).toBe(argmax(auth));
        expect(last.meta.topHub).toBe(argmax(hub));
    });
});
