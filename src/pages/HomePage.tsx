import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Droplets,
  Flame,
  Home,
  Pause,
  Phone,
  Play,
  ShieldCheck,
  Snowflake,
  Star,
  Users,
  Zap,
} from 'lucide-react';
import type { FaqItem, ServiceItem, SiteSettings } from '../shared/types';
import { IMAGE_ASSETS } from '../shared/routesCatalog';
import { sanitizeHref } from '../shared/validators';
import { trackPhoneClick } from '../lib/analytics';
import { useBookingModal } from '../components/BookingModalContext';
import { GoogleReviewsSection } from '../components/GoogleReviewsSection';
import { IntroVideoEmbed } from '../components/IntroVideoEmbed';
import { InViewAmbientVideo } from '../components/InViewAmbientVideo';
import { HeroEntrance, ScrollReveal, StaggerGroup, StaggerItem } from '../components/MotionPrimitives';
import { ResilientImage } from '../components/ResilientImage';
import { SeoHead } from '../components/SeoHead';
import { HOME_MEDIA } from '../media/homeMedia';

function HeroLoopVideo({ poster, rounded = false }: { poster: string; rounded?: boolean }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return (
    <div className={`absolute inset-0 ${rounded ? 'relative aspect-video overflow-hidden rounded-2xl' : ''}`}>
      {reduced ? (
        <img src={poster} alt="" className="h-full w-full object-cover" />
      ) : (
        <video
          className="h-full w-full object-cover"
          src={IMAGE_ASSETS.heroVideo}
          poster={poster}
          autoPlay
          muted
          loop
          playsInline
          aria-hidden="true"
          ref={(node) => {
            if (node) node.muted = true;
          }}
        />
      )}
    </div>
  );
}

interface HomePageProps {
  settings: SiteSettings;
  services: ServiceItem[];
  faqs: FaqItem[];
}

const CATEGORY_META = {
  plumbing: {
    icon: Droplets,
    iconBg: 'bg-sky-50 text-[#0D8A8A]',
    fallbackTitle: 'Plumbing',
  },
  heating: {
    icon: Flame,
    iconBg: 'bg-orange-50 text-[#0A6E6E]',
    fallbackTitle: 'Heating',
  },
  cooling: {
    icon: Snowflake,
    iconBg: 'bg-cyan-50 text-[#0D8A8A]',
    fallbackTitle: 'Cooling',
  },
  electrical: {
    icon: Zap,
    iconBg: 'bg-amber-50 text-[#0A6E6E]',
    fallbackTitle: 'Electrical',
  },
} as const;

export function HomePage({ settings, services, faqs }: HomePageProps) {
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const { openBookingModal } = useBookingModal();

  const coreServices = services
    .filter((service) => service.isFeatured && service.isPublished)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 4);

  const homeFaqs = faqs.filter((f) => f.targetPage === 'home' || f.targetPage === 'all').slice(0, 6);

  const homeJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'HomeAndConstructionBusiness',
    name: settings.legalName,
    url: typeof window !== 'undefined' ? window.location.origin : 'https://www.cruzelectricllc.com',
    telephone: settings.phoneDisplay,
    email: settings.email,
    foundingDate: String(settings.foundedYear),
    address: {
      '@type': 'PostalAddress',
      streetAddress: '8516 Virginia Meadows Dr',
      addressLocality: 'Manassas',
      addressRegion: 'PA',
      postalCode: '18964',
      addressCountry: 'US',
    },
    areaServed: ['Manassas, VA', 'Northern Virginia', 'Washington, DC'],
    sameAs: [settings.facebookUrl, settings.instagramUrl, settings.youtubeUrl, settings.yelpUrl].filter(Boolean),
  };

  return (
    <>
      <SeoHead
        title={`${settings.legalName} | Commercial & Residential Electrical in Manassas, Northern Virginia & DC`}
        description={`${settings.foundedStatement}. ${settings.heroSupportingText} Call ${settings.phoneDisplay}.`}
        path="/"
        jsonLd={homeJsonLd}
      />

      {/* Section 1: Hero */}
      <section className="relative bg-[#141a22] text-white overflow-hidden">
        <HeroLoopVideo poster={settings.heroImageUrl || IMAGE_ASSETS.heroPoster} />
        <div className="absolute inset-0 home-hero-scrim" aria-hidden="true" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-28">
          <HeroEntrance className="max-w-2xl space-y-6">
            <h1
              className="font-display font-bold tracking-tight leading-[1.08] text-balance"
              style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.6rem)' }}
            >
              <span className="block text-white">{settings.heroHeadline}</span>
              <span className="block text-[#7ed4d0] mt-1">{settings.heroHeadlineAccent}</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
              {settings.heroSupportingText}
            </p>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-4 pt-2 max-w-md sm:max-w-none">
              <a
                href={sanitizeHref(settings.phoneHref, 'tel:+12029930367')}
                onClick={() => trackPhoneClick('hero_primary_cta')}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2.5 min-h-[42px] px-3 sm:px-7 py-2.5 sm:py-3.5 rounded-lg bg-[#0A6E6E] hover:bg-white text-white hover:text-[#14181F] font-semibold text-xs sm:text-base shadow-md transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                <span>{settings.heroPrimaryCtaLabel}</span>
              </a>

              <button
                type="button"
                onClick={() => openBookingModal({ source: 'hero_secondary_cta' })}
                className="group inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[42px] px-3 sm:px-7 py-2.5 sm:py-3.5 rounded-lg bg-transparent border-2 border-[#7ed4d0] hover:border-[#0A6E6E] hover:bg-[#0A6E6E]/10 text-white font-semibold text-xs sm:text-base transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7ed4d0] group-hover:text-[#0A6E6E] transition-colors duration-200 shrink-0" aria-hidden="true" />
                <span>{settings.heroSecondaryCtaLabel}</span>
              </button>
            </div>

            <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-200">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#7ed4d0]" aria-hidden="true" />
                <span>NEC workmanship · bids@CruzElectricllc.com</span>
              </span>
              <span className="hidden sm:inline text-slate-500" aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-2">
                <Home className="w-4 h-4 text-[#0D8A8A]" aria-hidden="true" />
                <span>Hablamos Español · {settings.foundedStatement}</span>
              </span>
            </div>
          </HeroEntrance>
        </div>
      </section>

      {/* Section 2: Company Introduction Video (Directly below Hero) */}
      <section className="py-14 sm:py-18 bg-white border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <ScrollReveal className="lg:col-span-6">
              <HeroLoopVideo poster={IMAGE_ASSETS.heroPoster} rounded />
            </ScrollReveal>

            <ScrollReveal delay={0.08} className="lg:col-span-6">
              <div className="rounded-2xl bg-[#f5f7fa] border border-slate-200/90 p-7 sm:p-9 space-y-5 shadow-xs">
                <div className="space-y-3">
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1a1b1f] tracking-tight leading-[1.15]">
                    {settings.introHeading}
                  </h2>
                  <p className="text-base sm:text-lg text-[#43464d] leading-relaxed">{settings.introBody}</p>
                </div>

                <ul className="space-y-3 pt-1">
                  <li className="flex items-center gap-3 text-base font-medium text-[#1a1b1f]">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>National Electrical Code workmanship</span>
                  </li>
                  <li className="flex items-center gap-3 text-base font-medium text-[#1a1b1f]">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>{settings.foundedStatement}</span>
                  </li>
                  <li className="flex items-center gap-3 text-base font-medium text-[#1a1b1f]">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Hablamos Español</span>
                  </li>
                </ul>

                <div className="flex flex-wrap items-center gap-6 pt-2">
                  <Link
                    to="/about-us"
                    className="inline-flex items-center gap-1.5 text-base font-semibold text-[#0A6E6E] hover:text-[#085858] transition-colors group"
                  >
                    <span>Learn More</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                  </Link>

                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* Section 3: Core Services */}
      <section className="py-16 sm:py-20 bg-gradient-to-br from-[#14181F] via-[#14181F] to-[#0e131a] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
              Electrical services for buildings and homes
            </h2>
            <div className="home-section-rule" aria-hidden="true">
              <span />
            </div>
            <p className="mt-4 text-base text-blue-100">
              Commercial contracting, tenant interiors, panels, and lighting from the Manassas office.
            </p>
          </ScrollReveal>

          <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {coreServices.map((svc) => {
              const meta = CATEGORY_META[svc.category];
              const Icon = meta.icon;
              return (
                <StaggerItem key={svc.id} className="h-full">
                  <Link
                    to={svc.slug}
                    className="group h-full flex flex-col bg-white rounded-xl border border-white/15 shadow-lg overflow-hidden hover:border-[#0D8A8A] hover:shadow-xl hover:-translate-y-1 hover:scale-[1.02] transition-all duration-300 ease-out"
                  >
                    <div className="h-1 bg-[#0A6E6E]" aria-hidden="true" />
                    <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                      <ResilientImage
                        src={svc.imageUrl}
                        alt={svc.name}
                        fallbackTitle={svc.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-3">
                          <span className={`inline-flex items-center justify-center w-9 h-9 rounded-lg ${meta.iconBg}`}>
                            <Icon className="w-5 h-5" aria-hidden="true" />
                          </span>
                          <h3 className="font-display text-xl font-bold text-[#1a1b1f] group-hover:text-[#0A6E6E] transition-colors">
                            {svc.name}
                          </h3>
                        </div>
                        <p className="text-sm text-[#43464d] leading-relaxed">{svc.shortDescription}</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#14181F] group-hover:text-[#0D8A8A] transition-colors">
                        <span>View service</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        </div>
      </section>

      {/* Featured clip panel: same company footage, framed as a showcase */}
      <section
        className="bg-[#10161d] py-12 sm:py-16 lg:py-[4.5rem]"
        aria-labelledby="home-project-video-heading"
        data-home-video-showcase
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center max-w-2xl mx-auto mb-6 sm:mb-8">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-[#7ed4d0]">
              {settings.foundedStatement}
            </p>
            <h2
              id="home-project-video-heading"
              className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
            >
              {settings.introVideoTitle}
            </h2>
            <div className="home-section-rule" aria-hidden="true">
              <span />
            </div>
            <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
              {settings.introHeading}
            </p>
          </ScrollReveal>

          <ScrollReveal delay={0.05}>
            <figure className="home-video-showcase">
              <div className="home-video-showcase__mat">
                <div className="relative aspect-video overflow-hidden rounded-lg sm:rounded-xl bg-[#0b1016]">
                  <HeroLoopVideo poster={IMAGE_ASSETS.heroPoster} />
                </div>
              </div>
              <figcaption className="mt-3 sm:mt-4 text-center text-xs sm:text-sm text-slate-400">
                {settings.legalName} · {settings.serviceAreasSubheadline}
              </figcaption>
            </figure>
          </ScrollReveal>
        </div>
      </section>

      {/* Section 4: Customer Trust & Google Reviews */}
      <GoogleReviewsSection settings={settings} />

      {/* Section 5: Featured Home Comfort Solutions */}
      <section className="py-16 sm:py-20 bg-gradient-to-br from-[#14181F] via-[#14181F] to-[#10141a] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
              Project photographs
            </h2>
            <div className="home-section-rule" aria-hidden="true">
              <span />
            </div>
            <p className="mt-4 text-base text-blue-100">
              Distribution rooms, open offices, and finished lighting. Captions describe the photograph. They do not name a client or a contract amount.
            </p>
          </ScrollReveal>

          <StaggerGroup className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <StaggerItem>
              <Link
                to="/panel-distribution"
                className="group h-full block relative rounded-xl overflow-hidden border border-white/15 bg-white shadow-lg hover:border-[#0D8A8A] hover:shadow-xl hover:-translate-y-1 hover:scale-[1.02] transition-all duration-300 ease-out"
              >
                <div className="aspect-[16/10] overflow-hidden">
                  <ResilientImage
                    src={IMAGE_ASSETS.cooling}
                    alt="Distribution panels and conduit in a commercial electrical room"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-6 space-y-2">
                  <h3 className="font-display text-xl font-bold text-[#1a1b1f] group-hover:text-[#0A6E6E] transition-colors">
                    Panel and distribution gear
                  </h3>
                  <p className="text-sm text-[#43464d]">
                    Panels, conduit, and fire-alarm cabinets in a commercial electrical room.
                  </p>
                </div>
              </Link>
            </StaggerItem>

            <StaggerItem>
              <Link
                to="/tenant-rehabilitation"
                className="group h-full block relative rounded-xl overflow-hidden border border-white/15 bg-white shadow-lg hover:border-[#0D8A8A] hover:shadow-xl hover:-translate-y-1 hover:scale-[1.02] transition-all duration-300 ease-out"
              >
                <div className="aspect-[16/10] overflow-hidden">
                  <ResilientImage
                    src={IMAGE_ASSETS.heroTeam}
                    alt="Carlos Cruz, President and Founder of CruzElectric"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-6 space-y-2">
                  <h3 className="font-display text-xl font-bold text-[#1a1b1f] group-hover:text-[#0A6E6E] transition-colors">
                    Carlos Cruz
                  </h3>
                  <p className="text-sm text-[#43464d]">
                    President and Founder of CruzElectric, LLC.
                  </p>
                </div>
              </Link>
            </StaggerItem>

            <StaggerItem>
              <Link
                to="/commercial-lighting"
                className="group h-full block relative rounded-xl overflow-hidden border border-white/15 bg-white shadow-lg hover:border-[#0D8A8A] hover:shadow-xl hover:-translate-y-1 hover:scale-[1.02] transition-all duration-300 ease-out"
              >
                <div className="aspect-[16/10] overflow-hidden">
                  <ResilientImage
                    src={IMAGE_ASSETS.heating}
                    alt="Open office fit-out with linear ceiling lighting"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-6 space-y-2">
                  <h3 className="font-display text-xl font-bold text-[#1a1b1f] group-hover:text-[#0A6E6E] transition-colors">
                    Commercial lighting
                  </h3>
                  <p className="text-sm text-[#43464d]">
                    Linear and recessed lighting in finished offices and lounges.
                  </p>
                </div>
              </Link>
            </StaggerItem>
          </StaggerGroup>
        </div>
      </section>

      {/* Section 6: Why Choose Artisan? */}
      <section className="py-16 sm:py-20 bg-[#f5f7fa] border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1a1b1f] tracking-tight">
              Why teams call CruzElectric
            </h2>
            <div className="home-section-rule" aria-hidden="true">
              <span />
            </div>
          </ScrollReveal>

          <ScrollReveal className="mb-10 overflow-hidden rounded-xl border border-slate-200">
            <ResilientImage
              src={IMAGE_ASSETS.teamVan}
              alt="Finished reception lounge with linear lighting and a planted wall"
              className="w-full h-44 sm:h-56 lg:h-64 object-cover object-[center_42%]"
            />
          </ScrollReveal>

          <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
            <StaggerItem className="h-full">
              <div className="h-full rounded-xl bg-white border border-slate-200 border-l-[3px] border-l-[#0A6E6E] p-6 sm:p-7 flex flex-col justify-between gap-5 hover:border-[#14181F]/45 hover:-translate-y-1 hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#14181F] flex items-center justify-center">
                      <Users className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-400">01</span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-display text-lg font-bold text-[#1a1b1f]">Carlos Cruz</h3>
                    <p className="text-sm text-[#43464d] leading-relaxed">
                      President and Founder, working from the Manassas Historic District.
                    </p>
                  </div>
                </div>
                <p className="pt-3.5 border-t border-slate-100 text-xs font-semibold text-[#14181F]">
                  Manassas office
                </p>
              </div>
            </StaggerItem>

            <StaggerItem className="h-full">
              <div className="h-full rounded-xl bg-white border border-slate-200 border-l-[3px] border-l-[#0A6E6E] p-6 sm:p-7 flex flex-col justify-between gap-5 hover:border-[#14181F]/45 hover:-translate-y-1 hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#14181F] flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-400">02</span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-display text-lg font-bold text-[#1a1b1f]">NEC workmanship</h3>
                    <p className="text-sm text-[#43464d] leading-relaxed">
                      Commercial and residential electrical work is performed to the National Electrical Code.
                    </p>
                  </div>
                </div>
                <p className="pt-3.5 border-t border-slate-100 text-xs font-semibold text-[#14181F]">
                  Code-compliant work
                </p>
              </div>
            </StaggerItem>

            <StaggerItem className="h-full">
              <div className="h-full rounded-xl bg-white border border-slate-200 border-l-[3px] border-l-[#0A6E6E] p-6 sm:p-7 flex flex-col justify-between gap-5 hover:border-[#14181F]/45 hover:-translate-y-1 hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#14181F] flex items-center justify-center">
                      <Award className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-400">03</span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-display text-lg font-bold text-[#1a1b1f]">Estimating desk</h3>
                    <p className="text-sm text-[#43464d] leading-relaxed">
                      Bid proposals are handled at bids@CruzElectricllc.com. The checklist below is not a price.
                    </p>
                  </div>
                </div>
                <p className="pt-3.5 border-t border-slate-100 text-xs font-semibold text-[#14181F]">
                  bids@CruzElectricllc.com
                </p>
              </div>
            </StaggerItem>

            <StaggerItem className="h-full">
              <div className="h-full rounded-xl bg-white border border-slate-200 border-l-[3px] border-l-[#0A6E6E] p-6 sm:p-7 flex flex-col justify-between gap-5 hover:border-[#14181F]/45 hover:-translate-y-1 hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#14181F] flex items-center justify-center">
                      <Zap className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-400">04</span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-display text-lg font-bold text-[#1a1b1f]">Hablamos Español</h3>
                    <p className="text-sm text-[#43464d] leading-relaxed">
                      Call, email, or send the form in Spanish. The team replies in Spanish.
                    </p>
                  </div>
                </div>
                <p className="pt-3.5 border-t border-slate-100 text-xs font-semibold text-[#14181F]">
                  Manassas, Northern Virginia &amp; DC
                </p>
              </div>
            </StaggerItem>
          </StaggerGroup>
        </div>
      </section>

      {/* Section 7: Service Areas Banner */}
      <section className="relative bg-[#141a22] text-white overflow-hidden">
        <ResilientImage
          src={settings.serviceAreasImageUrl || IMAGE_ASSETS.serviceAreas}
          alt="Commercial corridor with architectural lighting"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#11161d]/92 via-[#11161d]/80 to-[#11161d]/65"
          aria-hidden="true"
        />
        <ScrollReveal className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-2 max-w-3xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {settings.serviceAreasHeadline}
            </h2>
            <p className="text-sm sm:text-base text-slate-200">{settings.serviceAreasSubheadline}</p>
          </div>
          <Link
            to="/service-areas"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#0A6E6E] hover:bg-[#085858] text-white font-semibold text-sm shadow-md transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0"
          >
            <span>Explore all service areas</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </ScrollReveal>
      </section>

      {/* Section 8: Frequently Asked Questions */}
      <section className="py-16 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1a1b1f] tracking-tight">
              Frequently Asked Questions
            </h2>
            <div className="home-section-rule" aria-hidden="true">
              <span />
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.05}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {homeFaqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id} className="rounded-lg border border-slate-200 border-l-[3px] border-l-[#0A6E6E]/70 bg-[#fafafa] overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 font-semibold text-[#1a1b1f] hover:bg-slate-100/70 transition-colors cursor-pointer"
                    >
                      <span className="text-base">{faq.question}</span>
                      <ChevronDown
                        className={`w-5 h-5 text-[#43464d] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden border-t border-slate-200/70 bg-white"
                        >
                          <div className="px-6 pb-5 pt-3 text-sm text-[#43464d] leading-relaxed">
                            {faq.answer}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Section 9: Final Call to Action */}
      <section className="relative bg-[#141a22] text-white overflow-hidden border-t border-slate-800">
        <ResilientImage
          src={IMAGE_ASSETS.cooling}
          alt="Linear ceiling lighting in a collaboration lounge"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#11161d]/95 via-[#11161d]/85 to-[#11161d]/90"
          aria-hidden="true"
        />
        <ScrollReveal className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {settings.finalCtaHeadline}
            </h2>
            <p className="text-lg font-semibold text-[#0A6E6E]">{settings.finalCtaSubheadline}</p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-4 w-full md:w-auto shrink-0">
            <a
              href={sanitizeHref(settings.phoneHref, 'tel:+12029930367')}
              onClick={() => trackPhoneClick('bottom_cta')}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[42px] px-3 sm:px-7 py-2.5 sm:py-3.5 rounded-lg bg-[#0A6E6E] hover:bg-white text-white hover:text-[#14181F] font-semibold text-xs sm:text-base transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              <span>Call {settings.phoneDisplay}</span>
            </a>
            <button
              type="button"
              onClick={() => openBookingModal({ source: 'bottom_cta' })}
              className="group inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[42px] px-3 sm:px-6 py-2.5 sm:py-3.5 rounded-lg bg-transparent border-2 border-[#7ed4d0] hover:border-[#0A6E6E] hover:bg-[#0A6E6E]/10 text-white font-semibold text-xs sm:text-base transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7ed4d0] group-hover:text-[#0A6E6E] transition-colors duration-200 shrink-0" aria-hidden="true" />
              <span>Request a bid</span>
            </button>
          </div>
        </ScrollReveal>
      </section>
    </>
  );
}
