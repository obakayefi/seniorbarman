export const EVENT_PERSONNEL_ROLES = ["bouncer", "staff", "supervisor"] as const;
export type EventPersonnelRole = typeof EVENT_PERSONNEL_ROLES[number];

export const EVENT_PERSONNEL_PERMISSIONS = [
    { value: "scan_tickets", label: "Scan ticket details", description: "Read ticket details without changing entry status." },
    { value: "validate_tickets", label: "Validate tickets", description: "Check ticket holders in or out." },
    { value: "void_tickets", label: "Void tickets", description: "Void tickets or audition applications." },
    { value: "view_event_details", label: "View event details", description: "View the assigned event information." },
    { value: "view_real_time_stats", label: "View live stats", description: "View check-in times and live attendance." },
    { value: "edit_event", label: "Edit event fields", description: "Edit event details and configuration allowed by the event's sales state." },
    { value: "manage_staff", label: "Manage personnel", description: "Assign, edit, or remove personnel for this event." },
] as const;

export type EventPersonnelPermission = typeof EVENT_PERSONNEL_PERMISSIONS[number]["value"];

const DEFAULT_PERMISSIONS: Record<EventPersonnelRole, EventPersonnelPermission[]> = {
    bouncer: ["validate_tickets", "view_real_time_stats"],
    staff: ["view_event_details", "edit_event"],
    supervisor: ["validate_tickets", "view_real_time_stats", "view_event_details", "edit_event"],
};

export function getDefaultEventPersonnelPermissions(role: string): EventPersonnelPermission[] {
    return EVENT_PERSONNEL_ROLES.includes(role as EventPersonnelRole)
        ? [...DEFAULT_PERMISSIONS[role as EventPersonnelRole]]
        : [];
}

export function isEventPersonnelPermission(value: string): value is EventPersonnelPermission {
    return EVENT_PERSONNEL_PERMISSIONS.some((permission) => permission.value === value);
}

export function getEventPersonnelPermissionLabel(value: string): string {
    return EVENT_PERSONNEL_PERMISSIONS.find((permission) => permission.value === value)?.label
        || value.replace(/_/g, " ");
}
