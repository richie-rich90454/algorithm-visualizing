/**
 * rubber-hose-cryptanalysis.ts - Rubber-Hose Cryptanalysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cryptanalysis usually means attacking the math. Rubber-hose cryptanalysis
 * attacks the person who knows the key: if a wrench costs five dollars and the
 * holder gives in after three visits, the cheapest attack on a 128-bit key is
 * not 2^128 guesses, it is a fifteen-dollar conversation. The module prices
 * both paths, picks the cheaper one, and, when coercion wins, applies pressure
 * one unit at a time until the holder surrenders the key.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^keyBits) for brute force, O(r) for coercion of resistance r
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar for the brute-force cost and one for the coercion cost.
 *   - The path being priced is YELLOW (comparing).
 *   - The cheaper path turns GREEN (sorted) once the comparison is made.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: both costs are closed-form and the pressure loop is
 *     bounded by the holder's resistance.
 *   - The selected path is the minimum of the two estimated costs.
 *   - The model is a joke about threat modeling, not a real attack.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HoseInput {
    keyBits?: number;
    holderResistance?: number;
    wrenchCost?: number;
    key?: string;
}

const DEFAULT_KEY_BITS = 128;
const DEFAULT_RESISTANCE = 3;
const DEFAULT_WRENCH_COST = 5;
const DEFAULT_KEY = "0x5EED";

/**
 * Build the two path bars.
 *
 * @param keyBits Key length, used in the brute-force label.
 * @param resistance The holder's resistance to persuasion.
 * @param wrenchCost The price of one unit of persuasion.
 * @param active Path currently being priced, or null.
 * @param chosen Path already selected, or null.
 */
function makeBars(
    keyBits: number,
    resistance: number,
    wrenchCost: number,
    active: "brute" | "hose" | null,
    chosen: "brute" | "hose" | null,
): VisualEntity[] {
    const brute = 2 ** keyBits;
    const hose = wrenchCost * resistance;
    const rows: Array<{ path: "brute" | "hose"; label: string; cost: number }> = [
        { path: "brute", label: `brute 2^${keyBits}`, cost: brute },
        { path: "hose", label: `hose ${wrenchCost} x ${resistance}`, cost: hose },
    ];
    return rows.map((row, index) => {
        let state: EntityState = "idle";
        if (chosen === row.path) state = "sorted";
        else if (active === row.path) state = "comparing";
        return {
            id: `path-${index}`,
            type: "bar" as const,
            label: row.label,
            value: Math.log10(row.cost),
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { path: row.path, cost: row.cost, log10Cost: Math.log10(row.cost) },
        };
    });
}

/**
 * The Rubber-Hose Cryptanalysis generator.
 *
 * @param input Either a configuration object or malformed data.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HoseInput | null) ?? {};
    const keyBits =
        typeof task.keyBits === "number"
            ? Math.max(1, Math.min(512, Math.floor(task.keyBits)))
            : DEFAULT_KEY_BITS;
    const resistance =
        typeof task.holderResistance === "number"
            ? Math.max(1, Math.min(8, Math.floor(task.holderResistance)))
            : DEFAULT_RESISTANCE;
    const wrenchCost =
        typeof task.wrenchCost === "number"
            ? Math.max(1, Math.min(1000, task.wrenchCost))
            : DEFAULT_WRENCH_COST;
    const key = typeof task.key === "string" && task.key.length > 0 ? task.key : DEFAULT_KEY;

    const bruteForceCost = 2 ** keyBits;
    const coercionCost = wrenchCost * resistance;
    const chosen: "brute" | "hose" = coercionCost < bruteForceCost ? "hose" : "brute";

    let step = 0;
    let pressure = 0;
    let revealed = false;

    const frame = (
        active: "brute" | "hose" | null,
        selected: "brute" | "hose" | null,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(keyBits, resistance, wrenchCost, active, selected),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            keyBits,
            resistance,
            wrenchCost,
            bruteForceCost,
            coercionCost,
            chosen,
            pressure,
            key: revealed ? key : "",
        },
    });

    yield frame(
        null,
        null,
        `A ${keyBits}-bit key, a holder with resistance ${resistance}, and a ${wrenchCost}-dollar wrench.`,
        0,
    );
    yield frame(
        "brute",
        null,
        `Brute force is up to 2^${keyBits} = ${bruteForceCost.toExponential(3)} key guesses.`,
        1,
    );
    yield frame("hose", null, `Coercion costs ${wrenchCost} x ${resistance} = ${coercionCost}.`, 2);
    yield frame(
        null,
        null,
        `Compare ${coercionCost} with ${bruteForceCost.toExponential(3)}: the smaller number is the cheaper attack.`,
        3,
    );

    if (chosen === "hose") {
        for (let p = 1; p <= resistance; p += 1) {
            pressure = p;
            if (p < resistance) {
                yield frame(
                    "hose",
                    "hose",
                    `Pressure ${p} of ${resistance}: the holder still refuses.`,
                    4,
                );
            } else {
                revealed = true;
                yield frame(
                    "hose",
                    "hose",
                    `Pressure ${p}: the holder surrenders the key ${key}.`,
                    5,
                );
            }
        }
    } else {
        yield frame("brute", "brute", `Coercion is not cheaper, so no pressure is applied.`, 4);
    }

    yield frame(
        chosen === "hose" ? "hose" : "brute",
        chosen,
        chosen === "hose"
            ? `Done: coercion wins; the key ${key} was recovered after ${pressure} unit(s) of pressure.`
            : `Done: brute force wins; no wrench was needed for a ${keyBits}-bit key.`,
        6,
    );
}

/** The Rubber-Hose Cryptanalysis module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Cryptanalysis usually means attacking the math. Rubber-hose cryptanalysis attacks the person who knows the key. If a wrench costs five dollars and the holder gives in after three visits, the cheapest attack on a 128-bit key is not 2^128 guesses, it is a fifteen-dollar conversation. The cipher is fine and the key custody is not.",
        invariants: [
            "The brute-force estimate is 2^keyBits, an upper bound on the number of keys.",
            "The coercion estimate is wrenchCost times holderResistance.",
            "The chosen path is the one with the smaller estimated cost.",
            "The pressure counter never exceeds the holder's resistance.",
        ],
        correctness:
            "The two costs are computed independently and compared directly, so the selected path is the minimum of the estimates. Under coercion the pressure counter rises by one per step and stops at the resistance, where the holder surrenders the key, so the loop terminates. The model is deliberately crude: it prices a person, not a cipher.",
        complexityRationale:
            "Brute force examines up to 2^keyBits keys, which is exponential in the key size; the expected count is half that. Coercion takes r steps for a holder with resistance r. Only a fixed number of counters is stored, so the space is O(1). The exponent itself is one floating-point power, so the module runs in constant time.",
        uses: [
            "Threat modeling that includes people, not just algorithms",
            "Teaching why key custody and duress resistance matter",
            "A cautionary example for security awareness training",
        ],
        references: [
            "XKCD 538, Security (2009)",
            "Wikipedia, Rubber-hose cryptanalysis",
            "Schneier, Secrets and Lies (2000), on attacking the weakest link",
        ],
        workedExample:
            "With a 128-bit key, three units of resistance, and a five-dollar wrench, brute force is 2^128 about 3.4e38 operations while coercion costs 15. The module applies pressure at 1 and 2, gets the key at 3, and reports coercion as the cheaper attack.",
    },
    id: "rubber-hose-cryptanalysis",
    name: "Rubber-Hose Cryptanalysis",
    category: "cryptography-security",
    complexity: { time: "O(2^keyBits) brute force, O(r) coercion", space: "O(1)" },
    defaultInput: {
        keyBits: DEFAULT_KEY_BITS,
        holderResistance: DEFAULT_RESISTANCE,
        wrenchCost: DEFAULT_WRENCH_COST,
        key: DEFAULT_KEY,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the key size, the holder's resistance, the wrench cost, and the key",
        "compute the brute-force work as 2^keyBits",
        "compute the coercion cost as wrenchCost x holderResistance",
        "compare the two costs",
        "if coercion is cheaper, apply pressure one unit at a time",
        "when pressure reaches the resistance, the holder surrenders the key",
        "done: report the cheaper path and the recovered key",
    ],
};

export default module;
