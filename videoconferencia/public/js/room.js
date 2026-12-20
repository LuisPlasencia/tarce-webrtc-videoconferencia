/*
 *  Copyright (c) 2015 The WebRTC project authors. All Rights Reserved.
 *
 *  Use of this source code is governed by a BSD-style license
 *  that can be found in the LICENSE file in the root of the source
 *  tree.
 */

import {SignalingClient, buildSignalingUrl} from './signaling-client.js';
import {MediaManager} from './media-manager.js';
import {PeerConnectionManager} from './peer-connection-manager.js';
import {VideoGrid} from './video-grid.js';
import {ControlsBar} from './controls-bar.js';
import {ChatPanel} from './chat-panel.js';
import {StatsMonitor} from './stats-monitor.js';
import {StatsPanel} from './stats-panel.js';

const ROOM_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;
const FALLBACK_ICE_SERVERS = [{urls: 'stun:stun.l.google.com:19302'}];

const roomNameElement = document.getElementById('roomName');
const copyLinkButton = document.getElementById('copyLinkButton');
const roomNoticeElement = document.getElementById('roomNotice');
const hangupButton = document.getElementById('hangupButton');

const pageParameters = new URLSearchParams(window.location.search);
const roomName = pageParameters.get('room') || '';
const displayName = (pageParameters.get('name') || '').trim() || 'Invitado';

const mediaManager = new MediaManager();
const videoGrid = new VideoGrid(document.getElementById('videoGrid'));
const controlsBar = new ControlsBar({
  microphone: document.getElementById('microphoneButton'),
  camera: document.getElementById('cameraButton'),
  screenShare: document.getElementById('screenShareButton'),
  chat: document.getElementById('chatButton'),
  stats: document.getElementById('statsButton'),
});
const chatPanel = new ChatPanel({
  panelElement: document.getElementById('chatPanel'),
  messageListElement: document.getElementById('chatMessages'),
  formElement: document.getElementById('chatForm'),
  inputElement: document.getElementById('chatInput'),
  onSendMessage: sendChatMessage,
});
const statsPanel = new StatsPanel({
  panelElement: document.getElementById('statsPanel'),
  contentElement: document.getElementById('statsContent'),
  getDisplayName: participantId => remoteDisplayNames.get(participantId) || 'Participante',
});
const remoteDisplayNames = new Map();
let signalingClient;
let peerConnectionManager;
let statsMonitor;
let unreadChatMessages = 0;

function showNotice(message, severity = 'info') {
  roomNoticeElement.textContent = message;
  roomNoticeElement.dataset.severity = severity;
  roomNoticeElement.hidden = !message;
}

async function loadIceServers() {
  try {
    const response = await fetch('config');
    const configuration = await response.json();
    return configuration.iceServers;
  } catch (error) {
    console.warn('No se pudo leer /config, se usa el STUN por defecto', error);
    return FALLBACK_ICE_SERVERS;
  }
}

function addRemoteParticipant(participantId, remoteDisplayName) {
  remoteDisplayNames.set(participantId, remoteDisplayName);
  videoGrid.ensureRemoteTile(participantId, remoteDisplayName);
}

function removeRemoteParticipant(participantId) {
  const remoteDisplayName = remoteDisplayNames.get(participantId);
  peerConnectionManager.closePeerSession(participantId);
  statsMonitor.forget(participantId);
  videoGrid.removeTile(participantId);
  remoteDisplayNames.delete(participantId);
  if (remoteDisplayName) {
    chatPanel.appendNotice(`${remoteDisplayName} ha salido de la sala`);
  }
}

function refreshChatButton() {
  controlsBar.setLabel('chat', unreadChatMessages > 0 ? `Chat (${unreadChatMessages})` : 'Chat');
  controlsBar.setHighlighted('chat', chatPanel.isVisible());
}

function setStatsPanelVisible(isVisible) {
  statsPanel.setVisible(isVisible);
  controlsBar.setHighlighted('stats', isVisible);
  if (isVisible) {
    statsMonitor.start();
  } else {
    statsMonitor.stop();
  }
}

function toggleChatPanel() {
  const willShowChat = !chatPanel.isVisible();
  if (willShowChat) {
    setStatsPanelVisible(false);
    unreadChatMessages = 0;
  }
  chatPanel.setVisible(willShowChat);
  refreshChatButton();
}

function toggleStatsPanel() {
  const willShowStats = !statsPanel.isVisible();
  if (willShowStats) {
    chatPanel.setVisible(false);
    refreshChatButton();
  }
  setStatsPanelVisible(willShowStats);
}

function sendChatMessage(messageText) {
  const chatMessage = {kind: 'chat', authorName: displayName, text: messageText, sentAt: Date.now()};
  peerConnectionManager.broadcastData(chatMessage);
  chatPanel.appendMessage({...chatMessage, isOwnMessage: true});
}

function receiveChatMessage(participantId, message) {
  chatPanel.appendMessage({
    authorName: remoteDisplayNames.get(participantId) || 'Participante',
    text: String(message.text),
    sentAt: Number(message.sentAt) || Date.now(),
    isOwnMessage: false,
  });
  if (!chatPanel.isVisible()) {
    unreadChatMessages += 1;
    refreshChatButton();
  }
}

function getLocalMediaState() {
  const isSharingScreen = mediaManager.isSharingScreen();
  return {
    kind: 'media-state',
    audioEnabled: mediaManager.isMicrophoneEnabled(),
    videoEnabled: isSharingScreen || mediaManager.isCameraEnabled(),
    isSharingScreen,
  };
}

function refreshLocalMediaState() {
  const localMediaState = getLocalMediaState();
  videoGrid.setMediaState('local', localMediaState);
  controlsBar.setToggle('microphone', {isActive: localMediaState.audioEnabled, activeLabel: 'Silenciar micro', inactiveLabel: 'Activar micro'});
  controlsBar.setToggle('camera', {isActive: mediaManager.isCameraEnabled(), activeLabel: 'Apagar cámara', inactiveLabel: 'Encender cámara'});
  controlsBar.setLabel('screenShare', localMediaState.isSharingScreen ? 'Dejar de compartir' : 'Compartir pantalla');
  controlsBar.setHighlighted('screenShare', localMediaState.isSharingScreen);
  if (peerConnectionManager) {
    peerConnectionManager.broadcastData(localMediaState);
  }
}

function toggleMicrophone() {
  mediaManager.setMicrophoneEnabled(!mediaManager.isMicrophoneEnabled());
  refreshLocalMediaState();
}

function toggleCamera() {
  mediaManager.setCameraEnabled(!mediaManager.isCameraEnabled());
  refreshLocalMediaState();
}

async function startScreenShare() {
  let screenVideoTrack;
  try {
    screenVideoTrack = await mediaManager.startScreenShare(stopScreenShare);
  } catch (error) {
    if (error.name !== 'NotAllowedError') {
      showNotice(`No se pudo compartir la pantalla (${error.name}).`, 'error');
    }
    return;
  }
  await peerConnectionManager.replaceOutgoingVideoTrack(screenVideoTrack);
  videoGrid.showLocalVideoTrack(screenVideoTrack, true);
  refreshLocalMediaState();
}

async function stopScreenShare() {
  if (!mediaManager.isSharingScreen()) {
    return;
  }
  mediaManager.stopScreenShare();
  await peerConnectionManager.replaceOutgoingVideoTrack(mediaManager.cameraVideoTrack);
  videoGrid.showLocalVideoTrack(mediaManager.cameraVideoTrack, false);
  refreshLocalMediaState();
}

function toggleScreenShare() {
  if (mediaManager.isSharingScreen()) {
    stopScreenShare();
  } else {
    startScreenShare();
  }
}

function handleDataMessage(participantId, message) {
  switch (message.kind) {
    case 'media-state':
      videoGrid.setMediaState(participantId, {
        audioEnabled: Boolean(message.audioEnabled),
        videoEnabled: Boolean(message.videoEnabled),
        isSharingScreen: Boolean(message.isSharingScreen),
      });
      break;
    case 'chat':
      receiveChatMessage(participantId, message);
      break;
    default:
      console.warn('Tipo de mensaje del canal de datos desconocido', message.kind);
  }
}

function registerPeerConnectionEvents() {
  peerConnectionManager.on('remoteStream', (participantId, remoteStream) => {
    videoGrid.attachRemoteStream(participantId, remoteStream);
  });
  peerConnectionManager.on('connectionStateChange', (participantId, connectionState) => {
    videoGrid.setConnectionState(participantId, connectionState);
  });
  peerConnectionManager.on('dataChannelOpen', participantId => {
    peerConnectionManager.sendDataTo(participantId, getLocalMediaState());
  });
  peerConnectionManager.on('dataMessage', handleDataMessage);
}

function registerSignalingEvents() {
  signalingClient.on('joined', message => {
    console.log(`Unido a la sala ${roomName} con ${message.participants.length} participante(s) previos`);
    // The newcomer always sends the offers, so two peers never negotiate against each other at the same time
    for (const participant of message.participants) {
      addRemoteParticipant(participant.participantId, participant.displayName);
      peerConnectionManager.startCallWith(participant.participantId)
          .catch(error => console.error('Error al iniciar la llamada', error));
    }
  });
  signalingClient.on('participant-joined', message => {
    addRemoteParticipant(message.participantId, message.displayName);
    chatPanel.appendNotice(`${message.displayName} se ha unido a la sala`);
  });
  signalingClient.on('signal', message => {
    peerConnectionManager.handleSignal(message.senderId, message.payload);
  });
  signalingClient.on('participant-left', message => {
    removeRemoteParticipant(message.participantId);
  });
  signalingClient.on('room-full', message => {
    showNotice(`La sala está llena (máximo ${message.maxParticipants} participantes).`, 'error');
  });
  signalingClient.on('disconnected', () => {
    showNotice('Se ha perdido la conexión con el servidor de señalización. Las llamadas ya establecidas continúan, pero no se podrán unir nuevos participantes.', 'error');
  });
}

function hangup() {
  statsMonitor.stop();
  peerConnectionManager.closeAll();
  mediaManager.stopCapture();
  signalingClient.close();
  window.location.href = 'index.html';
}

async function copyRoomLink() {
  const roomLink = new URL(`index.html?room=${encodeURIComponent(roomName)}`, window.location.href).href;
  try {
    await navigator.clipboard.writeText(roomLink);
    copyLinkButton.textContent = 'Enlace copiado';
  } catch (error) {
    window.prompt('Copia el enlace de la sala:', roomLink);
  }
}

async function start() {
  if (!ROOM_NAME_PATTERN.test(roomName)) {
    window.location.href = 'index.html';
    return;
  }
  roomNameElement.textContent = roomName;
  document.title = `Sala ${roomName} · Videoconferencia WebRTC`;

  // Capture before creating any RTCPeerConnection: with camera permission Chrome exposes real host IPs instead of mDNS names
  const {captureError} = await mediaManager.startCapture();
  if (captureError) {
    showNotice(`No se pudo acceder a la cámara ni al micrófono (${captureError.name}). Entras solo como espectador.`, 'error');
  }
  videoGrid.addLocalTile(mediaManager.localStream, displayName);
  controlsBar.setEnabled('microphone', mediaManager.hasMicrophone());
  controlsBar.setEnabled('camera', mediaManager.hasCamera());
  controlsBar.setEnabled('screenShare', mediaManager.canShareScreen());
  refreshLocalMediaState();

  const iceServers = await loadIceServers();
  signalingClient = new SignalingClient(buildSignalingUrl(window.location));
  peerConnectionManager = new PeerConnectionManager({iceServers, signalingClient, mediaManager});
  statsMonitor = new StatsMonitor(peerConnectionManager, peerSummaries => statsPanel.render(peerSummaries));
  registerPeerConnectionEvents();
  registerSignalingEvents();

  try {
    await signalingClient.connect();
  } catch (error) {
    showNotice(error.message, 'error');
    return;
  }
  signalingClient.joinRoom(roomName, displayName);

  // Exposed for inspection from the browser console, as in the original pc1 sample
  window.peerConnectionManager = peerConnectionManager;
  window.localStream = mediaManager.localStream;
}

copyLinkButton.addEventListener('click', copyRoomLink);
controlsBar.onClick('microphone', toggleMicrophone);
controlsBar.onClick('camera', toggleCamera);
controlsBar.onClick('screenShare', toggleScreenShare);
controlsBar.onClick('chat', toggleChatPanel);
controlsBar.onClick('stats', toggleStatsPanel);
hangupButton.addEventListener('click', hangup);
window.addEventListener('pagehide', () => {
  if (peerConnectionManager) {
    peerConnectionManager.closeAll();
  }
});

start();
