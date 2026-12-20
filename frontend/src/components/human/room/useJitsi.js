import { useEffect, useRef, useState } from 'react';

function loadJitsi(domain, signal) {
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(domain || '')) return Promise.reject(new Error('Invalid domain'));
  const src = `https://${domain}/external_api.js`;
  const existing = Array.from(document.scripts).find(script => script.src === src);
  if (existing && window.JitsiMeetExternalAPI) return Promise.resolve(window.JitsiMeetExternalAPI);

  return new Promise((resolve, reject) => {
    const script = existing || document.createElement('script');
    function finish() {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      script.removeEventListener('load', loaded);
      script.removeEventListener('error', fail);
    }
    function cancel() {
      finish();
      reject(signal.reason);
    }
    function fail() {
      finish();
      script.remove();
      reject(new Error('Video service unavailable'));
    }
    function loaded() {
      if (!window.JitsiMeetExternalAPI) return fail();
      finish();
      resolve(window.JitsiMeetExternalAPI);
    }
    const timeout = setTimeout(fail, 20000);
    signal.addEventListener('abort', cancel);
    script.addEventListener('load', loaded, { once: true });
    script.addEventListener('error', fail);
    if (!existing) {
      script.src = src;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

export function useJitsi(info, onJoined) {
  const container = useRef(null);
  const [status, setStatus] = useState('Connecting');
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    let disposed = false;
    let api;
    let joined = false;
    const reconnect = () => setStatus('Reconnecting');
    const disconnected = () => setStatus('Disconnected');
    const deviceError = () => setMediaError(true);
    window.addEventListener('offline', reconnect);
    window.addEventListener('online', reconnect);
    if (!navigator.onLine) reconnect();

    const loader = new AbortController();
    loadJitsi(info.jitsi_domain, loader.signal).then(ExternalAPI => {
      if (disposed) return;
      api = new ExternalAPI(info.jitsi_domain, {
        roomName: info.room_name,
        parentNode: container.current,
        width: '100%',
        height: '100%',
        userInfo: { displayName: info.display_name },
        configOverwrite: {
          ...info.jitsi_config,
          disableRecording: true,
          disableLocalRecording: true,
          liveStreamingEnabled: false,
          recordingService: { enabled: false },
          localRecording: { disable: true },
          liveStreaming: { enabled: false },
          prejoinConfig: { enabled: true },
          lobby: { autoKnock: true },
          disableInviteFunctions: true,
          toolbarButtons: ['microphone', 'camera', 'desktop', 'chat', 'raisehand',
            'tileview', 'settings', 'fullscreen', 'hangup'],
        },
      });
      api.on('videoConferenceJoined', () => {
        joined = true;
        setStatus('Connected');
        onJoined();
      });
      api.on('participantRoleChanged', ({ role }) => {
        if (role === 'moderator') api.executeCommand('toggleLobby', true);
      });
      api.on('peerConnectionFailure', reconnect);
      api.on('suspendDetected', reconnect);
      api.on('videoConferenceLeft', disconnected);
      api.on('readyToClose', disconnected);
      api.on('cameraError', deviceError);
      api.on('micError', deviceError);
      api.on('errorOccurred', ({ error = {}, type }) => {
        if (/permission|denied|notallowed|camera|microphone/i.test([type, error.name, error.message].join(' '))) {
          deviceError();
        } else if (/connection|conference/i.test(type) || error.isFatal) {
          if (joined) reconnect();
          else disconnected();
        }
      });
    }).catch(() => {
      if (!disposed) disconnected();
    });

    return () => {
      disposed = true;
      loader.abort();
      window.removeEventListener('offline', reconnect);
      window.removeEventListener('online', reconnect);
      api?.dispose();
    };
  }, [info, onJoined]);

  return { container, status, mediaError, dismissMediaError: () => setMediaError(false) };
}
