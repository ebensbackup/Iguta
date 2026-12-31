import { useState } from 'react';
import { Volume2, Turtle, Mic } from 'lucide-react';
import type { IgutaWord } from '../data/anagutaDatabase';
import { hasRecordedVoiceClip, playWordPronunciation } from '../utils/audioPlayer';

interface AudioButtonProps {
  word: Pick<IgutaWord, 'id' | 'iguta' | 'phonetic' | 'audioDataUrl'>;
  size?: 'sm' | 'md' | 'lg';
  slow?: boolean;
  label?: string;
  onFallbackNote?: (msg: string | null) => void;
}

export function AudioButton({
  word,
  size = 'md',
  slow = false,
  label,
  onFallbackNote,
}: AudioButtonProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const isElderVoice = !slow && hasRecordedVoiceClip(word.id, word.audioDataUrl);

  const handlePlay = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (status === 'loading') return;
    setStatus('loading');
    onFallbackNote?.(null);
    const result = await playWordPronunciation(word, { slow });
    if ((result.source === 'synth' || result.source === 'error') && result.message) {
      onFallbackNote?.(result.message);
    }
    setStatus('playing');
    window.setTimeout(() => setStatus('idle'), 550);
  };

  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-1.5 text-xs rounded-lg gap-1.5'
      : size === 'lg'
        ? 'px-5 py-3 text-sm rounded-xl gap-2 border-b-4'
        : 'px-3.5 py-2 text-xs rounded-xl gap-1.5 border-b-2';

  const toneClass = slow
    ? 'bg-white border border-[#D9E2DB] border-b-[#C4D0C7] text-[#142119] hover:bg-[#F6F8F6]'
    : 'bg-[#15803D] border border-[#166534] border-b-[#14532D] text-white hover:bg-[#166534]';

  const aria = slow
    ? `Play slow pronunciation of ${word.iguta}`
    : isElderVoice
      ? `Play elder voice recording of ${word.iguta}`
      : `Play pronunciation of ${word.iguta}`;

  const isActive = status === 'loading' || status === 'playing';

  return (
    <button
      type="button"
      onClick={handlePlay}
      aria-label={aria}
      title={isElderVoice ? 'Merged native voice recording available' : undefined}
      className={`inline-flex items-center justify-center font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 ${sizeClass} ${toneClass}`}
    >
      {isActive ? (
        <span className="inline-flex items-end gap-0.5 h-3.5 w-3.5 justify-center" aria-hidden="true">
          <span className="w-0.5 h-2 rounded-full bg-current animate-pulse" />
          <span className="w-0.5 h-3.5 rounded-full bg-current animate-pulse" />
          <span className="w-0.5 h-2.5 rounded-full bg-current animate-pulse" />
        </span>
      ) : slow ? (
        <Turtle className={size === 'lg' ? 'w-4 h-4 text-[#C81E2B]' : 'w-3.5 h-3.5 text-[#C81E2B]'} />
      ) : isElderVoice ? (
        <Mic className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
      ) : (
        <Volume2 className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
      )}
      {label ? <span>{label}</span> : null}
    </button>
  );
}
