import { hashString } from '../core/rng';
import type { LocaleCode, PuzzleInstance, PuzzleModeId } from '../core/types';
import { generatePuzzle } from './index';
import { generateLittleDetective } from './engines/littleDetective';
import { generateShapeMystery } from './engines/shapeMystery';
import { generatePuzzleTrain } from './engines/puzzleTrain';
import { generateCubeFactory } from './engines/cubeFactory';
import { generateWordGarden } from './engines/wordGarden';

// A recipe is a compact, stable reference, never the text or the answer.
// Low two digits identify the source level (1–30). Zero variant = original.
export function fromRecipe(mode: PuzzleModeId, code: number, locale: LocaleCode): PuzzleInstance {
  // Word Garden recipe codes are direct indexes into its fixed verbal bank;
  // unlike procedural recipe codes, they can exceed two decimal digits.
  if (mode === 'word_garden') {
    const level = ((code - 1) % 30) + 1;
    return generateWordGarden(level, locale, undefined, code - 1);
  }
  const level = code % 100;
  const variant = Math.floor(code / 100);
  if (!variant) return generatePuzzle(mode, level, locale);
  const seed = hashString(`rotation-v1:${mode}:${code}`);
  switch (mode) {
    case 'little_detective': return generateLittleDetective(level, locale, seed, variant - 1);
    case 'shape_mystery': return generateShapeMystery(level, locale, seed, true);
    case 'puzzle_train': return generatePuzzleTrain(level, locale, seed, true);
    case 'cube_factory': return generateCubeFactory(level, locale, seed, true);
    default: return generatePuzzle(mode, level, locale, seed);
  }
}

// Compare what the player must solve, independent of seed, layout, option
// order, decorative colors, level number, and translated explanations.
export function questionIdentity(puzzle: PuzzleInstance): string {
  const p = puzzle.payload;
  let facts: unknown;
  switch (puzzle.mode) {
    case 'number_tower': facts = p.towers!.map((n,i) => p.missingIndices!.includes(i) ? '?' : n); break;
    case 'balance_master': facts = [p.leftItems!,p.rightItems!].map(items => items.map(w => w.hidden ? '?' : String(w.weight)).sort()).concat([p.knownEquations ?? []]); break;
    case 'puzzle_train': facts = p.trainCars!.map(c => c.isMissing ? '?' : c.value ?? [c.shape,c.color]); break;
    case 'logic_village': facts = p.clues!.map(c => {
      const pair = [c.a,c.b];
      if (c.type === 'adjacent' || c.type === 'not_adjacent') pair.sort();
      return [c.type,...pair,c.slotIndex].join('/');
    }).sort(); break;
    case 'happy_market': facts = [p.marketQuestion, p.paidAmount, p.marketSplitCount,
      p.marketItems!.map(i => [i.price,i.qty,i.discountPct].join('/')).sort()]; break;
    case 'cube_factory': facts = [p.factoryFormula, p.factoryTestInput]; break;
    case 'word_garden': facts = [p.wordPrompt,p.wordContext,puzzle.choices.map(c => c.label).sort()]; break;
    case 'little_detective': facts = [p.detectiveQuestion, p.detectiveEvidence!.map(e => e.statement).sort()]; break;
    case 'smart_delivery': facts = p.routeEdges!.map(e => [e.from,e.to,p.costMetric === 'minutes' ? e.minutes : e.distance]); break;
    case 'shape_mystery': facts = [p.shapeTask, p.shapeBlocks!.map(b => [b.x,b.y,b.z].join('/')).sort()]; break;
  }
  return puzzle.mode + ':' + JSON.stringify(facts);
}

export function questionFamily(puzzle: PuzzleInstance): string {
  const p = puzzle.payload;
  switch (puzzle.mode) {
    case 'number_tower': {
      const rule = p.patternRule!;
      if (rule.startsWith('n²')) return 'square';
      if (rule.includes('...')) return 'growing';
      if (rule.includes(',')) return 'alternate';
      if (rule.startsWith('prev')) return 'sum';
      if (p.missingIndices![0] < p.towers!.length-1) return 'gap';
      return rule[0];
    }
    case 'balance_master': return p.knownEquations?.length === 3 ? 'linked' : p.balanceMode!;
    case 'puzzle_train': return p.trainCars!.some(c => c.value !== undefined) ? (p.trainRule!.startsWith('-') ? 'decrease' : 'cargo') :
      puzzle.choices.some(c => c.id.includes(':')) ? 'combined' : p.trainRule!;
    case 'logic_village': return [...new Set(p.clues!.map(c => c.type))].sort().join('+');
    case 'happy_market': return p.marketQuestion!;
    case 'cube_factory': {
      const f = p.factoryFormula!;
      return f.mode !== 'linear' ? f.mode : f.mul === 1 ? 'add' : !f.add ? 'multiply' : f.add < 0 ? 'subtract' : 'affine';
    }
    case 'word_garden': return p.wordSubType!;
    case 'little_detective': return p.detectiveFamily!;
    case 'smart_delivery': return p.costMetric!;
    case 'shape_mystery': return p.shapeTask!;
  }
}
