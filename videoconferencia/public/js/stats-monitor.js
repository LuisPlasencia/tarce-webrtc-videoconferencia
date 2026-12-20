const STATS_INTERVAL_MS = 1000;

function calculateKilobitsPerSecond(currentReport, previousReport, byteCountField) {
  if (!previousReport) {
    return null;
  }
  const elapsedMilliseconds = currentReport.timestamp - previousReport.timestamp;
  if (elapsedMilliseconds <= 0) {
    return null;
  }
  return 8 * (currentReport[byteCountField] - previousReport[byteCountField]) / elapsedMilliseconds;
}

function findSelectedCandidatePair(statsReport) {
  let selectedCandidatePair = null;
  statsReport.forEach(report => {
    if (report.type === 'transport' && report.selectedCandidatePairId) {
      selectedCandidatePair = statsReport.get(report.selectedCandidatePairId);
    }
  });
  if (!selectedCandidatePair) {
    statsReport.forEach(report => {
      if (report.type === 'candidate-pair' && (report.nominated || report.selected) && report.state === 'succeeded') {
        selectedCandidatePair = report;
      }
    });
  }
  return selectedCandidatePair;
}

function describeCandidate(candidateReport) {
  if (!candidateReport) {
    return null;
  }
  return {
    candidateType: candidateReport.candidateType,
    address: candidateReport.address || candidateReport.ip,
    port: candidateReport.port,
    protocol: candidateReport.protocol,
  };
}

function getCodecName(statsReport, codecId) {
  const codecReport = codecId ? statsReport.get(codecId) : null;
  return codecReport ? codecReport.mimeType.replace(/^(audio|video)\//, '') : null;
}

function formatResolution(rtpReport) {
  return rtpReport.frameWidth ? `${rtpReport.frameWidth}×${rtpReport.frameHeight}` : null;
}

export class StatsMonitor {
  constructor(peerConnectionManager, onStatsCollected) {
    this.peerConnectionManager = peerConnectionManager;
    this.onStatsCollected = onStatsCollected;
    this.previousReportsByParticipantId = new Map();
    this.collectionTimer = null;
  }

  start() {
    if (this.collectionTimer) {
      return;
    }
    this.collectionTimer = setInterval(() => this.collectAll(), STATS_INTERVAL_MS);
    this.collectAll();
  }

  stop() {
    clearInterval(this.collectionTimer);
    this.collectionTimer = null;
  }

  forget(remoteParticipantId) {
    this.previousReportsByParticipantId.delete(remoteParticipantId);
  }

  async collectAll() {
    const peerSessions = this.peerConnectionManager.getPeerSessions();
    const peerSummaries = await Promise.all(peerSessions.map(peerSession => this.collectPeerStats(peerSession)));
    this.onStatsCollected(peerSummaries);
  }

  async collectPeerStats({remoteParticipantId, peerConnection}) {
    const statsReport = await peerConnection.getStats();
    const previousReports = this.previousReportsByParticipantId.get(remoteParticipantId) || new Map();
    const peerSummary = {
      remoteParticipantId,
      connectionState: peerConnection.connectionState,
      outgoingVideo: null,
      incomingVideo: null,
      audioCodec: null,
      roundTripTimeMilliseconds: null,
      localCandidate: null,
      remoteCandidate: null,
    };

    statsReport.forEach(report => {
      if (report.type === 'outbound-rtp' && report.kind === 'video') {
        peerSummary.outgoingVideo = {
          kilobitsPerSecond: calculateKilobitsPerSecond(report, previousReports.get(report.id), 'bytesSent'),
          resolution: formatResolution(report),
          framesPerSecond: report.framesPerSecond ?? null,
          codecName: getCodecName(statsReport, report.codecId),
          qualityLimitationReason: report.qualityLimitationReason ?? null,
        };
      } else if (report.type === 'inbound-rtp' && report.kind === 'video') {
        peerSummary.incomingVideo = {
          kilobitsPerSecond: calculateKilobitsPerSecond(report, previousReports.get(report.id), 'bytesReceived'),
          resolution: formatResolution(report),
          framesPerSecond: report.framesPerSecond ?? null,
          codecName: getCodecName(statsReport, report.codecId),
          packetsLost: report.packetsLost ?? 0,
        };
      } else if (report.type === 'inbound-rtp' && report.kind === 'audio') {
        peerSummary.audioCodec = getCodecName(statsReport, report.codecId);
      }
    });

    const selectedCandidatePair = findSelectedCandidatePair(statsReport);
    if (selectedCandidatePair) {
      if (selectedCandidatePair.currentRoundTripTime !== undefined) {
        peerSummary.roundTripTimeMilliseconds = selectedCandidatePair.currentRoundTripTime * 1000;
      }
      peerSummary.localCandidate = describeCandidate(statsReport.get(selectedCandidatePair.localCandidateId));
      peerSummary.remoteCandidate = describeCandidate(statsReport.get(selectedCandidatePair.remoteCandidateId));
    }

    this.previousReportsByParticipantId.set(remoteParticipantId, new Map(statsReport));
    return peerSummary;
  }
}
