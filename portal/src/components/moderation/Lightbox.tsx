import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

export default function Lightbox({ open, onClose, images, startIndex = 0 }:{ open: boolean; onClose: ()=>void; images: string[]; startIndex?: number }){
  const [index, setIndex] = useState(startIndex)
  useEffect(() => setIndex(startIndex), [startIndex, open])
  if (!open) return null
  const next = () => setIndex((i) => (i + 1) % images.length)
  const prev = () => setIndex((i) => (i - 1 + images.length) % images.length)
  return (
    <div className="fixed inset-0 z-[100] bg-black/90">
      <button className="absolute right-4 top-4 text-white/80 hover:text-white" onClick={onClose}><X className="h-6 w-6" /></button>
      <div className="h-full w-full relative">
        {images.length > 0 ? (
          <>
            <img src={images[index]} className="h-full w-full object-contain select-none" draggable={false} />
            <button onClick={prev} className="absolute left-3 top-1/2 -translate-y-1/2 grid place-items-center rounded-full bg-white/20 p-3 text-white hover:bg-white/30">
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button onClick={next} className="absolute right-3 top-1/2 -translate-y-1/2 grid place-items-center rounded-full bg-white/20 p-3 text-white hover:bg-white/30">
              <ChevronRight className="h-6 w-6" />
            </button>
            <div className="absolute bottom-2 left-0 right-0 flex items-center justify-center gap-2">
              {images.map((_, i) => (<span key={i} className={`h-1.5 rounded-full ${i === index ? 'w-6 bg-white' : 'w-2 bg-white/50'}`} />))}
            </div>
          </>
        ) : <div className="grid h-full place-items-center text-white/70">Нет фотографий</div>}
      </div>
    </div>
  )
}