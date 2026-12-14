export function checkSecureMediaContext() {
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'unavailable' };
  }
  const host = window.location?.hostname || '';
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (!window.isSecureContext && !isLocalhost) {
    return {
      supported: false,
      reason: 'insecure_context',
      origin: window.location.origin,
    };
  }
  if (!navigator?.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return {
      supported: false,
      reason: 'unsupported_browser',
    };
  }
  return { supported: true };
}

export function formatMediaError(err) {
  const name = err?.name || '';
  const msg = err?.message || '';

  if (name === 'InsecureContextError') {
    return {
      code: 'SecurityError',
      title: 'HTTPS Required for Camera & Microphone',
      message: `Browsers block camera and microphone access on non-HTTPS addresses (${err.origin || window.location.origin}).`,
      hint: 'Open ConnectX via HTTPS or http://localhost:5173 (or allow this origin in chrome://flags/#unsafely-treat-insecure-origin-as-secure for local LAN testing).',
    };
  }

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'NotAllowedError',
      title: 'Camera or Microphone Permission Denied',
      message: 'Browser access to your camera and/or microphone was blocked.',
      hint: 'Click the lock/settings icon in your browser address bar, set Camera and Microphone to "Allow", then click Retry.',
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'NotFoundError',
      title: 'No Camera or Microphone Found',
      message: 'No working camera or microphone device was detected on this system.',
      hint: 'Connect a webcam or headset microphone, verify it is enabled in OS settings, and click Retry.',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'NotReadableError',
      title: 'Camera or Microphone Already in Use',
      message: 'Your camera or microphone is currently locked by another application or browser tab.',
      hint: 'Close other video apps (Zoom, Teams, Meet, or another tab using the camera) and click Retry.',
    };
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'OverconstrainedError',
      title: 'Unsupported Media Constraints',
      message: 'Your camera or microphone could not satisfy the requested resolution or device settings.',
      hint: 'Click Retry to connect using default camera/microphone settings.',
    };
  }

  if (name === 'SecurityError') {
    return {
      code: 'SecurityError',
      title: 'Security / Permissions-Policy Restriction',
      message: msg || 'Media device access was blocked by browser security or Permissions-Policy settings.',
      hint: 'Ensure the app is served over HTTPS or localhost and is not restricted by an iframe Permissions-Policy.',
    };
  }

  return {
    code: name || 'MediaError',
    title: 'Unable to Access Camera or Microphone',
    message: msg || 'An unexpected error occurred while initializing media devices.',
    hint: 'Check your device connections and browser permissions, then click Retry.',
  };
}

export function stopMediaStream(stream, videoElement = null) {
  if (stream) {
    try {
      stream.getTracks().forEach((track) => {
        try {
          track.onended = null;
          track.stop();
        } catch {
          // Ignore individual track stop errors
        }
      });
    } catch {
      // Ignore stream iteration errors
    }
  }
  if (videoElement && videoElement.srcObject) {
    try {
      const attached = videoElement.srcObject;
      if (attached && attached !== stream && typeof attached.getTracks === 'function') {
        attached.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignore
          }
        });
      }
      videoElement.srcObject = null;
    } catch {
      // Ignore video element cleanup errors
    }
  }
}

export function mapIceStateToStatus(iceState, connectionState) {
  if (connectionState === 'failed' || iceState === 'failed') return 'Failed';
  if (connectionState === 'closed' || iceState === 'closed') return 'Disconnected';
  if (iceState === 'disconnected') return 'Reconnecting';
  if (iceState === 'connected' || iceState === 'completed' || connectionState === 'connected') {
    return 'Connected';
  }
  return 'Connecting';
}

export async function inspectSelectedCandidateType(pc) {
  if (!pc || typeof pc.getStats !== 'function') return null;
  try {
    const stats = await pc.getStats();
    let selectedPair = null;
    stats.forEach((report) => {
      if (
        report.type === 'candidate-pair' &&
        (report.nominated || report.selected) &&
        report.state === 'succeeded'
      ) {
        selectedPair = report;
      }
    });
    if (!selectedPair && stats.size) {
      stats.forEach((report) => {
        if (report.type === 'transport' && report.selectedCandidatePairId) {
          selectedPair = stats.get(report.selectedCandidatePairId) || null;
        }
      });
    }
    if (!selectedPair?.localCandidateId) return null;
    const localCandidate = stats.get(selectedPair.localCandidateId);
    return localCandidate?.candidateType || null; // 'host' | 'srflx' | 'prflx' | 'relay'
  } catch {
    return null;
  }
}
