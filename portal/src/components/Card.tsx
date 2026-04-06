import { ReactNode } from 'react'

export default function Card({ title, children }:{ title?: string; children: ReactNode }){
  return (
    <div className="bg-white rounded-2xl shadow-sm border p-4">
      {title && <div className="font-semibold mb-2">{title}</div>}
      {children}
    </div>
  )
}
