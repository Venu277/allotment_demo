import React from 'react';
import { motion } from 'framer-motion';

interface BlurTextProps {
  text: string;
  animateBy?: 'words' | 'letters';
  delay?: number;
  className?: string;
}

/** React Bits BlurText: smooth optical focus-in reveal. */
export const BlurText: React.FC<BlurTextProps> = ({
  text,
  animateBy = 'words',
  delay = 0.06,
  className = '',
}) => {
  const tokens = animateBy === 'words' ? text.split(' ') : text.split('');

  return (
    <span className={`inline-flex flex-wrap ${animateBy === 'words' ? 'gap-x-[0.26em]' : ''} ${className}`}>
      {tokens.map((token, idx) => (
        <motion.span
          key={`${token}-${idx}`}
          initial={{ filter: 'blur(12px)', opacity: 0, y: 18 }}
          whileInView={{ filter: 'blur(0px)', opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{
            duration: 0.65,
            delay: idx * delay,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="inline-block will-change-transform"
        >
          {token === ' ' ? '\u00A0' : token}
        </motion.span>
      ))}
    </span>
  );
};
