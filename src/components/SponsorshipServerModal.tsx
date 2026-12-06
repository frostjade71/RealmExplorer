import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, X, Server as ServerIcon, ArrowUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import mcWorldIcon from '../assets/homepage/mcworld.webp'
import type { Server } from '../types'
import { LoadingSpinner } from './FeedbackStates'

interface SponsorshipServerModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: (serverId: string) => void
  servers: Server[]
  isLoadingServers: boolean
  isRedeeming: boolean
  redeemProgress?: number
  voucherCode: string
  durationDays: number
}

export function SponsorshipServerModal({
  isOpen,
  onClose,
  onConfirm,
  servers,
  isLoadingServers,
  isRedeeming,
  redeemProgress = 0,
  voucherCode,
  durationDays,
}: SponsorshipServerModalProps) {
  const [selectedServerId, setSelectedServerId] = useState('')

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  const effectiveSelectedServerId = servers.some((s) => s.id === selectedServerId)
    ? selectedServerId
    : ''

  const handleClose = () => {
    if (isRedeeming) return
    setSelectedServerId('')
    onClose()
  }

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm transform-gpu">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            className="relative w-full max-w-md bg-[#313233] border-4 border-[#101010] shadow-[8px_8px_0_rgba(0,0,0,0.5)] overflow-hidden"
          >
            {/* Pixel Bevels */}
            <div className="absolute inset-0 border-t-2 border-l-2 border-white/10 pointer-events-none" />
            <div className="absolute inset-0 border-b-2 border-r-2 border-black/40 pointer-events-none" />

            <div className="p-5 sm:p-6 md:p-7 relative z-10">
              {/* Header */}
              <div className="flex justify-between items-start gap-2.5 sm:gap-3 mb-5">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 bg-zinc-900 border-2 border-[#101010] shadow-[2px_2px_0_rgba(0,0,0,0.3)] flex items-center justify-center shrink-0">
                    <img
                      src={mcWorldIcon}
                      alt="Server"
                      className="w-6 h-6 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-pixel text-white text-[11px] sm:text-sm md:text-base uppercase tracking-wide sm:tracking-wider leading-snug">
                      Choose a Server
                    </h2>
                    <p className="font-headline text-[10px] text-[#5ce1e6] uppercase tracking-wider mt-0.5 truncate">
                      Voucher {voucherCode} • {durationDays} Days
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleClose}
                  disabled={isRedeeming}
                  className="w-8 h-8 shrink-0 bg-black/20 border-2 border-[#101010] text-white/40 hover:text-white hover:bg-black/40 flex items-center justify-center transition-all disabled:opacity-40"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              {isLoadingServers ? (
                <div className="py-10 flex flex-col items-center justify-center gap-3">
                  <LoadingSpinner />
                  <p className="text-zinc-400 font-headline text-xs">
                    Loading your approved listings...
                  </p>
                </div>
              ) : servers.length === 0 ? (
                <div className="bg-zinc-950/50 border-2 border-[#101010] p-5 text-center mb-6">
                  <ServerIcon className="w-8 h-8 text-zinc-500 mx-auto mb-3" />
                  <h3 className="font-pixel text-xs text-white uppercase mb-2">
                    No Approved Listings Yet
                  </h3>
                  <p className="text-zinc-400 font-headline text-xs leading-relaxed mb-4">
                    You need at least one approved server or realm listing to redeem this sponsorship voucher. Your voucher code is still available and will not be used if you cancel.
                  </p>
                  <Link
                    to="/submit"
                    className="inline-flex items-center gap-1.5 text-[#5ce1e6] hover:text-[#86edf1] font-headline font-bold text-xs uppercase tracking-wider transition-colors"
                  >
                    Submit a Listing
                    <ArrowUp className="w-3.5 h-3.5 rotate-45" />
                  </Link>
                </div>
              ) : (
                <div className="mb-6">
                  <p className="font-headline text-white/70 text-xs mb-3">
                    Select an approved server listing to sponsor for {durationDays} days:
                  </p>

                  <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                    {servers.map((server) => {
                      const isSelected = effectiveSelectedServerId === server.id
                      const isCurrentlySponsored =
                        server.is_sponsored &&
                        server.sponsored_until &&
                        new Date(server.sponsored_until) > new Date()

                      return (
                        <button
                          key={server.id}
                          type="button"
                          onClick={() => setSelectedServerId(server.id)}
                          disabled={isRedeeming}
                          className={`w-full flex items-center gap-3 p-3 border-2 text-left transition-all ${
                            isSelected
                              ? 'border-[#5ce1e6] bg-[#5ce1e6]/10 shadow-[2px_2px_0_rgba(0,0,0,0.4)]'
                              : 'border-[#101010] bg-zinc-950/40 hover:border-zinc-700 hover:bg-zinc-950/60'
                          }`}
                        >
                          <div className="w-10 h-10 bg-zinc-900 border border-[#101010] overflow-hidden shrink-0 flex items-center justify-center">
                            {server.icon_url ? (
                              <img
                                src={server.icon_url}
                                alt={server.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-pixel text-[9px] text-zinc-500">
                                {server.name.substring(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <p className="font-pixel text-[10px] text-white truncate">
                              {server.name}
                            </p>
                            <p className="text-[10px] font-headline mt-1 truncate">
                              {isCurrentlySponsored ? (
                                <span className="text-[#5ce1e6]">
                                  Sponsored until{' '}
                                  {new Date(server.sponsored_until!).toLocaleDateString()} (+{durationDays}d)
                                </span>
                              ) : (
                                <span className="text-zinc-400 capitalize">
                                  {server.category} • Ready to sponsor
                                </span>
                              )}
                            </p>
                          </div>

                          <div
                            className={`w-5 h-5 border-2 flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'border-[#5ce1e6] bg-[#5ce1e6] text-zinc-950'
                                : 'border-zinc-700 bg-zinc-900'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isRedeeming}
                  className="flex-1 py-2.5 px-4 bg-white/5 border-2 border-[#101010] text-white/60 hover:text-white hover:bg-white/10 font-headline font-bold uppercase tracking-widest text-[9px] shadow-[2px_2px_0_rgba(0,0,0,0.4)] transition-all disabled:opacity-50"
                >
                  Cancel
                </button>

                {servers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => effectiveSelectedServerId && onConfirm(effectiveSelectedServerId)}
                    disabled={!effectiveSelectedServerId || isRedeeming || isLoadingServers}
                    className={`relative overflow-hidden flex-[1.5] py-2.5 px-4 border-2 border-[#101010] bg-[#5ce1e6] text-zinc-950 hover:bg-[#7ae7eb] font-headline font-bold uppercase tracking-widest text-[9px] shadow-[2px_2px_0_rgba(0,0,0,0.4)] flex items-center justify-center gap-2 transition-all disabled:cursor-not-allowed ${!isRedeeming ? 'disabled:opacity-50' : ''}`}
                  >
                    {isRedeeming && (
                      <span
                        className="absolute inset-0 bg-[#2fb9c0] transition-all duration-300 ease-out"
                        style={{ width: `${Math.min(100, Math.max(0, redeemProgress))}%` }}
                      />
                    )}
                    <span className="relative z-10">
                      {isRedeeming ? `${Math.round(redeemProgress)}%` : 'Redeem & Sponsor'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}
