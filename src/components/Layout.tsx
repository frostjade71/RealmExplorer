import { Suspense, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useOutlet } from 'react-router-dom'
import { Navbar } from './Navbar'
import { Footer } from './Footer'
import { LoadingSpinner } from './FeedbackStates'

import { CookieBanner } from './CookieBanner'
import { CommunityOneWidget } from './CommunityOneWidget'
import { scrollToTop } from '../lib/scroll'

function positionFadePage(page: HTMLElement | null, hash: string) {
  if (!page) return
  page.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  if (!hash) return
  let id: string
  try {
    id = decodeURIComponent(hash.slice(1))
  } catch {
    return
  }
  const target = document.getElementById(id)
  if (target && page.contains(target)) {
    target.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
}

function RouteFallback() {
  const { hash } = useLocation()

  useEffect(() => {
    if (hash) return
    scrollToTop()
    return () => scrollToTop()
  }, [hash])

  return (
    <div className="flex-grow flex items-center justify-center min-h-[60vh]">
      <LoadingSpinner />
    </div>
  )
}

export function Layout() {
  const location = useLocation()
  const outlet = useOutlet()
  const pageRef = useRef<HTMLElement>(null)
  const [rendered, setRendered] = useState({ pathname: location.pathname, outlet })
  const renderedPathnameRef = useRef(location.pathname)
  const visitRef = useRef(0)
  const activeTransitionRef = useRef<ViewTransition | undefined>(undefined)
  const [isTransitioning, setIsTransitioning] = useState(false)

  useEffect(() => {
    if (location.pathname === renderedPathnameRef.current) {
      setRendered({ pathname: location.pathname, outlet })
      return
    }

    visitRef.current += 1
    const currentVisit = visitRef.current
    activeTransitionRef.current?.skipTransition()

    const commit = () => {
      if (currentVisit !== visitRef.current) return
      flushSync(() => {
        renderedPathnameRef.current = location.pathname
        setRendered({ pathname: location.pathname, outlet })
      })
      const page = pageRef.current
      if (page) {
        page.focus({ preventScroll: true })
        positionFadePage(page, location.hash)
      }
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || prefersReducedMotion) {
      setIsTransitioning(false)
      commit()
      return
    }

    // Hide blur edges immediately while the View Transition top layer runs,
    // so they fade in smoothly once the transition completes instead of popping in.
    document.querySelector('.progressive-blur.top-blur')?.classList.add('is-hidden')
    document.querySelector('.progressive-blur.bottom-blur')?.classList.add('is-hidden')
    setIsTransitioning(true)
    const transition = document.startViewTransition(commit)
    activeTransitionRef.current = transition
    transition.ready.catch(() => {})
    void Promise.all([transition.updateCallbackDone, transition.finished])
      .catch(() => {})
      .finally(() => {
        if (activeTransitionRef.current === transition) {
          activeTransitionRef.current = undefined
          setIsTransitioning(false)
        }
      })
  }, [location.pathname, location.hash, outlet])

  useEffect(() => {
    const page = pageRef.current
    const topBlur = document.querySelector<HTMLElement>('.progressive-blur.top-blur')
    const bottomBlur = document.querySelector<HTMLElement>('.progressive-blur.bottom-blur')
    if (!page || (!topBlur && !bottomBlur)) return

    if (isTransitioning) {
      topBlur?.classList.add('is-hidden')
      bottomBlur?.classList.add('is-hidden')
      return
    }

    const threshold = 2
    const updateBlurEdges = () => {
      const atTop = page.scrollTop <= threshold
      const atBottom = page.scrollTop + page.clientHeight >= page.scrollHeight - threshold
      topBlur?.classList.toggle('is-hidden', atTop)
      bottomBlur?.classList.toggle('is-hidden', atBottom)
    }

    updateBlurEdges()
    page.addEventListener('scroll', updateBlurEdges, { passive: true })
    window.addEventListener('resize', updateBlurEdges, { passive: true })

    const resizeObserver = new ResizeObserver(updateBlurEdges)
    resizeObserver.observe(page)
    Array.from(page.children).forEach(child => {
      if (!child.classList.contains('progressive-blur')) {
        resizeObserver.observe(child)
      }
    })

    return () => {
      page.removeEventListener('scroll', updateBlurEdges)
      window.removeEventListener('resize', updateBlurEdges)
      resizeObserver.disconnect()
    }
  }, [rendered.pathname, isTransitioning])

  useEffect(() => {
    return () => {
      visitRef.current += 1
      activeTransitionRef.current?.skipTransition()
      document.querySelector('.progressive-blur.top-blur')?.classList.add('is-hidden')
      document.querySelector('.progressive-blur.bottom-blur')?.classList.add('is-hidden')
    }
  }, [])

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
      <Navbar />
      <main
        ref={pageRef}
        data-fade-page
        tabIndex={-1}
        className="flex-1 min-h-0 pt-16 flex flex-col outline-none main-scrollbar"
      >
        <div className="progressive-blur top-blur is-hidden" aria-hidden="true">
          <div className="layer blur-1" />
          <div className="layer blur-2" />
          <div className="layer blur-3" />
          <div className="layer blur-4" />
          <div className="layer blur-5" />
          <div className="layer blur-6" />
          <div className="layer blur-7" />
          <div className="layer blur-8" />
        </div>
        <div className="progressive-blur bottom-blur is-hidden" aria-hidden="true">
          <div className="layer blur-1" />
          <div className="layer blur-2" />
          <div className="layer blur-3" />
          <div className="layer blur-4" />
          <div className="layer blur-5" />
          <div className="layer blur-6" />
          <div className="layer blur-7" />
          <div className="layer blur-8" />
        </div>
        <Suspense fallback={<RouteFallback />}>
          <div key={rendered.pathname} className="flex-grow flex flex-col">
            {rendered.outlet}
          </div>
        </Suspense>
        <Footer />
      </main>

      <CookieBanner />
      <CommunityOneWidget />
    </div>
  )
}
