'use strict';

const DEFAULT_MAX_PARTICIPANTS_PER_ROOM = 6;

class RoomRegistry {
  constructor(maxParticipantsPerRoom = DEFAULT_MAX_PARTICIPANTS_PER_ROOM) {
    this.maxParticipantsPerRoom = maxParticipantsPerRoom;
    this.participantsByRoomName = new Map();
  }

  isFull(roomName) {
    const participants = this.participantsByRoomName.get(roomName);
    return participants !== undefined && participants.size >= this.maxParticipantsPerRoom;
  }

  addParticipant(roomName, participant) {
    if (!this.participantsByRoomName.has(roomName)) {
      this.participantsByRoomName.set(roomName, new Map());
    }
    this.participantsByRoomName.get(roomName).set(participant.participantId, participant);
  }

  removeParticipant(roomName, participantId) {
    const participants = this.participantsByRoomName.get(roomName);
    if (!participants) {
      return;
    }
    participants.delete(participantId);
    if (participants.size === 0) {
      this.participantsByRoomName.delete(roomName);
    }
  }

  getParticipant(roomName, participantId) {
    const participants = this.participantsByRoomName.get(roomName);
    return participants ? participants.get(participantId) : undefined;
  }

  getParticipants(roomName) {
    const participants = this.participantsByRoomName.get(roomName);
    return participants ? Array.from(participants.values()) : [];
  }
}

module.exports = {RoomRegistry};
