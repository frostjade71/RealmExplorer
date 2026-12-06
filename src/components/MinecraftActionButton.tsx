import type { ReactNode } from 'react'

interface MinecraftActionButtonProps {
  label: string
  onClick: () => void
  leftIcon?: ReactNode
}

export function MinecraftActionButton({
  label,
  onClick,
  leftIcon,
}: MinecraftActionButtonProps) {
  return (
    <div className="flex justify-center">
      <button
        type="button"
        onClick={onClick}
        className="bg-[#206324] hover:bg-[#28792d] active:bg-[#1a521e] border-2 border-t-[#6be377]/50 border-l-[#6be377]/50 border-b-black/90 border-r-black/90 text-white px-3.5 sm:px-4 py-2 rounded-none font-pixel uppercase tracking-wider text-[9px] sm:text-[10px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none inline-flex items-center justify-center gap-1.5 group transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
      >
        {leftIcon}
        <span>{label}</span>
        <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform text-[12px] sm:text-[13px] text-white">
          arrow_forward
        </span>
      </button>
    </div>
  )
}
