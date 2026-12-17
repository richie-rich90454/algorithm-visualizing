import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import closRouting from "./clos-network-routing";

const VALID_STATES = new Set([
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

function collect(input: unknown): VisualFrame[] {
    return [...closRouting.run(input)];
}

describe("ClosNetworkRouting", () => {
    it("emits well-formed graph frames and terminates", () => {
        let index = 0;
        for (const frame of closRouting.run(closRouting.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(closRouting.pseudocode!.length);

            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
            index += 1;
        }
        expect(index).toBeGreaterThan(0);
    });

    it("references every pseudocode line from at least one frame", () => {
        const referenced = new Set<number>();
        for (const frame of closRouting.run(closRouting.defaultInput)) {
            referenced.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < closRouting.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("produces a conflict-free Clos routing (independent oracle)", () => {
        const cases = [
            { groups: 3, inlets: 2, middles: 2, permutation: [5, 2, 0, 4, 1, 3] },
            {
                groups: 4,
                inlets: 3,
                middles: 4,
                permutation: [11, 4, 7, 0, 9, 2, 5, 10, 1, 8, 3, 6],
            },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const routeFrame = frames.find((frame) => Array.isArray(frame.meta.routing));
            expect(routeFrame).toBeDefined();
            const routing = routeFrame!.meta.routing as Array<[number, number, number]>;
            const ports = input.groups * input.inlets;
            expect(routing.length).toBe(ports);

            const seenInputMiddle = new Set<string>();
            const seenOutputMiddle = new Set<string>();
            for (const [port, middle, destination] of routing) {
                expect(destination).toBe(input.permutation[port]);
                const inputSwitch = Math.floor(port / input.inlets);
                const outputSwitch = Math.floor(destination / input.inlets);
                expect(middle).toBeGreaterThanOrEqual(0);
                expect(middle).toBeLessThan(input.middles);
                const inputKey = `${inputSwitch}-${middle}`;
                const outputKey = `${outputSwitch}-${middle}`;
                expect(seenInputMiddle.has(inputKey)).toBe(false);
                expect(seenOutputMiddle.has(outputKey)).toBe(false);
                seenInputMiddle.add(inputKey);
                seenOutputMiddle.add(outputKey);
            }
        }
    });

    it("assigns each round's ports to distinct input and output switches", () => {
        const frames = collect(closRouting.defaultInput);
        const rounds = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(rounds.length).toBeGreaterThan(0);
        for (const [round, frame] of rounds.entries()) {
            const ports = frame.meta.ports as number[];
            const seenInput = new Set<number>();
            const seenOutput = new Set<number>();
            for (const port of ports) {
                const destination = [5, 2, 0, 4, 1, 3][port];
                const inputSwitch = Math.floor(port / 2);
                const outputSwitch = Math.floor(destination / 2);
                expect(seenInput.has(inputSwitch)).toBe(false);
                expect(seenOutput.has(outputSwitch)).toBe(false);
                seenInput.add(inputSwitch);
                seenOutput.add(outputSwitch);
            }
            expect(frame.meta.middle).toBe(round);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect(closRouting.defaultInput))).toBe(
            JSON.stringify(collect(closRouting.defaultInput)),
        );
    });
});
