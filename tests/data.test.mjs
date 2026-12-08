import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { normalize, readSubscribers, parseCSV, endOf, usernamePattern, publicEvents } = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../public/admin/data.js', import.meta.url))).toString('base64'));
test('migration from V3 preserves the existing event and archive', () => {
    const e = {
        titre: 'Test', date: '2026-12-31'
    }, s = normalize({
        events: {
            prochain: e, passes: [{
                    titre: 'Archive', date: '2026-01-01'
                }]
        }, config: {}
    });
    assert.deepEqual(s.events.avenir, [e]);
    assert.equal(s.events.passes.length, 1);
    assert.equal(s.events.chiffres.membres, null);
    assert.deepEqual(s.subscribers, []);
    assert.equal(s.events.prochain, undefined);
});
test('multiple upcoming events and verified figures preserved', () => {
    const s = normalize({
        events: {
            avenir: [{
                    titre: 'A', date: '2027-01-01'
                }, {
                    titre: 'B', date: '2027-01-02'
                }], passes: [], chiffres: {
                membres: 24, pays: -2
            }
        }, config: {}
    });
    assert.equal(s.events.avenir.length, 2);
    assert.equal(s.events.chiffres.membres, 24);
    assert.equal(s.events.chiffres.pays, null);
    assert.equal(endOf({
        date: '2027-01-01', fin: '10:00'
    }), Date.parse('2027-01-01T10:00:00Z'));
});
test('CSV handles quoted data, BOM, duplicate emails and status', () => {
    const list = readSubscribers('\ufeffemail,type,notes\r\nA@example.org,regular,"hello, world"\r\na@example.org,unsubscribed,"a""b"\r\nb@example.org,unactivated,x');
    assert.deepEqual(list, [{
            email: 'a@example.org', status: 'unsubscribed'
        }, {
            email: 'b@example.org', status: 'unactivated'
        }]);
    assert.deepEqual(parseCSV('"a\nb",x'), [['a\nb', 'x']]);
});
test('invalid CSV or email rejected', () => {
    assert.throws(() => readSubscribers('name\nAlice'));
    assert.throws(() => readSubscribers('email\nnot-an-email'));
    assert.throws(() => parseCSV('"broken'));
});
test('newsletter username cannot change destination origin', () => {
    assert(usernamePattern.test('devspace-africa'));
    for (const x of ['https://bad.org', '../evil', 'abc?x=1', 'a/b'])
        assert(!usernamePattern.test(x));
});
test('public export excludes personal data and arbitrary properties', () => {
    const s = normalize({
        events: {
            avenir: [{
                    titre: 'A', date: '2027-01-01', email: 'private@example.org'
                }], passes: [], chiffres: {
                membres: 1
            }
        }, config: {}, subscribers: [{
                email: 'private@example.org', status: 'regular'
            }]
    });
    assert(!JSON.stringify(publicEvents(s.events)).includes('private@example.org'));
    assert.equal(publicEvents(s.events).chiffres.membres, 1);
});
