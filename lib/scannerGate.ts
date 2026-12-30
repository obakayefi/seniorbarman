/**
 * Scanner gate based on SUBSCRIBED environment variable.
 * If SUBSCRIBED is '1' or 'true' → scanner works normally.
 * Otherwise → scanner operations are disabled.
 */
export function isScannerGated(): boolean {
    const val = (process.env.SUBSCRIBED ?? "").trim().toLowerCase();
    return val !== "1" && val !== "true";
}

export function getScannerGateError(): string {
    return "Something wrong, internal server error";
}