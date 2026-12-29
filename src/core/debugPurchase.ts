import { Capacitor, registerPlugin } from '@capacitor/core';

export interface DebugPurchaseState { available: boolean; purchased: boolean }
const unavailable: DebugPurchaseState = { available: false, purchased: false };
const native = registerPlugin<{
  status(): Promise<DebugPurchaseState>;
  purchase(): Promise<DebugPurchaseState>;
  reset(): Promise<DebugPurchaseState>;
}>('DebugPurchase');

export async function debugPurchaseStatus(): Promise<DebugPurchaseState> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return unavailable;
  try { return await native.status(); } catch { return unavailable; }
}
export async function simulatePurchase(): Promise<DebugPurchaseState> {
  if (!(await debugPurchaseStatus()).available) throw new Error('Simulation unavailable');
  const result = await native.purchase();
  if (!result.available || !result.purchased) throw new Error('Simulation failed');
  return result;
}
export async function resetSimulatedPurchase(): Promise<DebugPurchaseState> {
  if (!(await debugPurchaseStatus()).available) throw new Error('Simulation unavailable');
  return native.reset();
}
