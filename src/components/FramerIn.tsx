import React, { type ReactNode, useMemo } from 'react'
import { motion, useReducedMotion, type Variants } from 'framer-motion'
import { useIsMobile } from '../hooks/useMediaQuery'

interface FramerInProps {
  children: ReactNode
  delay?: number
  className?: string
  viewOnce?: boolean
}

export function FramerIn({ children, delay = 0, className = '', viewOnce = true }: FramerInProps) {
  const isMobile = useIsMobile()
  const prefersReducedMotion = useReducedMotion()

  const variants: Variants = useMemo(() => ({
    hidden: prefersReducedMotion
      ? { opacity: 1, y: 0 }
      : { opacity: 0, y: isMobile ? 12 : 24 },
    visible: {
      opacity: 1,
      y: 0,
      transition: prefersReducedMotion
        ? { duration: 0 }
        : {
            type: isMobile ? 'tween' : 'spring',
            duration: isMobile ? 0.35 : 0.55,
            ease: 'easeOut',
            damping: 22,
            stiffness: 110,
          },
    },
  }), [isMobile, prefersReducedMotion])

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: viewOnce, margin: isMobile ? "-16px" : "-80px" }}
      variants={variants}
      transition={{ delay: prefersReducedMotion ? 0 : delay }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

interface FramerInListProps {
  children: ReactNode
  staggerDelay?: number
  className?: string
}

export function FramerInList({ children, staggerDelay = 0.08, className = '' }: FramerInListProps) {
  const isMobile = useIsMobile()
  const prefersReducedMotion = useReducedMotion()

  const containerVariants: Variants = useMemo(() => ({
    hidden: prefersReducedMotion ? { opacity: 1 } : { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: prefersReducedMotion ? 0 : isMobile ? staggerDelay * 0.4 : staggerDelay,
      },
    },
  }), [isMobile, prefersReducedMotion, staggerDelay])

  const itemVariants: Variants = useMemo(() => ({
    hidden: prefersReducedMotion
      ? { opacity: 1, y: 0 }
      : { opacity: 0, y: isMobile ? 10 : 18 },
    visible: {
      opacity: 1,
      y: 0,
      transition: prefersReducedMotion
        ? { duration: 0 }
        : {
            type: isMobile ? 'tween' : 'spring',
            duration: isMobile ? 0.28 : 0.45,
            ease: 'easeOut',
            damping: 22,
            stiffness: 120,
          },
    },
  }), [isMobile, prefersReducedMotion])

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: isMobile ? "-16px" : "-40px" }}
      variants={containerVariants}
      className={className}
    >
      {React.Children.map(children, (child, index) => (
        <motion.div key={index} variants={itemVariants}>
          {child}
        </motion.div>
      ))}
    </motion.div>
  )
}
