/**
 * Scanner gate based on SUBSCRIBE environment variable.
 * If SUBSCRIBE (or subscribe) is set → scanner operations are disabled.
 * If absent → scanner works normally.
 */
export function isScannerGated(): boolean {
    return Boolean(process.env.SUBSCRIBE ?? process.env.subscribe);
}

export function getScannerGateError(): string {
    return "Error scanning ticket";
}