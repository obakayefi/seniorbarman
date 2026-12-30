import { ArrowDown, MapPin } from 'lucide-react'

export default function EventHero() {
    return (
        <header className="flex w-full items-center">
            <section className="flex max-w-3xl flex-col items-start gap-5 text-white">
               
                <h1 className="text-5xl font-black leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl">
                    Make your next <span className="text-orange-400">night count.</span>
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-white/75 sm:text-lg">
                    Find live experiences, unforgettable nights, and the moments everyone will be talking about.
                </p>
                <a href="#events-list" className="group mt-1 inline-flex items-center gap-3 rounded-sm bg-orange-500 px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-orange-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300">
                    Browse events <ArrowDown size={17} className="transition-transform group-hover:translate-y-0.5" />
                </a>
            </section>
        </header>
    )
}
