'use client'

import { useEffect, useState } from 'react'
import type { City } from '@/city/City'
import { useCity } from '@/city/store'
import { Button, PLATE } from './ui'

/** The world holds still, everything else gets out of the way, and you keep the picture. */
export function Photo({ engine }: { engine: City | null }) {
  const on = useCity((s) => s.photo)
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle')
  const [shots, setShots] = useState(0)
  useEffect(() => {
    if (!on) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') engine?.setPhoto(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [on, engine])
  if (!on) return null
  const save = async () => {
    if (!engine || state === 'busy') return
    setState('busy')
    const blob = await engine.picture().catch(() => null)
    if (!blob) return setState('failed')
    setShots((n) => n + 1)
    const file = new File([blob], 'last-train-city.jpg', { type: 'image/jpeg' })
    // Phones have nowhere obvious to put a download, but they all have a share sheet.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {})
    } else {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    }
    setState('saved')
  }
  return (
    <div className="pointer-events-none fixed inset-0 z-20 font-city">
      {shots > 0 && <div key={shots} className="photo-flash absolute inset-0 bg-white" />}
      <div className="absolute inset-x-3 bottom-5 flex justify-center">
        <div role="dialog" aria-label="Photo mode" className={`sheet-in pointer-events-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-xl px-4 py-3 ${PLATE}`}>
          <p className="text-[15px] text-[#c3cad6]" role="status">
            {state === 'failed' ? (
              'That one did not come out. Try again.'
            ) : state === 'saved' ? (
              'Saved. Move and take another.'
            ) : (
              <>
                Drag to look round. <span className="[@media(pointer:coarse)]:hidden">Scroll</span>
                <span className="hidden [@media(pointer:coarse)]:inline">Pinch</span> to move in or out.
              </>
            )}
          </p>
          <span className="flex gap-2">
            <Button kind="go" autoFocus onClick={save}>
              Save picture
            </Button>
            <Button
              onClick={() => {
                setState('idle')
                setShots(0)
                engine?.setPhoto(false)
              }}
            >
              Done
            </Button>
          </span>
        </div>
      </div>
    </div>
  )
}
