const ROOM_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,40}$/;
const DISPLAY_NAME_STORAGE_KEY = 'videoconferencia.displayName';

const joinForm = document.getElementById('joinForm');
const displayNameInput = document.getElementById('displayNameInput');
const roomNameInput = document.getElementById('roomNameInput');
const joinFormError = document.getElementById('joinFormError');
const randomRoomButton = document.getElementById('randomRoomButton');

function generateRoomName() {
  const randomSuffix = Math.random().toString(36).slice(2, 6);
  return `sala-${randomSuffix}`;
}

function readStoredDisplayName() {
  try {
    return window.localStorage.getItem(DISPLAY_NAME_STORAGE_KEY) || '';
  } catch (error) {
    return '';
  }
}

function storeDisplayName(displayName) {
  try {
    window.localStorage.setItem(DISPLAY_NAME_STORAGE_KEY, displayName);
  } catch (error) {
    // Storage can be unavailable (private mode, blocked cookies): the name is simply not remembered
  }
}

function showFormError(message, invalidInput) {
  joinFormError.textContent = message;
  joinFormError.hidden = false;
  invalidInput.setAttribute('aria-invalid', 'true');
  invalidInput.focus();
}

function clearFormError() {
  joinFormError.hidden = true;
  displayNameInput.removeAttribute('aria-invalid');
  roomNameInput.removeAttribute('aria-invalid');
}

function joinRoom(event) {
  event.preventDefault();
  clearFormError();
  const displayName = displayNameInput.value.trim();
  const roomName = roomNameInput.value.trim();

  if (!displayName) {
    showFormError('Escribe tu nombre para que los demás te reconozcan.', displayNameInput);
    return;
  }
  if (!ROOM_NAME_PATTERN.test(roomName)) {
    showFormError('El nombre de la sala solo puede tener letras sin tildes, números, guiones y guiones bajos.', roomNameInput);
    return;
  }

  storeDisplayName(displayName);
  const roomParameters = new URLSearchParams({room: roomName, name: displayName});
  window.location.href = `sala.html?${roomParameters}`;
}

const invitedRoomName = new URLSearchParams(window.location.search).get('room');
roomNameInput.value = invitedRoomName && ROOM_NAME_PATTERN.test(invitedRoomName) ? invitedRoomName : generateRoomName();
displayNameInput.value = readStoredDisplayName();

joinForm.addEventListener('submit', joinRoom);
displayNameInput.addEventListener('input', clearFormError);
roomNameInput.addEventListener('input', clearFormError);
randomRoomButton.addEventListener('click', () => {
  roomNameInput.value = generateRoomName();
  clearFormError();
});
