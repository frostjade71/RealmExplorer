import { useAdminServers } from '../hooks/queries'
import { useUpdateServerStatusMutation, useSendMessageMutation, useDeleteServerMutation } from '../hooks/mutations'
import type { ServerStatus, Server } from '../types'
import { LoadingSpinner } from '../components/FeedbackStates'
import { AnimatedPage } from '../components/AnimatedPage'
import { FramerIn } from '../components/FramerIn'
import { motion } from 'framer-motion'
import { useState, useMemo } from 'react'
import { ContactOwnerModal } from '../components/ContactOwnerModal'
import { ConfirmationModal } from '../components/ConfirmationModal'
import { AdminActionProgressModal } from '../components/AdminActionProgressModal'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect } from 'react'
import { toast } from 'sonner'

export function AdminServersPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { data: servers = [], isLoading: loading } = useAdminServers()
  const updateMutation = useUpdateServerStatusMutation()
  const sendMessageMutation = useSendMessageMutation()
  const deleteMutation = useDeleteServerMutation()

  const [searchQuery, setSearchQuery] = useState('')
  const [searchParams] = useSearchParams()
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('tab') || 'review')
  const [currentPage, setCurrentPage] = useState(1)
  const ITEMS_PER_PAGE = 20

  const [serverToDelete, setServerToDelete] = useState<Server | null>(null)

  const filteredServers = useMemo(() => {
    return servers.filter(server => {
      const matchesSearch = server.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (server.ip_or_code?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false)
      
      const matchesStatus = statusFilter === 'review' 
          ? server.status.startsWith('Review') || server.status === 'pending' || server.status.includes('Gallery')
          : server.status === statusFilter

      return matchesSearch && matchesStatus
    })
  }, [servers, searchQuery, statusFilter])

  const totalPages = Math.ceil(filteredServers.length / ITEMS_PER_PAGE)
  const paginatedServers = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    return filteredServers.slice(start, start + ITEMS_PER_PAGE)
  }, [filteredServers, currentPage])

  // Reset to first page when search or filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter])

  // Sync with URL tab if it changes
  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab && tab !== statusFilter) {
      setStatusFilter(tab)
    }
  }, [searchParams])

  // Scroll to top when page changes
  useEffect(() => {
    const main = document.querySelector('main')
    if (main) {
      main.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [currentPage])

  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean
    server: Server | null
    type: 'contact' | 'rejection'
  }>({
    isOpen: false,
    server: null,
    type: 'contact'
  })

  const [actionProgress, setActionProgress] = useState<{
    isOpen: boolean
    title: string
    subtitle: string
    progress: number
    message: string
    targetId: string | null
    isCompleted: boolean
    error: string | null
  }>({
    isOpen: false,
    title: '',
    subtitle: '',
    progress: 0,
    message: '',
    targetId: null,
    isCompleted: false,
    error: null
  })

  const handleUpdateStatus = async (id: string, newStatus: ServerStatus, serverName?: string) => {
    if (newStatus === 'approved') {
      setActionProgress({
        isOpen: true,
        title: 'Approving Server',
        subtitle: serverName ? `Server: ${serverName}` : 'Updating status & notifying...',
        progress: 10,
        message: 'Approving the server...',
        targetId: id,
        isCompleted: false,
        error: null
      })

      try {
        const result = await updateMutation.mutateAsync({
          id,
          status: newStatus,
          adminId: profile?.id,
          adminName: profile?.discord_username,
          onProgress: (step) => {
            setActionProgress(prev => ({
              ...prev,
              progress: step.progress,
              message: step.message
            }))
          }
        })

        setActionProgress(prev => ({
          ...prev,
          progress: 100,
          message: result?.discordWarning ? 'Approved with Discord notification warning' : 'Server approved successfully!',
          isCompleted: true
        }))

        if (result?.discordWarning) {
          toast.warning('Server Approved (Discord Warning)', {
            description: result.discordWarning
          })
        } else {
          toast.success('Server Approved', {
            description: `${serverName || 'The server'} has been approved.`
          })
        }

        setTimeout(() => {
          setActionProgress(prev => ({ ...prev, isOpen: false, targetId: null }))
        }, 2000)
      } catch (err: any) {
        console.error('Failed to approve server:', err)
        setActionProgress(prev => ({
          ...prev,
          error: err.message || 'Failed to approve server',
          message: 'Approval failed'
        }))
        toast.error('Status Update Failed', { description: err.message })
      }
    } else {
      updateMutation.mutate(
        { id, status: newStatus, adminId: profile?.id, adminName: profile?.discord_username },
        {
          onSuccess: () => {
            toast.success(`Server ${newStatus}`, {
              description: `The server status has been updated to ${newStatus}.`
            })
          },
          onError: (err: any) => {
            toast.error('Status Update Failed', { description: err.message })
          }
        }
      )
    }
  }

  const openContactModal = (server: Server, type: 'contact' | 'rejection') => {
    setModalConfig({
      isOpen: true,
      server,
      type
    })
  }

  const handleModalSubmit = async (subject: string, message: string) => {
    if (!modalConfig.server || !profile) return

    try {
      // 1. Send the message (now via Discord DM)
      const result = await sendMessageMutation.mutateAsync({
        serverId: modalConfig.server.id,
        subject,
        message,
        type: modalConfig.type,
        adminId: profile.id,
        adminName: profile.discord_username
      })


      // 3. Show feedback based on action type
      if (modalConfig.type === 'rejection') {
        toast.success('Server Rejected', {
          description: `Rejection notice delivered to ${modalConfig.server.name} owner's Mail inbox.`
        })
      } else if (result?.dmSent) {
        toast.success('Message Sent', {
          description: `Delivered to ${modalConfig.server.name} owner's Mail inbox and Discord DMs.`
        })
      } else {
        toast.success('Message Sent to Mail', {
          description: `Saved to ${modalConfig.server.name} owner's Mail inbox. (Discord DM could not be delivered.)`
        })
      }

      setModalConfig({ ...modalConfig, isOpen: false })
    } catch (error: any) {
      console.error('Failed to process admin action:', error)
      toast.error('Action Failed', { description: error.message || 'An error occurred.' })
    }
  }


  const handleDeleteConfirm = () => {
    if (!serverToDelete || !profile) return
    
    if (profile.role !== 'admin') {
      toast.error('Permission Denied', { description: 'Only administrators can delete servers.' })
      return
    }

    deleteMutation.mutate(
      { id: serverToDelete.id, adminId: profile.id, adminName: profile.discord_username },
      {
        onSuccess: () => {
          toast.success('Server Deleted', {
            description: `${serverToDelete.name} has been permanently removed.`
          })
          setServerToDelete(null)
        },
        onError: (err: any) => {
          toast.error('Deletion Failed', { description: err.message })
        }
      }
    )
  }

  if (loading) return <LoadingSpinner />

  return (
    <AnimatedPage>
      <div className="mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <FramerIn>
          <h1 className="text-3xl font-pixel text-white mb-2">Manage Servers</h1>
          <p className="text-white/40 font-headline text-sm max-w-xl">Review and moderate user submissions for the community.</p>
        </FramerIn>
        
        <FramerIn delay={0.1}>
          <div className="flex items-center justify-around lg:justify-start gap-4 sm:gap-6 bg-white/[0.02] backdrop-blur-xl border border-white/10 px-4 sm:px-6 py-4 rounded-2xl">
            <div className="text-center min-w-[70px]">
              <div className="text-realm-green font-pixel text-xl leading-none mb-1">
                {servers.filter(s => ['pending', 'Review Icon', 'Review Cover', 'Review Icon & Cover', 'Review Gallery', 'Review Icon & Gallery', 'Review Cover & Gallery', 'Review All Assets'].includes(s.status)).length}
              </div>
              <div className="text-[9px] sm:text-[10px] font-headline text-white/40 uppercase font-bold tracking-widest">To Review</div>
            </div>
            <div className="w-px h-8 bg-white/10" />
            <div className="text-center min-w-[70px]">
              <div className="text-white font-pixel text-xl leading-none mb-1">{servers.length}</div>
              <div className="text-[9px] sm:text-[10px] font-headline text-white/40 uppercase font-bold tracking-widest">Total</div>
            </div>
          </div>
        </FramerIn>
      </div>

      <FramerIn delay={0.15} className="mb-6 flex flex-wrap gap-4 items-center sticky top-[72px] lg:top-0 z-30 bg-zinc-950/80 backdrop-blur-xl p-4 -mx-4 rounded-2xl border-b border-white/10 lg:border-none lg:bg-transparent lg:backdrop-blur-none lg:p-0 lg:mx-0">
        <div className="flex-1 relative min-w-[200px]">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-base text-white/20">search</span>
          <input 
            type="text"
            placeholder="Search by name or IP..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white/[0.02] backdrop-blur-xl border border-white/10 rounded-xl pl-11 pr-4 py-2.5 text-sm text-white placeholder:text-white/20 focus:border-realm-green transition-all outline-none"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/20 hover:text-white">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          )}
        </div>
        
        <div className="flex flex-wrap items-center gap-1 bg-white/[0.02] backdrop-blur-xl border border-white/10 p-1.5 rounded-xl">
          {[
            { id: 'review', label: 'Review' },
            { id: 'approved', label: 'Approved' },
            { id: 'rejected', label: 'Rejected' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-4 py-2 rounded-lg text-[10px] font-headline font-bold uppercase tracking-widest transition-all ${
                statusFilter === f.id 
                  ? 'bg-realm-green text-zinc-950 shadow-md' 
                  : f.id === 'all'
                    ? 'bg-white/10 text-white border border-white/10 hover:bg-white/20'
                    : 'text-white/40 hover:text-white hover:bg-white/5'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </FramerIn>

      <FramerIn delay={0.2} className="bg-white/[0.02] backdrop-blur-2xl border border-white/10 rounded-2xl overflow-hidden min-h-[500px]">
        <div className="overflow-x-auto min-h-[500px]">
          <table className="w-full text-left font-headline text-sm border-collapse">
            <thead>
              <tr className="bg-white/[0.02] border-b border-white/10 text-white/30 uppercase tracking-[0.2em] text-[10px] font-bold">
                <th className="px-6 py-5">Server Details</th>
                <th className="px-6 py-5">Type</th>
                <th className="px-6 py-5">Category</th>
                <th className="px-6 py-5">Status</th>
                <th className="px-6 py-5 text-right">Actions</th>
              </tr>
            </thead>
            <motion.tbody 
              key={`${currentPage}-${statusFilter}`}
              initial="hidden"
              animate="visible"
              variants={{
                hidden: { opacity: 0 },
                visible: {
                  opacity: 1,
                  transition: {
                    staggerChildren: 0.03
                  }
                }
              }}
              className="divide-y divide-white/[0.03]"
            >
              {paginatedServers.map(server => (
                <motion.tr 
                  key={server.id} 
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    visible: { opacity: 1, y: 0 }
                  }}
                  className="hover:bg-white/[0.02] transition-colors group cursor-pointer"
                  onClick={() => navigate(`/server/${server.slug || server.id}`)}
                >
                  <td className="px-6 py-5">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center border border-white/10 overflow-hidden flex-shrink-0">
                        {server.icon_url ? (
                          <img src={server.icon_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="material-symbols-outlined text-white/20 text-xl">dns</span>
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-white/70 group-hover:text-white transition-colors">{server.name}</div>
                        <div className="text-xs text-white/40 font-mono mt-0.5 flex flex-col gap-1">
                          <div className="flex items-center gap-1.5 opacity-80">
                            <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-tighter">Java</span>
                            <span>
                              {server.type === 'realm' && server.ip_or_code 
                                ? (server.ip_or_code.startsWith('http') ? server.ip_or_code : `https://realms.gg/${server.ip_or_code}`) 
                                : (server.ip_or_code || 'No IP')}
                              {server.port && server.port !== 25565 && <span className="opacity-40">:{server.port}</span>}
                            </span>
                          </div>
                          {server.bedrock_ip && (
                            <div className="flex items-center gap-1.5">
                               <span className="text-[10px] text-realm-green/40 font-bold uppercase tracking-tighter">Bedrock</span>
                               <span className="text-realm-green/60">
                                 {server.bedrock_ip}
                                 {server.bedrock_port && <span className="opacity-40">:{server.bedrock_port}</span>}
                               </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-5">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-white/40 border border-white/10 px-2 py-0.5 rounded-md bg-white/5">
                      {server.type}
                    </span>
                  </td>
                  <td className="px-6 py-5 text-white/60 font-medium">
                    {server.category}
                  </td>
                  <td className="px-6 py-5">
                    <div className={`inline-flex items-center gap-1.5 text-[10px] font-headline font-bold uppercase tracking-wider ${
                      server.status === 'approved' ? 'text-realm-green' :
                      server.status === 'rejected' ? 'text-red-400' :
                      'text-orange-400'
                    }`}>
                      <span className="material-symbols-outlined text-[14px]">
                        {server.status === 'approved' ? 'check' : server.status === 'rejected' ? 'close' : 'schedule'}
                      </span>
                      {server.status}
                    </div>
                  </td>
                  <td className="px-6 py-5 text-right">
                    <div className="flex justify-end gap-2 opacity-100 transition-opacity duration-300">
                      {server.status !== 'approved' && (
                        <button 
                          onClick={(e) => {
                            e.stopPropagation()
                            handleUpdateStatus(server.id, 'approved', server.name)
                          }}
                          disabled={updateMutation.isPending || actionProgress.isOpen}
                          className={`w-10 h-10 rounded-lg bg-realm-green/10 text-realm-green hover:bg-realm-green hover:text-zinc-950 flex items-center justify-center transition-all duration-300 border border-realm-green/20 group/btn ${
                            actionProgress.targetId === server.id 
                              ? 'opacity-80 cursor-wait' 
                              : (updateMutation.isPending || actionProgress.isOpen ? 'opacity-40 cursor-not-allowed' : '')
                          }`}
                          title="Approve"
                        >
                          {actionProgress.targetId === server.id ? (
                            <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                          ) : (
                            <span className="material-symbols-outlined text-[20px] group-hover/btn:scale-110 transition-transform">check</span>
                          )}
                        </button>
                      )}
                      {server.status !== 'rejected' && (
                        <button 
                          onClick={(e) => {
                            e.stopPropagation()
                            openContactModal(server, 'rejection')
                          }}
                          disabled={updateMutation.isPending || actionProgress.isOpen}
                          className="w-10 h-10 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white flex items-center justify-center transition-all duration-300 border border-red-500/20 group/btn disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Reject"
                        >
                          <span className="material-symbols-outlined text-[20px] group-hover/btn:scale-110 transition-transform">close</span>
                        </button>
                      )}
                      <button 
                        onClick={(e) => {
                          e.stopPropagation()
                          openContactModal(server, 'contact')
                        }}
                        disabled={updateMutation.isPending || actionProgress.isOpen}
                        className="w-10 h-10 rounded-lg bg-[#5865F2]/10 text-[#5865F2] hover:bg-[#5865F2] hover:text-white flex items-center justify-center transition-all duration-300 border border-[#5865F2]/20 group/btn disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Contact Owner"
                      >
                        <span className="material-symbols-outlined text-[20px] group-hover/btn:scale-110 transition-transform">mail</span>
                      </button>
                      {profile?.role === 'admin' && (
                        <button 
                          onClick={(e) => {
                            e.stopPropagation()
                            setServerToDelete(server)
                          }}
                          disabled={updateMutation.isPending || actionProgress.isOpen}
                          className="w-10 h-10 rounded-lg bg-zinc-800/50 text-zinc-400 hover:bg-red-500 hover:text-white flex items-center justify-center transition-all duration-300 border border-zinc-700/50 hover:border-red-500 group/btn disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Delete Server"
                        >
                          <span className="material-symbols-outlined text-[20px] group-hover/btn:scale-110 transition-transform">delete</span>
                        </button>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
              {filteredServers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-white/20 italic font-headline">
                      <span className="material-symbols-outlined text-4xl">inventory_2</span>
                      <span>
                        {statusFilter === 'review' 
                          ? 'No servers that needs to review' 
                          : 'No servers found matching these criteria.'}
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </motion.tbody>
          </table>
        </div>
      </FramerIn>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between bg-zinc-900/60 border border-white/5 rounded-lg px-6 py-4">
          <div className="text-[10px] font-headline font-bold uppercase tracking-widest text-white/40">
            Showing <span className="text-white">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span> to <span className="text-white">{Math.min(currentPage * ITEMS_PER_PAGE, filteredServers.length)}</span> of <span className="text-white">{filteredServers.length}</span> servers
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-lg bg-white/5 border border-white/10 text-white disabled:opacity-20 disabled:cursor-not-allowed hover:bg-white/10 transition-colors flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-base">chevron_left</span>
            </button>
            
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum = i + 1;
                if (totalPages > 5) {
                  if (currentPage > 3) {
                    pageNum = currentPage - 2 + i;
                    if (pageNum + 2 > totalPages) pageNum = totalPages - 4 + i;
                  }
                }
                
                if (pageNum > totalPages) return null;

                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-8 h-8 rounded-lg text-[10px] font-bold transition-all ${
                      currentPage === pageNum 
                        ? 'bg-realm-green text-zinc-950 shadow-lg shadow-realm-green/20' 
                        : 'bg-white/5 text-white/40 hover:bg-white/10 hover:text-white border border-white/5'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg bg-white/5 border border-white/10 text-white disabled:opacity-20 disabled:cursor-not-allowed hover:bg-white/10 transition-colors flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-base">chevron_right</span>
            </button>
          </div>
        </div>
      )}

      <ContactOwnerModal
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig({ ...modalConfig, isOpen: false })}
        onSubmit={handleModalSubmit}
        isSubmitting={sendMessageMutation.isPending || updateMutation.isPending}
        title={modalConfig.type === 'rejection' ? 'Reject Server Listing' : 'Contact Owner'}
        submitLabel={modalConfig.type === 'rejection' ? 'Reject & Send' : 'Send Message'}
        type={modalConfig.type}
      />

      <ConfirmationModal
        isOpen={!!serverToDelete}
        onClose={() => setServerToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Server listing"
        message={`Are you sure you want to permanently delete "${serverToDelete?.name}"? This action will remove all associated votes, ratings, and media. This cannot be undone.`}
        confirmLabel="Delete Permanently"
        isDangerous
        isLoading={deleteMutation.isPending}
      />

      <AdminActionProgressModal
        isOpen={actionProgress.isOpen}
        title={actionProgress.title}
        subtitle={actionProgress.subtitle}
        progress={actionProgress.progress}
        message={actionProgress.message}
        isCompleted={actionProgress.isCompleted}
        error={actionProgress.error}
        onClose={() => setActionProgress(prev => ({ ...prev, isOpen: false, targetId: null }))}
      />
    </AnimatedPage>
  )
}

