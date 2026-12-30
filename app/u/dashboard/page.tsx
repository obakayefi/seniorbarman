"use client"
import React, { useEffect, useState } from 'react'
import { DashboardLayoutWrapper } from '@/components/layout/DashboardLayoutWrapper'
import { useApp } from '@/context/AppContext'
import { sitemap } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { CalendarDays, Tickets, TrendingUp, ArrowRight } from 'lucide-react'
import api from '@/lib/axios'
import { Spinner } from '@/components/ui/spinner'
import { MdOutlineStadium } from "react-icons/md";
import { HunchoRoleChecker } from '@/lib/helpers';

const UserDashboard = () => {
  const { user } = useApp()
  const router = useRouter()
  const [stats, setStats] = useState({ tickets: 0, events: 0 })
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!user) return

    // Role-based redirection
    if (HunchoRoleChecker(user?.role)) {
      router.push(sitemap.admin.dashboard)
      return
    }
    if (user.role === 'organizer') {
      router.push(sitemap.organizer.dashboard)
      return
    }
    if (user.role === 'bouncer') {
      router.push(sitemap.bouncer.dashboard)
      return
    }
    if (user.role === 'staff') {
      router.push(sitemap.staff.dashboard)
      return
    }
    if (user.role === 'team_manager') {
      router.push('/u/tm/dashboard')
      return
    }

    const fetchDashboardData = async () => {
      try {
        const [ticketsRes, eventsRes] = await Promise.all([
          api.get('/tickets'),
          api.get('/events')
        ])
        setStats({
          tickets: ticketsRes.data.tickets?.length || 0,
          events: eventsRes.data.events?.length || 0
        })
      } catch (error) {
        console.error("Error fetching dashboard data", error)
      } finally {
        setIsLoading(false)
      }
    }
    fetchDashboardData()
  }, [])

  const quickLinks = [
    {
      title: "My Tickets",
      description: "View and manage your active passes",
      icon: Tickets,
      url: sitemap.user.tickets,
      color: "text-orange-500",
      bg: "bg-orange-500/10"
    },
    {
      title: "Browse Events",
      description: "Explore upcoming matches and shows",
      icon: CalendarDays,
      url: sitemap.user.eventsTicketPurchase,
      color: "text-blue-500",
      bg: "bg-blue-500/10"
    },
    {
      title: "Ranger's Home Matches",
      description: "View upcoming Rangers home matches",
      icon: MdOutlineStadium,
      url: sitemap.user.rangersTicketPurchase,
      color: "text-red-500",
      bg: "bg-red-500/10"
    }
  ]

  return (
        <DashboardLayoutWrapper title={`Welcome back, ${user?.firstName || 'User'}!`}>
            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="bg-card text-card-foreground border border-border p-6 rounded-2xl shadow-sm flex items-center gap-6">
                    <div className="p-4 bg-orange-500/10 rounded-xl">
                        <Tickets className="text-orange-500" size={32} />
                    </div>
                    <div>
                        <p className="text-muted-foreground text-sm font-bold uppercase tracking-widest">Active Tickets</p>
                        <h3 className="text-3xl font-black text-foreground">{isLoading ? <Spinner /> : stats.tickets}</h3>
                    </div>
                </div>

                <div className="bg-card text-card-foreground border border-border p-6 rounded-2xl shadow-sm flex items-center gap-6">
                    <div className="p-4 bg-blue-500/10 rounded-xl">
                        <TrendingUp className="text-blue-500" size={32} />
                    </div>
                    <div>
                        <p className="text-muted-foreground text-sm font-bold uppercase tracking-widest">Available Events</p>
                        <h3 className="text-3xl font-black text-foreground">{isLoading ? <Spinner /> : stats.events}</h3>
                    </div>
                </div>
            </div>

            {/* Quick Links Section */}
            <div className="space-y-6">
                <h2 className="text-xl font-black text-foreground uppercase tracking-widest flex items-center gap-2">
                    Quick Navigation
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {quickLinks.map((link) => (
                        <button
                            key={link.title}
                            onClick={() => router.push(link.url)}
                            className="bg-card hover:bg-muted/50 text-card-foreground border border-border hover:border-orange-500/40 p-6 rounded-2xl text-left transition-all duration-300 group flex items-center justify-between shadow-sm cursor-pointer"
                        >
                            <div className="flex items-center gap-6">
                                <div className={`p-4 ${link.bg} rounded-xl group-hover:scale-110 transition-transform duration-500`}>
                                    <link.icon className={link.color} size={28} />
                                </div>
                                <div>
                                    <h4 className="text-foreground font-black text-lg">{link.title}</h4>
                                    <p className="text-muted-foreground text-sm">{link.description}</p>
                                </div>
                            </div>
                            <ArrowRight className="text-muted-foreground group-hover:text-orange-500 group-hover:translate-x-2 transition-all duration-300" />
                        </button>
                    ))}
                </div>
            </div>
        </DashboardLayoutWrapper>
    )
}

export default UserDashboard