import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import petri from "./petri-net-reachability";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

const PLACES = ["wait1", "crit1", "wait2", "crit2", "sem"];
const TRANSITIONS = [
    { name: "enter1", inputs: ["wait1", "sem"], outputs: ["crit1"] },
    { name: "exit1", inputs: ["crit1"], outputs: ["wait1", "sem"] },
    { name: "enter2", inputs: ["wait2", "sem"], outputs: ["crit2"] },
    { name: "exit2", inputs: ["crit2"], outputs: ["wait2", "sem"] },
];
const INITIAL: Record<string, number> = { wait1: 1, crit1: 0, wait2: 1, crit2: 0, sem: 1 };

/** Independent oracle: iterate the transition closure to a fixed point. */
function oracle(): { markings: number; edges: number } {
    const key = (marking: Map<string, number>) =>
        PLACES.map((place) => `${place}=${marking.get(place) ?? 0}`).join(",");
    const initial = new Map<string, number>(PLACES.map((place) => [place, INITIAL[place] ?? 0]));
    const known = new Map<string, Map<string, number>>([[key(initial), initial]]);
    const edges = new Set<string>();
    let changed = true;
    while (changed) {
        changed = false;
        for (const [fromKey, marking] of [...known]) {
            for (const transition of TRANSITIONS) {
                if (!transition.inputs.every((place) => (marking.get(place) ?? 0) >= 1)) continue;
                const next = new Map(marking);
                for (const place of transition.inputs) next.set(place, (next.get(place) ?? 0) - 1);
                for (const place of transition.outputs) next.set(place, (next.get(place) ?? 0) + 1);
                const toKey = key(next);
                const edge = `${fromKey}|${transition.name}|${toKey}`;
                if (!edges.has(edge)) {
                    edges.add(edge);
                    changed = true;
                }
                if (!known.has(toKey)) {
                    known.set(toKey, next);
                    changed = true;
                }
            }
        }
    }
    return { markings: known.size, edges: edges.size };
}

let cached: VisualFrame[] | null = null;

function frames(): VisualFrame[] {
    if (cached === null) {
        cached = [...petri.run(petri.defaultInput)];
    }
    return cached;
}

describe("PetriNetReachability", () => {
    it("matches the fixed-point closure oracle", () => {
        const expected = oracle();
        const last = frames()[frames().length - 1]!;
        expect(last.meta.markings).toBe(expected.markings);
        expect(last.meta.edges).toBe(expected.edges);
    });

    it("never lets both processes sit in their critical sections", () => {
        const last = frames()[frames().length - 1]!;
        for (const entity of last.entities) {
            const marking = String(entity.metadata.marking);
            const crit1 = Number(/crit1=(\d+)/.exec(marking)?.[1] ?? 0);
            const crit2 = Number(/crit2=(\d+)/.exec(marking)?.[1] ?? 0);
            expect(crit1 + crit2).toBeLessThanOrEqual(1);
        }
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = petri.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < petri.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...petri.run(petri.defaultInput)];
        const second = [...petri.run(petri.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
