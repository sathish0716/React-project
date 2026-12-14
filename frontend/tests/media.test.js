import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMediaError,
  inspectSelectedCandidateType,
  mapIceStateToStatus,
  stopMediaStream,
} from '../src/utils/media.js';

describe('ConnectX WebRTC Media & ICE Utilities', () => {
  it('formats NotAllowedError, NotFoundError, NotReadableError, OverconstrainedError, SecurityError', () => {
    const cases = [
      ['NotAllowedError', 'NotAllowedError'],
      ['NotFoundError', 'NotFoundError'],
      ['NotReadableError', 'NotReadableError'],
      ['OverconstrainedError', 'OverconstrainedError'],
      ['SecurityError', 'SecurityError'],
      ['InsecureContextError', 'SecurityError'],
    ];

    for (const [inputName, expectedCode] of cases) {
      const res = formatMediaError({
        name: inputName,
        message: 'test',
        origin: 'http://10.0.0.2:5173',
      });
      assert.equal(res.code, expectedCode);
      assert.ok(res.title.length > 0);
      assert.ok(res.hint.length > 0);
    }
  });

  it('stopMediaStream stops all tracks idempotently and clears videoElement.srcObject', () => {
    let stoppedCount = 0;
    const track1 = { stop: () => { stoppedCount += 1; }, onended: () => {} };
    const track2 = { stop: () => { stoppedCount += 1; }, onended: () => {} };
    const stream = { getTracks: () => [track1, track2] };
    const videoEl = { srcObject: stream };

    stopMediaStream(stream, videoEl);
    assert.equal(stoppedCount, 2);
    assert.equal(videoEl.srcObject, null);
    assert.equal(track1.onended, null);

    stopMediaStream(null, videoEl);
    assert.equal(videoEl.srcObject, null);
  });

  it('maps WebRTC ICE & connection states to UI statuses', () => {
    assert.equal(mapIceStateToStatus('new', 'new'), 'Connecting');
    assert.equal(mapIceStateToStatus('checking', 'connecting'), 'Connecting');
    assert.equal(mapIceStateToStatus('connected', 'connected'), 'Connected');
    assert.equal(mapIceStateToStatus('completed', 'connected'), 'Connected');
    assert.equal(mapIceStateToStatus('disconnected', 'connected'), 'Reconnecting');
    assert.equal(mapIceStateToStatus('failed', 'failed'), 'Failed');
    assert.equal(mapIceStateToStatus('closed', 'closed'), 'Disconnected');
  });

  it('inspects selected ICE candidate type (host, srflx, relay) from RTCPeerConnection stats', async () => {
    for (const candType of ['host', 'srflx', 'relay']) {
      const fakeStats = new Map([
        [
          'pair-1',
          {
            type: 'candidate-pair',
            nominated: true,
            state: 'succeeded',
            localCandidateId: 'cand-local-1',
          },
        ],
        [
          'cand-local-1',
          {
            type: 'local-candidate',
            candidateType: candType,
          },
        ],
      ]);
      const fakePc = { getStats: async () => fakeStats };
      const detected = await inspectSelectedCandidateType(fakePc);
      assert.equal(detected, candType);
    }
  });
});
