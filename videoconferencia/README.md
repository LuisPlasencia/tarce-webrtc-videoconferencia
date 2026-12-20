# Videoconferencia WebRTC · Laboratorio 3 (TARCE)

Videoconferencia P2P multiusuario construida a partir del ejemplo
[`peerconnection/pc1`](https://github.com/webrtc/samples/tree/gh-pages/src/content/peerconnection/pc1)
de webrtc/samples. Cada participante mantiene una `RTCPeerConnection` con cada uno de los demás
(malla P2P). Un pequeño servidor Node.js solo hace de señalización: el audio, el vídeo y el chat
viajan directamente entre navegadores, cifrados con DTLS-SRTP.

## Funcionalidades

| Funcionalidad | Fichero | API de WebRTC |
|---|---|---|
| Captura de cámara y micrófono | `public/js/media-manager.js` → `startCapture` | `getUserMedia()` |
| Señalización por salas | `server/signaling-server.js`, `public/js/signaling-client.js` | WebSocket (no forma parte de WebRTC) |
| Conexión con cada participante | `public/js/peer-connection-manager.js` → `startCallWith`, `processSignal` | `RTCPeerConnection`, `createOffer`, `createAnswer`, `setLocalDescription`, `setRemoteDescription`, `addIceCandidate`, evento `track` |
| Silenciar micrófono / apagar cámara | `public/js/media-manager.js` → `setMicrophoneEnabled`, `setCameraEnabled` | `MediaStreamTrack.enabled` |
| Compartir pantalla | `media-manager.js` → `startScreenShare`; `peer-connection-manager.js` → `replaceOutgoingVideoTrack` | `getDisplayMedia()`, `RTCRtpSender.replaceTrack()` |
| Chat y estado de micro/cámara | `peer-connection-manager.js` → `attachDataChannel`, `broadcastData`; `public/js/chat-panel.js` | `createDataChannel()`, evento `datachannel` |
| Estadísticas en tiempo real | `public/js/stats-monitor.js` → `collectPeerStats` | `getStats()` |
| Colgar | `public/js/room.js` → `hangup` | `RTCPeerConnection.close()`, `MediaStreamTrack.stop()` |

## Ejecutar en local

```bash
npm install
npm start
```

Abre `http://localhost:3000` en varias pestañas y entra en la misma sala.

### Probar entre equipos de la misma red local sin Render

Fuera de `localhost`, el navegador solo permite `getUserMedia()` con HTTPS. Genera un certificado
(por ejemplo con [mkcert](https://github.com/FiloSottile/mkcert)) y arranca el servidor con:

```bash
HTTPS_KEY_PATH=clave.pem HTTPS_CERT_PATH=certificado.pem npm start
```

Los demás equipos entran por `https://<IP-del-servidor>:3000`.

## Despliegue en Render

El fichero `render.yaml` de la raíz del repositorio define el servicio (Blueprint). Si se crea a
mano: *New → Web Service*, *Root Directory* `videoconferencia`, *Build Command* `npm install`,
*Start Command* `npm start`. Render sirve la aplicación por HTTPS y la señalización por WSS.

En el plan gratuito el servicio se detiene tras 15 minutos sin tráfico y tarda alrededor de un
minuto en volver a arrancar.

### Servidor TURN (opcional)

Por defecto solo se usa el STUN público de Google. Para conectar equipos de redes distintas con
cortafuegos restrictivos se puede añadir un TURN con las variables de entorno `TURN_URL`
(admite varias URL separadas por comas), `TURN_USERNAME` y `TURN_CREDENTIAL`.

## Limitaciones

- La malla P2P escala bien hasta 4 o 5 participantes (máximo 6 por sala): cada uno envía su vídeo
  una vez por cada participante.
- Compartir pantalla requiere haber entrado con cámara, porque reutiliza el emisor de vídeo ya negociado.
