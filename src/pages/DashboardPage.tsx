import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { toast } from 'sonner'
import { createPortal } from 'react-dom'
import { useIsMobile } from '../hooks/useMediaQuery'
import { useLocation, useNavigate, useSearchParams, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useQueryClient } from '@tanstack/react-query'
import { useUserServers, useUserProjects, useSavedProjects, useSavedServers } from '../hooks/queries'
import { useDeleteServerMutation, useDeleteProjectMutation, useToggleProjectSaveMutation, useToggleServerSaveMutation } from '../hooks/mutations'
import { EmptyState, LoadingSpinner } from '../components/FeedbackStates'
import { DirectoryServerCard } from '../components/DirectoryServerCard'
import { ProjectCard } from '../components/ProjectCard'
import { SponsorServerCard } from '../components/SponsorServerCard'
import { MinecraftActionButton } from '../components/MinecraftActionButton'
import { Pencil, Trash2, Check, Palette, Server as ServerIcon, Folder, Bookmark, BookmarkMinus } from 'lucide-react'
import { AnimatedPage } from '../components/AnimatedPage'
import { FramerIn } from '../components/FramerIn'
import { motion, AnimatePresence } from 'framer-motion'
const RoleSelectionModal = lazy(() => import('../components/RoleSelectionModal').then(m => ({ default: m.RoleSelectionModal })))
const ProjectSelectionModal = lazy(() => import('../components/ProjectSelectionModal').then(m => ({ default: m.ProjectSelectionModal })))
import { PayPalButtons, PayPalScriptProvider } from '@paypal/react-paypal-js'
import diamondIcon from '../assets/category/16469-diamond.png'
import snowBlocksBg from '../assets/sponsors/Key art Snow Blocks cr,Ilya Vdovyuk.jpg'
import heartIcon from '../assets/blog/minecraftheart.png'
import { supabase } from '../lib/supabase'
import { slugify } from '../lib/urlUtils'
import { SPONSOR_BORDER_THEMES, getSponsorBorderTheme } from '../lib/sponsorThemes'
import type { Server } from '../types'
import directoryHero from '../assets/hero/directoryhero.jpg'
import mcWorldIcon from '../assets/homepage/mcworld.webp'

const successGif = '/upgrades/4364-verification-icon.gif'

function SponsorSettingsItem({ server, onRefetch, defaultOpen = false }: { server: Server, onRefetch: () => void, defaultOpen?: boolean }) {
  const queryClient = useQueryClient()
  const [isOpen, setIsOpen] = useState(defaultOpen)
  const [selectedColor, setSelectedColor] = useState(server.sponsor_border_color || 'diamond')
  const [isSaving, setIsSaving] = useState(false)
  const previewTheme = getSponsorBorderTheme(selectedColor)

  useEffect(() => {
    if (defaultOpen) setIsOpen(true)
  }, [defaultOpen])

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const { error } = await supabase
        .from('servers' as any)
        .update({ sponsor_border_color: selectedColor } as any)
        .eq('id', server.id)
      
      if (error) throw error

      queryClient.setQueryData<Server[]>(['sponsors'], (old) =>
        old?.map((s) => (s.id === server.id ? { ...s, sponsor_border_color: selectedColor } : s))
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sponsors'] }),
        queryClient.invalidateQueries({ queryKey: ['servers'] }),
        queryClient.invalidateQueries({ queryKey: ['server'] }),
        queryClient.invalidateQueries({ queryKey: ['userServers'] }),
        queryClient.invalidateQueries({ queryKey: ['savedServers'] }),
      ])

      toast.success('Border color updated!', {
        description: `${server.name} now uses the ${previewTheme.label} theme.`
      })
      onRefetch()
    } catch (err: any) {
      toast.error('Failed to update color', { description: err.message })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="bg-[#313233] border-4 border-[#101010] shadow-[6px_6px_0_rgba(0,0,0,0.45)] relative overflow-hidden">
      <div className="absolute inset-0 border-t-2 border-l-2 border-white/10 pointer-events-none z-10" />
      <div className="absolute inset-0 border-b-2 border-r-2 border-black/40 pointer-events-none z-10" />

      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center gap-3.5 sm:gap-4 p-4 hover:bg-white/[0.03] active:bg-black/10 transition-colors text-left relative z-0"
      >
        <div className="w-11 h-11 bg-zinc-900 border-2 border-[#101010] shadow-[2px_2px_0_rgba(0,0,0,0.45)] overflow-hidden shrink-0">
          {server.icon_url ? (
            <img src={server.icon_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-zinc-400 font-pixel text-[8px]">
              {server.name.substring(0, 2).toUpperCase()}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="font-pixel text-[10px] md:text-xs text-white truncate drop-shadow-[1px_1px_0_rgba(0,0,0,0.8)]">
            {server.name}
          </h3>
          <p className="text-zinc-400 font-headline text-[10px] mt-1">
            Sponsored until {new Date(server.sponsored_until!).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </p>
        </div>

        <div className="w-7 h-7 bg-[#2b2b2b] border-2 border-t-white/20 border-l-white/20 border-b-black/90 border-r-black/90 shadow-[2px_2px_0_rgba(0,0,0,0.4)] flex items-center justify-center shrink-0">
          <motion.div
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            className="flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-zinc-300 text-base leading-none">expand_more</span>
          </motion.div>
        </div>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="bg-zinc-950/60 border-t-4 border-[#101010] px-4 pb-5 pt-4 relative">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 mb-3.5 mt-0.5">
                <div className="flex items-center gap-2">
                  <Palette className="w-3.5 h-3.5 text-realm-green shrink-0" />
                  <p className="font-pixel text-[8px] sm:text-[9px] text-zinc-200 uppercase tracking-wider">
                    Change Card Border Color
                  </p>
                </div>
                <span className="font-headline text-[10px] text-zinc-400">
                  Selected: <span className={`${previewTheme.accent} font-bold`}>{previewTheme.label}</span>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-5">
                {SPONSOR_BORDER_THEMES.map((color) => {
                  const isSelected = selectedColor === color.id
                  return (
                    <button
                      key={color.id}
                      type="button"
                      onClick={() => setSelectedColor(color.id)}
                      className={`flex items-center gap-2 p-2 rounded-none border-2 text-left transition-all active:translate-y-0.5 active:shadow-none ${
                        isSelected
                          ? 'bg-[#206324]/30 border-t-[#6be377] border-l-[#6be377] border-b-[#101010] border-r-[#101010] text-white shadow-[2px_2px_0_rgba(0,0,0,0.5)]'
                          : 'bg-[#2b2b2b] hover:bg-[#383838] border-t-white/20 border-l-white/20 border-b-black/90 border-r-black/90 text-zinc-300 shadow-[2px_2px_0_rgba(0,0,0,0.4)]'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 sm:w-5 sm:h-5 rounded-none ${color.swatchBg} border border-[#101010] shadow-[inset_1px_1px_0_rgba(255,255,255,0.35),inset_-1px_-1px_0_rgba(0,0,0,0.35)] shrink-0`}
                      />
                      <span className="font-headline font-bold text-[10px] sm:text-[11px] truncate">
                        {color.label}
                      </span>
                      {isSelected && (
                        <Check className="w-3 h-3 text-realm-green ml-auto shrink-0" />
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-3 border-t border-white/5">
                <Link
                  to={`/server/${server.slug || slugify(server.name)}`}
                  className="bg-[#2b2b2b] hover:bg-[#383838] active:bg-[#202020] border-2 border-t-white/25 border-l-white/25 border-b-black/90 border-r-black/90 text-zinc-200 px-3.5 py-2 rounded-none font-pixel uppercase tracking-wider text-[8px] sm:text-[9px] shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-0.5 active:shadow-none inline-flex items-center justify-center gap-1.5 transition-all"
                >
                  <span>View Listing</span>
                  <span className="material-symbols-outlined text-[12px] text-zinc-300">arrow_forward</span>
                </Link>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || selectedColor === (server.sponsor_border_color || 'diamond')}
                  className="bg-[#206324] hover:bg-[#28792d] active:bg-[#1a521e] border-2 border-t-[#6be377]/50 border-l-[#6be377]/50 border-b-black/90 border-r-black/90 text-white px-4 py-2 rounded-none font-pixel uppercase tracking-wider text-[9px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[#206324] inline-flex items-center justify-center gap-1.5 transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                >
                  <Check className="w-3 h-3 text-white" />
                  <span>{isSaving ? 'Saving...' : 'Save Color'}</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}


export function DashboardPage() {
  const isMobile = useIsMobile()
  const { user, profile, hasPremiumPerks, isAdmin } = useAuth()
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const actionParam = searchParams.get('action')
  const tabParam = searchParams.get('tab')
  const targetSponsorSlug = (location.state as { sponsorServerSlug?: string | null } | null)?.sponsorServerSlug ?? null
  const lastScrolledHashRef = useRef<string | null>(null)
  const [activeTab, setActiveTab] = useState<'servers' | 'projects' | 'saved'>(
    (tabParam as 'servers' | 'projects' | 'saved') || 'servers'
  )
  
  useEffect(() => {
    if (tabParam && ['servers', 'projects', 'saved'].includes(tabParam)) {
      setActiveTab(tabParam as 'servers' | 'projects' | 'saved')
    }
  }, [tabParam])
  
  const { data: servers = [], isLoading: loadingServers, refetch } = useUserServers(user?.id)
  const { data: projects = [], isLoading: loadingProjects } = useUserProjects(user?.id)
  const { data: savedProjects = [] } = useSavedProjects(user?.id)
  const { data: savedServers = [] } = useSavedServers(user?.id)
  const limit = hasPremiumPerks ? 5 : 1
  const hasReachedLimit = servers.length >= limit
  const projectLimit = isAdmin ? 5 : 1
  const hasReachedProjectLimit = projects.length >= projectLimit
  const deleteServerMutation = useDeleteServerMutation()
  const deleteProjectMutation = useDeleteProjectMutation()
  const toggleSaveMutation = useToggleProjectSaveMutation()
  const toggleServerSaveMutation = useToggleServerSaveMutation()
  
  const handleUnsave = (projectId: string) => {
    if (!user) return
    toggleSaveMutation.mutate({
      projectId,
      userId: user.id,
      isSaving: false
    }, {
      onSuccess: () => {
        toast('Project Unsaved', { icon: <BookmarkMinus className="w-4 h-4 text-zinc-400" /> })
      }
    })
  }

  const handleUnsaveServer = (serverId: string) => {
    if (!user) return
    toggleServerSaveMutation.mutate({
      serverId,
      userId: user.id,
      isSaving: false
    }, {
      onSuccess: () => {
        toast('Server Unsaved', { icon: <BookmarkMinus className="w-4 h-4 text-zinc-400" /> })
      }
    })
  }

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [deleteName, setDeleteName] = useState('')
  const [deleteType, setDeleteType] = useState<'server' | 'project'>('server')
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false)
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false)

  // Sponsoring states
  const [selectedSponsorServerId, setSelectedSponsorServerId] = useState('')
  const [sponsoredServerName, setSponsoredServerName] = useState('')
  const [isSponsorProcessing, setIsSponsorProcessing] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const approvedServers = servers.filter(s => s.status === 'approved')

  // Lock body scroll when any modal is open
  useEffect(() => {
    if (deleteId || isRoleModalOpen || isProjectModalOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [deleteId, isRoleModalOpen])

  // Handle hash scrolling for #sponsor and #your-sponsors
  useEffect(() => {
    const hash = location.hash
    if (hash !== '#sponsor' && hash !== '#your-sponsors') {
      lastScrolledHashRef.current = null
      return
    }
    if (activeTab !== 'servers') {
      setActiveTab('servers')
      return
    }
    if (loadingServers || loadingProjects || servers.length === 0) return
    if (lastScrolledHashRef.current === hash) return

    const targetId = hash === '#your-sponsors' ? 'your-sponsors-section' : 'sponsor-section'
    const timer = setTimeout(() => {
      const element = document.getElementById(targetId)
      if (element) {
        lastScrolledHashRef.current = hash
        element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [location.hash, servers, activeTab, loadingServers, loadingProjects])

  // Handle upload project action query param
  useEffect(() => {
    if (actionParam === 'upload_project') {
      setIsProjectModalOpen(true)
      setActiveTab('projects')
      searchParams.delete('action')
      setSearchParams(searchParams, { replace: true })
    }
  }, [actionParam, searchParams, setSearchParams])

  const handleDeleteClick = (id: string, name: string, type: 'server' | 'project' = 'server') => {
    setDeleteId(id)
    setDeleteName(name)
    setDeleteType(type)
  }

  const confirmDelete = () => {
    if (deleteId) {
      const mutation = deleteType === 'project' ? deleteProjectMutation : deleteServerMutation
      mutation.mutate({ 
        id: deleteId, 
        adminId: user?.id, 
        adminName: profile?.discord_username 
      }, {
        onSuccess: () => setDeleteId(null)
      })
    }
  }

  const isDeleting = deleteServerMutation.isPending || deleteProjectMutation.isPending

  if (loadingServers || loadingProjects) return <AnimatedPage className="min-h-[70vh]"><div /></AnimatedPage>

  if (isSuccess) {
    return (
      <AnimatedPage className="min-h-[70vh] flex items-center justify-center px-4 py-12 text-center">
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="relative bg-zinc-900 border border-realm-green/30 p-8 md:p-12 rounded-xl shadow-2xl overflow-hidden max-w-lg w-full mx-auto"
        >
          {/* Background Image with Overlay */}
          <div className="absolute inset-0 z-0">
            <img src={directoryHero} alt="" className="w-full h-full object-cover opacity-40" />
            <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/90 via-zinc-950/70 to-zinc-950/90" />
          </div>

          <div className="relative z-10">
            <div className="w-16 h-16 md:w-24 md:h-24 flex items-center justify-center mx-auto mb-6">
              <img src={successGif} alt="Success" className="w-full h-full object-contain" />
            </div>
            <h1 className="font-pixel text-xl md:text-2xl text-white mb-4 uppercase drop-shadow-lg">Payment Successful!</h1>
            <p className="text-zinc-300 font-headline text-xs md:text-sm mb-8 max-w-md mx-auto drop-shadow-md leading-relaxed">
              <span className="text-realm-green font-bold">{sponsoredServerName || 'Your server'}</span> has been successfully sponsored! It is now featured in the Sponsors section at the top of the directory page. Thank you for your support!
            </p>
            <MinecraftActionButton
              label="Go to Dashboard"
              onClick={() => {
                setSponsoredServerName('')
                setIsSuccess(false)
              }}
              leftIcon={
                <span className="material-symbols-outlined text-[13px] text-white">dashboard</span>
              }
            />
          </div>
        </motion.div>
      </AnimatedPage>
    )
  }

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {deleteId && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDeleteId(null)}
                className={`absolute inset-0 bg-black/80 ${isMobile ? 'backdrop-blur-sm' : 'backdrop-blur-md'}`}
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 20 }}
                className="relative w-full max-w-[320px] bg-zinc-900 border border-zinc-800 p-5 rounded-xl shadow-2xl"
              >
                <div className="text-center mb-4">
                  <div className="text-red-500 mb-2 opacity-80">
                    <span className="material-symbols-outlined text-xl">delete</span>
                  </div>
                  <h3 className="text-base font-pixel text-white mb-1 uppercase tracking-wide">Delete Listing?</h3>
                  <p className="text-zinc-500 font-headline text-[10px] leading-relaxed">
                    Permanently remove <span className="text-zinc-300 font-bold">"{deleteName}"</span>?
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button 
                    onClick={() => setDeleteId(null)}
                    className="py-2.5 rounded-lg bg-zinc-800 text-white font-headline font-bold text-[10px] hover:bg-zinc-700 transition-colors uppercase tracking-widest"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={confirmDelete}
                    disabled={isDeleting}
                    className="py-2.5 rounded-lg bg-red-500 text-white font-headline font-bold text-[10px] hover:bg-red-600 transition-colors shadow-lg shadow-red-500/20 disabled:opacity-50 uppercase tracking-widest"
                  >
                    {isDeleting ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <Suspense fallback={null}>
        <RoleSelectionModal 
          isOpen={isRoleModalOpen}
          onClose={() => setIsRoleModalOpen(false)}
          onSelect={(role) => {
            setIsRoleModalOpen(false)
            navigate(`/submit?role=${role}`)
          }}
        />

        <ProjectSelectionModal 
          isOpen={isProjectModalOpen}
          onClose={() => setIsProjectModalOpen(false)}
        />
      </Suspense>

      <AnimatedPage className="w-full max-w-7xl mx-auto px-8 py-12">
        <FramerIn delay={0.1} className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="grid grid-cols-3 sm:inline-flex items-center bg-[#121212] border-2 border-[#101010] border-t-black/90 border-l-black/90 border-b-white/15 border-r-white/15 p-1 gap-1 w-full sm:w-auto shadow-[inset_2px_2px_0_rgba(0,0,0,0.6)]">
            {[
              { id: 'servers' as const, label: 'Servers', icon: ServerIcon, activeClass: 'bg-[#206324] border-t-[#6be377]/50 border-l-[#6be377]/50' },
              { id: 'projects' as const, label: 'Projects', icon: Folder, activeClass: 'bg-[#1e4d9b] border-t-[#6ea8ff]/50 border-l-[#6ea8ff]/50' },
              { id: 'saved' as const, label: 'Saved', icon: Bookmark, activeClass: 'bg-[#9a4b12] border-t-[#ffb066]/50 border-l-[#ffb066]/50' },
            ].map((tab) => {
              const Icon = tab.icon
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-2 sm:px-4 py-2 font-pixel text-[9px] sm:text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 sm:gap-2 transition-colors rounded-none whitespace-nowrap ${
                    isActive ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]' : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="dashboard-tab-slider"
                      transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }}
                      className={`absolute inset-0 border-2 border-b-black/90 border-r-black/90 shadow-[2px_2px_0_rgba(0,0,0,0.6)] ${tab.activeClass}`}
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10 leading-none">{tab.label}</span>
                </button>
              )
            })}
          </div>
          
          <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 w-full sm:w-auto">
            {activeTab === 'projects' && (
              <div className="flex-shrink-0 relative group/limit">
                <button 
                  onClick={() => {
                    if (hasReachedProjectLimit) {
                      toast.warning('Limit Reached', {
                        description: `You have reached the maximum limit of ${projectLimit} projects.`
                      })
                    } else {
                      setIsProjectModalOpen(true)
                    }
                  }}
                  className={`border-2 border-b-black/90 border-r-black/90 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-none font-press-start uppercase tracking-wider text-[8px] sm:text-[9px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none flex items-center justify-center gap-1.5 group transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                    hasReachedProjectLimit 
                      ? 'bg-[#1f1f1f] hover:bg-[#282828] active:bg-[#1a1a1a] border-t-white/10 border-l-white/10 text-zinc-500' 
                      : 'bg-[#2b2b2b] hover:bg-[#383838] active:bg-[#202020] border-t-white/30 border-l-white/30 text-zinc-200 hover:text-white'
                  }`}
                >
                  <span className={`material-symbols-outlined text-[13px] md:text-[14px] group-hover:scale-110 transition-transform ${hasReachedProjectLimit ? 'text-zinc-500' : 'text-blue-400'}`}>add_circle</span>
                  <span>New Project</span>
                </button>
              </div>
            )}

            {activeTab === 'servers' && (
              <div className="flex-shrink-0 relative group/limit">
                <button 
                  onClick={() => {
                    if (hasReachedLimit) {
                      if (!hasPremiumPerks) {
                        toast.info('Explorer+ Feature', {
                          description: 'Upgrade to Explorer+ to list up to 5 servers!'
                        })
                      } else {
                        toast.warning('Limit Reached', {
                          description: `You have reached the maximum limit of ${limit} listings.`
                        })
                      }
                    } else {
                      setIsRoleModalOpen(true)
                    }
                  }}
                  className={`border-2 border-b-black/90 border-r-black/90 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-none font-press-start uppercase tracking-wider text-[8px] sm:text-[9px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none flex items-center justify-center gap-1.5 group transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                    hasReachedLimit 
                      ? 'bg-[#2b2b2b] hover:bg-[#383838] active:bg-[#202020] border-t-white/20 border-l-white/20 text-zinc-400' 
                      : 'bg-[#206324] hover:bg-[#28792d] active:bg-[#1a521e] border-t-[#6be377]/50 border-l-[#6be377]/50 text-white'
                  }`}
                >
                  <img 
                    src={mcWorldIcon} 
                    alt="" 
                    className={`w-3.5 h-3.5 object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] ${hasReachedLimit ? 'opacity-40 grayscale' : ''}`} 
                  />
                  <span>New Server</span>
                </button>
              </div>
            )}

            {activeTab === 'saved' && (
              <div className="flex-shrink-0">
                <Link
                  to="/servers"
                  className="bg-[#9a4b12] hover:bg-[#b55815] active:bg-[#7d3c0e] border-2 border-t-[#ffb066]/50 border-l-[#ffb066]/50 border-b-black/90 border-r-black/90 text-white px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-none font-press-start uppercase tracking-wider text-[8px] sm:text-[9px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none flex items-center justify-center gap-1.5 group transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                >
                  <span className="material-symbols-outlined text-[13px] md:text-[14px]">explore</span>
                  <span>Browse</span>
                </Link>
              </div>
            )}
          </div>
        </FramerIn>


      {activeTab === 'servers' && (
        <>
      {servers.length === 0 ? (
        <FramerIn delay={0.4}>
          <EmptyState 
            title="No Listings Found" 
            message="You haven't submitted any servers or realms yet. Click 'New Server/Realm' to get started." 
          />
        </FramerIn>
      ) : (
        <motion.div 
          initial="hidden"
          animate="visible"
          variants={{
            hidden: { opacity: 0 },
            visible: {
              opacity: 1,
              transition: {
                staggerChildren: isMobile ? 0 : 0.03,
                delayChildren: isMobile ? 0 : 0.15
              }
            }
          }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4"
        >
          {servers.map(server => {
            const isSponsored = server.is_sponsored && server.sponsored_until && new Date(server.sponsored_until) > new Date();
            const cardProps = {
              server,
              showStatus: true,
              showRole: false,
              hideVotes: true,
              hideRatings: true,
              actions: (
                <div className="flex items-center gap-2 w-full">
                  <button 
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      navigate(`/submit/${server.id}`)
                    }}
                    className="text-[10px] md:text-xs font-bold text-zinc-400 hover:text-zinc-300 px-3 md:px-4 py-2 bg-zinc-800/50 rounded-md transition-colors border border-zinc-700/50 flex-1 flex items-center justify-center gap-2 hover:bg-zinc-700/50"
                  >
                    <Pencil className="w-3 h-3" />
                    Edit Server
                  </button>
                  <button 
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      handleDeleteClick(server.id, server.name)
                    }}
                    className="p-2 text-zinc-400 hover:text-zinc-300 bg-zinc-800/50 rounded-md transition-colors border border-zinc-700/50 flex items-center justify-center hover:bg-zinc-700/50"
                    title="Delete Listing"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            };

            return (
              <motion.div 
                key={server.id} 
                variants={{
                  hidden: { opacity: 0, y: 20 },
                  visible: { opacity: 1, y: 0 }
                }}
                className="relative group"
              >
                {isSponsored ? (
                  <SponsorServerCard {...cardProps} />
                ) : (
                  <DirectoryServerCard {...cardProps} />
                )}
              </motion.div>
            );
          })}
        </motion.div>
      )}
      </>
      )}

      {activeTab === 'projects' && (
        <>
        {projects.length === 0 ? (
          <FramerIn delay={0.4}>
            <EmptyState 
              title="No Projects Found" 
              message="You haven't submitted any projects yet. Click 'New Project' to get started." 
            />
          </FramerIn>
        ) : (
          <motion.div 
            initial="hidden"
            animate="visible"
            variants={{
              hidden: { opacity: 0 },
              visible: { opacity: 1, transition: { staggerChildren: isMobile ? 0 : 0.03, delayChildren: isMobile ? 0 : 0.15 } }
            }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4"
          >
            {projects.map((project: any) => (
              <motion.div key={project.id} variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="relative">
                <ProjectCard
                  project={project}
                  showStatus={true}
                  actions={
                    <div className="flex items-center gap-2 w-full">
                      <button 
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          navigate(`/submit/project?id=${project.id}`)
                        }}
                        className="text-[10px] md:text-xs font-bold text-zinc-400 hover:text-zinc-300 px-3 py-1.5 md:py-2 bg-zinc-800/50 rounded-md border border-zinc-700/50 flex-1 flex items-center justify-center gap-2 transition-colors hover:bg-zinc-700/50"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit Project
                      </button>
                      <button 
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          handleDeleteClick(project.id, project.name, 'project')
                        }}
                        className="p-1.5 md:p-2 text-zinc-400 hover:text-zinc-300 bg-zinc-800/50 rounded-md transition-colors border border-zinc-700/50 flex items-center justify-center hover:bg-zinc-700/50"
                        title="Delete Listing"
                      >
                        <Trash2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
                      </button>
                    </div>
                  }
                />
              </motion.div>
            ))}
          </motion.div>
        )}
        </>
      )}

      {activeTab === 'saved' && (
        <>
        {savedProjects.length === 0 && savedServers.length === 0 ? (
          <FramerIn delay={0.4}>
            <EmptyState 
              title="No Saved Items" 
              message="You haven't saved any servers or projects yet. Browse the directory and click the save icon to add items here." 
            />
          </FramerIn>
        ) : (
          <div className="space-y-4">
            <motion.div 
              initial="hidden"
              animate="visible"
              variants={{
                hidden: { opacity: 0 },
                visible: { opacity: 1, transition: { staggerChildren: isMobile ? 0 : 0.03, delayChildren: isMobile ? 0 : 0.1 } }
              }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4"
            >
              {[
                ...savedServers.map((s: any) => ({ ...s, _isServer: true })),
                ...savedProjects.map((p: any) => ({ ...p, _isProject: true }))
              ].map((item: any) => (
                <motion.div key={item.id} variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="relative">
                  {item._isServer ? (
                    <DirectoryServerCard 
                      server={item}
                      actions={
                        <div className="flex items-center gap-2 w-full justify-end">
                          <button 
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              handleUnsaveServer(item.id)
                            }}
                            className="text-[10px] md:text-xs font-bold text-zinc-400 hover:text-zinc-300 px-3 py-1.5 md:py-2 bg-zinc-800/50 rounded-md border border-zinc-700/50 flex items-center justify-center gap-2 transition-colors hover:bg-zinc-700/50"
                            title="Unsave Server"
                          >
                            <BookmarkMinus className="w-3.5 h-3.5 md:w-4 md:h-4" />
                            Unsave
                          </button>
                        </div>
                      }
                    />
                  ) : (
                    <ProjectCard 
                      project={item} 
                      showStatus={false}
                      actions={
                        <div className="flex items-center gap-2 w-full justify-end">
                          <button 
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              handleUnsave(item.id)
                            }}
                            className="text-[10px] md:text-xs font-bold text-zinc-400 hover:text-zinc-300 px-3 py-1.5 md:py-2 bg-zinc-800/50 rounded-md border border-zinc-700/50 flex items-center justify-center gap-2 transition-colors hover:bg-zinc-700/50"
                            title="Unsave Project"
                          >
                            <BookmarkMinus className="w-3.5 h-3.5 md:w-4 md:h-4" />
                            Unsave
                          </button>
                        </div>
                      }
                    />
                  )}
                </motion.div>
              ))}
            </motion.div>
          </div>
        )}
        </>
      )}

      {/* Your Sponsors Section */}
      {activeTab === 'servers' && (() => {
        const sponsoredServers = servers.filter(s => s.is_sponsored && s.sponsored_until && new Date(s.sponsored_until) > new Date())
        if (sponsoredServers.length === 0) return null

        return (
          <div id="your-sponsors-section" className="mt-12 border-t border-zinc-800 pt-10 scroll-mt-24">
            <FramerIn delay={0.5}>
              <div className="mb-6 flex items-center gap-3">
                <img src={diamondIcon} alt="" className="w-6 h-6 object-contain" />
                <h2 className="font-pixel text-xs md:text-sm text-white uppercase">Your Sponsors</h2>
                <div className="h-px flex-1 bg-zinc-800" />
              </div>

              <div className="space-y-4">
                {sponsoredServers.map((server, index) => {
                  const shouldAutoOpen =
                    location.hash === '#your-sponsors' &&
                    (targetSponsorSlug
                      ? (server.slug || slugify(server.name)) === targetSponsorSlug
                      : index === 0)
                  return (
                    <SponsorSettingsItem
                      key={server.id}
                      server={server}
                      onRefetch={refetch}
                      defaultOpen={shouldAutoOpen}
                    />
                  )
                })}
              </div>
            </FramerIn>
          </div>
        )
      })()}

      {/* Sponsor Section */}
      {activeTab === 'servers' && (
      <div id="sponsor-section" className="mt-16 border-t border-zinc-800 pt-16 max-w-4xl mx-auto">
        <FramerIn delay={0.6}>
          <div className="text-center mb-10">
            <h2 className="font-pixel text-lg md:text-xl text-white uppercase mb-3 flex items-center justify-center gap-3">
              <img src={diamondIcon} alt="" className="w-8 h-8 md:w-10 md:h-10 object-contain" />
              Sponsor Your Server
            </h2>
            <p className="text-zinc-500 font-headline text-xs md:text-sm">
              Pin your server/realm to the Sponsors section at the top of the directory page for maximum visibility.
            </p>
          </div>

          <div className="bg-[#313233] border-4 border-[#101010] p-6 md:p-8 shadow-[8px_8px_0_rgba(0,0,0,0.5)] relative overflow-hidden group">
            {/* Inner Highlight Borders */}
            <div className="absolute inset-0 border-t-4 border-l-4 border-white/10 pointer-events-none" />
            <div className="absolute inset-0 border-b-4 border-r-4 border-black/40 pointer-events-none" />
            
            {/* Background Image overlay */}
            <img src={snowBlocksBg} loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover opacity-20 group-hover:opacity-30 transition-opacity pointer-events-none" alt="" />
            
            {/* Background Gradient overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-zinc-950/40 via-transparent to-zinc-950/40 pointer-events-none" />
            
            <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <div className="inline-block bg-[#5ce1e6] text-zinc-950 px-3 py-1 border-2 border-black/20 shadow-[2px_2px_0_rgba(0,0,0,0.3)] font-headline font-black text-[10px] uppercase tracking-tighter mb-4">
                  Boost Exposure
                </div>
                <h3 className="font-pixel text-md text-white uppercase mb-2 drop-shadow-[2px_2px_0_rgba(0,0,0,0.8)]">
                  30-Day Sponsorship Slot
                </h3>
                <div className="flex items-baseline gap-2 mb-6">
                  <span className="text-3xl font-pixel text-[#5ce1e6] drop-shadow-[2px_2px_0_rgba(0,0,0,0.8)]">
                    {hasPremiumPerks ? '$6.99' : '$9.99'}
                  </span>
                  {!hasPremiumPerks && (
                    <span className="text-zinc-500 font-headline text-xs line-through">$14.99</span>
                  )}
                  {hasPremiumPerks && (
                    <span className="text-[#5ce1e6] font-headline text-xs px-2 py-0.5 bg-[#5ce1e6]/10 rounded border border-[#5ce1e6]/20">30% OFF</span>
                  )}
                  <span className="text-zinc-500 font-headline text-xs">/ 30 days</span>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-zinc-300 font-headline text-xs">
                    <Check className="w-4 h-4 text-realm-green" />
                    Featured in top Sponsors section
                  </div>
                  <div className="flex items-center gap-3 text-zinc-300 font-headline text-xs">
                    <Check className="w-4 h-4 text-realm-green" />
                    Dynamic display to all visitors
                  </div>
                  <div className="flex items-center gap-3 text-zinc-300 font-headline text-xs">
                    <Check className="w-4 h-4 text-realm-green" />
                    Extend or renew at any time
                  </div>
                  <div className="flex items-center gap-3 text-zinc-300 font-headline text-xs">
                    <img src={heartIcon} alt="" className="w-4 h-4 object-contain" />
                    Supporting the platform wholeheartedly
                  </div>
                </div>
              </div>

              {/* Selector and PayPal integration */}
              <div className="bg-zinc-950/40 border-2 border-[#101010] p-5 relative rounded-lg flex flex-col justify-center">
                <div className="absolute inset-0 border-t border-l border-white/5 pointer-events-none" />
                
                {approvedServers.length === 0 ? (
                  <div className="text-center py-4">
                    <p className="text-zinc-400 font-headline text-xs mb-2">
                      You don't have any approved server listings yet.
                    </p>
                    <p className="text-zinc-600 font-headline text-[10px] uppercase">
                      Submit and get a listing approved first!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-zinc-400 font-pixel text-[8px] uppercase tracking-wider mb-2">
                        Select Server to Sponsor:
                      </label>
                      <select 
                        value={selectedSponsorServerId}
                        onChange={(e) => setSelectedSponsorServerId(e.target.value)}
                        className="w-full bg-zinc-900 border-2 border-[#101010] px-3 py-2 text-white font-headline text-xs focus:border-amber-400/50 outline-none transition-all rounded"
                      >
                        <option value="" disabled>-- Choose a Listing --</option>
                        {approvedServers.map(s => {
                          const isCurrentlySponsored = s.is_sponsored && s.sponsored_until && new Date(s.sponsored_until) > new Date();
                          const sponsorLabel = isCurrentlySponsored 
                            ? ` (Sponsor active until ${new Date(s.sponsored_until!).toLocaleDateString()})`
                            : '';
                          return (
                            <option key={s.id} value={s.id}>
                              {s.name}{sponsorLabel}
                            </option>
                          )
                        })}
                      </select>
                    </div>

                    {selectedSponsorServerId && (
                      <div className="relative mt-4">
                        {isSponsorProcessing && (
                          <div className="absolute inset-0 bg-zinc-900/80 backdrop-blur-sm z-20 flex flex-col items-center justify-center rounded">
                            <LoadingSpinner />
                            <p className="text-white font-pixel text-[8px] uppercase mt-4 animate-pulse">Processing Payment...</p>
                          </div>
                        )}
                        <div className="border-4 border-[#101010] p-1 bg-white/5 rounded">
                          <PayPalScriptProvider options={{ 
                            clientId: import.meta.env.VITE_PAYPAL_CLIENT_ID || "sb",
                            currency: "USD",
                            intent: "capture"
                          }}>
                            <PayPalButtons 
                              style={{ 
                                layout: "vertical",
                                color: "gold",
                                shape: "rect",
                                label: "pay"
                              }}
                              onError={(err) => {
                                console.error("PayPal Sponsoring Error:", err);
                                toast.error("PayPal Error");
                              }}
                              disabled={isSponsorProcessing}
                              createOrder={async (_data, actions) => {
                                return actions.order.create({
                                  intent: "CAPTURE",
                                  purchase_units: [{
                                    amount: {
                                      currency_code: "USD",
                                      value: hasPremiumPerks ? "6.99" : "9.99"
                                    },
                                    description: `Sponsoring for server ${selectedSponsorServerId}`
                                  }]
                                });
                              }}
                              onApprove={async (data) => {
                                setIsSponsorProcessing(true);
                                try {
                                  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/paypal-checkout`, {
                                    method: 'POST',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
                                    },
                                    body: JSON.stringify({
                                      orderId: data.orderID,
                                      userId: user?.id,
                                      serverId: selectedSponsorServerId
                                    })
                                  });

                                  const result = await response.json();
                                  
                                  if (result.success) {
                                    const sponsoredServer = approvedServers.find(s => s.id === selectedSponsorServerId);
                                    setSponsoredServerName(sponsoredServer?.name || '');
                                    toast.success('Server Sponsored!', {
                                      description: 'Your server is now successfully sponsored for 30 days.'
                                    });
                                    setSelectedSponsorServerId('');
                                    setIsSuccess(true);
                                    await Promise.all([
                                      queryClient.invalidateQueries({ queryKey: ['sponsors'] }),
                                      queryClient.invalidateQueries({ queryKey: ['servers'] }),
                                      queryClient.invalidateQueries({ queryKey: ['server'] }),
                                      queryClient.invalidateQueries({ queryKey: ['userServers'] }),
                                    ]);
                                    refetch();
                                  } else {
                                    throw new Error(result.error || 'Failed to sponsor server');
                                  }
                                } catch (err: any) {
                                  console.error("PayPal Capture Error", err);
                                  toast.error(err.message || "Payment verification failed.");
                                } finally {
                                  setIsSponsorProcessing(false);
                                }
                              }}
                            />
                          </PayPalScriptProvider>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </FramerIn>
      </div>
      )}
    </AnimatedPage>
    </>
  )
}
