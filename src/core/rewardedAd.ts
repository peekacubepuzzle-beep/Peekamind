/** A single rewarded-ad transaction, shared by all reward placements.
 * Grant only a positive reward returned by the native SDK. Loading, merely
 * showing, dismissing or failing an ad never counts as earning a reward.
 */
interface RewardedAdDependencies {
  isAvailable: () => boolean;
  initialize: () => Promise<boolean>;
  prepare: () => Promise<{ adUnitId: string }>;
  show: (adUnitId: string) => Promise<{ amount: number }>;
  onError?: (error: unknown) => void;
}

export function createRewardedAdRunner(deps: RewardedAdDependencies): () => Promise<boolean> {
  let inFlight = false;
  return async () => {
    if (!deps.isAvailable() || inFlight) return false;
    inFlight = true;
    try {
      if (!(await deps.initialize())) return false;
      const { adUnitId } = await deps.prepare();
      const reward = await deps.show(adUnitId);
      return Number.isFinite(reward?.amount) && reward.amount > 0;
    } catch (error) {
      deps.onError?.(error);
      return false;
    } finally {
      inFlight = false;
    }
  };
}
