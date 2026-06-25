import type {
  SiteType,
  InstallMethod,
  CapacityStatus,
} from '../types/domain'

// Metadata tampilan untuk tipe domain: label Indonesia + warna (selaras tokens
// Tailwind). Satu sumber kebenaran agar legend, tabel, dan peta konsisten.

export interface Meta {
  label: string
  short: string
  color: string
}

export const SITE_TYPE_META: Record<SiteType, Meta> = {
  P0_HUB: { label: 'P0 Hub', short: 'P0', color: '#7c3aed' },
  DWDM: { label: 'DWDM', short: 'DW', color: '#0891b2' },
  METRO_E: { label: 'Metro-E', short: 'ME', color: '#2563eb' },
  FO_HUB: { label: 'FO Hub', short: 'FH', color: '#059669' },
}

export const SITE_TYPE_ORDER: SiteType[] = ['P0_HUB', 'DWDM', 'METRO_E', 'FO_HUB']

export const METHOD_META: Record<InstallMethod, Meta> = {
  aerial: { label: 'Aerial', short: 'AER', color: '#16a34a' },
  underground: { label: 'Underground', short: 'UG', color: '#d97706' },
  boring: { label: 'Boring', short: 'BOR', color: '#dc2626' },
}

export const CAPACITY_META: Record<CapacityStatus, Meta> = {
  ok: { label: 'Cukup', short: 'OK', color: '#059669' },
  tight: { label: 'Menipis', short: 'TIGHT', color: '#d97706' },
  none: { label: 'Habis', short: 'NONE', color: '#dc2626' },
}

export const CONSTRAINT_META: Record<string, Meta> = {
  river: { label: 'Sungai / sempadan', short: 'SUNGAI', color: '#3b82f6' },
  rail_row: { label: 'Rel / ROW', short: 'REL', color: '#8b5cf6' },
  toll_row: { label: 'Tol / motorway', short: 'TOL', color: '#0ea5e9' },
  restricted: { label: 'Zona terbatas', short: 'TERBATAS', color: '#b91c1c' },
}

export function constraintMeta(category: string): Meta {
  return (
    CONSTRAINT_META[category] ?? { label: category, short: category, color: '#6b7280' }
  )
}
