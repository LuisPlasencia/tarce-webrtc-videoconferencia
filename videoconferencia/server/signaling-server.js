'use strict';

const crypto = require('crypto');
const {WebSocketServer, WebSocket} = require('ws');

const SIGNALING_PATH = '/ws';
const MAX_MESSAGE_BYTES = 64 * 1024;
const HEARTBEAT_INTERVAL_MS = 30000;
const ROOM_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;
const MAX_DISPLAY_NAME_LENGTH = 40;

function sendJson(socket, message) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

function parseMessage(rawData) {
  try {
    const message = JSON.parse(rawData.toString());
    return message !== null && typeof message === 'object' ? message : null;
  } catch (error) {
    return null;
  }
}

function sanitizeDisplayName(displayName) {
  const trimmedName = typeof displayName === 'string' ? displayName.trim() : '';
  return trimmedName.slice(0, MAX_DISPLAY_NAME_LENGTH) || 'Invitado';
}

function broadcastToRoom(roomRegistry, roomName, message, excludedParticipantId) {
  for (const participant of roomRegistry.getParticipants(roomName)) {
    if (participant.participantId !== excludedParticipantId) {
      sendJson(participant.socket, message);
    }
  }
}

function handleJoin(connection, message, roomRegistry) {
  if (connection.participantId) {
    return;
  }
  const roomName = message.roomName;
  if (typeof roomName !== 'string' || !ROOM_NAME_PATTERN.test(roomName)) {
    sendJson(connection.socket, {type: 'error', reason: 'invalid-room-name'});
    return;
  }
  if (roomRegistry.isFull(roomName)) {
    sendJson(connection.socket, {type: 'room-full', maxParticipants: roomRegistry.maxParticipantsPerRoom});
    return;
  }

  const participantId = crypto.randomUUID();
  const displayName = sanitizeDisplayName(message.displayName);
  const existingParticipants = roomRegistry.getParticipants(roomName)
      .map(participant => ({participantId: participant.participantId, displayName: participant.displayName}));

  roomRegistry.addParticipant(roomName, {participantId, displayName, socket: connection.socket});
  connection.participantId = participantId;
  connection.roomName = roomName;

  sendJson(connection.socket, {type: 'joined', participantId, participants: existingParticipants});
  broadcastToRoom(roomRegistry, roomName, {type: 'participant-joined', participantId, displayName}, participantId);
  console.log(`[${roomName}] ${displayName} se une (${roomRegistry.getParticipants(roomName).length} participantes)`);
}

function handleSignal(connection, message, roomRegistry) {
  if (!connection.participantId || typeof message.payload !== 'object' || message.payload === null) {
    return;
  }
  const targetParticipant = roomRegistry.getParticipant(connection.roomName, message.targetId);
  if (targetParticipant) {
    sendJson(targetParticipant.socket, {type: 'signal', senderId: connection.participantId, payload: message.payload});
  }
}

function handleDisconnect(connection, roomRegistry) {
  if (!connection.participantId) {
    return;
  }
  roomRegistry.removeParticipant(connection.roomName, connection.participantId);
  broadcastToRoom(roomRegistry, connection.roomName, {type: 'participant-left', participantId: connection.participantId});
  console.log(`[${connection.roomName}] participante ${connection.participantId} sale`);
}

function handleConnection(socket, roomRegistry) {
  const connection = {socket, participantId: null, roomName: null};
  socket.isAlive = true;
  socket.on('pong', () => {
    socket.isAlive = true;
  });

  socket.on('message', rawData => {
    const message = parseMessage(rawData);
    if (!message) {
      return;
    }
    switch (message.type) {
      case 'join':
        handleJoin(connection, message, roomRegistry);
        break;
      case 'signal':
        handleSignal(connection, message, roomRegistry);
        break;
      case 'keepalive':
        break;
      default:
        sendJson(socket, {type: 'error', reason: 'unknown-message-type'});
    }
  });

  socket.on('close', () => handleDisconnect(connection, roomRegistry));
}

function startHeartbeat(webSocketServer) {
  const heartbeatTimer = setInterval(() => {
    for (const socket of webSocketServer.clients) {
      if (!socket.isAlive) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, HEARTBEAT_INTERVAL_MS);
  webSocketServer.on('close', () => clearInterval(heartbeatTimer));
}

function attachSignalingServer(httpServer, roomRegistry) {
  const webSocketServer = new WebSocketServer({server: httpServer, path: SIGNALING_PATH, maxPayload: MAX_MESSAGE_BYTES});
  webSocketServer.on('connection', socket => handleConnection(socket, roomRegistry));
  startHeartbeat(webSocketServer);
  return webSocketServer;
}

module.exports = {attachSignalingServer};
