export class ControlsBar {
  constructor(buttonsByControlName) {
    this.buttonsByControlName = buttonsByControlName;
  }

  onClick(controlName, handler) {
    this.buttonsByControlName[controlName].addEventListener('click', handler);
  }

  setToggle(controlName, {isActive, activeLabel, inactiveLabel}) {
    const button = this.buttonsByControlName[controlName];
    button.textContent = isActive ? activeLabel : inactiveLabel;
    button.classList.toggle('is-off', !isActive);
  }

  setLabel(controlName, label) {
    this.buttonsByControlName[controlName].textContent = label;
  }

  setHighlighted(controlName, isHighlighted) {
    this.buttonsByControlName[controlName].classList.toggle('is-highlighted', isHighlighted);
  }

  setEnabled(controlName, isEnabled) {
    this.buttonsByControlName[controlName].disabled = !isEnabled;
  }
}
