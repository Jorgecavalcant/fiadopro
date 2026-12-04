import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { motion, useDragControls } from 'motion/react';
import { usePrefersReducedMotion } from '../../utils/usePrefersReducedMotion';
import { useDesktopLayout } from '../../utils/useDesktopLayout';
import FullScreenModal from '../FullScreenModal';

export function BottomSheet({
  title,
  subtitle,
  onBack,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const desktop = useDesktopLayout();
  const drag = useDragControls();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const previousTitle = useRef(title);
  useEffect(() => {
    if (previousTitle.current !== title) titleRef.current?.focus();
    previousTitle.current = title;
  }, [title]);

  return (
    <FullScreenModal variant="sheet" label={title} initialFocusRef={titleRef} onClose={onClose}>
      <motion.section
        className="fp-entry-sheet"
        initial={reducedMotion ? false : { y: desktop ? 12 : '100%' }}
        animate={{ y: 0 }}
        transition={{ duration: desktop || reducedMotion ? 0.18 : 0.27, ease: [0.22, 0.75, 0.23, 1] }}
        drag={reducedMotion || desktop ? false : 'y'}
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 96 || info.velocity.y > 600) onClose();
        }}
      >
        <div
          className="fp-sheet-grip"
          aria-hidden="true"
          onPointerDown={(event) => {
            if (!reducedMotion) drag.start(event);
          }}
        >
          <div className="fp-sheet-handle" />
        </div>
        <div className="fp-sheet-heading">
          <h2 ref={titleRef} tabIndex={-1}>
            {title}
          </h2>
          <div className="fp-sheet-heading-actions">
            {onBack && (
              <button type="button" aria-label="Voltar" onClick={onBack}>
                <ChevronLeft size={20} strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
            <button type="button" aria-label="Fechar" onClick={onClose}>
              <X size={19} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
        {subtitle && <p>{subtitle}</p>}
        {children}
      </motion.section>
    </FullScreenModal>
  );
}
