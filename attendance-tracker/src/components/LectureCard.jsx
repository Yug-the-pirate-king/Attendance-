import { motion, useMotionValue, useTransform } from 'framer-motion'
import { CheckCircle2, XCircle, Clock } from 'lucide-react'

export default function LectureCard({ lecture, currentStatus, onStatusChange }) {
  const x = useMotionValue(0)
  const opacityLeft = useTransform(x, [-80, 0, 80], [0.3, 0.3, 1])
  const opacityRight = useTransform(x, [-80, 0, 80], [1, 0.3, 0.3])

  const handleDragEnd = (e, info) => {
    if (info.offset.x > 80) {
      if (navigator.vibrate) navigator.vibrate(20)
      onStatusChange(lecture.id, 'attended', lecture)
    } else if (info.offset.x < -80) {
      if (navigator.vibrate) navigator.vibrate(20)
      onStatusChange(lecture.id, 'not_attended', lecture)
    }
  }

  const roomAndTeacher = [lecture.room_number, lecture.teacher_name].filter(Boolean).join(' · ')

  return (
    <div className="relative mb-3">
      {/* Swipe background */}
      <div className="absolute inset-0 rounded-[var(--radius-md)] bg-[var(--surface-border)] flex items-center justify-between px-5 pointer-events-none">
        <motion.span style={{ opacity: opacityLeft }} className="text-[var(--sage)]">
          <CheckCircle2 className="w-5 h-5 opacity-80" />
        </motion.span>
        <motion.span style={{ opacity: opacityRight }} className="text-[var(--brick)]">
          <XCircle className="w-5 h-5 opacity-80" />
        </motion.span>
      </div>

      {/* Card */}
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.2}
        onDragEnd={handleDragEnd}
        style={{ x }}
        className="relative z-10 bg-[var(--surface)] border border-[var(--surface-border)] rounded-[var(--radius-md)] p-3.5 touch-pan-y cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center flex-wrap gap-1.5 mb-2">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--ink-soft)] bg-[var(--paper)] border border-[var(--surface-border)] px-2 py-1 rounded-md">
            <Clock className="w-3 h-3" />
            {lecture.start_time.slice(0, 5)}–{lecture.end_time.slice(0, 5)}
          </span>
          <span className="font-mono text-[10px] font-semibold bg-[var(--surface-border)] text-[var(--ink-soft)] px-1.5 py-1 rounded-md">
            {lecture.lecture_count} {lecture.lecture_count === 1 ? 'lec' : 'lecs'}
          </span>
          {lecture.batch !== 'ALL' && (
            <span className="text-[10px] font-bold bg-[var(--purple-soft)] text-[var(--purple)] px-2 py-1 rounded-full ml-auto">
              {lecture.batch} Lab
            </span>
          )}
        </div>

        <h3 className="font-heading font-semibold text-base text-[var(--ink)] leading-tight">
          {lecture.subject_name}
        </h3>
        {roomAndTeacher && (
          <p className="text-xs text-[var(--ink-soft)] mt-0.5 mb-3">{roomAndTeacher}</p>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-label="Mark attended"
            onClick={() => onStatusChange(lecture.id, 'attended', lecture)}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl text-[11px] font-bold min-h-[44px] border transition-colors ${
              currentStatus === 'attended'
                ? 'bg-[var(--sage)] border-[var(--sage)] text-white'
                : 'bg-[var(--paper)] border-[var(--surface-border)] text-[var(--ink-soft)]'
            }`}
          >
            ✓ Attended
          </button>
          <button
            type="button"
            aria-label="Mark not attended"
            onClick={() => onStatusChange(lecture.id, 'not_attended', lecture)}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl text-[11px] font-bold min-h-[44px] border transition-colors ${
              currentStatus === 'not_attended'
                ? 'bg-[var(--brick)] border-[var(--brick)] text-white'
                : 'bg-[var(--paper)] border-[var(--surface-border)] text-[var(--ink-soft)]'
            }`}
          >
            ✕ Not Attended
          </button>
          <button
            type="button"
            aria-label="Mark cancelled"
            onClick={() => onStatusChange(lecture.id, 'cancelled', lecture)}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl text-[11px] font-bold min-h-[44px] border transition-colors ${
              currentStatus === 'cancelled'
                ? 'bg-[var(--slate)] border-[var(--slate)] text-white'
                : 'bg-[var(--paper)] border-[var(--surface-border)] text-[var(--ink-soft)]'
            }`}
          >
            – Cancelled
          </button>
        </div>
      </motion.div>
    </div>
  )
}
