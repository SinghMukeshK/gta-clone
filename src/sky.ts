import * as THREE from 'three'
import { clamp } from './physics.ts'

/** hour, light colour and strength, sky above and at the edge, light from the sky and its strength */
const DAY: [number, number, number, number, number, number, number][] = [
    [0, 0x9db4e0, 1.1, 0x070b1a, 0x1f2740, 0x6076a8, 1.7], [5, 0x9db4e0, 1, 0x0d1429, 0x2f3450, 0x6076a8, 1.6], [6.3, 0xffb27a, 1.1, 0x5877a0, 0xe9a981, 0xa9b0c4, 1.1], [8, 0xffe0b0, 2.7, 0x6fa0cc, 0xe6d6b8, 0xdde6ee, 1.6],
    [12, 0xfff3dc, 3.4, 0x5b9bd0, 0xd8dccf, 0xe6ecf2, 1.8], [16, 0xffdfae, 3.3, 0x7aa6c4, 0xdcc9a3, 0xe6ecf2, 1.7], [17.8, 0xffa860, 2.6, 0x6d86ab, 0xeda66d, 0xcdb7b4, 1.35], [18.6, 0xff7a4a, 0.9, 0x3a4470, 0xd9785a, 0x9f90ae, 1.4], [19.5, 0x9db4e0, 0.9, 0x10173a, 0x3b3558, 0x6878a6, 1.6], [24, 0x9db4e0, 1.1, 0x070b1a, 0x1f2740, 0x6076a8, 1.7],
]
export const clock = (h: number) => `${(Math.floor(h) + 11) % 12 + 1}:${String(Math.floor(h % 1 * 6) * 10).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
/** 0 by day, 1 at night: lamps, windows and headlights. */
export const darkness = (h: number) => h < 12 ? clamp((6.8 - h) / 1, 0, 1) : clamp((h - 17.9) / 1, 0, 1)

export class Sky {
    sun = new THREE.DirectionalLight(); private hemi = new THREE.HemisphereLight(0xffffff, 0xa07c55, 1); private dome: THREE.Mesh; fog: THREE.Fog; private u
    private from = new THREE.Vector3()
    constructor(scene: THREE.Scene, near: number, far: number, size: number) {
        this.fog = scene.fog = new THREE.Fog(0, near, far); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03
        Object.assign(this.sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 190 }); scene.add(this.sun, this.sun.target, this.hemi)
        this.u = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, to: { value: new THREE.Vector3() }, night: { value: 0 } }
        this.dome = new THREE.Mesh(new THREE.SphereGeometry(size, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
            vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `varying vec3 d; uniform vec3 top, low, glow, to; uniform float night;
                float rnd(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
                void main(){ vec3 n = normalize(d); float h = max(n.y, 0.0), s = max(dot(n, to), 0.0); vec3 c = mix(low, top, pow(h, 0.55));
                    c += glow * (pow(s, 6.0) * 0.25 + pow(s, 60.0) * 0.35) * (1.0 - night); c = mix(c, vec3(1.0, 0.95, 0.85) * 1.5, smoothstep(0.9988, 0.9992, s));
                    vec3 g = floor(n * 190.0); float star = step(0.9972, rnd(g)) * smoothstep(0.02, 0.3, h) * (0.4 + 0.6 * rnd(g + 3.0)); c += star * night * 0.8;
                    gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
                }` })); this.dome.renderOrder = -1; this.dome.frustumCulled = false; scene.add(this.dome)
    }
    set(hour: number, aim: THREE.Vector3, eye: THREE.Vector3) {
        const i = DAY.findIndex((d) => d[0] > hour), a = DAY[i - 1], b = DAY[i], t = (hour - a[0]) / (b[0] - a[0]), mix = (k: 1 | 3 | 4 | 5) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t), num = (k: 2 | 6) => a[k] + (b[k] - a[k]) * t
        this.sun.color.copy(mix(1)); this.sun.intensity = num(2); this.hemi.color.copy(mix(5)); this.hemi.intensity = num(6); this.fog.color.copy(mix(4))
        this.hemi.groundColor.set(0xa07c55).multiplyScalar(1 - darkness(hour) * 0.55)
        // east to west; at Marine Drive it goes down into the sea
        const day = hour > 5.9 && hour < 18.9, w = (hour - 6) / 12.6 * Math.PI; if (day) this.from.set(Math.cos(w), Math.max(0.1, Math.sin(w)), 0.34); else this.from.set(0.35, 0.85, -0.4); this.from.normalize()
        this.sun.target.position.set(Math.round(aim.x), 0, Math.round(aim.z)); this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 90)
        this.dome.position.copy(eye); this.u.top.value.copy(mix(3)); this.u.low.value.copy(mix(4)); this.u.glow.value.copy(mix(1)); this.u.to.value.copy(day ? this.from.set(Math.cos(w), Math.sin(w), 0.34).normalize() : this.from); this.u.night.value = darkness(hour)
    }
}
