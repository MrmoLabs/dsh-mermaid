import assert from 'node:assert/strict';
import test from 'node:test';
import { createDiagramDrafts } from '../src/diagram-drafts.js';

test('a full draft cache keeps existing drafts and can reuse a slot after reset', () => {
  const drafts = createDiagramDrafts();
  for (let index = 0; index < 40; index += 1) {
    assert.equal(drafts.set(String(index), 'original', 'draft'), undefined);
  }
  assert.equal(drafts.set('40', 'original', 'new draft'), 'full');
  assert.deepEqual(drafts.get('0'), { source: 'original', draft: 'draft' });
  assert.equal(drafts.set('0', 'original', 'updated draft'), undefined);
  assert.equal(drafts.get('0').draft, 'updated draft');
  drafts.remove('0', 'original');
  assert.equal(drafts.set('40', 'original', 'new draft'), undefined);
  assert.equal(drafts.get('40').draft, 'new draft');
});

test('an oversized edit or a new source preserves the last retained draft', () => {
  const drafts = createDiagramDrafts();
  drafts.set('fence', 'original', 'retained');
  assert.equal(drafts.set('fence', 'original', 'a'.repeat(120_000)), 'tooLarge');
  assert.equal(drafts.set('fence', 'new source', 'new edit'), 'olderSource');
  drafts.remove('fence', 'new source');
  assert.deepEqual(drafts.get('fence'), { source: 'original', draft: 'retained' });
  drafts.remove('fence', 'original');
  assert.equal(drafts.get('fence'), undefined);
});
