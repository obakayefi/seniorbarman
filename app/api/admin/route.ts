import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import { ROLES } from "@/lib/roles";

const VALID_ADMIN_ROLES = [
    ROLES.BOUNCER,
    ROLES.STAFF,
    ROLES.ORGANIZER,
    ROLES.ADMIN,
    ROLES.TEAM_MANAGER
] as const;

// Generate a secure random password
function generateSecurePassword(): string {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*";
    let password = "";
    for (let i = 0; i < 16; i++) {
        password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
}

export async function GET(req: Request) {
    try {
        await connectDB();

        const { searchParams } = new URL(req.url);
        const page = parseInt(searchParams.get("page") || "1");
        const limit = parseInt(searchParams.get("limit") || "20");
        const skip = (page - 1) * limit;

        const [admins, total] = await Promise.all([
            User.find({ role: { $in: VALID_ADMIN_ROLES } })
                .select("_id firstName lastName email role createdAt")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            User.countDocuments({ role: { $in: VALID_ADMIN_ROLES } })
        ]);

        return NextResponse.json({
            success: true,
            admins,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        }, { status: 200 });
    } catch (error: any) {
        return NextResponse.json({ error: `Error getting admin: ${error.message}` }, { status: 400 })
    }
}

export async function POST(req: Request) {
    await connectDB()
    try {
        const { firstName, lastName, email, role } = await req.json()

        // Validate role
        if (!role || !VALID_ADMIN_ROLES.includes(role as any)) {
            return NextResponse.json(
                { error: `Invalid role. Must be one of: ${VALID_ADMIN_ROLES.join(", ")}` },
                { status: 400 }
            );
        }

        // Generate secure password
        const tempPassword = generateSecurePassword();
        const newAdmin = { firstName, lastName, email, role, password: tempPassword }
        const hashedPassword = await bcrypt.hash(newAdmin.password, 10)
        newAdmin.password = hashedPassword
        const createdAdmin = await User.create(newAdmin)

        return NextResponse.json({ 
            message: "Admin created", 
            admin: { 
                name: `${createdAdmin.firstName} ${createdAdmin.lastName}`, 
                email: createdAdmin.email, 
                role: createdAdmin.role 
            },
            // Return the temporary password so admin can share it securely
            temporaryPassword: tempPassword
        }, { status: 201 })
    } catch (error: any) {
        if (error.code === 11000) {
            return NextResponse.json({ error: "Email already exists" }, { status: 400 });
        }
        return NextResponse.json({ error: `Error creating admin: ${error.message}` }, { status: 400 })
    }
}



// export async function POST(req: Request) {
//    try {
//         return NextResponse.json({ message: "Found admins" })
//     } catch (error: any) {
//         return NextResponse.json({ error: `Error getting admin` }, { status: 400 })
//     }
// }



// export async function POST(req: Request) {
//    try {
//         return NextResponse.json({ message: "Found admins" })
//     } catch (error: any) {
//         return NextResponse.json({ error: `Error getting admin` }, { status: 400 })
//     }
// }


// export async function POST(req: Request) {
//    try {
//         return NextResponse.json({ message: "Found admins" })
//     } catch (error: any) {
//         return NextResponse.json({ error: `Error getting admin` }, { status: 400 })
//     }
// }
