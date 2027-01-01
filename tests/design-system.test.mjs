import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveTheme, THEME_MODES } from '../src/core/theme.js';

test('theme modes support light, dark, and system safely without DOM', () => {
  assert.deepEqual(THEME_MODES, ['light', 'dark', 'system']);
  assert.equal(resolveTheme('light'), 'light');
  assert.equal(resolveTheme('dark'), 'dark');
  assert.equal(resolveTheme('system'), 'light');
});
