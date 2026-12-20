'use strict';

const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const express = require('express');

const {RoomRegistry} = require('./server/room-registry');
const {attachSignalingServer} = require('./server/signaling-server');
const {buildIceServers} = require('./server/ice-config');

const DEFAULT_PORT = 3000;

function createWebServer(requestHandler, environment) {
  // Local HTTPS is only needed to test across LAN machines without Render: getUserMedia requires a secure context
  if (environment.HTTPS_KEY_PATH && environment.HTTPS_CERT_PATH) {
    const tlsOptions = {
      key: fs.readFileSync(environment.HTTPS_KEY_PATH),
      cert: fs.readFileSync(environment.HTTPS_CERT_PATH),
    };
    return {server: https.createServer(tlsOptions, requestHandler), protocol: 'https'};
  }
  return {server: http.createServer(requestHandler), protocol: 'http'};
}

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.get('/config', (request, response) => {
  response.json({iceServers: buildIceServers(process.env)});
});

const {server, protocol} = createWebServer(app, process.env);
attachSignalingServer(server, new RoomRegistry());

const port = Number(process.env.PORT) || DEFAULT_PORT;
server.listen(port, () => {
  console.log(`Videoconferencia disponible en ${protocol}://localhost:${port}`);
});
