import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, randInt, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance, RouteEdge, RouteNode } from '../../core/types';

export function generateSmartDelivery(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`smart_delivery:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';
  const metric: 'distance' | 'minutes' = levelNumber % 2 === 0 ? 'minutes' : 'distance';

  const nodes: RouteNode[] = [
    { id: 'D', label: isId ? 'Depot' : 'Depot', x: -2.6, z: 0.4, kind: 'start' },
    { id: 'A', label: isId ? 'Taman' : 'Park', x: -0.7, z: -1.4, kind: 'stop' },
    { id: 'B', label: isId ? 'Jembatan' : 'Bridge', x: -0.6, z: 1.4, kind: 'stop' },
    { id: 'C', label: isId ? 'Pasar' : 'Market', x: 1.1, z: -0.4, kind: 'stop' },
    { id: 'E', label: isId ? 'Menara' : 'Tower', x: 2.6, z: 0.5, kind: 'stop' },
  ];

  const base = difficulty === 'Beginner' ? 2 : 3;
  const edgeD_A = randInt(rng, base, base + 3);
  const edgeD_B = randInt(rng, base, base + 4);
  const edgeA_C = randInt(rng, base, base + 3);
  const edgeB_C = randInt(rng, base, base + 3);
  const edgeA_E = randInt(rng, base + 5, base + 9);
  const edgeC_E = randInt(rng, base, base + 3);
  const edgeB_E = randInt(rng, base + 4, base + 8);

  const routes = [
    { id: 'D-A-C-E', label: 'Depot → Park → Market → Tower', labelId: 'Depot → Taman → Pasar → Menara', cost: edgeD_A + edgeA_C + edgeC_E },
    { id: 'D-B-C-E', label: 'Depot → Bridge → Market → Tower', labelId: 'Depot → Jembatan → Pasar → Menara', cost: edgeD_B + edgeB_C + edgeC_E },
    { id: 'D-A-E', label: 'Depot → Park → Tower', labelId: 'Depot → Taman → Menara', cost: edgeD_A + edgeA_E },
    { id: 'D-B-E', label: 'Depot → Bridge → Tower', labelId: 'Depot → Jembatan → Menara', cost: edgeD_B + edgeB_E },
  ];

  // Guarantee a single unique shortest route so there is never a tie ambiguity
  routes.sort((a, b) => a.cost - b.cost);
  if (routes[0].cost === routes[1].cost) {
    routes[0].cost = Math.max(2, routes[0].cost - 1);
  }
  const best = routes[0];
  const unit = metric === 'distance' ? 'km' : (isId ? 'mnt' : 'min');

  const edges: RouteEdge[] = [
    { from: 'D', to: 'A', distance: edgeD_A, minutes: edgeD_A },
    { from: 'D', to: 'B', distance: edgeD_B, minutes: edgeD_B },
    { from: 'A', to: 'C', distance: edgeA_C, minutes: edgeA_C },
    { from: 'B', to: 'C', distance: edgeB_C, minutes: edgeB_C },
    { from: 'A', to: 'E', distance: edgeA_E, minutes: edgeA_E },
    { from: 'C', to: 'E', distance: edgeC_E, minutes: edgeC_E },
    { from: 'B', to: 'E', distance: edgeB_E, minutes: edgeB_E },
  ];

  const choices = shuffleWithRng(rng, routes).map((r) => ({
    id: r.id,
    label: isId ? r.labelId : r.label,
    sublabel: `${r.cost} ${unit}`,
    value: r.cost,
    color: '#3BA9F2',
    shape: 'cube' as const,
  }));

  return {
    id: `smart_delivery:${levelNumber}:${seed}`,
    mode: 'smart_delivery',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Kirim Cerdas #${levelNumber}` : `Smart Delivery #${levelNumber}`,
    prompt:
      metric === 'distance'
        ? isId
          ? `Pilih rute terpendek (km) dari Depot menuju Menara.`
          : `Choose the shortest route (km) from Depot to Tower.`
        : isId
          ? `Pilih rute tercepat (menit) dari Depot menuju Menara.`
          : `Choose the fastest route (min) from Depot to Tower.`,
    interaction: 'route_select',
    choices,
    correctAnswer: best.id,
    hints: isId
      ? [
          `Jumlahkan angka tiap ruas jalan pada setiap pilihan rute.`,
          `Periksa apakah jalur lewat Pasar lebih efisien daripada jalur langsung.`,
          `Bandingkan dua rute terpendek: ${routes[0].cost} vs ${routes[1].cost} ${unit}.`,
          `Rute terbaik adalah ${best.labelId} (${best.cost} ${unit}).`,
        ]
      : [
          `Add the road segments together along each candidate route.`,
          `Check whether going through Market beats the direct upper/lower road.`,
          `Compare the top two routes: ${routes[0].cost} vs ${routes[1].cost} ${unit}.`,
          `Best route is ${best.label} (${best.cost} ${unit}).`,
        ],
    explanation: isId
      ? `Rute ${best.labelId} hanya membutuhkan ${best.cost} ${unit} — paling hemat dibanding semua alternatif.`
      : `${best.label} totals only ${best.cost} ${unit}, making it the optimal path.`,
    visualSteps: routes.map((r) => `${isId ? r.labelId : r.label}: ${r.cost} ${unit}`),
    scoringRule: {
      basePoints: 115 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 55,
    },
    payload: {
      kind: 'smart_delivery',
      routeNodes: nodes,
      routeEdges: edges,
      routeStart: 'D',
      routeStops: ['E'],
      optimalCost: best.cost,
      costMetric: metric,
    },
  };
}
