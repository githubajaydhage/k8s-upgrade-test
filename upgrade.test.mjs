import assert from 'node:assert/strict';
import test from 'node:test';
import { documents, drains, nameOf, verdict, warnings } from './upgrade.mjs';

test('splits files into objects and skips empty parts', () => {
  assert.equal(documents('a: 1\n---\n# only a comment\n---\nb: 2\n--- # with a note\nc: 3\n').length, 3);
});
test('names an object the way people do', () => {
  assert.equal(nameOf({ kind: 'Service', metadata: { name: 'shop', namespace: 'web' } }), 'Service web/shop');
});
test('explains what the API server refuses', () => {
  const gone = verdict('PodDisruptionBudget shop', { ok: false, text: 'error: resource mapping not found for name: "shop" namespace: "" from "STDIN": no matches for kind "PodDisruptionBudget" in version "policy/v1beta1"\nensure CRDs are installed first' });
  assert.equal(gone.level, 'stop'); assert.match(gone.what, /policy\/v1beta1 is gone/);
  assert.match(verdict('Pod x', { ok: false, text: 'Error from server (BadRequest): Pod in version "v1" cannot be handled as a Pod: strict decoding error: unknown field "spec.old"' }).what, /spec\.old is gone/);
  assert.equal(verdict('Pod x', { ok: true, text: '' }), null);
});
test('keeps warnings about later versions, and only those', () => {
  const w = warnings('Endpoints shop', 'Warning: v1 Endpoints is deprecated in v1.33+; use discovery.k8s.io/v1 EndpointSlice\nWarning: would violate PodSecurity "restricted"\n');
  assert.equal(w.length, 1); assert.match(w[0].what, /v1 Endpoints is on its way out/); assert.match(w[0].why, /EndpointSlice/);
});
test('finds budgets that stop every upgrade', () => {
  const b = (disruptionsAllowed, expectedPods) => ({ metadata: { name: 'db', namespace: 'shop' }, status: { disruptionsAllowed, expectedPods, currentHealthy: 1, desiredHealthy: 1 } });
  assert.equal(drains([b(0, 1), b(1, 2), b(0, 0)]).length, 1);
  assert.match(drains([b(0, 1)])[0].what, /PodDisruptionBudget shop\/db/);
});
