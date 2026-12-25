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
      commit()
      return
    }

    const transition = document.startViewTransition(commit)
    activeTransitionRef.current = transition
    transition.ready.catch(() => {})
    void Promise.all([transition.updateCallbackDone, transition.finished])
      .catch(() => {})
      .finally(() => {
        if (activeTransitionRef.current === transition) {
          activeTransitionRef.current = undefined
        }
      })
  }, [location.pathname, location.hash, outlet])

  useEffect(() => {
    return () => {
      visitRef.current += 1
      activeTransitionRef.current?.skipTransition()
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
