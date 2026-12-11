/**
 * apollonius-diagram.test.ts – Independent brute-force nearest-site oracle,
 * weighted nearest property, equal-radius Voronoi property, frame shape,
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./apollonius-diagram";

type Site = { center: [number, number]; radius: number };

const ROWS = 20;
const COLS = 20;

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 20000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(20000);
    return frames;
}

function finalCells(input: unknown) {
    const frames = framesFor(input);
    const last = frames[frames.length - 1]!;
    return last.entities
        .filter((entity) => entity.type === "cell")
        .map((entity) => ({
            row: entity.metadata.row as number,
            col: entity.metadata.col as number,
            site: entity.metadata.site as number,
        }));
}

function bruteForce(sites: Site[], row: number, col: number): number {
    const x = col + 0.5;
    const y = row + 0.5;
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < sites.length; i += 1) {
        const d = Math.hypot(x - sites[i]!.center[0], y - sites[i]!.center[1]) - sites[i]!.radius;
        if (d < bestDistance) {
            bestDistance = d;
            best = i;
        }
    }
    return best;
}

describe("Apollonius Diagram", () => {
    it("labels every cell like an independent brute-force scan", () => {
        const sites = (mod.defaultInput as { sites: Site[] }).sites;
        const cells = finalCells(mod.defaultInput);
        expect(cells.length).toBe(ROWS * COLS);
        for (const cell of cells) {
            expect(cell.site).toBe(bruteForce(sites, cell.row, cell.col));
        }
    });

    it("never labels a cell with a site that is farther in weighted distance", () => {
        const sites = (mod.defaultInput as { sites: Site[] }).sites;
        for (const cell of finalCells(mod.defaultInput)) {
            const x = cell.col + 0.5;
            const y = cell.row + 0.5;
            const own =
                Math.hypot(x - sites[cell.site]!.center[0], y - sites[cell.site]!.center[1]) -
                sites[cell.site]!.radius;
            for (const site of sites) {
                const other = Math.hypot(x - site.center[0], y - site.center[1]) - site.radius;
                expect(own).toBeLessThanOrEqual(other + 1e-12);
            }
        }
    });

    it("reduces to the ordinary Voronoi diagram when radii are equal", () => {
        const sites: Site[] = [
            { center: [4, 4], radius: 0 },
            { center: [15, 6], radius: 0 },
            { center: [9, 16], radius: 0 },
        ];
        for (const cell of finalCells({ sites })) {
            expect(cell.site).toBe(bruteForce(sites, cell.row, cell.col));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(50);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("point");
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(500);
    });
});
