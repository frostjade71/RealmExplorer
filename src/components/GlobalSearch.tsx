import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, Loader2, Globe, Package, Users, SearchX, ArrowUpRight } from 'lucide-react'
import {
  useGlobalSearch,
  type GlobalSearchProject,
  type GlobalSearchServer,
  type GlobalSearchUser,
} from '../hooks/queries'
import { DiscordAvatar } from './DiscordAvatar'
import { slugify } from '../lib/urlUtils'

interface GlobalSearchBarProps {
  isOpen: boolean
  onClose: () => void
}

type FlatResult =
  | { kind: 'server'; key: string; to: string; item: GlobalSearchServer }
  | { kind: 'project'; key: string; to: string; item: GlobalSearchProject }
  | { kind: 'user'; key: string; to: string; item: GlobalSearchUser }

function ResultThumb({
  src,
  alt,
  fallback,
}: {
  src: string | null
  alt: string
  fallback: React.ReactNode
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (!src || failedSrc === src) {
    return (
      <div className="w-9 h-9 rounded-none bg-zinc-900 border border-[#101010] flex items-center justify-center shrink-0">
        {fallback}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src)}
      className="w-9 h-9 rounded-none object-cover bg-zinc-900 border border-[#101010] shrink-0"
    />
  )
}

function formatCompact(value: number | null | undefined) {
  const n = value ?? 0
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function formatCategory(value: string | null | undefined) {
  if (!value) return ''
  return value.replace(/_/g, ' ')
}

function GlobalSearchPanel({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const location = useLocation()
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounceRef = useRef<number | null>(null)
  const prevPathnameRef = useRef(location.pathname)

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)

  const trimmedQuery = query.trim()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 60)
    return () => {
      window.clearTimeout(timer)
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (prevPathnameRef.current !== location.pathname) {
      prevPathnameRef.current = location.pathname
      onClose()
    }
  }, [location.pathname, onClose])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  const handleQueryChange = (value: string) => {
    setQuery(value)
    setActiveIndex(-1)

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
      debounceRef.current = null
    }

    const nextTrimmed = value.trim()
    if (!nextTrimmed) {
      setDebouncedQuery('')
      return
    }

    debounceRef.current = window.setTimeout(() => {
      setDebouncedQuery(nextTrimmed)
    }, 150)
  }

  const { data, isLoading, isFetching, isError } = useGlobalSearch(debouncedQuery)

  const { servers, projects, users, flatResults } = useMemo(() => {
    const nextServers = data?.servers ?? []
    const nextProjects = data?.projects ?? []
    const nextUsers = data?.users ?? []
    const list: FlatResult[] = [
      ...nextServers.map((s) => ({
        kind: 'server' as const,
        key: `server-${s.id}`,
        to: `/server/${s.slug || slugify(s.name)}`,
        item: s,
      })),
      ...nextProjects.map((p) => ({
        kind: 'project' as const,
        key: `project-${p.id}`,
        to: `/projects/${p.slug || slugify(p.name)}`,
        item: p,
      })),
      ...nextUsers.map((u) => ({
        kind: 'user' as const,
        key: `user-${u.id}`,
        to: `/profile/${encodeURIComponent(u.discord_username)}`,
        item: u,
      })),
    ]
    return {
      servers: nextServers,
      projects: nextProjects,
      users: nextUsers,
      flatResults: list,
    }
  }, [data])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
      return
    }
    if (e.key === 'ArrowDown' && flatResults.length > 0) {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % flatResults.length)
      return
    }
    if (e.key === 'ArrowUp' && flatResults.length > 0) {
      e.preventDefault()
      setActiveIndex((prev) => (prev <= 0 ? flatResults.length - 1 : prev - 1))
      return
    }
    if (e.key === 'Enter' && activeIndex >= 0 && flatResults[activeIndex]) {
      e.preventDefault()
      navigate(flatResults[activeIndex].to)
      onClose()
    }
  }

  const showDropdown = trimmedQuery.length > 0
  const isWaitingForFirstResult =
    trimmedQuery.length > 0 && (!data || (debouncedQuery !== trimmedQuery && isLoading))
  const totalResults = servers.length + projects.length + users.length
  const isSearching = trimmedQuery.length > 0 && (debouncedQuery !== trimmedQuery || isFetching)

  const serverOffset = 0
  const projectOffset = servers.length
  const userOffset = servers.length + projects.length

  return (
    <div ref={containerRef} className="relative w-full pointer-events-auto">
      <div className="relative flex items-center gap-2 h-10 px-2.5 rounded-none bg-[#121314]/95 border-2 border-t-black/90 border-l-black/90 border-b-white/20 border-r-white/20 focus-within:border-[#4EC44E] shadow-[2px_2px_0_rgba(0,0,0,0.65)] backdrop-blur-sm transition-colors">
        <Search
          className={`w-4 h-4 shrink-0 transition-colors ${
            trimmedQuery ? 'text-realm-green' : 'text-white/55'
          }`}
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search..."
          autoComplete="off"
          spellCheck={false}
          aria-label="Search servers, projects, and users"
          className="flex-1 min-w-0 bg-transparent text-white text-xs font-mojangles tracking-wide placeholder:text-white/35 focus:outline-none"
        />
        {isSearching && (
          <Loader2 className="w-3.5 h-3.5 shrink-0 text-realm-green/80 animate-spin" />
        )}
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onClose}
          aria-label="Close search"
          className="w-5 h-5 bg-[#212223] hover:bg-[#2c2d2e] border border-[#101010] border-t-white/30 border-l-white/30 border-b-black/80 border-r-black/80 text-white/70 hover:text-white shadow-[1px_1px_0_rgba(0,0,0,0.5)] active:translate-y-0.5 flex items-center justify-center transition-all shrink-0"
        >
          <X className="w-3 h-3" />
        </motion.button>
      </div>

      <AnimatePresence>
        {showDropdown && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="listbox"
            aria-label="Search results"
            className="fixed left-4 right-4 top-[72px] sm:left-auto sm:right-5 sm:w-[360px] md:absolute md:left-auto md:right-0 md:top-full md:mt-3 md:w-[380px] rounded-none bg-[#212223]/95 backdrop-blur-xl border-2 border-[#101010] shadow-[4px_4px_0_rgba(0,0,0,0.65)] overflow-hidden z-[60]"
          >
            <div className="absolute inset-0 border-t-2 border-l-2 border-white/10 pointer-events-none z-10" />
            <div
              className={`relative max-h-[min(70vh,460px)] overflow-y-auto transition-opacity duration-150 ${
                isFetching && data ? 'opacity-75' : 'opacity-100'
              }`}
            >
              {isWaitingForFirstResult && !data ? (
                <div className="p-3 space-y-2">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-3 p-2 rounded-none bg-black/25 border border-white/5 animate-pulse"
                    >
                      <div className="w-9 h-9 rounded-none bg-white/10 shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-2/5 bg-white/10" />
                        <div className="h-2.5 w-1/4 bg-white/5" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : isError && totalResults === 0 ? (
                <div className="py-10 px-6 text-center">
                  <SearchX className="w-8 h-8 text-red-400/60 mx-auto mb-2" />
                  <p className="text-xs text-white/70 font-mojangles">
                    Something went wrong while searching. Please try again.
                  </p>
                </div>
              ) : totalResults === 0 && !isSearching ? (
                <div className="py-10 px-6 text-center">
                  <div className="w-11 h-11 rounded-none bg-black/30 border border-[#101010] flex items-center justify-center mx-auto mb-3">
                    <SearchX className="w-5 h-5 text-white/25" />
                  </div>
                  <p className="text-xs font-pixel uppercase text-white/80 tracking-wide">No results found</p>
                  <p className="text-[11px] font-mojangles text-white/40 mt-1.5 truncate">
                    Nothing matched &ldquo;{trimmedQuery}&rdquo;
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-black/40">
                  {servers.length > 0 && (
                    <div className="p-2">
                      <div className="flex items-center justify-between px-2 py-1.5">
                        <span className="flex items-center gap-1.5 text-[10px] font-mojangles uppercase tracking-wider text-white">
                          <Globe className="w-3 h-3 text-white" />
                          Servers
                        </span>
                        <span className="text-[10px] font-mono text-white/40">
                          {servers.length}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {servers.map((server, idx) => {
                          const flatIdx = serverOffset + idx
                          const isSelected = activeIndex === flatIdx
                          return (
                            <Link
                              key={server.id}
                              to={`/server/${server.slug || slugify(server.name)}`}
                              role="option"
                              aria-selected={isSelected}
                              onClick={onClose}
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              className={`flex items-center gap-3 px-2.5 py-2 rounded-none transition-colors group ${
                                isSelected ? 'bg-white/10' : 'hover:bg-white/[0.06]'
                              }`}
                            >
                              <ResultThumb
                                src={server.icon_url}
                                alt={server.name}
                                fallback={<Globe className="w-4 h-4 text-realm-green/70" />}
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-mojangles text-white truncate">
                                  {server.name}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-white/45 capitalize">
                                  <span className="text-realm-green/80">{server.type}</span>
                                  {server.category && (
                                    <>
                                      <span>•</span>
                                      <span className="truncate">{formatCategory(server.category)}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <ArrowUpRight className="w-3.5 h-3.5 text-white/25 group-hover:text-realm-green transition-colors shrink-0" />
                            </Link>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {projects.length > 0 && (
                    <div className="p-2">
                      <div className="flex items-center justify-between px-2 py-1.5">
                        <span className="flex items-center gap-1.5 text-[10px] font-mojangles uppercase tracking-wider text-white">
                          <Package className="w-3 h-3 text-white" />
                          Projects
                        </span>
                        <span className="text-[10px] font-mono text-white/40">
                          {projects.length}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {projects.map((project, idx) => {
                          const flatIdx = projectOffset + idx
                          const isSelected = activeIndex === flatIdx
                          return (
                            <Link
                              key={project.id}
                              to={`/projects/${project.slug || slugify(project.name)}`}
                              role="option"
                              aria-selected={isSelected}
                              onClick={onClose}
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              className={`flex items-center gap-3 px-2.5 py-2 rounded-none transition-colors group ${
                                isSelected ? 'bg-white/10' : 'hover:bg-white/[0.06]'
                              }`}
                            >
                              <ResultThumb
                                src={project.icon_url}
                                alt={project.name}
                                fallback={<Package className="w-4 h-4 text-[#3B81F5]/80" />}
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-mojangles text-white truncate">
                                  {project.name}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-white/45 capitalize">
                                  <span className="text-[#5b9bff]/80">{project.type}</span>
                                  {project.category && (
                                    <>
                                      <span>•</span>
                                      <span className="truncate">{formatCategory(project.category)}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] font-mono text-white/40">
                                  {formatCompact(project.downloads)} dl
                                </span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-white/25 group-hover:text-[#5b9bff] transition-colors" />
                              </div>
                            </Link>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {users.length > 0 && (
                    <div className="p-2">
                      <div className="flex items-center justify-between px-2 py-1.5">
                        <span className="flex items-center gap-1.5 text-[10px] font-mojangles uppercase tracking-wider text-white">
                          <Users className="w-3 h-3 text-white" />
                          Users
                        </span>
                        <span className="text-[10px] font-mono text-white/40">
                          {users.length}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {users.map((u, idx) => {
                          const flatIdx = userOffset + idx
                          const isSelected = activeIndex === flatIdx
                          return (
                            <Link
                              key={u.id}
                              to={`/profile/${encodeURIComponent(u.discord_username)}`}
                              role="option"
                              aria-selected={isSelected}
                              onClick={onClose}
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              className={`flex items-center gap-3 px-2.5 py-2 rounded-none transition-colors group ${
                                isSelected ? 'bg-white/10' : 'hover:bg-white/[0.06]'
                              }`}
                            >
                              <DiscordAvatar
                                src={u.discord_avatar}
                                decorationUrl={u.discord_avatar_decoration}
                                alt={u.discord_username}
                                sizeClassName="w-9 h-9"
                                avatarClassName="rounded-none bg-zinc-900 border border-[#101010]"
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-mojangles text-white truncate">
                                  {u.discord_username}
                                </p>
                                <p className="text-[10px] text-white/40 mt-0.5 font-mojangles">Profile</p>
                              </div>
                              <ArrowUpRight className="w-3.5 h-3.5 text-white/25 group-hover:text-realm-green transition-colors shrink-0" />
                            </Link>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {totalResults > 0 && (
              <div className="relative px-3 py-2 bg-black/35 border-t border-black/50 flex items-center justify-between text-[9px] text-white/35 font-mojangles">
                <span>↑↓ navigate • ↵ open</span>
                <span>ESC to close</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function GlobalSearchBar({ isOpen, onClose }: GlobalSearchBarProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="global-search-bar"
          initial={{ opacity: 0, scaleX: 0.85, x: 16 }}
          animate={{ opacity: 1, scaleX: 1, x: 0 }}
          exit={{ opacity: 0, scaleX: 0.85, x: 16 }}
          transition={{ type: 'spring', stiffness: 400, damping: 34 }}
          style={{ transformOrigin: 'right center' }}
          className="absolute right-5 md:right-8 w-[205px] sm:w-[240px] md:w-[260px] inset-y-0 flex items-center z-0 md:z-30 pointer-events-none"
        >
          <GlobalSearchPanel onClose={onClose} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
