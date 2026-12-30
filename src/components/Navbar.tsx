import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useGlobalStats, useUnreadMailCount } from '../hooks/queries'
import { useEffect, useState, useRef, useCallback } from 'react'
import { Menu, LogOut, LayoutDashboard, Home, Calendar, Globe, Info, Trophy, ChevronDown, Users, BookOpen, ShieldCheck, Medal, ChevronsUp, Pickaxe, Code2, Award, Wrench, Mail, Search } from 'lucide-react'
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion'
import { NotificationDropdown } from './NotificationDropdown'
import { DiscordAvatar } from './DiscordAvatar'
import { GlobalSearchBar } from './GlobalSearch'
import fireworkLeftImg from '../assets/headbar/firework-left.svg'
import fireworkRightImg from '../assets/headbar/firework-right.svg'
const GoldIngot = '/upgrades/9515-mc-gold-ingot.png'
const GoldGradient = '/upgrades/gold-minecraft-gradient.webp'

export function Navbar() {
  const { user, profile, signInWithDiscord, signOut, isModerator, isExplorerPlus } = useAuth()
  const { data: stats } = useGlobalStats()
  const { data: unreadMailCount = 0 } = useUnreadMailCount(user?.id)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileExpanded, setMobileExpanded] = useState<string[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const location = useLocation()

  const handleOpenSearch = useCallback(() => {
    setUserMenuOpen(false)
    setMobileMenuOpen(false)
    setSearchOpen(true)
  }, [])

  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false)
  }, [])

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  const accountMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [userMenuOpen])

  const navItems = [
    { label: 'Home', path: '/', icon: <Home className="w-4 h-4" /> },
    {
      label: 'Events',
      path: '/rotm',
      icon: <Calendar className="w-4 h-4" />,
      children: [
        { label: 'ROTM', path: '/rotm', icon: <Medal className="w-4 h-4" /> },
        { label: 'SOTM', path: '/sotm', icon: <Award className="w-4 h-4" /> },
        { label: 'BOTM', path: '/botm', icon: <Pickaxe className="w-4 h-4" /> },
        { label: 'DOTM', path: '/dotm', icon: <Code2 className="w-4 h-4" /> },
        { label: 'OTM Standings', path: '/otm-standings', icon: <ChevronsUp className="w-4 h-4" /> },
      ]
    },
    {
      label: 'Servers',
      path: '/servers',
      icon: <Globe className="w-4 h-4" />,
      children: [
        { label: 'Leaderboards', path: '/leaderboards', icon: <Trophy className="w-4 h-4" /> },
      ]
    },
    {
      label: 'Projects',
      path: '/projects',
      icon: <Pickaxe className="w-4 h-4" />
    },
    {
      label: 'About',
      path: '/about',
      icon: <Info className="w-4 h-4" />,
      children: [
        { label: 'About Us', path: '/about', icon: <Info className="w-4 h-4" /> },
        { label: 'Our Team', path: '/team', icon: <Users className="w-4 h-4" /> },
        { label: 'Blog', path: '/blog', icon: <BookOpen className="w-4 h-4" /> },
        { label: 'RE Tools', path: 'https://tools.realmexplorer.xyz/', icon: <Wrench className="w-4 h-4" /> },
      ]
    },
  ]

  const [activeDropdown, setActiveDropdown] = useState<string | null>(null)
  const dropdownTimeoutRef = useRef<number | null>(null)

  const handleMouseEnter = (label: string) => {
    if (dropdownTimeoutRef.current) window.clearTimeout(dropdownTimeoutRef.current)
    setActiveDropdown(label)
  }

  const handleMouseLeave = () => {
    dropdownTimeoutRef.current = window.setTimeout(() => {
      setActiveDropdown(null)
    }, 150)
  }

  return (
    <>
      <nav data-persistent-header className="fixed top-0 w-full z-50 bg-[#1A3D1A]/80 backdrop-blur-xl border-b border-white/5 shadow-xl shadow-green-900/10 transition-all overflow-x-clip">
        <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-10 md:z-0" aria-hidden="true">
          <img
            src={fireworkLeftImg}
            alt=""
            className="absolute top-0 left-0 h-full w-auto object-contain opacity-65 md:opacity-100"
          />
          <img
            src={fireworkRightImg}
            alt=""
            className="hidden md:block absolute top-0 right-0 h-full w-auto object-contain"
          />
        </div>
        <div className="relative z-20 flex justify-between items-center px-8 h-16 max-w-7xl mx-auto">
          <Link to="/" className="flex items-center gap-4 group shrink-0">
            <motion.div
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.9 }}
              className="w-14 h-14 flex items-center justify-center"
            >
              <img
                className="w-full h-full object-contain"
                alt="RE logo"
                src="/logoRE.png"
                width={56}
                height={56}
              />
            </motion.div>
            <span className="text-sm md:text-base font-pixel text-white hidden sm:inline-flex items-center leading-none tracking-wide -translate-y-[1px]">
              Realm Explorer
            </span>
          </Link>
          <div
            className={`hidden md:flex items-center gap-2 font-mojangles text-xs tracking-wide text-white transition-opacity duration-200 ${
              searchOpen ? 'md:opacity-0 md:pointer-events-none xl:opacity-100 xl:pointer-events-auto' : 'opacity-100'
            }`}
          >
            <LayoutGroup id="navbar-nav">
              {navItems.map((item) => {
                const isActive = location.pathname === item.path
                const hasChildren = item.children && item.children.length > 0

                return (
                  <div
                    key={item.path}
                    className="relative"
                    onMouseEnter={() => hasChildren && handleMouseEnter(item.label)}
                    onMouseLeave={() => hasChildren && handleMouseLeave()}
                  >
                    <Link
                      to={item.path}
                      className="relative flex items-center gap-2 px-4 py-2 rounded transition-colors group"
                    >
                      {isActive && (
                        <motion.div
                          layoutId="nav-active"
                          className="absolute inset-0 bg-white/10 rounded"
                          transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                        />
                      )}
                      <span className={`relative flex items-center gap-2 leading-none ${isActive ? 'text-white' : 'text-white/80 group-hover:text-white'}`}>
                        {item.icon}
                        <span className="leading-none translate-y-[1px]">{item.label}</span>
                        {hasChildren && (
                          <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${activeDropdown === item.label ? 'rotate-180' : ''}`} />
                        )}
                      </span>
                    </Link>

                    {hasChildren && (
                      <AnimatePresence>
                        {activeDropdown === item.label && (
                          <motion.div
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                            transition={{ duration: 0.2, ease: "easeOut" }}
                            className="absolute left-0 mt-1 w-40 bg-zinc-900/90 border border-white/5 backdrop-blur-xl rounded-md shadow-2xl py-2 flex flex-col gap-1 z-50 overflow-hidden"
                          >
                            {item.children?.map((child) => {
                              const isLinkActive = location.pathname === child.path
                              const isExternal = child.path.startsWith('http')

                              if (isExternal) {
                                return (
                                  <a
                                    key={child.path}
                                    href={child.path}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => setActiveDropdown(null)}
                                    className="relative flex items-center gap-3 px-4 py-2 text-xs transition-colors group/child text-white/80 hover:text-white hover:bg-white/5"
                                  >
                                    <span className="relative flex items-center gap-3">
                                      {child.icon}
                                      {child.label}
                                    </span>
                                  </a>
                                )
                              }

                              return (
                                <Link
                                  key={child.path}
                                  to={child.path}
                                  onClick={() => setActiveDropdown(null)}
                                  className={`relative flex items-center gap-3 px-4 py-2 text-xs transition-colors group/child ${isLinkActive
                                    ? 'text-white'
                                    : 'text-white/80 hover:text-white hover:bg-white/5'
                                    }`}
                                >
                                  {isLinkActive && (
                                    <motion.div
                                      layoutId="nav-active"
                                      className="absolute inset-0 bg-white/10 rounded"
                                      transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                                    />
                                  )}
                                  <span className="relative flex items-center gap-3">
                                    {child.icon}
                                    {child.label}
                                  </span>
                                </Link>
                              )
                            })}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    )}
                  </div>
                )
              })}
            </LayoutGroup>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleOpenSearch}
              aria-label="Search"
              aria-expanded={searchOpen}
              initial={false}
              animate={searchOpen ? { opacity: 0, scale: 0.8, x: 16 } : { opacity: 1, scale: 1, x: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className={`relative p-2 transition-colors group text-white/60 hover:text-white ${
                searchOpen ? 'pointer-events-none' : ''
              }`}
            >
              <Search className="w-5 h-5" />
            </motion.button>

            <motion.div
              initial={false}
              animate={searchOpen ? { x: '115%', opacity: 0 } : { x: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              aria-hidden={searchOpen}
              className={`flex items-center gap-3 md:gap-4 ${searchOpen ? 'pointer-events-none' : ''}`}
            >
              {!user ? (
                <button
                  onClick={() => signInWithDiscord(window.location.pathname)}
                  tabIndex={searchOpen ? -1 : 0}
                  className="bg-[#4752c4] hover:bg-[#5865f2] active:bg-[#3c45a5] border-2 border-t-[#7983f5]/60 border-l-[#7983f5]/60 border-b-black/90 border-r-black/90 text-white px-3 py-1.5 sm:px-4 sm:py-2 rounded-none font-pixel uppercase tracking-wider text-[8px] sm:text-[9px] leading-none shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none flex items-center justify-center gap-2 transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                >
                  <svg
                    className="w-4 h-4 shrink-0 fill-current drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                  </svg>
                  <span className="sm:hidden leading-none -translate-y-[1px]">Login</span>
                  <span className="hidden sm:inline leading-none -translate-y-[1px]">Login with Discord</span>
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <NotificationDropdown />
                  <Link
                    to={profile?.discord_username ? `/profile/${profile.discord_username}` : '/dashboard'}
                    tabIndex={searchOpen ? -1 : 0}
                    className="md:hidden relative flex items-center justify-center p-0.5 rounded-full hover:ring-2 hover:ring-white/20 active:scale-95 transition-all focus:outline-none"
                    aria-label="Your profile"
                  >
                    <DiscordAvatar
                      src={profile?.discord_avatar || (user.user_metadata?.avatar_url as string | undefined)}
                      decorationUrl={profile?.discord_avatar_decoration}
                      alt={profile?.discord_username || 'User avatar'}
                      sizeClassName="w-8 h-8"
                      avatarClassName="rounded-full bg-zinc-800"
                    />
                  </Link>
                  <div className="relative hidden md:block" ref={accountMenuRef}>
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      tabIndex={searchOpen ? -1 : 0}
                      onClick={() => {
                        if (window.innerWidth >= 768) {
                          setUserMenuOpen(!userMenuOpen)
                        }
                      }}
                      className="flex items-center gap-3 bg-white/5 hover:bg-white/10 px-3 py-2 rounded-md transition-colors border border-white/5"
                    >
                      <DiscordAvatar
                        src={profile?.discord_avatar}
                        decorationUrl={profile?.discord_avatar_decoration}
                        alt="avatar"
                        sizeClassName="w-8 h-8"
                        avatarClassName="rounded-full bg-zinc-800"
                      />
                      <span className="text-sm font-headline text-white hidden sm:block">{profile?.discord_username || 'User'}</span>
                    </motion.button>

                    <AnimatePresence>
                      {userMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          className="absolute right-0 mt-3 w-48 bg-zinc-900 border border-zinc-800 rounded-md shadow-2xl py-2 flex flex-col gap-1 z-50 overflow-hidden"
                        >
                          <Link
                            to={`/profile/${profile?.discord_username}`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 font-mojangles text-xs text-white/80 hover:text-white hover:bg-zinc-800 transition-colors"
                          >
                            <Users className="w-4 h-4" />
                            Profile
                          </Link>
                          <Link
                            to="/dashboard"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 font-mojangles text-xs text-white/80 hover:text-white hover:bg-zinc-800 transition-colors"
                          >
                            <LayoutDashboard className="w-4 h-4" />
                            Your Listings
                          </Link>
                          <Link
                            to="/mail"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 font-mojangles text-xs text-white/80 hover:text-white hover:bg-zinc-800 transition-colors"
                          >
                            <Mail className="w-4 h-4" />
                            <span className="flex-1">Mail</span>
                            {unreadMailCount > 0 && (
                              <span className="bg-realm-green text-zinc-950 text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none">
                                {unreadMailCount > 9 ? '9+' : unreadMailCount}
                              </span>
                            )}
                          </Link>
                          {isModerator && (
                            <Link
                              to="/admin"
                              onClick={() => setUserMenuOpen(false)}
                              className="flex items-center gap-3 px-4 py-2 font-mojangles text-xs text-white hover:bg-zinc-800 transition-colors"
                            >
                              <LayoutDashboard className="w-4 h-4" />
                              Panel
                            </Link>
                          )}
                          <Link
                            to="/upgrade"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 text-xs text-white font-black hover:opacity-90 transition-all relative overflow-hidden"
                            style={{
                              backgroundImage: `linear-gradient(rgba(0,0,0,0.4), rgba(0,0,0,0.4)), url(${GoldGradient})`,
                              backgroundSize: 'cover',
                              backgroundPosition: 'center',
                            }}
                          >
                            <img src={GoldIngot} alt="" className="w-4 h-4 object-contain drop-shadow-[0_0_2px_rgba(0,0,0,0.8)]" />
                            <span style={{ textShadow: '0 0 4px rgba(0,0,0,0.8)' }}>
                              {isExplorerPlus ? 'Explorer+' : 'Upgrade to Explorer+'}
                            </span>
                          </Link>
                          <button
                            onClick={() => {
                              setUserMenuOpen(false)
                              signOut()
                            }}
                            className="flex w-full items-center gap-3 px-4 py-2 font-mojangles text-xs text-red-400 hover:text-red-300 hover:bg-zinc-800 outline-none transition-colors text-left"
                          >
                            <LogOut className="w-4 h-4" />
                            Sign Out
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              )}
              <motion.button
                whileTap={{ scale: 0.95 }}
                tabIndex={searchOpen ? -1 : 0}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden text-white ml-1 p-2 rounded hover:bg-white/10 transition-colors flex items-center justify-center focus:outline-none"
                aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              >
                <Menu className="w-6 h-6" />
              </motion.button>
            </motion.div>
          </div>
        </div>

        <GlobalSearchBar isOpen={searchOpen} onClose={handleCloseSearch} />
      </nav>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/60 z-[60] md:hidden"
              style={{ willChange: 'opacity' }}
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: "spring", damping: 30, stiffness: 300, mass: 0.8 }}
              className="fixed right-0 top-0 bottom-0 w-[60%] bg-zinc-950 border-l border-white/10 z-[70] md:hidden flex flex-col shadow-2xl"
              style={{ willChange: 'transform' }}
            >
              <div className="p-6 flex flex-col h-full">
                <div className="flex items-center justify-between mb-6 border-b border-white/5 pb-3">
                  <Link
                    to="/"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 group"
                  >
                    <img
                      src="/logoRE.png"
                      className="w-10 h-10 object-contain"
                      alt="RE Logo"
                    />
                  </Link>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2 text-zinc-500 hover:text-white transition-colors"
                  >
                    <LogOut className="w-4 h-4 rotate-180" />
                  </button>
                </div>

                <div className="flex flex-col gap-1 flex-grow overflow-y-auto pr-2">
                  {navItems.map((item) => {
                    const isActive = location.pathname === item.path
                    const hasChildren = item.children && item.children.length > 0
                    const isDropdown = (item.label === 'Events' || item.label === 'About') && hasChildren
                    const isExpanded = mobileExpanded.includes(item.label)
                    const isServers = item.label === 'Servers'
                    const isProjects = item.label === 'Projects'

                    return (
                      <div key={item.path} className="flex flex-col gap-0.5">
                        {isDropdown ? (
                          <button
                            onClick={() => {
                              setMobileExpanded(prev =>
                                prev.includes(item.label)
                                  ? prev.filter(l => l !== item.label)
                                  : [...prev, item.label]
                              )
                            }}
                            className={`flex items-center gap-2.5 px-3 py-1.5 rounded font-mojangles text-[11px] tracking-wide transition-all w-full text-left ${isActive || isExpanded
                              ? 'bg-realm-green/10 text-realm-green'
                              : 'text-white/70 hover:text-white hover:bg-white/5'
                              }`}
                          >
                            <span className="text-realm-green">
                              {item.icon}
                            </span>
                            {item.label}
                            <ChevronDown className={`ml-auto w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                          </button>
                        ) : (
                          <Link
                            to={item.path}
                            onClick={() => setMobileMenuOpen(false)}
                            className={`flex items-center gap-2.5 px-3 py-1.5 rounded font-mojangles text-[11px] tracking-wide transition-all ${isActive
                              ? 'bg-realm-green text-zinc-950'
                              : isServers
                                ? 'text-realm-green border border-realm-green/30'
                                : isProjects
                                  ? 'text-[#3B81F5] border border-[#3B81F5]/30'
                                  : 'text-white/70 hover:text-white hover:bg-white/5'
                              }`}
                          >
                            <span className={`${isActive ? 'text-zinc-950' : isProjects ? 'text-[#3B81F5]' : 'text-realm-green'} transition-colors`}>
                              {item.icon}
                            </span>
                            {item.label}

                            {isServers && (
                              <span className="ml-auto text-realm-green text-[9px] font-mono font-bold">
                                +{stats?.servers || 0}
                              </span>
                            )}
                          </Link>
                        )}

                        <AnimatePresence initial={false}>
                          {hasChildren && (isExpanded || !isDropdown) && (
                            <motion.div
                              initial={isDropdown ? { height: 0, opacity: 0 } : false}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={isDropdown ? { height: 0, opacity: 0 } : undefined}
                              transition={{ duration: 0.2, ease: "easeInOut" }}
                              className="flex flex-col gap-0.5 ml-3 border-l border-white/5 pl-2 overflow-hidden"
                            >
                              {item.children?.map(child => {
                                const isExternal = child.path.startsWith('http')
                                if (isExternal) {
                                  return (
                                    <a
                                      key={child.path}
                                      href={child.path}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() => setMobileMenuOpen(false)}
                                      className="flex items-center gap-2 px-3 py-1.5 rounded font-mojangles text-[10px] tracking-wide transition-all text-white/50 hover:text-white hover:bg-white/5"
                                    >
                                      {child.icon}
                                      {child.label}
                                    </a>
                                  )
                                }
                                return (
                                  <Link
                                    key={child.path}
                                    to={child.path}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={`flex items-center gap-2 px-3 py-1.5 rounded font-mojangles text-[10px] tracking-wide transition-all ${location.pathname === child.path ? 'text-realm-green bg-realm-green/10' : 'text-white/30 hover:text-white hover:bg-white/5'}`}
                                  >
                                    {child.icon}
                                    {child.label}
                                  </Link>
                                )
                              })}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )
                  })}
                </div>

                <div className="pt-6 border-t border-white/5 flex flex-col gap-4 mt-auto">
                  {!user ? (
                    <button
                      onClick={() => signInWithDiscord(window.location.pathname)}
                      className="w-full bg-[#4752c4] hover:bg-[#5865f2] active:bg-[#3c45a5] border-2 border-t-[#7983f5]/60 border-l-[#7983f5]/60 border-b-black/90 border-r-black/90 text-white py-2.5 px-3 rounded-none font-pixel uppercase tracking-wider text-[9px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none flex items-center justify-center gap-2 transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                    >
                      <svg className="w-4 h-4 shrink-0 fill-current drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                      </svg>
                      <span className="text-center leading-tight">
                        Login with<br />Discord
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <Link
                        to="/upgrade"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-3 px-4 py-3 border border-black/20 rounded transition-all group overflow-hidden relative"
                        style={{
                          backgroundImage: `linear-gradient(rgba(0,0,0,0.4), rgba(0,0,0,0.4)), url(${GoldGradient})`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center'
                        }}
                      >
                        <img src={GoldIngot} alt="" className="w-5 h-5 object-contain drop-shadow-[0_0_2px_rgba(0,0,0,0.8)]" />
                        <span
                          className="text-white font-headline font-black text-[10px] uppercase tracking-widest"
                          style={{ textShadow: '0 0 4px rgba(0,0,0,0.8)' }}
                        >
                          {isExplorerPlus ? 'Explorer+' : 'Upgrade to Explorer+'}
                        </span>
                      </Link>

                      <Link
                        to={`/profile/${profile?.discord_username}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-3 px-4 py-2 bg-white/5 hover:bg-white/10 rounded border border-white/5 transition-colors group"
                      >
                        <DiscordAvatar
                          src={profile?.discord_avatar}
                          decorationUrl={profile?.discord_avatar_decoration}
                          alt=""
                          sizeClassName="w-8 h-8"
                          avatarClassName="rounded-full border-2 border-realm-green/20"
                        />
                        <span className="text-white text-xs font-bold truncate group-hover:text-realm-green transition-colors">{profile?.discord_username}</span>
                      </Link>

                      <Link
                        to="/dashboard"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center justify-center gap-2 px-3 py-2 bg-white/5 hover:bg-white/10 rounded border border-white/5 transition-colors group"
                      >
                        <LayoutDashboard className="w-4 h-4 shrink-0 text-white/60 group-hover:text-white transition-colors" />
                        <span className="text-[10px] font-mojangles leading-none whitespace-nowrap tracking-wider translate-y-[1px] text-white/70 group-hover:text-white transition-colors">My Listings</span>
                      </Link>

                      <div className={`grid ${isModerator ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
                        <Link
                          to="/mail"
                          onClick={() => setMobileMenuOpen(false)}
                          className="relative flex items-center justify-center gap-1.5 px-2 py-2 rounded bg-white/5 hover:bg-white/10 transition-colors border border-white/5"
                        >
                          <Mail className="w-4 h-4 shrink-0 text-white/60" />
                          <span className="text-[10px] font-mojangles leading-none whitespace-nowrap tracking-wider translate-y-[1px] text-white/40">Mail</span>
                          {unreadMailCount > 0 && (
                            <span className="absolute top-1 right-1 bg-realm-green text-zinc-950 text-[8px] font-bold px-1 py-0.5 rounded-full leading-none">
                              {unreadMailCount > 9 ? '9+' : unreadMailCount}
                            </span>
                          )}
                        </Link>
                        {isModerator && (
                            <Link 
                              to="/admin"
                              onClick={() => setMobileMenuOpen(false)}
                              className="flex items-center justify-center gap-1.5 px-2 py-2 rounded bg-realm-green/10 hover:bg-realm-green/20 transition-colors border border-realm-green/20"
                            >
                              <ShieldCheck className="w-4 h-4 shrink-0 text-realm-green" />
                              <span className="text-[10px] font-mojangles leading-none whitespace-nowrap tracking-wider translate-y-[1px] text-realm-green/60">Panel</span>
                            </Link>
                        )}
                      </div>

                      <button
                        onClick={() => {
                          setMobileMenuOpen(false)
                          signOut()
                        }}
                        className="flex w-full items-center justify-center gap-3 px-4 py-2 rounded font-mojangles text-[10px] tracking-[0.2em] text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
