/**
 * voronoi-diagram-fortune.test.ts – Minimum viable test.
 */
import { describe, expect, it } from "vitest";
import voronoi from "./voronoi-diagram-fortune";

describe("VoronoiDiagramFortune", () => {
    it("yields at least one frame", () => {
        const generator = voronoi.run(voronoi.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("places the Voronoi vertex at the circumcenter of three sites", () => {
        const points: Array<[number, number]> = [
            [0, 0],
            [4, 0],
            [0, 3],
        ];
        const frames = [...voronoi.run({ points })];
        const vertexFrame = frames.find((frame) => frame.codeLineNumber === 2)!;
        expect(vertexFrame.meta.vertices).toBe(1);
        const vertex = vertexFrame.entities.find((entity) => entity.id.startsWith("v-"))!;
        // Right triangle: the circumcenter is the midpoint of the hypotenuse.
        expect(vertex.x).toBeCloseTo(2, 9);
        expect(vertex.y).toBeCloseTo(1.5, 9);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = voronoi.run(voronoi.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
