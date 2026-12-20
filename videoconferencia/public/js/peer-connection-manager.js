const DATA_CHANNEL_LABEL = 'sala';
const MEDIA_KINDS = ['audio', 'video'];

function shortId(participantId) {
  return participantId.slice(0, 8);
}

export class PeerConnectionManager {
  constructor({iceServers, signalingClient, mediaManager}) {
    this.iceServers = iceServers;
    this.signalingClient = signalingClient;
    this.mediaManager = mediaManager;
    this.peerSessionsById = new Map();
    this.handlersByEventName = new Map();
  }

  on(eventName, handler) {
    this.handlersByEventName.set(eventName, handler);
  }

  emit(eventName, ...eventArguments) {
    const handler = this.handlersByEventName.get(eventName);
    if (handler) {
      handler(...eventArguments);
    }
  }

  getPeerSessions() {
    return Array.from(this.peerSessionsById.values());
  }

  createPeerSession(remoteParticipantId) {
    const peerConnection = new RTCPeerConnection({iceServers: this.iceServers});
    const peerSession = {
      remoteParticipantId,
      peerConnection,
      dataChannel: null,
      pendingRemoteCandidates: [],
      signalQueue: Promise.resolve(),
    };
    const logPrefix = `[${shortId(remoteParticipantId)}]`;

    peerConnection.addEventListener('icecandidate', event => {
      if (event.candidate) {
        console.log(`${logPrefix} ICE candidate local: ${event.candidate.candidate}`);
      }
      this.signalingClient.sendSignal(remoteParticipantId, {
        kind: 'candidate',
        candidate: event.candidate ? event.candidate.toJSON() : null,
      });
    });
    peerConnection.addEventListener('track', event => {
      console.log(`${logPrefix} track remoto recibido (${event.track.kind})`);
      const remoteStream = event.streams[0] || new MediaStream([event.track]);
      this.emit('remoteStream', remoteParticipantId, remoteStream);
    });
    peerConnection.addEventListener('iceconnectionstatechange', () => {
      console.log(`${logPrefix} ICE state: ${peerConnection.iceConnectionState}`);
    });
    peerConnection.addEventListener('connectionstatechange', () => {
      console.log(`${logPrefix} connection state: ${peerConnection.connectionState}`);
      this.emit('connectionStateChange', remoteParticipantId, peerConnection.connectionState);
    });
    peerConnection.addEventListener('datachannel', event => this.attachDataChannel(peerSession, event.channel));

    this.peerSessionsById.set(remoteParticipantId, peerSession);
    return peerSession;
  }

  addLocalTracksForOffer(peerConnection) {
    const localStream = this.mediaManager.localStream;
    for (const mediaKind of MEDIA_KINDS) {
      const localTrack = mediaKind === 'audio' ? this.mediaManager.getAudioTrack() : this.mediaManager.getOutgoingVideoTrack();
      if (localTrack) {
        peerConnection.addTrack(localTrack, localStream);
      } else {
        // Without a local track we still ask to receive this kind of media from the other peer
        peerConnection.addTransceiver(mediaKind, {direction: 'recvonly'});
      }
    }
  }

  addLocalTracksForAnswer(peerConnection) {
    const localStream = this.mediaManager.localStream;
    const localTracks = [this.mediaManager.getAudioTrack(), this.mediaManager.getOutgoingVideoTrack()];
    for (const localTrack of localTracks) {
      if (localTrack) {
        peerConnection.addTrack(localTrack, localStream);
      }
    }
  }

  async startCallWith(remoteParticipantId) {
    const peerSession = this.createPeerSession(remoteParticipantId);
    const {peerConnection} = peerSession;
    const logPrefix = `[${shortId(remoteParticipantId)}]`;

    this.attachDataChannel(peerSession, peerConnection.createDataChannel(DATA_CHANNEL_LABEL));
    this.addLocalTracksForOffer(peerConnection);

    console.log(`${logPrefix} createOffer`);
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    console.log(`${logPrefix} setLocalDescription (offer) completado`);
    this.signalingClient.sendSignal(remoteParticipantId, {kind: 'description', description: peerConnection.localDescription.toJSON()});
  }

  handleSignal(senderId, payload) {
    let peerSession = this.peerSessionsById.get(senderId);
    if (!peerSession) {
      const isIncomingOffer = payload.kind === 'description' && payload.description && payload.description.type === 'offer';
      if (!isIncomingOffer) {
        return;
      }
      peerSession = this.createPeerSession(senderId);
    }
    // Signals from one peer are processed strictly in order so candidates never overtake the description
    peerSession.signalQueue = peerSession.signalQueue
        .then(() => this.processSignal(peerSession, payload))
        .catch(error => console.error(`[${shortId(senderId)}] error de señalización`, error));
  }

  async processSignal(peerSession, payload) {
    const {peerConnection, remoteParticipantId} = peerSession;
    const logPrefix = `[${shortId(remoteParticipantId)}]`;

    if (payload.kind === 'description') {
      console.log(`${logPrefix} setRemoteDescription (${payload.description.type})`);
      await peerConnection.setRemoteDescription(payload.description);
      await this.addPendingRemoteCandidates(peerSession);

      if (payload.description.type === 'offer') {
        this.addLocalTracksForAnswer(peerConnection);
        console.log(`${logPrefix} createAnswer`);
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        console.log(`${logPrefix} setLocalDescription (answer) completado`);
        this.signalingClient.sendSignal(remoteParticipantId, {kind: 'description', description: peerConnection.localDescription.toJSON()});
      }
      return;
    }

    if (payload.kind === 'candidate') {
      if (!peerConnection.remoteDescription) {
        peerSession.pendingRemoteCandidates.push(payload.candidate);
        return;
      }
      await peerConnection.addIceCandidate(payload.candidate);
      if (payload.candidate) {
        console.log(`${logPrefix} addIceCandidate: ${payload.candidate.candidate}`);
      }
    }
  }

  async addPendingRemoteCandidates(peerSession) {
    const pendingCandidates = peerSession.pendingRemoteCandidates.splice(0);
    for (const candidate of pendingCandidates) {
      await peerSession.peerConnection.addIceCandidate(candidate);
    }
  }

  attachDataChannel(peerSession, dataChannel) {
    peerSession.dataChannel = dataChannel;
    const {remoteParticipantId} = peerSession;
    dataChannel.addEventListener('open', () => {
      console.log(`[${shortId(remoteParticipantId)}] RTCDataChannel '${dataChannel.label}' abierto`);
      this.emit('dataChannelOpen', remoteParticipantId);
    });
    dataChannel.addEventListener('message', event => {
      try {
        this.emit('dataMessage', remoteParticipantId, JSON.parse(event.data));
      } catch (error) {
        console.warn('Mensaje del canal de datos no válido', event.data);
      }
    });
  }

  sendDataTo(remoteParticipantId, message) {
    const peerSession = this.peerSessionsById.get(remoteParticipantId);
    if (peerSession && peerSession.dataChannel && peerSession.dataChannel.readyState === 'open') {
      peerSession.dataChannel.send(JSON.stringify(message));
    }
  }

  broadcastData(message) {
    for (const remoteParticipantId of this.peerSessionsById.keys()) {
      this.sendDataTo(remoteParticipantId, message);
    }
  }

  // replaceTrack swaps what an existing RTP sender transmits without a new offer/answer exchange
  async replaceOutgoingVideoTrack(videoTrack) {
    const replacements = this.getPeerSessions().map(({peerConnection, remoteParticipantId}) => {
      const videoTransceiver = peerConnection.getTransceivers().find(transceiver => transceiver.receiver.track.kind === 'video');
      if (!videoTransceiver) {
        return Promise.resolve();
      }
      console.log(`[${shortId(remoteParticipantId)}] replaceTrack (${videoTrack ? videoTrack.label : 'sin vídeo'})`);
      return videoTransceiver.sender.replaceTrack(videoTrack);
    });
    await Promise.all(replacements);
  }

  closePeerSession(remoteParticipantId) {
    const peerSession = this.peerSessionsById.get(remoteParticipantId);
    if (!peerSession) {
      return;
    }
    peerSession.peerConnection.close();
    this.peerSessionsById.delete(remoteParticipantId);
    console.log(`[${shortId(remoteParticipantId)}] RTCPeerConnection cerrada`);
  }

  closeAll() {
    for (const remoteParticipantId of Array.from(this.peerSessionsById.keys())) {
      this.closePeerSession(remoteParticipantId);
    }
  }
}
