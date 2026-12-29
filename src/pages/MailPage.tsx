import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mail,
  MailOpen,
  AlertTriangle,
  MessageSquare,
  Info,
  Trash2,
  ArrowLeft,
  ExternalLink,
  Pencil,
  Search,
  Inbox,
  Server as ServerIcon,
  Folder,
  Shield,
} from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import { toast } from 'sonner'
import { useAuth } from '../contexts/AuthContext'
import { useUserMail, useNotifications } from '../hooks/queries'
import {
  useMarkMailReadMutation,
  useDeleteMailMutation,
  useMarkNotificationReadMutation,
} from '../hooks/mutations'
import { AnimatedPage } from '../components/AnimatedPage'
import { FramerIn } from '../components/FramerIn'
import { LoadingSpinner } from '../components/FeedbackStates'
import { ConfirmationModal } from '../components/ConfirmationModal'
import { MetaTags } from '../components/MetaTags'
import type { UserMail } from '../types'

type MailFilter = 'all' | 'unread' | 'rejection' | 'contact'

function getMailTypeMeta(type: UserMail['type']) {
  switch (type) {
    case 'rejection':
      return {
        label: 'Rejected',
        badgeClass: 'bg-[#5a1d1d]/80 text-red-200 border-t-red-400/40 border-l-red-400/40 border-b-[#101010] border-r-[#101010]',
        iconClass: 'bg-[#5a1d1d] border-2 border-t-red-400/40 border-l-red-400/40 border-b-[#101010] border-r-[#101010] text-red-200',
        icon: AlertTriangle,
      }
    case 'status_update':
      return {
        label: 'Status Update',
        badgeClass: 'bg-[#5c3a14]/80 text-amber-200 border-t-amber-400/40 border-l-amber-400/40 border-b-[#101010] border-r-[#101010]',
        iconClass: 'bg-[#5c3a14] border-2 border-t-amber-400/40 border-l-amber-400/40 border-b-[#101010] border-r-[#101010] text-amber-200',
        icon: Info,
      }
    default:
      return {
        label: 'Staff Message',
        badgeClass: 'bg-[#1d3a5a]/80 text-blue-200 border-t-blue-400/40 border-l-blue-400/40 border-b-[#101010] border-r-[#101010]',
        iconClass: 'bg-[#1d3a5a] border-2 border-t-blue-400/40 border-l-blue-400/40 border-b-[#101010] border-r-[#101010] text-blue-200',
        icon: MessageSquare,
      }
  }
}

export function MailPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: mail = [], isLoading } = useUserMail(user?.id)
  const { data: notifications = [] } = useNotifications(user?.id)
  const markReadMutation = useMarkMailReadMutation()
  const deleteMailMutation = useDeleteMailMutation()
  const markNotificationReadMutation = useMarkNotificationReadMutation()

  const [filter, setFilter] = useState<MailFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('message'))
  const [mailToDelete, setMailToDelete] = useState<UserMail | null>(null)
  const autoMarkedMailRef = useRef<string | null>(null)

  const unreadCount = useMemo(() => mail.filter((m) => !m.is_read).length, [mail])

  const filteredMail = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return mail.filter((m) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'unread'
            ? !m.is_read
            : filter === 'rejection'
              ? m.type === 'rejection'
              : m.type === 'contact' || m.type === 'status_update'

      const matchesSearch =
        !q ||
        m.subject.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q) ||
        (m.listing_name?.toLowerCase().includes(q) ?? false) ||
        (m.sender_name?.toLowerCase().includes(q) ?? false)

      return matchesFilter && matchesSearch
    })
  }, [mail, filter, searchQuery])

  const selectedMail = useMemo(
    () => mail.find((m) => m.id === selectedId) || null,
    [mail, selectedId]
  )

  // Sync deep-link query param ?message=<id>
  useEffect(() => {
    const paramId = searchParams.get('message')
    if (paramId && mail.some((m) => m.id === paramId)) {
      setSelectedId(paramId)
    }
  }, [searchParams, mail])

  // Auto-mark selected message (and any linked unread bell notification) as read once per selection
  useEffect(() => {
    if (!selectedMail) {
      autoMarkedMailRef.current = null
      return
    }
    if (autoMarkedMailRef.current === selectedMail.id) return

    if (!selectedMail.is_read && !markReadMutation.isPending) {
      autoMarkedMailRef.current = selectedMail.id
      markReadMutation.mutate({ id: selectedMail.id, isRead: true })
    } else if (selectedMail.is_read && !markNotificationReadMutation.isPending) {
      const unreadLinkedNotif = notifications.find(
        (n) =>
          !n.is_read &&
          n.related_id === selectedMail.id &&
          (n.type === 'rejection' || n.type === 'staff_outreach' || n.type === 'mail')
      )
      if (unreadLinkedNotif) {
        autoMarkedMailRef.current = selectedMail.id
        markNotificationReadMutation.mutate(unreadLinkedNotif.id)
      }
    }
  }, [selectedMail?.id, selectedMail?.is_read, notifications])

  // Select first item automatically on desktop when nothing is selected
  useEffect(() => {
    if (window.innerWidth >= 1024 && !selectedId && filteredMail.length > 0 && !searchParams.get('message')) {
      setSelectedId(filteredMail[0].id)
    }
  }, [filteredMail, selectedId, searchParams])

  const handleSelectMail = (item: UserMail) => {
    setSelectedId(item.id)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('message', item.id)
    setSearchParams(nextParams, { replace: true })
  }

  const handleBackToList = () => {
    setSelectedId(null)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('message')
    setSearchParams(nextParams, { replace: true })
  }

  const handleToggleRead = (item: UserMail) => {
    markReadMutation.mutate(
      { id: item.id, isRead: !item.is_read },
      {
        onSuccess: () => {
          toast.success(item.is_read ? 'Marked as unread' : 'Marked as read')
        },
        onError: (err: any) => {
          toast.error('Update Failed', { description: err.message })
        },
      }
    )
  }

  const handleDeleteConfirm = () => {
    if (!mailToDelete) return
    const deletingId = mailToDelete.id
    deleteMailMutation.mutate(deletingId, {
      onSuccess: () => {
        toast.success('Message deleted')
        setMailToDelete(null)
        if (selectedId === deletingId) {
          handleBackToList()
        }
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

  const getEditListingUrl = (item: UserMail) => {
    if (item.listing_type === 'project' && item.project_id) {
      return `/submit/project?id=${item.project_id}`
    }
    if (item.listing_type === 'server' && item.server_id) {
      return `/submit/${item.server_id}`
    }
    return null
  }

  if (isLoading) return <LoadingSpinner />

  return (
    <AnimatedPage className="w-full max-w-7xl mx-auto px-3 sm:px-8 py-6 sm:py-10 md:py-12 min-h-[75vh]">
      <MetaTags title="Mail — Realm Explorer" noindex />

      {/* Header */}
      <FramerIn className="mb-5 sm:mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl md:text-3xl font-pixel text-white mb-1.5 sm:mb-2">
            Mail
          </h1>
          <p className="text-white/40 font-headline text-xs sm:text-sm max-w-xl">
            Messages and listing status updates sent to you by Realm Explorer moderators.
          </p>
        </div>
      </FramerIn>

      {/* Search + Filter Bar */}
      <FramerIn delay={0.08} className="mb-4 sm:mb-6 flex flex-col md:flex-row gap-2.5 sm:gap-3 md:items-center">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-400 absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by subject, listing name, or message..."
            className="w-full bg-[#1a1b1c] border-2 border-[#101010] shadow-[inset_2px_2px_0_rgba(0,0,0,0.6),0_1px_0_rgba(255,255,255,0.08)] rounded-none pl-9 sm:pl-10 pr-3 sm:pr-4 py-2 sm:py-2.5 text-xs sm:text-sm font-headline text-white placeholder:text-zinc-500 focus:border-[#6be377]/70 outline-none transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 bg-[#313233] border-2 border-[#101010] shadow-[4px_4px_0_rgba(0,0,0,0.45)] p-1 sm:p-1.5 rounded-none relative shrink-0">
          <div className="absolute inset-0 border-t-2 border-l-2 border-white/10 pointer-events-none" />
          <div className="absolute inset-0 border-b-2 border-r-2 border-black/40 pointer-events-none" />
          {([
            { id: 'all', label: 'All' },
            { id: 'unread', label: `Unread${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
            { id: 'rejection', label: 'Rejections' },
            { id: 'contact', label: 'Messages' },
          ] as { id: MailFilter; label: string }[]).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`relative z-10 px-2 sm:px-3 py-1.5 sm:py-2 rounded-none text-[7px] sm:text-[9px] font-pixel uppercase tracking-wider border-2 transition-all active:translate-y-0.5 active:shadow-none ${
                filter === tab.id
                  ? 'bg-[#206324] border-t-[#6be377]/60 border-l-[#6be377]/60 border-b-[#101010] border-r-[#101010] text-white shadow-[2px_2px_0_rgba(0,0,0,0.5)] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
                  : 'bg-[#2b2b2b] hover:bg-[#383838] border-t-white/20 border-l-white/20 border-b-black/90 border-r-black/90 text-zinc-300 shadow-[2px_2px_0_rgba(0,0,0,0.4)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </FramerIn>

      {/* Master-Detail Container */}
      <FramerIn delay={0.14}>
        {mail.length === 0 ? (
          <div className="bg-[#313233] border-2 sm:border-4 border-[#101010] shadow-[4px_4px_0_rgba(0,0,0,0.45)] sm:shadow-[6px_6px_0_rgba(0,0,0,0.45)] rounded-none py-10 sm:py-14 px-4 sm:px-6 flex flex-col items-center text-center relative overflow-hidden">
            <div className="absolute inset-0 border-t-2 border-l-2 border-white/10 pointer-events-none z-10" />
            <div className="absolute inset-0 border-b-2 border-r-2 border-black/40 pointer-events-none z-10" />
            <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-none bg-zinc-900 border-2 border-[#101010] shadow-[inset_2px_2px_0_rgba(0,0,0,0.5)] flex items-center justify-center mb-3 sm:mb-4 relative z-0">
              <Inbox className="w-5 h-5 sm:w-7 sm:h-7 text-zinc-500" />
            </div>
            <h2 className="font-pixel text-[11px] sm:text-sm text-white mb-1.5 uppercase drop-shadow-[2px_2px_0_rgba(0,0,0,0.8)] relative z-0">
              Your Inbox is Empty
            </h2>
            <p className="font-headline text-xs sm:text-sm text-zinc-400 max-w-sm relative z-0">
              Messages and status updates from moderators will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5 min-h-[420px] sm:min-h-[540px]">
            {/* Message List */}
            <div
              className={`lg:col-span-5 bg-[#313233] border-2 sm:border-4 border-[#101010] shadow-[4px_4px_0_rgba(0,0,0,0.45)] sm:shadow-[6px_6px_0_rgba(0,0,0,0.45)] rounded-none overflow-hidden flex flex-col max-h-[680px] relative ${
                selectedMail ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <div className="absolute inset-0 border-t-2 border-l-2 border-white/10 pointer-events-none z-20" />
              <div className="absolute inset-0 border-b-2 border-r-2 border-black/40 pointer-events-none z-20" />

              <div className="px-3 sm:px-4 py-2 sm:py-3 border-b-2 sm:border-b-4 border-[#101010] flex items-center justify-between bg-[#262728] relative z-10">
                <span className="text-[8px] sm:text-[9px] font-pixel uppercase tracking-wider text-zinc-300 drop-shadow-[1px_1px_0_rgba(0,0,0,0.8)]">
                  {filteredMail.length} {filteredMail.length === 1 ? 'Message' : 'Messages'}
                </span>
              </div>

              <div className="divide-y-2 divide-[#101010] overflow-y-auto flex-1 scrollbar-thin bg-[#1f2021] relative z-10">
                {filteredMail.length === 0 ? (
                  <div className="py-10 sm:py-16 px-4 sm:px-6 text-center text-zinc-500 text-xs sm:text-sm font-headline italic">
                    No messages match your filter.
                  </div>
                ) : (
                  filteredMail.map((item) => {
                    const meta = getMailTypeMeta(item.type)
                    const Icon = meta.icon
                    const isSelected = selectedId === item.id

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectMail(item)}
                        className={`w-full text-left p-3 sm:p-4 transition-colors relative flex gap-2.5 sm:gap-3 ${
                          isSelected
                            ? 'bg-[#313233] shadow-[inset_0_2px_0_rgba(255,255,255,0.06)]'
                            : !item.is_read
                              ? 'bg-[#262b26] hover:bg-[#2d332d]'
                              : 'bg-[#1f2021] hover:bg-[#28292a]'
                        }`}
                      >
                        {(isSelected || !item.is_read) && (
                          <div
                            className={`absolute left-0 top-0 bottom-0 w-1 sm:w-1.5 ${
                              isSelected ? 'bg-[#6be377]' : 'bg-[#206324]'
                            }`}
                          />
                        )}

                        <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-none flex items-center justify-center shrink-0 mt-0.5 shadow-[2px_2px_0_rgba(0,0,0,0.45)] ${meta.iconClass}`}>
                          <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1 sm:mb-1.5">
                            <span
                              className={`text-[6px] sm:text-[7px] font-pixel uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-none border shadow-[1px_1px_0_rgba(0,0,0,0.5)] ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            <span className="text-[9px] sm:text-[10px] font-headline text-zinc-500 whitespace-nowrap">
                              {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                            </span>
                          </div>

                          <h3
                            className={`text-xs sm:text-sm font-headline truncate mb-0.5 ${
                              !item.is_read ? 'font-bold text-white' : 'font-semibold text-zinc-300'
                            }`}
                          >
                            {item.subject}
                          </h3>

                          {item.listing_name && (
                            <div className="flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-headline text-zinc-400 mb-0.5 sm:mb-1 truncate">
                              {item.listing_type === 'project' ? (
                                <Folder className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                              ) : (
                                <ServerIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                              )}
                              <span className="truncate">{item.listing_name}</span>
                            </div>
                          )}

                          <p className="text-[11px] sm:text-xs text-zinc-500 line-clamp-2 leading-relaxed">
                            {item.message}
                          </p>
                        </div>

                        {!item.is_read && (
                          <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-none bg-[#6be377] border border-[#101010] shadow-[1px_1px_0_rgba(0,0,0,0.5)] shrink-0 mt-1.5" />
                        )}
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            {/* Message Detail View */}
            <div
              className={`lg:col-span-7 bg-[#313233] border-2 sm:border-4 border-[#101010] shadow-[4px_4px_0_rgba(0,0,0,0.45)] sm:shadow-[6px_6px_0_rgba(0,0,0,0.45)] rounded-none overflow-hidden flex flex-col max-h-[680px] relative ${
                selectedMail ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="absolute inset-0 border-t-2 border-l-2 border-white/10 pointer-events-none z-20" />
              <div className="absolute inset-0 border-b-2 border-r-2 border-black/40 pointer-events-none z-20" />

              <AnimatePresence mode="wait">
                {selectedMail ? (
                  <motion.div
                    key={selectedMail.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="flex flex-col h-full overflow-hidden relative z-10"
                  >
                    {/* Detail Header */}
                    {(() => {
                      const listingUrl = getListingUrl(selectedMail)
                      const editUrl = getEditListingUrl(selectedMail)

                      return (
                        <>
                          <div className="p-3.5 sm:p-6 border-b-2 sm:border-b-4 border-[#101010] bg-[#262728] shrink-0">
                            <div className="flex flex-wrap lg:flex-nowrap items-start justify-between gap-2 sm:gap-3 mb-2.5 sm:mb-4">
                              <button
                                onClick={handleBackToList}
                                className="lg:hidden order-1 inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 bg-[#2b2b2b] hover:bg-[#383838] border-2 border-t-white/25 border-l-white/25 border-b-black/90 border-r-black/90 text-zinc-200 rounded-none font-pixel text-[7px] sm:text-[8px] uppercase tracking-wider shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-0.5 active:shadow-none"
                              >
                                <ArrowLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                Back
                              </button>

                              <h2 className="order-3 lg:order-1 w-full lg:w-auto lg:flex-1 lg:min-w-0 text-base sm:text-xl font-headline font-bold text-white leading-snug drop-shadow-[1px_1px_0_rgba(0,0,0,0.8)]">
                                {selectedMail.subject}
                              </h2>

                              <div className="order-2 flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0">
                                <button
                                  onClick={() => handleToggleRead(selectedMail)}
                                  className="w-8 h-8 sm:w-9 sm:h-9 bg-[#2b2b2b] hover:bg-[#383838] active:bg-[#202020] border-2 border-t-white/25 border-l-white/25 border-b-black/90 border-r-black/90 text-zinc-200 rounded-none shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-0.5 active:shadow-none flex items-center justify-center transition-all"
                                  title={selectedMail.is_read ? 'Mark as unread' : 'Mark as read'}
                                >
                                  {selectedMail.is_read ? (
                                    <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                  ) : (
                                    <MailOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                  )}
                                </button>
                                <button
                                  onClick={() => setMailToDelete(selectedMail)}
                                  className="w-8 h-8 sm:w-9 sm:h-9 bg-[#5a1d1d] hover:bg-[#732626] active:bg-[#471616] border-2 border-t-red-400/50 border-l-red-400/50 border-b-black/90 border-r-black/90 text-red-100 rounded-none shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-0.5 active:shadow-none flex items-center justify-center transition-all"
                                  title="Delete message"
                                >
                                  <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                </button>
                              </div>
                            </div>

                            {/* Sender & timestamp */}
                            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-[11px] sm:text-xs text-zinc-400 font-headline">
                              <div className="flex items-center gap-2 sm:gap-2.5">
                                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-none bg-zinc-900 border-2 border-[#101010] shadow-[2px_2px_0_rgba(0,0,0,0.45)] overflow-hidden flex items-center justify-center shrink-0">
                                  {selectedMail.sender?.discord_avatar ? (
                                    <img
                                      src={selectedMail.sender.discord_avatar}
                                      alt=""
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6be377]" />
                                  )}
                                </div>
                                <div>
                                  <p className="text-white font-bold leading-tight">
                                    {selectedMail.sender?.discord_username || selectedMail.sender_name || 'Realm Explorer Staff'}
                                  </p>
                                  <p className="text-[7px] sm:text-[8px] font-pixel text-[#6be377] uppercase tracking-wider mt-0.5">
                                    Staff
                                  </p>
                                </div>
                              </div>

                              <div className="text-right font-headline leading-tight">
                                <p className="text-[10px] sm:text-[11px] text-zinc-400">
                                  {format(new Date(selectedMail.created_at), 'MMM d, yyyy')}
                                </p>
                                <p className="text-[9px] sm:text-[10px] text-zinc-500 mt-0.5">
                                  {format(new Date(selectedMail.created_at), 'h:mm a')}
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Body */}
                          <div className="p-3.5 sm:p-6 overflow-y-auto flex-1 space-y-3.5 sm:space-y-5 scrollbar-thin bg-[#1f2021]">
                            {/* Related Listing Card */}
                            {selectedMail.listing_name && (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 p-3 sm:p-4 rounded-none bg-[#2b2c2d] border-2 border-[#101010] shadow-[inset_1px_1px_0_rgba(255,255,255,0.08),2px_2px_0_rgba(0,0,0,0.4)]">
                                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-none bg-zinc-900 border-2 border-[#101010] shadow-[2px_2px_0_rgba(0,0,0,0.45)] overflow-hidden flex items-center justify-center shrink-0">
                                    {selectedMail.listing_icon_url ? (
                                      <img
                                        src={selectedMail.listing_icon_url}
                                        alt=""
                                        className="w-full h-full object-cover"
                                      />
                                    ) : selectedMail.listing_type === 'project' ? (
                                      <Folder className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-400" />
                                    ) : (
                                      <ServerIcon className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-400" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-[7px] sm:text-[8px] font-pixel uppercase tracking-wider text-zinc-400 mb-0.5">
                                      Regarding {selectedMail.listing_type === 'project' ? 'Project' : 'Server'}
                                    </p>
                                    <p className="font-headline font-bold text-white text-xs sm:text-sm truncate">
                                      {selectedMail.listing_name}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {listingUrl && (
                                    <Link
                                      to={listingUrl}
                                      className="bg-[#2b2b2b] hover:bg-[#383838] active:bg-[#202020] border-2 border-t-white/25 border-l-white/25 border-b-black/90 border-r-black/90 text-zinc-200 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-none font-pixel uppercase tracking-wider text-[7px] sm:text-[8px] shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-0.5 active:shadow-none inline-flex items-center gap-1 sm:gap-1.5 transition-all"
                                    >
                                      View
                                      <ExternalLink className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                                    </Link>
                                  )}
                                  {editUrl && (
                                    <Link
                                      to={editUrl}
                                      className="bg-[#206324] hover:bg-[#28792d] active:bg-[#1a521e] border-2 border-t-[#6be377]/50 border-l-[#6be377]/50 border-b-black/90 border-r-black/90 text-white px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-none font-pixel uppercase tracking-wider text-[7px] sm:text-[8px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none inline-flex items-center gap-1 sm:gap-1.5 transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                                    >
                                      <Pencil className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                                      Edit Listing
                                    </Link>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Message Content */}
                            <div className="bg-[#151617] border-2 border-[#101010] shadow-[inset_2px_2px_0_rgba(0,0,0,0.6)] rounded-none p-3.5 sm:p-6">
                              <p className="text-xs sm:text-sm text-zinc-200 font-body leading-relaxed whitespace-pre-wrap break-words">
                                {selectedMail.message}
                              </p>
                            </div>

                            {/* Colorless Next Steps Footer */}
                            {selectedMail.type === 'rejection' && (
                              <div className="flex items-start gap-2.5 sm:gap-3 p-3 sm:p-4 rounded-none bg-[#262728] border-2 border-[#101010] shadow-[inset_1px_1px_0_rgba(255,255,255,0.06)]">
                                <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-400 shrink-0 mt-0.5" />
                                <p className="text-[11px] sm:text-xs font-headline text-zinc-400 leading-relaxed">
                                  <span className="block font-pixel uppercase tracking-wider text-[8px] sm:text-[9px] text-zinc-200 mb-1">
                                    Next Steps
                                  </span>
                                  Please address the issue described above and update your listing. Once saved, our staff will review it again.
                                </p>
                              </div>
                            )}
                          </div>
                        </>
                      )
                    })()}
                  </motion.div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#1f2021] relative z-10">
                    <div className="w-12 h-12 rounded-none bg-zinc-900 border-2 border-[#101010] shadow-[inset_2px_2px_0_rgba(0,0,0,0.5)] flex items-center justify-center mb-3">
                      <MailOpen className="w-5 h-5 text-zinc-500" />
                    </div>
                    <p className="font-pixel text-[10px] uppercase tracking-wider text-zinc-300">
                      Select a message to read
                    </p>
                    <p className="font-headline text-xs text-zinc-500 mt-1">
                      Messages from Realm Explorer staff appear here.
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </FramerIn>

      <ConfirmationModal
        isOpen={!!mailToDelete}
        onClose={() => setMailToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Message"
        message={`Are you sure you want to delete "${mailToDelete?.subject}"? This cannot be undone.`}
        confirmLabel="Delete"
        variant="pixel"
        isDangerous
        isLoading={deleteMailMutation.isPending}
      />
    </AnimatedPage>
  )
}
