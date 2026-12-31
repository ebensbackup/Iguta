import { useState } from 'react';
import { Trophy, Flame, Zap, Cloud, UserCheck, LogIn, Users } from 'lucide-react';
import type { LearnerState, RankedLearner } from '../utils/learningEngine';
import { playSoundEffect } from '../utils/soundEffects';

interface LeaderboardViewProps {
  rankedTotal: RankedLearner[];
  rankedWeekly: RankedLearner[];
  rankedStreak: RankedLearner[];
  learner: LearnerState;
  isSignedIn: boolean;
  onSignIn: () => void;
  onUpdateDisplayName: (name: string) => void;
}

const AVATAR_BG: Record<RankedLearner['avatarColor'], string> = {
  green: 'bg-[#15803D] text-white',
  red: 'bg-[#C81E2B] text-white',
  forest: 'bg-[#14532D] text-white',
  crimson: 'bg-[#9F1220] text-white',
  emerald: 'bg-[#166534] text-white',
};

export function LeaderboardView({
  rankedTotal,
  rankedWeekly,
  rankedStreak,
  learner,
  isSignedIn,
  onSignIn,
  onUpdateDisplayName,
}: LeaderboardViewProps) {
  const [sortBy, setSortBy] = useState<'xp' | 'weeklyXp' | 'streak'>('xp');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(learner.displayName);

  const list = sortBy === 'xp' ? rankedTotal : sortBy === 'weeklyXp' ? rankedWeekly : rankedStreak;
  const hasRealPeers = list.length >= 2;
  const top3 = hasRealPeers ? list.slice(0, 3) : [];
  const myEntry = list.find((item) => item.isCurrentUser);

  const metricLabel = sortBy === 'xp' ? 'Total XP' : sortBy === 'weeklyXp' ? 'Weekly XP' : 'Streak';
  const formatMetric = (entry: RankedLearner) =>
    sortBy === 'streak' ? `${entry.streak} days` : `${entry[sortBy]} XP`;

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim();
    if (!cleaned) return;
    playSoundEffect('correct');
    onUpdateDisplayName(cleaned);
    setEditingName(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#142119]">
            Community Leaderboard
          </h1>
          <p className="text-sm text-[#4F6356] mt-1">
            Live rankings powered by verified learners practicing Iguta in the cloud.
          </p>
        </div>

        {/* Sort Segmented Control */}
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#D9E2DB] rounded-xl self-start">
          {(
            [
              ['xp', 'Total XP'],
              ['weeklyXp', 'This Week'],
              ['streak', 'Streaks'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                playSoundEffect('tap');
                setSortBy(key);
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                sortBy === key
                  ? 'bg-[#15803D] text-white'
                  : 'text-[#4F6356] hover:text-[#142119]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Podium Top 3 (shown only when real learners exist) */}
      {hasRealPeers ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          {top3.map((entry) => {
            const isFirst = entry.rank === 1;
            return (
              <div
                key={entry.uid}
                className={`rounded-3xl p-6 text-center border transition-colors ${
                  isFirst
                    ? 'bg-[#15803D] border-[#14532D] border-b-[6px] border-b-[#C81E2B] text-white sm:order-2 sm:py-8'
                    : entry.rank === 2
                      ? 'bg-white border-[#D9E2DB] border-b-4 border-b-[#15803D] sm:order-1'
                      : 'bg-white border-[#D9E2DB] border-b-4 border-b-[#C81E2B] sm:order-3'
                }`}
              >
                <div
                  className={`text-xs font-mono font-bold mb-3 ${
                    isFirst ? 'text-white/85' : 'text-[#C81E2B]'
                  }`}
                >
                  Rank #{entry.rank}
                </div>
                <div
                  className={`w-14 h-14 rounded-2xl mx-auto mb-3 flex items-center justify-center font-display text-xl font-bold ${
                    isFirst ? 'bg-white text-[#15803D]' : AVATAR_BG[entry.avatarColor]
                  }`}
                >
                  {entry.displayName.slice(0, 1).toUpperCase()}
                </div>
                <div className={`font-display text-lg font-bold ${isFirst ? 'text-white' : 'text-[#142119]'}`}>
                  {entry.displayName}
                  {entry.isCurrentUser ? ' (You)' : ''}
                </div>
                <div className={`text-xs mt-0.5 ${isFirst ? 'text-white/80' : 'text-[#4F6356]'}`}>
                  {entry.clanNote || 'Cloud Learner'}
                </div>
                <div
                  className={`font-mono text-2xl font-bold mt-4 tabular-nums ${
                    isFirst ? 'text-white' : 'text-[#142119]'
                  }`}
                >
                  {formatMetric(entry)}
                </div>
                <div
                  className={`inline-flex items-center gap-1 text-xs mt-1 tabular-nums ${
                    isFirst ? 'text-white/85' : 'text-[#4F6356]'
                  }`}
                >
                  <Flame className={`w-3.5 h-3.5 ${isFirst ? 'text-white' : 'text-[#C81E2B]'}`} />
                  {entry.streak} day streak
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#D9E2DB] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#EBF5EE] text-[#15803D] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#142119]">
                Live Real-Learner Rankings Only
              </h2>
              <p className="text-sm text-[#4F6356] mt-0.5 leading-relaxed">
                {isSignedIn
                  ? 'No other verified cloud learners are listed yet. Complete daily lessons and invite Anaguta speakers to join!'
                  : 'Sign in with a verified account to view live cloud rankings and publish your XP & daily streak.'}
              </p>
            </div>
          </div>
          {!isSignedIn && (
            <button
              type="button"
              onClick={() => {
                playSoundEffect('tap');
                onSignIn();
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#15803D] border-b-4 border-[#14532D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              Create Account / Sign In
            </button>
          )}
        </div>
      )}

      {/* Your Status / Cloud Sync Card */}
      <div className="bg-white border border-[#D9E2DB] rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#15803D] text-white flex items-center justify-center font-display text-lg font-bold shrink-0">
            {learner.displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {editingName ? (
                <form onSubmit={handleSaveName} className="flex items-center gap-2">
                  <label htmlFor="display-name-input" className="sr-only">
                    Display name
                  </label>
                  <input
                    id="display-name-input"
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    maxLength={48}
                    className="px-3 py-1 rounded-lg border border-[#D9E2DB] text-sm text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    className="text-xs text-[#4F6356] hover:text-[#142119] cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <span className="font-display text-lg font-bold text-[#142119]">
                    {learner.displayName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(learner.displayName);
                      setEditingName(true);
                    }}
                    className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
                  >
                    Edit name
                  </button>
                </>
              )}
            </div>
            <p className="text-xs text-[#4F6356] mt-0.5 tabular-nums">
              Current Rank #{myEntry?.rank ?? '-'} · {learner.xp} XP · {learner.streak}-day streak
            </p>
          </div>
        </div>

        {isSignedIn ? (
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D] shrink-0">
            <UserCheck className="w-4 h-4" />
            <span>Synced to Cloud Leaderboard</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C81E2B] border-b-4 border-[#9F1220] text-white text-xs font-semibold hover:bg-[#B01824] cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            Sign In to Sync Rank
          </button>
        )}
      </div>

      {/* Full Rankings Table */}
      <div className="bg-white border border-[#D9E2DB] rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F6F8F6] border-b border-[#E5ECE6] text-xs font-semibold text-[#4F6356]">
                <th className="py-3.5 px-6 w-20">Rank</th>
                <th className="py-3.5 px-4">Learner</th>
                <th className="py-3.5 px-4 text-right">Streak</th>
                <th className="py-3.5 px-4 text-right">Weekly</th>
                <th className="py-3.5 px-6 text-right">{metricLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5ECE6] text-sm">
              {list.map((entry) => (
                <tr
                  key={entry.uid}
                  className={entry.isCurrentUser ? 'bg-[#EBF5EE]/70 font-medium' : 'hover:bg-[#FAFBF9]'}
                >
                  <td className="py-3.5 px-6 font-mono font-bold tabular-nums text-[#4F6356]">
                    {entry.rank === 1 ? (
                      <span className="inline-flex items-center gap-1 text-[#C81E2B]">
                        <Trophy className="w-4 h-4" />1
                      </span>
                    ) : (
                      `#${entry.rank}`
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${AVATAR_BG[entry.avatarColor]}`}
                      >
                        {entry.displayName.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#142119] truncate">
                          {entry.displayName}
                          {entry.isCurrentUser ? ' (You)' : ''}
                        </div>
                        <div className="text-xs text-[#4F6356] flex items-center gap-1">
                          {entry.clanNote === 'Cloud Learner' && (
                            <Cloud className="w-3 h-3 text-[#15803D]" />
                          )}
                          <span>{entry.clanNote || 'Community Learner'}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#C81E2B]">
                    {entry.streak}d
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4F6356]">
                    {entry.weeklyXp} XP
                  </td>
                  <td className="py-3.5 px-6 text-right font-mono font-bold tabular-nums text-[#142119]">
                    <span className="inline-flex items-center gap-1 justify-end">
                      {sortBy === 'streak' ? (
                        <Flame className="w-3.5 h-3.5 text-[#C81E2B]" />
                      ) : (
                        <Zap className="w-3.5 h-3.5 text-[#15803D]" />
                      )}
                      {formatMetric(entry)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
