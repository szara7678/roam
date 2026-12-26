import binary from './raster.wasm';
const unit = (a) => {
  const n = Math.hypot(...a);
  if (n < 1e-8) throw Error('카메라 방향을 확인하세요.');
  return a.map((x) => x / n);
};
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
export function cameraAt(t) {
  t = Math.max(0, Math.min(1, t));
  return { eye: [-6 + 4 * t, 2.35, 2.5 + 3.9 * t], target: [21, 8.1, 21], fov: 75 };
}
export function engine(bytes) {
  if (!bytes.byteLength || bytes.byteLength % 32 || bytes.byteLength > 48000000)
    throw Error('32바이트 표준 .splat 파일을 선택하세요. 최대 150만 개까지 열 수 있습니다.');
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
  const n = bytes.byteLength / 32;
  const alloc = (end) => {
    let d = end - wasm.memory.buffer.byteLength;
    if (d > 0) wasm.memory.grow(Math.ceil(d / 65536));
  };
  const start = wasm.__heap_base.value;
  alloc(start + 140 * n + 128);
  new Uint8Array(wasm.memory.buffer, start, n * 32).set(
    new Uint8Array(bytes.buffer ?? bytes, bytes.byteOffset || 0, bytes.byteLength),
  );
  const buffer = wasm.load(start, n);
  if (!buffer) throw Error('좌표 또는 크기가 유효하지 않습니다.');
  function render(w, h, { eye, target, fov }, antialias = true, points = false) {
    if (
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      w < 1 ||
      h < 1 ||
      w * h > 2073600 ||
      !(fov > 1 && fov < 159)
    )
      throw Error('카메라 범위를 확인하세요.');
    const dir = unit(target.map((v, j) => v - eye[j])),
      right = unit(cross(dir, [0, 1, 0])),
      down = unit(cross(dir, right));
    alloc(buffer + w * h * 20);
    new Float32Array(wasm.memory.buffer, wasm.camera(), 12).set([...eye, ...right, ...down, ...dir]);
    const dest = wasm.draw(w, h, (w * 0.5) / Math.tan((fov * Math.PI) / 360), +antialias, +points);
    return new Uint8ClampedArray(wasm.memory.buffer, dest, w * h * 4);
  }
  return { n, render };
}
