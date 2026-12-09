// @vitest-environment-options {"url":"https://admin.example.invalid/admin"}
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import * as realtime from '../../api/adminRealtime';
import { realtimeRefreshFloorMs, realtimePollingMs, useAdminRealtime } from './useAdminRealtime';

afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();});

it('keeps the existing OFF poll and a page-based bound in SSE mode and fallback',()=>{
  expect(realtimeRefreshFloorMs(300)).toBe(9000);
  expect(realtimeRefreshFloorMs(50)).toBe(1500);
  expect(realtimePollingMs(300,false)).toBe(6000);
  expect(realtimePollingMs(300,true)).toBe(9000);
  expect(realtimePollingMs(1,true)).toBe(5000);
  // Two active administrators, six pages per steady-state sweep. Other requests are not included.
  expect(2*6*60000/realtimePollingMs(300,true)).toBe(80);
});

it('waits at least 15 seconds after a full stream and cleans up retries on unmount',async()=>{
  vi.useFakeTimers();
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  vi.spyOn(Math,'random').mockReturnValue(0);
  const stream=vi.spyOn(realtime,'streamAdminEvents').mockResolvedValue('capacity');
  const onMode=vi.fn(),onStop=vi.fn(),refresh=vi.fn();
  const {unmount}=renderHook(()=>useAdminRealtime({
    enabled:true,active:true,token:'T'.repeat(43),expiresAt:Math.floor(Date.now()/1000)+120,
    onMode,onStop,refresh,
  }));
  await act(async()=>{await vi.advanceTimersByTimeAsync(0);});
  expect(stream).toHaveBeenCalledTimes(1);
  expect(onMode).toHaveBeenLastCalledWith('fallback');
  await act(async()=>{await vi.advanceTimersByTimeAsync(14999);});
  expect(stream).toHaveBeenCalledTimes(1);
  await act(async()=>{await vi.advanceTimersByTimeAsync(1);});
  expect(stream).toHaveBeenCalledTimes(2);
  expect(onMode).toHaveBeenLastCalledWith('fallback');
  expect(onStop).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
  unmount();
  await act(async()=>{await vi.advanceTimersByTimeAsync(60000);});
  expect(stream).toHaveBeenCalledTimes(2);
});
