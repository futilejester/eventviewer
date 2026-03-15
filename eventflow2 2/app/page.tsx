'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { supabase, type Event, type Project } from '@/lib/supabase'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts'
import { format, subHours, isAfter, parseISO, startOfHour } from 'date-fns'

const CHANNEL_COLORS: Record<string, string> = {
  orders: '#22c55e', signups: '#3b82f6', deploys: '#f59e0b',
  errors: '#ef4444', payments: '#a855f7', alerts: '#f97316',
}
function channelColor(c: string) { return CHANNEL_COLORS[c] ?? '#71717a' }

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

function LiveDot() {
  return (
    <span className="flex items-center gap-1.5 text-xs font-mono text-green-400">
      <span className="pulse-dot inline-block w-1.5 h-1.5 rounded-full bg-green-400"
            style={{ boxShadow: '0 0 6px #22c55e' }} />
      LIVE
    </span>
  )
}

function EventCard({ event, isNew }: { event: Event; isNew?: boolean }) {
  const color = channelColor(event.channel)
  return (
    <div className={`event-enter relative flex gap-3 p-4 rounded-lg border transition-colors
      ${isNew ? 'border-amber-500/40 bg-amber-500/5' : 'border-zinc-800 bg-zinc-900/60'}
      hover:border-zinc-600 hover:bg-zinc-900`}>
      <div className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full"
           style={{ backgroundColor: color }} />
      <div className="shrink-0 w-8 h-8 rounded-md flex items-center justify-center text-lg"
           style={{ background: `${color}20` }}>
        {event.emoji ?? '●'}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs px-1.5 py-0.5 rounded font-medium"
                  style={{ background: `${color}20`, color }}>
              {event.channel}
            </span>
            <span className="font-medium text-sm text-zinc-100">{event.title}</span>
            {isNew && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 font-medium">
                NEW
              </span>
            )}
          </div>
          <time className="font-mono text-[11px] text-zinc-500 shrink-0 mt-0.5">
            {timeAgo(event.created_at)}
          </time>
        </div>
        {event.description && (
          <p className="mt-1 text-sm text-zinc-400">{event.description}</p>
        )}
        {event.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {event.tags.map((tag) => (
              <span key={tag} className="font-mono text-[10px] px-1.5 py-0.5 rounded
                                        bg-zinc-800 text-zinc-400 border border-zinc-700">
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function NewProjectModal({ onClose, onCreated }: {
  onClose: () => void
  onCreated: (p: Project) => void
}) {
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [created, setCreated] = useState<Project | null>(null)

  async function handleCreate() {
    if (!name.trim()) return
    setLoading(true)
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    const data = await res.json()
    setLoading(false)
    if (data.project) { setCreated(data.project); onCreated(data.project) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-700 rounded-xl p-6 shadow-2xl">
        <h2 className="text-lg font-semibold mb-4">New Project</h2>
        {!created ? (
          <>
            <label className="block text-sm text-zinc-400 mb-1">Project name</label>
            <input
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm
                         outline-none focus:border-amber-500 transition-colors mb-4"
              placeholder="My App, CI Pipeline…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              autoFocus
            />
            <div className="flex gap-2 justify-end">
              <button onClick={onClose}
                className="px-4 py-2 text-sm rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors">
                Cancel
              </button>
              <button onClick={handleCreate} disabled={loading || !name.trim()}
                className="px-4 py-2 text-sm rounded-lg bg-amber-500 text-black font-medium
                           hover:bg-amber-400 disabled:opacity-40 transition-colors">
                {loading ? 'Creating…' : 'Create'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-zinc-400 mb-3">
              Project <span className="text-white font-medium">{created.name}</span> created.
              Your API key (save it now — shown once!):
            </p>
            <div className="font-mono text-sm bg-zinc-800 border border-amber-500/40 rounded-lg
                            p-3 break-all text-amber-400 mb-4 select-all">
              {created.api_key}
            </div>
            <div className="flex justify-end">
              <button onClick={onClose}
                className="px-4 py-2 text-sm rounded-lg bg-amber-500 text-black font-medium
                           hover:bg-amber-400 transition-colors">
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ActivityChart({ events }: { events: Event[] }) {
  const data = useMemo(() => {
    const now = new Date()
    const buckets: Record<string, number> = {}
    for (let i = 23; i >= 0; i--) {
      const h = startOfHour(subHours(now, i))
      buckets[h.toISOString()] = 0
    }
    events.forEach((e) => {
      const h = startOfHour(parseISO(e.created_at)).toISOString()
      if (h in buckets) buckets[h]++
    })
    return Object.entries(buckets).map(([iso, count]) => ({
      hour: format(parseISO(iso), 'HH:mm'),
      count,
    }))
  }, [events])

  return (
    <ResponsiveContainer width="100%" height={120}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
        <defs>
          <linearGradient id="amber-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
        <XAxis dataKey="hour" tick={{ fill: '#52525b', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
               tickLine={false} axisLine={false} interval={5} />
        <YAxis tick={{ fill: '#52525b', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
               tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip contentStyle={{ background: '#18181b', border: '1px solid #3f3f46',
          borderRadius: '8px', fontSize: '12px', fontFamily: 'IBM Plex Mono', color: '#fafafa' }}
          labelStyle={{ color: '#a1a1aa' }} />
        <Area type="monotone" dataKey="count" stroke="#f59e0b" strokeWidth={1.5}
              fill="url(#amber-gradient)" dot={false} activeDot={{ r: 3, fill: '#f59e0b' }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export default function Dashboard() {
  const [projects, setProjects]           = useState<Project[]>([])
  const [activeProject, setActiveProject] = useState<Project | null>(null)
  const [events, setEvents]               = useState<Event[]>([])
  const [newEventIds, setNewEventIds]     = useState<Set<string>>(new Set())
  const [channels, setChannels]           = useState<string[]>([])
  const [activeChannel, setActiveChannel] = useState('all')
  const [search, setSearch]               = useState('')
  const [showNewProject, setShowNewProject] = useState(false)
  const [loading, setLoading]             = useState(true)
  const [showApiKey, setShowApiKey]       = useState(false)

  useEffect(() => {
    fetch('/api/projects').then((r) => r.json()).then((d) => {
      const list: Project[] = d.projects ?? []
      setProjects(list)
      if (list.length > 0) setActiveProject(list[0])
      setLoading(false)
    })
  }, [])

  const loadEvents = useCallback(async (projectId: string) => {
    const { data } = await supabase
      .from('events').select('*').eq('project_id', projectId)
      .order('created_at', { ascending: false }).limit(200)
    if (data) {
      setEvents(data as Event[])
      setChannels([...new Set((data as Event[]).map((e) => e.channel))].sort())
    }
  }, [])

  useEffect(() => {
    if (!activeProject) return
    setEvents([]); setActiveChannel('all'); setSearch('')
    loadEvents(activeProject.id)
  }, [activeProject, loadEvents])

  useEffect(() => {
    if (!activeProject) return
    const channel = supabase
      .channel(`events:${activeProject.id}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'events',
        filter: `project_id=eq.${activeProject.id}`,
      }, (payload) => {
        const e = payload.new as Event
        setEvents((prev) => [e, ...prev])
        setChannels((prev) => prev.includes(e.channel) ? prev : [...prev, e.channel].sort())
        setNewEventIds((prev) => new Set(prev).add(e.id))
        setTimeout(() => setNewEventIds((prev) => { const n = new Set(prev); n.delete(e.id); return n }), 4000)
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [activeProject])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return events.filter((e) => {
      if (activeChannel !== 'all' && e.channel !== activeChannel) return false
      if (!q) return true
      return e.title.toLowerCase().includes(q) ||
             (e.description?.toLowerCase().includes(q) ?? false) ||
             e.tags.some((t) => t.toLowerCase().includes(q))
    })
  }, [events, activeChannel, search])

  const last24h = useMemo(() => {
    const cutoff = subHours(new Date(), 24)
    return events.filter((e) => isAfter(parseISO(e.created_at), cutoff))
  }, [events])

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
              <button onClick={() => setShowNewProject(true)}
                className="text-xs px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700
                           text-zinc-400 hover:text-white transition-colors">
                +
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-4">
          {activeProject && (
            <button onClick={() => setShowApiKey(!showApiKey)}
              className="font-mono text-xs px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800
                         hover:border-amber-500/40 text-zinc-400 hover:text-amber-400 transition-colors">
              {showApiKey ? activeProject.api_key : 'ef_••••••••••••••••'}
            </button>
          )}
          <LiveDot />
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
              ${href === '/'
                ? 'text-white border-amber-500'
                : 'text-zinc-500 hover:text-zinc-300 border-transparent hover:border-zinc-700'
              }`}>
            {label}
          </Link>
        ))}
      </nav>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-52 border-r border-zinc-800 p-4 flex flex-col gap-4 overflow-y-auto">
          <div>
            <p className="text-[10px] font-mono text-zinc-600 uppercase tracking-widest mb-2">Overview</p>
            <div className="space-y-2">
              {[['Total', events.length, false], ['Last 24h', last24h.length, true], ['Channels', channels.length, false]].map(
                ([label, value, accent]) => (
                  <div key={label as string} className="flex items-center justify-between">
                    <span className="text-xs text-zinc-500">{label}</span>
                    <span className={`font-mono text-sm font-medium ${accent ? 'text-amber-400' : 'text-zinc-300'}`}>
                      {(value as number).toLocaleString()}
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
          <div>
            <p className="text-[10px] font-mono text-zinc-600 uppercase tracking-widest mb-2">Channels</p>
            <div className="space-y-0.5">
              {(['all', ...channels]).map((ch) => {
                const color = ch === 'all' ? '#71717a' : channelColor(ch)
                const count = ch === 'all' ? events.length : events.filter((e) => e.channel === ch).length
                const active = activeChannel === ch
                return (
                  <button key={ch} onClick={() => setActiveChannel(ch)}
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-left
                      transition-colors ${active ? 'bg-zinc-800' : 'hover:bg-zinc-900'}`}>
                    <span className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ background: active ? color : '#3f3f46' }} />
                      <span className={`font-mono text-xs ${active ? 'text-white' : 'text-zinc-400'}`}>{ch}</span>
                    </span>
                    <span className="font-mono text-[10px] text-zinc-600">{count}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </aside>

        {/* Main */}
        <main className="flex-1 flex flex-col overflow-hidden">
          <div className="border-b border-zinc-800 p-4 space-y-3">
            {activeProject && (
              <>
                <p className="text-[10px] font-mono text-zinc-600 uppercase tracking-widest">
                  Activity — last 24h ({last24h.length} events)
                </p>
                <ActivityChart events={last24h} />
              </>
            )}
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 text-sm">⌕</span>
              <input
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-8 pr-4 py-2 text-sm
                           outline-none focus:border-amber-500/60 transition-colors placeholder-zinc-600"
                placeholder="Search title, description, tags…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-white text-xs">
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {loading ? (
              <div className="flex items-center justify-center h-48 text-zinc-500 text-sm">Loading…</div>
            ) : !activeProject ? (
              <div className="flex flex-col items-center justify-center h-48 gap-3">
                <p className="text-zinc-400 text-sm">No project yet</p>
                <button onClick={() => setShowNewProject(true)}
                  className="px-4 py-2 text-sm rounded-lg bg-amber-500 text-black font-medium hover:bg-amber-400 transition-colors">
                  + New project
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48">
                <p className="text-zinc-400 text-sm">{events.length === 0 ? 'No events yet' : 'No results'}</p>
                <p className="text-zinc-600 text-xs mt-1">
                  {events.length === 0 ? 'Send your first event via the API' : 'Try a different search or filter'}
                </p>
              </div>
            ) : (
              filtered.map((e) => <EventCard key={e.id} event={e} isNew={newEventIds.has(e.id)} />)
            )}
          </div>
        </main>
      </div>

      {showNewProject && (
        <NewProjectModal
          onClose={() => setShowNewProject(false)}
          onCreated={(p) => { setProjects((prev) => [p, ...prev]); setActiveProject(p) }}
        />
      )}
    </div>
  )
}
