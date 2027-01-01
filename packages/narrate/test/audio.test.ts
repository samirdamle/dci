import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearPcmBuffer,
  createDurationGuard,
  DEFAULT_MAX_DURATION_MS,
  downsampleTo16k,
  DURATION_WARNING_LEAD_MS,
} from '../src/index';

describe('audio utilities', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('downsamples PCM to 16 kHz mono and passes 16 kHz through', () => {
    const src16 = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    expect(downsampleTo16k(src16, 16_000)).toBe(src16);

    const src48 = new Float32Array(48);
    for (let i = 0; i < 48; i++) src48[i] = i / 47;
    const out = downsampleTo16k(src48, 48_000);
    expect(out.length).toBe(16);
    expect(out[0]).toBeCloseTo(0, 4);
    expect(out[out.length - 1]).toBeCloseTo(1, 1);
  });

  it('zeroes out PCM buffer in place for privacy', () => {
    const buf = new Float32Array([0.5, -0.4, 0.3, -0.2]);
    clearPcmBuffer(buf);
    expect(Array.from(buf)).toEqual([0, 0, 0, 0]);
  });

  it('fires warning before limit and auto-stops at maxDurationMs', () => {
    const onWarning = vi.fn();
    const onLimit = vi.fn();
    expect(DEFAULT_MAX_DURATION_MS).toBe(120_000);
    expect(DURATION_WARNING_LEAD_MS).toBe(15_000);

    const guard = createDurationGuard({
      maxDurationMs: 10_000,
      warningLeadMs: 2_000,
      onWarning,
      onLimit,
    });
    guard.start();
    vi.advanceTimersByTime(7_999);
    expect(onWarning).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onWarning).toHaveBeenCalledWith(2_000);
    expect(onLimit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2_000);
    expect(onLimit).toHaveBeenCalledOnce();

    // Stop clears timers safely.
    guard.stop();
  });

  it('does not fire warning when warningLeadMs >= maxDurationMs', () => {
    const onWarning = vi.fn();
    const onLimit = vi.fn();
    const guard = createDurationGuard({
      maxDurationMs: 5_000,
      warningLeadMs: 5_000,
      onWarning,
      onLimit,
    });
    guard.start();
    vi.advanceTimersByTime(5_000);
    expect(onWarning).not.toHaveBeenCalled();
    expect(onLimit).toHaveBeenCalledOnce();
  });
});
