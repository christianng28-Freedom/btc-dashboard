'use client'
import { Tile } from '@/components/look/tiles'
import type { FundamentalScoreComponents } from '@/lib/calc/fundamental-scores'
import type { OnChainScoreComponents } from '@/lib/calc/onchain-scores'
import type { OverallScoreComponents } from '@/lib/calc/overall-score'
import { scoreLabel } from '@/lib/calc/score-label'
import type { TechnicalScoreComponents } from '@/lib/calc/technical-scores'
import Link from 'next/link'
import { ScoreDial } from './ScoreScale'

interface Props {
  taScore: TechnicalScoreComponents | null
  fundamentalScore: FundamentalScoreComponents | null
  overallScore: OverallScoreComponents | null
  onChainScore: OnChainScoreComponents | null
}

/** What a score in each zone has meant, in a sentence that claims nothing about today's figures. */
const MEANING: Record<string, string> = {
  'Strong buy': 'Nearly everything points to a cheap, unloved market. Readings like this have often come before large rises.',
  Buy: 'The balance leans towards buying. Adding slowly fits this better than going all in.',
  Neutral: 'No clear edge either way. Holding a steady amount and waiting for a clearer reading is reasonable.',
  Sell: 'Risk is building. Readings like this have often come before sharp swings or a fall, so consider trimming.',
  'Strong sell': 'Nearly everything points to an overheated market. Readings like this have come near past tops.',
}

function Pillar({ name, href, weight, inputs, score }: { name: string; href: string; weight: string; inputs: string; score: number | null }) {
  return (
    <div className="flex flex-col items-center text-center">
      <h3 className="font-(family-name:--font-display) text-lg font-bold text-white">
        <Link href={href} className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white">{name}</Link>
      </h3>
      <ScoreDial score={score} name={`${name} score`} className="mt-3 max-w-[190px]" />
      <p className="mt-3 max-w-[26ch] text-[13px] leading-snug text-white/80">{weight}<br />{inputs}</p>
    </div>
  )
}

/** Buy or sell: the overall score, and the three it is made of. */
export function SignalSummaryPanel({ taScore, fundamentalScore, overallScore, onChainScore }: Props) {
  const onChain = !overallScore || overallScore.hasOnChain
  const zone = overallScore && scoreLabel(overallScore.totalScore).label
  return (
    <Tile tone="ember">
      <div className="grid items-center gap-x-10 gap-y-10 xl:grid-cols-[4fr_7fr]">
        <div className="flex flex-col items-center gap-x-8 gap-y-4 text-center md:flex-row md:text-left xl:flex-col xl:text-center">
          <ScoreDial score={overallScore?.totalScore ?? null} name="Overall score" className="max-w-[320px]" />
          <p className="max-w-[46ch] text-[15px] leading-relaxed text-white/90">{zone ? MEANING[zone] : 'Working out the score.'}</p>
        </div>
        <div className="grid gap-x-6 gap-y-8 border-white/15 max-xl:border-t max-xl:pt-8 sm:grid-cols-3 xl:border-l xl:pl-10">
          <Pillar name="On-chain" href="/bitcoin/on-chain" weight={onChain ? '40% of the score' : 'Left out: no figures'} inputs="What holders paid, and where the price sits in past cycles" score={onChainScore?.totalScore ?? null} />
          <Pillar name="Technical" href="/bitcoin/technical" weight={onChain ? '30% of the score' : '55% of the score'} inputs="8 inputs: momentum, averages and cycle tools" score={taScore?.totalScore ?? null} />
          <Pillar
            name="Fundamental"
            href="/bitcoin/fundamental"
            weight={onChain ? '30% of the score' : '45% of the score'}
            inputs={fundamentalScore && fundamentalScore.indicatorCount < 9 ? `${fundamentalScore.indicatorCount} of 9 inputs loaded: mood, futures and the economy` : '9 inputs: mood, futures and the economy'}
            score={fundamentalScore?.totalScore ?? null}
          />
        </div>
      </div>
      <p className="mt-8 text-xs text-white/70">0 is a strong buy and 100 a strong sell. The score follows fixed rules, worked out from daily prices.</p>
    </Tile>
  )
}
