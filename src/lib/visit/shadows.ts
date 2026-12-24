// Shadows of people in the sun. The shadow map of the building is drawn only now and then; a copy of it is kept,
// and on every picture the people are drawn into it where they stand. What they left behind is brought back from the copy.
import * as THREE from "three";

type Rect = [number, number, number, number];
const P = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4();
export class PeopleShadows {
  private keep: THREE.WebGLRenderTarget | null = null; private from: THREE.WebGLRenderTarget | null = null; private rects: Rect[] = []; private broken = false;
  private readonly stage = new THREE.Scene(); private readonly eye = new THREE.OrthographicCamera(); private readonly away = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02); private readonly tiny = new THREE.WebGLRenderTarget(1, 1);
  private readonly ink = new THREE.MeshBasicMaterial({ side: THREE.BackSide, colorWrite: false });
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly sun: THREE.DirectionalLight) {
    this.stage.matrixWorldAutoUpdate = false; this.stage.overrideMaterial = this.ink; this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false; this.away.position.set(0, 9000, 0); this.away.updateMatrixWorld();
  }
  private frame(t: THREE.WebGLRenderTarget) { return (this.renderer.properties.get(t) as { __webglFramebuffer?: WebGLFramebuffer }).__webglFramebuffer; }
  private copy(a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, l: Rect[]) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, st = this.renderer.state, x = this.frame(a), y = this.frame(b); if (!x || !y) return false;
    st.buffers.depth.setMask(true); gl.disable(gl.SCISSOR_TEST); st.bindFramebuffer(gl.READ_FRAMEBUFFER, x); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, y); for (const [u, v, w, h] of l) gl.blitFramebuffer(u, v, u + w, v + h, u, v, u + w, v + h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); st.bindFramebuffer(gl.READ_FRAMEBUFFER, null); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); return true;
  }
  /** Right before the picture. `people` = their bodies; `up` = the sun shines. */
  draw(people: THREE.Object3D[], up: boolean) {
    const r = this.renderer, shadow = this.sun.shadow; if (this.broken || !r.shadowMap.enabled) return; const target = r.getRenderTarget(), auto = r.autoClear;
    if (!up || (!people.length && !this.rects.length)) { if (r.shadowMap.needsUpdate) { this.from = null; this.rects = []; } if (!this.rects.length) return; }
    if (r.shadowMap.needsUpdate || !this.from) { // the building first, without the people
      r.shadowMap.needsUpdate = true; r.setRenderTarget(this.tiny); r.render(this.scene, this.away); r.setRenderTarget(target); const m = shadow.map as THREE.WebGLRenderTarget | null; this.rects = []; if (!m?.depthTexture) return;
      if (!this.keep || this.keep.width !== m.width || this.keep.height !== m.height) { this.lose(); const d = new THREE.DepthTexture(m.width, m.height, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.minFilter = d.magFilter = THREE.NearestFilter; this.keep = new THREE.WebGLRenderTarget(m.width, m.height, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
      r.initRenderTarget(this.keep); if (!this.copy(m, this.keep, [[0, 0, m.width, m.height]])) { this.broken = true; r.shadowMap.needsUpdate = true; return; } this.from = m;
    }
    const m = this.from; if (this.rects.length) { this.copy(this.keep!, m, this.rects); this.rects = []; } if (!up || !people.length) { r.setRenderTarget(target); return; }
    const cam = shadow.camera, half = cam.right; this.eye.projectionMatrix.copy(cam.projectionMatrix); this.eye.projectionMatrixInverse.copy(cam.projectionMatrixInverse); this.eye.matrixWorld.copy(cam.matrixWorld); this.eye.matrixWorldInverse.copy(cam.matrixWorldInverse); M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const k = Math.ceil((1.35 / (2 * half)) * m.width) + 2, drawn: THREE.Object3D[] = [];
    for (const o of people) {
      o.getWorldPosition(P); P.y += 0.9; S.copy(P).applyMatrix4(M); if (Math.abs(S.x) > 1 || Math.abs(S.y) > 1) continue; const u = (S.x * 0.5 + 0.5) * m.width, v = (S.y * 0.5 + 0.5) * m.height, a = Math.max(0, Math.floor(u - k)), b = Math.max(0, Math.floor(v - k)); this.rects.push([a, b, Math.min(m.width, Math.ceil(u + k)) - a, Math.min(m.height, Math.ceil(v + k)) - b]); drawn.push(o);
    }
    if (drawn.length) { this.stage.children = drawn; r.autoClear = false; r.setRenderTarget(m); r.render(this.stage, this.eye); r.autoClear = auto; this.stage.children = []; }
    r.setRenderTarget(target);
  }
  /** The graphics card was reset: nothing of what was kept is left. */
  forget() { this.from = null; this.rects = []; this.broken = false; this.lose(); }
  private lose() { this.keep?.depthTexture?.dispose(); this.keep?.dispose(); this.keep = null; }
  dispose() { this.lose(); this.tiny.dispose(); this.ink.dispose(); }
}
