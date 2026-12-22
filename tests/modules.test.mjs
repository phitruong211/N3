import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isModuleEnabled, isPathEnabled, MODULES, navModules, shortcutPages } from '../src/modules/registry.ts';

test('paths are unique apart from declared aliases, which share their target path', () => {
  const routed = MODULES.filter(module => !module.alias).map(module => module.path);
  assert.equal(new Set(routed).size, routed.length);
  for (const alias of MODULES.filter(module => module.alias)) {
    assert.equal(alias.path, MODULES.find(module => module.id === alias.alias).path, alias.id);
  }
});

test('menu items have labels and shortcut keys are unique', () => {
  for (const module of navModules([])) assert.ok(module.nav.label, module.id);
  const keys = MODULES.flatMap(module => module.key ?? []);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(navModules([]).filter(module => module.nav.mobile).map(module => module.id), ['dashboard', 'library', 'lessons', 'flashcards', 'srs']);
});

test('a disabled module leaves menu and shortcuts, and takes its children with it', () => {
  const disabled = ['library', 'quiz'];
  assert.ok(!navModules(disabled).some(module => disabled.includes(module.id)));
  assert.equal(shortcutPages(disabled).q, undefined);
  assert.equal(shortcutPages(disabled).v, undefined);
  assert.equal(isModuleEnabled('kanji', disabled), false);
  assert.equal(isModuleEnabled('lessons', disabled), true);
});

test('the dashboard cannot be disabled', () => {
  assert.equal(isModuleEnabled('dashboard', ['dashboard']), true);
  assert.ok(navModules(['dashboard']).some(module => module.id === 'dashboard'));
});

test('library tabs and path links follow the disabled list', () => {
  const tabbed = MODULES.filter(module => module.parent === 'library');
  assert.ok(tabbed.length && tabbed.every(module => module.tab));
  assert.equal(isPathEnabled('/library/kanji', ['kanji']), false);
  assert.equal(isPathEnabled('/library/kana', ['library']), false);
  assert.equal(isPathEnabled('/review', ['anki']), true);
  assert.equal(isPathEnabled('/nowhere', ['library']), true);
});
