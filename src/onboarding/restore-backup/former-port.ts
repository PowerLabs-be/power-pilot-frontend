// Home Assistant used this port until port 80 became the default
const FORMER_PORT = 8123;

// Core closes its ports one after the other, so a single answer says nothing
const ANSWERS_NEEDED = 5;

const TIMEOUT_IN_MS = 3000;

/**
 * Finds a restored home that is not at the address of the wizard. A home keeps
 * the port it had, also on a new device, and then nothing answers on port 80
 * any more: the wizard would wait forever for a restore that went well.
 */
export class FormerPort {
  private _answers = 0;

  constructor(
    private _location: Pick<
      Location,
      "protocol" | "hostname" | "port"
    > = window.location
  ) {}

  /**
   * Call this every time that nothing answers at the address of the wizard.
   * Returns the other address once it is sure that the home is there.
   */
  public async find(): Promise<string | undefined> {
    const { protocol, hostname, port } = this._location;
    if (protocol !== "http:" || port !== "") {
      return undefined;
    }
    const url = `http://${hostname}:${FORMER_PORT}/`;
    try {
      // The answer itself can not be read from here, and is not needed
      await fetch(`${url}manifest.json`, {
        mode: "no-cors",
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_IN_MS),
      });
    } catch (_err) {
      this._answers = 0;
      return undefined;
    }
    this._answers += 1;
    return this._answers < ANSWERS_NEEDED ? undefined : url;
  }
}
