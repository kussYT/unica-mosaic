import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@payload-config'
import { BookingForm } from '@/components/BookingForm'
import { SiteLink } from '@/components/SiteLink'
import { ArrowLeft } from '@/components/Icons'
import { BookingUnavailableError, loadBookableSession } from '@/lib/booking'
import { offersDeposit } from '@/lib/booking-pricing'
import { formatSessionWhen } from '@/lib/catalogue'
import { pageMeta } from '@/lib/meta'
import { arrivalNoticeForWorkshop, getArrivalCopy } from '@/lib/arrival'
import { getPaymentSettings } from '@/lib/payment-settings'
import { stripeCheckoutConfigured } from '@/lib/stripe'
import '@/styles/booking.css'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'
export const revalidate = 0

export const metadata: Metadata = pageMeta(
  'Réserver un atelier',
  'Choisissez le nombre de participants et consultez le montant de votre réservation.',
)

type Args = { searchParams: Promise<{ session?: string | string[]; payment?: string }> }

export default async function ReservePage({ searchParams }: Args) {
  const { session: sessionId, payment } = await searchParams
  if (typeof sessionId !== 'string') notFound()
  const payload = await getPayload({ config })
  try {
    const session = await loadBookableSession(payload, sessionId)
    const settings = await getPaymentSettings(payload)
    const arrival = await getArrivalCopy(payload)
    const checkoutAvailable = stripeCheckoutConfigured() && settings.onlineFullEnabled
    const depositOffered = settings.depositEnabled && offersDeposit(session.unitPriceCents, session.unitDepositCents)
    const initialPaymentChoice = payment === 'deposit' && depositOffered
      ? 'deposit'
      : settings.onlineFullEnabled
        ? 'full'
        : 'onsite'
    return (
      <section className="section wrap booking-page">
        <div className="breadcrumb">
          <SiteLink href={`/ateliers/${session.workshopSlug}/#date-${session.sessionId}`}>
            <ArrowLeft /> {session.workshopTitle}
          </SiteLink>
        </div>
        <div className="booking-layout">
          <div>
            <p className="eyebrow">RÉSERVATION</p>
            <h1>Réserver<br /><em>vos places</em></h1>
            <p>Choisissez le nombre de places pour cette séance.</p>
          </div>
          <BookingForm
            checkoutAvailable={checkoutAvailable}
            initialPaymentChoice={initialPaymentChoice}
            depositEnabled={settings.depositEnabled}
            onSiteEnabled={settings.onSiteEnabled}
            onlineFullEnabled={settings.onlineFullEnabled}
            arrivalNotice={arrivalNoticeForWorkshop(arrival.notice, session.workshopTitle)}
            arrivalLeadMinutes={arrival.leadMinutes}
            session={{
              sessionId: String(session.sessionId),
              workshopTitle: session.workshopTitle,
              startsAt: session.startsAt,
              whenLabel: formatSessionWhen(session.startsAt, session.endsAt),
              place: session.place,
              remainingSeats: session.remainingSeats,
              unitPriceCents: session.unitPriceCents,
              unitDepositCents: session.unitDepositCents,
            }}
          />
        </div>
      </section>
    )
  } catch (error) {
    if (!(error instanceof BookingUnavailableError)) throw error
    return (
      <section className="section wrap booking-page">
        <h1>Date indisponible</h1>
        <p>{error.message}</p>
        <SiteLink className="button" href="/ateliers/#calendrier">Voir les autres dates</SiteLink>
      </section>
    )
  }
}
