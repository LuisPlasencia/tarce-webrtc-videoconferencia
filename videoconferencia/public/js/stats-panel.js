const CANDIDATE_TYPE_LABELS = {
  host: 'host (red local)',
  srflx: 'srflx (IP pública vía STUN)',
  prflx: 'prflx (descubierto en la conexión)',
  relay: 'relay (servidor TURN)',
};

const QUALITY_LIMITATION_LABELS = {
  none: 'ninguna',
  bandwidth: 'ancho de banda',
  cpu: 'CPU',
  other: 'otra',
};

function formatCandidate(candidate) {
  if (!candidate) {
    return '—';
  }
  const typeLabel = CANDIDATE_TYPE_LABELS[candidate.candidateType] || candidate.candidateType;
  return `${typeLabel} · ${candidate.address}:${candidate.port} (${candidate.protocol})`;
}

function formatVideo(videoSummary) {
  if (!videoSummary) {
    return '—';
  }
  const parts = [];
  if (videoSummary.kilobitsPerSecond !== null) {
    parts.push(`${Math.round(videoSummary.kilobitsPerSecond)} kbps`);
  }
  if (videoSummary.resolution) {
    parts.push(videoSummary.resolution);
  }
  if (videoSummary.framesPerSecond !== null) {
    parts.push(`${Math.round(videoSummary.framesPerSecond)} fps`);
  }
  if (videoSummary.codecName) {
    parts.push(videoSummary.codecName);
  }
  return parts.length > 0 ? parts.join(' · ') : '—';
}

function createStatsRow(label, value) {
  const termElement = document.createElement('dt');
  termElement.textContent = label;
  const valueElement = document.createElement('dd');
  valueElement.textContent = value;
  return [termElement, valueElement];
}

export class StatsPanel {
  constructor({panelElement, contentElement, getDisplayName}) {
    this.panelElement = panelElement;
    this.contentElement = contentElement;
    this.getDisplayName = getDisplayName;
  }

  isVisible() {
    return !this.panelElement.hidden;
  }

  setVisible(isVisible) {
    this.panelElement.hidden = !isVisible;
  }

  render(peerSummaries) {
    if (peerSummaries.length === 0) {
      const emptyElement = document.createElement('p');
      emptyElement.className = 'empty-state';
      emptyElement.textContent = 'Todavía no hay nadie más en la sala.';
      this.contentElement.replaceChildren(emptyElement);
      return;
    }

    const cardElements = peerSummaries.map(peerSummary => {
      const cardElement = document.createElement('article');
      cardElement.className = 'stats-card';
      const titleElement = document.createElement('h3');
      titleElement.textContent = this.getDisplayName(peerSummary.remoteParticipantId);
      const detailsElement = document.createElement('dl');
      const outgoingVideo = peerSummary.outgoingVideo;
      const roundTripTime = peerSummary.roundTripTimeMilliseconds;

      detailsElement.append(
          ...createStatsRow('Estado', peerSummary.connectionState),
          ...createStatsRow('Candidato local', formatCandidate(peerSummary.localCandidate)),
          ...createStatsRow('Candidato remoto', formatCandidate(peerSummary.remoteCandidate)),
          ...createStatsRow('RTT', roundTripTime === null ? '—' : `${roundTripTime.toFixed(1)} ms`),
          ...createStatsRow('Vídeo enviado', formatVideo(outgoingVideo)),
          ...createStatsRow('Limitación', outgoingVideo && outgoingVideo.qualityLimitationReason ?
            QUALITY_LIMITATION_LABELS[outgoingVideo.qualityLimitationReason] || outgoingVideo.qualityLimitationReason : '—'),
          ...createStatsRow('Vídeo recibido', formatVideo(peerSummary.incomingVideo)),
          ...createStatsRow('Paquetes perdidos', peerSummary.incomingVideo ? String(peerSummary.incomingVideo.packetsLost) : '—'),
          ...createStatsRow('Códec de audio', peerSummary.audioCodec || '—'),
      );
      cardElement.append(titleElement, detailsElement);
      return cardElement;
    });
    this.contentElement.replaceChildren(...cardElements);
  }
}
