import wasm from './software/render.wasm';
import { batch } from './batch.js';
import * as T from 'three';
import { rng } from './layout.js';
export class SoftwareRenderer {
  constructor(canvas) {
    this.domElement = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.shadowMap = {};
    const mod = (this.mod = new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports);
    mod.memory.grow(1550);
    this.buffer = mod.memory.buffer;
    this.f = new Float32Array(this.buffer);
    this.u = new Uint32Array(this.buffer);
    this.pr = 1;
    this.start = mod.__heap_base.value >> 2;
    const r = rng(2),
      sky = document.createElement('canvas');
    sky.width = 1024;
    sky.height = 256;
    const c = sky.getContext('2d');
    c.fillStyle = 'black';
    c.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 32; i++) {
      const x = r() * 1024,
        y = r() * 185 + 31;
      for (let j = 0; j < 27; j++) {
        let d = 10 + 18 * r(),
          a = x + r() * 125,
          b = y + r() * 15 + d * 0.14;
        const g = c.createRadialGradient(a, b, 0, a, b, d);
        g.addColorStop(0, '#ffffff99');
        g.addColorStop(0.58, '#ffffff66');
        g.addColorStop(1, '#ffffff00');
        c.fillStyle = g;
        c.fillRect(a - d, b - d, d * 2, d * 2);
      }
    }
    this.sky = this.start * 4;
    this.u.set(new Uint32Array(c.getImageData(0, 0, 1024, 256).data.buffer), this.start);
    this.start += 2048 * 1024;
    this.pos = this.start;
    this.cache = new WeakMap();
  }
  getPixelRatio() {
    return this.pr;
  }
  setPixelRatio(v) {
    this.pr = v;
  }
  setSize(w, h) {
    this.size = [w, h];
    this.pr = Math.min(this.pr, Math.sqrt(940000 / (w * h)));
    this.domElement.width = Math.round(w * this.pr);
    this.domElement.height = Math.round(h * this.pr);
  }
  setViewport(x, y, w, h) {
    this.viewport = w * this.pr < this.domElement.width - 1 || h * this.pr < this.domElement.height - 1;
  }
  measure(scene, cam) {
    const prev = this.viewport;
    try {
      this.viewport = true;
      this.render(scene, cam);
      const d = new Float32Array(this.buffer, this.mod.depth(), 320 * 180);
      const depth = Uint16Array.from(d, (q) => (q >= 1 / 65 ? Math.min(65000, Math.round(1000 / q)) : 0));
      const semantic = new Uint8Array(this.buffer, this.mod.labels(), 320 * 180).slice();
      const matrix = cam.matrixWorld
        .clone()
        .scale(new T.Vector3(1, -1, -1))
        .transpose();
      return { depth, semantic, canvas: this.photo, pose: matrix.toArray(), weather: scene.weatherName };
    } finally {
      this.viewport = prev;
    }
  }
  render(scene, cam) {
    const m = this.mod,
      buffer = this.buffer,
      f = this.f,
      u = this.u,
      canvas = this.domElement;
    cam.updateMatrixWorld();
    const key = [...cam.matrixWorld.elements].map((v) => Math.round(v * 400)).join(',');
    let reuse = false;
    if (!this.viewport) {
      if (this.last && key !== this.last) this.motion = 3;
      else this.motion = Math.max(0, (this.motion || 0) - 1);
      this.last = key;
      const [width, height] = this.size;
      const scale = Math.min(
        1.55,
        Math.sqrt(Math.min(1360000, this.maxPixels || (this.motion ? 280000 : 940000)) / (width * height)),
      );
      if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
        this.pr = scale;
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
      }
      const signature =
        key + '#' + canvas.width + ',' + canvas.height + ',' + cam.projectionMatrix.elements[5];
      reuse = !this.motion && this.saved === signature && scene === this.scene;
      if (!this.motion) this.saved = signature;
      else this.saved = '';
    } else this.saved = '';
    const w = this.viewport ? 320 : canvas.width,
      h = this.viewport ? 180 : canvas.height,
      py = cam.rotation.x,
      az = cam.rotation.y;
    if (this.scene !== scene || this.weather !== scene.weather) {
      this.weather = scene.weather;
      reuse = false;
      this.scene = scene;
      this.photoSky = scene.skyPhoto?.image;
      if (this.photoSky)
        u.set(
          new Uint32Array(this.photoSky.getContext('2d').getImageData(0, 0, 2048, 1024).data.buffer),
          this.sky >> 2,
        );
      if (this.texScene !== scene) {
        this.texScene = scene;
        this.cache = new WeakMap();
        this.pos = this.start;
        const field = scene.streetLight;
        if (field) {
          const { texture, origin, size } = field;
          const { data, width, height } = texture.image;
          u.set(new Uint32Array(data.buffer), this.pos);
          m.field(this.pos * 4, width, height, origin.x, origin.y, size);
          this.pos += width * height;
        } else m.field(0, 0, 0, 0, 0, 1);
      }
    }
    scene.updateMatrixWorld();
    cam.updateMatrixWorld();
    const matrix = cam.matrixWorldInverse.elements;
    f.set(matrix, m.view() >> 2);
    const eye = cam.position;
    m.plaza(scene.plinthY ?? -10000);
    if (!reuse)
      m.begin(
        w,
        h,
        h * 0.5 * cam.projectionMatrix.elements[5],
        eye.x,
        eye.y,
        eye.z,
        py,
        scene.fog?.density > 0.005,
        Math.floor(-az * (this.photoSky ? 325.949 : 390)),
        this.sky,
        !!this.photoSky,
        scene.weather || 0,
      );
    const geom = [];
    batch(
      scene,
      (pos, color, uv, idx, mat, texture, flags) => {
        if (flags.static && reuse) return;
        let tex = texture?.image,
          ptr = 0;
        if (tex?.getContext) {
          ptr = this.cache.get(tex);
          if (!ptr) {
            const arr = new Uint32Array(
              tex.getContext('2d').getImageData(0, 0, tex.width, tex.height).data.buffer,
            );
            ptr = this.pos * 4;
            const need = this.pos + Math.ceil((arr.length * 4) / 3) + 4;
            if (need > this.u.length) {
              m.memory.grow(Math.ceil((need - this.u.length) / 16384) + 128);
              this.buffer = m.memory.buffer;
              this.f = new Float32Array(this.buffer);
              this.u = new Uint32Array(this.buffer);
              this.saved = '';
            }
            this.u.set(arr, this.pos);
            this.pos += m.pyramid(ptr, tex.width, tex.height);
            this.cache.set(tex, ptr);
          }
        }
        geom.push({
          pos,
          color,
          uv,
          idx,
          model: mat.elements.slice(),
          ptr,
          tw: tex?.width || 0,
          th: tex?.height || 0,
          fixed: flags.static,
          mask:
            (flags.semantic << 8) +
            (flags.unlit ? 1 : 0) +
            (flags.ridge ? 2 : 0) +
            (flags.frontOnly ? 4 : 0) +
            (flags.cutout ? 8 : 0),
          shadow: flags.shadow,
        });
      },
      cam,
    );
    if (buffer !== this.buffer) return this.render(scene, cam);
    // Grow without invalidating ImageData views from an earlier frame.
    let estimate = this.pos;
    const unique = new Set();
    for (const q of geom)
      for (const a of [q.pos, q.color, q.uv, q.idx])
        if (a && !unique.has(a)) {
          unique.add(a);
          estimate += a.length;
        }
    if (estimate > f.length) {
      this.mod.memory.grow(Math.ceil((estimate - f.length) / 16384) + 32);
      this.buffer = m.memory.buffer;
      this.f = new Float32Array(this.buffer);
      this.u = new Uint32Array(this.buffer);
      this.saved = '';
      return this.render(scene, cam);
    }
    let offset = this.pos;
    const buf = new Map();
    function put(a, idx) {
      if (!a) return 0;
      if (buf.has(a)) return buf.get(a);
      const p = offset * 4;
      (idx ? u : f).set(a, offset);
      offset += a.length;
      buf.set(a, p);
      return p;
    }
    const order = [16, 14, 12, 10, 8, 9, 7, 11, 13, 6, 5, 4, 3, 2, 1, 0, 0, 0, 3, 3];
    geom.sort((a, b) => order[a.mask >> 8] - order[b.mask >> 8]);
    const jobs = geom.map((o) => ({
      model: o.model,
      fixed: o.fixed,
      shadow: o.shadow,
      args: [
        put(o.pos),
        put(o.color),
        put(o.uv),
        put(o.idx, true),
        o.pos.length / 3,
        o.idx.length,
        o.ptr,
        o.tw,
        o.th,
        o.mask,
      ],
    }));
    const run = (pass, group) => {
      for (const j of jobs)
        if ((group === null || group === !!j.fixed) && (pass || j.shadow)) {
          f.set(j.model, m.object() >> 2);
          m.draw(...j.args, pass);
        }
    };
    if (this.motion || this.viewport) {
      run(0, null);
      run(1, null);
    } else {
      if (reuse) m.reuse();
      else {
        run(0, true);
        run(1, true);
        m.snapshot();
      }
      run(0, false);
      m.cast();
      run(1, false);
    }
    for (const g of scene.contacts || []) {
      if (!g.visible || !g.userData.contactPatches) continue;
      const { x, y, z } = g.position;
      const a = g.rotation.y,
        co = Math.cos(a),
        si = Math.sin(a);
      for (const [dx, dz, width, length] of g.userData.contactPatches)
        m.contact(x + dx * co + dz * si, y, z + dz * co - dx * si, width, length, co, si);
    }
    m.finish(+(!this.motion || this.viewport), +(!this.viewport && this.optics !== false));
    const data = new ImageData(new Uint8ClampedArray(buffer, m.frame(), w * h * 4), w, h);
    if (this.viewport) {
      if (!this.photo) {
        this.photo = document.createElement('canvas');
        this.photo.width = 320;
        this.photo.height = 180;
      }
      this.photo.getContext('2d').putImageData(data, 0, 0);
      return;
    } else this.ctx.putImageData(data, 0, 0);
    const c = this.ctx,
      t = new T.Vector3(),
      mv = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    scene.traverseVisible((g) => {
      if (!g.isLineSegments) return;
      const p = g.geometry.attributes.position,
        q = new T.Matrix4().multiplyMatrices(mv, g.matrixWorld);
      c.beginPath();
      c.strokeStyle = g.isGridHelper ? '#168d954a' : '#15f5d4a0';
      c.lineWidth = 1.2;
      for (let i = 0; i < p.count; i += 2) {
        t.fromBufferAttribute(p, i).applyMatrix4(q);
        if (Math.abs(t.z) > 1) continue;
        c.moveTo(((t.x + 1) * w) / 2, ((1 - t.y) * h) / 2);
        t.fromBufferAttribute(p, i + 1).applyMatrix4(q);
        if (Math.abs(t.z) > 1) continue;
        c.lineTo(((t.x + 1) * w) / 2, ((1 - t.y) * h) / 2);
      }
      c.stroke();
    });
  }
}
