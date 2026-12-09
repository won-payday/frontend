import { describe, expect, it } from 'vitest';
import { shouldStartHeartbeat } from './push';

describe('앱 내 접속 신호 활성화', () => {
  it.each([
    [false, true, true],
    [true, false, true],
    [true, true, true],
    [false, false, false],
    [true, undefined, true],
    [false, undefined, false],
  ])('OS 푸시 %s, 앱 내 알림 %s이면 heartbeat %s', (enabled, inAppEnabled, expected) => {
    expect(shouldStartHeartbeat({ enabled, inAppEnabled, vapidPublicKey: null })).toBe(expected);
  });
});
