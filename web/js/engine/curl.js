// Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
// WebGL renderer for the curl: a sheet of paper rolled around a cylinder. Works
// on bitmaps made by snapshot.js; everything the sheet does not cover stays
// transparent, so the live page underneath shows through.
import { rollOf } from './motion.js'

const VERT = `attribute vec2 a; varying vec2 vPos; uniform vec2 uRes;
void main(){ vPos=vec2(a.x,1.-a.y)*uRes; gl_Position=vec4(a*2.-1.,0.,1.); }`

const HEAD = `precision highp float;
varying vec2 vPos;
uniform vec2 uRes;        // page size, CSS px
uniform float uPx;        // one device pixel in CSS px
uniform sampler2D uTex;   // the sheet (and, in a spread, the page left of it)
uniform sampler2D uBackTex;
uniform float uHinge;     // x of the spine: 0, or half the width in a spread
uniform float uMirror;    // 1 for right-to-left books
vec4 at(sampler2D t, vec2 q){ vec2 uv=q/uRes; if(uMirror>.5) uv.x=1.-uv.x; return texture2D(t,uv); }
`

const CURL = HEAD + `
uniform vec2 uDir;        // direction in which the paper is rolled up
uniform float uC;         // where the roll touches the page, along uDir
uniform float uR;         // radius of the roll
uniform vec3 uBack;       // colour of the reverse side
uniform float uShow;      // how much print shows through the paper
uniform float uShadow;
uniform float uGlow;
const float PI=3.14159265;
float sd(vec2 q){ vec2 a=vec2(uHinge,0.); vec2 d=max(a-q,q-uRes); return length(max(d,0.))+min(max(d.x,d.y),0.); }
float cov(float s){ return clamp(.5-s/uPx,0.,1.); }
void main(){
  vec2 p=vPos; if(uMirror>.5) p.x=uRes.x-p.x;
  float d=dot(p,uDir)-uC, r=max(uR,.001);

  // where the paper would be at the outermost edge of the roll
  float gap=max(d-r,0.);
  float along=max(sd(p+(r*PI*.5-d)*uDir),0.);
  float lift=smoothstep(0.,16.,r);
  float under=(.25*exp(-gap/(r*.32+3.))+.11*exp(-gap/(r*1.5+8.)))*exp(-along/(r*.5+3.))*lift*step(0.,d);
  vec3 col=vec3(0.); float a=under*uShadow;

  // left page of a spread never moves
  if(uHinge>0.&&p.x<uHinge){ col=at(uTex,p).rgb; a=1.; }

  // front of the sheet: flat part, then the rising side of the roll
  float s=clamp(d/r,0.,1.), th=asin(s);
  float front=0.; vec3 fc=vec3(0.);
  if(d<=0.){ front=cov(sd(p)); if(front>0.) fc=at(uTex,p).rgb; }
  else if(d<r){ vec2 q=p+(r*th-d)*uDir; front=cov(sd(q)); if(front>0.) fc=at(uTex,clamp(q,vec2(0.),uRes)).rgb*(1.-.33*s*s*s); }
  // shade cast on the sheet by the part folded over it
  vec2 qb=p+(r*(PI-th)-d)*uDir;
  if(d<=0.) qb=p+(PI*r-2.*d)*uDir;
  float sb=sd(qb), back=(d<r)?cov(sb):0.;
  float drop=(.19*exp(-max(sb,0.)/(r*.28+2.5))+.09*exp(-max(sb,0.)/(r*1.1+7.)))*lift*uShadow;
  if(d<r){
    if(p.x<uHinge&&uHinge>0.) col*=1.-drop;
    fc*=1.-drop;
    col=mix(col,fc,front); a=a*(1.-front)+front;
  }
  // reverse of the sheet, over everything else
  if(back>0.){
    vec3 bc;
    if(uHinge>0.){ vec2 m=vec2(uRes.x-qb.x,qb.y); bc=at(uBackTex,clamp(m,vec2(0.),uRes)).rgb; }
    else { vec3 ink=at(uTex,clamp(qb,vec2(0.),uRes)).rgb; bc=mix(uBack,ink,uShow); }
    float shade=d<=0. ? 1.-.09*exp(d/(r*.55+.5)) : .91-.40*pow(s,3.2);
    float glow=d<=0.?0.:exp(-pow((s-.42)/.24,2.));
    bc=bc*shade+uGlow*glow;
    col=mix(col,bc,back); a=a*(1.-back)+back;
  }
  gl_FragColor=vec4(col,a);
}`

const FLAT = HEAD + `void main(){ gl_FragColor=texture2D(uTex,vPos/uRes); }`

export class SheetRenderer {
    constructor() {
        const c = this.canvas = document.createElement('canvas')
        c.className = 'sheet-canvas'
        c.setAttribute('aria-hidden', 'true')
        const opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false,
            stencil: false, powerPreference: 'high-performance' }
        this.gl = c.getContext('webgl2', opts) ?? c.getContext('webgl', opts)
        this.ok = !!this.gl
        c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; this.onlost?.() })
        c.addEventListener('webglcontextrestored', () => { this.#setup(); this.ok = true; this.onrestored?.() })
        if (this.ok) this.#setup()
    }

    #setup() {
        const { gl } = this
        const compile = frag => {
            const prog = gl.createProgram()
            for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
                const s = gl.createShader(type)
                gl.shaderSource(s, src)
                gl.compileShader(s)
                if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
                    throw new Error(gl.getShaderInfoLog(s))
                gl.attachShader(prog, s)
            }
            gl.bindAttribLocation(prog, 0, 'a')
            gl.linkProgram(prog)
            const cache = {}
            return { prog, u: n => cache[n] ??= gl.getUniformLocation(prog, n) }
        }
        this.curl = compile(CURL)
        this.flat = compile(FLAT)
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
        gl.enableVertexAttribArray(0)
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    }

    resize(W, H, dpr) {
        const { canvas } = this
        const w = Math.round(W * dpr), h = Math.round(H * dpr)
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w
            canvas.height = h
        }
        canvas.style.width = W + 'px'
        canvas.style.height = H + 'px'
        Object.assign(this, { W, H, dpr })
    }

    /** Uploads a page bitmap; pass an old texture to reuse its storage. */
    texture(source, reuse) {
        const { gl } = this
        const t = reuse ?? { id: gl.createTexture() }
        gl.bindTexture(gl.TEXTURE_2D, t.id)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
        if (t.w === source.width && t.h === source.height)
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source)
        else {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            t.w = source.width
            t.h = source.height
        }
        return t
    }
    release(t) { if (t?.id) this.gl.deleteTexture(t.id) }

    clear() {
        const { gl, canvas } = this
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
    }

    #common({ prog, u }, tex, back, hinge, mirror) {
        const { gl } = this
        gl.useProgram(prog)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, tex.id)
        gl.uniform1i(u('uTex'), 0)
        if (back) {
            gl.activeTexture(gl.TEXTURE1)
            gl.bindTexture(gl.TEXTURE_2D, back.id)
            gl.activeTexture(gl.TEXTURE0)
        }
        gl.uniform2f(u('uRes'), this.W, this.H)
        gl.uniform1f(u('uPx'), 1 / this.dpr)
        gl.uniform1f(u('uHinge'), hinge)
        gl.uniform1f(u('uMirror'), mirror ? 1 : 0)
        return u
    }

    drawCurl(tex, g, look, { back = null, hinge = 0, mirror = false } = {}) {
        const { gl } = this
        const u = this.#common(this.curl, tex, back, hinge, mirror)
        gl.uniform1i(u('uBackTex'), back ? 1 : 0)
        gl.uniform2f(u('uDir'), g.dx, g.dy)
        gl.uniform1f(u('uC'), g.c)
        gl.uniform1f(u('uR'), g.r)
        gl.uniform3fv(u('uBack'), look.back)
        gl.uniform1f(u('uShow'), look.show)
        gl.uniform1f(u('uShadow'), look.shadow)
        gl.uniform1f(u('uGlow'), look.glow)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    /** The page as it lies there, to fade it. */
    drawFlat(tex) {
        this.#common(this.flat, tex, null, 0, false)
        this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4)
    }
}

/**
 * Shape of the curl for a grab point that started at (W, y0) on the sheet's
 * free edge and is now at (px, py). Returns the roll's direction, position and
 * radius, all in page pixels.
 */
export const curlShape = (px, py, y0, W, H, hinge = 0) => {
    const { PI } = Math
    const w = W - hinge
    const vx = Math.max(W - px, .0001), vy = y0 - py
    const L = Math.hypot(vx, vy)
    // the roll grows as the sheet leaves the page and, in a spread, flattens
    // again as it lands on the other side
    const landing = hinge ? Math.max(0, px - (2 * hinge - W)) : Infinity
    const r = Math.min(rollOf(w), L / PI * .98, landing / PI * .98)
    // a corner lifts first: lean the roll towards the nearer corner
    const lean = (y0 / H * 2 - 1) * .46 * Math.exp(-L / (w * .6)) * Math.min(1, L / 30)
    let phi = Math.atan2(vy, vx) * .82 + lean
    // the sheet is bound along the spine, so neither spine corner may lift
    const A = (W + px) / 2 - hinge, K = PI * r / 2
    let max = 0
    if (A > K) {
        const B = Math.max(0, phi > 0 ? H - (y0 + py) / 2 : (y0 + py) / 2)
        max = Math.min(1.15, Math.acos(Math.min(1, K / Math.hypot(A, B))) - Math.atan2(B, A))
    }
    phi = max > .0005 ? Math.sign(phi) * max * Math.tanh(Math.abs(phi) / max) : 0
    const dx = Math.cos(phi), dy = Math.sin(phi)
    const c = ((W + px) * dx + (y0 + py) * dy - PI * r) / 2
    return { dx, dy, c, r }
}
