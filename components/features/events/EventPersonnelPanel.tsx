"use client";

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, ShieldCheck, Ticket, Trash, UserPlus, Pencil, Crown } from 'lucide-react';
import api from '@/lib/axios';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EventPersonnelModal } from '@/components/modals/event-personnel-modal';
import { getEventPersonnelPermissionLabel } from '@/lib/eventPersonnelPermissions';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function EventPersonnelPanel({ eventId }: { eventId: string }) {
    const [personnel, setPersonnel] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<any | null>(null);
    const [removing, setRemoving] = useState<any | null>(null);

    const fetchPersonnel = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await api.get(`/admin/event-staff?eventId=${eventId}`);
            setPersonnel(data.staff || []);
        } catch (error) {
            console.error('Failed to load event personnel:', error);
            toast.error('Could not load event personnel');
        } finally {
            setLoading(false);
        }
    }, [eventId]);

    useEffect(() => { void fetchPersonnel(); }, [fetchPersonnel]);

    const removePersonnel = async () => {
        if (!removing) return;
        try {
            await api.delete(`/admin/event-staff/${removing._id}`);
            toast.success('Personnel removed');
            setRemoving(null);
            await fetchPersonnel();
        } catch (error: any) {
            toast.error(error.response?.data?.error || 'Failed to remove personnel');
        }
    };

    return (
        <section className="bg-card border border-border dark:border-zinc-800 rounded-sm shadow-sm overflow-hidden">
            <header className="p-5 border-b border-border/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h3 className="text-foreground text-base font-bold">Event Personnel</h3>
                    <p className="text-muted-foreground text-xs mt-0.5">Assign personnel and grant event-scoped permissions</p>
                </div>
                <Button onClick={() => { setEditing(null); setModalOpen(true); }} className="bg-orange-500 hover:bg-orange-600 text-white">
                    <UserPlus size={14} className="mr-2" /> Add Personnel
                </Button>
            </header>
            <div className="p-5">
                {loading ? <div className="flex justify-center py-8"><Loader2 className="h-7 w-7 animate-spin text-orange-500" /></div>
                    : personnel.length === 0 ? <p className="text-center py-8 text-sm text-muted-foreground">No personnel assigned to this event yet.</p>
                        : <div className="space-y-3">{personnel.map((person) => (
                            <div key={person._id} className="flex items-center justify-between gap-3 p-3 border border-border/60 dark:border-zinc-800/60">
                                <div className="flex items-center gap-3 min-w-0">
                                    {person.role === 'bouncer' ? <ShieldCheck className="text-orange-500 shrink-0" size={19} /> : person.role === 'supervisor' ? <Crown className="text-orange-500 shrink-0" size={19} /> : <Ticket className="text-purple-500 shrink-0" size={19} />}
                                    <div className="min-w-0">
                                        <p className="font-semibold text-sm truncate">{person.user?.firstName} {person.user?.lastName}</p>
                                        <p className="text-xs text-muted-foreground truncate">{person.user?.email}</p>
                                        <Badge variant="secondary" className="mt-1 text-[9px] capitalize">{person.role}</Badge>
                                        <div className="flex flex-wrap gap-1 mt-1">{person.permissions?.map((permission: string) => <Badge key={permission} variant="outline" className="text-[9px]">{getEventPersonnelPermissionLabel(permission)}</Badge>)}</div>
                                    </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                    <Button variant="ghost" size="icon" onClick={() => { setEditing(person); setModalOpen(true); }} aria-label="Edit personnel permissions" className="text-muted-foreground hover:text-foreground"><Pencil size={15} /></Button>
                                    <Button variant="ghost" size="icon" onClick={() => setRemoving(person)} aria-label="Remove personnel" className="text-red-500"><Trash size={16} /></Button>
                                </div>
                            </div>
                        ))}</div>}
            </div>
            <Dialog open={Boolean(removing)} onOpenChange={(open) => !open && setRemoving(null)}>
                <DialogContent className="bg-card border-border dark:border-zinc-800">
                    <DialogHeader>
                        <DialogTitle>Remove event personnel?</DialogTitle>
                        <DialogDescription>
                            {removing?.user?.firstName} {removing?.user?.lastName} will lose access granted by this event assignment.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
                        <Button variant="destructive" onClick={() => void removePersonnel()}>Remove assignment</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <EventPersonnelModal isOpen={modalOpen} onClose={() => { setModalOpen(false); setEditing(null); }} eventId={eventId} assignment={editing} onPersonnelAdded={() => void fetchPersonnel()} />
        </section>
    );
}
