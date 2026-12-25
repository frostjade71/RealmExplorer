import { useState, useEffect, useRef } from 'react'

import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useServer, useUserVoteStatus, useServerRatings, useEntityBadges, useServerStaff, useLiveServerStatus, useTopVoters, useRecentVoters, useServerRank, useServerPlayerHistory, useServerSaves } from '../hooks/queries'
import { useVoteMutation, useSubmitRatingMutation, useSubmitReportMutation, useDeleteRatingMutation, useToggleServerSaveMutation } from '../hooks/mutations'
import { LoadingSpinner, TopLoadingBar } from '../components/FeedbackStates'
import errorImage from '../assets/error/teto-but-re.webp'
import { CategoryBadge } from '../components/CategoryBadge'
import { Globe, Copy, CheckCircle, ArrowUpSquare, Star, ExternalLink, Calendar, Clock, Flag, Mail, ChevronLeft, ChevronRight, Activity, Users, Trophy, Gift, Info, RefreshCw, Share2, FileText, TrendingUp, Medal, ThumbsUp, Eye, Bookmark, MoreVertical, Maximize2, Pencil } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { SiDiscord, SiTiktok, SiInstagram, SiYoutube, SiFacebook, SiTwitch, SiGithub, SiX, SiPatreon, SiKofi } from 'react-icons/si'
import { AnimatedPage } from '../components/AnimatedPage'
import { FramerIn } from '../components/FramerIn'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { motion, AnimatePresence, useMotionValue, useSpring } from 'framer-motion'
import { Suspense, lazy } from 'react'
import { toStaticDiscordUrl } from '../components/DiscordAvatar'

const VoteTimer = lazy(() => import('../components/VoteTimer').then(module => ({ default: module.VoteTimer })))
const VoteSuccessModal = lazy(() => import('../components/VoteSuccessModal').then(module => ({ default: module.VoteSuccessModal })))
const RatingModal = lazy(() => import('../components/RatingModal').then(module => ({ default: module.RatingModal })))
const ReportModal = lazy(() => import('../components/ReportModal').then(module => ({ default: module.ReportModal })))
const GalleryModal = lazy(() => import('../components/GalleryModal').then(module => ({ default: module.GalleryModal })))
const ServerPlayerChart = lazy(() => import('../components/ServerPlayerChart'))
import { RichText } from '../components/RichText'
import { toast } from 'sonner'
import { useIsMobile } from '../hooks/useMediaQuery'

// Type Icons
import serverTypeIcon from '../assets/category/gif/6128-minecraft.gif'
import realmTypeIcon from '../assets/category/gif/9677-minecraftnetherportalblock (2).gif'

// Leaderboard Podium Icons
import firstPlaceIcon from '../assets/leaderboards/5336-1st.png'
import secondPlaceIcon from '../assets/leaderboards/6308-2nd.png'
import thirdPlaceIcon from '../assets/leaderboards/4162-3rd.png'

// Frames
import goldFrame from '../assets/frames/gold-frame3.webp'
const goldIngot = '/upgrades/9515-mc-gold-ingot.png'
const goldenBg = '/upgrades/golden-bg.webp'

import { MetaTags } from '../components/MetaTags'
import { listingTitle, plainText } from '../lib/seo'
import { extractRealmCode, getRealmConnectUrl } from '../lib/urlUtils'

export function ServerDetailPage() {
  const isMobile = useIsMobile()
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, isAdmin, isModerator, signInWithDiscord } = useAuth()
  
  const { data, isLoading: loading, refetch: refetchServer } = useServer(slug)
  const server = data?.server
  const owner = data?.owner
  const isPremium = owner?.role === 'explorer+'

  // Canonical URL redirect: if accessed via UUID, redirect to Slug
  useEffect(() => {
    if (server && server.slug && slug === server.id) {
       navigate(`/server/${server.slug}`, { replace: true })
    }
  }, [server, slug, navigate])

  const { data: voteStatus, isLoading: checkingVote, refetch: refetchVoteStatus } = useUserVoteStatus(user?.id, server?.id)
  const { data: ratings } = useServerRatings(server?.id)
  const { data: badges = [] } = useEntityBadges(server?.id, 'server')
  const { data: staff = [] } = useServerStaff(server?.id)
  const [activeIpType, setActiveIpType] = useState<'java' | 'bedrock'>('java')
  const { data: liveStatus, isLoading: isLiveLoading, isError: isLiveError } = useLiveServerStatus(server, activeIpType)
  const { data: topVoters = [] } = useTopVoters(server?.id)
  const { data: recentVoters = [] } = useRecentVoters(server?.id)
  const { data: currentRank } = useServerRank(server?.id)
  const { data: playerHistory = [] } = useServerPlayerHistory(server?.id)
  const { data: serverSaves } = useServerSaves(server?.id, user?.id)

  const isSaved = serverSaves?.hasSaved ?? false
  const toggleSaveMutation = useToggleServerSaveMutation()
  const [isSavingLocal, setIsSavingLocal] = useState(false)
  const [isOptionsOpen, setIsOptionsOpen] = useState(false)

  const voteMutation = useVoteMutation()
  const ratingMutation = useSubmitRatingMutation()
  const deleteRatingMutation = useDeleteRatingMutation()
  
  const [copied, setCopied] = useState(false)
  const [bedrockCopied, setBedrockCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isRatingModalOpen, setIsRatingModalOpen] = useState(false)
  const [isVoteSuccessModalOpen, setIsVoteSuccessModalOpen] = useState(false)
  const [isReportModalOpen, setIsReportModalOpen] = useState(false)
  const [isGalleryModalOpen, setIsGalleryModalOpen] = useState(false)
  const [mcUsername, setMcUsername] = useState('')
  const [debouncedMcUsername, setDebouncedMcUsername] = useState('')
  const [viewMode, setViewMode] = useState<'overview' | 'voting'>('overview')

  const [shareCopied, setShareCopied] = useState(false)

  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)
  const springConfig = { damping: 25, stiffness: 150 }
  const springX = useSpring(mouseX, springConfig)
  const springY = useSpring(mouseY, springConfig)

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (isMobile) return
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - left) / width - 0.5
    const y = (e.clientY - top) / height - 0.5
    mouseX.set(-x * 25)
    mouseY.set(-y * 25)
  }

  const handleMouseLeave = () => {
    mouseX.set(0)
    mouseY.set(0)
  }

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: server?.name || 'RealmExplorer',
          text: `Check out ${server?.name} on RealmExplorer!`,
          url: window.location.href,
        })
      } catch (err) {
        // User cancelled or share failed, do nothing
      }
    } else {
      navigator.clipboard.writeText(window.location.href)
      setShareCopied(true)
      toast.success('Link Copied', { description: 'Server link copied to clipboard!' })
      setTimeout(() => setShareCopied(false), 2000)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedMcUsername(mcUsername), 500)
    return () => clearTimeout(timer)
  }, [mcUsername])

  const [[activeImageIndex, direction], setDirectionalIndex] = useState([0, 0]);

  const paginate = (newDirection: number) => {
    if (!gallery.length) return;
    const nextIndex =
      (activeImageIndex + newDirection + gallery.length) % gallery.length;
    setDirectionalIndex([nextIndex, newDirection]);
  };

  const goToImage = (index: number) => {
    const newDirection = index > activeImageIndex ? 1 : -1;
    setDirectionalIndex([index, newDirection]);
  };

  const variants = {
    enter: (direction: number) => ({
      x: direction > 0 ? 30 : -30,
      opacity: 0,
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1,
    },
    exit: (direction: number) => ({
      zIndex: 0,
      x: direction < 0 ? 30 : -30,
      opacity: 0,
    }),
  };

  const gallery = server?.gallery || []
  // A user has voted if they have a record in the DB OR if they just successfully clicked the button
  const alreadyVoted = voteStatus?.hasVoted || voteMutation.isSuccess
  const isApproved = server?.status === 'approved'
  const isVoteDisabled = alreadyVoted || voteMutation.isPending || checkingVote || !isApproved || mcUsername.length < 3
  const isVoteReady = isApproved && !alreadyVoted && !checkingVote && !voteMutation.isPending && mcUsername.length > 2



  const statusInfo = server ? ((({
    approved: { label: 'Active', bg: 'bg-realm-green/10', text: 'text-realm-green' },
    pending: { label: 'Pending', bg: 'bg-yellow-500/10', text: 'text-yellow-500' },
    rejected: { label: 'Rejected', bg: 'bg-red-500/10', text: 'text-red-500' }
  } as Record<string, { label: string; bg: string; text: string }>)[server.status]) || { label: server.status, bg: 'bg-zinc-800', text: 'text-zinc-400' }) : null

  const handleCopyIp = () => {
    if (server?.ip_or_code) {
      const fullIp = server.port && server.port !== 25565 
        ? `${server.ip_or_code}:${server.port}` 
        : server.ip_or_code
      navigator.clipboard.writeText(fullIp)
      setCopied(true)
      toast.success('IP Copied!', { description: `${fullIp} copied to clipboard` })
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleCopyBedrockIp = () => {
    if (server?.bedrock_ip) {
      const fullIp = server.bedrock_port && server.bedrock_port !== 19132
        ? `${server.bedrock_ip}:${server.bedrock_port}` 
        : server.bedrock_ip
      navigator.clipboard.writeText(fullIp)
      setBedrockCopied(true)
      toast.success('Bedrock IP Copied!', { description: `${fullIp} copied to clipboard` })
      setTimeout(() => setBedrockCopied(false), 2000)
    }
  }

  const realmFallbackCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      realmFallbackCleanupRef.current?.()
    }
  }, [])

  const handleRealmConnectClick = () => {
    realmFallbackCleanupRef.current?.()
    const realmCode = extractRealmCode(server?.ip_or_code)
    const invitePageUrl = realmCode
      ? `https://www.minecraft.net/en-us/open?inviteCode=${encodeURIComponent(realmCode)}`
      : (server?.ip_or_code && /^https?:\/\//i.test(server.ip_or_code.trim()) ? server.ip_or_code.trim() : undefined)

    let redirectTimerId: number | undefined

    const cleanup = () => {
      window.clearTimeout(timerId)
      if (redirectTimerId !== undefined) {
        window.clearTimeout(redirectTimerId)
      }
      window.removeEventListener('blur', handleLaunched)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (realmFallbackCleanupRef.current === cleanup) {
        realmFallbackCleanupRef.current = null
      }
    }

    const handleLaunched = () => {
      cleanup()
    }

    const handleVisibilityChange = () => {
      if (document.hidden) cleanup()
    }

    const timerId = window.setTimeout(() => {
      window.removeEventListener('blur', handleLaunched)
      document.removeEventListener('visibilitychange', handleVisibilityChange)

      if (!invitePageUrl) {
        cleanup()
        toast.info('Minecraft Bedrock not detected', {
          description: 'Could not launch Minecraft on this device. Make sure Minecraft Bedrock is installed.'
        })
        return
      }

      toast.info('Minecraft Bedrock not detected', {
        description: 'Could not launch Minecraft on this device. Redirecting to Invite Page....'
      })

      redirectTimerId = window.setTimeout(() => {
        cleanup()
        window.location.href = invitePageUrl
      }, 2000)
    }, 1000)

    window.addEventListener('blur', handleLaunched)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    realmFallbackCleanupRef.current = cleanup
  }

  const handleVote = () => {
    if (!user || !server || alreadyVoted || voteMutation.isPending || mcUsername.length < 3) {
      if (mcUsername.length < 3 && user) setError("Please enter a valid Minecraft username.");
      return;
    }
    setError(null)
    voteMutation.mutate(
      { userId: user.id, serverId: server.id, mcUsername },
      {
        onSuccess: () => {
          refetchServer()
          refetchVoteStatus()
          setIsVoteSuccessModalOpen(true)
        },
        onError: (err: any) => {
          if (err.message === 'Already voted') {
            // This case should be mostly prevented by alreadyVoted check, but safety first
            setError("You've already voted for this server.")
          } else if (err.message === 'Daily vote limit reached' || err.message?.toLowerCase().includes('daily limit')) {
            toast.error('Daily Vote Limit Reached', {
              description: 'You have reached your daily votes, please come back tomorrow'
            })
          } else {
            setError("Submission failed. Please try again.")
          }
        }
      }
    )
  }

  const handleRatingSubmit = (rating: number, comment: string) => {
    if (!user || !server) return
    ratingMutation.mutate(
      { userId: user.id, serverId: server.id, rating, comment },
      {
        onSuccess: () => {
          setIsRatingModalOpen(false)
          refetchServer()
        },
        onError: () => {
          setError("Failed to submit rating. Please try again.")
        }
      }
    )
  }

  const handleRatingDelete = () => {
    if (!user || !server) return
    deleteRatingMutation.mutate(
      { userId: user.id, serverId: server.id },
      {
        onSuccess: () => {
          setIsRatingModalOpen(false)
          refetchServer()
          toast.success('Rating Removed', {
            icon: <Star className="w-4 h-4 text-realm-green" />
          })
        },
        onError: () => {
          setError("Failed to remove rating. Please try again.")
        }
      }
    )
  }

  const reportMutation = useSubmitReportMutation()

  const handleReportSubmit = (subject: string, message: string) => {
    if (!user || !server) return
    reportMutation.mutate(
      { reporter_id: user.id, server_id: server.id, subject, message },
      {
        onSuccess: () => {
          setIsReportModalOpen(false)
          toast.success('Report Submitted', {
            description: 'Thank you for your report. Our team will review it shortly.',
            icon: <Flag className="w-4 h-4 text-realm-green" />
          })
        },
        onError: () => {
          toast.error('Submission Failed', {
            description: 'Failed to submit report. Please try again later.'
          })
        }
      }
    )
  }

  const handleToggleSave = () => {
    if (!server?.id) return
    if (!user) {
      toast.error('Please log in to save servers')
      return
    }
    setIsSavingLocal(true)
    toggleSaveMutation.mutate({
      serverId: server.id,
      userId: user.id,
      isSaving: !isSaved
    }, {
      onSuccess: () => {
        if (!isSaved) toast.success('Server Saved')
        else toast('Server Unsaved', { icon: <Bookmark className="w-4 h-4 text-zinc-400" /> })
      },
      onSettled: () => {
        setTimeout(() => setIsSavingLocal(false), 1500)
      }
    })
  }

  // Security check: Only owners and admins can view unapproved servers
  const isOwner = user?.id && server?.owner_id && user.id === server.owner_id
  const hasAccess = !server || isApproved || isOwner || isAdmin || isModerator

  const metaDescription = server?.description
    ? plainText(server.description, 160)
    : server ? `Join ${server.name} on Realm Explorer. Explore ${server.category} Minecraft servers and realms.` : "View server details on Realm Explorer.";

  if (server && !hasAccess && !loading) {
    return (
      <AnimatedPage className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4 animate-in fade-in zoom-in duration-500 p-4 flex flex-col items-center">
          <img src={errorImage} alt="Forbidden" className="w-24 h-24 md:w-32 md:h-32 object-contain mb-2" />
          <div className="space-y-2 px-4">
            <h2 className="text-2xl md:text-3xl font-headline text-white font-bold tracking-tight">
              <span className="text-realm-green mr-3">403</span>
              Server Not Available
            </h2>
            <p className="text-xs md:text-sm text-on-surface-variant font-body max-w-sm mx-auto">
              This server is currently under review or has been made private.
            </p>
          </div>
          <div className="pt-4">
            <Link 
              to="/servers" 
              className="inline-flex items-center justify-center px-4 py-2.5 font-headline text-sm font-semibold text-black bg-realm-green rounded hover:bg-primary-fixed transition-colors duration-200"
            >
              Browse Servers
            </Link>
          </div>
        </div>
      </AnimatedPage>
    )
  }

  return (
    <>
    <MetaTags
      title={server ? listingTitle(server.name, server.type) : undefined}
      description={metaDescription}
      image={server?.banner_url || server?.icon_url || undefined}
      url={`/server/${server?.slug || slug || ''}`}
      type="website"
      noindex={!loading && !server}
    />

    <TopLoadingBar isVisible={toggleSaveMutation.isPending || isSavingLocal} colorClass="via-[#4EC44E]" />

    {loading && <LoadingSpinner />}
    {!loading && !server && (
      <div className="min-h-[80vh] flex flex-col items-center justify-center p-4">
        <div className="text-center space-y-4 animate-in fade-in zoom-in duration-500 flex flex-col items-center">
          <img src={errorImage} alt="Not Found" className="w-24 h-24 md:w-32 md:h-32 object-contain mb-2" />
          <div className="space-y-2 px-4">
            <h2 className="text-2xl md:text-3xl font-headline text-white font-bold tracking-tight">
              <span className="text-realm-green mr-3">404</span>
              Not Found
            </h2>
            <p className="text-xs md:text-sm text-on-surface-variant font-body max-w-sm mx-auto">
              This server or realm does not exist or was removed.
            </p>
          </div>
          <div className="pt-4">
            <Link 
              to="/servers" 
              className="inline-flex items-center justify-center px-4 py-2.5 font-headline text-sm font-semibold text-black bg-realm-green rounded hover:bg-primary-fixed transition-colors duration-200"
            >
              Return to Directory
            </Link>
          </div>
        </div>
      </div>
    )}
    
    {!loading && server && (
      <>
    {/* Premium Background */}
    {isPremium && (
      <div className="fixed inset-0 -z-50 pointer-events-none overflow-hidden">
        <div 
          className="absolute inset-0 opacity-[0.07] mix-blend-luminosity scale-110"
          style={{ 
            backgroundImage: `url(${goldenBg})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black via-transparent to-black" />
      </div>
    )}

    <AnimatedPage className="max-w-5xl mx-auto w-full px-4 md:px-8 py-8 md:py-12">
      {/* Banner */}
      <FramerIn delay={0.1} className={`w-full h-32 md:h-64 bg-zinc-950 rounded-t-xl overflow-hidden relative ${isPremium ? 'border-t-2 border-x-2 border-[#f2a929]' : 'border-t border-x border-zinc-800'}`}>
        <div className="w-full h-full relative" onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}>
          {server.banner_url ? (
             <motion.img 
              initial={isMobile ? { opacity: 0.8 } : { scale: 1.05, opacity: 0 }}
              animate={isMobile ? { opacity: 0.8 } : { scale: 1.1, opacity: 0.8 }}
              style={isMobile ? undefined : { x: springX, y: springY }}
              transition={{ duration: 0.8 }}
              src={server.banner_url} 
              alt="Banner" 
              className={`w-full h-full object-cover absolute inset-0 ${isMobile ? '' : 'will-change-[opacity,transform]'}`}
              fetchPriority="high"
              loading="eager"
              decoding="async"
             />
          ) : (
             <div className="w-full h-full pixel-grid opacity-20"></div>
          )}
        </div>
      </FramerIn>

      {/* Header Info */}
      <div className={`bg-zinc-950 rounded-b-xl px-5 pb-5 pt-3 md:px-8 md:pb-8 md:pt-4 mb-4 md:mb-4 flex flex-col md:flex-row gap-4 md:gap-6 items-start relative z-30 -mt-4 ${isPremium ? 'border-x-2 border-b-2 border-[#f2a929]' : 'border-x border-b border-zinc-800 shadow-xl'}`}>
        <div className="relative -mt-8 md:-mt-8 z-10 flex-shrink-0">
          <div className={`w-20 h-20 md:w-24 md:h-24 bg-zinc-900 rounded-xl overflow-hidden border-4 ${isPremium ? 'border-transparent' : 'border-zinc-950'} shadow-lg relative z-10`}>
            {server.icon_url ? (
              <img src={server.icon_url} alt="Icon" fetchPriority="high" loading="eager" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-zinc-600 font-pixel text-lg md:text-xl">
                {server.name.substring(0, 2).toUpperCase()}
              </div>
            )}
          </div>
          {isPremium && (
            <img 
              src={goldFrame} 
              alt="Frame" 
              fetchPriority="high"
              loading="eager"
              className="absolute -top-[5%] -left-[5%] w-[110%] h-[110%] object-contain pointer-events-none z-20 max-w-none" 
            />
          )}
        </div>
        
        <div className="flex-1 w-full pt-0">

          <div className="flex flex-col md:flex-row justify-between items-start gap-2 md:gap-4">
            <div className="min-w-0 md:flex-1 w-full md:w-auto">
              <h1 className="text-lg md:text-2xl font-pixel text-white mb-2 md:mb-3 break-words whitespace-normal leading-tight">{server.name}</h1>
              <div className="flex flex-wrap items-center gap-2 md:gap-3 mb-2 md:mb-4">
                {!isApproved && statusInfo && (
                  <span className={`px-2 py-0.5 text-[9px] md:text-[10px] font-bold uppercase tracking-wider rounded border border-current/10 ${statusInfo.bg} ${statusInfo.text}`}>
                    {statusInfo.label}
                  </span>
                )}
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[9px] md:text-[10px] font-headline font-bold uppercase tracking-wider w-fit bg-zinc-800/50 text-zinc-400 border border-zinc-700/50">
                  <img src={server.type === 'server' ? serverTypeIcon : realmTypeIcon} alt="" fetchPriority="high" loading="eager" className="w-3 md:w-3.5 h-3 md:h-3.5 object-contain rounded-sm" />
                  <span>{server.type === 'server' ? 'Server' : 'Realm'}</span>
                </div>
                <CategoryBadge category={server.category} />
              </div>
              
            <div className="flex flex-wrap items-end gap-2 md:gap-3 mt-1 md:mt-2">
              {/* Server IP */}
              {server.type === 'server' && ((server.ip_or_code && server.ip_or_code !== 'None') || server.bedrock_ip) && (
                <div className="flex flex-col gap-1 w-full sm:w-auto flex-1 sm:flex-none">
                  <div className="text-[8px] md:text-[9px] font-bold text-zinc-600 uppercase tracking-widest ml-1">
                    {((activeIpType === 'java' && server.ip_or_code && server.ip_or_code !== 'None') || !server.bedrock_ip) ? 'Java IP' : 'Bedrock IP'}
                  </div>
                  <motion.button 
                    onClick={((activeIpType === 'java' && server.ip_or_code && server.ip_or_code !== 'None') || !server.bedrock_ip) ? handleCopyIp : handleCopyBedrockIp}
                    className={`flex items-center justify-center sm:justify-start gap-2 bg-[#206324] hover:bg-[#28792d] active:bg-[#1a521e] border-2 border-t-[#6be377]/50 border-l-[#6be377]/50 border-b-black/90 border-r-black/90 text-white pl-4 md:pl-5 ${server.ip_or_code && server.ip_or_code !== 'None' && server.bedrock_ip ? 'pr-10 md:pr-12' : 'pr-4 md:pr-5'} py-2 md:py-2.5 rounded-none font-mojangles uppercase tracking-wider text-[10px] md:text-xs shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none w-full transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] relative group/ip`}
                  >
                    {((activeIpType === 'java' && server.ip_or_code && server.ip_or_code !== 'None') || !server.bedrock_ip) ? (
                      <>
                        {copied ? (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
                            <CheckCircle className="w-4 h-4 text-[#85fc7e]" />
                          </motion.div>
                        ) : (
                          <Copy className="w-4 h-4 text-white" />
                        )}
                        <span>{server.ip_or_code}</span>
                        {server.port && server.port !== 25565 && <span className="text-white/70">:{server.port}</span>}
                      </>
                    ) : (
                      <>
                        {bedrockCopied ? (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
                            <CheckCircle className="w-4 h-4 text-[#85fc7e]" />
                          </motion.div>
                        ) : (
                          <Copy className="w-4 h-4 text-white" />
                        )}
                        <span>{server.bedrock_ip}</span>
                        {server.bedrock_port && server.bedrock_port !== 19132 && <span className="text-white/70">:{server.bedrock_port}</span>}
                      </>
                    )}

                    {/* Toggle Button if hybrid */}
                    {server.ip_or_code && server.ip_or_code !== 'None' && server.bedrock_ip && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveIpType(prev => prev === 'java' ? 'bedrock' : 'java');
                        }}
                        className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center p-1.5 md:p-2 hover:bg-white/10 rounded-none transition-colors"
                        title={`Switch to ${activeIpType === 'java' ? 'Bedrock' : 'Java'} IP`}
                      >
                        <motion.div animate={{ rotate: activeIpType === 'bedrock' ? 180 : 0 }} transition={{ duration: 0.3 }}>
                          <RefreshCw className="w-4 h-4 md:w-5 md:h-5 text-white/80" />
                        </motion.div>
                      </div>
                    )}
                  </motion.button>
                </div>
              )}

              {/* Realm Button */}
              {server.type === 'realm' && (() => {
                const realmHref = server.verify_discord
                  ? (server.website_url ?? undefined)
                  : getRealmConnectUrl(server.ip_or_code)
                const isExternalHttp = Boolean(realmHref && /^https?:\/\//i.test(realmHref))
                const isMinecraftDeepLink = Boolean(realmHref && /^minecraft:\/\//i.test(realmHref))

                return (
                  <div className="flex flex-col gap-1 w-full sm:w-auto">
                     <div className="text-[8px] md:text-[9px] font-bold text-zinc-600 uppercase tracking-widest ml-1">Join Realm</div>
                      <motion.a 
                      href={realmHref}
                      target={isExternalHttp ? "_blank" : undefined}
                      rel={isExternalHttp ? "noreferrer" : undefined}
                      onClick={isMinecraftDeepLink ? handleRealmConnectClick : undefined}
                      className="flex items-center justify-center gap-2 bg-[#206324] hover:bg-[#28792d] active:bg-[#1a521e] border-2 border-t-[#6be377]/50 border-l-[#6be377]/50 border-b-black/90 border-r-black/90 text-white px-4 md:px-5 py-2 md:py-2.5 rounded-none font-mojangles uppercase tracking-wider text-[10px] md:text-xs shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none w-full transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                    >
                      <ExternalLink className="w-4 h-4 text-white" />
                      {server.verify_discord ? 'Verify on Discord' : 'Connect'}
                    </motion.a>
                  </div>
                )
              })()}
              
              <div className="flex gap-2 w-full sm:w-auto pt-1 sm:pt-0">
                {/* Discord Link (Repurposed website_url) */}
                {server.website_url && (
                  <a 
                    href={server.website_url} 
                    target="_blank" 
                    rel="noreferrer" 
                    className="flex-1 sm:flex-none flex items-center justify-center p-2 bg-zinc-900 border border-zinc-800 rounded-md text-[#5865F2] hover:border-[#5865F2]/40 transition-all shadow-sm"
                    title="Discord Invite"
                  >
                    <SiDiscord className="w-4 h-4 md:w-5 h-5" />
                  </a>
                )}

                {/* Curated Social Links */}
                {server.social_links && server.social_links.map((link, idx) => {
                  const icons: Record<string, React.ReactNode> = {
                    website: <Globe className="w-4 h-4 md:w-5 h-5" />,
                    instagram: <SiInstagram className="w-4 h-4 md:w-5 h-5" />,
                    youtube: <SiYoutube className="w-4 h-4 md:w-5 h-5" />,
                    tiktok: <SiTiktok className="w-4 h-4 md:w-5 h-5" />,
                    facebook: <SiFacebook className="w-4 h-4 md:w-5 h-5" />,
                    twitch: <SiTwitch className="w-4 h-4 md:w-5 h-5" />,
                    discord: <SiDiscord className="w-4 h-4 md:w-5 h-5" />,
                    github: <SiGithub className="w-4 h-4 md:w-5 h-5" />,
                    x: <SiX className="w-4 h-4 md:w-5 h-5" />,
                    patreon: <SiPatreon className="w-4 h-4 md:w-5 h-5" />,
                    kofi: <SiKofi className="w-4 h-4 md:w-5 h-5" />,
                    email: <Mail className="w-4 h-4 md:w-5 h-5" />
                  }
                  const colors: Record<string, { text: string; border: string }> = {
                    website: { text: 'text-white', border: 'hover:border-white/30' },
                    instagram: { text: 'text-pink-500', border: 'hover:border-pink-500/40' },
                    youtube: { text: 'text-red-600', border: 'hover:border-red-600/40' },
                    tiktok: { text: 'text-white', border: 'hover:border-white/40' },
                    facebook: { text: 'text-blue-600', border: 'hover:border-blue-600/40' },
                    twitch: { text: 'text-purple-500', border: 'hover:border-purple-500/40' },
                    discord: { text: 'text-[#5865F2]', border: 'hover:border-[#5865F2]/40' },
                    github: { text: 'text-white', border: 'hover:border-white/40' },
                    x: { text: 'text-white', border: 'hover:border-white/40' },
                    patreon: { text: 'text-[#FF424D]', border: 'hover:border-[#FF424D]/40' },
                    kofi: { text: 'text-[#FF5E5B]', border: 'hover:border-[#FF5E5B]/40' },
                    email: { text: 'text-white', border: 'hover:border-white/30' }
                  }
                  const theme = colors[link.platform] || { text: 'text-white', border: 'hover:border-white/30' }
                  return (
                    <a 
                      key={idx}
                      href={link.url} 
                      target="_blank" 
                      rel="noreferrer" 
                      className={`flex-1 sm:flex-none flex items-center justify-center p-2 bg-zinc-900 border border-zinc-800 rounded-md ${theme.text} ${theme.border} transition-all shadow-sm`}
                      title={{ github: 'GitHub', x: 'X (Twitter)', kofi: 'Ko-fi' }[link.platform as string] || link.platform.charAt(0).toUpperCase() + link.platform.slice(1)}
                    >
                      {icons[link.platform] || <Globe className="w-4 h-4 md:w-5 h-5" />}
                    </a>
                  )
                })}
              </div>
            </div>
              {/* Badges moved to their own section below */}
            </div>

            <div className="flex flex-col items-center md:items-end gap-2 w-full md:w-auto mt-0 md:mt-0">
              <div className="flex items-center gap-1.5 w-full md:w-auto justify-center md:justify-end">
                {/* Desktop Badges (Removed to give it its own section) */}

                {user ? (
                  viewMode === 'voting' ? (
                    <div className="flex flex-col gap-2 w-full md:w-auto mt-2 md:mt-0">
                      <motion.button 
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setViewMode('overview')} 
                        className="px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-md text-white font-headline font-bold text-[10px] md:text-xs uppercase tracking-widest hover:bg-zinc-800 hover:text-realm-green transition-colors flex items-center justify-center gap-1.5 h-8 md:h-9 shadow-md"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Back to Server
                      </motion.button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5 w-full md:w-auto mt-2 md:mt-0">
                      {/* Vote Title & Tooltip */}
                      <div className="flex items-center gap-2 ml-1">
                        <span className="material-symbols-outlined text-sm text-realm-green">how_to_vote</span>
                        <span className="text-[10px] md:text-[11px] font-headline font-bold text-white uppercase tracking-widest">Vote for Server</span>
                        <div className="group relative">
                          <Info className="w-3.5 h-3.5 text-zinc-500 hover:text-white transition-colors cursor-help" />
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 md:w-72 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                            <div className="bg-zinc-950/95 border border-zinc-800 rounded-lg p-4 backdrop-blur-xl shadow-2xl">
                              <p className="text-xs md:text-[13px] text-zinc-300 font-headline leading-relaxed text-center">
                                Support <strong className="text-white font-bold">{server.name}</strong> by casting your vote! You can vote for up to 5 servers per day, and each vote helps boost the server's ranking on our list. It will also earn you in-game rewards!
                              </p>
                            </div>
                            <div className="w-2 h-2 bg-zinc-950 border-r border-b border-zinc-800 rotate-45 mx-auto -mt-1 relative z-10" />
                          </div>
                        </div>
                      </div>

                      {/* Line 1: Player Head & Input */}
                      <div className="relative w-full">
                        <PlayerAvatar 
                          username={debouncedMcUsername || 'MHF_Steve'}
                          alt="Minecraft Head" 
                          className="absolute left-1 top-1 w-8 h-8 md:w-9 md:h-9 rounded bg-zinc-900 border border-zinc-800 object-contain shadow-md z-10"
                        />
                        <input 
                          type="text" 
                          placeholder="Enter Minecraft Username"
                          value={mcUsername}
                          onChange={(e) => setMcUsername(e.target.value)}
                          disabled={alreadyVoted || voteMutation.isPending || checkingVote || !isApproved}
                          className="w-full bg-zinc-900/50 border border-zinc-800 rounded-md pl-11 md:pl-12 pr-3 h-10 md:h-11 text-xs md:text-sm font-mojangles text-white placeholder:text-zinc-600 focus:outline-none focus:border-realm-green/50 transition-colors relative"
                        />
                      </div>
                      {/* Line 2: Buttons */}
                      <div className="flex items-stretch gap-1 w-full">
                        <motion.button 
                          type="button"
                          whileHover={isVoteReady ? { scale: 1.02 } : {}}
                          whileTap={isVoteReady ? { scale: 0.98 } : {}}
                          onClick={handleVote}
                          disabled={isVoteDisabled}
                          style={{ touchAction: 'manipulation' }}
                          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-l-md font-headline font-bold transition-colors shadow-lg text-[10px] md:text-xs ${
                            isVoteDisabled
                            ? (!isApproved ? 'bg-zinc-800 text-zinc-600 cursor-not-allowed border border-zinc-800 opacity-50' :
                               'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700')
                            : 'bg-[#4EC44E] text-zinc-950 hover:bg-[#85fc7e] active:bg-[#85fc7e]'
                          }`}
                        >
                          <ArrowUpSquare className={`w-3.5 h-3.5 md:w-4 md:h-4 ${isVoteDisabled ? 'text-zinc-600' : ''}`} />
                          <span className="truncate flex items-center gap-1.5 leading-tight">
                            {voteMutation.isPending ? 'Voting...' : checkingVote ? 'Checking...' : !isApproved ? 'Pending' : alreadyVoted ? 'Voted' : 'Submit Vote'}
                            {alreadyVoted && voteStatus?.lastVoteTime && (
                              <Suspense fallback={<div className="w-16 h-4 bg-zinc-800 animate-pulse rounded" />}>
                                <VoteTimer 
                                  lastVoteTime={voteStatus.lastVoteTime} 
                                  variant="hidden"
                                  onFinish={() => {
                                      refetchVoteStatus()
                                      refetchServer()
                                  }}
                                />
                              </Suspense>
                            )}
                          </span>
                        </motion.button>
                        <motion.button 
                          onClick={() => setViewMode('voting')}
                          className="px-3 bg-zinc-900 border-y border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-none font-headline font-bold text-[9px] md:text-[10px] uppercase tracking-widest transition-colors flex-shrink-0 flex items-center gap-1.5 border-r"
                        >
                          <Eye className="w-3 h-3 md:w-3.5 md:h-3.5" />
                          View Votes
                        </motion.button>

                        <div className="relative flex-shrink-0 flex">
                          <motion.button 
                            onClick={() => setIsOptionsOpen(!isOptionsOpen)}
                            className="px-3 md:px-4 rounded-r-md border-y border-r transition-colors shadow-lg flex items-center justify-center bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white"
                          >
                            <MoreVertical className="w-3.5 h-3.5 md:w-4 md:h-4" />
                          </motion.button>
                          
                          <AnimatePresence>
                            {isOptionsOpen && (
                              <>
                                <div 
                                  className="fixed inset-0 z-40"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setIsOptionsOpen(false)
                                  }}
                                />
                                <motion.div 
                                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                  className="absolute right-0 top-full mt-2 w-48 bg-zinc-900 border border-zinc-800 rounded-lg shadow-xl overflow-hidden z-50 py-1"
                                >
                                  <button 
                                    onClick={() => {
                                      setIsOptionsOpen(false)
                                      if (isApproved) setIsRatingModalOpen(true)
                                    }}
                                    disabled={!isApproved}
                                    className={`w-full px-4 py-2.5 flex items-center gap-3 text-sm font-headline text-left transition-colors group ${
                                      !isApproved ? 'text-zinc-600 cursor-not-allowed opacity-50' : 
                                      'text-zinc-300 hover:bg-zinc-800 hover:text-yellow-400'
                                    }`}
                                  >
                                    <Star className={`w-4 h-4 ${isApproved ? 'group-hover:fill-yellow-400 transition-all' : ''}`} />
                                    Rate Server
                                  </button>
                                  <button 
                                    onClick={() => {
                                      setIsOptionsOpen(false)
                                      handleToggleSave()
                                    }}
                                    className={`w-full px-4 py-2.5 flex items-center gap-3 text-sm font-headline text-left transition-colors group ${
                                      isSaved ? 'text-[#4EC44E] hover:bg-zinc-800' : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                                    }`}
                                  >
                                    <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                                    {isSaved ? "Unsave Server" : "Save Server"}
                                  </button>
                                </motion.div>
                              </>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  )
                ) : (
                  <button
                    onClick={() => {
                      localStorage.setItem('authRedirectPath', window.location.pathname)
                      signInWithDiscord()
                    }}
                    className="bg-[#4752c4] hover:bg-[#5865f2] active:bg-[#3c45a5] border-2 border-t-[#7983f5]/60 border-l-[#7983f5]/60 border-b-black/90 border-r-black/90 text-white px-3 sm:px-4 py-2 rounded-none font-mojangles tracking-wide text-[11px] sm:text-xs shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none flex items-center justify-center gap-2 group transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] w-full md:w-auto"
                  >
                    <SiDiscord className="w-3.5 h-3.5 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />
                    <span className="leading-none">Login to Vote or Rate</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 text-[10px] text-red-500 font-headline uppercase tracking-widest bg-red-500/10 px-2 py-1 rounded border border-red-500/20 w-fit"
            >
              {error}
            </motion.div>
          )}
          
        </div>
      </div>
      {viewMode === 'overview' ? (
        <>
          <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-4">
        <FramerIn delay={0.3} className="md:col-span-2 w-full space-y-4 md:space-y-4">
          <div className="w-full bg-zinc-900/50 border border-zinc-800 p-5 md:p-8 rounded-xl">
            <h2 className="font-pixel text-white text-base md:text-lg mb-4 md:mb-6 flex items-center gap-2">
              <span className="material-symbols-outlined text-sm text-realm-green">format_quote</span>
              About
            </h2>
            <div className="text-zinc-300 font-body leading-relaxed text-[13px]">
              {server.description ? (
                <RichText content={server.description} />
              ) : (
                'No description provided.'
              )}
            </div>
          </div>

          {/* Gallery Carousel */}
          {gallery.length > 0 && (
            <div className="w-full bg-zinc-900/50 border border-zinc-800 p-5 md:p-8 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-pixel text-white text-base md:text-lg flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-zinc-400">photo_library</span>
                  Gallery
                </h2>
                <div className="flex gap-1">
                  {gallery.map((_, i) => (
                    <div 
                      key={i} 
                      className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${i === activeImageIndex ? 'bg-realm-green w-4' : 'bg-zinc-800'}`}
                    />
                  ))}
                </div>
              </div>

              <div 
                onClick={() => setIsGalleryModalOpen(true)}
                className="relative aspect-video bg-black rounded-xl overflow-hidden group cursor-zoom-in"
              >
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.img
                    key={activeImageIndex}
                    src={gallery[activeImageIndex]}
                    custom={direction}
                    variants={variants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{
                      x: isMobile ? { duration: 0.3, ease: "easeOut" } : { type: "spring", stiffness: 300, damping: 30 },
                      opacity: { duration: 0.2 },
                    }}
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full object-cover ${isMobile ? '' : 'will-change-transform'}`}
                    alt={`Gallery ${activeImageIndex + 1}`}
                  />
                </AnimatePresence>

                {/* Hover zoom indicator */}
                <div className="hidden md:flex absolute top-3 right-3 px-2.5 py-1 bg-black/60 border border-white/10 rounded-lg backdrop-blur-md opacity-0 group-hover:opacity-100 transition-opacity items-center gap-1.5 text-[10px] font-headline font-bold text-white shadow-xl pointer-events-none z-10">
                  <Maximize2 className="w-3 h-3 text-realm-green" />
                  <span>Click to enlarge</span>
                </div>

                {gallery.length > 1 && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        paginate(-1)
                      }}
                      className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 border border-white/10 items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-all hover:bg-realm-green hover:text-zinc-950 hover:border-realm-green shadow-xl z-20 backdrop-blur-md"
                      title="Previous"
                    >
                      <ChevronLeft className="w-6 h-6" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        paginate(1)
                      }}
                      className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 border border-white/10 items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-all hover:bg-realm-green hover:text-zinc-950 hover:border-realm-green shadow-xl z-20 backdrop-blur-md"
                      title="Next"
                    >
                      <ChevronRight className="w-6 h-6" />
                    </button>
                  </>
                )}

                <div className="hidden md:block absolute bottom-4 right-4 px-3 py-1 bg-black/60 border border-white/10 rounded-lg backdrop-blur-md text-[10px] font-pixel text-white/60 z-10">
                  {activeImageIndex + 1} / {gallery.length}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-3 mt-4">
                {gallery.map((url, i) => (
                  <button 
                    key={i}
                    onClick={() => goToImage(i)}
                    className={`aspect-square rounded-lg overflow-hidden border-2 transition-all ${i === activeImageIndex ? 'border-realm-green ring-4 ring-realm-green/10' : 'border-zinc-800 hover:border-zinc-700'}`}
                  >
                    <img src={url} loading="lazy" decoding="async" alt={`Thumb ${i + 1}`} className={`w-full h-full object-cover ${i === activeImageIndex ? 'opacity-100' : 'opacity-40 hover:opacity-100 transition-opacity'}`} />
                  </button>
                ))}
              </div>

              <Suspense fallback={null}>
                <GalleryModal
                  isOpen={isGalleryModalOpen}
                  onClose={() => setIsGalleryModalOpen(false)}
                  images={gallery}
                  initialIndex={activeImageIndex}
                  title={server.name}
                  onIndexChange={(idx) => goToImage(idx)}
                />
              </Suspense>
            </div>
          )}
        </FramerIn>
        
        <FramerIn delay={0.4} className="w-full space-y-4 md:space-y-4">
          {/* Live Status Box */}
          {(server.ip_or_code || server.bedrock_ip) && server.type === 'server' && (
            <div className="w-full bg-zinc-900/50 border border-zinc-800 p-5 md:p-6 rounded-xl">
              <h3 className="font-mojangles tracking-wide text-zinc-500 text-xs md:text-sm mb-8 pb-4 border-b border-zinc-800/50 flex items-center gap-2 relative z-0">
                <div className="absolute left-0 bottom-0 -top-5 md:-top-6 -right-5 md:-right-6 bg-gradient-to-r from-transparent via-transparent to-realm-green/10 -z-10 rounded-tr-xl" />
                <Activity className="w-3.5 h-3.5 md:w-4 md:h-4" />
                Live Status
              </h3>
              {isLiveLoading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-zinc-800" />
                      <div className="h-4 w-12 bg-zinc-800 rounded" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3.5 h-3.5 rounded bg-zinc-800" />
                      <div className="h-4 w-16 bg-zinc-800 rounded" />
                    </div>
                  </div>
                  <div className="h-12 w-full bg-zinc-800/50 rounded-md border border-zinc-800/50" />
                  <div className="h-[70px] w-full bg-zinc-800/30 rounded-md" />
                </div>
              ) : isLiveError || !liveStatus?.online ? (
                <div className="text-red-500 text-sm font-bold flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  Offline
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2 text-xs md:text-sm font-bold text-white">
                      <div className="w-2.5 h-2.5 rounded-full bg-realm-green animate-pulse shadow-[0_0_8px_rgba(78,196,78,0.6)]" />
                      Online
                    </div>
                    {liveStatus.players && (
                      <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                        <Users className="w-3.5 h-3.5" />
                        <span className="font-bold text-white">{liveStatus.players.online}</span> / {liveStatus.players.max}
                      </div>
                    )}
                  </div>
                  {liveStatus.version && (
                    <div className="text-[10px] font-headline text-zinc-500 bg-zinc-950/50 px-2 py-1 rounded inline-block border border-zinc-800/50">
                      Version {liveStatus.version}
                    </div>
                  )}
                  {liveStatus.motd?.html && (
                    <div className="text-[10px] sm:text-xs bg-zinc-950 p-2 sm:p-3 rounded-md border border-zinc-800/50 font-pixel leading-relaxed overflow-hidden">
                      {liveStatus.motd.html.map((line, i) => (
                        <div key={i} dangerouslySetInnerHTML={{ __html: line }} />
                      ))}
                    </div>
                  )}

                  <Suspense fallback={<div className="h-[90px] w-full animate-pulse bg-zinc-800/30 rounded-md mt-2" />}>
                    <ServerPlayerChart livePlayers={liveStatus.players} playerHistory={playerHistory} />
                  </Suspense>
                </div>
              )}
            </div>
          )}

          <div className="w-full bg-zinc-900/50 border border-zinc-800 p-5 md:p-6 rounded-xl">
            <h3 className="font-mojangles tracking-wide text-zinc-500 text-xs md:text-sm mb-8 pb-4 border-b border-zinc-800/50 flex items-center gap-2 relative z-0">
              <div className="absolute left-0 bottom-0 -top-5 md:-top-6 -right-5 md:-right-6 bg-gradient-to-r from-transparent via-transparent to-realm-green/10 -z-10 rounded-tr-xl" />
              <FileText className="w-3.5 h-3.5 md:w-4 md:h-4" />
              Server Information
            </h3>
            <div className="flex flex-col gap-1.5 md:gap-2">
              {currentRank !== undefined && currentRank !== null && (
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-1.5 text-zinc-400">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span className="text-xs md:text-sm">Current Rank</span>
                  </div>
                  <Link to="/leaderboards" className="text-[#4EC44E] font-bold text-xs md:text-sm hover:underline hover:text-[#5cd45c] transition-colors">#{currentRank}</Link>
                </div>
              )}
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1.5 text-zinc-400">
                  <Star className="w-3.5 h-3.5" />
                  <span className="text-xs md:text-sm">Rating</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Star className={`w-3 h-3 md:w-3.5 md:h-3.5 ${server.average_rating > 0 ? 'text-yellow-400 fill-yellow-400' : 'text-zinc-600'}`} />
                  <span className="text-white font-bold text-xs md:text-sm">
                    {server.average_rating > 0 ? server.average_rating.toFixed(1) : '0.0'}
                  </span>
                  <span className="text-zinc-600 text-[9px] md:text-[10px] font-headline">({server.rating_count})</span>
                </div>
              </div>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1.5 text-zinc-400">
                  <Bookmark className="w-3.5 h-3.5" />
                  <span className="text-xs md:text-sm">Saves</span>
                </div>
                <span className="text-white font-bold text-xs md:text-sm">{serverSaves?.totalSaves ?? server.saves ?? 0}</span>
              </div>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1.5 text-zinc-400">
                  <ArrowUpSquare className="w-3.5 h-3.5" />
                  <span className="text-xs md:text-sm">Total Votes</span>
                </div>
                <span className="text-white font-bold text-xs md:text-sm">{server.votes}</span>
              </div>
              
              <div className="pt-3 mt-3 border-t border-zinc-800/50 space-y-2">
                <div className="flex items-center gap-2 text-[9px] md:text-[10px] font-headline uppercase tracking-widest text-zinc-500">
                  <Calendar className="w-2.5 h-2.5" />
                  <span>Published {formatDistanceToNow(new Date(server.created_at))} ago</span>
                </div>
                <div className="flex items-center gap-2 text-[9px] md:text-[10px] font-headline uppercase tracking-widest text-zinc-500">
                  <Clock className="w-2.5 h-2.5" />
                  <span>Updated {formatDistanceToNow(new Date(server.last_edited_at))} ago</span>
                </div>
              </div>

              {(owner || (staff && staff.length > 0)) && (
                <div className="pt-4 mt-1 border-t border-zinc-800/50 space-y-3">
                  {owner && (
                    <Link 
                      to={`/profile/${owner.discord_username}`}
                      className="flex items-center gap-3 md:gap-4 -mx-5 md:-mx-6 px-5 md:px-6 group transition-all duration-300"
                    >
                      <img 
                        src={toStaticDiscordUrl(owner.discord_avatar) || 'https://cdn.discordapp.com/embed/avatars/0.png'} 
                        className={`w-8 h-8 md:w-10 md:h-10 rounded-full border bg-zinc-800 object-cover ${isPremium ? 'border-[#f2a929]' : 'border-zinc-700'}`} 
                        alt="Owner"
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = 'https://cdn.discordapp.com/embed/avatars/0.png'
                          if (owner?.id && owner?.discord_id) {
                            const discordId = owner.discord_id
                            import('../lib/discord').then(({ syncDiscordProfile }) => {
                              syncDiscordProfile({
                                userId: owner.id,
                                discordId: discordId || undefined,
                              }).then((res) => {
                                if (res?.success) {
                                  queryClient.invalidateQueries({ queryKey: ['server', slug] })
                                }
                              })
                            })
                          }
                        }}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-xs md:text-sm leading-tight truncate flex items-center gap-1.5">
                          {owner.discord_username}
                          {isPremium && (
                            <img src={goldIngot} alt="Premium" className="w-3.5 h-3.5 md:w-4 md:h-4 object-contain" />
                          )}
                        </p>
                        <p className={`text-[8px] md:text-[9px] uppercase tracking-widest font-headline mt-0.5 ${
                          isPremium ? 'text-yellow-400' : (server.submitter_role || 'Owner') === 'Owner' ? 'text-yellow-400' : 'text-realm-green'
                        }`}>
                          {server.submitter_role || 'Owner'}
                        </p>
                      </div>
                      <span className="text-[8px] md:text-[9px] uppercase tracking-widest font-headline text-zinc-600 font-bold whitespace-nowrap opacity-40 group-hover:opacity-100 transition-opacity">
                        view profile
                      </span>
                    </Link>
                  )}

                  {staff && staff.length > 0 && (
                    [...staff].sort((a, b) => {
                      const rankOrder = ['Owner', 'Admin', 'Moderator', 'Helper'];
                      const rankA = rankOrder.indexOf(a.role_title);
                      const rankB = rankOrder.indexOf(b.role_title);
                      const weightA = rankA !== -1 ? rankA : 999;
                      const weightB = rankB !== -1 ? rankB : 999;
                      return weightA - weightB;
                    }).map((member) => {
                      const isStaffPremium = member.profiles?.role === 'explorer+'
                      return (
                        <Link 
                          key={member.id}
                          to={`/profile/${member.profiles?.discord_username || ''}`}
                          className="flex items-center gap-3 md:gap-4 -mx-5 md:-mx-6 px-5 md:px-6 group transition-all duration-300"
                        >
                          <img 
                            src={toStaticDiscordUrl(member.profiles?.discord_avatar) || 'https://cdn.discordapp.com/embed/avatars/0.png'} 
                            className={`w-8 h-8 md:w-10 md:h-10 rounded-full border bg-zinc-800 object-cover ${isStaffPremium ? 'border-[#f2a929]' : 'border-zinc-700'}`} 
                            alt={member.profiles?.discord_username || 'Staff member'} 
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.onerror = null
                              e.currentTarget.src = 'https://cdn.discordapp.com/embed/avatars/0.png'
                              if (member.profiles?.id && member.profiles?.discord_id) {
                                const discordId = member.profiles.discord_id
                                import('../lib/discord').then(({ syncDiscordProfile }) => {
                                  syncDiscordProfile({
                                    userId: member.profiles.id,
                                    discordId: discordId || undefined,
                                  }).then((res) => {
                                    if (res?.success) {
                                      queryClient.invalidateQueries({ queryKey: ['serverStaff', server?.id] })
                                    }
                                  })
                                })
                              }
                            }}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-white text-xs md:text-sm leading-tight truncate flex items-center gap-1.5">
                              {member.profiles?.discord_username || 'Unknown User'}
                              {isStaffPremium && (
                                <img src={goldIngot} alt="Premium" className="w-3.5 h-3.5 md:w-4 md:h-4 object-contain" />
                              )}
                            </p>
                            <p className={`text-[8px] md:text-[9px] uppercase tracking-widest font-headline mt-0.5 ${
                              isStaffPremium ? 'text-yellow-400' : member.role_title === 'Admin' ? 'text-realm-green' : 'text-zinc-500'
                            }`}>
                              {member.role_title}
                            </p>
                          </div>
                          <span className="text-[8px] md:text-[9px] uppercase tracking-widest font-headline text-zinc-600 font-bold whitespace-nowrap opacity-40 group-hover:opacity-100 transition-opacity">
                            view profile
                          </span>
                        </Link>
                      )
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Badges Section */}
          {badges.length > 0 && (
            <div className="w-full bg-zinc-900/50 border border-zinc-800 p-5 md:p-6 rounded-xl mt-4">
              <h3 className="font-mojangles tracking-wide text-zinc-500 text-xs md:text-sm mb-4 pb-4 border-b border-zinc-800/50 flex items-center gap-2 relative z-0">
                <div className="absolute left-0 bottom-0 -top-5 md:-top-6 -right-5 md:-right-6 bg-gradient-to-r from-transparent via-transparent to-realm-green/10 -z-10 rounded-tr-xl" />
                <span className="material-symbols-outlined text-[16px] md:text-[18px]">workspace_premium</span>
                Badges
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                {badges.map((badge, idx) => (
                  <div 
                    key={`${badge.id}-${badge.month}`} 
                    className="group relative cursor-help"
                  >
                    <img 
                      src={badge.image_url.startsWith('http') ? badge.image_url : (badge.image_url.includes('/') ? `/${badge.image_url}` : `/badges/${badge.image_url}`)} 
                      alt={badge.name} 
                      loading="lazy"
                      decoding="async"
                      className="w-7 h-7 md:w-9 md:h-9 object-contain drop-shadow-md hover:scale-110 transition-transform"
                    />
                    
                    {/* Premium Tooltip */}
                    <div className={`absolute bottom-full mb-3 w-48 opacity-0 group-hover:opacity-100 transition-all duration-300 pointer-events-none z-50 translate-y-2 group-hover:translate-y-0 ${
                      idx === 0 
                        ? 'left-0 sm:left-1/2 sm:-translate-x-1/2' 
                        : 'left-1/2 -translate-x-1/2'
                    }`}>
                      <div className="bg-zinc-950/90 border border-white/10 rounded-xl p-3 backdrop-blur-xl shadow-2xl overflow-hidden relative">
                        <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-realm-green/50 to-transparent" />
                        <p className="text-[10px] font-pixel text-realm-green uppercase mb-1.5 tracking-tighter text-center">
                          {badge.name}
                          {badge.month && <span className="text-white/40 ml-1">({badge.month})</span>}
                        </p>
                        <p className="text-[10px] text-white/70 font-headline leading-tight italic text-center">"{badge.description}"</p>
                      </div>
                      <div className={`w-2 h-2 bg-zinc-950 border-r border-b border-white/10 rotate-45 -mt-1 relative z-10 ${
                        idx === 0 
                          ? 'ml-3 sm:mx-auto' 
                          : 'mx-auto'
                      }`} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="w-full bg-zinc-900/50 border border-zinc-800 p-5 md:p-6 rounded-xl mt-4">
            <h3 className="font-mojangles tracking-wide text-zinc-500 text-xs md:text-sm mb-8 pb-4 border-b border-zinc-800/50 flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] md:text-[18px]">bolt</span>
              Server Actions
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <motion.button 
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={handleShare}
                className="w-full bg-zinc-900/80 border border-zinc-800 p-3 rounded-lg flex items-center justify-center gap-2 text-zinc-400 hover:text-white hover:border-zinc-700 transition-all group"
              >
                {shareCopied ? <CheckCircle className="w-4 h-4 text-realm-green" /> : <Share2 className="w-4 h-4 transition-transform group-hover:scale-110" />}
                <span className="font-headline font-bold uppercase tracking-widest text-[10px]">Share</span>
              </motion.button>

              <motion.button 
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => {
                  if (!user) {
                    toast.error('Login Required', { description: 'You must be logged in to report a listing.' })
                    return
                  }
                  setIsReportModalOpen(true)
                }}
                className="w-full bg-zinc-900/80 border border-zinc-800 p-3 rounded-lg flex items-center justify-center gap-2 text-zinc-500 hover:text-red-400 hover:border-red-500/40 transition-all group"
              >
                <Flag className="w-4 h-4 transition-transform group-hover:scale-110" />
                <span className="font-headline font-bold uppercase tracking-widest text-[10px]">Report</span>
              </motion.button>
            </div>
          </div>
        </FramerIn>
      </div>

      {/* Ratings Section */}
      <FramerIn delay={0.5} className="w-full mt-4 md:mt-4">
        <div className="w-full bg-zinc-900/50 border border-zinc-800 p-5 md:p-8 rounded-xl">
          <div className="flex items-center justify-between mb-6 md:mb-8">
            <h2 className="font-pixel text-white text-base md:text-lg">Ratings</h2>
            <div className="flex items-center gap-2 md:gap-4 text-[10px] md:text-sm font-headline text-zinc-500 uppercase tracking-widest">
              <span>{server.rating_count} Reviews</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
            {ratings && ratings.length > 0 ? (
              <>
                {ratings.map((rating) => {
                  const isOwnReview = Boolean(user && rating.user_id === user.id)
                  return (
                    <motion.div 
                      initial={{ opacity: 0, y: isMobile ? 8 : 0, x: isMobile ? 0 : -16 }}
                      whileInView={{ opacity: 1, y: 0, x: 0 }}
                      viewport={{ once: true, margin: '-20px' }}
                      transition={{ duration: isMobile ? 0.25 : 0.35, ease: 'easeOut' }}
                      key={rating.id} 
                      className="bg-zinc-950 border border-zinc-800 p-5 md:p-6 rounded-xl space-y-3 relative min-h-[90px]"
                    >
                      <div className="flex justify-between items-start">
                        <Link 
                          to={`/profile/${rating.profiles?.discord_username || rating.profiles?.id}`} 
                          className="flex items-center gap-2 group/reviewer cursor-pointer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <img 
                            src={toStaticDiscordUrl(rating.profiles?.discord_avatar) || `https://ui-avatars.com/api/?name=${rating.profiles?.discord_username || 'Anonymous'}&background=random`} 
                            alt="Avatar" 
                            className="w-7 h-7 md:w-8 md:h-8 rounded-full border border-zinc-700 bg-zinc-900 object-cover"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.onerror = null
                              e.currentTarget.src = 'https://cdn.discordapp.com/embed/avatars/0.png'
                              if (rating.user_id && rating.profiles?.discord_id) {
                                const discordId = rating.profiles.discord_id
                                import('../lib/discord').then(({ syncDiscordProfile }) => {
                                  syncDiscordProfile({
                                    userId: rating.user_id,
                                    discordId: discordId || undefined,
                                  }).then((res) => {
                                    if (res?.success) {
                                      queryClient.invalidateQueries({ queryKey: ['serverRatings', server?.id] })
                                    }
                                  })
                                })
                              }
                            }}
                          />
                          <div>
                            <p className="text-zinc-200 font-bold text-xs md:text-sm leading-none group-hover/reviewer:text-realm-green transition-colors">{rating.profiles?.discord_username || 'Anonymous'}</p>
                            <p className="text-[9px] text-zinc-600 font-headline uppercase mt-1">
                              {new Date(rating.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </Link>
                        <div className="flex gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star 
                              key={s} 
                              className={`w-2.5 h-2.5 md:w-3 md:h-3 ${s <= rating.rating ? 'text-yellow-400 fill-yellow-400' : 'text-zinc-800'}`} 
                            />
                          ))}
                        </div>
                      </div>
                      {rating.comment && (
                        <p className={`text-zinc-400 text-xs md:text-sm leading-relaxed font-body italic ${isOwnReview ? 'pr-8' : ''}`}>" {rating.comment} "</p>
                      )}

                      {isOwnReview && (
                        <button
                          onClick={() => setIsRatingModalOpen(true)}
                          className="absolute bottom-3 right-3 md:bottom-4 md:right-4 p-1.5 text-zinc-500 hover:text-white hover:bg-zinc-900 border border-zinc-800/80 hover:border-zinc-700 rounded-md transition-all flex items-center justify-center group/edit shadow-sm"
                          title="Edit Review"
                          aria-label="Edit Review"
                        >
                          <Pencil className="w-3.5 h-3.5 group-hover/edit:text-realm-green transition-colors" />
                        </button>
                      )}
                    </motion.div>
                  )
                })}
                
                {/* Call to action item: only show if user hasn't rated yet */}
                {(!user || !ratings.some((r: any) => r.user_id === user.id)) && (
                  <motion.div 
                    initial={{ opacity: 0, y: isMobile ? 8 : 0, x: isMobile ? 0 : -16 }}
                    whileInView={{ opacity: 1, y: 0, x: 0 }}
                    viewport={{ once: true, margin: '-20px' }}
                    transition={{ duration: isMobile ? 0.25 : 0.35, ease: 'easeOut' }}
                    onClick={() => {
                      if (!user) {
                        toast.error('Login Required', { description: 'You must be logged in to review a listing.' })
                        return
                      }
                      setIsRatingModalOpen(true)
                    }}
                    className="bg-zinc-950/50 border border-dashed border-zinc-700/50 p-5 md:p-6 rounded-xl flex flex-col items-center justify-center text-center cursor-pointer hover:bg-zinc-900/50 hover:border-realm-green/50 transition-colors group min-h-[120px]"
                  >
                    <Star className="w-6 h-6 text-zinc-600 group-hover:text-realm-green mb-3 transition-colors" />
                    <p className="text-zinc-400 font-headline text-[10px] md:text-xs tracking-wide group-hover:text-zinc-300 transition-colors leading-relaxed">
                      Thoughts about this server? Rate now!
                    </p>
                  </motion.div>
                )}
              </>
            ) : (
              <div 
                onClick={() => {
                  if (!user) {
                    toast.error('Login Required', { description: 'You must be logged in to review a listing.' })
                    return
                  }
                  setIsRatingModalOpen(true)
                }}
                className="md:col-span-2 py-8 md:py-12 text-center cursor-pointer group hover:bg-zinc-900/30 rounded-xl transition-colors border border-transparent hover:border-zinc-800/50"
              >
                <Star className="w-8 h-8 text-zinc-700 group-hover:text-realm-green mb-3 mx-auto transition-colors" />
                <p className="text-zinc-500 font-headline text-[10px] md:text-sm uppercase tracking-widest group-hover:text-zinc-300 transition-colors">No reviews yet. Be the first to rate!</p>
              </div>
            )}
          </div>
        </div>
      </FramerIn>
        </>
      ) : (
        <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 mt-6 md:mt-8">
          {/* Column 1: Cast Vote & Benefits */}
          <FramerIn delay={0.3} className="space-y-4">
            <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-xl">
              <h2 className="font-pixel text-white text-base mb-6 flex items-center gap-2">
                <Gift className="w-5 h-5 text-realm-green" /> Cast Your Vote
              </h2>
              {user ? (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-3 bg-zinc-950/50 p-3 rounded-md border border-zinc-800/50 shadow-inner">
                    <PlayerAvatar 
                      username={debouncedMcUsername || 'MHF_Steve'}
                      alt="Minecraft Head" 
                      className="w-12 h-12 rounded-md bg-zinc-900 border border-zinc-700 object-contain shadow-md"
                    />
                    <input 
                      type="text" 
                      placeholder="Minecraft Username"
                      value={mcUsername}
                      onChange={(e) => setMcUsername(e.target.value)}
                      disabled={alreadyVoted || voteMutation.isPending || checkingVote || !isApproved}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-4 h-12 text-sm font-mojangles text-white placeholder:text-zinc-500 focus:outline-none focus:border-realm-green/50 transition-colors shadow-sm"
                    />
                  </div>
                  <button 
                    type="button"
                    onClick={handleVote}
                    disabled={isVoteDisabled}
                    style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}
                    className={`w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-md font-headline font-bold shadow-lg text-sm transition-all duration-150 ${
                      isVoteDisabled
                      ? (!isApproved ? 'bg-zinc-800 text-zinc-600 cursor-not-allowed border border-zinc-800' :
                         'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700')
                      : 'bg-[#4EC44E] text-zinc-950 hover:bg-[#85fc7e] active:bg-[#85fc7e] hover:scale-[1.02] active:scale-[0.98]'
                    }`}
                  >
                    <ArrowUpSquare className={`w-4 h-4 ${isVoteDisabled ? 'text-zinc-600' : ''}`} />
                    <span className="flex items-center gap-1.5">
                      {voteMutation.isPending ? 'Voting...' : checkingVote ? 'Checking...' : !isApproved ? 'Pending' : alreadyVoted ? 'Voted' : 'Submit Vote'}
                      {alreadyVoted && voteStatus?.lastVoteTime && (
                        <Suspense fallback={<div className="w-16 h-4 bg-zinc-800 animate-pulse rounded" />}>
                          <VoteTimer 
                            lastVoteTime={voteStatus.lastVoteTime} 
                            variant="compact"
                            onFinish={() => {
                                refetchVoteStatus()
                                refetchServer()
                            }}
                          />
                        </Suspense>
                      )}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="text-sm font-headline text-zinc-500 border border-zinc-800 p-6 rounded-md text-center bg-zinc-950/30">
                  Please log in to vote.
                </div>
              )}

              <div className="mt-8 border-t border-zinc-800/50 pt-6">
                <h3 className="font-headline font-bold text-xs text-zinc-500 uppercase tracking-widest mb-4">Voting Benefits</h3>
                <ul className="space-y-2">
                  <li className="flex items-start gap-2.5 text-xs text-zinc-300 font-body leading-relaxed">
                    <Activity className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    Help this server climb the global rankings.
                  </li>
                  <li className="flex items-start gap-2.5 text-xs text-zinc-300 font-body leading-relaxed">
                    <Users className="w-3.5 h-3.5 text-blue-400 mt-0.5 shrink-0" />
                    Support the server community and attract new players.
                  </li>
                  <li className="flex items-start gap-2.5 text-xs text-zinc-300 font-body leading-relaxed">
                    <Gift className="w-3.5 h-3.5 text-purple-400 mt-0.5 shrink-0" />
                    Receive special in-game rewards instantly via NuVotifier (V2).
                  </li>
                </ul>
              </div>
            </div>
          </FramerIn>

          {/* Column 2: Top & Recent Voters */}
          <FramerIn delay={0.4} className="space-y-6 h-full">
            {/* Top Voters */}
            <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-xl">
              <h2 className="font-pixel text-white text-base mb-6 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-realm-green" /> Top Voters
              </h2>
              {topVoters.length > 0 ? (
                <div className="space-y-4">
                  {/* Top 3 */}
                  <div className="flex items-end justify-center gap-1.5 sm:gap-2 pt-5 pb-1">
                    {/* 2nd */}
                    {topVoters[1] && (
                      <div className="order-1 w-[31%] flex flex-col items-center group">
                        <div className="relative mb-2">
                          <img
                            src={secondPlaceIcon}
                            loading="eager"
                            className="absolute -top-3 -left-3 w-6 h-6 z-30 object-contain drop-shadow-lg"
                            alt="2nd Place Icon"
                          />
                          <PlayerAvatar
                            username={topVoters[1].minecraft_username}
                            className="w-10 h-10 rounded-md border-2 border-zinc-400 object-cover shadow-2xl group-hover:scale-110 transition-transform bg-zinc-900"
                            alt={topVoters[1].minecraft_username}
                          />
                          <Medal className="absolute -bottom-1 -right-1 w-3.5 h-3.5 text-zinc-400 drop-shadow-lg" />
                        </div>
                        <div className="h-14 w-full bg-gradient-to-b from-zinc-400/20 to-zinc-400/5 md:backdrop-blur-sm border-t-2 border-zinc-400/30 rounded-t-md flex flex-col items-center justify-center p-1.5">
                          <span className="text-white font-pixel text-[7px] text-center line-clamp-1 mb-0.5 w-full">
                            {topVoters[1].minecraft_username}
                          </span>
                          <div className="flex items-center gap-1 text-zinc-400 font-headline text-[7px] uppercase tracking-widest font-bold">
                            <ThumbsUp className="w-2 h-2" />
                            {topVoters[1].vote_count}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 1st */}
                    {topVoters[0] && (
                      <div className="order-2 w-[38%] z-20 flex flex-col items-center group">
                        <div className="relative mb-2.5">
                          <img
                            src={firstPlaceIcon}
                            loading="eager"
                            className="absolute -top-4 -left-4 w-8 h-8 z-30 object-contain drop-shadow-xl"
                            alt="1st Place Icon"
                          />
                          <PlayerAvatar
                            username={topVoters[0].minecraft_username}
                            className="w-14 h-14 rounded-lg border-2 border-yellow-500 object-cover shadow-[0_0_25px_rgba(234,179,8,0.3)] group-hover:scale-110 transition-transform bg-zinc-900"
                            alt={topVoters[0].minecraft_username}
                          />
                          <Medal className="absolute -bottom-1.5 -right-1.5 w-4 h-4 text-yellow-500 drop-shadow-[0_0_10px_rgba(234,179,8,0.5)]" />
                        </div>
                        <div className="h-20 w-full bg-gradient-to-b from-yellow-500/30 to-yellow-500/5 md:backdrop-blur-sm border-t-2 border-yellow-500/40 rounded-t-lg flex flex-col items-center justify-center p-2">
                          <span className="text-white font-pixel text-[8px] text-center line-clamp-1 mb-1 w-full">
                            {topVoters[0].minecraft_username}
                          </span>
                          <div className="flex items-center gap-1 text-yellow-500 font-headline text-[8px] uppercase tracking-widest font-black">
                            <ThumbsUp className="w-2.5 h-2.5" />
                            {topVoters[0].vote_count}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 3rd */}
                    {topVoters[2] && (
                      <div className="order-3 w-[31%] flex flex-col items-center group">
                        <div className="relative mb-2">
                          <img
                            src={thirdPlaceIcon}
                            loading="eager"
                            className="absolute -top-3 -left-3 w-6 h-6 z-30 object-contain drop-shadow-lg"
                            alt="3rd Place Icon"
                          />
                          <PlayerAvatar
                            username={topVoters[2].minecraft_username}
                            className="w-9 h-9 rounded-md border-2 border-orange-700 object-cover shadow-2xl group-hover:scale-110 transition-transform bg-zinc-900"
                            alt={topVoters[2].minecraft_username}
                          />
                          <Medal className="absolute -bottom-1 -right-1 w-3 h-3 text-orange-700 drop-shadow-lg" />
                        </div>
                        <div className="h-11 w-full bg-gradient-to-b from-orange-700/20 to-orange-700/5 md:backdrop-blur-sm border-t-2 border-orange-700/30 rounded-t-md flex flex-col items-center justify-center p-1">
                          <span className="text-white font-pixel text-[6.5px] text-center line-clamp-1 mb-0.5 w-full">
                            {topVoters[2].minecraft_username}
                          </span>
                          <div className="flex items-center gap-1 text-orange-700 font-headline text-[6.5px] uppercase tracking-widest font-bold">
                            <ThumbsUp className="w-1.5 h-1.5" />
                            {topVoters[2].vote_count}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* #4 & #5 */}
                  {topVoters.slice(3).length > 0 && (
                    <div className="space-y-2 pt-1">
                      {topVoters.slice(3).map((voter, index) => {
                        const rank = index + 4
                        return (
                          <div key={rank} className="flex items-center justify-between bg-zinc-950 border border-zinc-800/50 p-2.5 rounded-md hover:border-zinc-700 transition-colors shadow-sm">
                            <div className="flex items-center gap-2.5">
                              <div className="w-5 text-center font-pixel text-xs text-zinc-600">
                                #{rank}
                              </div>
                              <PlayerAvatar username={voter.minecraft_username} className="w-6 h-6 rounded-sm bg-zinc-900 border border-zinc-800" alt={voter.minecraft_username} />
                              <div className="flex flex-col">
                                <span className="font-headline font-bold text-zinc-200 text-xs">{voter.minecraft_username}</span>
                                <span className="font-headline text-[9px] text-zinc-500 uppercase tracking-widest">{voter.vote_count} {voter.vote_count === 1 ? 'Vote' : 'Votes'}</span>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-sm font-headline text-zinc-500 border border-zinc-800 p-6 rounded-md text-center bg-zinc-950/30">
                  No votes recorded yet. Be the first!
                </div>
              )}
            </div>

            {/* Recent Votes */}
            <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-xl">
              <h2 className="font-pixel text-white text-base mb-6 flex items-center gap-2">
                <Clock className="w-5 h-5 text-realm-green" /> Recent Votes
              </h2>
              <div className="space-y-2">
                {recentVoters.length > 0 ? (
                  recentVoters.map((voter, index) => (
                    <div key={index} className="flex items-center justify-between bg-zinc-950 border border-zinc-800/50 p-2.5 rounded-md hover:border-zinc-700 transition-colors shadow-sm">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar username={voter.minecraft_username} className="w-6 h-6 rounded-sm bg-zinc-900 border border-zinc-800" alt={voter.minecraft_username} />
                        <span className="font-headline font-bold text-zinc-200 text-xs">{voter.minecraft_username}</span>
                      </div>
                      <div className="font-headline text-[9px] text-zinc-500 uppercase tracking-widest text-right">
                        {formatDistanceToNow(new Date(voter.created_at), { addSuffix: true })}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-sm font-headline text-zinc-500 border border-zinc-800 p-6 rounded-md text-center bg-zinc-950/30">
                    No recent votes.
                  </div>
                )}
              </div>
            </div>
          </FramerIn>

        </div>
      )}

    </AnimatedPage>

      <Suspense fallback={null}>
        <RatingModal 
          isOpen={isRatingModalOpen}
          onClose={() => setIsRatingModalOpen(false)}
          onSubmit={handleRatingSubmit}
          onRemove={handleRatingDelete}
          isSubmitting={ratingMutation.isPending}
          isRemoving={deleteRatingMutation.isPending}
          initialRating={ratings?.find((r: any) => r.user_id === user?.id)?.rating}
          initialComment={ratings?.find((r: any) => r.user_id === user?.id)?.comment || ''}
        />

        <ReportModal 
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          onSubmit={handleReportSubmit}
          isSubmitting={reportMutation.isPending}
        />

        <VoteSuccessModal
          isOpen={isVoteSuccessModalOpen}
          serverName={server.name}
          onReview={() => {
            setIsVoteSuccessModalOpen(false)
            setIsRatingModalOpen(true)
          }}
          onClose={() => setIsVoteSuccessModalOpen(false)}
        />
      </Suspense>
    </>
    )}
    </>
  )
}
