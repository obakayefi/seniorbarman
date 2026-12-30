"use client"
import React, { useEffect, useRef, useState } from 'react'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import api from "@/lib/axios"
import {
    Loader2,
    Search,
    ShieldCheck,
    Ticket,
    Crown,
    UserPlus,
    X,
    ChevronDown,
    ChevronUp,
} from "lucide-react"
import { EVENT_PERSONNEL_PERMISSIONS, EVENT_PERSONNEL_ROLES, EventPersonnelRole, getDefaultEventPersonnelPermissions } from "@/lib/eventPersonnelPermissions"

interface UserSearchResult {
    _id: string
    firstName: string
    lastName: string
    email: string
    role: string
}

interface EventPersonnelModalProps {
    isOpen: boolean
    onClose: () => void
    eventId: string
    onPersonnelAdded: () => void
    assignment?: any | null
}

const ROLE_LABELS: Record<EventPersonnelRole, string> = { bouncer: "Bouncer", staff: "Staff", supervisor: "Supervisor" }
const ROLE_DESCRIPTIONS: Record<EventPersonnelRole, string> = {
    bouncer: "Gate operations and live entry stats",
    staff: "Event information and event editing",
    supervisor: "Combined gate and event-management defaults",
}

export function EventPersonnelModal({ isOpen, onClose, eventId, onPersonnelAdded, assignment = null }: EventPersonnelModalProps) {
    const [selectedRole, setSelectedRole] = useState<EventPersonnelRole | null>(null)
    const [roleOptionsOpen, setRoleOptionsOpen] = useState(true)
    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<UserSearchResult[]>([])
    const [isSearching, setIsSearching] = useState(false)
    const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null)
    const [permissions, setPermissions] = useState<string[]>([])
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [searchError, setSearchError] = useState<string | null>(null)
    const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null)
    const searchRequestId = useRef(0)

    // Reset state when modal opens/closes
    useEffect(() => {
        if (isOpen) {
            setSelectedRole(assignment?.role || null)
            setRoleOptionsOpen(!assignment)
            setSearchQuery(assignment?.user ? `${assignment.user.firstName || ''} ${assignment.user.lastName || ''} (${assignment.user.email || ''})`.trim() : '')
            setSearchResults([])
            setSearchError(null)
            setSelectedUser(assignment?.user || null)
            setPermissions(assignment?.permissions || [])
        }
    }, [isOpen, assignment])

    // Debounced user search
    useEffect(() => {
        const requestId = ++searchRequestId.current
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current)
        }

        if (searchQuery.trim().length < 3 || selectedUser) {
            setSearchResults([])
            setSearchError(null)
            setIsSearching(false)
            return
        }

        searchTimeoutRef.current = setTimeout(async () => {
            setIsSearching(true)
            setSearchError(null)
            try {
                const res = await api.get(`/admin/users?q=${encodeURIComponent(searchQuery.trim())}&eventId=${eventId}`)
                if (requestId === searchRequestId.current && res.data.success) {
                    setSearchResults(res.data.users || [])
                }
            } catch (error) {
                console.error("Error searching users:", error)
                if (requestId === searchRequestId.current) {
                    setSearchResults([])
                    setSearchError("Could not search accounts. Please try again.")
                }
            } finally {
                if (requestId === searchRequestId.current) setIsSearching(false)
            }
        }, 400)

        return () => {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current)
            }
        }
    }, [searchQuery, selectedUser, eventId])

    const handleRoleSelect = (role: EventPersonnelRole) => {
        setSelectedRole(role)
        setPermissions(getDefaultEventPersonnelPermissions(role))
        setRoleOptionsOpen(false)
    }

    const togglePermission = (perm: string) => {
        setPermissions(prev =>
            prev.includes(perm)
                ? prev.filter(p => p !== perm)
                : [...prev, perm]
        )
    }

    const handleSelectUser = (user: UserSearchResult) => {
        setSelectedUser(user)
        setSearchQuery(`${user.firstName} ${user.lastName} (${user.email})`)
        setSearchResults([])
    }

    const clearSelectedUser = () => {
        setSelectedUser(null)
        setSearchQuery('')
        setSearchResults([])
    }

    const handleSubmit = async () => {
        if (!selectedRole || !selectedUser) {
            toast.error("Please select a role and a person")
            return
        }

        if (permissions.length === 0) {
            toast.error("Please select at least one permission")
            return
        }

        setIsSubmitting(true)
        try {
            const payload = {
                userId: selectedUser._id,
                eventId,
                role: selectedRole,
                permissions
            }
            const res = assignment
                ? await api.patch(`/admin/event-staff/${assignment._id}`, payload)
                : await api.post('/admin/event-staff', payload)
            if (res.data.success) {
                toast.success(res.data.message || (assignment ? "Personnel assignment updated" : "Personnel added successfully"))
                onPersonnelAdded()
                onClose()
            }
        } catch (error: any) {
            toast.error(error.response?.data?.error || "Failed to add personnel")
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden bg-card p-0 border-border dark:border-zinc-800 sm:max-h-[min(90dvh,56rem)] sm:max-w-xl">
                {!selectedRole ? (
                    <>
                        <DialogHeader className="shrink-0 border-b border-border px-6 pb-3 pt-6 dark:border-zinc-800">
                            <DialogTitle className="text-foreground">Add Personnel</DialogTitle>
                            <DialogDescription className="text-muted-foreground">
                                Choose an assignment preset to start. You can adjust each permission individually.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
                        <button type="button" onClick={() => setRoleOptionsOpen(value => !value)} aria-expanded={roleOptionsOpen} className="flex w-full items-center justify-between rounded-md border border-border bg-background/40 p-4 text-left hover:bg-muted/40">
                            <span><span className="block text-sm font-bold text-foreground">Select a role preset</span><span className="mt-1 block text-xs text-muted-foreground">Choose the closest starting permission set.</span></span>
                            {roleOptionsOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                        {roleOptionsOpen && <div className="mt-3 grid grid-cols-1 gap-3">
                            {EVENT_PERSONNEL_ROLES.map((role) => {
                                const RoleIcon = role === "bouncer" ? ShieldCheck : role === "staff" ? Ticket : Crown
                                return <button key={role} type="button" onClick={() => handleRoleSelect(role)} className="group flex w-full items-center gap-4 rounded-md border border-border bg-background/40 p-4 text-left transition-colors hover:border-orange-500/50 hover:bg-orange-500/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-orange-500/20 bg-orange-500/10 text-orange-500 transition-transform group-hover:scale-105"><RoleIcon size={22} /></div>
                                    <div className="min-w-0 space-y-1"><h3 className="font-bold text-foreground">{ROLE_LABELS[role]}</h3><p className="text-sm leading-relaxed text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</p></div>
                                </button>
                            })}
                        </div>}
                        </div>
                    </>
                ) : (
                    <>
                        <DialogHeader className="shrink-0 border-b border-border px-6 pb-3 pt-6 dark:border-zinc-800">
                            <DialogTitle className="text-foreground flex items-center gap-2">
                                {selectedRole === 'bouncer' ? <ShieldCheck size={18} className="text-orange-500" /> : selectedRole === 'staff' ? <Ticket size={18} className="text-purple-500" /> : <Crown size={18} className="text-orange-500" />}
                                {assignment ? "Edit Personnel" : `Add ${selectedRole ? ROLE_LABELS[selectedRole] : "Personnel"}`}
                            </DialogTitle>
                            <DialogDescription className="text-muted-foreground">
                                Search for the person by email and assign their permissions.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
                            <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 p-3">
                                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Selected role</span>
                                <Badge variant="outline" className="border-orange-500/30 bg-orange-500/5 text-orange-600 dark:text-orange-400">{ROLE_LABELS[selectedRole]}</Badge>
                            </div>
                            {/* Person Search */}
                            <div className="space-y-2">
                                <Label htmlFor="personnel-search" className="text-foreground text-xs font-bold uppercase tracking-wider">
                                    Person
                                </Label>
                                {selectedUser ? (
                                    <div className="flex items-center justify-between gap-2 p-3 rounded-sm border border-orange-500/30 bg-orange-500/5">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <div className="w-8 h-8 rounded-full bg-orange-500/20 text-orange-500 flex items-center justify-center shrink-0 font-bold text-xs">
                                                {selectedUser.firstName?.[0]}{selectedUser.lastName?.[0]}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-foreground text-sm font-bold truncate">
                                                    {selectedUser.firstName} {selectedUser.lastName}
                                                </p>
                                                <p className="text-muted-foreground text-xs truncate">{selectedUser.email}</p>
                                            </div>
                                        </div>
                                        {!assignment && <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={clearSelectedUser}
                                            className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                                        >
                                            <X size={14} />
                                        </Button>}
                                    </div>
                                ) : (
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                                        <Input
                                            id="personnel-search"
                                            placeholder="Search by email..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="pl-10 border-border dark:border-zinc-800 bg-background"
                                            autoComplete="off"
                                        />
                                        {isSearching && (
                                            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground" size={16} />
                                        )}
                                    </div>
                                )}

                                {/* Search Results */}
                                {!selectedUser && searchResults.length > 0 && (
                                    <div className="border border-border dark:border-zinc-800 rounded-sm overflow-hidden divide-y divide-border dark:divide-zinc-800">
                                        {searchResults.map((user: UserSearchResult) => (
                                            <button
                                                key={user._id}
                                                type="button"
                                                onClick={() => handleSelectUser(user)}
                                                className="w-full flex items-center gap-3 p-3 text-left hover:bg-muted/50 transition-colors"
                                            >
                                                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0 font-bold text-xs text-foreground">
                                                    {user.firstName?.[0]}{user.lastName?.[0]}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-foreground text-sm font-bold truncate">
                                                        {user.firstName} {user.lastName}
                                                    </p>
                                                    <p className="text-muted-foreground text-xs truncate">{user.email}</p>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {!selectedUser && searchQuery.trim().length >= 3 && !isSearching && searchResults.length === 0 && (
                                    <p className="text-xs text-muted-foreground italic">{searchError || "No account found with that email. Try another email."}</p>
                                )}
                            </div>

                            {/* Permissions */}
                            <div className="space-y-2">
                                <Label className="text-foreground text-xs font-bold uppercase tracking-wider">
                                    Permissions for this event
                                </Label>
                                <div className="grid gap-2">
                                    {EVENT_PERSONNEL_PERMISSIONS.map((permission) => (
                                        <label key={permission.value} className={`flex items-start gap-3 p-3 rounded-sm border cursor-pointer ${permissions.includes(permission.value) ? 'border-orange-500/40 bg-orange-500/5' : 'border-border dark:border-zinc-800 bg-muted/20'}`}>
                                            <input type="checkbox" checked={permissions.includes(permission.value)} onChange={() => togglePermission(permission.value)} className="mt-0.5 accent-orange-500" />
                                            <span className="min-w-0"><span className="block text-sm font-semibold text-foreground">{permission.label}</span><span className="block text-xs text-muted-foreground">{permission.description}</span></span>
                                        </label>
                                    ))}
                                </div>
                                <p className="text-xs text-muted-foreground">Permissions are event-scoped and can be combined across presets.</p>
                            </div>
                        </div>

                        <DialogFooter className="shrink-0 gap-2 border-t border-border bg-card px-5 py-4 dark:border-zinc-800 sm:gap-0 sm:px-6">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => { setSelectedRole(null); setRoleOptionsOpen(true); }}
                                disabled={isSubmitting}
                                className="border-border dark:border-zinc-800"
                                hidden={Boolean(assignment)}
                            >
                                Back
                            </Button>
                            <Button
                                type="button"
                                onClick={handleSubmit}
                                disabled={isSubmitting || !selectedUser || permissions.length === 0}
                                className="bg-orange-500 hover:bg-orange-600 text-white font-bold"
                            >
                                {isSubmitting ? (
                                    <Loader2 size={16} className="mr-2 animate-spin" />
                                ) : (
                                    <UserPlus size={16} className="mr-2" />
                                )}
                                {assignment ? "Save Assignment" : `Add ${selectedRole ? ROLE_LABELS[selectedRole] : "Personnel"}`}
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    )
}
