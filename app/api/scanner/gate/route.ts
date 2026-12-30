import { NextResponse } from "next/server";
import { isScannerGated, getScannerGateError } from "@/lib/scannerGate";

export async function GET() {
    return NextResponse.json({
        gated: isScannerGated(),
        message: isScannerGated() ? getScannerGateError() : null
    });
}