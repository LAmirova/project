import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export default function ImageCarousel({ images, className = '', withThumbs = true }:{ images: string[]; className?: string; withThumbs?: boolean }){
  const [index, setIndex] = useState(0)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const hasImages = images && images.length > 0
  const go = (i:number) => setIndex((prev) => hasImages ? (i + images.length) % images.length : 0)
  const next = () => go(index + 1)
  const prev = () => go(index - 1)

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const handle = (e:WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault()
        if (e.deltaX > 0) next()
        else prev()
      }
    }
    el.addEventListener('wheel', handle, { passive: false })
    return () => el.removeEventListener('wheel', handle as any)
  }, [index, images?.length])

  if (!hasImages) {
    return <div className={`relative aspect-[4/3] w-full bg-gray-100 grid place-items-center rounded-xl ${className}`}>
      <div className="text-gray-400 text-sm">Нет фото</div>
    </div>
  }

  return (
    <div className={`relative select-none ${className}`}>
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-gray-50">
        <img
        src={images[index]}
        alt={`Фото ${index + 1}`}
        className="h-full w-full object-cover transition-opacity"
        draggable={false}
        onError={(e) => { e.currentTarget.src = ''; e.currentTarget.style.display = 'none'; }}
        />
        <button onClick={prev} className="absolute left-2 top-1/2 -translate-y-1/2 grid place-items-center rounded-full bg-white/80 backdrop-blur p-2 shadow hover:bg-white">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button onClick={next} className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center rounded-full bg-white/80 backdrop-blur p-2 shadow hover:bg-white">
          <ChevronRight className="h-5 w-5" />
        </button>
        <div ref={trackRef} className="absolute bottom-2 left-0 right-0 flex items-center justify-center gap-1 px-2">
          {images.map((_, i) => (
            <button key={i} onClick={() => go(i)} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-5 bg-gray-900' : 'w-2 bg-gray-400'}`} />
          ))}
        </div>
      </div>
      {withThumbs && images.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {images.map((src, i) => (
            <img
            key={src + i}
            src={src}
            onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
            onClick={() => go(i)}
            className={`h-14 w-20 cursor-pointer rounded-lg object-cover ring-2 ${i === index ? 'ring-gray-900' : 'ring-transparent hover:ring-gray-400'}`}
            alt={`Миниатюра ${i + 1}`}
            draggable={false}
            />
          ))}
        </div>
      )}
    </div>
  )
}