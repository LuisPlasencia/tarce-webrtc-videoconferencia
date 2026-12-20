'use strict';

const DEFAULT_STUN_URL = 'stun:stun.l.google.com:19302';

function buildIceServers(environment) {
  const iceServers = [{urls: DEFAULT_STUN_URL}];
  if (environment.TURN_URL) {
    iceServers.push({
      urls: environment.TURN_URL.split(',').map(turnUrl => turnUrl.trim()),
      username: environment.TURN_USERNAME,
      credential: environment.TURN_CREDENTIAL,
    });
  }
  return iceServers;
}

module.exports = {buildIceServers};
