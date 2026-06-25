import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Cell,
  ResponsiveContainer,
  LabelList,
} from 'recharts'

interface EstimateBarProps {
  naive: number
  segmented: number
  labelA?: string
  labelB?: string
}

/** Bar perbandingan dua total (dalam juta rupiah). */
export function EstimateBar({
  naive,
  segmented,
  labelA = 'Naive',
  labelB = 'Tersegmentasi',
}: EstimateBarProps) {
  const fmt = (jt: number) => (jt >= 1000 ? `Rp ${(jt / 1000).toFixed(2)} mly` : `Rp ${jt.toFixed(0)} jt`)
  const data = [
    { name: labelA, value: naive / 1e6, fill: '#b91c1c' },
    { name: labelB, value: segmented / 1e6, fill: '#047857' },
  ]
  return (
    <ResponsiveContainer width="100%" height={140}>
      <BarChart data={data} margin={{ top: 20, right: 8, left: 8, bottom: 0 }}>
        <XAxis
          dataKey="name"
          tick={{ fontSize: 11, fill: '#4b5563', fontFamily: 'IBM Plex Sans' }}
          axisLine={{ stroke: '#e3e7ef' }}
          tickLine={false}
        />
        <YAxis hide />
        <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={84} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.fill} />
          ))}
          <LabelList
            dataKey="value"
            position="top"
            formatter={(v: number) => fmt(v)}
            style={{ fontSize: 11, fontWeight: 600, fill: '#0b1220', fontFamily: 'IBM Plex Sans' }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
