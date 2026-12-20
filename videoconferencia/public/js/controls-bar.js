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

  setEnabled(controlName, isEnabled) {
    this.buttonsByControlName[controlName].disabled = !isEnabled;
  }
}
