import * as T from 'three';
import { batch } from './batch.js';
import { actor } from './models.js';
import assert from 'node:assert/strict';
let maxerr = 0,
  total = 0,
  count = 0;
for (let i = 0; i < 12; i++) {
  const group = actor(i >= 10 ? 'bike' : 'walk', i % 10),
    mesh = group.children[0],
    s = new T.Scene();
  const a = mesh.geometry.attributes;
  const vec = new T.Vector3();
  let blended = 0;
  for (let i = 0; i < a.skinWeight.count; i++) {
    assert(Math.abs(1 - a.skinWeight.getX(i) - a.skinWeight.getY(i)) < 1e-6);
    if (a.skinWeight.getY(i) > 0) ++blended;
  }
  assert(blended > 160);
  count += blended;
  group.rotation.y = 0.2 * i;
  group.position.set(2, 4, 6);
  s.add(group);
  for (let k = 0; k < 14; k++) {
    group.userData.animate(k / 24, 1.47, 0);
    s.updateMatrixWorld(true);
    let result;
    batch(s, (xyz) => (result = xyz));
    assert(result);
    for (let j = 0; j < a.position.count; j += 3) {
      mesh.getVertexPosition(j, vec);
      vec.applyMatrix4(mesh.matrixWorld);
      const err = Math.hypot(vec.x - result[3 * j], vec.y - result[3 * j + 1], vec.z - result[3 * j + 2]);
      maxerr = Math.max(err, maxerr);
      ++total;
    }
  }
  group.userData.dispose();
}
assert(maxerr < 1e-5);
console.log(
  '12 rigs and 14 frames, ' +
    count +
    ' blended vertices, ' +
    total +
    ' transformed position samples, CPU vs three.getVertexPosition() max error in metres: ' +
    maxerr,
);
