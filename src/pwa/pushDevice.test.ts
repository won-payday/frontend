import { expect, it } from 'vitest';
import { decodeVapidKey, subscriptionInput } from './pushDevice';

it('VAPID 공개키는 65바이트 비압축 P-256 형식만 사용한다', () => {
  const bytes = new Uint8Array(65); bytes[0] = 4;
  const encoded = btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  expect(decodeVapidKey(encoded)).toEqual(bytes);
  expect(() => decodeVapidKey('AAAA')).toThrow();
});

it('구독 요청은 기기 ID와 브라우저 발행 정보만 포함한다', () => {
  const subscription = { expirationTime: null, toJSON: () => ({ endpoint: 'https://push.example.test/device', keys: { p256dh: 'public', auth: 'secret' } }) } as PushSubscription;
  expect(subscriptionInput('device', subscription)).toEqual({
    deviceId: 'device', endpoint: 'https://push.example.test/device', expirationTime: null, keys: { p256dh: 'public', auth: 'secret' },
  });
  expect(() => subscriptionInput('device', { toJSON: () => ({}) } as PushSubscription)).toThrow();
});
