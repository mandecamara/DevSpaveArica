// Shared deterministic comparison; no private data enters this module.
export const configFields = ['whatsapp','linkedin','facebook','youtube','email','web3formsAccessKey','newsletterUsername'];
export function canonical(value) {
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
    return JSON.stringify(value);
}
export function publicConfig(config) {
    return Object.fromEntries(configFields.map(k => [k, config[k] || '']));
}
