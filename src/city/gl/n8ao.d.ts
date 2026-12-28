declare module 'n8ao' {
  import type { Pass } from 'postprocessing'
  import type { Camera, Scene, Color } from 'three'
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number)
    configuration: {
      aoRadius: number
      distanceFalloff: number
      intensity: number
      color: Color
      halfRes: boolean
      depthAwareUpsampling: boolean
      gammaCorrection: boolean
      screenSpaceRadius: boolean
      transparencyAware: boolean
    }
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void
    setSize(w: number, h: number): void
  }
}
