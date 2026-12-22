import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import wumpusLogoGif from '../assets/icon_gif/wumpus_re_logo.gif'

const VERIFICATION_GIF_DURATION_MS = 2480

interface VoteSuccessModalProps {
  isOpen: boolean
  serverName: string
  onReview: () => void
  onClose: () => void
}

export function VoteSuccessModal({
  isOpen,
  serverName,
  onReview,
  onClose,
}: VoteSuccessModalProps) {
  const [showWumpus, setShowWumpus] = useState(false)

  useEffect(() => {
    if (!isOpen) {
      setShowWumpus(false)
      return
    }
    setShowWumpus(false)
    const timer = window.setTimeout(() => setShowWumpus(true), VERIFICATION_GIF_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [isOpen])

  const modalRoot = typeof document !== 'undefined' ? document.getElementById('modal-root') : null
  if (!modalRoot) return null

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 transform-gpu"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[290px] sm:max-w-[330px] overflow-hidden bg-[#313233] border-4 border-[#101010] shadow-[8px_8px_0_rgba(0,0,0,0.5)] rounded-none"
          >
            {/* Pixel Variant Bevels */}
            <div className="absolute inset-0 border-t-2 border-l-2 border-white/10 pointer-events-none" />
            <div className="absolute inset-0 border-b-2 border-r-2 border-black/40 pointer-events-none" />

            <div className="relative z-10 p-5 md:p-6 flex flex-col items-center text-center">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="absolute top-2.5 right-2.5 w-7 h-7 flex items-center justify-center bg-black/20 border-2 border-[#101010] text-white/40 hover:text-white hover:bg-black/40 transition-all"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <img
                src={showWumpus ? wumpusLogoGif : '/upgrades/4364-verification-icon.gif'}
                alt={showWumpus ? 'Realm Explorer' : 'Vote Verified'}
                className="w-20 h-20 md:w-24 md:h-24 object-contain -mt-1 mb-2 select-none"
              />

              <h2 className="font-pixel text-white text-sm md:text-base uppercase tracking-wider leading-snug mb-4 break-words">
                Thank you for Voting {serverName}!
              </h2>

              <div className="flex gap-2.5 w-full">
                <button
                  type="button"
                  onClick={onReview}
                  className="flex-1 py-2 px-3 bg-white/5 border-2 border-[#101010] text-white/80 hover:text-white hover:bg-white/10 font-mojangles text-[11px] uppercase tracking-widest shadow-[2px_2px_0_rgba(0,0,0,0.4)] transition-all"
                >
                  Review
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2 px-3 bg-realm-green border-2 border-[#101010] text-zinc-950 hover:bg-[#85fc7e] font-mojangles text-[11px] uppercase tracking-widest shadow-[2px_2px_0_rgba(0,0,0,0.4)] transition-all"
                >
                  Done
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )

  return createPortal(modalContent, modalRoot)
}
