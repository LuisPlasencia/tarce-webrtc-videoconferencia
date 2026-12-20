const KEEPALIVE_INTERVAL_MS = 60000;

export function buildSignalingUrl(pageLocation) {
  const webSocketProtocol = pageLocation.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${webSocketProtocol}//${pageLocation.host}/ws`;
}

export class SignalingClient {
  constructor(serverUrl) {
    this.serverUrl = serverUrl;
    this.socket = null;
    this.keepaliveTimer = null;
    this.handlersByMessageType = new Map();
  }

  on(messageType, handler) {
    this.handlersByMessageType.set(messageType, handler);
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = new WebSocket(this.serverUrl);
      this.socket.addEventListener('open', () => {
        // Render's free plan stops the server after 15 minutes without inbound messages
        this.keepaliveTimer = setInterval(() => this.send({type: 'keepalive'}), KEEPALIVE_INTERVAL_MS);
        resolve();
      }, {once: true});
      this.socket.addEventListener('error', () => reject(new Error('No se pudo conectar con el servidor de señalización')), {once: true});
      this.socket.addEventListener('message', event => this.dispatchMessage(event.data));
      this.socket.addEventListener('close', () => {
        clearInterval(this.keepaliveTimer);
        const disconnectedHandler = this.handlersByMessageType.get('disconnected');
        if (disconnectedHandler) {
          disconnectedHandler();
        }
      });
    });
  }

  dispatchMessage(rawMessage) {
    let message;
    try {
      message = JSON.parse(rawMessage);
    } catch (error) {
      console.warn('Mensaje de señalización no válido', rawMessage);
      return;
    }
    const handler = this.handlersByMessageType.get(message.type);
    if (handler) {
      handler(message);
    }
  }

  send(message) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  joinRoom(roomName, displayName) {
    this.send({type: 'join', roomName, displayName});
  }

  sendSignal(targetId, payload) {
    this.send({type: 'signal', targetId, payload});
  }

  close() {
    this.handlersByMessageType.delete('disconnected');
    if (this.socket) {
      this.socket.close();
    }
  }
}
