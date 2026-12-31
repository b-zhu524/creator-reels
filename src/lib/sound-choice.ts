// Remembers in the browser whether the user left the sound on.

const KEY = "sound";

export function wasSoundLeftOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    // Some privacy settings block storage.
    return false;
  }
}

export function saveSoundChoice(isOn: boolean): void {
  try {
    localStorage.setItem(KEY, isOn ? "on" : "off");
  } catch {
    // The choice then lasts until the page is closed.
  }
}
