import { useEffect, useLayoutEffect, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  OrthographicCamera,
  PMREMGenerator,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { seededRandom } from '../engine/seed'
import type { StageRendererProps } from './stageTypes'
import { distanceToTarget, emptyStage, poseTarget, stepStage, type StageState } from './rings'

/**
 * The echo stage in WebGL (three.js, no React reconciler: ADR 0009). Glass-like rings with thin-film
 * iridescence lit by a procedural studio environment (no network assets), a soft glowing core and
 * a field of slow dust motes for depth. One context for the whole story; it renders only while
 * something moves and stops completely while the player is paused or the window is hidden.
 */

const RING_TUBES = [0.03, 0.022, 0.016] // tube radius relative to ring radius
const DUST_COUNT = 420

function glowTexture(): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.25, 'rgba(255,255,255,0.45)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

export default function EchoStage3D({
  pose,
  playing,
  reducedMotion,
  reducedTransparency,
  palette,
  maxDpr,
  onContextLost,
  onFirstFrame,
}: StageRendererProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  // Live inputs read by the render loop without restarting it.
  const live = useRef({ pose, playing, reducedMotion, reducedTransparency, palette, maxDpr })
  useLayoutEffect(() => {
    live.current = { pose, playing, reducedMotion, reducedTransparency, palette, maxDpr }
  })
  const kick = useRef<() => void>(() => {})
  const applyDpr = useRef<() => void>(() => {})

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      onContextLost()
      return
    }
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = SRGBColorSpace
    const canvas = renderer.domElement
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    host.appendChild(canvas)

    const scene = new Scene()
    const pmrem = new PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    const envMap = pmrem.fromScene(room, 0.04).texture
    scene.environment = envMap

    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
    camera.position.set(0, 0, 10)

    const key = new DirectionalLight(0xffffff, 1.6)
    key.position.set(-3, 4, 6)
    const rim = new PointLight(0xffffff, 18, 0, 1.4)
    rim.position.set(3.5, -1.5, 3)
    scene.add(key, rim)

    const rings = RING_TUBES.map((tube) => {
      const geometry = new TorusGeometry(1, tube, 48, 220)
      const material = new MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.15,
        roughness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        iridescence: 1,
        iridescenceIOR: 1.55,
        iridescenceThicknessMinimum: 120,
        iridescenceThicknessMaximum: 720,
        envMapIntensity: 1.35,
        transparent: true,
        depthWrite: false,
      })
      const mesh = new Mesh(geometry, material)
      const group = new Group() // group: position and roll; mesh: tilts
      group.add(mesh)
      scene.add(group)
      return { group, mesh, geometry, material }
    })

    const coreGeometry = new SphereGeometry(1, 64, 48)
    const coreMaterial = new MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0,
      clearcoat: 1,
      iridescence: 0.6,
      emissive: 0xffffff,
      emissiveIntensity: 0.35,
      transparent: true,
    })
    const core = new Mesh(coreGeometry, coreMaterial)
    const glowMap = glowTexture()
    const glowMaterial = new SpriteMaterial({
      map: glowMap,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    const glow = new Sprite(glowMaterial)
    scene.add(core, glow)

    // Dust: seeded, so every visit looks the same. Depth comes from size and speed.
    const random = seededRandom(0xec40)
    const positions = new Float32Array(DUST_COUNT * 3)
    const speeds = new Float32Array(DUST_COUNT)
    for (let i = 0; i < DUST_COUNT; i++) {
      positions[i * 3] = (random() - 0.5) * 5
      positions[i * 3 + 1] = (random() - 0.5) * 3.4
      positions[i * 3 + 2] = -random() * 4
      speeds[i] = 0.015 + random() * 0.05
    }
    const dustGeometry = new BufferGeometry()
    dustGeometry.setAttribute('position', new BufferAttribute(positions, 3))
    const dustMaterial = new PointsMaterial({
      size: 2.2,
      sizeAttenuation: false,
      map: glowMap,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      opacity: 0.55,
    })
    const dust = new Points(dustGeometry, dustMaterial)
    scene.add(dust)

    let state: StageState = emptyStage()
    let stageTime = 0
    let width = 1
    let height = 1
    let frame = 0
    let last: number | null = null
    let firstFrame = true
    const colors = { ring: [new Color(), new Color(), new Color()], core: new Color(), key: new Color(), rim: new Color() }
    const targetColor = new Color()

    const resize = () => {
      width = Math.max(1, host.clientWidth)
      height = Math.max(1, host.clientHeight)
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, live.current.maxDpr))
      renderer.setSize(width, height, false)
      const u = Math.min(width, height) / 2
      camera.left = -width / 2 / u
      camera.right = width / 2 / u
      camera.top = height / 2 / u
      camera.bottom = -height / 2 / u
      camera.updateProjectionMatrix()
    }

    const applyColors = (factor: number) => {
      const { palette: p, reducedTransparency: solid } = live.current
      p.rings.forEach((hex, i) => {
        const c = colors.ring[i] as Color
        c.lerp(targetColor.set(hex), factor)
        const ringEntry = rings[i]
        if (ringEntry) {
          ringEntry.material.color.copy(c)
          ringEntry.material.emissive.copy(c).multiplyScalar(0.18)
        }
      })
      colors.core.lerp(targetColor.set(p.core), factor)
      coreMaterial.color.copy(colors.core)
      coreMaterial.emissive.copy(colors.core)
      glowMaterial.color.copy(colors.core)
      colors.key.lerp(targetColor.set(p.key), factor)
      key.color.copy(colors.key)
      colors.rim.lerp(targetColor.set(p.rim), factor)
      rim.color.copy(colors.rim)
      dustMaterial.color.copy(colors.ring[1] as Color)
      for (const entry of rings) entry.material.transparent = !solid
    }

    const draw = (dt: number) => {
      const { pose: currentPose, reducedMotion: calm } = live.current
      const target = poseTarget(currentPose, width / height)
      stageTime += dt
      state = stepStage(state, target, dt, stageTime, calm)
      applyColors(1 - Math.exp(-dt * 2.5))
      state.rings.forEach((ringState, i) => {
        const entry = rings[i]
        if (!entry) return
        entry.group.position.set(ringState.x, -ringState.y, 0)
        entry.group.rotation.z = -ringState.roll
        entry.group.scale.setScalar(ringState.r)
        entry.mesh.rotation.set(ringState.tiltX, ringState.tiltY, 0)
        entry.material.opacity = live.current.reducedTransparency ? Math.min(1, ringState.opacity * 1.2) : ringState.opacity
        entry.group.visible = ringState.opacity > 0.005
      })
      core.position.set(state.core.x, -state.core.y, 0.2)
      core.scale.setScalar(Math.max(state.core.r, 0.0001))
      coreMaterial.opacity = state.core.opacity
      core.visible = state.core.opacity > 0.005
      glow.position.copy(core.position)
      glow.scale.setScalar(Math.max(state.core.r, 0.0001) * 7)
      glowMaterial.opacity = state.core.opacity * 0.55
      glow.visible = core.visible
      if (!calm) {
        const pos = dustGeometry.getAttribute('position') as BufferAttribute
        for (let i = 0; i < DUST_COUNT; i++) {
          let y = pos.getY(i) + (speeds[i] ?? 0) * dt
          if (y > 1.8) y = -1.8
          pos.setY(i, y)
        }
        pos.needsUpdate = true
      }
      renderer.render(scene, camera)
      if (firstFrame) {
        firstFrame = false
        onFirstFrame?.()
      }
      const handedOff = distanceToTarget(state, target) < 0.0005
      // Still: nothing left to draw even while playing (no idle swing, or reduced motion).
      return { handedOff, still: handedOff && (calm || target.life.swing === 0) }
    }

    const loop = (now: number) => {
      frame = 0
      const dt = last === null ? 0 : (now - last) / 1000
      last = now
      const { handedOff, still } = draw(dt)
      // Playing: keep the idle swing alive. Paused: finish the pose hand-off, then stop drawing.
      if (live.current.playing ? !still : !handedOff) {
        frame = requestAnimationFrame(loop)
      } else {
        last = null
      }
    }
    const start = () => {
      if (!frame) frame = requestAnimationFrame(loop)
    }
    kick.current = start
    applyDpr.current = () => {
      resize()
      if (!frame) draw(0)
    }

    const observer = new ResizeObserver(() => {
      resize()
      if (!frame) draw(0)
    })
    observer.observe(host)
    resize()
    applyColors(1)
    start()

    const lost = (event: Event) => {
      event.preventDefault()
      onContextLost()
    }
    canvas.addEventListener('webglcontextlost', lost)

    return () => {
      cancelAnimationFrame(frame)
      frame = 0
      kick.current = () => {}
      applyDpr.current = () => {}
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', lost)
      for (const entry of rings) {
        entry.geometry.dispose()
        entry.material.dispose()
      }
      coreGeometry.dispose()
      coreMaterial.dispose()
      glowMaterial.dispose()
      glowMap.dispose()
      dustGeometry.dispose()
      dustMaterial.dispose()
      envMap.dispose()
      room.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
    // The renderer lives for the whole story; live inputs are read through `live`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Any input change restarts the loop if it had stopped (pose change while paused, resume, theme).
  useEffect(() => {
    kick.current()
  }, [pose, playing, reducedMotion, reducedTransparency, palette])

  useEffect(() => {
    applyDpr.current()
  }, [maxDpr])

  return <div ref={hostRef} className="absolute inset-0" />
}
