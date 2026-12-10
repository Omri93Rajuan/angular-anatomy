export const discoveryBudget = {
    elements: 20_000,
    components: 1_800,
    fallbackNodes: 700,
    milliseconds: 450,
};
export function visualBudget(expanded) {
    const scale = expanded ? 2 : 1;
    return {
        milliseconds: 650 * scale,
        items: 4_500 * scale,
        characters: 1_700_000 * scale,
        visits: 18_000 * scale,
    };
}
