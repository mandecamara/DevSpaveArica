import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../public/admin/vault.js', import.meta.url), 'utf8');
const { createKey, seal, unseal, validateEnvelope } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const password = 'a-strong-testing-password-123';
test('reject short password', async () => {
    await assert.rejects(createKey('short'));
});
test('encrypt, authenticate, wrong password, tampering, fresh IV and rotation', async () => {
    const a = await createKey(password);
    const data = {
        draft: 'private text', events: [1]
    };
    const e = await seal(data, a.key, a.salt);
    assert.equal(e.iterations, 600000);
    assert.ok(!JSON.stringify(e).includes('private text'));
    assert.ok(!JSON.stringify(e).includes(password));
    assert.deepEqual((await unseal(e, password)).data, data);
    await assert.rejects(unseal(e, 'incorrect-password-123'));
    const bytes = Buffer.from(e.data, 'base64');
    bytes[0] ^= 1;
    await assert.rejects(unseal({
        ...e, data: bytes.toString('base64')
    }, password));
    assert.notEqual((await seal(data, a.key, a.salt)).iv, e.iv);
    const b = await createKey('another-strong-password-456');
    const rotated = await seal(data, b.key, b.salt);
    await assert.rejects(unseal(rotated, password));
    assert.deepEqual((await unseal(rotated, 'another-strong-password-456')).data, data);
    assert.notEqual(a.salt, b.salt);
});
test('reject unrecognized envelope', () => assert.throws(() => validateEnvelope({
    version: 2
})));
