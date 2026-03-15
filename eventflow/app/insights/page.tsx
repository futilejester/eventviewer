'use client'

import { useEffect, useState, useCallback } from 'react'
import { supabase, type Insight, type Project } from '@/lib/supabase'
import Link from 'next/link'

const REFRESH_INTERVAL = 15 // seconds

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

// Try to detect if a value looks numeric so we can right-align it
function parseDisplayValue(raw: string): { prefix: string; number: string; suffix: string } | null {
  const cleaned = raw.trim()
  // Matches things like "$12,450", "342", "98.6%", "£1,234.56", "4.2k"
  const m = cleaned.match(/^([£$€¥]?)([0-9,]+\.?[0-9]*)([%kKmMbB]?)$/)
  if (!m) return null
  return { prefix: m[1], number: m[2], suffix: m[3] }
}

function InsightCard({ insight, isUpdated }: { insight: Insight; isUpdated: boolean }) {
  const parsed = parseDisplayValue(insight.value)

  return (
    <div
      className={`relative flex flex-col justify-between p-5 rounded-xl border transition-all duration-300
        ${isUpdated
          ? 'border-amber-500/50 bg-amber-500/5 shadow-lg shadow-amber-500/5'
          : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900'
        }`}
    >
      {/* Updated flash badge */}
      {isUpdated && (
        <span className="absolute top-3 right-3 font-mono text-[9px] px-1.5 py-0.5 rounded
                         bg-amber-500/20 text-amber-400 border border-amber-500/30 tracking-wider">
          UPDATED
        </span>
      )}

      {/* Title */}
      <p className="text-xs font-mono text-zinc-500 uppercase tracking-widest leading-relaxed pr-16">
        {insight.title}
      </p>

      {/* Value */}
      <div className="mt-3">
        {parsed ? (
          <div className="flex items-baseline gap-0.5">
            {parsed.prefix && (
              <span className="text-xl font-semibold text-zinc-400">{parsed.prefix}</span>
            )}
            <span className="text-4xl font-bold tracking-tight text-white leading-none">
              {parsed.number}
            </span>
            {parsed.suffix && (
              <span className="text-xl font-semibold text-zinc-400 ml-0.5">{parsed.suffix}</span>
            )}
          </div>
        ) : (
          <p className="text-2xl font-bold text-white leading-tight break-words">
            {insight.value}
          </p>
        )}
      </div>

      {/* Updated at */}
      <p className="mt-3 text-[10px] font-mono text-zinc-600">
        updated {timeAgo(insight.updated_at)}
      </p>
    </div>
  )
}

function CountdownRing({ seconds, total }: { seconds: number; total: number }) {
  const r = 8
  const circ = 2 * Math.PI * r
  const progress = (seconds / total) * circ
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" className="rotate-[-90deg]">
      <circle cx="12" cy="12" r={r} fill="none" stroke="#27272a" strokeWidth="2" />
      <circle
        cx="12" cy="12" r={r} fill="none"
        stroke="#f59e0b" strokeWidth="2"
        strokeDasharray={`${progress} ${circ}`}
        strokeLinecap="round"
        style={{ transition: 'stroke-dasharray 1s linear' }}
      />
    </svg>
  )
}

export default function InsightsPage() {
  const [projects, setProjects]           = useState<Project[]>([])
  const [activeProject, setActiveProject] = useState<Project | null>(null)
  const [insights, setInsights]           = useState<Insight[]>([])
  const [updatedIds, setUpdatedIds]       = useState<Set<string>>(new Set())
  const [loading, setLoading]             = useState(true)
  const [countdown, setCountdown]         = useState(REFRESH_INTERVAL)
  const [showApiKey, setShowApiKey]       = useState(false)
  const [lastRefresh, setLastRefresh]     = useState<Date | null>(null)

  // ── Load projects ──────────────────────────────────────────────────────────
  useEffect(() => {
    fetch('/api/projects').then((r) => r.json()).then((d) => {
      const list: Project[] = d.projects ?? []
      setProjects(list)
      if (list.length > 0) setActiveProject(list[0])
      setLoading(false)
    })
  }, [])

  // ── Load insights ──────────────────────────────────────────────────────────
  const loadInsights = useCallback(async (projectId: string) => {
    const { data } = await supabase
      .from('insights')
      .select('*')
      .eq('project_id', projectId)
      .order('updated_at', { ascending: false })
    if (data) {
      setInsights(data as Insight[])
      setLastRefresh(new Date())
    }
  }, [])

  useEffect(() => {
    if (!activeProject) return
    setInsights([])
    loadInsights(activeProject.id)
  }, [activeProject, loadInsights])

  // ── Real-time subscription ─────────────────────────────────────────────────
  useEffect(() => {
    if (!activeProject) return

    const channel = supabase
      .channel(`insights:${activeProject.id}`)
      .on('postgres_changes', {
        event: '*', // INSERT and UPDATE
        schema: 'public',
        table: 'insights',
        filter: `project_id=eq.${activeProject.id}`,
      }, (payload) => {
        const updated = payload.new as Insight

        setInsights((prev) => {
          const exists = prev.find((i) => i.id === updated.id)
          if (exists) {
            return prev.map((i) => i.id === updated.id ? updated : i)
          }
          return [updated, ...prev]
        })

        // Flash the card
        setUpdatedIds((prev) => new Set(prev).add(updated.id))
        setTimeout(() => {
          setUpdatedIds((prev) => { const n = new Set(prev); n.delete(updated.id); return n })
        }, 3000)

        setLastRefresh(new Date())
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [activeProject])

  // ── 15-second auto-refresh countdown ──────────────────────────────────────
  useEffect(() => {
    if (!activeProject) return

    const tick = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          loadInsights(activeProject.id)
          return REFRESH_INTERVAL
        }
        return c - 1
      })
    }, 1000)

    return () => clearInterval(tick)
  }, [activeProject, loadInsights])

  // Reset countdown when project changes
  useEffect(() => { setCountdown(REFRESH_INTERVAL) }, [activeProject])

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#09090b' }}>
      {/* Header — same as feed page */}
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
        <div className="flex items-center gap-4">
          {activeProject && (
            <button onClick={() => setShowApiKey(!showApiKey)}
              className="font-mono text-xs px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800
                         hover:border-amber-500/40 text-zinc-400 hover:text-amber-400 transition-colors">
              {showApiKey ? activeProject.api_key : 'ef_••••••••••••••••'}
            </button>
          )}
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
              ${href === '/insights'
                ? 'text-white border-amber-500'
                : 'text-zinc-500 hover:text-zinc-300 border-transparent hover:border-zinc-700'
              }`}>
            {label}
          </Link>
        ))}
      </nav>

      {/* Main */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="border-b border-zinc-800 px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold">KPI Insights</h1>
            <span className="font-mono text-xs text-zinc-600">
              {insights.length} metric{insights.length !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {lastRefresh && (
              <span className="font-mono text-[10px] text-zinc-600">
                refreshed {timeAgo(lastRefresh.toISOString())}
              </span>
            )}
            <div className="flex items-center gap-1.5">
              <CountdownRing seconds={countdown} total={REFRESH_INTERVAL} />
              <span className="font-mono text-[10px] text-zinc-500">
                {countdown}s
              </span>
            </div>
            <button
              onClick={() => activeProject && loadInsights(activeProject.id)}
              className="font-mono text-[10px] px-2.5 py-1.5 rounded-lg bg-zinc-900 border
                         border-zinc-800 hover:border-zinc-600 text-zinc-500 hover:text-white transition-colors"
            >
              ↺ refresh
            </button>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <EmptyState message="Loading…" />
          ) : !activeProject ? (
            <EmptyState message="No project selected" sub="Create a project on the Feed page first" />
          ) : insights.length === 0 ? (
            <EmptyState
              message="No insights yet"
              sub="Send your first insight via the API"
              code={activeProject
                ? `curl -X POST ${typeof window !== 'undefined' ? window.location.origin : 'https://your-app.vercel.app'}/api/insights \\
  -H "X-Api-Key: ${activeProject.api_key}" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Total Revenue","value":"$12,450"}'`
                : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {insights.map((insight) => (
                <InsightCard
                  key={insight.id}
                  insight={insight}
                  isUpdated={updatedIds.has(insight.id)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* API hint footer */}
      {activeProject && insights.length > 0 && (
        <footer className="border-t border-zinc-800 px-6 py-2">
          <p className="font-mono text-[11px] text-zinc-600 truncate">
            <span className="text-zinc-500">POST /api/insights</span>
            {'  —  '}
            same title = update value, new title = new card
          </p>
        </footer>
      )}
    </div>
  )
}

function EmptyState({ message, sub, code }: { message: string; sub?: string; code?: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-64 text-center gap-3">
      <p className="text-zinc-400 text-sm">{message}</p>
      {sub && <p className="text-zinc-600 text-xs">{sub}</p>}
      {code && (
        <pre className="mt-2 text-left font-mono text-[11px] bg-zinc-900 border border-zinc-800
                        rounded-lg p-4 text-zinc-400 max-w-xl w-full overflow-x-auto leading-relaxed">
          {code}
        </pre>
      )}
    </div>
  )
}
