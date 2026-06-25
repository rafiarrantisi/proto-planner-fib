import { useState } from 'react'
import { MapPin, Search, X } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { geocode } from '../../lib/geocode'
import { cn } from '../../lib/cn'
import type { LatLng } from '../../types/domain'

interface PointInputProps {
  which: 'a' | 'aprime'
  label: string
  color: string
  optional?: boolean
}

export function PointInput({ which, label, color, optional }: PointInputProps) {
  const point = useAppStore((s) => (which === 'a' ? s.a : s.aprime))
  const setPoint = useAppStore((s) => s.setPoint)
  const pickMode = useAppStore((s) => s.pickMode)
  const setPickMode = useAppStore((s) => s.setPickMode)

  const [address, setAddress] = useState('')
  const [geocoding, setGeocoding] = useState(false)
  const [notFound, setNotFound] = useState(false)

  const picking = pickMode === which

  const update = (patch: Partial<LatLng>) => {
    const base = point ?? { lat: 0, lng: 0 }
    setPoint(which, { ...base, ...patch })
  }

  const runGeocode = async () => {
    if (!address.trim()) return
    setGeocoding(true)
    setNotFound(false)
    const res = await geocode(address)
    setGeocoding(false)
    if (res) setPoint(which, res)
    else setNotFound(true)
  }

  return (
    <div className="rounded-lg border border-line bg-paper-sunken/60 p-2.5">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white"
            style={{ background: color }}
          >
            {label}
          </span>
          <span className="text-xs font-semibold text-ink-soft">
            Titik {label}
            {optional ? <span className="ml-1 font-normal text-ink-subtle">(opsional)</span> : null}
          </span>
        </div>
        {point ? (
          <button
            type="button"
            onClick={() => setPoint(which, null)}
            className="rounded text-ink-subtle hover:text-constraint-hard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            title="Hapus titik"
            aria-label={`Hapus titik ${label}`}
          >
            <X size={14} />
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wide text-ink-subtle">Lat</span>
          <input
            type="number"
            step="0.0001"
            value={point ? point.lat : ''}
            onChange={(e) => update({ lat: parseFloat(e.target.value) })}
            placeholder="-6.2885"
            className="tnum w-full rounded-md border border-line bg-paper-card px-2 py-1 text-xs outline-none focus:border-brand"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wide text-ink-subtle">Lng</span>
          <input
            type="number"
            step="0.0001"
            value={point ? point.lng : ''}
            onChange={(e) => update({ lng: parseFloat(e.target.value) })}
            placeholder="106.7985"
            className="tnum w-full rounded-md border border-line bg-paper-card px-2 py-1 text-xs outline-none focus:border-brand"
          />
        </label>
      </div>

      <div className="mt-2 flex gap-1.5">
        <button
          type="button"
          onClick={() => setPickMode(picking ? null : which)}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-medium transition',
            picking
              ? 'border-brand bg-brand text-white'
              : 'border-line bg-paper-card text-ink-soft hover:border-brand hover:text-brand',
          )}
        >
          <MapPin size={13} />
          {picking ? 'Klik pada peta…' : 'Pilih di peta'}
        </button>
      </div>

      <div className="mt-1.5 flex gap-1.5">
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runGeocode()
          }}
          placeholder="Alamat (opsional)"
          className="min-w-0 flex-1 rounded-md border border-line bg-paper-card px-2 py-1 text-xs outline-none focus:border-brand"
        />
        <button
          type="button"
          onClick={runGeocode}
          disabled={geocoding}
          className="flex items-center justify-center rounded-md border border-line bg-paper-card px-2 text-ink-soft hover:border-brand hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50"
          title="Cari alamat"
          aria-label="Cari alamat (geocode)"
        >
          <Search size={13} />
        </button>
      </div>
      {notFound ? (
        <p className="mt-1 text-[10px] text-constraint-hard">
          Alamat tidak ditemukan. Gunakan koordinat atau klik peta.
        </p>
      ) : null}
    </div>
  )
}
