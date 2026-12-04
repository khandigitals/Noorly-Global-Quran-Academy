import {
  AudioPresets,
  ConnectionQuality,
  DisconnectReason,
  Participant,
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
  type RoomOptions,
} from 'livekit-client';
import { auth } from '../firebase';
import {
  PREVIEW_BACKEND_NOTICE,
  buildClassroomShareUrl,
  buildLiveKitAudioCaptureOptions,
  buildLiveKitRoomConfigOptions,
  buildLiveKitSessionRoomName,
  calculateClassDurationMinutes,
  isStaticPreviewApiFallback,
  resolvePurdahCameraState,
  type WebRtcConnectionStatus,
} from '../utils/liveClassroomLogic';

export interface LiveEngineSnapshot {
  roomName: string;
  activeJti: string | null;
  connected: boolean;
  connectionStatus: WebRtcConnectionStatus;
  connectionQuality: 'excellent' | 'good' | 'poor' | 'unknown';
  reconnecting: boolean;
  remoteParticipantsCount: number;
  remoteSpeaking: boolean;
  remoteAudioLevel: number; // 0..100
  remoteCameraActive: boolean;
  cameraActive: boolean;
  micMuted: boolean;
  purdahMode: boolean;
  clearAudioEnabled: boolean;
  audioUnlocked: boolean;
  previewNotice: string | null;
  errorNotice: string | null;
}

type EngineListener = (snapshot: LiveEngineSnapshot) => void;

export class LiveClassroomEngine {
  private room: Room | null = null;
  private listeners = new Set<EngineListener>();
  private attachedMediaElements = new Set<HTMLMediaElement>();
  private audioLevelInterval: number | null = null;
  private beforeUnloadBound = false;
  private sessionStartedAtMs = Date.now();

  private state: LiveEngineSnapshot = {
    roomName: 'room_qari_abdullah_zaid_live',
    activeJti: null,
    connected: false,
    connectionStatus: 'Classroom Ready',
    connectionQuality: 'unknown',
    reconnecting: false,
    remoteParticipantsCount: 0,
    remoteSpeaking: false,
    remoteAudioLevel: 0,
    remoteCameraActive: false,
    cameraActive: false,
    micMuted: false,
    purdahMode: false,
    clearAudioEnabled: true,
    audioUnlocked: false,
    previewNotice: null,
    errorNotice: null,
  };

  constructor() {
    this.installBeforeUnloadCleanup();
  }

  public getSnapshot(): LiveEngineSnapshot {
    return { ...this.state };
  }

  public subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(patch: Partial<LiveEngineSnapshot>): void {
    this.state = { ...this.state, ...patch };
    this.syncLiveKitDomUi();
    const snapshot = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public setRoomIdentity(params: {
    teacherId: string;
    studentId: string;
    sessionId?: string;
    customRoomName?: string;
    startedAtMs?: number;
  }): string {
    const roomName = buildLiveKitSessionRoomName(params);
    if (params.startedAtMs) {
      this.sessionStartedAtMs = params.startedAtMs;
    }
    this.setState({ roomName });
    return roomName;
  }

  private installBeforeUnloadCleanup(): void {
    if (typeof window === 'undefined' || this.beforeUnloadBound) return;
    this.beforeUnloadBound = true;
    const onLeave = () => {
      void this.cleanupRoomAndMedia({ resetUi: false });
    };
    window.addEventListener('beforeunload', onLeave);
    window.addEventListener('pagehide', onLeave);
  }

  private async getFirebaseIdToken(): Promise<string | null> {
    const user = auth.currentUser;
    if (!user) return null;
    try {
      return await user.getIdToken();
    } catch {
      return null;
    }
  }

  private createConfiguredRoom(): Room {
    const baseConfig = buildLiveKitRoomConfigOptions(this.state.clearAudioEnabled);
    const roomOptions: RoomOptions = {
      adaptiveStream: baseConfig.adaptiveStream,
      dynacast: baseConfig.dynacast,
      disconnectOnPageLeave: baseConfig.disconnectOnPageLeave,
      stopLocalTrackOnUnpublish: baseConfig.stopLocalTrackOnUnpublish,
      audioCaptureDefaults: {
        ...baseConfig.audioCaptureDefaults,
      },
      publishDefaults: {
        dtx: true,
        red: true,
        audioPreset: AudioPresets.speech,
      },
    };
    return new Room(roomOptions);
  }

  private bindRoomEvents(room: Room): void {
    room
      .on(RoomEvent.ParticipantConnected, (participant: RemoteParticipant) => {
        this.setState({
          remoteParticipantsCount: room.remoteParticipants.size,
          connectionStatus: 'Live Connected',
        });
        window.showToast?.(
          `${participant.name || 'Classroom participant'} joined ${this.state.roomName}.`,
          'teal'
        );
      })
      .on(RoomEvent.ParticipantDisconnected, () => {
        const count = room.remoteParticipants.size;
        this.setState({
          remoteParticipantsCount: count,
          remoteSpeaking: false,
          remoteAudioLevel: 0,
          remoteCameraActive: count > 0 ? this.state.remoteCameraActive : false,
          connectionStatus: count > 0 ? 'Live Connected' : 'Classroom Ready',
        });
      })
      .on(
        RoomEvent.TrackSubscribed,
        (
          track: RemoteTrack,
          _publication: RemoteTrackPublication,
          participant: RemoteParticipant
        ) => {
          this.handleRemoteTrackSubscribed(track, participant);
        }
      )
      .on(
        RoomEvent.TrackUnsubscribed,
        (
          track: RemoteTrack,
          _publication: RemoteTrackPublication,
          _participant: RemoteParticipant
        ) => {
          this.handleRemoteTrackUnsubscribed(track);
        }
      )
      .on(
        RoomEvent.ConnectionQualityChanged,
        (quality: ConnectionQuality, participant: Participant) => {
          if (participant.isLocal) {
            const mapped =
              quality === ConnectionQuality.Excellent
                ? 'excellent'
                : quality === ConnectionQuality.Good
                ? 'good'
                : quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost
                ? 'poor'
                : 'unknown';
            this.setState({ connectionQuality: mapped });
          }
        }
      )
      .on(RoomEvent.Reconnecting, () => {
        this.setState({
          reconnecting: true,
          connectionStatus: 'Reconnecting...',
        });
      })
      .on(RoomEvent.Reconnected, () => {
        this.setState({
          reconnecting: false,
          connected: true,
          connectionStatus: 'Live Connected',
        });
        window.showToast?.('Live Classroom audio reconnected.', 'teal');
      })
      .on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
        const remoteSpeaker = speakers.find((p) => !p.isLocal);
        const levelPct = remoteSpeaker
          ? Math.min(100, Math.max(18, Math.round((remoteSpeaker.audioLevel || 0.45) * 100)))
          : 0;
        this.setState({
          remoteSpeaking: Boolean(remoteSpeaker),
          remoteAudioLevel: levelPct,
        });
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => {
        this.setState({
          audioUnlocked: room.canPlaybackAudio,
        });
      })
      .on(RoomEvent.Disconnected, (reason?: DisconnectReason) => {
        void this.cleanupRoomAndMedia({ resetUi: true });
        if (reason === DisconnectReason.ROOM_DELETED) {
          window.showToast?.('Teacher ended the live classroom session.', 'amber');
        }
      });
  }

  private handleRemoteTrackSubscribed(track: RemoteTrack, _participant: RemoteParticipant): void {
    if (track.kind === Track.Kind.Video) {
      const remoteVideoEl = document.getElementById('remote-webrtc-video') as HTMLVideoElement | null;
      if (remoteVideoEl) {
        track.attach(remoteVideoEl);
        remoteVideoEl.classList.remove('hidden');
        this.attachedMediaElements.add(remoteVideoEl);
      }
      this.setState({ remoteCameraActive: true, connectionStatus: 'Live Connected' });
      return;
    }

    if (track.kind === Track.Kind.Audio) {
      const sink = this.ensureRemoteAudioSink();
      const audioEl = track.attach() as HTMLAudioElement;
      audioEl.autoplay = true;
      audioEl.dataset.livekitTrackSid = track.sid || '';
      if (sink) {
        sink.appendChild(audioEl);
      }
      this.attachedMediaElements.add(audioEl);
      audioEl.play().catch(() => {
        // Autoplay blocked until user taps "Hear Teacher" -> room.startAudio()
      });
      this.startRemoteAudioMeter();
      this.setState({ connectionStatus: 'Live Connected' });
    }
  }

  private handleRemoteTrackUnsubscribed(track: RemoteTrack): void {
    const detached = track.detach();
    detached.forEach((el) => {
      this.attachedMediaElements.delete(el);
      if (el.id === 'remote-webrtc-video') {
        el.srcObject = null;
        el.classList.add('hidden');
      } else {
        el.srcObject = null;
        el.remove();
      }
    });

    if (track.kind === Track.Kind.Video) {
      this.setState({ remoteCameraActive: false });
    }
  }

  private ensureRemoteAudioSink(): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    let sink = document.getElementById('livekit-remote-audio-sink');
    if (!sink) {
      sink = document.createElement('div');
      sink.id = 'livekit-remote-audio-sink';
      sink.className = 'hidden';
      const host = document.getElementById('studio-view-classroom') || document.body;
      host.appendChild(sink);
    }
    return sink;
  }

  private startRemoteAudioMeter(): void {
    if (typeof window === 'undefined' || this.audioLevelInterval !== null) return;
    this.audioLevelInterval = window.setInterval(() => {
      if (!this.room) return;
      let maxLevel = 0;
      let speaking = false;
      this.room.remoteParticipants.forEach((participant) => {
        if (participant.isSpeaking) speaking = true;
        if (participant.audioLevel > maxLevel) maxLevel = participant.audioLevel;
      });
      const nextLevel = Math.min(100, Math.round(maxLevel * 100));
      if (
        speaking !== this.state.remoteSpeaking ||
        Math.abs(nextLevel - this.state.remoteAudioLevel) >= 5
      ) {
        this.setState({
          remoteSpeaking: speaking,
          remoteAudioLevel: nextLevel,
        });
      }
    }, 250);
  }

  private stopRemoteAudioMeter(): void {
    if (this.audioLevelInterval !== null && typeof window !== 'undefined') {
      window.clearInterval(this.audioLevelInterval);
      this.audioLevelInterval = null;
    }
  }

  /**
   * Stops all local camera tracks immediately so physical camera LEDs turn OFF.
   */
  private releaseLocalVideoHardware(): void {
    if (this.room?.localParticipant) {
      const camPub = this.room.localParticipant.getTrackPublication(Track.Source.Camera);
      if (camPub?.track) {
        try {
          camPub.track.stop();
          camPub.track.detach();
        } catch {
          // Ignore track stop errors
        }
      }
    }

    const localVideoEl = document.getElementById('local-webrtc-video') as HTMLVideoElement | null;
    if (localVideoEl) {
      const existingStream = localVideoEl.srcObject as MediaStream | null;
      if (existingStream && typeof existingStream.getVideoTracks === 'function') {
        existingStream.getVideoTracks().forEach((t) => {
          t.enabled = false;
          t.stop();
        });
      }
      localVideoEl.srcObject = null;
      localVideoEl.classList.add('hidden');
    }
  }

  /**
   * Requests a single-use LiveKit JWT from POST /api/live/token and joins the room.
   * Gracefully falls back in static preview (404 / non-JSON response) with an explicit non-crashing notice.
   */
  public async connectToRoom(params?: {
    teacherId?: string;
    studentId?: string;
    sessionId?: string;
    roomName?: string;
    enableCamera?: boolean;
  }): Promise<boolean> {
    if (this.room && this.state.connected) {
      return true;
    }

    const targetRoomName = buildLiveKitSessionRoomName({
      teacherId: params?.teacherId || 'teacher',
      studentId: params?.studentId || 'student',
      sessionId: params?.sessionId || 'live',
      customRoomName: params?.roomName || this.state.roomName,
    });

    this.setState({
      roomName: targetRoomName,
      connectionStatus: 'Connecting...',
      previewNotice: null,
      errorNotice: null,
    });

    const idToken = await this.getFirebaseIdToken();
    try {
      const res = await fetch('/api/live/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          roomId: targetRoomName,
          roomName: targetRoomName,
          teacherId: params?.teacherId || 'teacher',
          studentId: params?.studentId || 'student',
          sessionId: params?.sessionId || 'live',
        }),
      });

      const contentType = res.headers.get('content-type');
      if (isStaticPreviewApiFallback(res.status, contentType)) {
        this.setState({
          connected: false,
          connectionStatus: 'Classroom Ready',
          previewNotice: PREVIEW_BACKEND_NOTICE,
        });
        window.showToast?.(PREVIEW_BACKEND_NOTICE, 'amber');
        return false;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg =
          typeof data?.error === 'string' && data.error
            ? data.error
            : res.status === 401
            ? 'Please sign in with your verified Firebase account to join live classes.'
            : res.status === 403
            ? 'Access denied: Active paid enrollment or active trial required.'
            : 'Unable to authorize Live Classroom token.';
        this.setState({
          connected: false,
          connectionStatus: 'Teacher/Student Offline',
          errorNotice: errMsg,
        });
        window.showToast?.(errMsg, 'rose');
        return false;
      }

      if (!data?.token || !data?.livekitUrl) {
        throw new Error('Invalid token response from /api/live/token.');
      }

      const room = this.createConfiguredRoom();
      this.room = room;
      this.bindRoomEvents(room);

      await room.connect(String(data.livekitUrl), String(data.token), {
        autoSubscribe: true,
      });

      this.sessionStartedAtMs = Date.now();
      this.setState({
        roomName: String(data.roomName || targetRoomName),
        activeJti: String(data.jti || ''),
        connected: true,
        connectionStatus: 'Live Connected',
        remoteParticipantsCount: room.remoteParticipants.size,
        audioUnlocked: room.canPlaybackAudio,
        previewNotice: null,
        errorNotice: null,
      });

      // Mark single-use jti as consumed immediately after connection succeeds
      if (idToken && data.jti) {
        fetch('/api/live/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            action: 'consume',
            jti: String(data.jti),
            roomId: String(data.roomId || data.roomName || targetRoomName),
            roomName: String(data.roomName || targetRoomName),
          }),
        }).catch(() => {});
      }

      // Publish audio-first Opus microphone track
      await room.localParticipant
        .setMicrophoneEnabled(!this.state.micMuted, buildLiveKitAudioCaptureOptions(this.state.clearAudioEnabled))
        .catch(() => {});

      // Respect Purdah hardware lock on join
      const purdahGuard = resolvePurdahCameraState(
        this.state.purdahMode,
        Boolean(params?.enableCamera)
      );
      if (purdahGuard.effectiveCameraOn) {
        await this.enableLocalCameraInternal(room);
      } else {
        this.releaseLocalVideoHardware();
      }

      return true;
    } catch (err) {
      await this.cleanupRoomAndMedia({ resetUi: true });
      const msg =
        err instanceof Error ? err.message : 'Unable to establish LiveKit WebRTC connection.';
      this.setState({
        connectionStatus: 'Teacher/Student Offline',
        errorNotice: msg,
      });
      window.showToast?.(msg, 'amber');
      return false;
    }
  }

  private async enableLocalCameraInternal(room: Room): Promise<void> {
    if (this.state.purdahMode) {
      this.releaseLocalVideoHardware();
      return;
    }

    await room.localParticipant.setCameraEnabled(true);
    const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    const localVideoEl = document.getElementById('local-webrtc-video') as HTMLVideoElement | null;
    if (camPub?.track && localVideoEl) {
      camPub.track.attach(localVideoEl);
      localVideoEl.muted = true;
      localVideoEl.classList.remove('hidden');
      this.attachedMediaElements.add(localVideoEl);
    }
    this.setState({ cameraActive: true });
  }

  /**
   * Toggles camera while enforcing the strict Purdah Mode Hardware Privacy Lock.
   */
  public async toggleCamera(): Promise<void> {
    if (this.state.purdahMode) {
      this.releaseLocalVideoHardware();
      window.showToast?.(
        'Your Camera is Off — Purdah Mode active. Unlock Purdah Mode first to enable video.',
        'amber'
      );
      this.syncLiveKitDomUi();
      return;
    }

    if (this.state.cameraActive) {
      if (this.room?.localParticipant) {
        await this.room.localParticipant.setCameraEnabled(false).catch(() => {});
      }
      this.releaseLocalVideoHardware();
      this.setState({ cameraActive: false });
      window.showToast?.('Camera turned off and hardware track released.', 'amber');
      return;
    }

    const joined = await this.connectToRoom({ enableCamera: true });
    if (!joined) {
      this.releaseLocalVideoHardware();
      return;
    }

    if (this.room && !this.state.cameraActive) {
      try {
        await this.enableLocalCameraInternal(this.room);
        window.showToast?.('LiveKit camera & Opus Quran recitation audio active.', 'teal');
      } catch {
        this.releaseLocalVideoHardware();
        this.setState({ cameraActive: false });
        window.showToast?.('Camera permission denied — staying in voice-only mode.', 'amber');
      }
    }
  }

  /**
   * Purdah Mode (Hardware Privacy Lock):
   * Immediately disables video publishing, stops & releases physical camera MediaStreamTrack
   * so the hardware camera LED turns OFF, displays the Purdah overlay, and blocks camera toggles.
   */
  public async togglePurdahMode(): Promise<void> {
    const nextPurdah = !this.state.purdahMode;
    if (nextPurdah) {
      if (this.room?.localParticipant) {
        await this.room.localParticipant.setCameraEnabled(false).catch(() => {});
      }
      this.releaseLocalVideoHardware();
      this.setState({
        purdahMode: true,
        cameraActive: false,
      });
      window.showToast?.(
        'Your Camera is Off — Purdah Mode active. Camera hardware track released.',
        'teal'
      );
    } else {
      this.setState({ purdahMode: false });
      window.showToast?.('Purdah privacy lock unlocked. You may turn on your camera if needed.', 'amber');
    }
  }

  /**
   * Toggles local microphone track cleanly without dropping the LiveKit room.
   */
  public async toggleMicrophone(): Promise<void> {
    const nextMuted = !this.state.micMuted;
    if (this.room?.localParticipant) {
      await this.room.localParticipant
        .setMicrophoneEnabled(
          !nextMuted,
          buildLiveKitAudioCaptureOptions(this.state.clearAudioEnabled)
        )
        .catch(() => {});
    } else if (!nextMuted) {
      await this.connectToRoom({ enableCamera: false });
    }
    this.setState({ micMuted: nextMuted });
    window.showToast?.(
      nextMuted ? 'Microphone muted.' : 'Microphone active (48kHz Opus Qirat clarity).',
      nextMuted ? 'amber' : 'teal'
    );
  }

  /**
   * "Hear Teacher" Button: calls room.startAudio() to unlock mobile/desktop autoplay
   * and ensures remote teacher audio tracks are playing with live level indicators.
   */
  public async hearTeacher(): Promise<void> {
    if (!this.room || !this.state.connected) {
      const joined = await this.connectToRoom({ enableCamera: false });
      if (!joined || !this.room) return;
    }

    try {
      await this.room.startAudio();
      this.attachedMediaElements.forEach((el) => {
        if (el.tagName === 'AUDIO') {
          el.muted = false;
          el.play().catch(() => {});
        }
      });
      this.startRemoteAudioMeter();
      this.setState({ audioUnlocked: true });
      window.showToast?.('Teacher live audio unlocked (48kHz Tajweed clarity).', 'teal');
    } catch {
      window.showToast?.('Tap again to allow audio playback in your browser.', 'amber');
    }
  }

  /**
   * "Clear Audio" Toggle: switches enhanced voice isolation / noise suppression constraints in real time.
   */
  public async toggleClearAudio(): Promise<void> {
    const nextClear = !this.state.clearAudioEnabled;
    const constraints = buildLiveKitAudioCaptureOptions(nextClear);

    if (this.room?.localParticipant) {
      const micPub = this.room.localParticipant.getTrackPublication(Track.Source.Microphone);
      const mediaTrack = micPub?.track?.mediaStreamTrack;
      if (mediaTrack && typeof mediaTrack.applyConstraints === 'function') {
        const supported = navigator.mediaDevices?.getSupportedConstraints?.() as
          | (MediaTrackSupportedConstraints & { voiceIsolation?: boolean })
          | undefined;
        await mediaTrack
          .applyConstraints({
            echoCancellation: constraints.echoCancellation,
            noiseSuppression: constraints.noiseSuppression,
            autoGainControl: constraints.autoGainControl,
            ...(supported?.voiceIsolation
              ? { voiceIsolation: constraints.voiceIsolation }
              : {}),
          } as MediaTrackConstraints)
          .catch(() => {});
      }
    }

    this.setState({ clearAudioEnabled: nextClear });
    window.showToast?.(
      nextClear
        ? 'Clear Audio ON — Enhanced Quran voice isolation & noise suppression active.'
        : 'Clear Audio Standard — Natural ambient acoustic profile active.',
      'teal'
    );
  }

  /**
   * "Share Link" Button: copies session-bound URL (`?roomId=room_...`).
   * Server still enforces Firebase login + ACTIVE_PAID check on join.
   */
  public async copySessionShareLink(roomNameOverride?: string): Promise<string> {
    const activeRoom = roomNameOverride || this.state.roomName;
    const originAndPath =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://noorly.academy/';
    const shareUrl = buildClassroomShareUrl(originAndPath, activeRoom);

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const tempInput = document.createElement('textarea');
        tempInput.value = shareUrl;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      window.showToast?.(
        `Session-bound link copied (${activeRoom}). Authorized login & ACTIVE_PAID required to enter.`,
        'teal'
      );
    } catch {
      window.showToast?.(`Classroom link: ${shareUrl}`, 'teal');
    }
    return shareUrl;
  }

  /**
   * "End Class & Invalidate Token" Button:
   * Calls POST /api/live/end-class, disconnects local room, stops all media tracks,
   * and resets UI state cleanly.
   */
  public async endClassAndInvalidateToken(meta?: {
    roomName?: string;
    teacherId?: string;
    studentId?: string;
    durationMinutes?: number;
  }): Promise<{ ok: boolean; previewFallback?: boolean; message: string }> {
    const targetRoom = meta?.roomName || this.state.roomName;
    const durationMinutes =
      meta?.durationMinutes || calculateClassDurationMinutes(this.sessionStartedAtMs);
    const idToken = await this.getFirebaseIdToken();

    let message = 'Class ended, room deleted, and all LiveKit tokens invalidated.';
    let previewFallback = false;

    try {
      const res = await fetch('/api/live/end-class', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          roomName: targetRoom,
          jti: this.state.activeJti,
          teacherId: meta?.teacherId || '',
          studentId: meta?.studentId || '',
          startedAtMs: this.sessionStartedAtMs,
          durationMinutes,
        }),
      });

      const contentType = res.headers.get('content-type');
      if (isStaticPreviewApiFallback(res.status, contentType)) {
        previewFallback = true;
        message = PREVIEW_BACKEND_NOTICE;
      } else if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        message = data?.error || 'Could not delete remote room (local session closed).';
      }
    } catch {
      message = 'Network unreachable; local LiveKit classroom tracks closed cleanly.';
    }

    await this.cleanupRoomAndMedia({ resetUi: true });
    if (previewFallback) {
      this.setState({ previewNotice: PREVIEW_BACKEND_NOTICE });
    }
    window.showToast?.(message, previewFallback ? 'amber' : 'teal');
    return { ok: !previewFallback, previewFallback, message };
  }

  /**
   * Full LiveKit Room + MediaStreamTrack + DOM element memory cleanup.
   */
  public async cleanupRoomAndMedia(options: { resetUi: boolean } = { resetUi: true }): Promise<void> {
    this.stopRemoteAudioMeter();
    this.releaseLocalVideoHardware();

    if (this.room) {
      const targetRoom = this.room;
      this.room = null;
      try {
        targetRoom.remoteParticipants.forEach((p) => {
          p.trackPublications.forEach((pub) => {
            if (pub.track) {
              pub.track.detach().forEach((el) => {
                this.attachedMediaElements.delete(el);
                if (el.id === 'remote-webrtc-video') {
                  el.srcObject = null;
                  el.classList.add('hidden');
                } else {
                  el.remove();
                }
              });
            }
          });
        });
        targetRoom.localParticipant.trackPublications.forEach((pub) => {
          if (pub.track) {
            pub.track.stop();
            pub.track.detach();
          }
        });
        targetRoom.removeAllListeners();
        await targetRoom.disconnect(true);
      } catch {
        // Ignore disconnect errors during teardown
      }
    }

    this.attachedMediaElements.forEach((el) => {
      el.srcObject = null;
      if (el.id === 'remote-webrtc-video' || el.id === 'local-webrtc-video') {
        el.classList.add('hidden');
      } else {
        el.remove();
      }
    });
    this.attachedMediaElements.clear();

    if (options.resetUi) {
      this.setState({
        activeJti: null,
        connected: false,
        connectionStatus: 'Classroom Ready',
        connectionQuality: 'unknown',
        reconnecting: false,
        remoteParticipantsCount: 0,
        remoteSpeaking: false,
        remoteAudioLevel: 0,
        remoteCameraActive: false,
        cameraActive: false,
        audioUnlocked: false,
      });
    }
  }

  /**
   * Synchronizes existing `#studio-view-classroom` UI buttons, overlays, and indicators
   * while keeping 100% of the emerald-and-gold layout intact.
   */
  public syncLiveKitDomUi(): void {
    if (typeof document === 'undefined') return;
    const purdahLock = resolvePurdahCameraState(this.state.purdahMode, this.state.cameraActive);

    const statusDot = document.getElementById('webrtc-status-dot');
    const statusText = document.getElementById('webrtc-status-text');
    if (statusText) {
      const qualSuffix =
        this.state.connected && this.state.connectionQuality !== 'unknown'
          ? ` (${this.state.connectionQuality})`
          : '';
      statusText.textContent = `${this.state.connectionStatus}${qualSuffix}`;
    }
    if (statusDot) {
      if (this.state.connectionStatus === 'Live Connected') {
        statusDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0';
      } else if (
        this.state.connectionStatus === 'Connecting...' ||
        this.state.connectionStatus === 'Reconnecting...'
      ) {
        statusDot.className = 'w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping shrink-0';
      } else if (this.state.connectionStatus === 'Teacher/Student Offline') {
        statusDot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0';
      } else {
        statusDot.className = 'w-2.5 h-2.5 rounded-full bg-teal-500 shrink-0';
      }
    }

    const camBtn = document.getElementById('webrtc-cam-btn') as HTMLButtonElement | null;
    if (camBtn) {
      camBtn.disabled = purdahLock.lockCameraButton;
      camBtn.setAttribute('aria-disabled', String(purdahLock.lockCameraButton));
      if (purdahLock.lockCameraButton) {
        camBtn.className =
          'w-8 h-8 rounded-lg bg-slate-200 text-slate-400 border border-slate-300 text-xs font-bold flex items-center justify-center cursor-not-allowed opacity-75 transition';
        camBtn.innerHTML = '<i class="fa-solid fa-lock"></i><span class="hidden">Camera Locked (Purdah Mode)</span>';
        camBtn.title = 'Camera Locked — Purdah Mode Active';
        camBtn.setAttribute('aria-label', 'Camera Locked — Purdah Mode Active');
      } else if (this.state.cameraActive) {
        camBtn.className =
          'w-8 h-8 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center transition';
        camBtn.innerHTML = '<i class="fa-solid fa-video-slash"></i><span class="hidden">Turn Off Camera</span>';
        camBtn.title = 'Turn Off Camera';
        camBtn.setAttribute('aria-label', 'Turn Off Camera');
      } else {
        camBtn.className =
          'w-8 h-8 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center transition';
        camBtn.innerHTML = '<i class="fa-solid fa-camera"></i><span class="hidden">Turn On Camera</span>';
        camBtn.title = 'Turn On Camera';
        camBtn.setAttribute('aria-label', 'Turn On Camera');
      }
    }

    const purdahBtn = document.getElementById('purdah-mode-btn');
    if (purdahBtn) {
      if (this.state.purdahMode) {
        purdahBtn.className =
          'w-8 h-8 rounded-lg bg-teal-600 text-white text-xs font-bold flex items-center justify-center transition';
        purdahBtn.innerHTML = '<i class="fa-solid fa-user-shield"></i><span class="hidden">Purdah Mode: On</span>';
        purdahBtn.setAttribute('title', 'Purdah Mode: On');
        purdahBtn.setAttribute('aria-label', 'Purdah Mode: On');
      } else {
        purdahBtn.className =
          'w-8 h-8 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold flex items-center justify-center transition';
        purdahBtn.innerHTML = '<i class="fa-solid fa-user-shield"></i><span class="hidden">Purdah Mode: Off</span>';
        purdahBtn.setAttribute('title', 'Purdah Mode: Off');
        purdahBtn.setAttribute('aria-label', 'Purdah Mode: Off');
      }
    }

    const localVideoEl = document.getElementById('local-webrtc-video');
    const veilEl = document.getElementById('purdah-veil-overlay');
    const titleEl = document.getElementById('student-cam-placeholder-title');
    const subEl = document.getElementById('student-cam-placeholder-sub');

    if (purdahLock.effectiveCameraOn && !purdahLock.lockCameraButton) {
      localVideoEl?.classList.remove('hidden');
      veilEl?.classList.add('hidden');
    } else {
      localVideoEl?.classList.add('hidden');
      veilEl?.classList.remove('hidden');
    }
    if (titleEl) titleEl.textContent = purdahLock.overlayTitle;
    if (subEl) subEl.textContent = purdahLock.overlaySubtitle;

    const micBtn = document.getElementById('student-mic-btn');
    if (micBtn) {
      micBtn.className = this.state.micMuted
        ? 'w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center text-xs'
        : 'w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center text-xs';
      micBtn.innerHTML = `<i class="fa-solid ${
        this.state.micMuted ? 'fa-microphone-slash' : 'fa-microphone'
      }"></i>`;
    }

    const clearAudioBtn = document.getElementById('clear-audio-toggle-btn');
    if (clearAudioBtn) {
      clearAudioBtn.textContent = this.state.clearAudioEnabled ? 'Clear Audio: ON' : 'Clear Audio: Std';
      clearAudioBtn.className = this.state.clearAudioEnabled
        ? 'text-[11px] bg-teal-500/30 hover:bg-teal-500/45 border border-teal-400/50 px-2 py-0.5 rounded-md font-bold text-white transition cursor-pointer'
        : 'text-[11px] bg-slate-700/70 hover:bg-slate-600/80 border border-slate-500/50 px-2 py-0.5 rounded-md font-bold text-slate-200 transition cursor-pointer';
      clearAudioBtn.setAttribute('aria-pressed', String(this.state.clearAudioEnabled));
    }

    const eqBars = document.querySelectorAll<HTMLElement>('.teacher-eq-bar');
    if (eqBars.length > 0) {
      const activeBars = this.state.remoteSpeaking
        ? Math.max(1, Math.min(4, Math.ceil(this.state.remoteAudioLevel / 25)))
        : 0;
      eqBars.forEach((bar, idx) => {
        if (idx < activeBars) {
          bar.classList.remove('bg-slate-600', 'opacity-40');
          bar.classList.add('bg-emerald-400', 'opacity-100');
        } else {
          bar.classList.remove('bg-emerald-400', 'opacity-100');
          bar.classList.add('bg-slate-600', 'opacity-40');
        }
      });
    }
    const levelLabel = document.getElementById('teacher-audio-status-label');
    if (levelLabel) {
      levelLabel.textContent = this.state.remoteSpeaking
        ? 'Teacher Speaking'
        : this.state.connected
        ? 'Voice Connected'
        : 'Audio Standby';
    }

    const noticeBanner = document.getElementById('livekit-preview-notice');
    const noticeText = document.getElementById('livekit-preview-notice-text');
    const activeMessage = this.state.previewNotice || this.state.errorNotice;
    if (noticeBanner && noticeText) {
      if (activeMessage) {
        noticeText.textContent = activeMessage;
        noticeBanner.classList.remove('hidden');
      } else {
        noticeBanner.classList.add('hidden');
      }
    }
  }
}

export const liveClassroomEngine = new LiveClassroomEngine();
