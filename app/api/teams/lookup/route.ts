import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Team from "@/models/Team";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const query = new URL(request.url).searchParams.get("query")?.trim();
    if (!query) {
        return NextResponse.json({ error: "A team name query is required" }, { status: 400 });
    }

    try {
        await connectDB();
        // Escape the input so it is treated as literal text, not user-supplied regex.
        const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const matches = await Team.find({
            name: { $regex: escapedQuery, $options: "i" },
            isArchived: { $ne: true },
        })
            .select("_id name")
            .limit(20)
            .lean();

        const normalizedQuery = query.toLocaleLowerCase();
        const team = matches.sort((a, b) => {
            const aExact = a.name.toLocaleLowerCase() === normalizedQuery ? 1 : 0;
            const bExact = b.name.toLocaleLowerCase() === normalizedQuery ? 1 : 0;
            return bExact - aExact || a.name.localeCompare(b.name);
        })[0];

        if (!team) {
            return NextResponse.json({ error: "No matching team found" }, { status: 404 });
        }

        return NextResponse.json({ team: { id: String(team._id), name: team.name } });
    } catch (error) {
        console.error("Failed to look up team", error);
        return NextResponse.json({ error: "Failed to look up team" }, { status: 500 });
    }
}
