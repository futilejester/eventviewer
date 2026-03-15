'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { supabase, type Event, type Project } from '@/lib/supabase'
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Cell, Legend,
} from 'recharts'
import {
  format, subDays, parseISO, startOfDay, eachDayOfInterval, isAfter,
} from 'date-fns'

// ─── Colour helpers ───────────────────────────────────────────────────────────
const CHANNEL_COLORS: Record<string, string> = {
  orders:   '#22c55e',
  signups:  '#3b82f6',
  deploys:  '#f59e0b',
  errors:   '#ef4444',
  payments: '#a855f7',
  alerts:   '#f97316',
}
const FALLBACK_PALETTE = ['#06b6d4','#ec4899','#84cc16','#8b5cf6','#14b8a6','#f43f5e']
function channelColor(c: string, idx = 0) {
  return CHANNEL_COLORS[c] ?? FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length]
}

// ─── Shared tooltip style ─────────────────────────────────────────────────────
const TOOLTIP_STYLE = {
  background: '#18181b',
  border: '1px solid #3f3f46',
  borderRadius: '8px',
  fontSize: '12px',
  fontFamily: 'IBM Plex Mono, monospace',
  color: '#fafafa',
}
const TOOLTIP_LABEL_STYLE = { color: '#a1a1aa' }

const AXIS_TICK = { fill: '#52525b', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }

// ─── Section wrapper ──────────────────────────────────────────────────────────
function ChartCard({ title, subtitle, children }: {
  title: string; subtitle?: string; children: React.ReactNode
}) {
  return (
    <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-5">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        {subtitle && <p className="text-xs text-zinc-500 mt-0.5 font-mono">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

// ─── 1. Line chart: events per day over last 30 days ─────────────────────────
function DailyActivityChart({ events }: { events: Event[] }) {
  const data = useMemo(() => {
    const today = startOfDay(new Date())
    const days = eachDayOfInterval({ start: subDays(today, 29), end: today })
    const buckets: Record<string, number> = {}
    days.forEach((d) => { buckets[format(d, 'yyyy-MM-dd')] = 0 })
    events.forEach((e) => {
      const key = format(startOfDay(parseISO(e.created_at)), 'yyyy-MM-dd')
      if (key in buckets) buckets[key]++
    })
    return Object.entries(buckets).map(([date, count]) => ({
      date,
      label: format(parseISO(date), 'MMM d'),
      count,
    }))
  }, [events])

  const max = Math.max(...data.map((d) => d.count), 1)

  return (
    <ChartCard
      title="Event Activity — Last 30 Days"
      subtitle="Total events per day across all channels"
    >
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
          <defs>
            <linearGradient id="line-glow" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%"   stopColor="#f59e0b" stopOpacity={0.6} />
              <stop offset="50%"  stopColor="#f59e0b" stopOpacity={1} />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.6} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            interval={4}
          />
          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            domain={[0, max + 1]}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelStyle={TOOLTIP_LABEL_STYLE}
            formatter={(v: number) => [v, 'events']}
          />
          <Line
            type="monotone"
            dataKey="count"
            stroke="#f59e0b"
            strokeWidth={2}
            dot={(props) => {
              const { cx, cy, payload } = props
              if (payload.count === 0) return <g key={props.key} />
              return (
                <circle
                  key={props.key}
                  cx={cx} cy={cy} r={3}
                  fill="#f59e0b"
                  stroke="#09090b"
                  strokeWidth={2}
                />
              )
            }}
            activeDot={{ r: 5, fill: '#f59e0b', stroke: '#09090b', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

// ─── 2. Doughnut: channel distribution ───────────────────────────────────────
function DonutChart({ events, channels }: { events: Event[]; channels: string[] }) {
  const data = useMemo(() => {
    const counts: Record<string, number> = {}
    events.forEach((e) => { counts[e.channel] = (counts[e.channel] ?? 0) + 1 })
    return Object.entries(counts)
      .map(([channel, count]) => ({ channel, count }))
      .sort((a, b) => b.count - a.count)
  }, [events])

  const total = data.reduce((s, d) => s + d.count, 0)

  // Custom SVG donut — recharts PieChart has quirks with inner labels
  const [hovered, setHovered] = useState<string | null>(null)

  const SIZE = 200
  const cx = SIZE / 2
  const cy = SIZE / 2
  const R_outer = 80
  const R_inner = 52

  const slices = useMemo(() => {
    let angle = -Math.PI / 2
    return data.map((d, i) => {
      const sweep = total === 0 ? 0 : (d.count / total) * 2 * Math.PI
      const start = angle
      angle += sweep
      const end = angle
      const color = channelColor(d.channel, i)
      // SVG arc path
      const x1 = cx + R_outer * Math.cos(start)
      const y1 = cy + R_outer * Math.sin(start)
      const x2 = cx + R_outer * Math.cos(end)
      const y2 = cy + R_outer * Math.sin(end)
      const xi1 = cx + R_inner * Math.cos(end)
      const yi1 = cy + R_inner * Math.sin(end)
      const xi2 = cx + R_inner * Math.cos(start)
      const yi2 = cy + R_inner * Math.sin(start)
      const large = sweep > Math.PI ? 1 : 0
      const path = `M ${x1} ${y1} A ${R_outer} ${R_outer} 0 ${large} 1 ${x2} ${y2} L ${xi1} ${yi1} A ${R_inner} ${R_inner} 0 ${large} 0 ${xi2} ${yi2} Z`
      return { ...d, path, color, start, end, sweep }
    })
  }, [data, total])

  const hoveredSlice = slices.find((s) => s.channel === hovered)

  return (
    <ChartCard
      title="Channel Distribution"
      subtitle={`${total.toLocaleString()} total events across ${data.length} channel${data.length !== 1 ? 's' : ''}`}
    >
      <div className="flex items-center gap-6 flex-wrap">
        {/* SVG donut */}
        <div className="relative flex-shrink-0">
          <svg width={SIZE} height={SIZE}>
            {data.length === 0 ? (
              <circle cx={cx} cy={cy} r={R_outer} fill="none" stroke="#27272a" strokeWidth={R_outer - R_inner} />
            ) : (
              slices.map((s) => (
                <path
                  key={s.channel}
                  d={s.path}
                  fill={s.color}
                  opacity={hovered === null || hovered === s.channel ? 1 : 0.3}
                  style={{
                    cursor: 'pointer',
                    transition: 'opacity 0.15s',
                    transform: hovered === s.channel ? `scale(1.04)` : 'scale(1)',
                    transformOrigin: `${cx}px ${cy}px`,
                  }}
                  onMouseEnter={() => setHovered(s.channel)}
                  onMouseLeave={() => setHovered(null)}
                />
              ))
            )}
            {/* Centre text */}
            <text x={cx} y={cy - 8} textAnchor="middle" fill="#fafafa"
                  fontSize="22" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
              {hoveredSlice ? hoveredSlice.count : total}
            </text>
            <text x={cx} y={cy + 10} textAnchor="middle" fill="#71717a"
                  fontSize="10" fontFamily="IBM Plex Mono, monospace">
              {hoveredSlice ? hoveredSlice.channel : 'total'}
            </text>
            {hoveredSlice && (
              <text x={cx} y={cy + 26} textAnchor="middle" fill="#a1a1aa"
                    fontSize="10" fontFamily="IBM Plex Mono, monospace">
                {total > 0 ? Math.round((hoveredSlice.count / total) * 100) : 0}%
              </text>
            )}
          </svg>
        </div>

        {/* Legend */}
        <div className="flex flex-col gap-2 flex-1 min-w-0">
          {slices.map((s) => (
            <div
              key={s.channel}
              className="flex items-center gap-2 cursor-pointer"
              onMouseEnter={() => setHovered(s.channel)}
              onMouseLeave={() => setHovered(null)}
              style={{ opacity: hovered === null || hovered === s.channel ? 1 : 0.4, transition: 'opacity 0.15s' }}
            >
              <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: s.color }} />
              <span className="font-mono text-xs text-zinc-300 flex-1 truncate">{s.channel}</span>
              <span className="font-mono text-xs text-zinc-500">{s.count}</span>
              <div className="w-16 h-1 rounded-full bg-zinc-800 flex-shrink-0">
                <div className="h-full rounded-full" style={{
                  width: `${total > 0 ? (s.count / total) * 100 : 0}%`,
                  background: s.color,
                }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </ChartCard>
  )
}

// ─── 3. Per-channel bar charts ────────────────────────────────────────────────
function ChannelBarChart({ channel, events, colorIdx }: {
  channel: string; events: Event[]; colorIdx: number
}) {
  const color = channelColor(channel, colorIdx)

  const data = useMemo(() => {
    const today = startOfDay(new Date())
    const days = eachDayOfInterval({ start: subDays(today, 13), end: today })
    const buckets: Record<string, number> = {}
    days.forEach((d) => { buckets[format(d, 'yyyy-MM-dd')] = 0 })
    events.forEach((e) => {
      const key = format(startOfDay(parseISO(e.created_at)), 'yyyy-MM-dd')
      if (key in buckets) buckets[key]++
    })
    return Object.entries(buckets).map(([date, count]) => ({
      label: format(parseISO(date), 'MMM d'),
      count,
    }))
  }, [events])

  const total = events.length
  const peak = Math.max(...data.map((d) => d.count))
  const today = data[data.length - 1]?.count ?? 0

  return (
    <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-sm flex-shrink-0" style={{ background: color }} />
          <h3 className="text-sm font-semibold text-white font-mono">{channel}</h3>
        </div>
        <div className="flex items-center gap-3">
          <Pill label="total" value={total} color={color} />
          <Pill label="today" value={today} color={color} />
          <Pill label="peak" value={peak} color={color} />
        </div>
      </div>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={data} margin={{ top: 2, right: 4, bottom: 0, left: -28 }} barSize={10}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
          <XAxis dataKey="label" tick={{ ...AXIS_TICK, fontSize: 9 }} tickLine={false} axisLine={false} interval={2} />
          <YAxis tick={{ ...AXIS_TICK, fontSize: 9 }} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelStyle={TOOLTIP_LABEL_STYLE}
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            formatter={(v: number) => [v, 'events']}
          />
          <Bar dataKey="count" radius={[3, 3, 0, 0]}>
            {data.map((entry, i) => (
              <Cell
                key={i}
                fill={entry.count === peak && peak > 0 ? color : `${color}60`}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function Pill({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="font-mono text-[10px] text-zinc-600 uppercase tracking-wider">{label}</span>
      <span className="font-mono text-sm font-semibold" style={{ color }}>{value}</span>
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function ChartsPage() {
  const [projects, setProjects]           = useState<Project[]>([])
  const [activeProject, setActiveProject] = useState<Project | null>(null)
  const [events, setEvents]               = useState<Event[]>([])
  const [channels, setChannels]           = useState<string[]>([])
  const [loading, setLoading]             = useState(true)
  const [eventsLoading, setEventsLoading] = useState(false)

  // ── Load projects ──────────────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/projects').then((r) => r.json()).then((d) => {
      const list: Project[] = d.projects ?? []
      setProjects(list)
      if (list.length > 0) setActiveProject(list[0])
      setLoading(false)
    })
  }, [])

  // ── Load events for active project (last 30 days) ─────────────────────────
  const loadEvents = useCallback(async (projectId: string) => {
    setEventsLoading(true)
    const cutoff = subDays(new Date(), 30).toISOString()
    const { data } = await supabase
      .from('events')
      .select('*')
      .eq('project_id', projectId)
      .gte('created_at', cutoff)
      .order('created_at', { ascending: true })
    if (data) {
      setEvents(data as Event[])
      setChannels([...new Set((data as Event[]).map((e) => e.channel))].sort())
    }
    setEventsLoading(false)
  }, [])

  useEffect(() => {
    if (!activeProject) return
    setEvents([])
    loadEvents(activeProject.id)
  }, [activeProject, loadEvents])

  // ── Real-time: add new events to the charts live ───────────────────────────
  useEffect(() => {
    if (!activeProject) return
    const channel = supabase
      .channel(`charts:${activeProject.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'events',
        filter: `project_id=eq.${activeProject.id}`,
      }, (payload) => {
        const e = payload.new as Event
        if (isAfter(parseISO(e.created_at), subDays(new Date(), 30))) {
          setEvents((prev) => [...prev, e])
          setChannels((prev) => prev.includes(e.channel) ? prev : [...prev, e.channel].sort())
        }
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [activeProject])

  // ── Events per channel map ─────────────────────────────────────────────────
  const eventsByChannel = useMemo(() => {
    const map: Record<string, Event[]> = {}
    channels.forEach((c) => { map[c] = [] })
    events.forEach((e) => { if (map[e.channel]) map[e.channel].push(e) })
    return map
  }, [events, channels])

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#09090b' }}>
      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-amber-500 text-lg font-bold">⬡</span>
            <span className="font-semibold tracking-tight">EventFlow</span>
          </div>
          {!loading && (
            <div className="flex items-center gap-2">
              <span className="text-zinc-600 text-sm">/</span>
              <select
                className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm
                           outline-none focus:border-amber-500 transition-colors"
                value={activeProject?.id ?? ''}
                onChange={(e) => setActiveProject(projects.find((p) => p.id === e.target.value) ?? null)}
              >
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-zinc-600">
            {eventsLoading ? 'loading…' : `${events.length.toLocaleString()} events`}
          </span>
        </div>
      </header>

      {/* Nav tabs */}
      <nav className="border-b border-zinc-800 px-6 flex gap-1">
        {[
          { href: '/',         label: 'Feed' },
          { href: '/insights', label: 'Insights' },
          { href: '/charts',   label: 'Charts' },
        ].map(({ href, label }) => (
          <Link key={href} href={href}
            className={`px-4 py-2.5 text-sm font-medium transition-colors -mb-px border-b-2
              ${href === '/charts'
                ? 'text-white border-amber-500'
                : 'text-zinc-500 hover:text-zinc-300 border-transparent hover:border-zinc-700'
              }`}>
            {label}
          </Link>
        ))}
      </nav>

      {/* Content */}
      <main className="flex-1 overflow-y-auto p-6">
        {loading || eventsLoading ? (
          <div className="flex items-center justify-center h-64 text-zinc-500 text-sm font-mono">
            Loading…
          </div>
        ) : !activeProject ? (
          <div className="flex items-center justify-center h-64 text-zinc-500 text-sm">
            No project selected
          </div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 gap-2">
            <p className="text-zinc-400 text-sm">No events in the last 30 days</p>
            <p className="text-zinc-600 text-xs font-mono">Send some events via the API to see charts</p>
          </div>
        ) : (
          <div className="flex flex-col gap-6 max-w-6xl mx-auto">

            {/* Row 1: Line chart full width */}
            <DailyActivityChart events={events} />

            {/* Row 2: Donut + summary stats side by side */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <DonutChart events={events} channels={channels} />

              {/* Quick stats card */}
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-5">
                <div className="mb-4">
                  <h2 className="text-sm font-semibold text-white">30-Day Summary</h2>
                  <p className="text-xs text-zinc-500 mt-0.5 font-mono">Key numbers at a glance</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <StatBlock label="Total Events"   value={events.length.toLocaleString()} accent />
                  <StatBlock label="Active Channels" value={channels.length.toString()} />
                  <StatBlock label="Busiest Channel"
                    value={channels.sort((a, b) =>
                      (eventsByChannel[b]?.length ?? 0) - (eventsByChannel[a]?.length ?? 0)
                    )[0] ?? '—'} />
                  <StatBlock label="Today"
                    value={events.filter((e) =>
                      format(parseISO(e.created_at), 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd')
                    ).length.toLocaleString()} accent />
                  <StatBlock label="This Week"
                    value={events.filter((e) =>
                      isAfter(parseISO(e.created_at), subDays(new Date(), 7))
                    ).length.toLocaleString()} />
                  <StatBlock label="Daily Avg"
                    value={Math.round(events.length / 30).toLocaleString()} />
                </div>
              </div>
            </div>

            {/* Row 3: Per-channel bar charts */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <h2 className="text-sm font-semibold text-white">Channel Breakdown</h2>
                <span className="font-mono text-xs text-zinc-600">last 14 days per channel</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {channels.map((ch, i) => (
                  <ChannelBarChart
                    key={ch}
                    channel={ch}
                    events={eventsByChannel[ch] ?? []}
                    colorIdx={i}
                  />
                ))}
              </div>
            </div>

          </div>
        )}
      </main>
    </div>
  )
}

function StatBlock({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="bg-zinc-800/50 rounded-lg p-3 border border-zinc-800">
      <p className="font-mono text-[10px] text-zinc-600 uppercase tracking-widest mb-1">{label}</p>
      <p className={`font-mono text-xl font-bold truncate ${accent ? 'text-amber-400' : 'text-white'}`}>
        {value}
      </p>
    </div>
  )
}
