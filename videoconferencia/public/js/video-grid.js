const CONNECTION_STATE_LABELS = {
  new: 'Conectando',
  connecting: 'Conectando',
  connected: 'Conectado',
  disconnected: 'Inestable',
  failed: 'Sin conexión',
  closed: 'Cerrada',
};

function getInitial(displayName) {
  return displayName.trim().charAt(0).toUpperCase() || '?';
}

export class VideoGrid {
  constructor(gridElement) {
    this.gridElement = gridElement;
    this.tilesByParticipantId = new Map();
  }

  createTile(participantId, displayName, isLocal) {
    const tileElement = document.createElement('figure');
    tileElement.className = 'video-tile';
    tileElement.dataset.participantId = participantId;

    const videoElement = document.createElement('video');
    videoElement.autoplay = true;
    videoElement.playsInline = true;
    videoElement.muted = isLocal;

    const avatarElement = document.createElement('div');
    avatarElement.className = 'tile-avatar';
    avatarElement.textContent = getInitial(displayName);

    const captionElement = document.createElement('figcaption');
    captionElement.className = 'tile-caption';
    const nameElement = document.createElement('span');
    nameElement.className = 'tile-name';
    nameElement.textContent = isLocal ? `${displayName} (tú)` : displayName;
    const statusElement = document.createElement('span');
    statusElement.className = 'tile-status';
    captionElement.append(nameElement, statusElement);

    tileElement.append(videoElement, avatarElement, captionElement);
    this.gridElement.append(tileElement);

    const tile = {tileElement, videoElement, statusElement};
    this.tilesByParticipantId.set(participantId, tile);
    this.updateLayout();
    return tile;
  }

  addLocalTile(localStream, displayName) {
    const tile = this.createTile('local', displayName, true);
    tile.tileElement.classList.add('is-local', 'is-mirrored');
    this.showStream(tile, localStream);
  }

  ensureRemoteTile(participantId, displayName) {
    const existingTile = this.tilesByParticipantId.get(participantId);
    if (existingTile) {
      return existingTile;
    }
    const tile = this.createTile(participantId, displayName, false);
    this.setConnectionState(participantId, 'new');
    return tile;
  }

  showStream(tile, stream) {
    tile.videoElement.srcObject = stream;
    tile.tileElement.classList.toggle('has-video', stream.getVideoTracks().length > 0);
  }

  attachRemoteStream(participantId, remoteStream) {
    const tile = this.tilesByParticipantId.get(participantId);
    if (tile && tile.videoElement.srcObject !== remoteStream) {
      this.showStream(tile, remoteStream);
    } else if (tile) {
      tile.tileElement.classList.toggle('has-video', remoteStream.getVideoTracks().length > 0);
    }
  }

  setConnectionState(participantId, connectionState) {
    const tile = this.tilesByParticipantId.get(participantId);
    if (!tile) {
      return;
    }
    tile.statusElement.textContent = CONNECTION_STATE_LABELS[connectionState] || connectionState;
    tile.tileElement.dataset.connectionState = connectionState;
  }

  removeTile(participantId) {
    const tile = this.tilesByParticipantId.get(participantId);
    if (!tile) {
      return;
    }
    tile.videoElement.srcObject = null;
    tile.tileElement.remove();
    this.tilesByParticipantId.delete(participantId);
    this.updateLayout();
  }

  updateLayout() {
    this.gridElement.dataset.tileCount = String(this.tilesByParticipantId.size);
  }
}
