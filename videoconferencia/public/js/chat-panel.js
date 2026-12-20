const MAX_MESSAGE_LENGTH = 500;

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
}

export class ChatPanel {
  constructor({panelElement, messageListElement, formElement, inputElement, onSendMessage}) {
    this.panelElement = panelElement;
    this.messageListElement = messageListElement;
    this.inputElement = inputElement;
    formElement.addEventListener('submit', event => {
      event.preventDefault();
      const messageText = this.inputElement.value.trim().slice(0, MAX_MESSAGE_LENGTH);
      if (!messageText) {
        return;
      }
      onSendMessage(messageText);
      this.inputElement.value = '';
    });
  }

  isVisible() {
    return !this.panelElement.hidden;
  }

  setVisible(isVisible) {
    this.panelElement.hidden = !isVisible;
    if (isVisible) {
      this.inputElement.focus();
    }
  }

  appendMessage({authorName, text, sentAt, isOwnMessage}) {
    const messageElement = document.createElement('li');
    messageElement.className = isOwnMessage ? 'chat-message is-own' : 'chat-message';
    const metaElement = document.createElement('span');
    metaElement.className = 'chat-meta';
    metaElement.textContent = `${isOwnMessage ? 'Tú' : authorName} · ${formatTime(sentAt)}`;
    const textElement = document.createElement('p');
    textElement.className = 'chat-text';
    textElement.textContent = text;
    messageElement.append(metaElement, textElement);
    this.appendListItem(messageElement);
  }

  appendNotice(noticeText) {
    const noticeElement = document.createElement('li');
    noticeElement.className = 'chat-notice';
    noticeElement.textContent = noticeText;
    this.appendListItem(noticeElement);
  }

  appendListItem(listItemElement) {
    this.messageListElement.append(listItemElement);
    this.messageListElement.scrollTop = this.messageListElement.scrollHeight;
  }
}
