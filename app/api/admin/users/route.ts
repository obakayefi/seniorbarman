import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { getUserFromCookie } from "@/lib/auth";
import bcrypt from "bcryptjs";

import { recordAuditLog } from "@/lib/audit";
import { HunchoRoleChecker } from "@/lib/helpers";
import { ROLE_GROUPS } from "@/lib/roles";
import Event from "@/models/Event";
import { canManageEventPersonnel } from "@/lib/scannerAccess";

// POST: Admin creates or looks up a user by email
export async function POST(req: Request) {
    try {
        await connectDB();

        const user = await getUserFromCookie();
        const canAccessResource = user && ROLE_GROUPS.CAN_CREATE_EVENT.includes(user.role as any);

        if (!canAccessResource) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { firstName, lastName, email, password } = await req.json();

        if (!email) {
            return NextResponse.json(
                { error: "Email is required" },
                { status: 400 }
            );
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email: email.toLowerCase().trim() });

        if (existingUser) {
            return NextResponse.json({
                success: true,
                isNew: false,
                message: "User already exists",
                user: {
                    _id: existingUser._id,
                    firstName: existingUser.firstName,
                    lastName: existingUser.lastName,
                    email: existingUser.email,
                }
            });
        }

        // Create new user
        if (!firstName || !lastName || !password) {
            return NextResponse.json(
                { error: "First name, last name, and password are required to create a new user" },
                { status: 400 }
            );
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await User.create({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: email.toLowerCase().trim(),
            password: hashedPassword,
            role: "user"
        });

        // Record Audit Log
        await recordAuditLog({
            adminId: user!.id,
            action: "CREATE_USER",
            targetType: "USER",
            targetId: newUser._id.toString(),
            details: {
                userEmail: newUser.email,
                userName: `${firstName} ${lastName}`
            }
        });

        return NextResponse.json({
            success: true,
            isNew: true,
            message: "User created successfully",
            user: {
                _id: newUser._id,
                firstName: newUser.firstName,
                lastName: newUser.lastName,
                email: newUser.email,
            }
        }, { status: 201 });

    } catch (error: any) {
        console.error("Admin user creation error:", error);
        return NextResponse.json(
            { error: "Failed to process user: " + error.message },
            { status: 500 }
        );
    }
}

// GET: Search users by email (for autocomplete/lookup) or list all with pagination
export async function GET(req: Request) {
    try {
        await connectDB();

        const user = await getUserFromCookie();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const eventId = searchParams.get("eventId");
        if (eventId) {
            const event = await Event.findById(eventId).lean() as any;
            if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
            if (!await canManageEventPersonnel(user, event)) {
                return NextResponse.json({ error: "You do not have permission to manage personnel for this event" }, { status: 403 });
            }
        } else if (!ROLE_GROUPS.CAN_CREATE_EVENT.includes(user.role as any)) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const search = searchParams.get("email") || searchParams.get("q") || "";
        const query = search.trim();

        // If it's a search query (autocomplete), use existing behavior
        if (query && query.length >= 3) {
            const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const users = await User.find({
                email: { $regex: escapedQuery, $options: "i" },
            })
                .select("_id firstName lastName email role")
                .sort({ email: 1 })
                .limit(10)
                .lean();

            return NextResponse.json({ success: true, users });
        }

        // Otherwise, return paginated list of all users
        const page = parseInt(searchParams.get("page") || "1");
        const limit = parseInt(searchParams.get("limit") || "20");
        const skip = (page - 1) * limit;

        const [users, total] = await Promise.all([
            User.find({})
                .select("_id firstName lastName email role createdAt")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            User.countDocuments({})
        ]);

        return NextResponse.json({
            success: true,
            users,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });

    } catch (error: any) {
        console.error("Admin user search error:", error);
        return NextResponse.json(
            { error: "Failed to search users: " + error.message },
            { status: 500 }
        );
    }
}
