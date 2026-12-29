import React, { useMemo } from 'react';
import { Check } from 'lucide-react';
import { t } from '../core/i18n';
import { buildPuzzleWalkthrough, type PuzzleWalkthrough } from '../core/puzzleSolution';
import type { LocaleCode, PuzzleInstance } from '../core/types';

export const SolutionWalkthrough: React.FC<{ solution: PuzzleWalkthrough; locale: LocaleCode; paid?: boolean }> = ({ solution, locale, paid }) => (
  <div className="game-solution-walkthrough">
    <p className="game-solution-intro">{t(locale, 'hint.solution_intro')}</p>
    <ol className="game-solution-steps">
      {solution.steps.map((step, index) => (
        <li className="popup-well game-solution-step" key={index}>
          <div className="game-solution-step-heading">
            <span className="game-solution-step-number game-ribbon-gold">{index + 1}</span>
            <h4>{step.title}</h4>
          </div>
          <p>{step.text}</p>
          {step.lines?.length ? (
            <ul className="game-solution-calculations">
              {step.lines.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
          ) : null}
        </li>
      ))}
    </ol>
    <div className="game-hint-answer-result game-solution-conclusion">
      <div className="game-solution-conclusion-title"><Check size={18} strokeWidth={3} />{t(locale, solution.multipleValid ? 'hint.solution_one_valid' : 'hint.solution_conclusion')}</div>
      <strong>{solution.answer}</strong>
      {paid && <p>{t(locale, 'hint.answer_choose')}</p>}
    </div>
  </div>
);

/** A correct submission already grants access to the worked solution. */
export const SolvedPuzzleWalkthrough = React.memo(function SolvedPuzzleWalkthrough({ puzzle, locale, submitted }: {
  puzzle: PuzzleInstance; locale: LocaleCode; submitted?: string;
}) {
  const solution = useMemo(() => buildPuzzleWalkthrough(puzzle, locale, submitted), [puzzle, locale, submitted]);
  return <SolutionWalkthrough solution={solution} locale={locale} />;
});
