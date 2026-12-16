/**
 * Video editor content (no network): the editor settings form is read from the server defensively,
 * validated the way the app reads it, and the starter set passes validation.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { readEditorConfig, validateEditorConfig, editorConfigBody, readRecipe, recipeCss, readLensRect, fontCategoryOf, EMPTY_CONFIG } =
  await import('../editorContent.ts');
const starter = JSON.parse(readFileSync(new URL('../editorStarter.json', import.meta.url), 'utf8'));

describe('editor config', () => {
  test('the starter set is valid and keeps every value', () => {
    const cfg = readEditorConfig(starter.editorConfig);
    assert.deepEqual(validateEditorConfig(cfg), []);
    assert.equal(cfg.text.fonts.length, 25);
    assert.equal(cfg.text.looks.length, 12);
    assert.deepEqual(cfg.text.defaultFont, { family: 'Rubik', weight: 700 });
    assert.equal(cfg.link.labels[0], 'Visit link');
  });

  test('flags problems the app would silently drop', () => {
    const cfg = readEditorConfig({
      text: {
        fonts: [{ family: 'Anton', weights: [400] }, { family: 'anton', weights: [400] }],
        defaultFont: { family: 'Lobster', weight: 400 },
        colors: ['#FFFFFF', '#ffffff'],
        looks: [{ id: 'bad id!', label: 'X', style: { outlineWidth: 0.5 } }],
      },
    });
    const errors = validateEditorConfig(cfg).join('\n');
    assert.match(errors, /Font "Anton" is listed twice/i);
    assert.match(errors, /default font "Lobster"/);
    assert.match(errors, /#FFFFFF is listed twice/);
    assert.match(errors, /id must be/);
    assert.match(errors, /outline must be/);
  });

  test('empty server answer means every tool on and no voice-effect limit', () => {
    const cfg = readEditorConfig(null);
    assert.deepEqual(cfg, EMPTY_CONFIG);
    assert.equal('voiceEffects' in editorConfigBody(cfg), false);
    assert.deepEqual(editorConfigBody({ ...cfg, voiceEffects: ['robot'] }).voiceEffects, ['none', 'robot']);
  });

  test('maps Google font categories to the app ones', () => {
    assert.equal(fontCategoryOf('sans-serif'), 'sans');
    assert.equal(fontCategoryOf('monospace'), 'mono');
    assert.equal(fontCategoryOf('handwriting'), 'handwriting');
    assert.equal(fontCategoryOf('display'), 'display');
    assert.equal(fontCategoryOf('serif'), 'serif');
  });
});

describe('filters and lenses', () => {
  test('starter filter recipes are all usable', () => {
    for (const f of starter.filters) assert.ok(readRecipe(f.recipe), f.name);
  });

  test('recipe reading matches the app (clamped, neutral dropped)', () => {
    assert.deepEqual(readRecipe({ saturate: 1, contrast: 5, tint: { color: '#ff8c28', alpha: 0.1 } }), {
      contrast: 2,
      tint: { color: '#FF8C28', alpha: 0.1 },
    });
    assert.equal(readRecipe({ saturate: 1, brightness: 1 }), null);
    assert.equal(recipeCss({ grayscale: 1, contrast: 1.15 }), 'grayscale(1) contrast(1.15)');
  });

  test('lens placement must fit in the frame', () => {
    assert.deepEqual(readLensRect({ x: 0.1, y: 0.1, width: 0.5, height: 0.2 }), { x: 0.1, y: 0.1, width: 0.5, height: 0.2 });
    assert.equal(readLensRect({ x: 0.6, y: 0, width: 0.5, height: 0.2 }), null);
    assert.equal(readLensRect({ x: 0, y: 0, width: 1, height: 1 }), null);
  });
});
