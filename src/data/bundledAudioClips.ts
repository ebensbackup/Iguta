import type { IgutaWord } from '../data/anagutaDatabase';
import type { IgutaSentence } from '../data/igutaSentences';

export interface MergedAudioEntry {
  targetId: string;
  targetType: 'word' | 'sentence';
  mimeType: string;
  audioDataUrl: string;
  durationMs: number;
}

/**
 * Built-in voice recordings bundled directly with app data.
 * Recorded elder clips exported from Admin can be merged here or imported at runtime.
 */
export const BUNDLED_AUDIO_CLIPS: Record<string, MergedAudioEntry> = {};

export function mergeAudioIntoWords(
  words: IgutaWord[],
  clips: Record<string, Pick<MergedAudioEntry, 'mimeType' | 'audioDataUrl' | 'durationMs'>>,
): IgutaWord[] {
  return words.map((word) => {
    const clip = clips[word.id] || BUNDLED_AUDIO_CLIPS[word.id];
    if (!clip?.audioDataUrl) return word;
    return {
      ...word,
      audioDataUrl: clip.audioDataUrl,
      audioMimeType: clip.mimeType,
      audioDurationMs: clip.durationMs,
    };
  });
}

export function mergeAudioIntoSentences(
  sentences: IgutaSentence[],
  clips: Record<string, Pick<MergedAudioEntry, 'mimeType' | 'audioDataUrl' | 'durationMs'>>,
): IgutaSentence[] {
  return sentences.map((sentence) => {
    const clip = clips[sentence.id] || BUNDLED_AUDIO_CLIPS[sentence.id];
    if (!clip?.audioDataUrl) return sentence;
    return {
      ...sentence,
      audioDataUrl: clip.audioDataUrl,
      audioMimeType: clip.mimeType,
      audioDurationMs: clip.durationMs,
    };
  });
}

export function buildMergedAppAudioBundle(params: {
  words: IgutaWord[];
  sentences: IgutaSentence[];
  clips: Record<string, MergedAudioEntry>;
}) {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'Iguta Path',
    words: mergeAudioIntoWords(params.words, params.clips),
    sentences: mergeAudioIntoSentences(params.sentences, params.clips),
    audioClips: {
      ...BUNDLED_AUDIO_CLIPS,
      ...params.clips,
    },
  };
}
