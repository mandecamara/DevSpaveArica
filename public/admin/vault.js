const encoder = new TextEncoder(), decoder = new TextDecoder();
export const ITERATIONS = 600000;
const random = n => crypto.getRandomValues(new Uint8Array(n));
const b64 = bytes => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192)
        s += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(s);
};
const un64 = s => Uint8Array.from(atob(s), x => x.charCodeAt(0));
export function validateEnvelope(v) {
    if (!v || v.version !== 1 || v.kdf !== 'PBKDF2-SHA256' || v.iterations !== ITERATIONS || v.cipher !== 'AES-256-GCM' || typeof v.salt !== 'string' || typeof v.iv !== 'string' || typeof v.data !== 'string' || v.salt.length !== 24 || v.iv.length !== 16 || v.data.length > 8000000 || un64(v.salt).length !== 16 || un64(v.iv).length !== 12 || un64(v.data).length < 16)
        throw Error('Coffre invalide.');
    return v;
}
export async function derive(password, salt) {
    const base = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({
        name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256'
    }, base, {
        name: 'AES-GCM', length: 256
    }, false, ['encrypt', 'decrypt']);
}
export async function createKey(password) {
    if (password.length < 14 || password.length > 256)
        throw Error('Choisissez un mot de passe de 14 à 256 caractères.');
    const salt = random(16);
    return {
        key: await derive(password, salt), salt: b64(salt)
    };
}
const aad = encoder.encode('DevSpace-Africa-vault-v1');
export async function seal(data, key, salt) {
    const iv = random(12);
    const bytes = await crypto.subtle.encrypt({
        name: 'AES-GCM', iv, additionalData: aad
    }, key, encoder.encode(JSON.stringify(data)));
    return {
        version: 1, kdf: 'PBKDF2-SHA256', iterations: ITERATIONS, cipher: 'AES-256-GCM', salt, iv: b64(iv), data: b64(new Uint8Array(bytes))
    };
}
export async function unseal(envelope, password) {
    const v = validateEnvelope(envelope);
    const key = await derive(password, un64(v.salt));
    const bytes = await crypto.subtle.decrypt({
        name: 'AES-GCM', iv: un64(v.iv), additionalData: aad
    }, key, un64(v.data));
    return {
        key, salt: v.salt, data: JSON.parse(decoder.decode(bytes))
    };
}
