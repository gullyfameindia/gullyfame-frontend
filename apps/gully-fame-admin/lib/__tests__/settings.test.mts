/**
 * Settings page data (no network): the server's settings answer is read defensively and every
 * value is checked before it is sent to PUT admin/settings.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const { parseSettings, validateSetting, DEFAULT_SETTINGS } = await import('../settingsApi.ts');

describe('parseSettings', () => {
  test('drops unknown field types and empty groups', () => {
    const data = parseSettings({
      groups: [
        { id: 'a', label: 'A', fields: [{ key: 'x', type: 'bool', label: 'X', value: true, default: false, overridden: true }] },
        { id: 'b', label: 'B', fields: [{ key: 'y', type: 'color', label: 'Y' }] },
      ],
    });
    assert.equal(data.groups.length, 1);
    assert.equal(data.groups[0].fields[0].overridden, true);
    assert.deepEqual(data.history, []);
  });

  test('a missing answer gives an empty page, not a crash', () => {
    assert.deepEqual(parseSettings(undefined), { groups: [], updatedAt: undefined, history: [] });
  });
});

describe('validateSetting', () => {
  const int = { key: 'withdrawMinCoins', type: 'int', label: 'Min', min: 1, max: 100, value: 10, default: 10, overridden: false } as const;
  test('ints must be whole and in range', () => {
    assert.equal(validateSetting(int, 5), null);
    assert.match(validateSetting(int, 0) ?? '', /at least 1/);
    assert.match(validateSetting(int, 101) ?? '', /at most 100/);
    assert.match(validateSetting(int, 1.5) ?? '', /whole number/);
  });
  test('null always means back to default', () => {
    assert.equal(validateSetting(int, null), null);
  });
  test('versions and links', () => {
    const version = { ...int, type: 'version' } as const;
    const url = { ...int, type: 'url' } as const;
    assert.equal(validateSetting(version, '1.2.0'), null);
    assert.notEqual(validateSetting(version, 'v1'), null);
    assert.equal(validateSetting(url, 'https://play.google.com/x'), null);
    assert.notEqual(validateSetting(url, 'http://x.com'), null);
  });
});

describe('DEFAULT_SETTINGS', () => {
  const fields = DEFAULT_SETTINGS.groups.flatMap((g) => g.fields);

  test('every default is valid and keys are unique', () => {
    for (const f of fields) assert.equal(validateSetting(f, f.default), null, f.key);
    assert.equal(new Set(fields.map((f) => f.key)).size, fields.length);
  });

  test('survives parseSettings unchanged and covers the app-config keys', () => {
    const json = (v: unknown) => JSON.parse(JSON.stringify(v));
    assert.deepEqual(json(parseSettings(DEFAULT_SETTINGS).groups), json(DEFAULT_SETTINGS.groups));
    const keys = new Set(fields.map((f) => f.key));
    for (const k of ['maintenanceMode', 'minAppVersion', 'latestAppVersion', 'tippingEnabled', 'withdrawalsEnabled', 'referralsEnabled', 'coinPurchaseEnabled', 'gamificationEnabled']) {
      assert.ok(keys.has(k), k);
    }
  });
});
