import { useAdminProjects } from '../hooks/queries'
import { useUpdateProjectStatusMutation, useSendProjectMessageMutation, useDeleteProjectMutation } from '../hooks/mutations'
import type { ProjectStatus } from '../types'
import { LoadingSpinner } from '../components/FeedbackStates'
import { AnimatedPage } from '../components/AnimatedPage'
import { FramerIn } from '../components/FramerIn'
import { useState, useMemo, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useAuth } from '../contexts/AuthContext'
import { ContactOwnerModal } from '../components/ContactOwnerModal'
import { ConfirmationModal } from '../components/ConfirmationModal'
import { AdminActionProgressModal } from '../components/AdminActionProgressModal'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'

export function AdminProjectsPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { data: projects = [], isLoading: loading } = useAdminProjects()
  const updateMutation = useUpdateProjectStatusMutation()
  const sendMessageMutation = useSendProjectMessageMutation()
  const deleteMutation = useDeleteProjectMutation()

  const [searchQuery, setSearchQuery] = useState('')
  const [searchParams] = useSearchParams()
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('tab') || 'review')
  const [currentPage, setCurrentPage] = useState(1)
  const [modalConfig, setModalConfig] = useState<{ isOpen: boolean, type: 'contact' | 'rejection', project: any | null }>({ isOpen: false, type: 'contact', project: null })
  const [projectToDelete, setProjectToDelete] = useState<any | null>(null)
  const ITEMS_PER_PAGE = 20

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

  const filteredProjects = useMemo(() => {
    return projects.filter(project => {
      const matchesSearch = project.name.toLowerCase().includes(searchQuery.toLowerCase())
      
      const matchesStatus = statusFilter === 'review' 
          ? project.status === 'pending'
          : project.status === statusFilter

      return matchesSearch && matchesStatus
    })
  }, [projects, searchQuery, statusFilter])

  const totalPages = Math.ceil(filteredProjects.length / ITEMS_PER_PAGE)
  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    return filteredProjects.slice(start, start + ITEMS_PER_PAGE)
  }, [filteredProjects, currentPage])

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

  const handleUpdateStatus = async (id: string, newStatus: ProjectStatus, projectName?: string) => {
    if (newStatus === 'approved') {
      setActionProgress({
        isOpen: true,
        title: 'Approving Project',
        subtitle: projectName ? `Project: ${projectName}` : 'Updating status & notifying...',
        progress: 10,
        message: 'Approving the project...',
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
          message: result?.discordWarning ? 'Approved with Discord notification warning' : 'Project approved successfully!',
          isCompleted: true
        }))

        if (result?.discordWarning) {
          toast.warning('Project Approved (Discord Warning)', {
            description: result.discordWarning
          })
        } else {
          toast.success('Project Approved', {
            description: `${projectName || 'The project'} has been approved.`
          })
        }

        setTimeout(() => {
          setActionProgress(prev => ({ ...prev, isOpen: false, targetId: null }))
        }, 2000)
      } catch (err: any) {
        console.error('Failed to approve project:', err)
        setActionProgress(prev => ({
          ...prev,
          error: err.message || 'Failed to approve project',
          message: 'Approval failed'
        }))
        toast.error('Status Update Failed', { description: err.message })
      }
    } else {
      updateMutation.mutate(
        { id, status: newStatus, adminId: profile?.id, adminName: profile?.discord_username },
        {
          onSuccess: () => {
            toast.success(`Project ${newStatus}`, {
              description: `The project status has been updated to ${newStatus}.`
            })
          },
          onError: (err: any) => {
            toast.error('Status Update Failed', { description: err.message })
          }
        }
      )
    }
  }

  const handleModalSubmit = async (subject: string, message: string) => {
    if (!modalConfig.project || !profile) return

    try {
      const result = await sendMessageMutation.mutateAsync({
        projectId: modalConfig.project.id,
        subject,
        message,
        type: modalConfig.type,
        adminId: profile.id,
        adminName: profile.discord_username
      })

      if (modalConfig.type === 'rejection') {
        toast.success('Project Rejected', {
          description: `Rejection notice delivered to ${modalConfig.project.name} owner's Mail inbox.`
        })
      } else if (result?.dmSent) {
        toast.success('Message Sent', {
          description: `Delivered to ${modalConfig.project.name} owner's Mail inbox and Discord DMs.`
        })
      } else {
        toast.success('Message Sent to Mail', {
          description: `Saved to ${modalConfig.project.name} owner's Mail inbox. (Discord DM could not be delivered.)`
        })
      }

      setModalConfig({ ...modalConfig, isOpen: false })
    } catch (error: any) {
      console.error('Failed to process admin action:', error)
      toast.error('Action Failed', { description: error.message || 'An error occurred.' })
    }
  }

  const handleDeleteConfirm = () => {
    if (!projectToDelete || !profile) return
    
    deleteMutation.mutate(
      { id: projectToDelete.id, adminId: profile.id, adminName: profile.discord_username },
      {
        onSuccess: () => {
          toast.success('Project Deleted', {
            description: `${projectToDelete.name} has been permanently removed.`
          })
          setProjectToDelete(null)
        },
        onError: (err: any) => {
          toast.error('Delete Failed', { description: err.message })
        }
      }
    )
  }

  if (loading) return <LoadingSpinner />

  return (
    <AnimatedPage>
      <div className="mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <FramerIn>
          <h1 className="text-3xl font-pixel text-white mb-2">Manage Projects</h1>
          <p className="text-white/40 font-headline text-sm max-w-xl">Review and moderate project submissions for the community.</p>
        </FramerIn>
        
        <FramerIn delay={0.1}>
          <div className="flex items-center justify-around lg:justify-start gap-4 sm:gap-6 bg-white/[0.02] backdrop-blur-xl border border-white/10 px-4 sm:px-6 py-4 rounded-2xl">
            <div className="text-center min-w-[70px]">
              <div className="text-realm-green font-pixel text-xl leading-none mb-1">
                {projects.filter(p => p.status === 'pending').length}
              </div>
              <div className="text-[9px] sm:text-[10px] font-headline text-white/40 uppercase font-bold tracking-widest">To Review</div>
            </div>
            <div className="w-px h-8 bg-white/10" />
            <div className="text-center min-w-[70px]">
              <div className="text-white font-pixel text-xl leading-none mb-1">{projects.length}</div>
              <div className="text-[9px] sm:text-[10px] font-headline text-white/40 uppercase font-bold tracking-widest">Total</div>
            </div>
          </div>
        </FramerIn>
      </div>

      <FramerIn delay={0.15} className="mb-6 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center sticky top-[72px] lg:top-0 z-30 bg-zinc-950/80 backdrop-blur-xl p-4 -mx-4 rounded-2xl border-b border-white/10 lg:border-none lg:bg-transparent lg:backdrop-blur-none lg:p-0 lg:mx-0">
        <div className="relative w-full sm:w-96">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-base text-white/20">search</span>
          <input 
            type="text"
            placeholder="Search by name..."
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
              {f.label} {f.id === 'review' && projects.filter(p => p.status === 'pending').length > 0 && (
                <span className="ml-2 bg-zinc-950/20 text-zinc-950 px-2 py-0.5 rounded-full text-[10px]">
                  {projects.filter(p => p.status === 'pending').length}
                </span>
              )}
            </button>
          ))}
        </div>
      </FramerIn>

      <FramerIn delay={0.2} className="bg-white/[0.02] backdrop-blur-2xl border border-white/10 rounded-2xl overflow-hidden min-h-[500px]">
        <div className="overflow-x-auto min-h-[500px]">
          <table className="w-full text-left font-headline text-sm border-collapse">
            <thead>
              <tr className="bg-white/[0.02] border-b border-white/10 text-white/30 uppercase tracking-[0.2em] text-[10px] font-bold">
                <th className="px-6 py-5">Project Details</th>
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
              {paginatedProjects.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-20 text-center border-dashed">
                    <span className="material-symbols-outlined text-4xl text-white/10 mb-4 block">inventory_2</span>
                    <p className="text-white/40 font-headline">No projects found matching your criteria.</p>
                  </td>
                </tr>
              ) : (
                paginatedProjects.map(project => (
                  <motion.tr 
                    key={project.id} 
                    variants={{
                      hidden: { opacity: 0, y: 10 },
                      visible: { opacity: 1, y: 0 }
                    }}
                    className="hover:bg-white/[0.02] transition-colors group cursor-pointer"
                    onClick={() => navigate(`/projects/${project.slug || project.id}`)}
                  >
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center border border-white/10 overflow-hidden flex-shrink-0">
                          {project.icon_url ? (
                            <img src={project.icon_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="material-symbols-outlined text-white/20 text-xl">inventory_2</span>
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-white/70 group-hover:text-white transition-colors">{project.name}</div>
                          <div className="text-xs text-white/40 font-mono mt-0.5 flex flex-col gap-1">
                            <div className="flex items-center gap-1.5 opacity-80">
                              <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-tighter">Owner ID</span>
                              <span>
                                {project.owner_id.split('-')[0]}...
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-white/40 border border-white/10 px-2 py-0.5 rounded-md bg-white/5">
                        {project.type}
                      </span>
                    </td>
                    <td className="px-6 py-5 text-white/60 font-medium">
                      {project.category}
                    </td>
                    <td className="px-6 py-5">
                      <div className={`inline-flex items-center gap-1.5 text-[10px] font-headline font-bold uppercase tracking-wider ${
                        project.status === 'approved' ? 'text-realm-green' :
                        project.status === 'rejected' ? 'text-red-400' :
                        'text-orange-400'
                      }`}>
                        <span className="material-symbols-outlined text-[14px]">
                          {project.status === 'approved' ? 'check' : project.status === 'rejected' ? 'close' : 'schedule'}
                        </span>
                        {project.status}
                      </div>
                    </td>
                    <td className="px-6 py-5 text-right">
                      <div className="flex justify-end gap-2 opacity-100 transition-opacity duration-300">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setModalConfig({ isOpen: true, type: 'contact', project })
                          }}
                          disabled={updateMutation.isPending || actionProgress.isOpen}
                          className="w-10 h-10 rounded-lg bg-blue-500/10 text-blue-500 hover:bg-blue-500 hover:text-white flex items-center justify-center transition-all duration-300 border border-blue-500/20 group/btn disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Contact Owner"
                        >
                          <span className="material-symbols-outlined text-[20px] group-hover/btn:scale-110 transition-transform">mail</span>
                        </button>
                        {project.status !== 'approved' && (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation()
                              handleUpdateStatus(project.id, 'approved', project.name)
                            }}
                            disabled={updateMutation.isPending || actionProgress.isOpen}
                            className={`w-10 h-10 rounded-lg bg-realm-green/10 text-realm-green hover:bg-realm-green hover:text-zinc-950 flex items-center justify-center transition-all duration-300 border border-realm-green/20 group/btn ${
                              actionProgress.targetId === project.id 
                                ? 'opacity-80 cursor-wait' 
                                : (updateMutation.isPending || actionProgress.isOpen ? 'opacity-40 cursor-not-allowed' : '')
                            }`}
                            title="Approve"
                          >
                            {actionProgress.targetId === project.id ? (
                              <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                            ) : (
                              <span className="material-symbols-outlined text-[20px] group-hover/btn:scale-110 transition-transform">check</span>
                            )}
                          </button>
                        )}
                        {project.status !== 'rejected' && (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation()
                              setModalConfig({ isOpen: true, type: 'rejection', project })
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
                            setProjectToDelete(project)
                          }}
                          disabled={updateMutation.isPending || actionProgress.isOpen}
                          className="w-10 h-10 rounded-lg bg-zinc-800/50 text-zinc-400 hover:bg-red-500 hover:text-white flex items-center justify-center transition-all duration-300 border border-zinc-700/50 hover:border-red-500 group/btn disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Delete Project"
                        >
                          <span className="material-symbols-outlined text-[20px] group-hover/btn:scale-110 transition-transform">delete</span>
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                ))
              )}
            </motion.tbody>
          </table>
        </div>

            {totalPages > 1 && (
              <div className="flex justify-center mt-8 pb-4">
                <div className="flex items-center gap-2 bg-zinc-900 border border-white/10 p-2 rounded-xl">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-2 text-white/40 hover:text-white hover:bg-zinc-800 rounded-lg disabled:opacity-50 disabled:hover:bg-transparent transition-colors flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-lg">chevron_left</span>
                  </button>
                  <div className="px-4 font-headline text-sm font-bold text-white">
                    Page {currentPage} of {totalPages}
                  </div>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-2 text-white/40 hover:text-white hover:bg-zinc-800 rounded-lg disabled:opacity-50 disabled:hover:bg-transparent transition-colors flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-lg">chevron_right</span>
                  </button>
                </div>
              </div>
            )}
      </FramerIn>

      <ContactOwnerModal
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig({ ...modalConfig, isOpen: false })}
        onSubmit={handleModalSubmit}
        isSubmitting={sendMessageMutation.isPending || updateMutation.isPending}
        title={modalConfig.type === 'rejection' ? 'Reject Project Listing' : 'Contact Owner'}
        submitLabel={modalConfig.type === 'rejection' ? 'Reject & Send' : 'Send Message'}
        type={modalConfig.type}
      />

      <ConfirmationModal
        isOpen={!!projectToDelete}
        onClose={() => setProjectToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Project Listing"
        message={`Are you sure you want to permanently delete "${projectToDelete?.name}"? This action will remove all associated files and media from storage. This cannot be undone.`}
        confirmLabel="Delete Permanently"
        isLoading={deleteMutation.isPending}
        isDangerous={true}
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
