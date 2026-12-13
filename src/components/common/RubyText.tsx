import React from 'react';
import { RubySegment } from '@data/types';

export type JapaneseDisplayMode = 'furigana' | 'kanji' | 'hiragana';

interface RubyTextProps {
  ruby?: RubySegment[];
  kanji?: string;
  hiragana?: string;
  mode?: JapaneseDisplayMode;
  className?: string;
  rtClassName?: string;
}

export const RubyText: React.FC<RubyTextProps> = ({
  ruby,
  kanji,
  hiragana,
  mode = 'furigana',
  className = 'text-base font-bold text-slate-800 dark:text-slate-100',
  rtClassName = 'select-none'
}) => {
  if (mode === 'hiragana') {
    const hiraText =
      hiragana?.trim() ||
      (ruby && ruby.length > 0 ? ruby.map(seg => seg.ruby || seg.base).join('') : '') ||
      kanji ||
      '';
    return <span className={className}>{hiraText}</span>;
  }

  if (mode === 'kanji') {
    const plainText =
      kanji?.trim() ||
      (ruby && ruby.length > 0 ? ruby.map(seg => seg.base).join('') : '') ||
      hiragana ||
      '';
    return <span className={className}>{plainText}</span>;
  }

  if (ruby && ruby.length > 0) {
    return (
      <span className={`inline-flex items-baseline flex-wrap ${className}`}>
        {ruby.map((seg, idx) => (
          seg.ruby ? (
            <ruby key={idx} className="leading-none mx-[1px]" style={{ rubyPosition: 'over' }}>
              {seg.base}
              <rt className={rtClassName}>{seg.ruby}</rt>
            </ruby>
          ) : (
            <span key={idx}>{seg.base}</span>
          )
        ))}
      </span>
    );
  }
  return <span className={className}>{kanji || hiragana || ''}</span>;
};
