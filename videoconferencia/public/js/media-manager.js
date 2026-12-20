const CAMERA_CONSTRAINTS = {width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 30}};

const CAPTURE_ATTEMPTS = [
  {constraints: {audio: true, video: CAMERA_CONSTRAINTS}, description: 'cámara y micrófono'},
  {constraints: {audio: true, video: false}, description: 'solo micrófono'},
  {constraints: {audio: false, video: CAMERA_CONSTRAINTS}, description: 'solo cámara'},
];

export class MediaManager {
  constructor() {
    this.localStream = null;
    this.cameraVideoTrack = null;
    this.screenVideoTrack = null;
  }

  async startCapture() {
    let lastError = null;
    for (const attempt of CAPTURE_ATTEMPTS) {
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia(attempt.constraints);
        console.log(`getUserMedia: capturando ${attempt.description}`);
        break;
      } catch (error) {
        console.warn(`getUserMedia (${attempt.description}) falló: ${error.name}`);
        lastError = error;
      }
    }
    if (!this.localStream) {
      this.localStream = new MediaStream();
      return {captureError: lastError};
    }
    this.cameraVideoTrack = this.localStream.getVideoTracks()[0] || null;
    return {captureError: null};
  }

  getAudioTrack() {
    return this.localStream ? this.localStream.getAudioTracks()[0] || null : null;
  }

  getOutgoingVideoTrack() {
    return this.screenVideoTrack || this.cameraVideoTrack;
  }

  hasCamera() {
    return this.cameraVideoTrack !== null;
  }

  hasMicrophone() {
    return this.getAudioTrack() !== null;
  }

  // A disabled track keeps its RTP sender: the peer receives silence or black frames, no renegotiation is needed
  setMicrophoneEnabled(isEnabled) {
    const audioTrack = this.getAudioTrack();
    if (audioTrack) {
      audioTrack.enabled = isEnabled;
    }
  }

  setCameraEnabled(isEnabled) {
    if (this.cameraVideoTrack) {
      this.cameraVideoTrack.enabled = isEnabled;
    }
  }

  isMicrophoneEnabled() {
    const audioTrack = this.getAudioTrack();
    return audioTrack !== null && audioTrack.enabled;
  }

  isCameraEnabled() {
    return this.cameraVideoTrack !== null && this.cameraVideoTrack.enabled;
  }

  canShareScreen() {
    return this.hasCamera() && typeof navigator.mediaDevices.getDisplayMedia === 'function';
  }

  isSharingScreen() {
    return this.screenVideoTrack !== null;
  }

  async startScreenShare(onScreenShareEnded) {
    const screenStream = await navigator.mediaDevices.getDisplayMedia({video: true, audio: false});
    this.screenVideoTrack = screenStream.getVideoTracks()[0];
    // Fired when the user stops sharing from the browser's own "Stop sharing" bar
    this.screenVideoTrack.addEventListener('ended', onScreenShareEnded, {once: true});
    console.log(`getDisplayMedia: compartiendo "${this.screenVideoTrack.label}"`);
    return this.screenVideoTrack;
  }

  stopScreenShare() {
    if (this.screenVideoTrack) {
      this.screenVideoTrack.stop();
      this.screenVideoTrack = null;
    }
  }

  stopCapture() {
    this.stopScreenShare();
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
    }
  }
}
