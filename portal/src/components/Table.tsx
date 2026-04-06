import { ReactNode } from 'react'

export default function Table({ headers, rows }:{ headers: ReactNode[]; rows: ReactNode[][] }){
  return (
    <div className="overflow-auto rounded-xl border bg-white">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 text-left">
          <tr>
            {headers.map((h, i) => <th key={i} className="px-4 py-3 font-medium text-gray-600">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t">
              {r.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
