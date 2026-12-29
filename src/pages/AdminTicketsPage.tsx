import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mail,
  Send,
  AlertTriangle,
  MessageSquare,
  Info,
  Trash2,
  X,
  Eye,
  ExternalLink,
  CheckCheck,
  Clock,
  Server as ServerIcon,
  Folder,
  User as UserIcon,
} from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import { toast } from 'sonner'
import { AnimatedPage } from '../components/AnimatedPage'
import { FramerIn } from '../components/FramerIn'
import { LoadingSpinner } from '../components/FeedbackStates'
import { ConfirmationModal } from '../components/ConfirmationModal'
import { useAuth } from '../contexts/AuthContext'
import {
  useAdminMail,
  useAdminServers,
  useAdminProjects,
  useAdminUsers,
} from '../hooks/queries'
import {
  useDeleteMailMutation,
  useSendCustomMailMutation,
} from '../hooks/mutations'
import type { UserMail, UserMailType } from '../types'

type PanelFilter = 'all' | 'rejection' | 'contact' | 'server' | 'project'

function getTypeMeta(type: UserMail['type']) {
  switch (type) {
    case 'rejection':
      return {
        label: 'Rejection',
        badgeClass: 'bg-white/[0.04] text-white/70 border-white/10',
        iconClass: 'text-red-400',
        icon: AlertTriangle,
      }
    case 'status_update':
      return {
        label: 'Status Update',
        badgeClass: 'bg-white/[0.04] text-white/70 border-white/10',
        iconClass: 'text-orange-400',
        icon: Info,
      }
    default:
      return {
        label: 'Message',
        badgeClass: 'bg-white/[0.04] text-white/70 border-white/10',
        iconClass: 'text-blue-400',
        icon: MessageSquare,
      }
  }
}

export function AdminTicketsPage() {
  const { profile } = useAuth()
  const { data: mailList = [], isLoading } = useAdminMail()
  const { data: servers = [] } = useAdminServers()
  const { data: projects = [] } = useAdminProjects()
  const { data: users = [] } = useAdminUsers()
  const deleteMailMutation = useDeleteMailMutation()
  const sendCustomMailMutation = useSendCustomMailMutation()

  const [searchQuery, setSearchQuery] = useState('')
  const [filter, setFilter] = useState<PanelFilter>('all')
  const [viewingMail, setViewingMail] = useState<UserMail | null>(null)
  const [mailToDelete, setMailToDelete] = useState<UserMail | null>(null)

  // Compose modal state
  const [isComposeOpen, setIsComposeOpen] = useState(false)
  const [composeTargetMode, setComposeTargetMode] = useState<'server' | 'project' | 'user'>('server')
  const [selectedServerId, setSelectedServerId] = useState('')
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [composeSearch, setComposeSearch] = useState('')
  const [composeType, setComposeType] = useState<UserMailType>('contact')
  const [composeSubject, setComposeSubject] = useState('')
  const [composeMessage, setComposeMessage] = useState('')

  const filteredMail = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return mailList.filter((m) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'rejection'
            ? m.type === 'rejection'
            : filter === 'contact'
              ? m.type === 'contact' || m.type === 'status_update'
              : filter === 'server'
                ? m.listing_type === 'server'
                : m.listing_type === 'project'

      const matchesSearch =
        !q ||
        m.subject.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q) ||
        (m.listing_name?.toLowerCase().includes(q) ?? false) ||
        (m.recipient?.discord_username?.toLowerCase().includes(q) ?? false) ||
        (m.sender?.discord_username?.toLowerCase().includes(q) ?? false) ||
        (m.sender_name?.toLowerCase().includes(q) ?? false)

      return matchesFilter && matchesSearch
    })
  }, [mailList, filter, searchQuery])

  const stats = useMemo(() => {
    const rejections = mailList.filter((m) => m.type === 'rejection').length
    const unread = mailList.filter((m) => !m.is_read).length
    const messages = mailList.length - rejections
    return { total: mailList.length, rejections, messages, unread }
  }, [mailList])

  const resetCompose = () => {
    setSelectedServerId('')
    setSelectedProjectId('')
    setSelectedUserId('')
    setComposeSearch('')
    setComposeType('contact')
    setComposeSubject('')
    setComposeMessage('')
  }

  const composeSearchResults = useMemo(() => {
    const q = composeSearch.trim().toLowerCase()
    if (composeTargetMode === 'server') {
      return servers
        .filter((s) => !q || s.name.toLowerCase().includes(q) || (s.status?.toLowerCase().includes(q) ?? false))
        .slice(0, 25)
    }
    if (composeTargetMode === 'project') {
      return projects
        .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.status?.toLowerCase().includes(q) ?? false))
        .slice(0, 25)
    }
    return users
      .filter((u) => !q || (u.discord_username?.toLowerCase().includes(q) ?? false) || u.id.toLowerCase().includes(q))
      .slice(0, 25)
  }, [composeTargetMode, composeSearch, servers, projects, users])

  const selectedServerObj = useMemo(
    () => servers.find((s) => s.id === selectedServerId) || null,
    [servers, selectedServerId]
  )
  const selectedProjectObj = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  )
  const selectedUserObj = useMemo(
    () => users.find((u) => u.id === selectedUserId) || null,
    [users, selectedUserId]
  )

  const handleComposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || !composeSubject.trim() || !composeMessage.trim()) return

    try {
      if (composeTargetMode === 'server') {
        const srv = servers.find((s) => s.id === selectedServerId)
        if (!srv?.owner_id) {
          toast.error('Please select a server with a valid owner.')
          return
        }
        await sendCustomMailMutation.mutateAsync({
          recipientId: srv.owner_id,
          senderId: profile.id,
          senderName: profile.discord_username,
          type: composeType,
          subject: composeSubject.trim(),
          message: composeMessage.trim(),
          serverId: srv.id,
          listingName: srv.name,
          listingSlug: srv.slug,
          listingIconUrl: srv.icon_url,
          listingType: 'server',
        })
      } else if (composeTargetMode === 'project') {
        const prj = projects.find((p) => p.id === selectedProjectId)
        if (!prj?.owner_id) {
          toast.error('Please select a project with a valid owner.')
          return
        }
        await sendCustomMailMutation.mutateAsync({
          recipientId: prj.owner_id,
          senderId: profile.id,
          senderName: profile.discord_username,
          type: composeType,
          subject: composeSubject.trim(),
          message: composeMessage.trim(),
          projectId: prj.id,
          listingName: prj.name,
          listingSlug: prj.slug,
          listingIconUrl: prj.icon_url,
          listingType: 'project',
        })
      } else {
        if (!selectedUserId) {
          toast.error('Please select a recipient user.')
          return
        }
        await sendCustomMailMutation.mutateAsync({
          recipientId: selectedUserId,
          senderId: profile.id,
          senderName: profile.discord_username,
          type: composeType,
          subject: composeSubject.trim(),
          message: composeMessage.trim(),
        })
      }

      toast.success('Mail Sent', {
        description: 'Delivered to the user\'s in-app Mail inbox with a notification.',
      })
      resetCompose()
      setIsComposeOpen(false)
    } catch (err: any) {
      toast.error('Failed to send mail', { description: err.message })
    }
  }

  const handleDeleteConfirm = () => {
    if (!mailToDelete) return
    const id = mailToDelete.id
    deleteMailMutation.mutate(id, {
      onSuccess: () => {
        toast.success('Mail deleted')
        setMailToDelete(null)
        if (viewingMail?.id === id) setViewingMail(null)
      },
      onError: (err: any) => {
        toast.error('Delete Failed', { description: err.message })
      },
    })
  }

  const getListingUrl = (item: UserMail) => {
    if (!item.listing_slug && !item.server_id && !item.project_id) return null
    if (item.listing_type === 'project') {
      return `/projects/${item.listing_slug || item.project_id}`
    }
    return `/server/${item.listing_slug || item.server_id}`
  }

  if (isLoading) return <LoadingSpinner />

  return (
    <AnimatedPage>
      {/* Header */}
      <div className="mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <FramerIn>
          <h1 className="text-3xl font-pixel text-white mb-2">Mail Panel</h1>
          <p className="text-white/40 font-headline text-sm max-w-xl">
            Manage in-app mail sent to users, track rejection notices, and send status updates directly to listing owners.
          </p>
        </FramerIn>

        <FramerIn delay={0.1} className="flex flex-wrap items-center justify-end gap-3">
          <button
            onClick={() => setIsComposeOpen(true)}
            className="bg-[#206324] hover:bg-[#28792d] active:bg-[#1a521e] border-2 border-t-[#6be377]/50 border-l-[#6be377]/50 border-b-black/90 border-r-black/90 text-white px-4 py-2.5 rounded-none font-pixel uppercase tracking-wider text-[10px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none flex items-center justify-center gap-2 transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
          >
            <Send className="w-3.5 h-3.5" />
            Compose Mail
          </button>
        </FramerIn>
      </div>

      {/* Stats Row */}
      <FramerIn delay={0.12} className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Sent', value: stats.total, color: 'text-white' },
          { label: 'Rejections', value: stats.rejections, color: 'text-red-400' },
          { label: 'Staff Messages', value: stats.messages, color: 'text-blue-400' },
          { label: 'Unread by Owner', value: stats.unread, color: 'text-realm-green' },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white/[0.02] backdrop-blur-xl border border-white/10 px-5 py-4 rounded-2xl"
          >
            <div className={`font-pixel text-2xl leading-none mb-1.5 ${s.color}`}>
              {s.value}
            </div>
            <div className="text-[10px] font-headline text-white/40 uppercase font-bold tracking-widest">
              {s.label}
            </div>
          </div>
        ))}
      </FramerIn>

      {/* Search & Filters */}
      <FramerIn delay={0.15} className="mb-6 flex flex-wrap gap-4 items-center">
        <div className="flex-1 relative min-w-[220px]">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-base text-white/20">
            search
          </span>
          <input
            type="text"
            placeholder="Search recipient, listing, subject, or message..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white/[0.02] backdrop-blur-xl border border-white/10 rounded-xl pl-11 pr-4 py-2.5 text-sm text-white placeholder:text-white/20 focus:border-realm-green transition-all outline-none"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-white/20 hover:text-white"
            >
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-white/[0.02] backdrop-blur-xl border border-white/10 p-1.5 rounded-xl">
          {([
            { id: 'all', label: 'All' },
            { id: 'rejection', label: 'Rejections' },
            { id: 'contact', label: 'Messages' },
            { id: 'server', label: 'Servers' },
            { id: 'project', label: 'Projects' },
          ] as { id: PanelFilter; label: string }[]).map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3.5 py-2 rounded-lg text-[10px] font-headline font-bold uppercase tracking-widest transition-all ${
                filter === f.id
                  ? 'bg-realm-green text-zinc-950 shadow-md'
                  : 'text-white/40 hover:text-white hover:bg-white/5'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </FramerIn>

      {/* Mail Log Table */}
      <FramerIn
        delay={0.2}
        className="bg-white/[0.02] backdrop-blur-2xl border border-white/10 rounded-2xl overflow-hidden min-h-[420px]"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left font-headline text-sm border-collapse">
            <thead>
              <tr className="bg-white/[0.02] border-b border-white/10 text-white/30 uppercase tracking-[0.2em] text-[10px] font-bold">
                <th className="px-6 py-4">Recipient & Listing</th>
                <th className="px-6 py-4">Type</th>
                <th className="px-6 py-4">Subject</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Sent</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.03]">
              {filteredMail.map((item) => {
                const meta = getTypeMeta(item.type)
                const TypeIcon = meta.icon

                return (
                  <tr
                    key={item.id}
                    onClick={() => setViewingMail(item)}
                    className="hover:bg-white/[0.03] transition-colors cursor-pointer group"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <div className="w-9 h-9 rounded-full bg-white/5 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                          {item.recipient?.discord_avatar ? (
                            <img
                              src={item.recipient.discord_avatar}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UserIcon className="w-4 h-4 text-white/30" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white/90 text-sm truncate">
                            {item.recipient?.discord_username || 'Unknown User'}
                          </div>
                          {item.listing_name ? (
                            <div className="flex items-center gap-1 text-[11px] text-white/40 truncate">
                              {item.listing_type === 'project' ? (
                                <Folder className="w-3 h-3 shrink-0" />
                              ) : (
                                <ServerIcon className="w-3 h-3 shrink-0" />
                              )}
                              <span className="truncate">{item.listing_name}</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-white/25 italic">Direct message</span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border ${meta.badgeClass}`}
                      >
                        <TypeIcon className={`w-3 h-3 ${meta.iconClass}`} />
                        {meta.label}
                      </span>
                    </td>

                    <td className="px-6 py-4 max-w-[280px]">
                      <div className="font-bold text-white/80 group-hover:text-white truncate">
                        {item.subject}
                      </div>
                      <div className="text-xs text-white/35 truncate mt-0.5">
                        {item.message}
                      </div>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      {item.is_read ? (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-realm-green"
                          title={
                            item.read_at
                              ? `Read ${format(new Date(item.read_at), 'MMM d, yyyy h:mm a')}`
                              : 'Read'
                          }
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Read
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-orange-400">
                          <Clock className="w-3.5 h-3.5" />
                          Unread
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-xs text-white/60">
                        {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                      </div>
                      <div className="text-[10px] text-white/30">
                        by {item.sender?.discord_username || item.sender_name || 'Staff'}
                      </div>
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setViewingMail(item)
                          }}
                          className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white border border-white/10 flex items-center justify-center transition-all"
                          title="View Mail"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setMailToDelete(item)
                          }}
                          className="w-9 h-9 rounded-lg bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white border border-red-500/20 flex items-center justify-center transition-all"
                          title="Delete Mail"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}

              {filteredMail.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center gap-2 text-white/25 italic font-headline">
                      <Mail className="w-8 h-8 opacity-50" />
                      <span>No mail messages found.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </FramerIn>

      {/* View Mail Modal */}
      {createPortal(
        <AnimatePresence>
          {viewingMail && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setViewingMail(null)}
                className="absolute inset-0 bg-black/80 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 16 }}
                className="relative w-full max-w-xl bg-zinc-950 border border-white/10 rounded-2xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col"
              >
                <div className="p-6 border-b border-white/5 bg-white/[0.02] flex items-start justify-between gap-4 shrink-0">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      {(() => {
                        const meta = getTypeMeta(viewingMail.type)
                        const Icon = meta.icon
                        return (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-headline font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border ${meta.badgeClass}`}
                          >
                            <Icon className={`w-3 h-3 ${meta.iconClass}`} />
                            {meta.label}
                          </span>
                        )
                      })()}
                    </div>
                    <h2 className="font-headline font-bold text-white text-lg">
                      {viewingMail.subject}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] font-headline font-bold uppercase tracking-wider ${
                        viewingMail.is_read ? 'text-realm-green' : 'text-orange-400'
                      }`}
                    >
                      {viewingMail.is_read ? 'Read' : 'Unread'}
                    </span>
                    <button
                      onClick={() => setViewingMail(null)}
                      className="p-2 rounded-full hover:bg-white/5 text-white/40 hover:text-white transition-all"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto flex-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-headline">
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
                      <p className="text-[10px] text-white/30 uppercase tracking-wider font-bold mb-1">
                        Recipient
                      </p>
                      <p className="text-white font-bold">
                        {viewingMail.recipient?.discord_username || 'Unknown User'}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5">
                      <p className="text-[10px] text-white/30 uppercase tracking-wider font-bold mb-1">
                        Sent By
                      </p>
                      <p className="text-white font-bold">
                        {viewingMail.sender?.discord_username || viewingMail.sender_name || 'Staff'}
                      </p>
                      <p className="text-[10px] text-white/35 mt-0.5">
                        {format(new Date(viewingMail.created_at), 'MMM d, yyyy · h:mm a')}
                      </p>
                    </div>
                  </div>

                  {viewingMail.listing_name && (
                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-zinc-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                          {viewingMail.listing_icon_url ? (
                            <img
                              src={viewingMail.listing_icon_url}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : viewingMail.listing_type === 'project' ? (
                            <Folder className="w-4 h-4 text-white/30" />
                          ) : (
                            <ServerIcon className="w-4 h-4 text-white/30" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[9px] text-white/35 uppercase font-bold tracking-widest">
                            {viewingMail.listing_type === 'project' ? 'Project' : 'Server'}
                          </p>
                          <p className="text-sm font-bold text-white truncate">
                            {viewingMail.listing_name}
                          </p>
                        </div>
                      </div>
                      {getListingUrl(viewingMail) && (
                        <Link
                          to={getListingUrl(viewingMail)!}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-realm-green hover:underline shrink-0"
                        >
                          View
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  )}

                  <div className="bg-black/30 border border-white/5 rounded-xl p-5">
                    <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                      {viewingMail.message}
                    </p>
                  </div>

                  {viewingMail.read_at && (
                    <p className="text-[11px] font-headline text-white/35">
                      Opened by recipient on {format(new Date(viewingMail.read_at), 'MMM d, yyyy · h:mm a')}
                    </p>
                  )}
                </div>

                <div className="p-4 border-t border-white/5 bg-black/20 flex justify-between shrink-0">
                  <button
                    onClick={() => setMailToDelete(viewingMail)}
                    className="px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white border border-red-500/20 font-headline font-bold text-[10px] uppercase tracking-wider transition-all"
                  >
                    Delete
                  </button>
                  <button
                    onClick={() => setViewingMail(null)}
                    className="px-5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white font-headline font-bold text-[10px] uppercase tracking-wider transition-all"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Compose Mail Modal */}
      {createPortal(
        <AnimatePresence>
          {isComposeOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsComposeOpen(false)}
                className="absolute inset-0 bg-black/80 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 16 }}
                className="relative w-full max-w-lg bg-zinc-950 border border-white/10 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
              >
                <div className="p-6 border-b border-white/5 bg-white/[0.02] flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-realm-green/10 text-realm-green">
                      <Mail className="w-5 h-5" />
                    </div>
                    <h2 className="font-pixel text-white text-base uppercase tracking-wider">
                      Compose Mail
                    </h2>
                  </div>
                  <button
                    onClick={() => setIsComposeOpen(false)}
                    className="p-2 rounded-full hover:bg-white/5 text-white/40 hover:text-white transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleComposeSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
                  {/* Target mode */}
                  <div className="space-y-2">
                    <label className="text-white/40 font-headline text-[10px] uppercase tracking-[0.2em] font-bold block">
                      Send Regarding
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { id: 'server', label: 'Server Owner' },
                        { id: 'project', label: 'Project Owner' },
                        { id: 'user', label: 'Direct User' },
                      ] as const).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setComposeTargetMode(m.id)
                            setComposeSearch('')
                          }}
                          className={`py-2.5 px-2 rounded-xl text-[10px] font-headline font-bold uppercase tracking-wider border transition-all ${
                            composeTargetMode === m.id
                              ? 'bg-realm-green/15 text-realm-green border-realm-green/40'
                              : 'bg-white/[0.02] text-white/40 border-white/10 hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Target selector with search */}
                  <div className="space-y-2">
                    <label className="text-white/40 font-headline text-[10px] uppercase tracking-[0.2em] font-bold block">
                      {composeTargetMode === 'server'
                        ? 'Select Server'
                        : composeTargetMode === 'project'
                          ? 'Select Project'
                          : 'Select User'}
                    </label>

                    {/* Selected item chip */}
                    {composeTargetMode === 'server' && selectedServerObj ? (
                      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-realm-green/10 border border-realm-green/30">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                            {selectedServerObj.icon_url ? (
                              <img src={selectedServerObj.icon_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <ServerIcon className="w-4 h-4 text-white/30" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{selectedServerObj.name}</p>
                            <p className="text-[10px] text-white/50 uppercase tracking-wider">{selectedServerObj.status}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedServerId('')}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors"
                          title="Change server"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : composeTargetMode === 'project' && selectedProjectObj ? (
                      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-realm-green/10 border border-realm-green/30">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                            {selectedProjectObj.icon_url ? (
                              <img src={selectedProjectObj.icon_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Folder className="w-4 h-4 text-white/30" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{selectedProjectObj.name}</p>
                            <p className="text-[10px] text-white/50 uppercase tracking-wider">{selectedProjectObj.status}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedProjectId('')}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors"
                          title="Change project"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : composeTargetMode === 'user' && selectedUserObj ? (
                      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-realm-green/10 border border-realm-green/30">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-zinc-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                            {selectedUserObj.discord_avatar ? (
                              <img src={selectedUserObj.discord_avatar} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <UserIcon className="w-4 h-4 text-white/30" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{selectedUserObj.discord_username || selectedUserObj.id}</p>
                            <p className="text-[10px] text-white/50 uppercase tracking-wider">{selectedUserObj.role}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedUserId('')}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors"
                          title="Change user"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="relative">
                          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-white/25 pointer-events-none">
                            search
                          </span>
                          <input
                            type="text"
                            value={composeSearch}
                            onChange={(e) => setComposeSearch(e.target.value)}
                            placeholder={
                              composeTargetMode === 'server'
                                ? 'Search servers by name or status...'
                                : composeTargetMode === 'project'
                                  ? 'Search projects by name or status...'
                                  : 'Search users by Discord username...'
                            }
                            className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/25 outline-none focus:border-realm-green"
                          />
                        </div>

                        <div className="max-h-48 overflow-y-auto bg-zinc-900/70 border border-white/10 rounded-xl divide-y divide-white/[0.04] scrollbar-thin">
                          {composeSearchResults.length === 0 ? (
                            <div className="p-4 text-center text-xs text-white/30 font-headline">
                              No matches found.
                            </div>
                          ) : composeTargetMode === 'server' ? (
                            (composeSearchResults as typeof servers).map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  setSelectedServerId(s.id)
                                  setComposeSearch('')
                                }}
                                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/5 text-left transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-md bg-zinc-950 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                                    {s.icon_url ? (
                                      <img src={s.icon_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      <ServerIcon className="w-3.5 h-3.5 text-white/30" />
                                    )}
                                  </div>
                                  <span className="text-sm text-white/90 truncate">{s.name}</span>
                                </div>
                                <span className="text-[10px] text-white/35 uppercase tracking-wider shrink-0">
                                  {s.status}
                                </span>
                              </button>
                            ))
                          ) : composeTargetMode === 'project' ? (
                            (composeSearchResults as typeof projects).map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setSelectedProjectId(p.id)
                                  setComposeSearch('')
                                }}
                                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/5 text-left transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-md bg-zinc-950 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                                    {p.icon_url ? (
                                      <img src={p.icon_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      <Folder className="w-3.5 h-3.5 text-white/30" />
                                    )}
                                  </div>
                                  <span className="text-sm text-white/90 truncate">{p.name}</span>
                                </div>
                                <span className="text-[10px] text-white/35 uppercase tracking-wider shrink-0">
                                  {p.status}
                                </span>
                              </button>
                            ))
                          ) : (
                            (composeSearchResults as typeof users).map((u) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => {
                                  setSelectedUserId(u.id)
                                  setComposeSearch('')
                                }}
                                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/5 text-left transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-full bg-zinc-950 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                                    {u.discord_avatar ? (
                                      <img src={u.discord_avatar} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      <UserIcon className="w-3.5 h-3.5 text-white/30" />
                                    )}
                                  </div>
                                  <span className="text-sm text-white/90 truncate">{u.discord_username || u.id}</span>
                                </div>
                                <span className="text-[10px] text-white/35 uppercase tracking-wider shrink-0">
                                  {u.role}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Message type */}
                  <div className="space-y-2">
                    <label className="text-white/40 font-headline text-[10px] uppercase tracking-[0.2em] font-bold block">
                      Message Type
                    </label>
                    <select
                      value={composeType}
                      onChange={(e) => setComposeType(e.target.value as UserMailType)}
                      className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-realm-green"
                    >
                      <option value="contact">Staff Message</option>
                      <option value="status_update">Status Update</option>
                      <option value="rejection">Rejection Notice</option>
                    </select>
                  </div>

                  {/* Subject */}
                  <div className="space-y-2">
                    <label className="text-white/40 font-headline text-[10px] uppercase tracking-[0.2em] font-bold block">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={composeSubject}
                      onChange={(e) => setComposeSubject(e.target.value)}
                      required
                      placeholder="Brief summary..."
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-realm-green outline-none"
                    />
                  </div>

                  {/* Message */}
                  <div className="space-y-2">
                    <label className="text-white/40 font-headline text-[10px] uppercase tracking-[0.2em] font-bold block">
                      Message
                    </label>
                    <textarea
                      value={composeMessage}
                      onChange={(e) => setComposeMessage(e.target.value)}
                      required
                      placeholder="Write your message to the user..."
                      className="w-full h-36 bg-white/5 border border-white/10 rounded-xl p-4 text-sm text-white placeholder:text-white/25 focus:border-realm-green outline-none resize-none"
                    />
                  </div>

                  <p className="text-[11px] font-headline text-white/40 bg-white/[0.03] border border-white/10 rounded-xl p-3">
                    Delivered directly to the recipient's in-app Mail inbox with a notification.
                  </p>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsComposeOpen(false)}
                      className="flex-1 py-3 rounded-xl font-headline font-bold text-white/40 hover:text-white hover:bg-white/5 text-[10px] uppercase tracking-widest transition-all"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={sendCustomMailMutation.isPending || !composeSubject.trim() || !composeMessage.trim()}
                      className="flex-[2] py-3 rounded-xl bg-realm-green hover:bg-[#85fc7e] text-zinc-950 font-headline font-bold text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sendCustomMailMutation.isPending ? 'Sending...' : 'Send Mail'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <ConfirmationModal
        isOpen={!!mailToDelete}
        onClose={() => setMailToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Mail Record"
        message={`Delete "${mailToDelete?.subject}"? This will also remove it from the recipient's Mail inbox.`}
        confirmLabel="Delete"
        isDangerous
        isLoading={deleteMailMutation.isPending}
      />
    </AnimatedPage>
  )
}
